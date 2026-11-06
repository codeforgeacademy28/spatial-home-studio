import { describe, expect, it } from "vitest";
import { buildWallNetwork, type WallSegment2 } from "./walls";

const wall = (id: string, start: [number, number], end: [number, number], thickness = 0.2): WallSegment2 =>
  ({ id, start, end, thickness });

describe("buildWallNetwork", () => {
  it("offsets a single baseline equally on both sides", () => {
    const result = buildWallNetwork([wall("horizontal", [0, 0], [4, 0])]);
    expect(result.footprints[0].outline).toEqual([
      [0, 0.1], [4, 0.1], [4, -0.1], [0, -0.1],
    ]);
    expect(result.junctions).toHaveLength(2);
    expect(result.junctions.every((junction) => junction.kind === "endpoint")).toBe(true);
  });

  it("creates a deterministic 90-degree L mitre", () => {
    const result = buildWallNetwork([
      wall("east", [0, 0], [4, 0]),
      wall("north", [4, 0], [4, 3]),
    ]);
    const east = result.footprints.find((item) => item.wallId === "east")!;
    const north = result.footprints.find((item) => item.wallId === "north")!;
    expect(east.outline[1]).toEqual([3.9, 0.1]);
    expect(north.outline[3]).toEqual([3.9, 0.1]);
    expect(result.junctions.find((item) => item.point[0] === 4 && item.point[1] === 0)?.kind).toBe("L");
  });

  it("classifies T and cross junctions from shared endpoints", () => {
    const t = buildWallNetwork([
      wall("stem", [0, -2], [0, 0]),
      wall("left", [-2, 0], [0, 0]),
      wall("right", [0, 0], [2, 0]),
    ]);
    expect(t.junctions.find((item) => item.point[0] === 0 && item.point[1] === 0)?.kind).toBe("T");

    const cross = buildWallNetwork([
      wall("north", [0, 0], [0, 2]),
      wall("east", [0, 0], [2, 0]),
      wall("south", [0, 0], [0, -2]),
      wall("west", [0, 0], [-2, 0]),
    ]);
    expect(cross.junctions.find((item) => item.point[0] === 0 && item.point[1] === 0)?.kind).toBe("cross");
  });

  it("is independent of input order", () => {
    const walls = [wall("a", [0, 0], [3, 0]), wall("b", [3, 0], [3, 2])];
    expect(buildWallNetwork(walls)).toEqual(buildWallNetwork([...walls].reverse()));
  });

  it("rejects zero thickness, non-finite coordinates and degenerate baselines", () => {
    expect(() => buildWallNetwork([wall("zero", [0, 0], [1, 0], 0)])).toThrow(/thickness/);
    expect(() => buildWallNetwork([wall("nan", [0, 0], [Number.NaN, 1])])).toThrow(/non-finite/);
    expect(() => buildWallNetwork([wall("short", [0, 0], [0, 0])])).toThrow(/degenerate/);
  });

  it("rejects invalid tolerance and duplicate ids", () => {
    expect(() => buildWallNetwork([wall("a", [0, 0], [1, 0])], { nodeTolerance: 0 })).toThrow(/nodeTolerance/);
    expect(() => buildWallNetwork([wall("a", [0, 0], [1, 0]), wall("a", [1, 0], [2, 0])])).toThrow(/duplicated/);
  });
});
