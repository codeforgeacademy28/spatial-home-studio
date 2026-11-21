import type { BuildingModel, LevelId, RoomBoundaryRegion, RoomSpace, RoomTopologyAssignment } from "./building";
import { buildWallNetwork, type WallNetworkIssue } from "../geometry/wall-network";
import {
  validateRoomBoundaryCoverage,
  type RoomCoverageRegion,
  type RoomCoverageReport,
  type RoomCoverageSpace,
  type RoomCoverageTarget,
} from "../geometry/room-coverage";
import { buildRegionsFromNestedRings, fingerprintNestedRegion, type NestedRingOptions } from "../geometry/nested-room-rings";
import type { GeometryTolerance, Point2 } from "../geometry/primitives";

export const DEFAULT_ROOM_GEOMETRY_TOLERANCE: GeometryTolerance = {
  linear: 1e-7,
  area: 1e-9,
};

export interface RoomTopologyCandidate {
  sourceOuterRingId: string;
  sourceHoleRingIds: readonly string[];
  sourceFingerprint: string;
  region: RoomBoundaryRegion;
  assignment?: RoomTopologyAssignment;
  status: "unassigned" | "current" | "stale";
}

export interface RoomExtractionResult {
  levelId: LevelId;
  rooms: RoomSpace[];
  issues: WallNetworkIssue[];
  candidates: RoomTopologyCandidate[];
  semanticAssignmentsRequired: string[];
  staleAssignmentRingIds: string[];
  coverage?: RoomCoverageReport;
  valid: boolean;
}

export interface LevelRoomCoverageResult {
  levelId: LevelId;
  source: "authored" | "topology";
  rooms: RoomSpace[];
  /** Null means no explicit floor domain exists and coverage was not inferred. */
  valid: boolean | null;
  coverage?: RoomCoverageReport;
  topologyIssues: WallNetworkIssue[];
  semanticAssignmentsRequired: readonly string[];
  staleAssignmentRingIds: readonly string[];
}

function toPoint(point: readonly [number, number]): Point2 {
  return { x: point[0], y: point[1] };
}

function toCoverageRegion(region: RoomBoundaryRegion): RoomCoverageRegion {
  return {
    outer: region.outer.map(toPoint),
    holes: region.holes.map(ring => ring.map(toPoint)),
  };
}

function toCoverageSpace(room: RoomSpace): RoomCoverageSpace {
  let regions: RoomCoverageRegion[];
  if (room.regions !== undefined) {
    regions = room.regions.map(toCoverageRegion);
  } else if (room.boundary) {
    regions = [{ outer: room.boundary.map(toPoint), holes: [] }];
  } else if (room.bounds) {
    const [left, bottom, right, top] = room.bounds;
    regions = [{
      outer: [
        { x: left, y: bottom }, { x: right, y: bottom },
        { x: right, y: top }, { x: left, y: top },
      ],
      holes: [],
    }];
  } else {
    throw new Error(`Room ${room.id} has no polygon regions, boundary ring or rectangular bounds`);
  }
  return { id: room.id, regions };
}

function toCoverageTarget(regions: readonly RoomBoundaryRegion[]): RoomCoverageTarget {
  return { regions: regions.map(toCoverageRegion) };
}

function issueFromError(message: string, error: unknown): WallNetworkIssue {
  return {
    code: "INVALID_FACE",
    wallIds: [],
    message: `${message}: ${error instanceof Error ? error.message : String(error)}`,
  };
}

/**
 * Extract bounded wall faces and normalize shared-edge/nested topology.
 * Simple non-nested faces may receive generic placeholder names. Nested rings
 * are ambiguous: geometry alone cannot decide whether a child is a courtyard
 * void or an independently assigned room. Every even-depth outer region must
 * have a current, explicit per-storey semantic assignment.
 */
