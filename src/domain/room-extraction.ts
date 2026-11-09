import type { BuildingModel, LevelId, RoomSpace } from "./building";
import { buildWallNetwork, type WallNetworkIssue } from "../geometry/wall-network";
import { validateRoomBoundaryCoverage, type RoomCoverageRegion, type RoomCoverageReport } from "../geometry/room-coverage";
import type { GeometryTolerance } from "../geometry/primitives";
import { buildRegionsFromNestedRings, type SourceBoundaryRing } from "../geometry/nested-room-rings";

export interface RoomExtractionResult {
  levelId: LevelId;
  rooms: RoomSpace[];
  issues: WallNetworkIssue[];
  valid: boolean;
}

/**
 * Extract bounded room faces from a storey's wall centreline graph.
 * This is deliberately conservative: open endpoints are reported, collinear
 * overlaps/degenerate walls invalidate extraction, and only closed bounded
 * simple faces emitted by the planar graph become rooms.
 */
export function extractRoomsFromWallTopology(
  building: BuildingModel,
  levelId: LevelId,
): RoomExtractionResult {
  const walls = building.walls.filter(wall => wall.levelId === levelId);
  const network = buildWallNetwork(
    walls.map(wall => ({
      id: wall.id,
      a: { x: wall.start[0], y: wall.start[1] },
      b: { x: wall.end[0], y: wall.end[1] },
    })),
    { linear: 1e-7, area: 1e-9 },
  );
  const rooms = network.valid
    ? network.rooms.map((face, index): RoomSpace => ({
        id: `topology:${levelId}:${index + 1}`,
        levelId,
        name: `Room ${index + 1}`,
        boundary: face.boundary.map(point => [point.x, point.y] as const),
      }))
    : [];
  return { levelId, rooms, issues: network.issues, valid: network.valid };
}

/** Resolve authored spaces first; derive them from wall topology when absent. */
export function resolveRoomSpaces(building: BuildingModel): RoomSpace[] {
  if (building.rooms.length > 0) return [...building.rooms];
  return building.levels.flatMap(level => extractRoomsFromWallTopology(building, level.id).rooms);
}


function coverageRegions(room: RoomSpace): RoomCoverageRegion[] {
  if (room.regions) {
    return room.regions.map(region => ({
      outer: region.outer.map(([x, y]) => ({ x, y })),
      holes: region.holes.map(hole => hole.map(([x, y]) => ({ x, y }))),
    }));
  }
  if (room.boundary) {
    return [{ outer: room.boundary.map(([x, y]) => ({ x, y })), holes: [] }];
  }
  if (room.bounds) {
    const [left, bottom, right, top] = room.bounds;
    return [{
      outer: [{ x: left, y: bottom }, { x: right, y: bottom }, { x: right, y: top }, { x: left, y: top }],
      holes: [],
    }];
  }
  return [];
}

/**
 * Validate all authored or topology-derived rooms on one storey against its
 * explicitly modeled usable floor regions. No boundary is inferred from walls.
 */
export function validateBuildingLevelRoomCoverage(
  building: BuildingModel,
  levelId: LevelId,
  tolerance: GeometryTolerance = { linear: 1e-7, area: 1e-9 },
): RoomCoverageReport {
  const level = building.levels.find(item => item.id === levelId);
  if (!level) throw new Error(`Unknown storey: ${levelId}`);
  if (!level.floorRegions || level.floorRegions.length === 0) {
    throw new Error(`Storey ${levelId} has no explicit usable floor boundary; room coverage cannot be inferred`);
  }
  const rooms = resolveRoomSpaces(building).filter(room => room.levelId === levelId);
  return validateRoomBoundaryCoverage(
    {
      regions: level.floorRegions.map(region => ({
        outer: region.outer.map(([x, y]) => ({ x, y })),
        holes: region.holes.map(hole => hole.map(([x, y]) => ({ x, y }))),
      })),
    },
    rooms.map(room => ({ id: room.id, regions: coverageRegions(room) })),
    tolerance,
  );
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
  rings: readonly SourceBoundaryRing[],
  assignments: Readonly<Record<string, NestedRoomAssignment>>,
  tolerance: GeometryTolerance = { linear: 1e-7, area: 1e-9 },
): RoomSpace[] {
  const normalized = buildRegionsFromNestedRings(rings, tolerance);
  const grouped = new Map<string, { name: string; regions: NonNullable<RoomSpace["regions"]>[number][] }>();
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
