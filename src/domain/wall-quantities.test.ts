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
    expect(wall.grossFaceArea).toBeCloseTo(30);
    expect(wall.openingFaceArea).toBeCloseTo(0.9 * 2.1);
    expect(wall.netFaceArea).toBeCloseTo(wall.grossFaceArea - wall.openingFaceArea);
    expect(wall.bothFacesNetArea).toBeCloseTo(wall.netFaceArea * 2);
    expect(result.totals.wallCount).toBe(demoBuilding.walls.length);
    expect(result.totals.netVolume).toBeCloseTo(result.totals.grossVolume - result.totals.openingVolume);
    expect(result.totals.bothFacesNetArea).toBeCloseTo(result.totals.netFaceArea * 2);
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

  it("rejects overlapping opening rectangles but permits vertically separated openings", () => {
    const wall = { ...demoBuilding.walls[0], id: "overlap-host", end: [4, 0] as const, thickness: 0.2, height: 3 };
    const opening = { id: "opening-a", kind: "window" as const, hostWallId: wall.id, offset: 1, width: 1, sillHeight: 0.8, height: 1 };
    expect(() => calculateWallQuantityTakeoff({ walls: [wall], openings: [opening, { ...opening, id: "opening-b", offset: 1.5 }] })).toThrow(/overlap/);
    expect(() => calculateWallQuantityTakeoff({ walls: [wall], openings: [opening, { ...opening, id: "opening-b", sillHeight: 1.8 }] })).not.toThrow();
  });

  it("rejects duplicate identifiers and over-subtracted openings", () => {
    expect(() => calculateWallQuantityTakeoff({ walls: [demoBuilding.walls[0], demoBuilding.walls[0]], openings: [] })).toThrow(/duplicate wall ID/);
    const wall = { ...demoBuilding.walls[0], id: "short", end: [1, 0] as const, thickness: 0.1, height: 1 };
    expect(() => calculateWallQuantityTakeoff({ walls: [wall], openings: [
      { id: "a", kind: "door", hostWallId: "short", offset: 0, width: 0.6, sillHeight: 0, height: 1 },
      { id: "b", kind: "window", hostWallId: "short", offset: 0.4, width: 0.6, sillHeight: 0, height: 1 },
    ] })).toThrow(/more volume than wall/);
  });
});