export function extractRoomsFromWallTopology(
  building: BuildingModel,
  levelId: LevelId,
  tolerance: GeometryTolerance = DEFAULT_ROOM_GEOMETRY_TOLERANCE,
): RoomExtractionResult {
  const level = building.levels.find(item => item.id === levelId);
  if (!level) throw new Error("Unknown storey ID: " + levelId);
  const walls = building.walls.filter(wall => wall.levelId === levelId);
  const network = buildWallNetwork(
    walls.map(wall => ({
      id: wall.id,
      a: { x: wall.start[0], y: wall.start[1] },
      b: { x: wall.end[0], y: wall.end[1] },
    })),
    tolerance,
  );
  const issues = [...network.issues];
  let rooms: RoomSpace[] = [];
  let candidates: RoomTopologyCandidate[] = [];
  let semanticAssignmentsRequired: string[] = [];
  const staleAssignmentIds = new Set<string>();

  if (network.valid) {
    try {
      const normalized = buildRegionsFromNestedRings(
        network.rooms.map(room => ({ id: room.id, points: room.boundary })),
        tolerance,
        { allowSharedBoundaries: true },
      );
      const assignments = level.roomTopologyAssignments ?? [];
      const assignmentByRing = new Map<string, RoomTopologyAssignment>();
      for (const assignment of assignments) {
        if (!assignment.sourceRingId.trim() || !assignment.roomId.trim() || !assignment.name.trim() ||
            typeof assignment.sourceFingerprint !== "string" ||
            (!assignment.sourceFingerprint.startsWith("ring-v1:") && !assignment.sourceFingerprint.startsWith("region-v2:")) ||
            assignmentByRing.has(assignment.sourceRingId)) {
          throw new Error("Storey contains an invalid or duplicate nested room-topology assignment");
        }
        assignmentByRing.set(assignment.sourceRingId, assignment);
      }

      const hasNestedRings = normalized.some(region => region.holes.length > 0);
      if (!hasNestedRings) {
        for (const assignment of assignments) staleAssignmentIds.add(assignment.sourceRingId);
        rooms = normalized.map((region, index): RoomSpace => {
          const planRegion: RoomBoundaryRegion = {
            outer: region.outer.map(point => [point.x, point.y] as const),
            holes: [],
          };
          return {
            id: "topology:" + levelId + ":" + (index + 1),
            levelId,
            name: "Room " + (index + 1),
            regions: [planRegion],
            boundary: planRegion.outer,
          };
        });
      } else {
        const currentOuterIds = new Set(normalized.map(region => region.sourceOuterRingId));
        for (const assignment of assignments) {
          if (!currentOuterIds.has(assignment.sourceRingId)) staleAssignmentIds.add(assignment.sourceRingId);
        }

        const grouped = new Map<string, { name: string; regions: RoomBoundaryRegion[] }>();
        candidates = normalized.map(region => {
          const planRegion: RoomBoundaryRegion = {
            outer: region.outer.map(point => [point.x, point.y] as const),
            holes: region.holes.map(hole => hole.map(point => [point.x, point.y] as const)),
          };
          const sourceFingerprint = fingerprintNestedRegion(region.outer, region.holes, tolerance);
          const assignment = assignmentByRing.get(region.sourceOuterRingId);
          const status = !assignment ? "unassigned"
            : assignment.sourceFingerprint === sourceFingerprint ? "current" : "stale";
          if (status !== "current") semanticAssignmentsRequired.push(region.sourceOuterRingId);
          if (status === "stale") staleAssignmentIds.add(region.sourceOuterRingId);

          if (status === "current" && assignment) {
            const existing = grouped.get(assignment.roomId);
            if (existing && existing.name !== assignment.name) {
              throw new Error("Conflicting names assigned to semantic room " + assignment.roomId);
            }
            const group = existing ?? { name: assignment.name, regions: [] };
            group.regions.push(planRegion);
            grouped.set(assignment.roomId, group);
          }

          return {
            sourceOuterRingId: region.sourceOuterRingId,
            sourceHoleRingIds: region.sourceHoleRingIds,
            sourceFingerprint,
            region: planRegion,
            ...(assignment ? { assignment } : {}),
            status,
          };
        });

        rooms = [...grouped.entries()]
          .sort(([first], [second]) => first.localeCompare(second))
          .map(([id, group]) => ({ id, levelId, name: group.name, regions: group.regions }));
      }
    } catch (error) {
      issues.push(issueFromError("Nested room-boundary normalization or semantic assignment failed", error));
      rooms = [];
      candidates = [];
      semanticAssignmentsRequired = [];
    }
  }

  let coverage: RoomCoverageReport | undefined;
  if (level.floorRegions && level.floorRegions.length > 0) {
    try {
      coverage = validateRoomBoundaryCoverage(
        toCoverageTarget(level.floorRegions),
        rooms.map(toCoverageSpace),
        tolerance,
      );
    } catch (error) {
      issues.push(issueFromError("Room coverage validation failed", error));
    }
  }
  const staleAssignmentRingIds = [...staleAssignmentIds].sort();
  const invalidTopology = !network.valid || issues.some(issue => issue.code === "INVALID_FACE");
  const semanticAssignmentsValid = semanticAssignmentsRequired.length === 0 && staleAssignmentRingIds.length === 0;
  return {
    levelId,
    rooms,
    issues,
    candidates,
    semanticAssignmentsRequired: [...new Set(semanticAssignmentsRequired)].sort(),
    staleAssignmentRingIds,
    ...(coverage ? { coverage } : {}),
    valid: !invalidTopology && semanticAssignmentsValid && (coverage?.valid ?? true),
  };
}

