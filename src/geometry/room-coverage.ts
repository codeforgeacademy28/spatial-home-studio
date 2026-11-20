import { difference, union, type Geom } from "polyclip-ts";
import type { WallNetworkIssue, WallNetworkResult } from "./wall-network";
import {
  classifySegmentIntersection,
  pointInRing,
  signedRingArea,
  minimumCoordinateOrigin,
  validateSimpleRing,
  type GeometryTolerance,
  type Point2,
} from "./primitives";

export interface RoomCoverageRegion {
  /** Counter-clockwise outer ring, without a repeated closing vertex. */
  outer: readonly Point2[];
  /** Clockwise holes. Nested islands are represented as separate regions. */
  holes: readonly (readonly Point2[])[];
}

export interface RoomCoverageSpace {
  id: string;
  /** A room may comprise multiple disjoint polygons. */
  regions: readonly RoomCoverageRegion[];
}

export interface RoomCoverageTarget {
  /** The usable floor/coverage domain; may contain holes and disjoint regions. */
  regions: readonly RoomCoverageRegion[];
}

export type RoomCoverageIssueCode = "UNCOVERED_AREA" | "OUTSIDE_TARGET" | "ROOM_OVERLAP";

export interface RoomCoverageIssue {
  code: RoomCoverageIssueCode;
  area: number;
  message: string;
}

export interface RoomCoverageReport {
  valid: boolean;
  targetArea: number;
  assignedUnionArea: number;
  uncoveredArea: number;
  outsideArea: number;
  overlapArea: number;
  areaTolerance: number;
  issues: readonly RoomCoverageIssue[];
}

type Polygon = [number, number][][];
type MultiPolygon = Polygon[];

function validateRegion(region: RoomCoverageRegion, label: string, tolerance: GeometryTolerance): number {
  const outer = validateSimpleRing(region.outer, tolerance);
  if (!outer.valid || outer.signedArea <= 0) {
    throw new Error(`${label} outer ring must be simple and counter-clockwise: ${outer.errors.join("; ")}`);
  }
  let area = outer.signedArea;
  for (let index = 0; index < region.holes.length; index += 1) {
    const hole = region.holes[index];
    const checked = validateSimpleRing(hole, tolerance);
    if (!checked.valid || checked.signedArea >= 0) {
      throw new Error(`${label} hole ${index + 1} must be simple and clockwise: ${checked.errors.join("; ")}`);
    }
    if (hole.some(point => pointInRing(point, region.outer, tolerance) !== "inside")) {
      throw new Error(`${label} hole ${index + 1} must be strictly inside its outer ring`);
    }
    for (let edge = 0; edge < hole.length; edge += 1) {
      for (let outerEdge = 0; outerEdge < region.outer.length; outerEdge += 1) {
        if (classifySegmentIntersection({
          a: hole[edge], b: hole[(edge + 1) % hole.length],
        }, {
          a: region.outer[outerEdge], b: region.outer[(outerEdge + 1) % region.outer.length],
        }, tolerance) !== "none") {
          throw new Error(`${label} hole ${index + 1} touches or crosses its outer ring`);
        }
      }
    }
    for (let prior = 0; prior < index; prior += 1) {
      const other = region.holes[prior];
      if (hole.some(point => pointInRing(point, other, tolerance) !== "outside") ||
          other.some(point => pointInRing(point, hole, tolerance) !== "outside")) {
        throw new Error(`${label} contains overlapping or nested holes`);
      }
      for (let edge = 0; edge < hole.length; edge += 1) {
        for (let otherEdge = 0; otherEdge < other.length; otherEdge += 1) {
          if (classifySegmentIntersection({
            a: hole[edge], b: hole[(edge + 1) % hole.length],
          }, {
            a: other[otherEdge], b: other[(otherEdge + 1) % other.length],
          }, tolerance) !== "none") {
            throw new Error(`${label} contains intersecting holes`);
          }
        }
      }
    }
    area += checked.signedArea;
  }
  if (!Number.isFinite(area) || area <= tolerance.area) {
    throw new Error(`${label} has non-positive or non-finite usable area`);
  }
  return area;
}

function polygonGeometry(regions: readonly RoomCoverageRegion[], origin: Point2): Geom {
  const local = (point: Point2): [number, number] =>
    [point.x - origin.x, point.y - origin.y];
  return regions.map(region => [
    region.outer.map(local),
    ...region.holes.map(hole => hole.map(local)),
  ]) as MultiPolygon;
}

function unionGeometry(geometries: readonly Geom[]): Geom {
  const nonEmpty = geometries.filter(geometry => geometry.length > 0);
  if (nonEmpty.length === 0) return [] as Geom;
  return union(nonEmpty[0], ...nonEmpty.slice(1)) as Geom;
}

/**
 * Validates that a polygon collection is a true multi-region set before using
 * its union for coverage arithmetic. Region boundaries may be adjacent, and an
 * island may sit inside another region's hole, but positive-area overlap is
 * rejected instead of being silently hidden by the union operation.
 */
