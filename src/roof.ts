/**
 * Roof geometry as plain triangles, so it can be checked without a renderer.
 *
 * The roof sits on top of the walls below. Its slope passes through the top
 * edge of the walls and carries on outwards by the overhang, so the eaves drop
 * a little below the wall top, as on a real house.
 *
 * Flat roofs are not triangles. They are a slab with an optional parapet and
 * the builder makes them from boxes, so they can be walked on.
 */

import type { Roof, RoofType } from "./model";

export interface ResolvedRoof {
  type: RoofType;
  overhang: number;
  /** Slope in degrees. */
  pitch: number;
  ridge: "x" | "z";
  high: "x0" | "x1" | "z0" | "z1";
  parapet: number;
  material: string;
  /** Slab thickness of a flat roof, in metres. */
  slab: number;
}

export interface RoofSolid {
  /** Three numbers per vertex, three vertices per triangle. */
  positions: number[];
  ridgeY: number;
  eaveY: number;
}

export const DEFAULT_OVERHANG = 0.4;
export const FLAT_SLAB = 0.2;

export function resolveRoof(roof: Roof, rect: number[]): ResolvedRoof {
  const [x0, x1, z0, z1] = rect;
  return {
    type: roof.type,
    overhang: roof.overhang ?? DEFAULT_OVERHANG,
    pitch: roof.pitch ?? (roof.type === "shed" ? 12 : 25),
    ridge: roof.ridge ?? (x1 - x0 >= z1 - z0 ? "x" : "z"),
    high: roof.high ?? "z1",
    parapet: roof.parapet ?? 0,
    material: roof.material ?? (roof.type === "flat" ? "concrete" : "roofTile"),
    slab: FLAT_SLAB,
  };
}

type Vec = [number, number, number];

class Triangles {
  readonly positions: number[] = [];

  tri(a: Vec, b: Vec, c: Vec): void {
    this.positions.push(...a, ...b, ...c);
  }

  quad(a: Vec, b: Vec, c: Vec, d: Vec): void {
    this.tri(a, b, c);
    this.tri(a, c, d);
  }
}

/**
 * Local frame: u runs along the ridge, v across it. `map` puts a local point
 * back into the world. Both ridge directions use the same code.
 */
type Mapper = (u: number, y: number, v: number) => Vec;

function gable(out: Triangles, map: Mapper, u0: number, u1: number, v0: number, v1: number, baseY: number, tan: number, ov: number) {
  const half = (v1 - v0) / 2;
  const vMid = (v0 + v1) / 2;
  const ridgeY = baseY + half * tan;
  const eaveY = baseY - ov * tan;

  out.quad(map(u0 - ov, eaveY, v0 - ov), map(u1 + ov, eaveY, v0 - ov), map(u1 + ov, ridgeY, vMid), map(u0 - ov, ridgeY, vMid));
  out.quad(map(u1 + ov, eaveY, v1 + ov), map(u0 - ov, eaveY, v1 + ov), map(u0 - ov, ridgeY, vMid), map(u1 + ov, ridgeY, vMid));
  // Gable ends close the roof against the wall plane.
  out.tri(map(u0, baseY, v0), map(u0, baseY, v1), map(u0, ridgeY, vMid));
  out.tri(map(u1, baseY, v1), map(u1, baseY, v0), map(u1, ridgeY, vMid));
  return { ridgeY, eaveY };
}

function hip(out: Triangles, map: Mapper, u0: number, u1: number, v0: number, v1: number, baseY: number, tan: number, ov: number) {
  const half = (v1 - v0) / 2;
  const vMid = (v0 + v1) / 2;
  const ridgeY = baseY + half * tan;
  const eaveY = baseY - ov * tan;
  const r0 = u0 + half;
  const r1 = u1 - half;

  out.quad(map(u0 - ov, eaveY, v0 - ov), map(u1 + ov, eaveY, v0 - ov), map(r1, ridgeY, vMid), map(r0, ridgeY, vMid));
  out.quad(map(u1 + ov, eaveY, v1 + ov), map(u0 - ov, eaveY, v1 + ov), map(r0, ridgeY, vMid), map(r1, ridgeY, vMid));
  out.tri(map(u0 - ov, eaveY, v1 + ov), map(u0 - ov, eaveY, v0 - ov), map(r0, ridgeY, vMid));
  out.tri(map(u1 + ov, eaveY, v0 - ov), map(u1 + ov, eaveY, v1 + ov), map(r1, ridgeY, vMid));
  return { ridgeY, eaveY };
}

