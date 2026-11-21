import { describe, expect, it } from "vitest";
import { demoBuilding } from "./building";
import { solveWallConstraints, solveWallConstraintSet } from "./wall-constraints";

describe("persistent wall constraints", () => {
  const wall = demoBuilding.walls[0];

  it("solves horizontal and vertical constraints while preserving the fixed start", () => {
    const result = solveWallConstraintSet([wall], [
      { id: "horizontal", wallId: wall.id, kind: "horizontal" },
    ]);
    expect(result[0].start).toEqual(wall.start);
    expect(result[0].end[1]).toBe(wall.start[1]);
    expect(Math.hypot(result[0].end[0] - wall.start[0], result[0].end[1] - wall.start[1]))
      .toBeCloseTo(Math.hypot(wall.end[0] - wall.start[0], wall.end[1] - wall.start[1]));
    const vertical = solveWallConstraintSet([wall], [{ id: "vertical", wallId: wall.id, kind: "vertical" }]);
    expect(vertical[0].end[0]).toBe(wall.start[0]);
    expect(vertical[0].end[1]).toBeGreaterThan(wall.start[1]);
  });

  it("applies angle before exact length regardless of constraint order", () => {
    const constraints = [
      { id: "length", wallId: wall.id, kind: "length" as const, value: 7 },
      { id: "angle", wallId: wall.id, kind: "angle" as const, value: 30 },
    ];
    const a = solveWallConstraintSet([wall], constraints)[0];
    const b = solveWallConstraintSet([wall], [...constraints].reverse())[0];
    expect(a.end).toEqual(b.end);
    expect(Math.hypot(a.end[0] - a.start[0], a.end[1] - a.start[1])).toBeCloseTo(7);
    expect(Math.atan2(a.end[1] - a.start[1], a.end[0] - a.start[0]) * 180 / Math.PI).toBeCloseTo(30);
  });

  it("solves a multi-wall set immutably and preserves unconstrained walls", () => {
    const building = { ...demoBuilding, wallConstraints: [
      { id: "c1", wallId: demoBuilding.walls[0].id, kind: "horizontal" as const },
      { id: "c2", wallId: demoBuilding.walls[1].id, kind: "vertical" as const },
    ] };
    const result = solveWallConstraints(building);
    expect(result.walls).not.toBe(building.walls);
    expect(result.walls[0].start).toEqual(building.walls[0].start);
    expect(result.walls[2]).toBe(building.walls[2]);
    expect(building.walls[0].end).toEqual(demoBuilding.walls[0].end);
  });

  it("rejects duplicate IDs, missing wall references and incompatible constraints", () => {
    expect(() => solveWallConstraintSet([wall], [
      { id: "same", wallId: wall.id, kind: "horizontal" },
      { id: "same", wallId: wall.id, kind: "length", value: 2 },
    ])).toThrow(/unique/);
    expect(() => solveWallConstraintSet([wall], [
      { id: "missing", wallId: "absent", kind: "horizontal" },
    ])).toThrow(/missing wall/);
    expect(() => solveWallConstraintSet([wall], [
      { id: "h", wallId: wall.id, kind: "horizontal" },
      { id: "v", wallId: wall.id, kind: "vertical" },
    ])).toThrow(/conflicting direction/);
    expect(() => solveWallConstraintSet([wall], [
      { id: "l1", wallId: wall.id, kind: "length", value: 2 },
      { id: "l2", wallId: wall.id, kind: "length", value: 3 },
    ])).toThrow(/conflicting length/);
  });

  it("rejects invalid lengths and angles", () => {
    expect(() => solveWallConstraintSet([wall], [
      { id: "bad-length", wallId: wall.id, kind: "length", value: 0 },
    ])).toThrow(/at least/);
    expect(() => solveWallConstraintSet([wall], [
      { id: "bad-angle", wallId: wall.id, kind: "angle", value: Number.NaN },
    ])).toThrow(/finite angle/);
  });
});
