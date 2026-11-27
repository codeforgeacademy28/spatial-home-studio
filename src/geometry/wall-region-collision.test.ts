import { describe, expect, it } from "vitest";
import { buildWallNetwork, type WallBaseline } from "./wall-network";
import { buildWallOffsetPanels } from "./wall-offsets";
import { unionWallOffsetPanels, type WallPlanRegion } from "./wall-regions";
import { queryWallRegionCollision, validateWallRegionCollection } from "./wall-region-collision";

const tolerance = { linear: 1e-8, area: 1e-10 };
const baseline = (id: string, ax: number, ay: number, bx: number, by: number): WallBaseline => ({
  id, a: { x: ax, y: ay }, b: { x: bx, y: by },
});
function buildRegions(input: WallBaseline[]) {
  const network = buildWallNetwork(input, tolerance);
  const walls = input.map(item => ({ id: item.id, thickness: 0.2 }));
  return unionWallOffsetPanels(buildWallOffsetPanels(network, walls).panels, tolerance).regions;
}

function rectangleRegion(id: string, left: number, bottom: number, right: number, top: number): WallPlanRegion {
  return {
    id,
    outer: [
      { x: left, y: bottom }, { x: right, y: bottom },
      { x: right, y: top }, { x: left, y: top },
    ],
    holes: [],
    area: (right - left) * (top - bottom),
    sourceEdgeIds: [],
    sourceWallIds: [id],
  };
}

describe("validateWallRegionCollection", () => {
  it("rejects positive-area overlap instead of accepting independently valid but duplicated wall material", () => {
    expect(() => validateWallRegionCollection([
      rectangleRegion("first", 0, 0, 2, 2),
      rectangleRegion("second", 1, 0, 3, 2),
    ], tolerance)).toThrow(/positive-area overlap/);
  });

  it("accepts adjacent joined regions that share an edge without overlapping in area", () => {
    expect(() => validateWallRegionCollection([
      rectangleRegion("west", 0, 0, 1, 1),
      rectangleRegion("east", 1, 0, 2, 1),
    ], tolerance)).not.toThrow();
  });

  it("accepts a disconnected island occupying a parent region's explicit hole", () => {
    const donut: WallPlanRegion = {
      id: "donut",
      outer: [
        { x: 0, y: 0 }, { x: 10, y: 0 },
        { x: 10, y: 10 }, { x: 0, y: 10 },
      ],
      holes: [[
        { x: 3, y: 3 }, { x: 3, y: 7 },
        { x: 7, y: 7 }, { x: 7, y: 3 },
      ]],
      area: 84,
      sourceEdgeIds: [],
      sourceWallIds: ["donut"],
    };
    expect(() => validateWallRegionCollection([
      donut,
      rectangleRegion("island", 4, 4, 6, 6),
    ], tolerance)).not.toThrow();
  });

  it("rejects duplicate IDs and region area metadata that disagrees with ring geometry", () => {
    const first = rectangleRegion("same", 0, 0, 1, 1);
    expect(() => validateWallRegionCollection([
      first, { ...rectangleRegion("same", 2, 0, 3, 1) },
    ], tolerance)).toThrow(/duplicate wall region ID/);
    expect(() => validateWallRegionCollection([
      { ...first, area: 2 },
    ], tolerance)).toThrow(/area does not match/);
  });

  it("validates disjoint wall regions after large coordinate translation", () => {
    const offset = 1_000_000_000;
    expect(() => validateWallRegionCollection([
      rectangleRegion("west", offset, -offset, offset + 1, -offset + 1),
      rectangleRegion("east", offset + 1, -offset, offset + 2, -offset + 1),
    ], tolerance)).not.toThrow();
    expect(() => validateWallRegionCollection([
      rectangleRegion("first", offset, -offset, offset + 2, -offset + 2),
      rectangleRegion("overlap", offset + 1, -offset, offset + 3, -offset + 2),
    ], tolerance)).toThrow(/positive-area overlap/);
  });
});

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
  it("measures a non-zero sweep shorter than linear tolerance over its full segment", () => {
    const region = rectangleRegion("short-motion", 0, 0, 2, 2);
    const approaching = queryWallRegionCollision({
      start: { x: -1.5e-8, y: 0.5 },
      end: { x: -0.5e-8, y: 0.5 },
      radius: 0,
    }, [region], tolerance);
    expect(approaching.collides).toBe(true);
    expect(approaching.collidingRegionIds).toEqual(["short-motion"]);
    expect(approaching.minimumBoundaryDistance).toBeCloseTo(0.5e-8, 15);

    const receding = queryWallRegionCollision({
      start: { x: -3e-8, y: 1.5 },
      end: { x: -2.5e-8, y: 1.5 },
      radius: 0,
    }, [region], tolerance);
    expect(receding.collides).toBe(false);
    expect(receding.minimumBoundaryDistance).toBeCloseTo(2.5e-8, 15);
  });

  it("reports physical clearance for a tolerance-classified near contact", () => {
    const region = rectangleRegion("near", 0, 0, 2, 2);
    const withinTolerance = 0.5e-8;
    const near = queryWallRegionCollision({
      start: { x: -withinTolerance, y: 0.5 },
      end: { x: -withinTolerance, y: 1.5 },
      radius: 0,
    }, [region], tolerance);
    expect(near.collides).toBe(true);
    expect(near.collidingRegionIds).toEqual(["near"]);
    expect(near.minimumBoundaryDistance).toBeCloseTo(withinTolerance, 15);

    const beyondTolerance = 2e-8;
    const clear = queryWallRegionCollision({
      start: { x: -beyondTolerance, y: 0.5 },
      end: { x: -beyondTolerance, y: 1.5 },
      radius: 0,
    }, [region], tolerance);
    expect(clear.collides).toBe(false);
    expect(clear.minimumBoundaryDistance).toBeCloseTo(beyondTolerance, 15);
  });

  it("reports zero clearance for a true shallow-angle crossing", () => {
    const region = rectangleRegion("crossed", 0, 0, 2, 2);
    const result = queryWallRegionCollision({
      start: { x: -0.9e-8, y: 0.5 },
      end: { x: 0.9e-8, y: 1.5 },
      radius: 0,
    }, [region], tolerance);
    expect(result.collides).toBe(true);
    expect(result.minimumBoundaryDistance).toBe(0);
  });

  it("keeps swept-disc boundary distance stable in a large coordinate frame", () => {
    const offset = 1_000_000_000;
    const region = rectangleRegion("translated", offset, -offset, offset + 2, -offset + 2);
    const result = queryWallRegionCollision({
      start: { x: offset - 0.05, y: -offset + 1 },
      end: { x: offset - 0.05, y: -offset + 1 },
      radius: 0.1,
    }, [region], tolerance);
    expect(result.collides).toBe(true);
    expect(result.minimumBoundaryDistance).toBeCloseTo(0.05, 6);
  });
});

