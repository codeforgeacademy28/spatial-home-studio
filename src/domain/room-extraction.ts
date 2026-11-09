import type { BuildingModel, LevelId, PlanRegion2D, RoomSpace } from "./building";
import { buildRegionsFromNestedRings } from "../geometry/nested-room-rings";
import {
  validateRoomBoundaryCoverage,
  type RoomCoverageRegion,
  type RoomCoverageReport,
  type RoomCoverageSpace,
  type RoomCoverageTarget,
} from "../geometry/room-coverage";
import { buildWallNetwork, type WallNetworkIssue } from "../geometry/wall-network";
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
  /** Null means the level has no explicit roomCoverageTarget and was not coverage-checked. */
  valid: boolean | null;
  coverage?: RoomCoverageReport;
  topologyIssues: WallNetworkIssue[];
}

function toPoint(point: readonly [number, number]): Point2 {
  return { x: point[0], y: point[1] };
}

function toCoverageRegion(region: PlanRegion2D): RoomCoverageRegion {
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

function toCoverageTarget(regions: readonly PlanRegion2D[]): RoomCoverageTarget {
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
 * Extract bounded room faces from a storey's wall centreline graph, then
 * normalize strict nesting into outer/hole regions. Adjacent faces may share
 * wall edges; point-only contacts, crossings and invalid rings are rejected.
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
        const planRegion: PlanRegion2D = {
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
  if (level.roomCoverageTarget) {
    try {
      coverage = validateRoomBoundaryCoverage(
        toCoverageTarget(level.roomCoverageTarget),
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
 * Validate the explicit room-allocation domain for one storey. Authored rooms
 * take precedence on that storey; when none exist, topology-derived rooms are
 * used. A missing target is reported as not checked—never inferred.
 */
export function validateLevelRoomCoverage(
  building: BuildingModel,
  levelId: LevelId,
  tolerance: GeometryTolerance = DEFAULT_ROOM_GEOMETRY_TOLERANCE,
): LevelRoomCoverageResult {
  const level = building.levels.find(item => item.id === levelId);
  if (!level) throw new Error(`Unknown storey ID: ${levelId}`);
  const authored = building.rooms.filter(room => room.levelId === levelId);
  if (authored.length === 0) {
    const extracted = extractRoomsFromWallTopology(building, levelId, tolerance);
    return {
      levelId,
      source: "topology",
      rooms: extracted.rooms,
      valid: level.roomCoverageTarget ? extracted.valid : null,
      ...(extracted.coverage ? { coverage: extracted.coverage } : {}),
      topologyIssues: extracted.issues,
    };
  }
  if (!level.roomCoverageTarget) {
    return { levelId, source: "authored", rooms: authored, valid: null, topologyIssues: [] };
  }
  const coverage = validateRoomBoundaryCoverage(
    toCoverageTarget(level.roomCoverageTarget),
    authored.map(toCoverageSpace),
    tolerance,
  );
  return {
    levelId,
    source: "authored",
    rooms: authored,
    valid: coverage.valid,
    coverage,
    topologyIssues: [],
  };
}

/** Resolve authored spaces per storey first; derive only storeys with no authored rooms. */
export function resolveRoomSpaces(building: BuildingModel): RoomSpace[] {
  return building.levels.flatMap(level => {
    const authored = building.rooms.filter(room => room.levelId === level.id);
    return authored.length > 0 ? authored : extractRoomsFromWallTopology(building, level.id).rooms;
  });
}
