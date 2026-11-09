import { describe, expect, it } from "vitest";
import {
  appendFloorRegion,
  appendFloorRegionHole,
  removeFloorRegion,
  removeFloorRegionHole,
} from "./floor-region-editing";
import type { RoomBoundaryRegion } from "../domain/building";

const outer: RoomBoundaryRegion = {
  outer: [[0, 0], [10, 0], [10, 8], [0, 8]],
  holes: [],
};
const courtyard = [[3, 2], [7, 2], [7, 6], [3, 6]] as const;
const island: RoomBoundaryRegion = {
  outer: [[12, 0], [16, 0], [16, 4], [12, 4]],
  holes: [],
};

describe("immutable floor-region editing", () => {
  it("appends disconnected regions without mutating or aliasing the source", () => {
    const source = [outer];
    const result = appendFloorRegion(source, island.outer);
    expect(result).toHaveLength(2);
    expect(result[0]).toEqual(outer);
    expect(result[1]).toEqual(island);
    expect(result).not.toBe(source);
    expect(result[0]).not.toBe(source[0]);
    expect(result[0].outer).not.toBe(source[0].outer);
    expect(source).toEqual([outer]);
  });

  it("adds a courtyard only to the explicitly selected parent region", () => {
    const source = [outer, island];
    const result = appendFloorRegionHole(source, 0, courtyard);
    expect(result[0].holes).toEqual([courtyard]);
    expect(result[1]).toEqual(island);
    expect(source[0].holes).toEqual([]);
  });

  it("removes one hole while preserving other holes and disconnected regions", () => {
    const secondHole = [[1, 1], [2, 1], [2, 2], [1, 2]] as const;
    const source = [{ ...outer, holes: [courtyard, secondHole] }, island];
    const result = removeFloorRegionHole(source, 0, 0);
    expect(result[0].holes).toEqual([secondHole]);
    expect(result[1]).toEqual(island);
    expect(source[0].holes).toEqual([courtyard, secondHole]);
  });

  it("removes only the requested disconnected region", () => {
    expect(removeFloorRegion([outer, island], 1)).toEqual([outer]);
  });

  it("rejects missing region and hole indices without changing source data", () => {
    const source = [{ ...outer, holes: [courtyard] }];
    expect(() => appendFloorRegionHole(source, 2, courtyard)).toThrow(RangeError);
    expect(() => removeFloorRegion(source, -1)).toThrow(RangeError);
    expect(() => removeFloorRegionHole(source, 0, 1)).toThrow(RangeError);
    expect(source[0].holes).toEqual([courtyard]);
  });

  it("returns detached nested ring arrays for every operation", () => {
    const result = appendFloorRegionHole([outer], 0, courtyard);
    expect(result[0].holes[0]).not.toBe(courtyard);
    expect(result[0].holes[0][0]).not.toBe(courtyard[0]);
  });
});
