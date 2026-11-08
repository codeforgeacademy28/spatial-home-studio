import type { BuildingModel, LevelId, RoomSpace } from "./building";
import { buildWallNetwork, type WallNetworkIssue } from "../geometry/wall-network";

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
