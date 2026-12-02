import { union, type Geom } from "polyclip-ts";
import {
  classifySegmentIntersection,
  distancePointToSegment,
  orient2d,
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
  /** Unexpanded Euclidean centre-path distance to any outer or hole boundary, in metres. */
  minimumBoundaryDistance: number;
}

/**
 * Exact-with-respect-to-the-current floating-point coordinates segment crossing.
 * Unlike classifySegmentIntersection, this predicate does not inflate geometry
 * by the caller's physical tolerance. It is used only to decide whether the
 * centre path's true Euclidean distance is zero.
 */
function pointOnExactSegment(point: Point2, segment: Segment2, orientation: number): boolean {
  return orientation === 0 &&
    point.x >= Math.min(segment.a.x, segment.b.x) &&
    point.x <= Math.max(segment.a.x, segment.b.x) &&
    point.y >= Math.min(segment.a.y, segment.b.y) &&
    point.y <= Math.max(segment.a.y, segment.b.y);
}

function segmentsIntersectExactly(first: Segment2, second: Segment2): boolean {
  const o1 = orient2d(first.a, first.b, second.a);
  const o2 = orient2d(first.a, first.b, second.b);
  const o3 = orient2d(second.a, second.b, first.a);
  const o4 = orient2d(second.a, second.b, first.b);
  if (![o1, o2, o3, o4].every(Number.isFinite)) {
    throw new Error("Wall sweep intersection arithmetic exceeded the finite numeric range");
  }

  const firstStraddles = (o1 > 0 && o2 < 0) || (o1 < 0 && o2 > 0);
  const secondStraddles = (o3 > 0 && o4 < 0) || (o3 < 0 && o4 > 0);
  return (firstStraddles && secondStraddles) ||
    pointOnExactSegment(second.a, first, o1) ||
    pointOnExactSegment(second.b, first, o2) ||
    pointOnExactSegment(first.a, second, o3) ||
    pointOnExactSegment(first.b, second, o4);
}

/**
 * Returns the unexpanded Euclidean distance between two finite segments.
 * Tolerance-based contact is applied later by the collision threshold; it must
 * not overwrite the physical clearance reported to diagnostics.
 */
function segmentDistance(first: Segment2, second: Segment2): number {
  if (segmentsIntersectExactly(first, second)) return 0;
  const distances = [
    distancePointToSegment(first.a, second),
    distancePointToSegment(first.b, second),
    distancePointToSegment(second.a, first),
    distancePointToSegment(second.b, first),
  ];
  if (!distances.every(Number.isFinite)) {
    throw new Error("Wall sweep distance exceeded the finite numeric range");
  }
  return Math.min(...distances);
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

function polygonGeometry(regions: readonly WallPlanRegion[], origin: Point2): MultiPolygon {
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
  // Linear tolerance belongs to the collision threshold, not to path degeneracy.
  // Any representable non-zero movement must be measured over its full segment.
  const stationary = sweep.start.x === sweep.end.x && sweep.start.y === sweep.end.y;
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
          ? distancePointToSegment(sweep.start, edge)
          : segmentDistance(movement, edge);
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
