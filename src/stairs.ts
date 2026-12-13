/**
 * Stair geometry as plain data: a list of solid step blocks.
 *
 * Every block runs from the lower floor up to `top`, so a stair is a solid
 * staircase with no gaps underneath. The tread surface of block i is at `top`.
 * The last block always ends exactly at the upper floor height.
 *
 * The generator works in a local frame and maps it onto the world:
 *   u  distance travelled away from the foot of the stair, 0 at the entry
 *   v  distance across the stair, 0 on the climber's left
 * The default climb runs from z1 toward z0, as in the first version of the model.
 * `flip` climbs from z0 toward z1.
 */

import type { Stair } from "./model";

export interface StairStep {
  x0: number;
  x1: number;
  z0: number;
  z1: number;
  /** Top of the tread, as a height above the world floor. */
  top: number;
  /** 0 for the first tread. Landings carry the index of their riser. */
  index: number;
  landing: boolean;
}

interface LocalBlock {
  u0: number;
  u1: number;
  v0: number;
  v1: number;
  landing: boolean;
}

/** Flight width used by L and U stairs, in metres. */
export function flightWidth(width: number, depth: number, shape: "L" | "U"): number {
  if (shape === "U") return Math.max(0.6, (width - 0.1) / 2);
  return Math.max(0.6, Math.min(1.1, Math.min(width, depth) / 2));
}

/** Split the risers of a bent stair between its two flights. One riser is the landing. */
export function splitRisers(risers: number, firstLength: number, secondLength: number): [number, number] {
  const flights = Math.max(2, risers - 1);
  const share = firstLength / Math.max(1e-6, firstLength + secondLength);
  const first = Math.min(flights - 1, Math.max(1, Math.round(flights * share)));
  return [first, flights - first];
}

function straightBlocks(width: number, depth: number, risers: number): LocalBlock[] {
  const tread = depth / risers;
  const blocks: LocalBlock[] = [];
  for (let i = 0; i < risers; i++) {
    blocks.push({ u0: i * tread, u1: (i + 1) * tread, v0: 0, v1: width, landing: false });
  }
  return blocks;
}

/** U stair: up the left flight, across a half landing, back down the right flight. */
function uBlocks(width: number, depth: number, risers: number): LocalBlock[] {
  const w = flightWidth(width, depth, "U");
  const landing = Math.min(w, depth / 2);
  const run = depth - landing;
  const [n1, n2] = splitRisers(risers, run, run);
  const blocks: LocalBlock[] = [];
  const t1 = run / n1;
  for (let i = 0; i < n1; i++) blocks.push({ u0: i * t1, u1: (i + 1) * t1, v0: 0, v1: w, landing: false });
  blocks.push({ u0: run, u1: depth, v0: 0, v1: width, landing: true });
  const t2 = run / n2;
  for (let i = 0; i < n2; i++) {
    const near = run - i * t2;
    blocks.push({ u0: near - t2, u1: near, v0: width - w, v1: width, landing: false });
  }
  return blocks;
}

/**
 * L stair: up along one side, onto a square landing in the corner, then a
 * second flight at right angles. Turning right starts on the left side.
 */
function lBlocks(width: number, depth: number, risers: number, turn: "left" | "right"): LocalBlock[] {
  const w = flightWidth(width, depth, "L");
  const first = depth - w;
  const second = width - w;
  const [n1, n2] = splitRisers(risers, first, second);
  const blocks: LocalBlock[] = [];
  const t1 = first / n1;
  const t2 = second / n2;

  if (turn === "right") {
    for (let i = 0; i < n1; i++) blocks.push({ u0: i * t1, u1: (i + 1) * t1, v0: 0, v1: w, landing: false });
    blocks.push({ u0: first, u1: depth, v0: 0, v1: w, landing: true });
    for (let i = 0; i < n2; i++) blocks.push({ u0: first, u1: depth, v0: w + i * t2, v1: w + (i + 1) * t2, landing: false });
  } else {
    for (let i = 0; i < n1; i++) blocks.push({ u0: i * t1, u1: (i + 1) * t1, v0: width - w, v1: width, landing: false });
    blocks.push({ u0: first, u1: depth, v0: width - w, v1: width, landing: true });
    for (let i = 0; i < n2; i++) {
      const near = width - w - i * t2;
      blocks.push({ u0: first, u1: depth, v0: near - t2, v1: near, landing: false });
    }
  }
  return blocks;
}

/** Whether the shape has enough room and risers to bend. Otherwise it stays straight. */
export function effectiveShape(stair: Stair): "straight" | "L" | "U" {
  const shape = stair.shape ?? "straight";
  const width = stair.x1 - stair.x0;
  const depth = stair.z1 - stair.z0;
  if (shape === "straight") return "straight";
  if (stair.risers < 4) return "straight";
  if (shape === "U" && (width < 1.3 || depth < 1.8)) return "straight";
  if (shape === "L" && (width < 1.3 || depth < 1.3)) return "straight";
  return shape;
}

/** Step blocks for a stair between two floor heights. */
export function stairSteps(stair: Stair, lowerFloor: number, upperFloor: number): StairStep[] {
  const width = stair.x1 - stair.x0;
  const depth = stair.z1 - stair.z0;
  const shape = effectiveShape(stair);
  const rise = (upperFloor - lowerFloor) / stair.risers;
  const turn = stair.turn ?? "left";

  const blocks =
    shape === "U" ? uBlocks(width, depth, stair.risers) : shape === "L" ? lBlocks(width, depth, stair.risers, turn) : straightBlocks(width, depth, stair.risers);

  return blocks.map((block, index) => {
    // Local to world. Default: climber walks toward -z, so left is -x.
    let x0: number;
    let x1: number;
    let z0: number;
    let z1: number;
    if (!stair.flip) {
      x0 = stair.x0 + block.v0;
      x1 = stair.x0 + block.v1;
      z0 = stair.z1 - block.u1;
      z1 = stair.z1 - block.u0;
    } else {
      x0 = stair.x1 - block.v1;
      x1 = stair.x1 - block.v0;
      z0 = stair.z0 + block.u0;
      z1 = stair.z0 + block.u1;
    }
    return { x0, x1, z0, z1, top: lowerFloor + (index + 1) * rise, index, landing: block.landing };
  });
}

/** Where a walker enters the foot of the stair, and where they step off at the top. */
export function stairEnds(stair: Stair, lowerFloor: number, upperFloor: number): { bottom: { x: number; z: number }; top: { x: number; z: number } } {
  const steps = stairSteps(stair, lowerFloor, upperFloor);
  const first = steps[0];
  const last = steps[steps.length - 1];
  const centre = (s: StairStep) => ({ x: (s.x0 + s.x1) / 2, z: (s.z0 + s.z1) / 2 });
  return { bottom: centre(first), top: centre(last) };
}
