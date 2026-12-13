import { describe, expect, it } from "vitest";
import type { House } from "./model";
import { findPath, levelHops, PathGrid, planRoute, stairWaypoints, type Point } from "./path";

const BOUNDS = { minX: 0, maxX: 12, minZ: 0, maxZ: 10 };

function house(extra: Partial<House> = {}): House {
  return {
    version: 1,
    name: "t",
    units: "m",
    plot: { x0: 0, x1: 12, z0: 0, z1: 10 },
    levels: [
      { id: "ground", name: "Ground", elevation: 0, floor: 0.2, ceiling: 3.2 },
      { id: "first", name: "First", elevation: 3.2, floor: 3.5, ceiling: 6.5 },
    ],
    walls: [],
    rooms: [],
    furniture: [],
    stairs: [{ id: "s", from: "ground", to: "first", x0: 9, x1: 10.2, z0: 1, z1: 5, risers: 17 }],
    ...extra,
  };
}

const STAIR = { x0: 9, x1: 10.2, z0: 1, z1: 5 };
const TREAD = 4 / 17;
const inStair = (x: number, z: number) => x >= STAIR.x0 && x <= STAIR.x1 && z >= STAIR.z0 && z <= STAIR.z1;

/** A wall at x = 5 with a 1 m doorway between z = 3 and z = 4. Radius 0.28 is built in. */
function wallBlocked(x: number, z: number, gap: boolean): boolean {
  if (Math.abs(x - 5) > 0.3) return false;
  if (gap && z > 3.3 && z < 3.7) return false;
  return true;
}

function isOpen(gap = true) {
  return (level: string, x: number, z: number): boolean => {
    if (x < 0.3 || x > 11.7 || z < 0.3 || z > 9.7) return false;
    if (level === "ground") {
      if (wallBlocked(x, z, gap)) return false;
      // Only the bottom step of the stair counts as floor on the ground level.
      if (inStair(x, z)) return z > STAIR.z1 - TREAD;
      return true;
    }
    // Upper level: the stair is a void except the top step.
    if (inStair(x, z)) return z < STAIR.z0 + TREAD;
    return true;
  };
}

function lengthOf(path: Point[]): number {
  let total = 0;
  for (let i = 1; i < path.length; i++) total += Math.hypot(path[i].x - path[i - 1].x, path[i].z - path[i - 1].z);
  return total;
}

const grid = (gap = true) => new PathGrid(BOUNDS, 0.15, (x, z) => isOpen(gap)("ground", x, z));

