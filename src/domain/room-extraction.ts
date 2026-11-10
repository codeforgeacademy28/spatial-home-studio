import type { BuildingModel, LevelId, RoomBoundaryRegion, RoomSpace } from "./building";
import { buildWallNetwork, type WallNetworkIssue } from "../geometry/wall-network";
import {
  validateRoomBoundaryCoverage,
  type RoomCoverageRegion,
  type RoomCoverageReport,
  type RoomCoverageSpace,
  type RoomCoverageTarget,
} from "../geometry/room-coverage";
import { buildRegionsFromNestedRings } from "../geometry/nested-room-rings";
import type { GeometryTolerance, Point2 } from "../geometry/primitives";

export const DEFAULT_ROOM_GEOMETRY_TOLERANCE: GeometryTolerance = {
  linear: 1e-7,
  area: 1e-9,
};

export interface RoomExtractionResult {
  levelId: LevelId;
  rooms: RoomSpace[];
  issues: WallNetworkIssue[];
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
 * Extract bounded room faces and normalize their shared-edge/nested topology.
 * Shared edges are accepted only for adjacent faces with opposite interior
 * sides; point-only contacts and touching nested rings remain invalid.
 *
 * Ring depth is geometric, not semantic: courtyard-vs-room intent still needs
 * authored assignment. Generated names are placeholders, never classifications.
 */
export function extractRoomsFromWallTopology(
  building: BuildingModel,
  levelId: LevelId,
  tolerance: GeometryTolerance = DEFAULT_ROOM_GEOMETRY_TOLERANCE,
): RoomExtractionResult {
  const level = building.levels.find(item => item.id === levelId);
  if (!level) throw new Error(`Unknown storey ID: ${levelId}`);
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
  if (network.valid) {
    try {
      const regions = buildRegionsFromNestedRings(
        network.rooms.map(room => ({ id: room.id, points: room.boundary })),
        tolerance,
        { allowSharedBoundaries: true },
      );
      rooms = regions.map((region, index): RoomSpace => {
        const planRegion: RoomBoundaryRegion = {
          outer: region.outer.map(point => [point.x, point.y] as const),
          holes: region.holes.map(hole => hole.map(point => [point.x, point.y] as const)),
        };
        return {
          id: `topology:${levelId}:${index + 1}`,
          levelId,
          name: `Room ${index + 1}`,
          regions: [planRegion],
          ...(planRegion.holes.length === 0 ? { boundary: planRegion.outer } : {}),
        };
      });
    } catch (error) {
      issues.push(issueFromError("Nested room-boundary normalization failed", error));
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
  const invalidTopology = !network.valid || issues.some(issue => issue.code === "INVALID_FACE");
  return {
    levelId,
    rooms,
    issues,
    ...(coverage ? { coverage } : {}),
    valid: !invalidTopology && (coverage?.valid ?? true),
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
  if (!level.floorRegions || level.floorRegions.length === 0) {
    return {
      levelId,
      source,
      rooms,
      valid: null,
      ...(extracted ? { topologyIssues: extracted.issues } : { topologyIssues: [] }),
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
): RoomSpace[] {
  const normalized = buildRegionsFromNestedRings(rings, tolerance);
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