describe("wall collision narrow-gap metamorphic regressions", () => {
  it("preserves narrow-gap clearance and region attribution across seeded translations and input permutations", () => {
    // Fixed seeds keep every sub-millimetre failure reproducible without a new dependency.
    for (let seed = 1; seed <= 16; seed += 1) {
      const gap = (1 + seed * 0.25) * 1e-4;
      for (const offset of [0, 1_000_000_000]) {
        const west = rectangleRegion("west", offset, -offset, offset + 1, -offset + 1);
        const east = rectangleRegion("east", offset + 1 + gap, -offset, offset + 2 + gap, -offset + 1);
        const x = offset + 1 + gap * 0.25;
        const sweep = {
          start: { x, y: -offset + 0.5 },
          end: { x, y: -offset + 0.5 },
          radius: gap * 0.5,
        };
        validateWallRegionCollection([west, east], tolerance);
        const forward = queryWallRegionCollision(sweep, [west, east], tolerance);
        const reversed = queryWallRegionCollision(sweep, [east, west], tolerance);
        expect(forward.collides, `seed ${seed}, offset ${offset}: contact`).toBe(true);
        expect(forward.collidingRegionIds, `seed ${seed}, offset ${offset}: attribution`).toEqual(["west"]);
        expect(forward.minimumBoundaryDistance, `seed ${seed}, offset ${offset}: distance`).toBeCloseTo(gap * 0.25, 6);
        expect(reversed).toEqual(forward);
      }
    }
  });
});


describe("joined-wall collision at tolerance-classified T junctions", () => {
  it("builds one joined material region when a branch endpoint is within linear tolerance", () => {
    const regions = buildRegions([
      baseline("host", 0, 0, 6, 0),
      baseline("branch", 3, 5e-9, 3, 4),
    ]);
    expect(regions).toHaveLength(1);
    const result = queryWallRegionCollision({
      start: { x: 3, y: 0.05 },
      end: { x: 3, y: 0.05 },
      radius: 0.01,
    }, regions, tolerance);
    expect(result.collides).toBe(true);
    expect(result.collidingRegionIds).toEqual(["wall-region:1"]);
  });
});
