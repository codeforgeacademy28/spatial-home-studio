import { difference, intersection, union, type Geom } from "polyclip-ts";
import type { CeilingSurface, RoomBoundaryRegion } from "../domain/building";
import { signedRingArea, type GeometryTolerance, type Point2 } from "./primitives";
import { queryWallRegionCollision } from "./wall-region-collision";
import type { WallPlanRegion } from "./wall-regions";

type Ring = [number, number][];
type MultiPolygon = Ring[][];

function asMultiPolygon(geometry: Geom): MultiPolygon {
  return geometry as MultiPolygon;
}

function openRing(ring: Ring): Point2[] {
  const points = ring.map(([x, y]) => ({ x, y }));
  if (points.length > 1 &&
      points[0].x === points[points.length - 1].x &&
      points[0].y === points[points.length - 1].y) points.pop();
  return points;
}

function orient(ring: Point2[], counterClockwise: boolean): Point2[] {
  const area = signedRingArea(ring);
  return (counterClockwise ? area > 0 : area < 0) ? ring : [...ring].reverse();
}

function ringGeometry(ring: readonly Point2[]): Ring {
  return ring.map(point => [point.x, point.y]);
}

function regionGeometry(region: WallPlanRegion): Geom {
  return [[ringGeometry(region.outer), ...region.holes.map(ringGeometry)]] as MultiPolygon;
}

function geometryArea(geometry: Geom): number {
  return asMultiPolygon(geometry).reduce((sum, polygon) => {
    if (!polygon.length) return sum;
    const outer = openRing(polygon[0]);
    return sum + Math.abs(signedRingArea(outer)) -
      polygon.slice(1).reduce((holes, ring) => holes + Math.abs(signedRingArea(openRing(ring))), 0);
  }, 0);
}

function areaTolerance(area: number, tolerance: GeometryTolerance): number {
  return Math.max(tolerance.area, Math.abs(area) * 1e-9, 1e-12);
}

function ringKey(ring: readonly Point2[]): string {
  let minimumIndex = 0;
  for (let index = 1; index < ring.length; index += 1) {
    if (ring[index].x < ring[minimumIndex].x ||
        (ring[index].x === ring[minimumIndex].x && ring[index].y < ring[minimumIndex].y)) {
      minimumIndex = index;
    }
  }
  const canonical = [...ring.slice(minimumIndex), ...ring.slice(0, minimumIndex)];
  return canonical.map(point => `${point.x}:${point.y}`).join(";");
}

function cleanRing(
  source: readonly (readonly [number, number])[],
  counterClockwise: boolean,
  label: string,
  tolerance: GeometryTolerance,
): Point2[] {
  if (!Array.isArray(source) || source.length < 3 ||
      source.some(point => !Array.isArray(point) || point.length !== 2 || !point.every(Number.isFinite))) {
    throw new Error(label + " must contain at least three finite plan points");
  }
  const points = source.map(([x, z]) => ({ x, y: z }));
  if (points.length > 3 &&
      points[0].x === points[points.length - 1].x &&
      points[0].y === points[points.length - 1].y) points.pop();
  const area = signedRingArea(points);
  if (!Number.isFinite(area) || Math.abs(area) <= tolerance.area) {
    throw new Error(label + " has degenerate plan area");
  }
  return orient(points, counterClockwise);
}

function sourceRegion(
  region: RoomBoundaryRegion,
  id: string,
  tolerance: GeometryTolerance,
): WallPlanRegion {
  if (!region || !Array.isArray(region.holes)) throw new Error("Ceiling region " + id + " is malformed");
  const outer = cleanRing(region.outer, true, "Ceiling " + id + " outer ring", tolerance);
  const holes = region.holes.map((ring, index) =>
    cleanRing(ring, false, "Ceiling " + id + " hole " + (index + 1), tolerance),
  );
  const area = signedRingArea(outer) + holes.reduce((sum, hole) => sum + signedRingArea(hole), 0);
  if (!Number.isFinite(area) || area <= tolerance.area) {
    throw new Error("Ceiling region " + id + " has non-positive area");
  }
  const result: WallPlanRegion = { id, outer, holes, area, sourceEdgeIds: [], sourceWallIds: [] };
  queryWallRegionCollision({ start: { x: 0, y: 0 }, end: { x: 0, y: 0 }, radius: 0 }, [result], tolerance);
  return result;
}

function openingRegion(
  center: readonly [number, number],
  width: number,
  depth: number,
  rotationRad: number,
): RoomBoundaryRegion {
  const cosine = Math.cos(rotationRad);
  const sine = Math.sin(rotationRad);
  const halfWidth = width / 2;
  const halfDepth = depth / 2;
  const local: readonly (readonly [number, number])[] = [
    [-halfWidth, -halfDepth],
    [halfWidth, -halfDepth],
    [halfWidth, halfDepth],
    [-halfWidth, halfDepth],
  ];
  return {
    outer: local.map(([x, z]) => [
      center[0] + x * cosine - z * sine,
      center[1] + x * sine + z * cosine,
    ] as const),
    holes: [],
  };
}