function unionValidatedRegions(
  regions: readonly RoomCoverageRegion[],
  regionAreas: readonly number[],
  label: string,
  tolerance: GeometryTolerance,
  origin: Point2,
): Geom {
  if (regions.length === 0) throw new Error(`${label} must contain at least one polygon region`);
  const geometry = unionGeometry([polygonGeometry(regions, origin)]);
  const summedArea = regionAreas.reduce((sum, area) => sum + area, 0);
  const overlapArea = Math.max(0, summedArea - geometryArea(geometry));
  const overlapTolerance = Math.max(tolerance.area, summedArea * 1e-9);
  if (overlapArea > overlapTolerance) {
    throw new Error(`${label} contains overlapping polygon regions`);
  }
  return geometry;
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

function differenceArea(subject: Geom, clip: Geom): number {
  if (subject.length === 0) return 0;
  if (clip.length === 0) return geometryArea(subject);
  return geometryArea(difference(subject, clip) as Geom);
}

/**
 * Compares the union of all room polygons with the expected usable floor domain.
 * Gaps, rooms extending outside the target and overlaps between distinct rooms
 * are reported separately. Multiple regions per room, polygon holes and nested
 * islands (as separate regions) are supported by the polygon-set representation.
 *
 * This validates planar coverage only; it does not infer room semantics or prove
 * that a target boundary is architecturally correct.
 */
export function validateRoomBoundaryCoverage(
  target: RoomCoverageTarget,
  spaces: readonly RoomCoverageSpace[],
  tolerance: GeometryTolerance,
): RoomCoverageReport {
  if (![tolerance.linear, tolerance.area].every(Number.isFinite) ||
      tolerance.linear < 0 || tolerance.area < 0) {
    throw new Error("Geometry tolerances must be finite and non-negative");
  }
  if (target.regions.length === 0) {
    throw new Error("Target boundary must contain at least one polygon region");
  }
  const targetRegionAreas = target.regions.map((region, index) =>
    validateRegion(region, `Target region ${index + 1}`, tolerance),
  );
  const ids = new Set<string>();
  const validatedSpaces = [...spaces].sort((a, b) => a.id.localeCompare(b.id)).map(space => {
    if (!space.id.trim() || ids.has(space.id)) throw new Error(`Missing or duplicate room ID: ${space.id}`);
    ids.add(space.id);
    if (space.regions.length === 0) throw new Error(`Room ${space.id} must contain at least one polygon region`);
    const regionAreas = space.regions.map((region, index) =>
      validateRegion(region, `Room ${space.id} region ${index + 1}`, tolerance),
    );
    return { space, regionAreas };
  });

  // All polygon booleans share one deterministic local frame; canonical source
  // coordinates remain unchanged for editing, rendering and provenance.
  const origin = minimumCoordinateOrigin([
    ...target.regions,
    ...validatedSpaces.flatMap(entry => entry.space.regions),
  ].flatMap(region => [region.outer, ...region.holes]));
  const targetGeometry = unionValidatedRegions(
    target.regions, targetRegionAreas, "Target boundary", tolerance, origin,
  );
  const perSpace: Geom[] = [];
  let summedSpaceArea = 0;
  for (const { space, regionAreas } of validatedSpaces) {
    const roomGeometry = unionValidatedRegions(
      space.regions, regionAreas, `Room ${space.id}`, tolerance, origin,
    );
    perSpace.push(roomGeometry);
    summedSpaceArea += geometryArea(roomGeometry);
  }

  const assignedGeometry = unionGeometry(perSpace);
  const targetArea = geometryArea(targetGeometry);
  const assignedUnionArea = geometryArea(assignedGeometry);
  const uncoveredArea = differenceArea(targetGeometry, assignedGeometry);
  const outsideArea = differenceArea(assignedGeometry, targetGeometry);
  const overlapArea = Math.max(0, summedSpaceArea - assignedUnionArea);
  const areaTolerance = Math.max(tolerance.area, targetArea * 1e-9);
  const issues: RoomCoverageIssue[] = [];
  if (uncoveredArea > areaTolerance) {
    issues.push({ code: "UNCOVERED_AREA", area: uncoveredArea, message: "Some of the target floor area is not assigned to a room" });
  }
  if (outsideArea > areaTolerance) {
    issues.push({ code: "OUTSIDE_TARGET", area: outsideArea, message: "Some room area lies outside the target floor boundary" });
  }
  if (overlapArea > areaTolerance) {
    issues.push({ code: "ROOM_OVERLAP", area: overlapArea, message: "Two or more distinct rooms overlap in plan" });
  }
  return {
    valid: issues.length === 0,
    targetArea,
    assignedUnionArea,
    uncoveredArea,
    outsideArea,
    overlapArea,
    areaTolerance,
    issues,
  };
}


export interface WallNetworkRoomCoverageReport extends RoomCoverageReport {
  networkValid: boolean;
  networkIssues: readonly WallNetworkIssue[];
}

/**
 * Adapts bounded room faces from buildWallNetwork into the coverage validator.
 * The caller supplies a target boundary in the same plan-coordinate convention
 * as the extracted centreline faces; this adapter does not offset room rings
 * to compensate for wall thickness.
 */
export function validateWallNetworkRoomCoverage(
  network: WallNetworkResult,
  target: RoomCoverageTarget,
  tolerance: GeometryTolerance,
): WallNetworkRoomCoverageReport {
  const spaces: RoomCoverageSpace[] = network.rooms.map(room => ({
    id: room.id,
    regions: [{ outer: room.boundary, holes: [] }],
  }));
  const coverage = validateRoomBoundaryCoverage(target, spaces, tolerance);
  return {
    ...coverage,
    valid: coverage.valid && network.valid,
    networkValid: network.valid,
    networkIssues: network.issues,
  };
}
