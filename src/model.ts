/**
 * The canonical house model. Every dimension is in metres.
 * The browser app and the MCP server both read this one shape.
 */

export type OpeningType = "door" | "window" | "arch";

export interface Opening {
  id: string;
  type: OpeningType;
  /** Start along the wall's long axis, in world metres. */
  from: number;
  /** End along the wall's long axis, in world metres. */
  to: number;
  /** Height above the level floor, in metres. Default depends on the type. */
  sill?: number;
  /** Top of the opening above the level floor, in metres. */
  head?: number;
}

export interface Wall {
  id: string;
  level: string;
  x0: number;
  x1: number;
  z0: number;
  z1: number;
  /** Wall height above the level floor. Default: ceiling - floor. */
  height?: number;
  /** Material key: render, paint, concrete, glass. */
  material?: string;
  openings?: Opening[];
}

export interface Level {
  id: string;
  name: string;
  /** Structural top of the slab below this floor. */
  elevation: number;
  /** Finished floor height. People stand here. */
  floor: number;
  /** Ceiling height. Walls stop here. */
  ceiling: number;
}

export interface Room {
  id: string;
  level: string;
  name: string;
  /** Rectangles [x0, x1, z0, z1] in metres. */
  rects: number[][];
  finish: string;
  note?: string;
}

export interface Furniture {
  id: string;
  level: string;
  room: string;
  type: string;
  /** Centre of the item on plan. */
  x: number;
  z: number;
  w: number;
  d: number;
  h: number;
  rot?: number;
}

export interface Stair {
  id: string;
  from: string;
  to: string;
  x0: number;
  x1: number;
  z0: number;
  z1: number;
  risers: number;
  /** True when the stair climbs from z0 to z1 instead of the default z1 to z0. */
  flip?: boolean;
}

export interface House {
  version: number;
  name: string;
  units: "m";
  plot: { x0: number; x1: number; z0: number; z1: number };
  levels: Level[];
  walls: Wall[];
  rooms: Room[];
  furniture: Furniture[];
  stairs: Stair[];
}

/** Default sill for each opening type, in metres above the floor. */
export const DEFAULT_SILL: Record<OpeningType, number> = { door: 0, window: 0.9, arch: 0 };
/** Default head for each opening type, in metres above the floor. */
export const DEFAULT_HEAD: Record<OpeningType, number> = { door: 2.1, window: 2.3, arch: 2.4 };

export function levelOf(house: House, id: string): Level {
  const level = house.levels.find((item) => item.id === id);
  if (!level) throw new Error(`Unknown level: ${id}`);
  return level;
}

export function levelName(house: House, id: string): string {
  return house.levels.find((item) => item.id === id)?.name ?? id;
}

export function wallAxis(wall: Wall): "x" | "z" {
  return wall.x1 - wall.x0 >= wall.z1 - wall.z0 ? "x" : "z";
}

export function wallSpan(wall: Wall): [number, number] {
  return wallAxis(wall) === "x" ? [wall.x0, wall.x1] : [wall.z0, wall.z1];
}

export function wallLength(wall: Wall): number {
  const [a0, a1] = wallSpan(wall);
  return Math.abs(a1 - a0);
}

export function wallHeight(house: House, wall: Wall): number {
  const level = levelOf(house, wall.level);
  return wall.height ?? level.ceiling - level.floor;
}

export function roomArea(room: Room): number {
  return room.rects.reduce((sum, [x0, x1, z0, z1]) => sum + (x1 - x0) * (z1 - z0), 0);
}

export function roomSize(room: Room): string {
  const [x0, x1, z0, z1] = room.rects[0];
  return `${(x1 - x0).toFixed(1)} × ${(z1 - z0).toFixed(1)} m`;
}

export function roomsOfLevel(house: House, levelId: string): Room[] {
  return house.rooms.filter((room) => room.level === levelId);
}

/** Centre of the room's first rectangle. */
export function roomCentre(room: Room): { x: number; z: number } {
  const [x0, x1, z0, z1] = room.rects[0];
  return { x: (x0 + x1) / 2, z: (z0 + z1) / 2 };
}

/** Point test against every rectangle of the room. */
export function roomContains(room: Room, x: number, z: number): boolean {
  return room.rects.some(([x0, x1, z0, z1]) => x >= x0 && x <= x1 && z >= z0 && z <= z1);
}

