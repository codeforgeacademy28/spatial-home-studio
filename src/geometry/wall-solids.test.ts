import { describe, expect, it } from "vitest";
import { buildWallNetwork, type WallBaseline } from "./wall-network";
import { buildWallOffsetPanels } from "./wall-offsets";
import { unionWallOffsetPanels } from "./wall-regions";
import { extrudeWallRegions } from "./wall-solids";

const tolerance = { linear: 1e-8, area: 1e-10 };
const baseline = (id: string, ax: number, ay: number, bx: number, by: number): WallBaseline => ({
  id, a: { x: ax, y: ay }, b: { x: bx, y: by },
});
function buildRegions(input: WallBaseline[]) {
  const network = buildWallNetwork(input, tolerance);
  const walls = input.map(item => ({ id: item.id, thickness: 0.2 }));
  const offsets = buildWallOffsetPanels(network, walls);
  return unionWallOffsetPanels(offsets.panels, tolerance);
}

describe("extrudeWallRegions", () => {
  it("creates a closed wall shell with top, bottom and vertical faces", () => {
    const regions = buildRegions([
      baseline("south", 0, 0, 10, 0),
      baseline("east", 10, 0, 10, 8),
      baseline("north", 10, 8, 0, 8),
      baseline("west", 0, 8, 0, 0),
    ]);
    const result = extrudeWallRegions(regions, 0.25, 3.25, tolerance);
    expect(result.solids).toHaveLength(1);
    expect(result.faceCount).toBe(10);
    expect(result.solids[0].faces.filter(face => face.kind === "side")).toHaveLength(8);
    expect(result.solids[0].faces.filter(face => face.kind === "top" || face.kind === "bottom")).toHaveLength(2);
    expect(result.solids[0].volume).toBeCloseTo(21.6, 6);
  });

  it("preserves room holes in both caps and closes the inner vertical faces", () => {
    const regions = buildRegions([
      baseline("south", 0, 0, 10, 0),
      baseline("east", 10, 0, 10, 8),
      baseline("north", 10, 8, 0, 8),
      baseline("west", 0, 8, 0, 0),
    ]);
    const solid = extrudeWallRegions(regions, 0, 3, tolerance).solids[0];
    const top = solid.faces.find(face => face.kind === "top")!;
    const bottom = solid.faces.find(face => face.kind === "bottom")!;
    expect(top.kind === "top" ? top.holes : []).toHaveLength(1);
    expect(bottom.kind === "bottom" ? bottom.holes : []).toHaveLength(1);
    expect(solid.faces.filter(face => face.kind === "side" && face.ringIndex === 1)).toHaveLength(4);
  });

  it("creates separate closed solids for disconnected wall regions", () => {
    const regions = buildRegions([
      baseline("west", 0, 0, 2, 0),
      baseline("east", 5, 0, 7, 0),
    ]);
    const result = extrudeWallRegions(regions, 0, 2.8, tolerance);
    expect(result.solids).toHaveLength(2);
    expect(result.solids.every(solid => solid.faces.length === 6)).toBe(true);
    expect(result.solids.every(solid => solid.volume > 0)).toBe(true);
  });

  it("rejects invalid elevations and malformed plan rings", () => {
    const regions = buildRegions([baseline("wall", 0, 0, 2, 0)]);
    expect(() => extrudeWallRegions(regions, 2, 2, tolerance)).toThrow(/positive height/);
    const malformed = {
      ...regions,
      regions: [{
        ...regions.regions[0],
        outer: [{ x: 0, y: 0 }, { x: 1, y: 1 }, { x: 0, y: 1 }, { x: 1, y: 0 }],
        holes: [],
        area: 1,
      }],
    };
    expect(() => extrudeWallRegions(malformed, 0, 3, tolerance)).toThrow(/outer ring/);
  });
});
