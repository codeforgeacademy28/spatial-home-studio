import type { BuildingModel, LevelId, RoomSpace, Wall } from "./building";
import { resolveRoomSpaces } from "./room-extraction";

export const EXTERIOR_ROOM_ID = "exterior";
export interface RoomConnection { id: string; fromRoomId: string; toRoomId: string; kind: "door" | "stair" | "exterior"; elementId: string }
export interface RoomGraph { roomIds: string[]; connections: RoomConnection[]; adjacency: Map<string, string[]> }

function pointOnSegment(x: number, z: number, a: readonly [number, number], b: readonly [number, number]): boolean {
  const cross = (x - a[0]) * (b[1] - a[1]) - (z - a[1]) * (b[0] - a[0]);
  if (Math.abs(cross) > 1e-9) return false;
  const dot = (x - a[0]) * (b[0] - a[0]) + (z - a[1]) * (b[1] - a[1]);
  const lengthSquared = (b[0] - a[0]) ** 2 + (b[1] - a[1]) ** 2;
  return dot >= -1e-9 && dot <= lengthSquared + 1e-9;
}

type RingLocation = "inside" | "outside" | "boundary";

function locateInRing(x: number, z: number, ring: readonly (readonly [number, number])[]): RingLocation {
  if (ring.length < 3) return "outside";
  let inside = false;
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
    const a = ring[j], b = ring[i];
    if (pointOnSegment(x, z, a, b)) return "boundary";
    const crosses = (a[1] > z) !== (b[1] > z);
    if (crosses && x < (b[0] - a[0]) * (z - a[1]) / (b[1] - a[1]) + a[0]) inside = !inside;
  }
  return inside ? "inside" : "outside";
}

function pointInRegion(x: number, z: number, outer: readonly (readonly [number, number])[],
  holes: readonly (readonly (readonly [number, number])[])[]): boolean {
  const outerLocation = locateInRing(x, z, outer);
  if (outerLocation === "outside") return false;
  if (outerLocation === "boundary") return true;
  for (const hole of holes) {
    const holeLocation = locateInRing(x, z, hole);
    // Hole interiors and their boundary are not part of the room.
    if (holeLocation !== "outside") return false;
  }
  return true;
}

export function pointInRoom(x: number, z: number, room: RoomSpace): boolean {
  if (room.regions) {
    return room.regions.some(region => pointInRegion(x, z, region.outer, region.holes));
  }
  if (room.boundary && room.boundary.length >= 3) {
    return locateInRing(x, z, room.boundary) !== "outside";
  }
  if (!room.bounds) return false;
  return x > room.bounds[0] && x < room.bounds[2] && z > room.bounds[1] && z < room.bounds[3];
}

export function roomContainingPoint(x: number, z: number, levelId: LevelId, rooms: readonly RoomSpace[]): RoomSpace | undefined {
  return rooms.find(room => room.levelId === levelId && pointInRoom(x, z, room));
}

function wallById(building: BuildingModel, id: string): Wall | undefined {
  return building.walls.find(wall => wall.id === id);
}

/** Build deterministic room connectivity from explicitly hosted doors and stair endpoints. */
export function buildRoomGraph(building: BuildingModel): RoomGraph {
  const rooms = resolveRoomSpaces(building);
  const connections: RoomConnection[] = [];
  for (const opening of building.openings) {
    if (opening.kind !== "door") continue;
    const wall = wallById(building, opening.hostWallId);
    if (!wall) continue;
    const dx = wall.end[0] - wall.start[0], dz = wall.end[1] - wall.start[1];
    const length = Math.hypot(dx, dz);
    if (length <= 1e-9) continue;
    const along = opening.offset + opening.width / 2;
    const cx = wall.start[0] + dx / length * along;
    const cz = wall.start[1] + dz / length * along;
    const nx = -dz / length, nz = dx / length;
    const clearance = wall.thickness / 2 + 0.08;
    const a = roomContainingPoint(cx + nx * clearance, cz + nz * clearance, wall.levelId, rooms);
    const b = roomContainingPoint(cx - nx * clearance, cz - nz * clearance, wall.levelId, rooms);
    if (a && b && a.id !== b.id) {
      connections.push({ id: "door:" + opening.id, fromRoomId: a.id, toRoomId: b.id, kind: "door", elementId: opening.id });
    } else if (a || b) {
      const room = a ?? b!;
      connections.push({ id: "exterior:" + opening.id, fromRoomId: room.id, toRoomId: EXTERIOR_ROOM_ID, kind: "exterior", elementId: opening.id });
    }
  }
  for (const stair of building.stairs) {
    const from = roomContainingPoint(stair.start[0], stair.start[1], stair.fromLevelId, rooms);
    const to = roomContainingPoint(stair.end[0], stair.end[1], stair.toLevelId, rooms);
    if (from && to && from.id !== to.id) connections.push({ id: "stair:" + stair.id, fromRoomId: from.id, toRoomId: to.id, kind: "stair", elementId: stair.id });
  }
  connections.sort((a, b) => a.id < b.id ? -1 : a.id > b.id ? 1 : 0);
  const adjacency = new Map<string, string[]>([...rooms.map(room => [room.id, []] as [string, string[]]), [EXTERIOR_ROOM_ID, []]]);
  for (const edge of connections) {
    adjacency.get(edge.fromRoomId)?.push(edge.toRoomId);
    adjacency.get(edge.toRoomId)?.push(edge.fromRoomId);
  }
  for (const neighbors of adjacency.values()) neighbors.sort();
  return { roomIds: [...rooms.map(room => room.id), EXTERIOR_ROOM_ID].sort(), connections, adjacency };
}

export function reachableRooms(graph: RoomGraph, startRoomId: string): string[] {
  if (!graph.adjacency.has(startRoomId)) return [];
  const visited = new Set<string>([startRoomId]);
  const queue = [startRoomId];
  for (let cursor = 0; cursor < queue.length; cursor += 1) {
    for (const next of graph.adjacency.get(queue[cursor]) ?? []) {
      if (visited.has(next)) continue;
      visited.add(next);
      queue.push(next);
    }
  }
  return [...visited].sort();
}
/** Return the shortest deterministic room route, or null when no path exists. */
export function findRoomRoute(graph: RoomGraph, startRoomId: string, targetRoomId: string): string[] | null {
  if (!graph.adjacency.has(startRoomId) || !graph.adjacency.has(targetRoomId)) return null;
  const previous = new Map<string, string | null>([[startRoomId, null]]);
  const queue = [startRoomId];
  for (let cursor = 0; cursor < queue.length && !previous.has(targetRoomId); cursor += 1) {
    for (const next of graph.adjacency.get(queue[cursor]) ?? []) {
      if (previous.has(next)) continue;
      previous.set(next, queue[cursor]);
      queue.push(next);
    }
  }
  if (!previous.has(targetRoomId)) return null;
  const route: string[] = [];
  let current: string | null = targetRoomId;
  while (current !== null) { route.push(current); current = previous.get(current) ?? null; }
  return route.reverse();
}