/** Validation. Returns plain messages. An empty list means the model is clean. */
export function validateHouse(house: House): string[] {
  const issues: string[] = [];

  if (house.units !== "m") issues.push("Units must be metres.");
  if (!Array.isArray(house.levels) || house.levels.length === 0) issues.push("At least one level is required.");

  const levelIds = new Set<string>();
  for (const level of house.levels) {
    if (levelIds.has(level.id)) issues.push(`Duplicate level id: ${level.id}`);
    levelIds.add(level.id);
    if (!(level.floor < level.ceiling)) issues.push(`Level ${level.id}: floor must be below ceiling.`);
    if (level.floor < level.elevation) issues.push(`Level ${level.id}: floor must not be below elevation.`);
  }

  const wallIds = new Set<string>();
  for (const wall of house.walls) {
    if (wallIds.has(wall.id)) issues.push(`Duplicate wall id: ${wall.id}`);
    wallIds.add(wall.id);
    if (!levelIds.has(wall.level)) issues.push(`Wall ${wall.id}: unknown level ${wall.level}.`);

    const values = [wall.x0, wall.x1, wall.z0, wall.z1];
    if (!values.every(Number.isFinite)) issues.push(`Wall ${wall.id}: coordinates must be finite.`);
    if (wall.x1 <= wall.x0) issues.push(`Wall ${wall.id}: x1 must be greater than x0.`);
    if (wall.z1 <= wall.z0) issues.push(`Wall ${wall.id}: z1 must be greater than z0.`);

    const [a0, a1] = wallSpan(wall);
    const height = wallHeightQuiet(house, wall);
    const openingIds = new Set<string>();
    let previousEnd = -Infinity;
    const ordered = [...(wall.openings ?? [])].sort((a, b) => a.from - b.from);
    for (const opening of ordered) {
      if (openingIds.has(opening.id)) issues.push(`Wall ${wall.id}: duplicate opening id ${opening.id}.`);
      openingIds.add(opening.id);
      if (opening.from < a0 - 1e-6 || opening.to > a1 + 1e-6) {
        issues.push(`Opening ${opening.id} on ${wall.id} sticks out of the wall.`);
      }
      if (opening.to <= opening.from) issues.push(`Opening ${opening.id} on ${wall.id}: end must be after start.`);
      if (opening.from < previousEnd - 1e-6) issues.push(`Opening ${opening.id} on ${wall.id} overlaps another opening.`);
      previousEnd = opening.to;
      const sill = opening.sill ?? DEFAULT_SILL[opening.type];
      const head = opening.head ?? DEFAULT_HEAD[opening.type];
      if (sill < 0) issues.push(`Opening ${opening.id} on ${wall.id}: sill must not be negative.`);
      if (head <= sill) issues.push(`Opening ${opening.id} on ${wall.id}: head must be above the sill.`);
      if (height !== null && head > height + 1e-6) issues.push(`Opening ${opening.id} on ${wall.id}: head is above the wall top.`);
    }
  }

  const roomIds = new Set<string>();
  for (const room of house.rooms) {
    if (roomIds.has(room.id)) issues.push(`Duplicate room id: ${room.id}`);
    roomIds.add(room.id);
    if (!levelIds.has(room.level)) issues.push(`Room ${room.id}: unknown level ${room.level}.`);
    if (room.rects.length === 0) issues.push(`Room ${room.id}: at least one rectangle is required.`);
    for (const [x0, x1, z0, z1] of room.rects) {
      if (![x0, x1, z0, z1].every(Number.isFinite)) issues.push(`Room ${room.id}: coordinates must be finite.`);
      else if (x1 <= x0 || z1 <= z0) issues.push(`Room ${room.id}: rectangle is empty or inverted.`);
    }
  }

  const furnitureIds = new Set<string>();
  for (const item of house.furniture) {
    if (furnitureIds.has(item.id)) issues.push(`Duplicate furniture id: ${item.id}`);
    furnitureIds.add(item.id);
    if (!roomIds.has(item.room)) issues.push(`Furniture ${item.id}: unknown room ${item.room}.`);
    if (!levelIds.has(item.level)) issues.push(`Furniture ${item.id}: unknown level ${item.level}.`);
    if (!(item.w > 0 && item.d > 0 && item.h > 0)) issues.push(`Furniture ${item.id}: size must be positive.`);
    if (!Number.isFinite(item.x) || !Number.isFinite(item.z)) issues.push(`Furniture ${item.id}: position must be finite.`);
  }

  for (const stair of house.stairs) {
    if (!levelIds.has(stair.from) || !levelIds.has(stair.to)) issues.push(`Stair ${stair.id}: unknown level.`);
    if (stair.risers < 2) issues.push(`Stair ${stair.id}: at least two risers are required.`);
    if (stair.x1 <= stair.x0 || stair.z1 <= stair.z0) issues.push(`Stair ${stair.id}: footprint is empty.`);
  }

  return issues;
}

function wallHeightQuiet(house: House, wall: Wall): number | null {
  const level = house.levels.find((item) => item.id === wall.level);
  if (!level) return null;
  return wall.height ?? level.ceiling - level.floor;
}
