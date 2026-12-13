/**
 * Blueprint documents: a 2D tracing of a real floor plan, and the conversion
 * from that tracing to the canonical 3D house model in `model.ts`.
 *
 * A blueprint holds one drawing per level. It is plain data, so it can be
 * saved, exported and handed to an agent.
 */

import {
  checkHouse,
  ROOF_TYPES,
  STAIR_SHAPES,
  validateHouse,
  type Furniture,
  type House,
  type Opening,
  type Roof,
  type Room,
  type Stair,
  type StairShape,
  type Wall,
} from "./model";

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
  /** Wall thickness in metres. Default 0.15. */
  thickness?: number;
  /** Wall height above the floor. Default: the level's ceiling height. */
  height?: number;
  /** Material key: render, paint, concrete, glass. */
  material?: string;
}

export interface BpOpening {
  id: string;
  kind: BpOpeningKind;
  wallId: string;
  /** Centre of the opening along the wall's long axis, in world metres. */
  at: number;
  width: number;
  /** Height of the bottom edge above the floor. Default depends on the kind. */
  sill?: number;
  /** Height of the top edge above the floor. Default depends on the kind. */
  head?: number;
}

export interface BpFurniture {
  id: string;
  type: string;
  x: number;
  z: number;
  w: number;
  d: number;
  h: number;
  /** Rotation in radians. */
  rot?: number;
  /** Optional tint, as #rrggbb. */
  color?: string;
}

export interface BpStair {
  id: string;
  x0: number;
  x1: number;
  z0: number;
  z1: number;
  shape?: StairShape;
  turn?: "left" | "right";
  /** Climb from z0 toward z1 instead of the default z1 toward z0. */
  flip?: boolean;
  /** Number of risers. Default: about 18 cm each. */
  risers?: number;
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
  /** Optional roof over the highest level. */
  roof?: Roof;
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
  desk: { w: 1.4, d: 0.7, h: 0.75 },
  bathtub: { w: 1.7, d: 0.75, h: 0.55 },
  bookcase: { w: 1.0, d: 0.35, h: 2.0 },
  plant: { w: 0.5, d: 0.5, h: 1.2 },
};

/** Wall materials offered by the editor. */
export const WALL_MATERIALS = ["paint", "render", "concrete", "glass"] as const;
/** Roof materials offered by the editor. */
export const ROOF_MATERIALS = ["roofTile", "roofDark", "metal", "concrete"] as const;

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

/** What is left of a rectangle after a hole is cut out of it, as up to four rectangles. */
export function subtractRect(rect: number[], hole: number[]): number[][] {
  const [x0, x1, z0, z1] = rect;
  const hx0 = Math.max(x0, hole[0]);
  const hx1 = Math.min(x1, hole[1]);
  const hz0 = Math.max(z0, hole[2]);
  const hz1 = Math.min(z1, hole[3]);
  if (hx1 - hx0 <= 1e-6 || hz1 - hz0 <= 1e-6) return [rect];
  const parts: number[][] = [];
  if (hz0 > z0) parts.push([x0, x1, z0, hz0]);
  if (hz1 < z1) parts.push([x0, x1, hz1, z1]);
  if (hx0 > x0) parts.push([x0, hx0, hz0, hz1]);
  if (hx1 < x1) parts.push([hx1, x1, hz0, hz1]);
  return parts;
}

/** Slivers thinner than this are dropped when a room is cut around a stair. */
const MIN_SLIVER = 0.1;

/**
 * Cut the opening for each stair out of the rooms on the level it arrives on,
 * so a person can walk up through the floor. The biggest piece stays first,
 * because the room label sits on the first rectangle.
 */
