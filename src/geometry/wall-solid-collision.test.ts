import { describe, expect, it } from "vitest";
import type { HostedOpening, WallElement } from "../domain/schema";
import { buildWallNetwork, type WallBaseline } from "./wall-network";
import { buildWallOffsetPanels } from "./wall-offsets";
import { unionWallOffsetPanels } from "./wall-regions";
import { buildWallOpeningVolume } from "./wall-opening-volume";
import {
  buildWallSolidCollisionModel,
  queryWallSolidCylinderCollision,
  type WallSolidBodySweep,
} from "./wall-solid-collision";

const tolerance = { linear: 1e-8, area: 1e-10 };

function wall(
  id: string,
  start: readonly [number, number],
  end: readonly [number, number],
  overrides: Partial<WallElement> = {},
): WallElement {
  return {
    id,
    storeyId: "ground",
    start,
    end,
    thickness: 0.2,
    height: 3,
    ...overrides,
  };
}

function volumeFor(
  walls: readonly WallElement[],
  openings: readonly HostedOpening[] = [],
) {
  const baselines: WallBaseline[] = walls.map(item => ({
    id: item.id,
    a: { x: item.start[0], y: item.start[1] },
    b: { x: item.end[0], y: item.end[1] },
  }));
  const network = buildWallNetwork(baselines, tolerance);
  const offsets = buildWallOffsetPanels(network, walls);
  const regions = unionWallOffsetPanels(offsets.panels, tolerance);
  const baseElevation = Math.min(...walls.map(item => item.baseElevation ?? 0));
  const topElevation = Math.max(...walls.map(item =>
    (item.baseElevation ?? 0) + item.height,
  ));
  return buildWallOpeningVolume(
    regions,
    walls,
    openings,
    baseElevation,
    topElevation,
    tolerance,
    offsets.panels,
  );
}

function sweep(overrides: Partial<WallSolidBodySweep> = {}): WallSolidBodySweep {
  return {
    start: { plan: { x: 2, y: -1 }, footElevation: 0 },
    end: { plan: { x: 2, y: 1 }, footElevation: 0 },
    radius: 0.15,
    height: 1.8,
    ...overrides,
  };
}

describe("buildWallSolidCollisionModel", () => {
  it("validates and snapshots the stitched opening-aware wall shell", () => {
    const model = buildWallSolidCollisionModel(
      volumeFor([wall("wall-a", [0, 0], [4, 0])]),
      tolerance,
    );
    expect(model.layers).toHaveLength(1);
    expect(model.topology.faceCount).toBeGreaterThan(0);
    expect(model.topology.edgeCount).toBeGreaterThan(0);
    expect(model.topology.volume).toBeCloseTo(0.8 * 3, 8);
  });

  it("rejects overlapping joined-wall regions before publishing a collision snapshot", () => {
    const volume = volumeFor([
      wall("first", [0, 0], [4, 0]),
      wall("second", [0, 2], [4, 2]),
    ]);
    const layer = volume.layers[0];
    expect(layer.regions.regions).toHaveLength(2);
    const [first, second] = layer.regions.regions;
    const malformed = {
      ...volume,
      layers: [{
        ...layer,
        regions: {
          ...layer.regions,
          regions: [
            first,
            { ...second, outer: first.outer, holes: first.holes, area: first.area },
          ],
        },
      }],
    };
    expect(() => buildWallSolidCollisionModel(malformed, tolerance))
      .toThrow(/positive-area overlap/);
  });

  it("rejects a layer whose solid metadata no longer matches its region", () => {
    const volume = volumeFor([wall("wall-a", [0, 0], [4, 0])]);
    const layer = volume.layers[0];
    const malformed = {
      ...volume,
      layers: [{
        ...layer,
        solids: { ...layer.solids, faceCount: layer.solids.faceCount + 1 },
      }],
    };
    expect(() => buildWallSolidCollisionModel(malformed, tolerance)).toThrow(/face count is inconsistent/);
  });

  it("rejects vertically overlapping or out-of-order volume layers", () => {
    const volume = volumeFor([wall("wall-a", [0, 0], [4, 0])]);
    const layer = volume.layers[0];
    const malformed = {
      ...volume,
      layers: [
        layer,
        { ...layer, baseElevation: 2, topElevation: 4 },
      ],
    };
    expect(() => buildWallSolidCollisionModel(malformed, tolerance)).toThrow(/ordered and vertically contiguous/);
  });
});

