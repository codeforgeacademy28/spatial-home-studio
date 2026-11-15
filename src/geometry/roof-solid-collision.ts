import { ShapeUtils, Vector2 } from "three";
import type { RoomBoundaryRegion, RoofSurface } from "../domain/building";
import { validateRoomBoundaryCoverage } from "./room-coverage";
import { signedRingArea, type GeometryTolerance, type Point2 } from "./primitives";
import { roofSurfacePoint } from "./roof-plane";
import { queryWallRegionCollision } from "./wall-region-collision";
import type { WallPlanRegion } from "./wall-regions";

type Vec3 = readonly [number, number, number];
interface Bounds3 { min: Vec3; max: Vec3 }
interface RoofTrianglePrism { id: string; vertices: readonly Vec3[]; bounds: Bounds3 }

export interface RoofSolidCollisionModel {
  roofId: string;
  levelId: string;
  prisms: readonly RoofTrianglePrism[];
  topology: { triangleCount: number; planAreaM2: number };
}
export interface RoofBodyPose {
  plan: Point2;
  /** Absolute elevation of the body's bottom, in metres. */
  footElevation: number;
}
export interface RoofBodySweep {
  start: RoofBodyPose;
  end: RoofBodyPose;
  radius: number;
  height: number;
}
export interface RoofSolidCollisionResult {
  collides: boolean;
  collidingPrismIds: readonly string[];
  testedPrismCount: number;
}

const dot3 = (a: Vec3, b: Vec3) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const add3 = (a: Vec3, b: Vec3): Vec3 => [a[0] + b[0], a[1] + b[1], a[2] + b[2]];
const sub3 = (a: Vec3, b: Vec3): Vec3 => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const scale3 = (a: Vec3, k: number): Vec3 => [a[0] * k, a[1] * k, a[2] * k];
const neg3 = (a: Vec3): Vec3 => [-a[0], -a[1], -a[2]];
const cross3 = (a: Vec3, b: Vec3): Vec3 => [
  a[1] * b[2] - a[2] * b[1],
  a[2] * b[0] - a[0] * b[2],
  a[0] * b[1] - a[1] * b[0],
];
const len3 = (a: Vec3) => Math.hypot(a[0], a[1], a[2]);
const distanceSq3 = (a: Vec3, b: Vec3) => {
  const x = a[0] - b[0], y = a[1] - b[1], z = a[2] - b[2];
  return x * x + y * y + z * z;
};
const triple = (a: Vec3, b: Vec3, c: Vec3) => cross3(cross3(a, b), c);

function cleanRing(source: readonly (readonly [number, number])[], ccw: boolean, label: string, tolerance: GeometryTolerance): Point2[] {
  if (!Array.isArray(source) || source.length < 3 || source.some(point =>
    !Array.isArray(point) || point.length !== 2 || !point.every(Number.isFinite))) {
    throw new Error(`${label} must contain at least three finite plan points`);
  }
  const points = source.map(([x, y]) => ({ x, y }));
  if (points.length > 3 && points[0].x === points.at(-1)!.x && points[0].y === points.at(-1)!.y) points.pop();
  const area = signedRingArea(points);
  if (!Number.isFinite(area) || Math.abs(area) <= tolerance.area) throw new Error(`${label} has degenerate plan area`);
  return (area > 0) === ccw ? points : [...points].reverse();
}

function normalizedRegion(source: RoomBoundaryRegion, id: string, tolerance: GeometryTolerance): WallPlanRegion {
  const outer = cleanRing(source.outer, true, `Roof ${id} outer ring`, tolerance);
  const holes = source.holes.map((ring, index) => cleanRing(ring, false, `Roof ${id} hole ${index + 1}`, tolerance));
  const area = signedRingArea(outer) + holes.reduce((sum, hole) => sum + signedRingArea(hole), 0);
  const region: WallPlanRegion = { id, outer, holes, area, sourceEdgeIds: [], sourceWallIds: [] };
  queryWallRegionCollision({ start: { x: 0, y: 0 }, end: { x: 0, y: 0 }, radius: 0 }, [region], tolerance);
  return region;
}

function boundsOf(vertices: readonly Vec3[]): Bounds3 {
  return {
    min: [0, 1, 2].map(axis => Math.min(...vertices.map(point => point[axis]))) as unknown as Vec3,
    max: [0, 1, 2].map(axis => Math.max(...vertices.map(point => point[axis]))) as unknown as Vec3,
  };
}

/**
 * Builds exact normal-thickness triangular prisms from the canonical roof plane.
 * ShapeUtils/Earcut is already provided by the existing Three.js r179 MIT dependency;
 * only plain numeric vertices are retained in the collision model.
 */
