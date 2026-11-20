import { describe, expect, it } from "vitest";
import { buildWallNetwork, type WallBaseline } from "./wall-network";
import { buildWallOffsetPanels } from "./wall-offsets";
import { unionWallOffsetPanels } from "./wall-regions";
import { queryWallRegionCapsuleCollision, queryWallRegionCollision } from "./wall-region-collision";

const tolerance = { linear: 1e-8, area: 1e-10 };
const baseline = (id: string, ax: number, ay: number, bx: number, by: number): WallBaseline => ({
  id, a: { x: ax, y: ay }, b: { x: bx, y: by },
});
function buildRegions(input: WallBaseline[]) {
  const network = buildWallNetwork(input, tolerance);
  const walls = input.map(item => ({ id: item.id, thickness: 0.2 }));
  return unionWallOffsetPanels(buildWallOffsetPanels(network, walls).panels, tolerance).regions;
}

describe("queryWallRegionCollision", () => {
  it("blocks a swept footprint at an L-mitre without extending the wall to infinity", () => {
    const regions = buildRegions([
      baseline("east", 0, 0, 4, 0),
      baseline("north", 4, 0, 4, 3),
    ]);
    expect(queryWallRegionCollision({
      start: { x: 4.15, y: -0.5 }, end: { x: 4.15, y: 0.5 }, radius: 0.12,
    }, regions, tolerance).collides).toBe(true);
    expect(queryWallRegionCollision({
      start: { x: -1, y: -0.5 }, end: { x: -1, y: 0.5 }, radius: 0.12,
    }, regions, tolerance).collides).toBe(false);
  });

  it("detects tunnelling through a joined cross even when both endpoints are clear", () => {
    const regions = buildRegions([
      baseline("horizontal", -2, 0, 2, 0),
      baseline("vertical", 0, -2, 0, 2),
    ]);
    const result = queryWallRegionCollision({
      start: { x: -1, y: 0 }, end: { x: 1, y: 0 }, radius: 0.05,
    }, regions, tolerance);
    expect(result.collides).toBe(true);
    expect(result.collidingRegionIds).toEqual(["wall-region:1"]);
  });

  it("preserves a real enclosed void and its finite clearance", () => {
    const regions = buildRegions([
      baseline("south", 0, 0, 10, 0),
      baseline("east", 10, 0, 10, 8),
      baseline("north", 10, 8, 0, 8),
      baseline("west", 0, 8, 0, 0),
    ]);
    expect(queryWallRegionCollision({
      start: { x: 5, y: 4 }, end: { x: 5, y: 4 }, radius: 1,
    }, regions, tolerance).collides).toBe(false);
    expect(queryWallRegionCollision({
      start: { x: 0.15, y: 4 }, end: { x: 0.15, y: 4 }, radius: 0.06,
    }, regions, tolerance).collides).toBe(true);
  });

  it("is deterministic under region input reordering", () => {
    const regions = buildRegions([
      baseline("a", 0, 0, 2, 0),
      baseline("b", 5, 0, 7, 0),
    ]);
    const sweep = { start: { x: 1, y: 0.3 }, end: { x: 6, y: 0.3 }, radius: 0.05 };
    expect(queryWallRegionCollision(sweep, regions, tolerance)).toEqual(
      queryWallRegionCollision(sweep, [...regions].reverse(), tolerance),
    );
  });

  it("rejects invalid radii and malformed region boundaries", () => {
    expect(() => queryWallRegionCollision({
      start: { x: 0, y: 0 }, end: { x: 1, y: 1 }, radius: -1,
    }, [], tolerance)).toThrow(/finite and non-negative/);
    const regions = buildRegions([baseline("wall", 0, 0, 2, 0)]);
    const malformed = [{ ...regions[0], outer: [...regions[0].outer].reverse() }];
    expect(() => queryWallRegionCollision({
      start: { x: 0, y: 0 }, end: { x: 1, y: 1 }, radius: 0.1,
    }, malformed, tolerance)).toThrow(/counter-clockwise/);
  });
});


describe("queryWallRegionCapsuleCollision", () => {
  const region = {
    id: "test-wall",
    outer: [{ x: 0, y: 0 }, { x: 1, y: 0 }, { x: 1, y: 1 }, { x: 0, y: 1 }],
    holes: [],
    area: 1,
    sourceEdgeIds: [],
    sourceWallIds: [],
  };
  const capsule = (base: number, top: number) => queryWallRegionCapsuleCollision({
    start: { x: -0.18, y: 0.5 }, end: { x: -0.18, y: 0.5 },
    startFootElevation: 0, endFootElevation: 0,
    radius: 0.2, height: 1.8,
    regionBaseElevation: base, regionTopElevation: top,
  }, [region], tolerance);

  it("uses the reduced spherical-cap radius when a wall band only touches the upper cap", () => {
    expect(capsule(1.7, 2).collides).toBe(false);
  });

  it("retains full-radius collision when a wall band intersects the capsule's central segment", () => {
    expect(capsule(0.5, 0.7).collides).toBe(true);
  });

  it("detects a continuous capsule sweep through the joined wall material", () => {
    const result = queryWallRegionCapsuleCollision({
      start: { x: -1, y: 0.5 }, end: { x: 2, y: 0.5 },
      startFootElevation: 0, endFootElevation: 0,
      radius: 0.2, height: 1.8,
      regionBaseElevation: 0.5, regionTopElevation: 0.7,
    }, [region], tolerance);
    expect(result.collides).toBe(true);
    expect(result.collidingRegionIds).toEqual(["test-wall"]);
  });
});
