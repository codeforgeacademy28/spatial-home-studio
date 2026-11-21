import { describe, expect, it } from "vitest";
import type { BuildingModel, LevelId } from "../domain/building";
import {
  buildFloorSlabCollisionModel,
  queryFloorSlabCapsuleCollision,
  queryFloorSlabCylinderCollision,
} from "./floor-slab-collision";

const TOLERANCE = { linear: 1e-8, area: 1e-10 };

function building(
  floorRegions: NonNullable<BuildingModel["levels"][number]["floorRegions"]>,
  options: {
    levelId?: LevelId;
    elevation?: number;
    thickness?: number;
    stairs?: BuildingModel["stairs"];
  } = {},
): BuildingModel {
  const levelId = options.levelId ?? "ground";
  const elevation = options.elevation ?? 0;
  const stairs = options.stairs ?? [];
  const lowerLevels = [...new Set(stairs.map(stair => stair.fromLevelId))]
    .filter(id => id !== levelId)
    .map(id => ({ id, name: id, elevation: elevation - 3, floorToFloor: 3 }));
  return {
    id: "slab-fixture",
    name: "Slab fixture",
    units: "m",
    levels: [...lowerLevels, {
      id: levelId,
      name: "Ground",
      elevation,
      floorToFloor: 3,
      slabThickness: options.thickness ?? 0.2,
      floorRegions,
    }],
    walls: [],
    openings: [],
    stairs: options.stairs ?? [],
    rooms: [],
    siteBounds: [-2, -2, 6, 6],
  };
}

const square = {
  outer: [[0, 0], [4, 0], [4, 4], [0, 4]] as const,
  holes: [] as const,
};