export function buildRoofSolidCollisionModel(roof: RoofSurface, levelElevation: number, tolerance: GeometryTolerance): RoofSolidCollisionModel {
  if (![levelElevation, tolerance.linear, tolerance.area, roof.elevationOffset, roof.slopeX, roof.slopeZ,
    roof.thickness, roof.origin[0], roof.origin[1]].every(Number.isFinite) ||
    tolerance.linear < 0 || tolerance.area < 0 || roof.thickness <= tolerance.linear ||
    !roof.id.trim() || !roof.levelId.trim() || !Array.isArray(roof.regions) || roof.regions.length === 0) {
    throw new Error(`Roof ${roof.id || "<unknown>"} has invalid solid parameters or geometry tolerance`);
  }
  const regions = roof.regions.map((region, index) => normalizedRegion(region, `${roof.id}:region:${index + 1}`, tolerance));
  const coverage = validateRoomBoundaryCoverage(
    { regions: regions.map(region => ({ outer: region.outer, holes: region.holes })) },
    regions.map(region => ({ id: region.id, regions: [{ outer: region.outer, holes: region.holes }] })),
    tolerance,
  );
  if (coverage.overlapArea > coverage.areaTolerance) throw new Error(`Roof ${roof.id} contains overlapping footprint regions`);

  const prisms: RoofTrianglePrism[] = [];
  let planAreaM2 = 0;
  for (const region of regions) {
    planAreaM2 += region.area;
    const contour = region.outer.map(point => new Vector2(point.x, point.y));
    const holes = region.holes.map(ring => ring.map(point => new Vector2(point.x, point.y)));
    const triangles = ShapeUtils.triangulateShape(contour, holes);
    const flattened = [...region.outer, ...region.holes.flat()];
    if (triangles.length === 0) throw new Error(`Roof ${roof.id} region ${region.id} could not be triangulated`);
    let triangulatedArea = 0;
    triangles.forEach((indices, triangleIndex) => {
      if (indices.length !== 3 || indices.some(index => !Number.isInteger(index) || index < 0 || index >= flattened.length)) {
        throw new Error(`Roof ${roof.id} region ${region.id} produced an invalid triangle index`);
      }
      const points = indices.map(index => flattened[index]);
      const area = Math.abs(signedRingArea(points));
      if (!Number.isFinite(area) || area <= tolerance.area) throw new Error(`Roof ${roof.id} produced a degenerate triangle`);
      triangulatedArea += area;
      const top = points.map(point => roofSurfacePoint(roof, levelElevation, [point.x, point.y], 0));
      const bottom = points.map(point => roofSurfacePoint(roof, levelElevation, [point.x, point.y], roof.thickness));
      const vertices = [...top, ...bottom] as Vec3[];
      if (vertices.some(point => !point.every(Number.isFinite))) throw new Error(`Roof ${roof.id} produced non-finite solid vertices`);
      prisms.push(Object.freeze({
        id: `${region.id}:triangle:${triangleIndex + 1}`,
        vertices: Object.freeze(vertices),
        bounds: Object.freeze(boundsOf(vertices)),
      }));
    });
    if (Math.abs(triangulatedArea - region.area) > Math.max(tolerance.area, region.area * 1e-8)) {
      throw new Error(`Roof ${roof.id} triangulation does not preserve its polygon-with-holes area`);
    }
  }
  return Object.freeze({
    roofId: roof.id,
    levelId: roof.levelId,
    prisms: Object.freeze(prisms),
    topology: Object.freeze({ triangleCount: prisms.length, planAreaM2 }),
  });
}

function supportCylinderSweep(direction: Vec3, sweep: RoofBodySweep, radius: number, height: number): Vec3 {
  const start: Vec3 = [sweep.start.plan.x, sweep.start.footElevation + height / 2, sweep.start.plan.y];
  const end: Vec3 = [sweep.end.plan.x, sweep.end.footElevation + height / 2, sweep.end.plan.y];
  const center = dot3(sub3(end, start), direction) > 0 ? end : start;
  const horizontal = Math.hypot(direction[0], direction[2]);
  const radial: Vec3 = horizontal > 0 ? [radius * direction[0] / horizontal, 0, radius * direction[2] / horizontal] : [0, 0, 0];
  const cap: Vec3 = [0, direction[1] >= 0 ? height / 2 : -height / 2, 0];
  return add3(add3(center, radial), cap);
}

function supportPrism(vertices: readonly Vec3[], direction: Vec3): Vec3 {
  let best = vertices[0], projection = dot3(best, direction);
  for (let index = 1; index < vertices.length; index++) {
    const candidate = dot3(vertices[index], direction);
    if (candidate > projection) { best = vertices[index]; projection = candidate; }
  }
  return best;
}

interface SimplexUpdate { simplex: Vec3[]; direction: Vec3; containsOrigin: boolean }

