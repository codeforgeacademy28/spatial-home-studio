import { describe, expect, it } from "vitest";
import { demoBuilding } from "./building";
import { calculateWallQuantityTakeoff } from "./wall-quantities";

describe("deterministic wall quantity takeoff", () => {
  it("calculates per-wall gross, hosted opening deductions and stable totals", () => {
    const result = calculateWallQuantityTakeoff(demoBuilding);
    const wall = result.rows.find(row => row.wallId === "g-ext-1")!;
    expect(wall.length).toBeCloseTo(10);
    expect(wall.grossVolume).toBeCloseTo(6);
    expect(wall.openingIds).toContain("g-door-main");
    expect(wall.openingVolume).toBeCloseTo(0.9 * 0.2 * 2.1);
    expect(wall.netVolume).toBeCloseTo(wall.grossVolume - wall.openingVolume);
    expect(result.totals.wallCount).toBe(demoBuilding.walls.length);
    expect(result.totals.netVolume).toBeCloseTo(result.totals.grossVolume - result.totals.openingVolume);
    expect(result.rows.map(row => row.wallId)).toEqual([...result.rows.map(row => row.wallId)].sort((a, b) => {
      const left = result.rows.find(row => row.wallId === a)!;
      const right = result.rows.find(row => row.wallId === b)!;
      return left.levelId.localeCompare(right.levelId) || a.localeCompare(b);
    }));
  });

  it("rejects missing hosts, invalid openings and degenerate walls", () => {
    expect(() => calculateWallQuantityTakeoff({ walls: demoBuilding.walls, openings: [{ ...demoBuilding.openings[0], hostWallId: "missing" }] })).toThrow(/missing host wall/);
    expect(() => calculateWallQuantityTakeoff({ walls: demoBuilding.walls, openings: [{ ...demoBuilding.openings[0], width: 99 }] })).toThrow(/invalid dimensions/);
    expect(() => calculateWallQuantityTakeoff({ walls: [{ ...demoBuilding.walls[0], end: demoBuilding.walls[0].start }], openings: [] })).toThrow(/degenerate baseline/);
  });

  it("rejects duplicate identifiers and over-subtracted openings", () => {
    expect(() => calculateWallQuantityTakeoff({ walls: [demoBuilding.walls[0], demoBuilding.walls[0]], openings: [] })).toThrow(/duplicate wall ID/);
    const wall = { ...demoBuilding.walls[0], id: "short", end: [1, 0] as const, thickness: 0.1, height: 1 };
    expect(() => calculateWallQuantityTakeoff({ walls: [wall], openings: [
      { id: "a", kind: "door", hostWallId: "short", offset: 0, width: 0.5, sillHeight: 0, height: 1 },
      { id: "b", kind: "window", hostWallId: "short", offset: 0.5, width: 0.5, sillHeight: 0, height: 1 },
    ] })).toThrow(/more volume than wall/);
  });
});
