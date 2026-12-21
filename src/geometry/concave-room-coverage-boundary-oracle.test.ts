import { describe, expect, it } from "vitest";
import { validateRoomBoundaryCoverage, type RoomCoverageRegion } from "./room-coverage";

const tolerance = { linear: 1e-8, area: 1e-10 };

const rectangle = (left: number, bottom: number, right: number, top: number): RoomCoverageRegion => ({
  outer: [
    { x: left, y: bottom },
    { x: right, y: bottom },
    { x: right, y: top },
    { x: left, y: top },
  ],
  holes: [],
});

const concaveL: RoomCoverageRegion = {
  // Counter-clockwise L boundary. The missing upper-right quadrant is not floor.
  outer: [
    { x: 0, y: 0 },
    { x: 4, y: 0 },
    { x: 4, y: 1 },
    { x: 1, y: 1 },
    { x: 1, y: 4 },
    { x: 0, y: 4 },
  ],
  holes: [],
};

describe("independent concave room coverage boundary oracle", () => {
  it("accepts two edge-adjacent rooms that exactly partition a concave L-shaped floor", () => {
    const rooms = [
      { id: "south", regions: [rectangle(0, 0, 4, 1)] },
      { id: "west", regions: [rectangle(0, 1, 1, 4)] },
    ];
    const result = validateRoomBoundaryCoverage({ regions: [concaveL] }, rooms, tolerance);

    // Independent decomposition: 4*1 + 1*3 = 7 square units.
    expect(result.valid).toBe(true);
    expect(result.targetArea).toBeCloseTo(7, 10);
    expect(result.assignedUnionArea).toBeCloseTo(7, 10);
    expect(result.uncoveredArea).toBeCloseTo(0, 10);
    expect(result.outsideArea).toBeCloseTo(0, 10);
    expect(result.overlapArea).toBeCloseTo(0, 10);
    expect(result.issues).toEqual([]);
  });

  it("reports a room placed in the concave notch as outside rather than overlap", () => {
    const rooms = [
      { id: "south", regions: [rectangle(0, 0, 4, 1)] },
      { id: "west", regions: [rectangle(0, 1, 1, 4)] },
      { id: "notch", regions: [rectangle(2, 2, 3, 3)] },
    ];
    const result = validateRoomBoundaryCoverage({ regions: [concaveL] }, rooms, tolerance);

    expect(result.valid).toBe(false);
    expect(result.targetArea).toBeCloseTo(7, 10);
    expect(result.assignedUnionArea).toBeCloseTo(8, 10);
    expect(result.uncoveredArea).toBeCloseTo(0, 10);
    expect(result.outsideArea).toBeCloseTo(1, 10);
    expect(result.overlapArea).toBeCloseTo(0, 10);
    expect(result.issues.map(issue => issue.code)).toEqual(["OUTSIDE_TARGET"]);
  });

  it("preserves concave coverage under room order and cyclic ring-start permutations", () => {
    const rotated: RoomCoverageRegion = {
      outer: [...concaveL.outer.slice(2), ...concaveL.outer.slice(0, 2)],
      holes: [],
    };
    const rooms = [
      { id: "south", regions: [rectangle(0, 0, 4, 1)] },
      { id: "west", regions: [rectangle(0, 1, 1, 4)] },
    ];
    const first = validateRoomBoundaryCoverage({ regions: [concaveL] }, rooms, tolerance);
    const second = validateRoomBoundaryCoverage(
      { regions: [rotated] },
      [...rooms].reverse(),
      tolerance,
    );

    for (const report of [first, second]) {
      expect(report.valid).toBe(true);
      expect(report.targetArea).toBeCloseTo(7, 10);
      expect(report.assignedUnionArea).toBeCloseTo(7, 10);
      expect(report.uncoveredArea).toBeCloseTo(0, 10);
      expect(report.outsideArea).toBeCloseTo(0, 10);
      expect(report.overlapArea).toBeCloseTo(0, 10);
    }
  });
});