function updateLine(simplex: Vec3[], tolerance: number): SimplexUpdate {
  const [a, b] = simplex, ab = sub3(b, a), ao = neg3(a);
  if (dot3(ab, ao) > 0) {
    const direction = triple(ab, ao, ab);
    if (len3(direction) <= tolerance * Math.max(1, len3(ab) ** 2 * len3(ao))) {
      const denominator = dot3(ab, ab);
      const parameter = denominator > 0 ? dot3(ao, ab) / denominator : 0;
      const parameterTolerance = tolerance / Math.max(1, len3(ab));
      if (parameter >= -parameterTolerance && parameter <= 1 + parameterTolerance) return { simplex, direction: ao, containsOrigin: true };
      return parameter > 1 ? { simplex: [b], direction: neg3(b), containsOrigin: false } : { simplex: [a], direction: ao, containsOrigin: false };
    }
    return { simplex, direction, containsOrigin: false };
  }
  return { simplex: [a], direction: ao, containsOrigin: false };
}

function updateTriangle(simplex: Vec3[], tolerance: number): SimplexUpdate {
  const [a, b, c] = simplex, ab = sub3(b, a), ac = sub3(c, a), ao = neg3(a);
  const normal = cross3(ab, ac);
  if (len3(normal) <= tolerance * Math.max(1, len3(ab), len3(ac))) {
    const edges: [Vec3, Vec3][] = [[a, b], [a, c], [b, c]];
    edges.sort((first, second) => distanceSq3(second[0], second[1]) - distanceSq3(first[0], first[1]));
    return updateLine(edges[0], tolerance);
  }
  const outsideAc = cross3(normal, ac);
  if (dot3(outsideAc, ao) > tolerance * len3(outsideAc)) {
    return dot3(ac, ao) > tolerance * len3(ac) ? updateLine([a, c], tolerance) : updateLine([a, b], tolerance);
  }
  const outsideAb = cross3(ab, normal);
  if (dot3(outsideAb, ao) > tolerance * len3(outsideAb)) return updateLine([a, b], tolerance);
  const side = dot3(normal, ao);
  if (Math.abs(side) <= tolerance * len3(normal)) return { simplex, direction: normal, containsOrigin: true };
  return side > 0
    ? { simplex, direction: normal, containsOrigin: false }
    : { simplex: [a, c, b], direction: neg3(normal), containsOrigin: false };
}

function updateTetrahedron(simplex: Vec3[], tolerance: number): SimplexUpdate {
  const [a, b, c, d] = simplex, ao = neg3(a);
  const faces = [
    { points: [a, b, c], opposite: d },
    { points: [a, c, d], opposite: b },
    { points: [a, d, b], opposite: c },
  ];
  for (const face of faces) {
    const [first, second, third] = face.points;
    let normal = cross3(sub3(second, first), sub3(third, first));
    const normalLength = len3(normal);
    if (normalLength <= tolerance * Math.max(1, len3(sub3(second, first)), len3(sub3(third, first)))) continue;
    if (dot3(normal, sub3(face.opposite, first)) > 0) normal = neg3(normal);
    if (dot3(normal, ao) > tolerance * normalLength) return updateTriangle(face.points, tolerance);
  }
  return { simplex, direction: ao, containsOrigin: true };
}

function updateSimplex(simplex: Vec3[], tolerance: number): SimplexUpdate {
  if (simplex.length === 2) return updateLine(simplex, tolerance);
  if (simplex.length === 3) return updateTriangle(simplex, tolerance);
  if (simplex.length >= 4) return updateTetrahedron(simplex.slice(0, 4), tolerance);
  return { simplex, direction: neg3(simplex[0]), containsOrigin: false };
}