function toPlanRegions(geometry: Geom, ceilingId: string, tolerance: GeometryTolerance): WallPlanRegion[] {
  const normalized = asMultiPolygon(geometry).map((polygon, index) => {
    if (!polygon.length) throw new Error("Ceiling " + ceilingId + " result region " + (index + 1) + " has no outer ring");
    const outer = orient(openRing(polygon[0]), true);
    const holes = polygon.slice(1).map(ring => orient(openRing(ring), false));
    const area = signedRingArea(outer) + holes.reduce((sum, hole) => sum + signedRingArea(hole), 0);
    if (!Number.isFinite(area) || area <= tolerance.area) {
      throw new Error("Ceiling " + ceilingId + " result region " + (index + 1) + " has non-positive area");
    }
    return { outer, holes, area, key: ringKey(outer) };
  }).sort((first, second) => first.key.localeCompare(second.key));

  return normalized.map((region, index) => ({
    id: "ceiling:" + ceilingId + ":region:" + (index + 1),
    outer: region.outer,
    holes: region.holes,
    area: region.area,
    sourceEdgeIds: [],
    sourceWallIds: [],
  }));
}

/**
 * Returns the exact canonical ceiling material after subtracting parametric
 * rectangular penetrations. The renderer and collision model both consume
 * this function so visible voids cannot drift from walkthrough clearance.
 */
export function buildCeilingPlanRegions(
  ceiling: CeilingSurface,
  tolerance: GeometryTolerance,
): readonly WallPlanRegion[] {
  if (!ceiling || !ceiling.id?.trim() || !ceiling.levelId?.trim() ||
      !Array.isArray(ceiling.regions) || ceiling.regions.length === 0 ||
      ![tolerance.linear, tolerance.area].every(Number.isFinite) ||
      tolerance.linear < 0 || tolerance.area < 0) {
    throw new Error("Ceiling has invalid identity, footprint or geometry tolerance");
  }
  if (ceiling.openings !== undefined && !Array.isArray(ceiling.openings)) {
    throw new Error("Ceiling " + ceiling.id + " has an invalid opening collection");
  }

  const sourceRegions = ceiling.regions.map((region, index) =>
    sourceRegion(region, ceiling.id + ":source:" + (index + 1), tolerance),
  );
  const sourceGeometries = sourceRegions.map(regionGeometry);
  for (let first = 0; first < sourceGeometries.length; first += 1) {
    for (let second = first + 1; second < sourceGeometries.length; second += 1) {
      const overlap = geometryArea(intersection(sourceGeometries[first], sourceGeometries[second]));
      const combinedArea = sourceRegions[first].area + sourceRegions[second].area;
      if (overlap > areaTolerance(combinedArea, tolerance)) {
        throw new Error("Ceiling " + ceiling.id + " footprint regions have positive-area overlap");
      }
    }
  }
  const ceilingDomain = sourceGeometries.length === 1
    ? sourceGeometries[0]
    : union(sourceGeometries[0], ...sourceGeometries.slice(1));

  const openings = [...(ceiling.openings ?? [])].sort((a, b) => a.id.localeCompare(b.id));
  const openingIds = new Set<string>();
  const openingGeometries = openings.map(opening => {
    if (!opening || !opening.id?.trim() || !opening.name?.trim() || openingIds.has(opening.id) ||
        !Array.isArray(opening.center) || opening.center.length !== 2 ||
        ![...opening.center, opening.width, opening.depth, opening.rotationRad].every(Number.isFinite) ||
        opening.width <= tolerance.linear || opening.depth <= tolerance.linear) {
      throw new Error("Ceiling " + ceiling.id + " contains an invalid rectangular opening");
    }
    openingIds.add(opening.id);
    const region = sourceRegion(
      openingRegion(opening.center, opening.width, opening.depth, opening.rotationRad),
      ceiling.id + ":opening:" + opening.id,
      tolerance,
    );
    const geometry = regionGeometry(region);
    const area = geometryArea(geometry);
    if (!Number.isFinite(area) || area <= tolerance.area) {
      throw new Error("Ceiling opening " + opening.id + " has non-positive area");
    }
    const containedArea = geometryArea(intersection(geometry, ceilingDomain));
    if (Math.abs(containedArea - area) > areaTolerance(area, tolerance)) {
      throw new Error("Ceiling opening " + opening.id + " is not fully contained in ceiling material");
    }
    return { id: opening.id, geometry, area };
  });

  for (let index = 0; index < openingGeometries.length; index += 1) {
    for (let prior = 0; prior < index; prior += 1) {
      const overlap = geometryArea(intersection(openingGeometries[index].geometry, openingGeometries[prior].geometry));
      if (overlap > areaTolerance(openingGeometries[index].area + openingGeometries[prior].area, tolerance)) {
        throw new Error("Ceiling service openings have positive-area overlap");
      }
    }
  }

  const openingUnion = openingGeometries.length
    ? union(openingGeometries[0].geometry, ...openingGeometries.slice(1).map(opening => opening.geometry))
    : null;
  const material = openingUnion ? difference(ceilingDomain, openingUnion) : ceilingDomain;
  const result = toPlanRegions(material, ceiling.id, tolerance);
  if (result.length === 0) throw new Error("Ceiling openings remove all ceiling material");
  for (const region of result) {
    queryWallRegionCollision({ start: { x: 0, y: 0 }, end: { x: 0, y: 0 }, radius: 0 }, [region], tolerance);
  }
  return Object.freeze(result.map(region => Object.freeze({
    ...region,
    outer: Object.freeze(region.outer.map(point => Object.freeze({ ...point }))),
    holes: Object.freeze(region.holes.map(hole => Object.freeze(hole.map(point => Object.freeze({ ...point }))))),
    sourceEdgeIds: Object.freeze([...region.sourceEdgeIds]),
    sourceWallIds: Object.freeze([...region.sourceWallIds]),
  })));
}
