/**
 * Blueprint documents: a 2D tracing of a real floor plan, and the conversion
 * from that tracing to the canonical 3D house model in `model.ts`.
 *
 * A blueprint holds one drawing per level. It is plain data, so it can be
 * saved, exported and handed to an agent.
 */

import { validateHouse, type Furniture, type House, type Opening, type Room, type Stair, type Wall } from "./model";

export type BpOpeningKind = "door" | "window" | "arch";

/** A plan image placed in world metres. x/z is the top-left corner. */
export interface BpImage {
  dataUrl: string;
  x: number;
  z: number;
  /** Image width in world metres. Height follows the image aspect. */
  width: number;
  height: number;
}

export interface BpRoom {
  id: string;
  name: string;
  x0: number;
  x1: number;
  z0: number;
  z1: number;
  finish: string;
}

/** A wall as a centre line. The builder gives it a thickness. */
export interface BpWall {
  id: string;
  x0: number;
  x1: number;
  z0: number;
  z1: number;
}

export interface BpOpening {
  id: string;
  kind: BpOpeningKind;
  wallId: string;
  /** Centre of the opening along the wall's long axis, in world metres. */
  at: number;
  width: number;
}

export interface BpFurniture {
  id: string;
  type: string;
  x: number;
  z: number;
  w: number;
  d: number;
  h: number;
  rot?: number;
}

export interface BpStair {
  id: string;
  x0: number;
  x1: number;
  z0: number;
  z1: number;
}

export interface BpLevel {
  id: string;
  name: string;
  /** Finished floor height in metres. */
  floor: number;
  /** Ceiling height in metres. */
  ceiling: number;
  image?: BpImage;
  rooms: BpRoom[];
  walls: BpWall[];
  openings: BpOpening[];
  furniture: BpFurniture[];
  stairs: BpStair[];
}

export interface Blueprint {
  version: 1;
  name: string;
  levels: BpLevel[];
}

/** Wall thickness used by the builder, in metres. */
export const WALL_THICKNESS = 0.15;

/** First guess at furniture sizes, in metres. */
export const FURNITURE_DEFAULTS: Record<string, { w: number; d: number; h: number }> = {
  bed: { w: 1.6, d: 2, h: 0.55 },
  sofa: { w: 2, d: 0.85, h: 0.8 },
  chair: { w: 0.5, d: 0.5, h: 0.85 },
  table: { w: 1.2, d: 0.8, h: 0.75 },
  wardrobe: { w: 0.6, d: 1.8, h: 2.1 },
  counter: { w: 2.4, d: 0.6, h: 0.9 },
  fridge: { w: 0.7, d: 0.7, h: 1.9 },
  wc: { w: 0.4, d: 0.65, h: 0.42 },
  basin: { w: 0.6, d: 0.45, h: 0.82 },
  shower: { w: 0.9, d: 0.9, h: 0.06 },
  media: { w: 1.6, d: 0.35, h: 0.5 },
  tank: { w: 1.2, d: 1.2, h: 1.1 },
  planter: { w: 0.7, d: 0.7, h: 0.5 },
};

/** Wall paint and floor finishes offered by the editor. */
export const FINISHES = ["oak", "warm", "marble", "kitchen", "bath", "terrace", "concrete"] as const;

export function emptyLevel(id: string, name: string, floor: number, ceiling: number): BpLevel {
  return { id, name, floor, ceiling, rooms: [], walls: [], openings: [], furniture: [], stairs: [] };
}

export function newBlueprint(name = "My house"): Blueprint {
  return {
    version: 1,
    name,
    levels: [emptyLevel("ground", "Ground floor", 0.15, 3.15), emptyLevel("first", "First floor", 3.45, 6.45)],
  };
}

const round = (value: number): number => Math.round(value * 1000) / 1000;

/** Which way a centre-line wall runs. */
export function bpWallAxis(wall: BpWall): "x" | "z" {
  return Math.abs(wall.x1 - wall.x0) >= Math.abs(wall.z1 - wall.z0) ? "x" : "z";
}

export function bpWallSpan(wall: BpWall): [number, number] {
  return bpWallAxis(wall) === "x"
    ? [Math.min(wall.x0, wall.x1), Math.max(wall.x0, wall.x1)]
    : [Math.min(wall.z0, wall.z1), Math.max(wall.z0, wall.z1)];
}

