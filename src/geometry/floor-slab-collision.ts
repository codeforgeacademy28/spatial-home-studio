import { difference, intersection, union, type Geom } from "polyclip-ts";
import type { BuildingModel, LevelId, RoomBoundaryRegion } from "../domain/building";
import {
  signedRingArea,
  type GeometryTolerance,
  type Point2,
} from "./primitives";
import { queryWallRegionCapsuleCollision, queryWallRegionCollision } from "./wall-region-collision";
import { extrudeWallRegions } from "./wall-solids";
import { buildStairOpeningFootprintRegions } from "./stair-solid-collision";
import type { WallPlanRegion } from "./wall-regions";

type Ring = [number, number][];
type Polygon = Ring[];
type MultiPolygon = Polygon[];

export interface FloorSlabCollisionModel {
  levelId: LevelId;
  baseElevation: number;
  topElevation: number;
  thickness: number;
  /** Canonical plan regions after boolean subtraction of stairwell openings. */
  regions: readonly WallPlanRegion[];
  topology: {
    solidCount: number;
    faceCount: number;
    volumeM3: number;
  };
}

export interface FloorSlabBodyPose {
  plan: Point2;
  /** Absolute elevation of the body's bottom, in metres. */
  footElevation: number;
}

export interface FloorSlabBodySweep {
  start: FloorSlabBodyPose;
  end: FloorSlabBodyPose;
  radius: number;
  height: number;
}

export interface FloorSlabCollisionResult {
  collides: boolean;
  collidingRegionIds: readonly string[];
  minimumBoundaryDistance: number;
}

interface ParameterInterval {
  start: number;
  end: number;
}

function asMultiPolygon(geometry: Geom): MultiPolygon {
  return geometry as MultiPolygon;
}

function openRing(ring: Ring): Point2[] {
  const result = ring.map(([x, y]) => ({ x, y }));
  if (result.length > 1 &&
      result[0].x === result[result.length - 1].x &&
      result[0].y === result[result.length - 1].y) result.pop();
  return result;
}

function orient(ring: Point2[], counterClockwise: boolean): Point2[] {
  const area = signedRingArea(ring);
  return (counterClockwise ? area > 0 : area < 0) ? ring : [...ring].reverse();
}

function ringGeometry(ring: readonly Point2[]): Ring {
  return ring.map(point => [point.x, point.y]);
}

