import { union, type Geom } from "polyclip-ts";
import {
  classifySegmentIntersection,
  pointInRing,
  signedRingArea,
  minimumCoordinateOrigin,
  validateSimpleRing,
  type GeometryTolerance,
  type Point2,
  type Segment2,
} from "./primitives";
import type { WallPlanRegion } from "./wall-regions";

export interface WallRegionSweep {
  start: Point2;
  end: Point2;
  /** Plan-view radius of the moving circular footprint, in metres. */
  radius: number;
}

export interface WallRegionCollisionResult {
  collides: boolean;
  /** Stable, sorted IDs of joined wall regions touched by the swept footprint. */
  collidingRegionIds: readonly string[];
  /** Minimum centre-path distance to any outer or hole boundary, in metres. */
  minimumBoundaryDistance: number;
}

function pointSegmentDistance(point: Point2, segment: Segment2): number {
  const dx = segment.b.x - segment.a.x;
  const dy = segment.b.y - segment.a.y;
  const relativeX = point.x - segment.a.x;
  const relativeY = point.y - segment.a.y;
  const lengthSquared = dx * dx + dy * dy;
  const t = Math.max(0, Math.min(1,
    (relativeX * dx + relativeY * dy) / lengthSquared,
  ));
  return Math.hypot(relativeX - t * dx, relativeY - t * dy);
}

function segmentDistance(first: Segment2, second: Segment2, tolerance: GeometryTolerance): number {
  if (classifySegmentIntersection(first, second, tolerance) !== "none") return 0;
  return Math.min(
    pointSegmentDistance(first.a, second),
    pointSegmentDistance(first.b, second),
    pointSegmentDistance(second.a, first),
    pointSegmentDistance(second.b, first),
  );
}

function validateRegion(region: WallPlanRegion, tolerance: GeometryTolerance): number {
  if (!region.id.trim()) throw new Error("Wall region requires a stable ID");
  const outer = validateSimpleRing(region.outer, tolerance);
  if (!outer.valid || outer.signedArea <= 0) {
    throw new Error(`Wall region ${region.id} outer ring must be simple and counter-clockwise`);
  }
  if (!Number.isFinite(region.area) || region.area <= tolerance.area) {
    throw new Error(`Wall region ${region.id} must have positive finite area`);
  }
  let expectedArea = outer.signedArea;
  for (let index = 0; index < region.holes.length; index += 1) {
    const hole = region.holes[index];
    const checked = validateSimpleRing(hole, tolerance);
    if (!checked.valid || checked.signedArea >= 0) {
      throw new Error(`Wall region ${region.id} hole ${index + 1} must be simple and clockwise`);
    }
    if (hole.some(point => pointInRing(point, region.outer, tolerance) !== "inside")) {
      throw new Error(`Wall region ${region.id} hole ${index + 1} must be strictly inside its outer ring`);
    }
    for (let edge = 0; edge < hole.length; edge += 1) {
      const segment = { a: hole[edge], b: hole[(edge + 1) % hole.length] };
      for (let outerEdge = 0; outerEdge < region.outer.length; outerEdge += 1) {
        if (classifySegmentIntersection(segment, {
          a: region.outer[outerEdge],
          b: region.outer[(outerEdge + 1) % region.outer.length],
        }, tolerance) !== "none") {
          throw new Error(`Wall region ${region.id} hole touches or crosses its outer ring`);
        }
      }
    }
    expectedArea += checked.signedArea;
    for (let prior = 0; prior < index; prior += 1) {
      const other = region.holes[prior];
      if (hole.some(point => pointInRing(point, other, tolerance) !== "outside") ||
          other.some(point => pointInRing(point, hole, tolerance) !== "outside")) {
        throw new Error(`Wall region ${region.id} has overlapping or nested holes`);
      }
      for (let edge = 0; edge < hole.length; edge += 1) {
        for (let otherEdge = 0; otherEdge < other.length; otherEdge += 1) {
          if (classifySegmentIntersection({
            a: hole[edge], b: hole[(edge + 1) % hole.length],
          }, {
            a: other[otherEdge], b: other[(otherEdge + 1) % other.length],
          }, tolerance) !== "none") {
            throw new Error(`Wall region ${region.id} has intersecting holes`);
          }
        }
      }
    }
  }
  if (Math.abs(expectedArea - region.area) > Math.max(tolerance.area, Math.abs(region.area) * 1e-9)) {
    throw new Error(`Wall region ${region.id} area does not match its outer ring and holes`);
  }
  return expectedArea;
}

type Polygon = [number, number][][];
type MultiPolygon = Polygon[];

function polygonGeometry(regions: readonly WallPlanRegion[], origin: Point2): Geom {
  const local = (point: Point2): [number, number] =>
    [point.x - origin.x, point.y - origin.y];
  return regions.map(region => [
    region.outer.map(local),
    ...region.holes.map(hole => hole.map(local)),
  ]) as MultiPolygon;
}

function geometryArea(geometry: Geom): number {
  return (geometry as MultiPolygon).reduce((sum, polygon) => {
    if (polygon.length === 0) return sum;
    const outer = Math.abs(signedRingArea(polygon[0].map(([x, y]) => ({ x, y }))));
    const holes = polygon.slice(1).reduce(
      (holeSum, ring) => holeSum + Math.abs(signedRingArea(ring.map(([x, y]) => ({ x, y })))),
      0,
    );
    return sum + outer - holes;
  }, 0);
}