export function cutStairOpenings(rooms: Room[], stairs: Stair[]): void {
  for (const stair of stairs) {
    const hole = [stair.x0, stair.x1, stair.z0, stair.z1];
    for (const room of rooms) {
      if (room.level !== stair.to) continue;
      const pieces = room.rects.flatMap((rect) => subtractRect(rect, hole)).filter(([x0, x1, z0, z1]) => x1 - x0 >= MIN_SLIVER && z1 - z0 >= MIN_SLIVER);
      if (pieces.length === 0) continue;
      pieces.sort((a, b) => (b[1] - b[0]) * (b[3] - b[2]) - (a[1] - a[0]) * (a[3] - a[2]));
      room.rects = pieces.map((piece) => piece.map(round));
    }
  }
  // A room that would vanish entirely is kept as it was; validation then explains why.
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

  source.forEach((level, levelIndex) => {
    const mappedId = new Map<string, string>();

    for (const [index, bpWall] of level.walls.entries()) {
      const axis = bpWallAxis(bpWall);
      const [a0, a1] = bpWallSpan(bpWall);
      if (a1 - a0 < 0.2) continue;
      const id = `${level.id}-w${index + 1}`;
      mappedId.set(bpWall.id, id);
      const mid = axis === "x" ? (bpWall.z0 + bpWall.z1) / 2 : (bpWall.x0 + bpWall.x1) / 2;
      const thickness = Math.min(0.6, Math.max(0.05, bpWall.thickness ?? WALL_THICKNESS));
      const half = thickness / 2;

      const wall: Wall =
        axis === "x"
          ? { id, level: level.id, x0: round(a0), x1: round(a1), z0: round(mid - half), z1: round(mid + half) }
          : { id, level: level.id, x0: round(mid - half), x1: round(mid + half), z0: round(a0), z1: round(a1) };
      if (bpWall.height !== undefined && bpWall.height > 0.3) wall.height = round(bpWall.height);
      if (bpWall.material && bpWall.material !== "paint") wall.material = bpWall.material;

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
        const opening: Opening = { id: `${id}-o${openingIndex + 1}`, type: bpOpening.kind, from, to };
        if (bpOpening.sill !== undefined) opening.sill = round(Math.max(0, bpOpening.sill));
        if (bpOpening.head !== undefined) opening.head = round(bpOpening.head);
        openings.push(opening);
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
        ...(item.color && /^#[0-9a-fA-F]{6}$/.test(item.color) ? { color: item.color } : {}),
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
      const wanted = bpStair.risers !== undefined && Number.isFinite(bpStair.risers) ? Math.round(bpStair.risers) : Math.round(rise / 0.18);
      const stair: Stair = {
        id: `${level.id}-s${index + 1}`,
        from: level.id,
        to: next.id,
        x0: round(x0),
        x1: round(x1),
        z0: round(z0),
        z1: round(z1),
        risers: Math.max(3, Math.min(40, wanted)),
      };
      if (bpStair.flip) stair.flip = true;
      if (bpStair.shape && bpStair.shape !== "straight" && STAIR_SHAPES.includes(bpStair.shape)) stair.shape = bpStair.shape;
      if (bpStair.turn === "right") stair.turn = "right";
      stairs.push(stair);
    }
  });

  cutStairOpenings(rooms, stairs);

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
  if (bp.roof && ROOF_TYPES.includes(bp.roof.type)) house.roof = structuredClone(bp.roof);

  return { house, warnings };
}

/** Build and check in one step, for the editor and the tests. */
export function buildBlueprint(bp: Blueprint): { house: House; issues: string[]; warnings: string[] } {
  const { house, warnings } = blueprintToHouse(bp);
  const issues = validateHouse(house);
  warnings.push(...checkHouse(house));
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
    if (data.roof !== undefined && (typeof data.roof !== "object" || data.roof === null || !ROOF_TYPES.includes(data.roof.type))) delete data.roof;
    return data as Blueprint;
  } catch {
    return null;
  }
}

/**
 * Copy the walls of the level below onto a level, so upper walls start out
 * exactly over the lower ones. Openings are not copied, because doors and
 * windows rarely repeat from floor to floor. Existing walls are kept.
 */
export function copyWallsFromBelow(bp: Blueprint, levelId: string, makeId: (index: number) => string): number {
  const ordered = [...bp.levels].sort((a, b) => a.floor - b.floor);
  const index = ordered.findIndex((level) => level.id === levelId);
  if (index <= 0) return 0;
  const below = ordered[index - 1];
  const target = ordered[index];
  let added = 0;
  for (const wall of below.walls) {
    const duplicate = target.walls.some(
      (other) => Math.abs(other.x0 - wall.x0) < 0.01 && Math.abs(other.x1 - wall.x1) < 0.01 && Math.abs(other.z0 - wall.z0) < 0.01 && Math.abs(other.z1 - wall.z1) < 0.01,
    );
    if (duplicate) continue;
    target.walls.push({ ...wall, id: makeId(added) });
    added++;
  }
  return added;
}