/** Distance from a point to a centre-line wall, in metres. */
export function distanceToWall(wall: BpWall, x: number, z: number): number {
  const [a0, a1] = bpWallSpan(wall);
  if (bpWallAxis(wall) === "x") {
    const cx = Math.max(a0, Math.min(x, a1));
    return Math.hypot(x - cx, z - (wall.z0 + wall.z1) / 2);
  }
  const cz = Math.max(a0, Math.min(z, a1));
  return Math.hypot(x - (wall.x0 + wall.x1) / 2, z - cz);
}

/** Point along the wall's long axis, clamped inside the wall. */
export function projectOnWall(wall: BpWall, x: number, z: number): number {
  const [a0, a1] = bpWallSpan(wall);
  const value = bpWallAxis(wall) === "x" ? x : z;
  return Math.min(a1, Math.max(a0, value));
}

/** Convert the trace to the canonical house model. */
export function blueprintToHouse(bp: Blueprint): { house: House; warnings: string[] } {
  const warnings: string[] = [];
  const source = [...bp.levels].sort((a, b) => a.floor - b.floor);

  const levels = source.map((level) => ({
    id: level.id,
    name: level.name,
    elevation: round(Math.max(-0.2, level.floor - 0.2)),
    floor: round(level.floor),
    ceiling: round(Math.max(level.floor + 2, level.ceiling)),
  }));

  const walls: Wall[] = [];
  const rooms: Room[] = [];
  const furniture: Furniture[] = [];
  const stairs: Stair[] = [];
  const half = WALL_THICKNESS / 2;

  source.forEach((level, levelIndex) => {
    const mappedId = new Map<string, string>();

    for (const [index, bpWall] of level.walls.entries()) {
      const axis = bpWallAxis(bpWall);
      const [a0, a1] = bpWallSpan(bpWall);
      if (a1 - a0 < 0.2) continue;
      const id = `${level.id}-w${index + 1}`;
      mappedId.set(bpWall.id, id);
      const mid = axis === "x" ? (bpWall.z0 + bpWall.z1) / 2 : (bpWall.x0 + bpWall.x1) / 2;

      const wall: Wall =
        axis === "x"
          ? { id, level: level.id, x0: round(a0), x1: round(a1), z0: round(mid - half), z1: round(mid + half) }
          : { id, level: level.id, x0: round(mid - half), x1: round(mid + half), z0: round(a0), z1: round(a1) };

      const mine = level.openings
        .filter((opening) => opening.wallId === bpWall.id)
        .sort((a, b) => a.at - b.at);
      let previousEnd = -Infinity;
      const openings: Opening[] = [];

      for (const [openingIndex, bpOpening] of mine.entries()) {
        const width = Math.min(bpOpening.width, a1 - a0 - 0.1);
        const from = round(Math.max(a0 + 0.05, Math.min(a1 - 0.05 - width, bpOpening.at - width / 2)));
        const to = round(from + width);
        if (to - from < 0.4) {
          warnings.push(`A ${bpOpening.kind} on ${level.name} was too small and was dropped.`);
          continue;
        }
        if (from < previousEnd - 0.001) {
          warnings.push(`Two openings overlap on ${level.name}; one was dropped.`);
          continue;
        }
        previousEnd = to;
        openings.push({ id: `${id}-o${openingIndex + 1}`, type: bpOpening.kind, from, to });
      }
      if (openings.length) wall.openings = openings;
      walls.push(wall);
    }

    for (const [index, bpRoom] of level.rooms.entries()) {
      const [x0, x1] = [Math.min(bpRoom.x0, bpRoom.x1), Math.max(bpRoom.x0, bpRoom.x1)];
      const [z0, z1] = [Math.min(bpRoom.z0, bpRoom.z1), Math.max(bpRoom.z0, bpRoom.z1)];
      if (x1 - x0 < 0.3 || z1 - z0 < 0.3) {
        warnings.push(`Room "${bpRoom.name}" on ${level.name} was too small and was dropped.`);
        continue;
      }
      rooms.push({
        id: bpRoom.id || `${level.id}-r${index + 1}`,
        level: level.id,
        name: bpRoom.name || "Room",
        rects: [[round(x0), round(x1), round(z0), round(z1)]],
        finish: bpRoom.finish || "oak",
      });
    }

    const levelRooms = rooms.filter((room) => room.level === level.id);
    for (const [index, item] of level.furniture.entries()) {
      const room =
        levelRooms.find((candidate) => candidate.rects.some(([x0, x1, z0, z1]) => item.x >= x0 && item.x <= x1 && item.z >= z0 && item.z <= z1)) ??
        levelRooms[0];
      if (!room) {
        warnings.push(`Furniture on ${level.name} needs a room first.`);
        continue;
      }
      furniture.push({
        id: `${level.id}-f${index + 1}`,
        level: level.id,
        room: room.id,
        type: item.type,
        x: round(item.x),
        z: round(item.z),
        w: round(Math.max(0.1, item.w)),
        d: round(Math.max(0.1, item.d)),
        h: round(Math.max(0.05, item.h)),
        rot: item.rot ? round(item.rot) : 0,
      });
    }

    const next = source[levelIndex + 1];
    for (const [index, bpStair] of level.stairs.entries()) {
      if (!next) {
        warnings.push(`A stair on ${level.name} needs a level above it.`);
        continue;
      }
      const [x0, x1] = [Math.min(bpStair.x0, bpStair.x1), Math.max(bpStair.x0, bpStair.x1)];
      const [z0, z1] = [Math.min(bpStair.z0, bpStair.z1), Math.max(bpStair.z0, bpStair.z1)];
      if (x1 - x0 < 0.8 || z1 - z0 < 0.8) {
        warnings.push(`A stair on ${level.name} was too small and was dropped.`);
        continue;
      }
      const rise = Math.max(0.5, next.floor - level.floor);
      stairs.push({
        id: `${level.id}-s${index + 1}`,
        from: level.id,
        to: next.id,
        x0: round(x0),
        x1: round(x1),
        z0: round(z0),
        z1: round(z1),
        risers: Math.max(3, Math.min(24, Math.round(rise / 0.18))),
      });
    }
  });

  const points: number[][] = [];
  for (const wall of walls) points.push([wall.x0, wall.z0], [wall.x1, wall.z1]);
  for (const room of rooms) for (const [x0, x1, z0, z1] of room.rects) points.push([x0, z0], [x1, z1]);
  const pad = 1.4;
  const plot = points.length
    ? {
        x0: round(Math.min(...points.map((p) => p[0])) - pad),
        x1: round(Math.max(...points.map((p) => p[0])) + pad),
        z0: round(Math.min(...points.map((p) => p[1])) - pad),
        z1: round(Math.max(...points.map((p) => p[1])) + pad),
      }
    : { x0: -1, x1: 11, z0: -1, z1: 11 };

  const house: House = {
    version: 1,
    name: typeof bp.name === "string" && bp.name.trim() ? bp.name : "My house",
    units: "m",
    plot,
    levels,
    walls,
    rooms,
    furniture,
    stairs,
  };

  return { house, warnings };
}