describe("route planning", () => {
  it("walks straight across an empty room", () => {
    const path = findPath(grid(), { x: 1, z: 1 }, { x: 4, z: 8 })!;
    expect(path).toHaveLength(2);
    expect(path[0]).toEqual({ x: 1, z: 1 });
    expect(path[1]).toEqual({ x: 4, z: 8 });
  });

  it("goes round a wall through the doorway", () => {
    const path = findPath(grid(), { x: 2, z: 8 }, { x: 8, z: 8 })!;
    expect(path.length).toBeGreaterThan(2);
    expect(path[0]).toEqual({ x: 2, z: 8 });
    expect(path[path.length - 1]).toEqual({ x: 8, z: 8 });
    // The walk must cross x = 5 inside the doorway.
    let crossed = false;
    for (let i = 1; i < path.length; i++) {
      const a = path[i - 1];
      const b = path[i];
      if ((a.x - 5) * (b.x - 5) <= 0 && a.x !== b.x) {
        const t = (5 - a.x) / (b.x - a.x);
        const z = a.z + (b.z - a.z) * t;
        expect(z).toBeGreaterThan(3.2);
        expect(z).toBeLessThan(3.8);
        crossed = true;
      }
    }
    expect(crossed).toBe(true);
    // A detour, but not a silly one.
    expect(lengthOf(path)).toBeLessThan(Math.hypot(6, 0) + 16);
  });

  it("every leg of the path stays in open cells", () => {
    const g = grid();
    const path = findPath(g, { x: 2, z: 9 }, { x: 11, z: 9 })!;
    for (let i = 1; i < path.length; i++) expect(g.clear(path[i - 1], path[i])).toBe(true);
  });

  it("gives up when the wall has no doorway", () => {
    expect(findPath(grid(false), { x: 2, z: 8 }, { x: 8, z: 8 })).toBeNull();
  });

  it("moves a goal that lands inside a wall to the nearest open spot", () => {
    const path = findPath(grid(), { x: 2, z: 8 }, { x: 5, z: 8 })!;
    const end = path[path.length - 1];
    expect(Math.abs(end.x - 5)).toBeGreaterThan(0.25);
    expect(Math.abs(end.x - 5)).toBeLessThan(0.6);
  });

  it("climbs the real stair to reach another floor", () => {
    const h = house();
    const route = planRoute({ house: h, bounds: BOUNDS, startLevel: "ground", start: { x: 1, z: 8 }, goalLevel: "first", goal: { x: 2, z: 8 }, isOpen: isOpen() })!;
    expect(route).not.toBeNull();
    expect(route[0]).toEqual({ x: 1, z: 8 });
    expect(route[route.length - 1]).toEqual({ x: 2, z: 8 });

    const steps = stairWaypoints(h, "s", true);
    expect(steps).toHaveLength(17);
    const first = route.findIndex((p) => Math.abs(p.x - steps[0].x) < 1e-6 && Math.abs(p.z - steps[0].z) < 1e-6);
    expect(first).toBeGreaterThan(0);
    // Every tread follows the one before, climbing from z1 toward z0.
    for (let i = 0; i < steps.length; i++) {
      expect(route[first + i].x).toBeCloseTo(steps[i].x, 6);
      expect(route[first + i].z).toBeCloseTo(steps[i].z, 6);
    }
    expect(steps[16].z).toBeLessThan(steps[0].z);
  });

  it("comes back down the same stair", () => {
    const h = house();
    const route = planRoute({ house: h, bounds: BOUNDS, startLevel: "first", start: { x: 2, z: 8 }, goalLevel: "ground", goal: { x: 1, z: 8 }, isOpen: isOpen() })!;
    expect(route).not.toBeNull();
    const down = stairWaypoints(h, "s", false);
    expect(down[0].z).toBeLessThan(down[16].z);
    const first = route.findIndex((p) => Math.abs(p.x - down[0].x) < 1e-6 && Math.abs(p.z - down[0].z) < 1e-6);
    expect(first).toBeGreaterThan(0);
    expect(route[first + 16].z).toBeCloseTo(down[16].z, 6);
  });

  it("finds the chain of stairs between three levels", () => {
    const h = house({
      levels: [...house().levels, { id: "roof", name: "Roof", elevation: 6.5, floor: 6.8, ceiling: 8 }],
      stairs: [...house().stairs, { id: "s2", from: "first", to: "roof", x0: 6, x1: 7.2, z0: 6, z1: 9.5, risers: 17, flip: true }],
    });
    expect(levelHops(h, "ground", "roof")!.map((hop) => hop.stairId)).toEqual(["s", "s2"]);
    expect(levelHops(h, "roof", "ground")!.map((hop) => [hop.stairId, hop.up])).toEqual([["s2", false], ["s", false]]);
    expect(levelHops(h, "ground", "ground")).toEqual([]);
    expect(levelHops(house({ stairs: [] }), "ground", "first")).toBeNull();
  });

  it("returns null when two levels have no stair between them", () => {
    const h = house({ stairs: [] });
    expect(planRoute({ house: h, bounds: BOUNDS, startLevel: "ground", start: { x: 1, z: 8 }, goalLevel: "first", goal: { x: 2, z: 8 }, isOpen: isOpen() })).toBeNull();
  });

  it("only tests the cells it needs", () => {
    let calls = 0;
    const lazy = new PathGrid(BOUNDS, 0.15, () => {
      calls++;
      return true;
    });
    findPath(lazy, { x: 1, z: 1 }, { x: 1.6, z: 1.3 });
    expect(calls).toBeLessThan(lazy.cols * lazy.rows * 0.05);
  });
});
