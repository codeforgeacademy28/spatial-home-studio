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
  /** Optional tint, as #rrggbb. Replaces the main colour of the item. */
  color?: string;
}

export type StairShape = "straight" | "L" | "U";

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
  /** straight (default), L with a quarter landing, or U with a half landing. */
  shape?: StairShape;
  /** Which way an L stair turns, as seen by the person climbing. Default: left. */
  turn?: "left" | "right";
}

export type RoofType = "flat" | "gable" | "hip" | "shed";

export interface Roof {
  type: RoofType;
  /** Level whose ceiling the roof sits on. Default: the highest level. */
  level?: string;
  /** Footprint [x0, x1, z0, z1] of the walls below. Default: the walls of that level. */
  rect?: number[];
  /** How far the roof reaches past the walls, in metres. Default 0.4. */
  overhang?: number;
  /** Slope in degrees for gable, hip and shed roofs. */
  pitch?: number;
  /** Direction of the ridge for gable and hip roofs. Default: along the longer side. */
  ridge?: "x" | "z";
  /** Shed roofs only: the side that is high. Default z1, the back of the house. */
  high?: "x0" | "x1" | "z0" | "z1";
  /** Flat roofs only: parapet height in metres. 0 gives a bare slab. */
  parapet?: number;
  /** Material key: roofTile, roofDark, metal, concrete. */
  material?: string;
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
  roof?: Roof;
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


export const ROOF_TYPES: RoofType[] = ["flat", "gable", "hip", "shed"];
export const STAIR_SHAPES: StairShape[] = ["straight", "L", "U"];

/**
 * The level a roof sits on: the one named, or the highest level that has walls
 * or rooms. An empty upper level, such as the unused one in a new plan, is skipped.
 */
export function roofLevel(house: House, roof: Roof): Level | null {
  if (roof.level) return house.levels.find((level) => level.id === roof.level) ?? null;
  const highestFirst = [...house.levels].sort((a, b) => b.floor - a.floor);
  const used = highestFirst.find((level) => house.walls.some((wall) => wall.level === level.id) || house.rooms.some((room) => room.level === level.id));
  return used ?? highestFirst[0] ?? null;
}

/** Footprint of the walls below the roof, as [x0, x1, z0, z1], or null when there is none. */
export function roofFootprint(house: House, roof: Roof): number[] | null {
  if (roof.rect && roof.rect.length === 4) return roof.rect;
  const level = roofLevel(house, roof);
  if (!level) return null;
  const boxes: number[][] = house.walls.filter((wall) => wall.level === level.id).map((wall) => [wall.x0, wall.x1, wall.z0, wall.z1]);
  if (boxes.length === 0) for (const room of house.rooms) if (room.level === level.id) boxes.push(...room.rects);
  if (boxes.length === 0) return null;
  return [
    Math.min(...boxes.map((b) => b[0])),
    Math.max(...boxes.map((b) => b[1])),
    Math.min(...boxes.map((b) => b[2])),
    Math.max(...boxes.map((b) => b[3])),
  ];
}

/** Rise of each riser and tread depth of a stair, in metres. */
export function stairRiser(house: House, stair: Stair): number {
  const lower = house.levels.find((level) => level.id === stair.from);
  const upper = house.levels.find((level) => level.id === stair.to);
  if (!lower || !upper || stair.risers < 1) return NaN;
  return (upper.floor - lower.floor) / stair.risers;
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
    if (item.color !== undefined && !/^#[0-9a-fA-F]{6}$/.test(item.color)) issues.push(`Furniture ${item.id}: color must be #rrggbb.`);
  }

  for (const stair of house.stairs) {
    if (!levelIds.has(stair.from) || !levelIds.has(stair.to)) issues.push(`Stair ${stair.id}: unknown level.`);
    if (stair.risers < 2) issues.push(`Stair ${stair.id}: at least two risers are required.`);
    if (stair.x1 <= stair.x0 || stair.z1 <= stair.z0) issues.push(`Stair ${stair.id}: footprint is empty.`);
    if (stair.shape !== undefined && !STAIR_SHAPES.includes(stair.shape)) issues.push(`Stair ${stair.id}: shape must be straight, L or U.`);
    if (stair.turn !== undefined && stair.turn !== "left" && stair.turn !== "right") issues.push(`Stair ${stair.id}: turn must be left or right.`);
    const lower = house.levels.find((level) => level.id === stair.from);
    const upper = house.levels.find((level) => level.id === stair.to);
    if (lower && upper && !(upper.floor > lower.floor)) issues.push(`Stair ${stair.id}: the upper level must be higher than the lower one.`);
    if (!Number.isInteger(stair.risers)) issues.push(`Stair ${stair.id}: risers must be a whole number.`);
  }

  if (house.roof) {
    const roof = house.roof;
    if (!ROOF_TYPES.includes(roof.type)) issues.push("Roof: type must be flat, gable, hip or shed.");
    if (roof.level && !levelIds.has(roof.level)) issues.push(`Roof: unknown level ${roof.level}.`);
    if (roof.overhang !== undefined && !(roof.overhang >= 0 && roof.overhang <= 3)) issues.push("Roof: overhang must be between 0 and 3 m.");
    if (roof.pitch !== undefined && !(roof.pitch >= 3 && roof.pitch <= 60)) issues.push("Roof: pitch must be between 3 and 60 degrees.");
    if (roof.parapet !== undefined && !(roof.parapet >= 0 && roof.parapet <= 2)) issues.push("Roof: parapet must be between 0 and 2 m.");
    if (roof.ridge !== undefined && roof.ridge !== "x" && roof.ridge !== "z") issues.push("Roof: ridge must be x or z.");
    if (roof.high !== undefined && !["x0", "x1", "z0", "z1"].includes(roof.high)) issues.push("Roof: high must be x0, x1, z0 or z1.");
    if (roof.rect !== undefined) {
      const [x0, x1, z0, z1] = roof.rect;
      if (roof.rect.length !== 4 || ![x0, x1, z0, z1].every(Number.isFinite) || x1 <= x0 || z1 <= z0) issues.push("Roof: rect must be [x0, x1, z0, z1] with positive size.");
    } else if (levelIds.size && !roofFootprint(house, roof)) {
      issues.push("Roof: there are no walls or rooms on its level to cover.");
    }
  }

  return issues;
}

function wallHeightQuiet(house: House, wall: Wall): number | null {
  const level = house.levels.find((item) => item.id === wall.level);
  if (!level) return null;
  return wall.height ?? level.ceiling - level.floor;
}

/**
 * Soft checks. They never block a build, because a model can be buildable and
 * still be awkward: a steep stair, a chair outside its room, a stair with a
 * floor over its head.
 */
export function checkHouse(house: House): string[] {
  const notes: string[] = [];

  for (const stair of house.stairs) {
    const riser = stairRiser(house, stair);
    if (!Number.isFinite(riser)) continue;
    const shape = stair.shape ?? "straight";
    const rect: [number, number] = [stair.x1 - stair.x0, stair.z1 - stair.z0];
    const run = shape === "straight" ? rect[1] : shape === "L" ? rect[0] + rect[1] : rect[1] * 2;
    const tread = run / Math.max(1, stair.risers);
    if (riser > 0.2) notes.push(`Stair ${stair.id}: risers are ${(riser * 100).toFixed(0)} cm. Over 20 cm feels steep. Add risers or a longer footprint.`);
    if (riser < 0.12) notes.push(`Stair ${stair.id}: risers are only ${(riser * 100).toFixed(0)} cm.`);
    if (shape === "straight" && tread < 0.22) notes.push(`Stair ${stair.id}: treads are ${(tread * 100).toFixed(1)} cm deep. Under 22 cm is tight.`);
    const comfort = 2 * riser + tread;
    if (shape === "straight" && (comfort < 0.54 || comfort > 0.7)) {
      notes.push(`Stair ${stair.id}: 2 × riser + tread is ${(comfort * 100).toFixed(0)} cm. About 60 to 65 cm walks comfortably.`);
    }
    if (stair.x1 - stair.x0 < 0.8) notes.push(`Stair ${stair.id}: under 0.8 m wide.`);

    for (const room of house.rooms) {
      if (room.level !== stair.to) continue;
      let overlap = 0;
      for (const [x0, x1, z0, z1] of room.rects) {
        const w = Math.min(x1, stair.x1) - Math.max(x0, stair.x0);
        const d = Math.min(z1, stair.z1) - Math.max(z0, stair.z0);
        if (w > 0 && d > 0) overlap += w * d;
      }
      if (overlap > 0.3) notes.push(`Stair ${stair.id}: room "${room.name}" on the level above covers ${overlap.toFixed(1)} m² of the stair, so the stair would run into a ceiling.`);
    }
  }

  for (const item of house.furniture) {
    const room = house.rooms.find((candidate) => candidate.id === item.room);
    if (room && !roomContains(room, item.x, item.z)) notes.push(`Furniture ${item.id} (${item.type}) is outside room "${room.name}".`);
  }

  const byLevel = new Map<string, Wall[]>();
  for (const wall of house.walls) byLevel.set(wall.level, [...(byLevel.get(wall.level) ?? []), wall]);
  for (const [level, walls] of byLevel) {
    for (let a = 0; a < walls.length; a++) {
      for (let b = a + 1; b < walls.length; b++) {
        const first = walls[a];
        const second = walls[b];
        if (wallAxis(first) !== wallAxis(second)) continue;
        const w = Math.min(first.x1, second.x1) - Math.max(first.x0, second.x0);
        const d = Math.min(first.z1, second.z1) - Math.max(first.z0, second.z0);
        if (w > 0.05 && d > 0.05) notes.push(`Walls ${first.id} and ${second.id} overlap on ${level}.`);
      }
    }
  }

  return notes;
}