/**
 * Resolve authored spaces independently per storey. A partially authored
 * building must not suppress topology fallback on its other storeys.
 */
export function resolveRoomSpaces(building: BuildingModel): RoomSpace[] {
  return building.levels.flatMap(level => {
    const authored = building.rooms.filter(room => room.levelId === level.id);
    return authored.length > 0
      ? authored
      : extractRoomsFromWallTopology(building, level.id).rooms;
  });
}

/**
 * Validate a storey's room allocation against its explicit usable floor domain.
 * Authored rooms take precedence on that storey; topology-derived rooms are
 * used only when that storey has no authored room records.
 */
export function validateLevelRoomCoverage(
  building: BuildingModel,
  levelId: LevelId,
  tolerance: GeometryTolerance = DEFAULT_ROOM_GEOMETRY_TOLERANCE,
): LevelRoomCoverageResult {
  const level = building.levels.find(item => item.id === levelId);
  if (!level) throw new Error(`Unknown storey ID: ${levelId}`);
  const authored = building.rooms.filter(room => room.levelId === levelId);
  const source = authored.length > 0 ? "authored" : "topology";
  const extracted = source === "topology"
    ? extractRoomsFromWallTopology(building, levelId, tolerance)
    : undefined;
  const rooms = authored.length > 0 ? authored : extracted!.rooms;
  const semanticAssignmentsRequired = extracted?.semanticAssignmentsRequired ?? [];
  const staleAssignmentRingIds = extracted?.staleAssignmentRingIds ?? [];
  if (!level.floorRegions || level.floorRegions.length === 0) {
    return {
      levelId,
      source,
      rooms,
      valid: null,
      topologyIssues: extracted?.issues ?? [],
      semanticAssignmentsRequired,
      staleAssignmentRingIds,
    };
  }
  const coverage = validateRoomBoundaryCoverage(
    toCoverageTarget(level.floorRegions),
    rooms.map(toCoverageSpace),
    tolerance,
  );
  return {
    levelId,
    source,
    rooms,
    valid: coverage.valid && (extracted?.valid ?? true),
    coverage,
    topologyIssues: extracted?.issues ?? [],
    semanticAssignmentsRequired,
    staleAssignmentRingIds,
  };
}

/** Backwards-compatible report-only helper for callers that require a target. */
export function validateBuildingLevelRoomCoverage(
  building: BuildingModel,
  levelId: LevelId,
  tolerance: GeometryTolerance = DEFAULT_ROOM_GEOMETRY_TOLERANCE,
): RoomCoverageReport {
  const result = validateLevelRoomCoverage(building, levelId, tolerance);
  if (!result.coverage) {
    throw new Error(`Storey ${levelId} has no explicit usable floor boundary; room coverage cannot be inferred`);
  }
  return result.coverage;
}

export interface NestedRoomAssignment {
  /** Stable semantic room ID; multiple disjoint outer rings may share it. */
  roomId: string;
  name: string;
}

/**
 * Convert normalized nested rings into canonical rooms using explicit semantic
 * assignments for every even-depth outer ring. Nested islands are independent
 * regions and must be assigned deliberately; ring depth alone never names a room.
 */
export function assignNestedBoundaryRingsToRooms(
  levelId: LevelId,
  rings: readonly { id: string; points: readonly Point2[] }[],
  assignments: Readonly<Record<string, NestedRoomAssignment>>,
  tolerance: GeometryTolerance = DEFAULT_ROOM_GEOMETRY_TOLERANCE,
  options: NestedRingOptions = {},
): RoomSpace[] {
  const normalized = buildRegionsFromNestedRings(rings, tolerance, options);
  const grouped = new Map<string, { name: string; regions: RoomBoundaryRegion[] }>();
  for (const region of normalized) {
    const assignment = assignments[region.sourceOuterRingId];
    if (!assignment || !assignment.roomId.trim() || !assignment.name.trim()) {
      throw new Error(`Missing semantic room assignment for outer boundary ring ${region.sourceOuterRingId}`);
    }
    const existing = grouped.get(assignment.roomId);
    if (existing && existing.name !== assignment.name) {
      throw new Error(`Conflicting names assigned to semantic room ${assignment.roomId}`);
    }
    const value = existing ?? { name: assignment.name, regions: [] };
    value.regions.push({
      outer: region.outer.map(point => [point.x, point.y] as const),
      holes: region.holes.map(hole => hole.map(point => [point.x, point.y] as const)),
    });
    grouped.set(assignment.roomId, value);
  }
  return [...grouped.entries()]
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([id, value]) => ({
      id,
      levelId,
      name: value.name,
      regions: value.regions,
    }));
}