function regionGeometry(region: WallPlanRegion): Geom {
  return [[
    ringGeometry(region.outer),
    ...region.holes.map(ringGeometry),
  ]] as MultiPolygon;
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

function sourceRegion(region: RoomBoundaryRegion, id: string): WallPlanRegion {
  const outer = orient(region.outer.map(([x, z]) => ({ x, y: z })), true);
  const holes = region.holes.map(ring =>
    orient(ring.map(([x, z]) => ({ x, y: z })), false),
  );
  const area = signedRingArea(outer) + holes.reduce((sum, hole) => sum + signedRingArea(hole), 0);
  return { id, outer, holes, area, sourceEdgeIds: [], sourceWallIds: [] };
}

function fallbackFloorRegion(
  building: BuildingModel,
  levelId: LevelId,
  tolerance: GeometryTolerance,
): RoomBoundaryRegion[] {
  const walls = building.walls.filter(wall => wall.levelId === levelId);
  if (walls.length === 0) return [];
  const xs = walls.flatMap(wall => [wall.start[0], wall.end[0]]);
  const zs = walls.flatMap(wall => [wall.start[1], wall.end[1]]);
  const minX = Math.min(...xs);
  const maxX = Math.max(...xs);
  const minZ = Math.min(...zs);
  const maxZ = Math.max(...zs);
  // A single/collinear wall set has no 2D fallback slab footprint. Treat it
  // as no rendered slab instead of failing closed on a zero-area rectangle.
  if (maxX - minX <= tolerance.linear || maxZ - minZ <= tolerance.linear) return [];
  return [{
    outer: [[minX, minZ], [maxX, minZ], [maxX, maxZ], [minX, maxZ]],
    holes: [],
  }];
}

function toPlanRegions(geometry: Geom, levelId: LevelId, tolerance: GeometryTolerance): WallPlanRegion[] {
  const normalized = asMultiPolygon(geometry).map((polygon, index) => {
    if (!polygon.length) throw new Error(`Floor slab region ${index + 1} has no outer ring`);
    const outer = orient(openRing(polygon[0]), true);
    const holes = polygon.slice(1).map(ring => orient(openRing(ring), false));
    const area = signedRingArea(outer) + holes.reduce((sum, hole) => sum + signedRingArea(hole), 0);
    if (!Number.isFinite(area) || area <= tolerance.area) {
      throw new Error(`Floor slab region ${index + 1} has non-positive area`);
    }
    return { outer, holes, area, key: ringKey(outer) };
  }).sort((first, second) => first.key.localeCompare(second.key));

  return normalized.map((region, index) => ({
    id: `slab:${levelId}:region:${index + 1}`,
    outer: region.outer,
    holes: region.holes,
    area: region.area,
    sourceEdgeIds: [],
    sourceWallIds: [],
  }));
}

/**
 * Builds the exact horizontal floor-slab plan material used by walkthrough
 * collision. Explicit floorRegions take precedence; the fallback matches the
 * current renderer's wall-endpoint envelope. Stair openings are subtracted
 * only on their destination storey and must be fully contained by the slab.
 *
 * Returns null when the storey has no rendered slab footprint. Invalid
 * boundaries/openings throw so callers can fail closed rather than silently
 * allowing movement through malformed solids.
 */
export function buildFloorSlabCollisionModel(
  building: BuildingModel,
  levelId: LevelId,
  tolerance: GeometryTolerance,
): FloorSlabCollisionModel | null {
  if (![tolerance.linear, tolerance.area].every(Number.isFinite) ||
      tolerance.linear < 0 || tolerance.area < 0) {
    throw new Error("Floor slab geometry tolerances must be finite and non-negative");
  }
  const level = building.levels.find(item => item.id === levelId);
  if (!level) throw new Error(`Unknown storey ${levelId}`);
  const thickness = level.slabThickness ?? 0.18;
  if (!Number.isFinite(level.elevation) || !Number.isFinite(thickness) || thickness <= tolerance.linear) {
    throw new Error(`Storey ${levelId} has an invalid slab elevation or thickness`);
  }

  const authoredRegions = level.floorRegions?.length
    ? level.floorRegions
    : fallbackFloorRegion(building, levelId, tolerance);
  if (authoredRegions.length === 0) return null;

  const sourceRegions = authoredRegions.map((region, index) =>
    sourceRegion(region, `slab-source:${levelId}:${index + 1}`),
  );
  queryWallRegionCollision({
    start: { x: 0, y: 0 }, end: { x: 0, y: 0 }, radius: 0,
  }, sourceRegions, tolerance);

  const sourceGeometries = sourceRegions.map(regionGeometry);
  for (let first = 0; first < sourceGeometries.length; first += 1) {
    for (let second = first + 1; second < sourceGeometries.length; second += 1) {
      const overlap = geometryArea(intersection(sourceGeometries[first], sourceGeometries[second]));
      const combinedArea = sourceRegions[first].area + sourceRegions[second].area;
      if (overlap > areaTolerance(combinedArea, tolerance)) {
        throw new Error("Floor slab regions have positive-area overlap");
      }
    }
  }

  const floorDomain = sourceGeometries.length === 1
    ? sourceGeometries[0]
    : union(sourceGeometries[0], ...sourceGeometries.slice(1));

  const openings = building.stairs
    .filter(stair => stair.toLevelId === levelId)
    .map(stair => {
      const footprintRegions = buildStairOpeningFootprintRegions(stair, building);
      const footprintGeometries = footprintRegions.map((region, index) =>
        regionGeometry(sourceRegion(region, `stair-opening:${stair.id}:${index + 1}`)),
      );
      if (footprintGeometries.length === 0) {
        throw new Error(`Stair ${stair.id} has no valid slab opening footprint`);
      }
      const geometry = footprintGeometries.length === 1
        ? footprintGeometries[0]
        : union(footprintGeometries[0], ...footprintGeometries.slice(1));
      const area = geometryArea(geometry);
      if (!Number.isFinite(area) || area <= tolerance.area) {
        throw new Error(`Stair ${stair.id} has a non-positive slab opening area`);
      }
      return { id: stair.id, geometry, area };
    })
    .sort((first, second) => first.id.localeCompare(second.id));

  for (let index = 0; index < openings.length; index += 1) {
    const opening = openings[index];
    const containedArea = geometryArea(intersection(opening.geometry, floorDomain));
    if (Math.abs(containedArea - opening.area) > areaTolerance(opening.area, tolerance)) {
      throw new Error(`Stair ${opening.id} opening is not fully contained in the destination floor slab`);
    }
    for (let prior = 0; prior < index; prior += 1) {
      const overlap = geometryArea(intersection(opening.geometry, openings[prior].geometry));
      if (overlap > areaTolerance(opening.area + openings[prior].area, tolerance)) {
        throw new Error("Stair slab openings have positive-area overlap");
      }
    }
  }

  const openingUnion = openings.length
    ? union(openings[0].geometry, ...openings.slice(1).map(opening => opening.geometry))
    : null;
  const cutGeometry = openingUnion ? difference(floorDomain, openingUnion) : floorDomain;
  const regions = toPlanRegions(cutGeometry, levelId, tolerance);
  if (regions.length > 0) {
    queryWallRegionCollision({
      start: { x: 0, y: 0 }, end: { x: 0, y: 0 }, radius: 0,
    }, regions, tolerance);
  }

  const topElevation = level.elevation;
  const baseElevation = topElevation - thickness;
  const solids = extrudeWallRegions({ regions, sourcePanelCount: 0 }, baseElevation, topElevation, tolerance);
  const volumeM3 = regions.reduce((sum, region) => sum + region.area * thickness, 0);
  const solidVolume = solids.solids.reduce((sum, solid) => sum + solid.volume, 0);
  if (Math.abs(solidVolume - volumeM3) > areaTolerance(volumeM3, tolerance) * Math.max(1, thickness)) {
    throw new Error("Floor slab solid volume does not match its validated plan regions");
  }

  const frozenRegions = regions.map(region => Object.freeze({
    ...region,
    outer: Object.freeze(region.outer.map(point => Object.freeze({ ...point }))),
    holes: Object.freeze(region.holes.map(hole =>
      Object.freeze(hole.map(point => Object.freeze({ ...point }))),
    )),
    sourceEdgeIds: Object.freeze([...region.sourceEdgeIds]),
    sourceWallIds: Object.freeze([...region.sourceWallIds]),
  }));

  return Object.freeze({
    levelId,
    baseElevation,
    topElevation,
    thickness,
    regions: Object.freeze(frozenRegions),
    topology: Object.freeze({
      solidCount: solids.solids.length,
      faceCount: solids.faceCount,
      volumeM3,
    }),
  });
}

function slabOverlapInterval(
  startFoot: number,
  endFoot: number,
  slabBase: number,
  slabTop: number,
  bodyHeight: number,
  linearTolerance: number,
): ParameterInterval | null {
  // Exclude mere face contact: standing on the slab top or immediately below
  // its underside must not count as penetration.
  const lowerFoot = slabBase + linearTolerance - bodyHeight;
  const upperFoot = slabTop - linearTolerance;
  if (upperFoot <= lowerFoot) return null;

  const delta = endFoot - startFoot;
  const scale = Math.max(1, Math.abs(startFoot), Math.abs(endFoot));
  if (Math.abs(delta) <= Number.EPSILON * scale) {
    return startFoot > lowerFoot && startFoot < upperFoot
      ? { start: 0, end: 1 }
      : null;
  }

  const first = (lowerFoot - startFoot) / delta;
  const second = (upperFoot - startFoot) / delta;
  const start = Math.max(0, Math.min(first, second));
  const end = Math.min(1, Math.max(first, second));
  return end > start ? { start, end } : null;
}

function interpolate(first: number, second: number, parameter: number): number {
  return first + (second - first) * parameter;
}

/**
 * Tests a finite-height vertical cylinder against a horizontal slab prism.
 * Vertical clipping uses strict positive overlap, so exact floor/underside
 * contact is permitted. The remaining plan sweep is continuous against the
 * unioned slab material, including courtyard and stairwell holes.
 */
export function queryFloorSlabCylinderCollision(
  sweep: FloorSlabBodySweep,
  model: FloorSlabCollisionModel,
  tolerance: GeometryTolerance,
): FloorSlabCollisionResult {
  if (![sweep.start.plan.x, sweep.start.plan.y, sweep.start.footElevation,
    sweep.end.plan.x, sweep.end.plan.y, sweep.end.footElevation,
    sweep.radius, sweep.height, model.baseElevation, model.topElevation,
    tolerance.linear, tolerance.area].every(Number.isFinite) ||
      sweep.radius < 0 || sweep.height <= 0 ||
      model.topElevation <= model.baseElevation ||
      tolerance.linear < 0 || tolerance.area < 0) {
    throw new Error("Slab sweep, model elevations and tolerances must be finite and valid");
  }
  if (model.regions.length === 0) {
    return { collides: false, collidingRegionIds: [], minimumBoundaryDistance: Number.POSITIVE_INFINITY };
  }

  const interval = slabOverlapInterval(
    sweep.start.footElevation,
    sweep.end.footElevation,
    model.baseElevation,
    model.topElevation,
    sweep.height,
    tolerance.linear,
  );
  if (!interval) {
    return { collides: false, collidingRegionIds: [], minimumBoundaryDistance: Number.POSITIVE_INFINITY };
  }

  const result = queryWallRegionCollision({
    start: {
      x: interpolate(sweep.start.plan.x, sweep.end.plan.x, interval.start),
      y: interpolate(sweep.start.plan.y, sweep.end.plan.y, interval.start),
    },
    end: {
      x: interpolate(sweep.start.plan.x, sweep.end.plan.x, interval.end),
      y: interpolate(sweep.start.plan.y, sweep.end.plan.y, interval.end),
    },
    radius: sweep.radius,
  }, model.regions, tolerance);

  return {
    collides: result.collides,
    collidingRegionIds: result.collidingRegionIds,
    minimumBoundaryDistance: result.minimumBoundaryDistance,
  };
}


/** Capsule sweep against the slab's actual elevation band and courtyard openings. */
export function queryFloorSlabCapsuleCollision(sweep: FloorSlabBodySweep, model: FloorSlabCollisionModel, tolerance: GeometryTolerance): FloorSlabCollisionResult {
  if (![sweep.start.plan.x,sweep.start.plan.y,sweep.start.footElevation,sweep.end.plan.x,sweep.end.plan.y,sweep.end.footElevation,sweep.radius,sweep.height,model.baseElevation,model.topElevation,tolerance.linear,tolerance.area].every(Number.isFinite) || sweep.radius < 0 || sweep.height < 2*sweep.radius || model.topElevation <= model.baseElevation || tolerance.linear < 0 || tolerance.area < 0) throw new Error("Slab capsule sweep and tolerances must be finite and valid");
  if(!model.regions.length)return {collides:false,collidingRegionIds:[],minimumBoundaryDistance:Number.POSITIVE_INFINITY};
  const result=queryWallRegionCapsuleCollision({start:sweep.start.plan,end:sweep.end.plan,startFootElevation:sweep.start.footElevation,endFootElevation:sweep.end.footElevation,radius:sweep.radius,height:sweep.height,regionBaseElevation:model.baseElevation,regionTopElevation:model.topElevation},model.regions,tolerance);
  return {collides:result.collides,collidingRegionIds:result.collidingRegionIds,minimumBoundaryDistance:result.minimumBoundaryDistance};
}