function shed(out: Triangles, map: Mapper, u0: number, u1: number, v0: number, v1: number, baseY: number, tan: number, ov: number) {
  const rise = (v1 - v0) * tan;
  const highY = baseY + rise;
  const lowEave = baseY - ov * tan;
  const highEave = highY + ov * tan;

  out.quad(map(u0 - ov, lowEave, v0 - ov), map(u1 + ov, lowEave, v0 - ov), map(u1 + ov, highEave, v1 + ov), map(u0 - ov, highEave, v1 + ov));
  // Side triangles and the tall back face close the gap down to the wall top.
  out.tri(map(u0, baseY, v0), map(u0, highY, v1), map(u0, baseY, v1));
  out.tri(map(u1, baseY, v0), map(u1, baseY, v1), map(u1, highY, v1));
  out.quad(map(u0, baseY, v1), map(u1, baseY, v1), map(u1, highY, v1), map(u0, highY, v1));
  return { ridgeY: highY, eaveY: lowEave };
}

/** Triangles for a gable, hip or shed roof over `rect` ([x0, x1, z0, z1]), sitting at `baseY`. */
export function roofSolid(roof: ResolvedRoof, rect: number[], baseY: number): RoofSolid {
  const [x0, x1, z0, z1] = rect;
  const tan = Math.tan((roof.pitch * Math.PI) / 180);
  const out = new Triangles();
  let result = { ridgeY: baseY, eaveY: baseY };

  if (roof.type === "shed") {
    // Local v runs from the low side to the high side.
    const high = roof.high;
    const mapper: Mapper =
      high === "z1" ? (u, y, v) => [u, y, v] : high === "z0" ? (u, y, v) => [u, y, -v] : high === "x1" ? (u, y, v) => [v, y, u] : (u, y, v) => [-v, y, u];
    const [u0, u1, v0, v1] =
      high === "z1" ? [x0, x1, z0, z1] : high === "z0" ? [x0, x1, -z1, -z0] : high === "x1" ? [z0, z1, x0, x1] : [z0, z1, -x1, -x0];
    result = shed(out, mapper, u0, u1, v0, v1, baseY, tan, roof.overhang);
  } else if (roof.type === "gable" || roof.type === "hip") {
    const alongX = roof.ridge === "x";
    const mapper: Mapper = alongX ? (u, y, v) => [u, y, v] : (u, y, v) => [v, y, u];
    const [u0, u1, v0, v1] = alongX ? [x0, x1, z0, z1] : [z0, z1, x0, x1];
    // A hip roof needs its ridge along the longer side, or it would invert.
    const longEnough = u1 - u0 >= v1 - v0;
    if (roof.type === "hip" && !longEnough) {
      const swapped: Mapper = alongX ? (u, y, v) => [v, y, u] : (u, y, v) => [u, y, v];
      result = hip(out, swapped, v0, v1, u0, u1, baseY, tan, roof.overhang);
    } else {
      result = (roof.type === "gable" ? gable : hip)(out, mapper, u0, u1, v0, v1, baseY, tan, roof.overhang);
    }
  }

  return { positions: out.positions, ridgeY: result.ridgeY, eaveY: result.eaveY };
}

/** Highest point of a roof, for framing and tests. */
export function roofPeak(solid: RoofSolid): number {
  let top = -Infinity;
  for (let i = 1; i < solid.positions.length; i += 3) top = Math.max(top, solid.positions[i]);
  return top;
}
