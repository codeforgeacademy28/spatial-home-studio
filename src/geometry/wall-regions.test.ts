import { describe, expect, it } from "vitest";
import { buildWallNetwork, type WallBaseline } from "./wall-network";
import { buildWallOffsetPanels } from "./wall-offsets";
import { unionWallOffsetPanels } from "./wall-regions";

const tolerance = { linear: 1e-8, area: 1e-10 };
const baseline = (id: string, ax: number, ay: number, bx: number, by: number): WallBaseline => ({
  id, a: { x: ax, y: ay }, b: { x: bx, y: by },
});
function regions(input: WallBaseline[]) {
  const network = buildWallNetwork(input, tolerance);
  const walls = input.map(item => ({ id: item.id, thickness: 0.2 }));
  return unionWallOffsetPanels(buildWallOffsetPanels(network, walls).panels, tolerance);
}

describe("unionWallOffsetPanels", () => {
  it("unions an L junction into one non-overlapping plan region", () => {
    const result = regions([
      baseline("east", 0, 0, 4, 0),
      baseline("north", 4, 0, 4, 3),
    ]);
    expect(result.regions).toHaveLength(1);
    expect(result.regions[0].sourceWallIds).toEqual(["east", "north"]);
    expect(result.regions[0].holes).toHaveLength(0);
    expect(result.regions[0].area).toBeCloseTo(1.4, 6);
  });

  it("unions T and four-way cross junctions without leaving panel overlaps", () => {
    const tee = regions([
      baseline("top", -2, 0, 2, 0),
      baseline("stem", 0, -2, 0, 0),
    ]);
    const cross = regions([
      baseline("horizontal", -2, 0, 2, 0),
      baseline("vertical", 0, -2, 0, 2),
    ]);
    expect(tee.regions).toHaveLength(1);
    expect(cross.regions).toHaveLength(1);
    expect(tee.regions[0].area).toBeGreaterThan(0);
    expect(cross.regions[0].area).toBeGreaterThan(tee.regions[0].area);
  });

  it("preserves the central room void as a polygon hole", () => {
    const result = regions([
      baseline("south", 0, 0, 10, 0),
      baseline("east", 10, 0, 10, 8),
      baseline("north", 10, 8, 0, 8),
      baseline("west", 0, 8, 0, 0),
    ]);
    expect(result.regions).toHaveLength(1);
    expect(result.regions[0].holes).toHaveLength(1);
    expect(result.regions[0].area).toBeCloseTo(7.2, 6);
    expect(result.regions[0].holes[0].length).toBe(4);
  });

  it("keeps disconnected wall runs as separate regions", () => {
    const result = regions([
      baseline("a", 0, 0, 2, 0),
      baseline("b", 5, 0, 7, 0),
    ]);
    expect(result.regions).toHaveLength(2);
    expect(result.regions.map(region => region.sourceWallIds)).toEqual([["a"], ["b"]]);
  });

  it("is deterministic when panel input order changes", () => {
    const input = [
      baseline("a", 0, 0, 3, 0),
      baseline("b", 3, 0, 3, 2),
      baseline("c", 3, 2, 0, 2),
    ];
    const network = buildWallNetwork(input, tolerance);
    const panels = buildWallOffsetPanels(network, input.map(item => ({ id: item.id, thickness: 0.2 }))).panels;
    expect(unionWallOffsetPanels(panels, tolerance)).toEqual(
      unionWallOffsetPanels([...panels].reverse(), tolerance),
    );
  });

  it("rejects invalid panel rings and duplicate panel IDs", () => {
    const panel = {
      edgeId: "bad", wallId: "bad",
      corners: [{ x: 0, y: 0 }, { x: 1, y: 1 }, { x: 0, y: 1 }, { x: 1, y: 0 }] as const,
    };
    expect(() => unionWallOffsetPanels([panel], tolerance)).toThrow(/not a simple polygon/);
    expect(() => unionWallOffsetPanels([{
      ...panel, corners: [{ x: 0, y: 0 }, { x: 1, y: 0 }, { x: 1, y: 1 }, { x: 0, y: 1 }] as const,
    }, {
      ...panel, wallId: "other",
    }], tolerance)).toThrow(/duplicate/);
  });

  it("returns an empty region set for no panels", () => {
    expect(unionWallOffsetPanels([], tolerance)).toEqual({ regions: [], sourcePanelCount: 0 });
  });
});
