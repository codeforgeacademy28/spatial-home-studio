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

// Deterministic integer mixer: fixture order varies without relying on Math.random.
const rank = (seed: number, index: number): number => {
  let value = (seed ^ Math.imul(index + 1, 0x45d9f3b)) >>> 0;
  value = Math.imul(value ^ (value >>> 16), 0x45d9f3b) >>> 0;
  value = Math.imul(value ^ (value >>> 16), 0x45d9f3b) >>> 0;
  return (value ^ (value >>> 16)) >>> 0;
};

describe("seeded room coverage partitions", () => {
  it("preserves exact coverage across twelve deterministic 3-by-3 room permutations", () => {
    const target = { regions: [rectangle(0, 0, 3, 3)] };
    const cells = Array.from({ length: 9 }, (_, index) => {
      const column = index % 3;
      const row = Math.floor(index / 3);
      return {
        id: `room-${String(index + 1).padStart(2, "0")}`,
        regions: [rectangle(column, row, column + 1, row + 1)],
      };
    });

    for (let seed = 0; seed < 12; seed += 1) {
      const ordered = [...cells].sort((a, b) => {
        const aIndex = Number(a.id.slice(5)) - 1;
        const bIndex = Number(b.id.slice(5)) - 1;
        return rank(seed, aIndex) - rank(seed, bIndex);
      });
      const result = validateRoomBoundaryCoverage(target, ordered, tolerance);

      expect(result.valid, `seed ${seed}`).toBe(true);
      expect(result.targetArea).toBeCloseTo(9, 10);
      expect(result.assignedUnionArea).toBeCloseTo(9, 10);
      expect(result.uncoveredArea).toBeCloseTo(0, 10);
      expect(result.outsideArea).toBeCloseTo(0, 10);
      expect(result.overlapArea).toBeCloseTo(0, 10);
      expect(result.issues).toEqual([]);
    }
  });

  it("reports the same coverage diagnostics after translating the partition", () => {
    const offset = 1e9;
    const translate = (region: RoomCoverageRegion): RoomCoverageRegion => ({
      outer: region.outer.map(point => ({ x: point.x + offset, y: point.y + offset })),
      holes: [],
    });
    const target = { regions: [rectangle(0, 0, 3, 3)] };
    const rooms = Array.from({ length: 9 }, (_, index) => {
      const column = index % 3;
      const row = Math.floor(index / 3);
      return {
        id: `room-${index}`,
        regions: [rectangle(column, row, column + 1, row + 1)],
      };
    });
    const result = validateRoomBoundaryCoverage(
      { regions: target.regions.map(translate) },
      rooms.map(room => ({ ...room, regions: room.regions.map(translate) })),
      tolerance,
    );

    expect(result.valid).toBe(true);
    expect(result.targetArea).toBeCloseTo(9, 8);
    expect(result.assignedUnionArea).toBeCloseTo(9, 8);
    expect(result.uncoveredArea).toBeCloseTo(0, 8);
    expect(result.outsideArea).toBeCloseTo(0, 8);
    expect(result.overlapArea).toBeCloseTo(0, 8);
  });
});