/** GJK between a linearly swept vertical cylinder and one convex roof prism. */
function sweptCylinderIntersectsPrism(sweep: RoofBodySweep, prism: RoofTrianglePrism, tolerance: number): boolean {
  // Apply the declared geometric contact margin once by shrinking the moving
  // body. GJK itself uses a smaller numerical tolerance, not the same margin
  // again; otherwise exact face contact is incorrectly classified as overlap.
  const radius = Math.max(0, sweep.radius - tolerance);
  const height = sweep.height - 2 * tolerance;
  const adjusted: RoofBodySweep = {
    ...sweep,
    start: { ...sweep.start, footElevation: sweep.start.footElevation + tolerance },
    end: { ...sweep.end, footElevation: sweep.end.footElevation + tolerance },
  };

  // Recenter both convex shapes around the roof prism. This avoids cancellation
  // in support-point subtraction for projects whose plan coordinates are far
  // from the world origin and keeps the numerical tolerance translation-safe.
  const prismCenter = prism.vertices.reduce((sum, point) => add3(sum, point), [0, 0, 0] as Vec3)
    .map(value => value / prism.vertices.length) as unknown as Vec3;
  const localSweep: RoofBodySweep = {
    ...adjusted,
    start: {
      plan: { x: adjusted.start.plan.x - prismCenter[0], y: adjusted.start.plan.y - prismCenter[2] },
      footElevation: adjusted.start.footElevation - prismCenter[1],
    },
    end: {
      plan: { x: adjusted.end.plan.x - prismCenter[0], y: adjusted.end.plan.y - prismCenter[2] },
      footElevation: adjusted.end.footElevation - prismCenter[1],
    },
  };
  const localVertices = prism.vertices.map(point => sub3(point, prismCenter));
  const prismBoundsScale = Math.max(...localVertices.map(point => len3(point)));
  const movementLength = Math.hypot(
    localSweep.end.plan.x - localSweep.start.plan.x,
    localSweep.end.plan.y - localSweep.start.plan.y,
    localSweep.end.footElevation - localSweep.start.footElevation,
  );
  const geometryScale = Math.max(1, radius, height, movementLength, prismBoundsScale);
  const gjkTolerance = Math.max(Number.EPSILON * geometryScale * 64, tolerance * 1e-3);

  const start: Vec3 = [localSweep.start.plan.x, localSweep.start.footElevation + height / 2, localSweep.start.plan.y];
  const end: Vec3 = [localSweep.end.plan.x, localSweep.end.footElevation + height / 2, localSweep.end.plan.y];
  let direction = neg3(scale3(add3(start, end), 0.5));
  if (len3(direction) <= gjkTolerance) direction = [1, 0, 0];
  const support = (axis: Vec3) => sub3(
    supportCylinderSweep(axis, localSweep, radius, height),
    supportPrism(localVertices, neg3(axis)),
  );
  let simplex: Vec3[] = [support(direction)];
  direction = neg3(simplex[0]);
  for (let iteration = 0; iteration < 64; iteration++) {
    const directionLength = len3(direction);
    if (directionLength <= gjkTolerance) return true;
    const point = support(direction);
    if (dot3(point, direction) < -gjkTolerance * directionLength) return false;
    if (simplex.some(existing => distanceSq3(existing, point) <= gjkTolerance * gjkTolerance * 0.0625)) return true;
    simplex = [point, ...simplex];
    const update = updateSimplex(simplex, gjkTolerance);
    if (update.containsOrigin) return true;
    simplex = update.simplex;
    direction = update.direction;
  }
  // An unresolved simplex is conservatively treated as colliding.
  return true;
}
function overlapsBounds(sweep: RoofBodySweep, prism: RoofTrianglePrism, tolerance: number): boolean {
  const minX = Math.min(sweep.start.plan.x, sweep.end.plan.x) - sweep.radius;
  const maxX = Math.max(sweep.start.plan.x, sweep.end.plan.x) + sweep.radius;
  const minZ = Math.min(sweep.start.plan.y, sweep.end.plan.y) - sweep.radius;
  const maxZ = Math.max(sweep.start.plan.y, sweep.end.plan.y) + sweep.radius;
  const minY = Math.min(sweep.start.footElevation, sweep.end.footElevation);
  const maxY = Math.max(sweep.start.footElevation, sweep.end.footElevation) + sweep.height;
  return maxX >= prism.bounds.min[0] - tolerance && minX <= prism.bounds.max[0] + tolerance &&
    maxY >= prism.bounds.min[1] - tolerance && minY <= prism.bounds.max[1] + tolerance &&
    maxZ >= prism.bounds.min[2] - tolerance && minZ <= prism.bounds.max[2] + tolerance;
}

/** Continuous swept-cylinder collision against all normal-thickness roof prisms. */
export function queryRoofSolidCylinderCollision(
  sweep: RoofBodySweep,
  model: RoofSolidCollisionModel,
  tolerance: GeometryTolerance,
): RoofSolidCollisionResult {
  if (![sweep.start.plan.x, sweep.start.plan.y, sweep.start.footElevation,
    sweep.end.plan.x, sweep.end.plan.y, sweep.end.footElevation,
    sweep.radius, sweep.height, tolerance.linear, tolerance.area].every(Number.isFinite) ||
    sweep.radius < 0 || sweep.height <= 0 || tolerance.linear < 0 ||
    tolerance.area < 0 || sweep.height <= 2 * tolerance.linear) {
    throw new Error("Roof body sweep and geometry tolerances must be finite and valid");
  }
  const collidingPrismIds: string[] = [];
  let testedPrismCount = 0;
  for (const prism of model.prisms) {
    if (!overlapsBounds(sweep, prism, tolerance.linear)) continue;
    testedPrismCount += 1;
    if (sweptCylinderIntersectsPrism(sweep, prism, tolerance.linear)) collidingPrismIds.push(prism.id);
  }
  return { collides: collidingPrismIds.length > 0, collidingPrismIds: collidingPrismIds.sort(), testedPrismCount };
}