describe("horizontal floor-slab collision geometry", () => {
  it("builds a closed slab solid while preserving authored courtyard holes", () => {
    const model = buildFloorSlabCollisionModel(building([{
      outer: square.outer,
      holes: [[[1, 1], [1, 3], [3, 3], [3, 1]]],
    }]), "ground", TOLERANCE)!;

    expect(model.baseElevation).toBeCloseTo(-0.2, 12);
    expect(model.topElevation).toBe(0);
    expect(model.thickness).toBe(0.2);
    expect(model.regions).toHaveLength(1);
    expect(model.regions[0].holes).toHaveLength(1);
    expect(model.topology.solidCount).toBe(1);
    expect(model.topology.faceCount).toBeGreaterThan(0);
    expect(model.topology.volumeM3).toBeCloseTo(2.4, 10);
  });

  it("subtracts a destination-storey stair opening and retains other disjoint floor regions", () => {
    const second = {
      outer: [[6, 0], [8, 0], [8, 2], [6, 2]] as const,
      holes: [] as const,
    };
    const stair = {
      id: "stair",
      fromLevelId: "lower",
      toLevelId: "ground",
      start: [1.5, 1.5] as const,
      end: [1.5, 2.5] as const,
      width: 1,
      riserCount: 5,
      treadDepth: 0.2,
      riserHeight: 0.6,
      headroom: 2.1,
      openingBounds: [0.8, 0.8, 2.2, 3.2] as const,
    };
    const model = buildFloorSlabCollisionModel(building([square, second], { stairs: [stair] }), "ground", TOLERANCE)!;

    expect(model.regions).toHaveLength(2);
    const opened = model.regions.find(region => region.holes.length === 1);
    const untouched = model.regions.find(region => region.holes.length === 0);
    expect(opened).toBeDefined();
    expect(untouched).toBeDefined();
    expect(untouched!.outer.some(point => point.x >= 6)).toBe(true);
  });

  it("merges adjacent floor regions but rejects positive-area overlap", () => {
    const adjacent = [
      square,
      { outer: [[4, 0], [6, 0], [6, 4], [4, 4]] as const, holes: [] as const },
    ];
    expect(buildFloorSlabCollisionModel(building(adjacent), "ground", TOLERANCE)!.regions).toHaveLength(1);

    const overlapping = [
      square,
      { outer: [[3, 0], [6, 0], [6, 4], [3, 4]] as const, holes: [] as const },
    ];
    expect(() => buildFloorSlabCollisionModel(building(overlapping), "ground", TOLERANCE))
      .toThrow(/positive-area overlap/i);
  });

  it("rejects stair openings outside the floor domain and overlapping openings", () => {
    const outside = {
      id: "outside",
      fromLevelId: "lower",
      toLevelId: "ground",
      start: [4.5, 1] as const,
      end: [4.5, 2] as const,
      width: 1,
      riserCount: 5,
      treadDepth: 0.2,
      riserHeight: 0.6,
      headroom: 2.1,
      openingBounds: [3.9, 0.4, 5.1, 2.6] as const,
    };
    expect(() => buildFloorSlabCollisionModel(building([square], { stairs: [outside] }), "ground", TOLERANCE))
      .toThrow(/not fully contained/i);

    const valid = {
      ...outside,
      start: [1.5, 1.5] as const,
      end: [1.5, 2.5] as const,
      openingBounds: [0.8, 0.8, 2.2, 3.2] as const,
    };
    const first = { ...valid, id: "first" };
    const second = { ...valid, id: "second", start: [1.6, 1.5] as const, end: [1.6, 2.5] as const,
      openingBounds: [0.9, 0.8, 2.3, 3.2] as const };
    expect(() => buildFloorSlabCollisionModel(building([square], { stairs: [first, second] }), "ground", TOLERANCE))
      .toThrow(/positive-area overlap/i);
  });

  it("cuts the oriented flight corridor and landing footprints instead of the axis-aligned envelope", () => {
    const diagonal = {
      id: "diagonal-stair",
      fromLevelId: "lower",
      toLevelId: "ground",
      start: [2, 2] as const,
      end: [4, 4] as const,
      width: 1,
      riserCount: 4,
      treadDepth: Math.SQRT2 / 2,
      riserHeight: 0.75,
      headroom: 2.1,
      openingBounds: [1.2, 1.2, 4.8, 4.8] as const,
    };
    const model = buildFloorSlabCollisionModel(building([{
      outer: [[0, 0], [6, 0], [6, 6], [0, 6]],
      holes: [],
    }], { stairs: [diagonal] }), "ground", TOLERANCE)!;
    const query = (x: number, z: number) => queryFloorSlabCylinderCollision({
      start: { plan: { x, y: z }, footElevation: -0.1 },
      end: { plan: { x, y: z }, footElevation: -0.1 },
      radius: 0.1,
      height: 1.6,
    }, model, TOLERANCE);

    expect(model.regions).toHaveLength(1);
    expect(model.regions[0].holes).toHaveLength(1);
    expect(query(3, 3).collides).toBe(false);
    // This point lies inside the old rectangular bounds but outside the
    // diagonal flight and landing union, so the slab must remain solid.
    expect(query(2, 4).collides).toBe(true);
  });

  it("blocks continuous vertical penetration but allows exact top and underside contact", () => {
    const model = buildFloorSlabCollisionModel(building([square]), "ground", TOLERANCE)!;
    const sweep = (startFoot: number, endFoot: number) => queryFloorSlabCylinderCollision({
      start: { plan: { x: 2, y: 2 }, footElevation: startFoot },
      end: { plan: { x: 2, y: 2 }, footElevation: endFoot },
      radius: 0.1,
      height: 1.6,
    }, model, TOLERANCE);

    expect(sweep(0, 0).collides).toBe(false);
    expect(sweep(-1.8, -1.8).collides).toBe(false);
    expect(sweep(-1.8, 0).collides).toBe(true);
    expect(sweep(-0.1, -0.1).collides).toBe(true);
    // Moving the body bottom to the slab underside penetrates the slab; only
    // the pose whose body top merely touches the underside is clear.
    expect(sweep(-2, -1.8).collides).toBe(false);
  });

  it("preserves courtyard voids and blocks the finite body at their boundaries", () => {
    const model = buildFloorSlabCollisionModel(building([{
      outer: square.outer,
      holes: [[[1, 1], [1, 3], [3, 3], [3, 1]]],
    }]), "ground", TOLERANCE)!;
    const query = (x: number, radius: number) => queryFloorSlabCylinderCollision({
      start: { plan: { x, y: 2 }, footElevation: -0.1 },
      end: { plan: { x, y: 2 }, footElevation: -0.1 },
      radius,
      height: 1.6,
    }, model, TOLERANCE);

    expect(query(2, 0.1).collides).toBe(false);
    expect(query(0.9, 0.2).collides).toBe(true);
    expect(query(0.5, 0.1).collides).toBe(true);
  });


  it("does not invent a zero-area slab from a single or collinear wall envelope", () => {
    const degenerate: BuildingModel = {
      ...building([]),
      walls: [{
        id: "single-wall",
        levelId: "ground",
        start: [0, 0] as const,
        end: [4, 0] as const,
        thickness: 0.2,
        height: 3,
        role: "internal" as const,
      }],
      levels: [{ id: "ground", name: "Ground", elevation: 0, floorToFloor: 3 }],
    };
    expect(buildFloorSlabCollisionModel(degenerate, "ground", TOLERANCE)).toBeNull();
  });

  it("returns no slab model when neither explicit floor regions nor storey walls exist", () => {
    const empty: BuildingModel = {
      ...building([]),
      levels: [{ id: "ground", name: "Ground", elevation: 0, floorToFloor: 3 }],
    };
    expect(buildFloorSlabCollisionModel(empty, "ground", TOLERANCE)).toBeNull();
  });
});


describe("rounded capsule floor-slab collision", () => {
  it("uses a reduced rounded-cap footprint at the slab's vertical edge", () => {
    const model = buildFloorSlabCollisionModel(building([square]), "ground", TOLERANCE)!;
    // Standing on the slab beside its edge: the bottom cap's cross-section shrinks to
    // zero at the slab's top face, so a 0.18 m overhang is not a collision.
    const result = queryFloorSlabCapsuleCollision({
      start: { plan: { x: -0.18, y: 2 }, footElevation: model.topElevation },
      end: { plan: { x: -0.18, y: 2 }, footElevation: model.topElevation },
      radius: 0.2, height: 1.8,
    }, model, TOLERANCE);
    expect(result.collides).toBe(false);
  });

  it("preserves courtyard-hole clearance for a rounded capsule", () => {
    const model = buildFloorSlabCollisionModel(building([{
      outer: square.outer,
      holes: [[[1, 1], [1, 3], [3, 3], [3, 1]]],
    }]), "ground", TOLERANCE)!;
    const result = queryFloorSlabCapsuleCollision({
      start: { plan: { x: 2, y: 2 }, footElevation: model.baseElevation },
      end: { plan: { x: 2, y: 2 }, footElevation: model.baseElevation },
      radius: 0.2, height: 1.8,
    }, model, TOLERANCE);
    expect(result.collides).toBe(false);
  });
});