/**
 * Validates a joined wall-region collection once when a collision snapshot is
 * built. Shared edges and an island inside a parent hole are valid; any
 * positive-area overlap between material regions is rejected.
 *
 * Repeated movement queries should consume the resulting immutable snapshot
 * rather than rerunning this polygon boolean operation every frame.
 */
export function validateWallRegionCollection(
  regions: readonly WallPlanRegion[],
  tolerance: GeometryTolerance,
): void {
  if (![tolerance.linear, tolerance.area].every(Number.isFinite) ||
      tolerance.linear < 0 || tolerance.area < 0) {
    throw new Error("Geometry tolerances must be finite and non-negative");
  }
  const ids = new Set<string>();
  const regionAreas = regions.map(region => {
    if (!region.id.trim() || ids.has(region.id)) {
      throw new Error(`Missing or duplicate wall region ID: ${region.id}`);
    }
    ids.add(region.id);
    return validateRegion(region, tolerance);
  });
  if (regions.length < 2) return;

  const origin = minimumCoordinateOrigin(
    regions.flatMap(region => [region.outer, ...region.holes]),
  );
  const geometries = polygonGeometry(regions, origin);
  const merged = union(geometries[0], ...geometries.slice(1)) as Geom;
  const summedArea = regionAreas.reduce((sum, area) => sum + area, 0);
  const overlapArea = Math.max(0, summedArea - geometryArea(merged));
  const overlapTolerance = Math.max(tolerance.area, summedArea * 1e-9);
  if (overlapArea > overlapTolerance) {
    throw new Error("Wall region collection contains positive-area overlap");
  }
}

function pointInMaterial(point: Point2, region: WallPlanRegion, tolerance: GeometryTolerance): boolean {
  const outer = pointInRing(point, region.outer, tolerance);
  if (outer === "outside") return false;
  if (outer === "boundary") return true;
  for (const hole of region.holes) {
    const relation = pointInRing(point, hole, tolerance);
    if (relation === "inside") return false;
    if (relation === "boundary") return true;
  }
  return true;
}

function boundaryRings(region: WallPlanRegion): readonly (readonly Point2[])[] {
  return [region.outer, ...region.holes];
}

/**
 * Tests a continuously swept circular plan footprint against the boolean-unioned
 * wall material. Unlike independent wall capsules, this operates on the joined
 * offset-region boundary, including concave mitres, T/cross junctions and holes.
 * The region collection must already have passed validateWallRegionCollection;
 * this hot-path query validates individual rings but does not repeat a polygon
 * union for every movement.
 *
 * This is a 2D plan collision primitive: callers must separately filter wall
 * regions by vertical overlap and account for hosted openings at the relevant
 * elevation. It does not infer structural or code compliance.
 */
export function queryWallRegionCollision(
  sweep: WallRegionSweep,
  regions: readonly WallPlanRegion[],
  tolerance: GeometryTolerance,
): WallRegionCollisionResult {
  if (![sweep.start.x, sweep.start.y, sweep.end.x, sweep.end.y, sweep.radius,
    tolerance.linear, tolerance.area].every(Number.isFinite) ||
      sweep.radius < 0 || tolerance.linear < 0 || tolerance.area < 0) {
    throw new Error("Sweep coordinates, radius and geometry tolerances must be finite and non-negative");
  }

  const ids = new Set<string>();
  for (const region of regions) {
    if (ids.has(region.id)) throw new Error(`Duplicate wall region ID: ${region.id}`);
    ids.add(region.id);
    validateRegion(region, tolerance);
  }

  const movement: Segment2 = { a: sweep.start, b: sweep.end };
  const stationary = Math.hypot(sweep.end.x - sweep.start.x, sweep.end.y - sweep.start.y) <= tolerance.linear;
  const midpoint = {
    x: sweep.start.x + (sweep.end.x - sweep.start.x) / 2,
    y: sweep.start.y + (sweep.end.y - sweep.start.y) / 2,
  };
  const colliding: string[] = [];
  let minimumBoundaryDistance = Number.POSITIVE_INFINITY;

  for (const region of regions) {
    let regionDistance = Number.POSITIVE_INFINITY;
    let entersMaterial = pointInMaterial(sweep.start, region, tolerance) ||
      pointInMaterial(sweep.end, region, tolerance) ||
      pointInMaterial(midpoint, region, tolerance);

    for (const ring of boundaryRings(region)) {
      for (let index = 0; index < ring.length; index += 1) {
        const edge: Segment2 = { a: ring[index], b: ring[(index + 1) % ring.length] };
        const distance = stationary
          ? pointSegmentDistance(sweep.start, edge)
          : segmentDistance(movement, edge, tolerance);
        regionDistance = Math.min(regionDistance, distance);
      }
    }

    minimumBoundaryDistance = Math.min(minimumBoundaryDistance, regionDistance);
    if (entersMaterial || regionDistance <= sweep.radius + tolerance.linear) {
      colliding.push(region.id);
    }
  }

  return {
    collides: colliding.length > 0,
    collidingRegionIds: colliding.sort(),
    minimumBoundaryDistance,
  };
}