describe("queryWallSolidCylinderCollision", () => {
  it("blocks a finite-height body at joined wall material and detects fast tunnelling", () => {
    const walls = [
      wall("horizontal", [-2, 0], [2, 0]),
      wall("vertical", [0, -2], [0, 2]),
    ];
    const model = buildWallSolidCollisionModel(volumeFor(walls), tolerance);
    const result = queryWallSolidCylinderCollision({
      start: { plan: { x: -1, y: 0 }, footElevation: 0 },
      end: { plan: { x: 1, y: 0 }, footElevation: 0 },
      radius: 0.05,
      height: 1.8,
    }, model, tolerance);

    expect(result.collides).toBe(true);
    expect(result.collidingLayerIndices).toEqual([0]);
    expect(result.collidingRegionIds).toEqual(["wall-layer:1:region:1"]);
  });

  it("does not block a body wholly below an elevated wall, but blocks it once vertical overlap begins", () => {
    const elevated = wall("elevated", [0, 0], [4, 0], {
      baseElevation: 2,
      height: 1,
    });
    const model = buildWallSolidCollisionModel(volumeFor([elevated]), tolerance);
    const below = sweep({
      start: { plan: { x: 2, y: -1 }, footElevation: 0 },
      end: { plan: { x: 2, y: 1 }, footElevation: 0 },
      height: 1.8,
    });
    expect(queryWallSolidCylinderCollision(below, model, tolerance).collides).toBe(false);

    const overlapping = {
      ...below,
      start: { ...below.start, footElevation: 0.3 },
      end: { ...below.end, footElevation: 0.3 },
    };
    expect(queryWallSolidCylinderCollision(overlapping, model, tolerance).collides).toBe(true);
  });

  it("clips a vertically moving body to the exact wall-band overlap interval", () => {
    const model = buildWallSolidCollisionModel(
      volumeFor([wall("wall-a", [0, 0], [4, 0])]),
      tolerance,
    );
    const verticalSweep: WallSolidBodySweep = {
      start: { plan: { x: 2, y: 0 }, footElevation: -2 },
      end: { plan: { x: 2, y: 0 }, footElevation: 2 },
      radius: 0.1,
      height: 1,
    };
    expect(queryWallSolidCylinderCollision(verticalSweep, model, tolerance).collides).toBe(true);
  });

  it("clips a sub-tolerance vertical approach to the portion that overlaps the wall band", () => {
    const elevated = wall("elevated", [0, 0], [4, 0], {
      baseElevation: 2,
      height: 1,
    });
    const model = buildWallSolidCollisionModel(volumeFor([elevated]), tolerance);
    const verticalSweep: WallSolidBodySweep = {
      start: {
        plan: { x: 0.5, y: 0 },
        footElevation: 0.999999985,
      },
      end: {
        plan: { x: 2.5, y: 0 },
        footElevation: 0.999999995,
      },
      radius: 0.05,
      height: 1,
    };

    // The vertical travel is shorter than linear tolerance. The body starts
    // just below the expanded overlap band and enters it during the sweep.
    const result = queryWallSolidCylinderCollision(verticalSweep, model, tolerance);
    expect(result.collides).toBe(true);
    expect(result.collidingLayerIndices).toEqual([0]);

    const reversed = queryWallSolidCylinderCollision({
      ...verticalSweep,
      start: verticalSweep.end,
      end: verticalSweep.start,
    }, model, tolerance);
    expect(reversed).toEqual(result);
  });

  it("does not extend a sub-tolerance vertical departure beyond the actual wall-band overlap", () => {
    const elevated = wall("elevated", [0, 0], [4, 0], {
      baseElevation: 2,
      height: 1,
    });
    const model = buildWallSolidCollisionModel(volumeFor([elevated]), tolerance);
    const verticalSweep: WallSolidBodySweep = {
      start: {
        plan: { x: -2, y: 0.3 },
        footElevation: 0.999999995,
      },
      end: {
        plan: { x: 2, y: 0.05 },
        footElevation: 0.999999985,
      },
      radius: 0.05,
      height: 1,
    };

    // Only the first half of this short vertical movement overlaps the wall
    // band. The plan path approaches the wall only after the body has left it.
    const result = queryWallSolidCylinderCollision(verticalSweep, model, tolerance);
    expect(result.collides).toBe(false);
    expect(result.collidingLayerIndices).toEqual([]);
  });

  it("allows a body that fits through a hosted door void", () => {
    const host = wall("host", [0, 0], [4, 0]);
    const door: HostedOpening = {
      id: "door-a",
      kind: "door",
      hostWallId: host.id,
      offset: 1,
      width: 1,
      sillHeight: 0,
      height: 2.1,
    };
    const model = buildWallSolidCollisionModel(volumeFor([host], [door]), tolerance);
    const throughDoor = sweep({
      start: { plan: { x: 1.5, y: -1 }, footElevation: 0 },
      end: { plan: { x: 1.5, y: 1 }, footElevation: 0 },
      radius: 0.2,
      height: 1.8,
    });
    expect(queryWallSolidCylinderCollision(throughDoor, model, tolerance).collides).toBe(false);

    const tooCloseToJamb = {
      ...throughDoor,
      start: { ...throughDoor.start, plan: { x: 1.05, y: -1 } },
      end: { ...throughDoor.end, plan: { x: 1.05, y: 1 } },
    };
    expect(queryWallSolidCylinderCollision(tooCloseToJamb, model, tolerance).collides).toBe(true);
  });

  it("keeps a window's sill and head wall material blocking the body", () => {
    const host = wall("host", [0, 0], [4, 0]);
    const window: HostedOpening = {
      id: "window-a",
      kind: "window",
      hostWallId: host.id,
      offset: 1,
      width: 1,
      sillHeight: 0.9,
      height: 1.2,
    };
    const model = buildWallSolidCollisionModel(volumeFor([host], [window]), tolerance);
    const throughWindow = sweep({
      start: { plan: { x: 1.5, y: -1 }, footElevation: 0 },
      end: { plan: { x: 1.5, y: 1 }, footElevation: 0 },
      radius: 0.2,
      height: 1.8,
    });
    expect(queryWallSolidCylinderCollision(throughWindow, model, tolerance).collides).toBe(true);
  });

  it("preserves enclosed courtyard clearance in a joined wall ring", () => {
    const walls = [
      wall("south", [0, 0], [10, 0]),
      wall("east", [10, 0], [10, 8]),
      wall("north", [10, 8], [0, 8]),
      wall("west", [0, 8], [0, 0]),
    ];
    const model = buildWallSolidCollisionModel(volumeFor(walls), tolerance);
    const courtyard = sweep({
      start: { plan: { x: 5, y: 4 }, footElevation: 0 },
      end: { plan: { x: 5, y: 4 }, footElevation: 0 },
      radius: 1,
    });
    expect(queryWallSolidCylinderCollision(courtyard, model, tolerance).collides).toBe(false);
  });

  it("is deterministic under equivalent model and region ordering", () => {
    const walls = [
      wall("a", [0, 0], [2, 0]),
      wall("b", [5, 0], [7, 0]),
    ];
    const model = buildWallSolidCollisionModel(volumeFor(walls), tolerance);
    const reversedModel = buildWallSolidCollisionModel(volumeFor([...walls].reverse()), tolerance);
    const body = sweep({
      start: { plan: { x: 1, y: 0 }, footElevation: 0 },
      end: { plan: { x: 6, y: 0 }, footElevation: 0 },
    });
    expect(Object.isFrozen(model.layers)).toBe(true);
    expect(queryWallSolidCylinderCollision(body, model, tolerance)).toEqual(
      queryWallSolidCylinderCollision(body, reversedModel, tolerance),
    );
  });

  it("rejects invalid body dimensions and coordinates", () => {
    const model = buildWallSolidCollisionModel(
      volumeFor([wall("wall-a", [0, 0], [4, 0])]),
      tolerance,
    );
    expect(() => queryWallSolidCylinderCollision(
      sweep({ radius: -0.1 }), model, tolerance,
    )).toThrow(/finite and non-negative/);
    expect(() => queryWallSolidCylinderCollision(
      sweep({ height: 0 }), model, tolerance,
    )).toThrow(/finite and non-negative/);
    expect(() => queryWallSolidCylinderCollision(
      sweep({ start: { plan: { x: Number.NaN, y: 0 }, footElevation: 0 } }),
      model,
      tolerance,
    )).toThrow(/finite and non-negative/);
  });
});