/** Build and check in one step, for the editor and the tests. */
export function buildBlueprint(bp: Blueprint): { house: House; issues: string[]; warnings: string[] } {
  const { house, warnings } = blueprintToHouse(bp);
  const issues = validateHouse(house);
  if (house.walls.length === 0) issues.push("Draw at least one wall.");
  if (house.rooms.length === 0) issues.push("Draw at least one room.");
  return { house, issues, warnings };
}

/** Read a saved blueprint, or return null when the text is not one. */
export function parseBlueprint(text: string): Blueprint | null {
  try {
    const data = JSON.parse(text) as Partial<Blueprint>;
    if (!data || data.version !== 1 || !Array.isArray(data.levels) || data.levels.length === 0) return null;
    for (const level of data.levels) {
      if (typeof level.id !== "string" || typeof level.floor !== "number" || typeof level.ceiling !== "number") return null;
      level.rooms = Array.isArray(level.rooms) ? level.rooms : [];
      level.walls = Array.isArray(level.walls) ? level.walls : [];
      level.openings = Array.isArray(level.openings) ? level.openings : [];
      level.furniture = Array.isArray(level.furniture) ? level.furniture : [];
      level.stairs = Array.isArray(level.stairs) ? level.stairs : [];
    }
    return data as Blueprint;
  } catch {
    return null;
  }
}
