import { describe, expect, it } from "vitest";
import { demoBuilding } from "../domain/building";
import { WALK_BODY_HEIGHT, WALK_RADIUS, clampWalkPosition, findWalkSpawn, isWalkPositionClear, isWalkSweepClear, moveWalkPosition, stairProgressAt, validateStairConnection } from "./walkthrough-collision";
import { STAIR_RAIL_HEIGHT_OFFSET, STAIR_RAIL_SIDE_OFFSET } from "../geometry/stair-solid-collision";

describe("wall-aware walkthrough collision", () => {
  it("derives floor extents and camera eye elevation from the selected storey", () => {
    expect(clampWalkPosition(-5, 50, demoBuilding, "ground")).toEqual({ x: -2, z: 10, y: 1.6 });
    const first = clampWalkPosition(50, -5, demoBuilding, "first");
    expect(first.x).toBe(7.65);
    expect(first.z).toBe(0.35);
    expect(first.y).toBeCloseTo(4.8, 10);
  });

  it("finds a collision-free spawn on an additional storey without hard-coded floor IDs", () => {
    const thirdWalls = [
      { id: "v-ext-1", levelId: "attic", start: [0, 0] as const, end: [6, 0] as const, thickness: 0.2, height: 2.8, role: "external" as const },
      { id: "v-ext-2", levelId: "attic", start: [6, 0] as const, end: [6, 6] as const, thickness: 0.2, height: 2.8, role: "external" as const },
      { id: "v-ext-3", levelId: "attic", start: [6, 6] as const, end: [0, 6] as const, thickness: 0.2, height: 2.8, role: "external" as const },
      { id: "v-ext-4", levelId: "attic", start: [0, 6] as const, end: [0, 0] as const, thickness: 0.2, height: 2.8, role: "external" as const },
    ];
    const building = { ...demoBuilding, levels: [...demoBuilding.levels, { id: "attic", name: "Attic", elevation: 6.2, floorToFloor: 2.8 }], walls: [...demoBuilding.walls, ...thirdWalls], rooms: [...demoBuilding.rooms, { id: "attic-room", levelId: "attic", name: "Attic room", bounds: [0, 0, 6, 6] as const }] };
    const spawn = findWalkSpawn(building, "attic");
    expect(spawn.y).toBeCloseTo(7.8, 8);
    expect(isWalkPositionClear(spawn.x, spawn.z, building, "attic")).toBe(true);
  });
  it("uses finite rectangular wall footprints instead of rounded baseline capsules", () => {
    const wall = { id: "test-wall", levelId: "ground" as const, start: [2, 2] as const, end: [4, 2] as const, thickness: 0.2, height: 3, role: "internal" as const };
    const fixture = { ...demoBuilding, walls: [wall], openings: [] };
    expect(isWalkPositionClear(1.8, 1.8, fixture, "ground")).toBe(true);
    expect(isWalkPositionClear(1.9, 1.9, fixture, "ground")).toBe(false);
  });
  it("blocks the camera capsule at an internal wall", () => {
    expect(isWalkPositionClear(4.75, 2.5, demoBuilding, "ground")).toBe(false);
    expect(isWalkPositionClear(4.6, 2.5, demoBuilding, "ground")).toBe(true);
  });

  it("allows clearance only through an explicitly hosted door", () => {
    expect(isWalkPositionClear(4.6, 0.1, demoBuilding, "ground")).toBe(true);
    expect(isWalkPositionClear(3.8, 0.1, demoBuilding, "ground")).toBe(false);
  });

  it("allows passage through modeled internal doors on each storey", () => {
    expect(isWalkPositionClear(4.75, 3.6, demoBuilding, "ground")).toBe(true);
    expect(isWalkPositionClear(4.75, 2.2, demoBuilding, "ground")).toBe(false);
    expect(isWalkPositionClear(3.75, 2.8, demoBuilding, "first")).toBe(true);
    expect(isWalkPositionClear(3.75, 4.2, demoBuilding, "first")).toBe(false);
  });

  it("allows bounded ground-floor exit only through the hosted exterior door", () => {
    const start = { x: 4.65, z: 0.5, y: 1.6 };
    const exited = moveWalkPosition(start, 0, -1, demoBuilding, "ground");
    expect(exited.z).toBeLessThan(-0.2);
    expect(isWalkPositionClear(exited.x, exited.z, demoBuilding, "ground")).toBe(true);
    const blocked = moveWalkPosition({ x: 3.5, z: 0.5, y: 1.6 }, 0, -1, demoBuilding, "ground");
    expect(blocked.z).toBeGreaterThan(0);
  });
  it("does not treat a window as a traversable opening", () => {
    expect(isWalkPositionClear(2.5, 7.9, demoBuilding, "ground")).toBe(false);
  });

  it("keeps an authored fixed window assembly opaque to walkthrough collision", () => {
    const withAssembly = {
      ...demoBuilding,
      openings: demoBuilding.openings.map(opening =>
        opening.id === "g-window-north"
          ? { ...opening, windowAssembly: { frameWidth: 0.05, frameDepth: 0.06, glazingThickness: 0.006 } }
          : opening,
      ),
    };
    expect(isWalkPositionClear(2.5, 7.9, withAssembly, "ground")).toBe(false);
  });

  it("prevents movement tunnelling through an internal wall", () => {
    const start = { x: 4.5, z: 2.5, y: 1.6 };
    const moved = moveWalkPosition(start, 1, 0, demoBuilding, "ground");
    expect(moved.x).toBeLessThan(4.75);
    expect(moved.z).toBe(2.5);
  });

  it("keeps the camera at the storey's fixed eye datum", () => {
    const moved = moveWalkPosition({ x: 4, z: 4, y: 99 }, 0.1, 0, demoBuilding, "ground");
    expect(moved.y).toBe(1.6);
  });
  it("slides along an internal wall when diagonal movement is partly blocked", () => {
    const start = { x: 4.5, z: 1.5, y: 1.6 };
    const moved = moveWalkPosition(start, 1, 1, demoBuilding, "ground");
    expect(moved.x).toBeLessThan(4.75);
    expect(moved.z).toBeGreaterThan(2.3);
    expect(isWalkPositionClear(moved.x, moved.z, demoBuilding, "ground")).toBe(true);
  });

  it("continues along a clear axis when the requested diagonal enters a blocked wall", () => {
    const start = { x: 4.5, z: 1.5, y: 1.6 };
    const moved = moveWalkPosition(start, 1, 0.6, demoBuilding, "ground");
    expect(moved.x).toBeLessThan(4.75);
    expect(moved.z).toBeGreaterThan(start.z);
  });

  it("validates switchback flight runs, riser totals and intermediate landing elevation", () => {
    const stair = demoBuilding.stairs[0];
    expect(validateStairConnection(stair, demoBuilding)).toEqual([]);
    expect(validateStairConnection({ ...stair, landings: [{ ...stair.landings![0], elevation: 1.8 }] }, demoBuilding)).toContain("Stair landing elevation does not match its riser index");
    expect(validateStairConnection({ ...stair, flights: [{ ...stair.flights![0], treadDepth: 0.2 }, stair.flights![1]] }, demoBuilding)).toContain("Stair tread run does not match its flight length");
  });

  it("keeps all stair flights, rails and landings inside the modeled stairwell opening", () => {
    const stair = demoBuilding.stairs[0];
    expect(validateStairConnection(stair, demoBuilding)).toEqual([]);
    expect(validateStairConnection({ ...stair, openingBounds: [5.3, 2.2, 7.2, 5.7] }, demoBuilding)).toContain("Stair flight and handrail envelope must fit inside the stairwell opening");
  });
  it("tracks normalized progress and elevation across the switchback landing", () => {
    const stair = demoBuilding.stairs[0];
    const landing = stair.landings![0];
    const progress = stairProgressAt(landing.center[0], landing.center[1], demoBuilding);
    expect(progress?.progress).toBeCloseTo(0.5, 8);
    expect(progress?.elevation).toBeCloseTo(1.6, 8);
    expect(stairProgressAt(stair.start[0], stair.start[1], demoBuilding)?.progress).toBeCloseTo(0, 8);
    expect(stairProgressAt(stair.end[0], stair.end[1], demoBuilding)?.progress).toBeCloseTo(1, 8);
  });
  it("uses tread plateaus and eased riser transitions instead of a continuous ramp", () => {
    const flight = demoBuilding.stairs[0].flights![0];
    const sample = (progress: number) => stairProgressAt(flight.start[0] + (flight.end[0] - flight.start[0]) * progress, flight.start[1] + (flight.end[1] - flight.start[1]) * progress, demoBuilding)!;
    expect(sample(0.5).elevation).toBeCloseTo(0.8, 6);
    const before = sample(0.124).elevation;
    const after = sample(0.126).elevation;
    expect(after).toBeGreaterThanOrEqual(before);
    expect(after - before).toBeLessThan(0.02);
  });
  it("walks continuously from the lower stair landing to the upper storey", () => {
    const stair = demoBuilding.stairs[0];
    const [lower, upper] = stair.flights!;
    const start = { x: lower.start[0], z: lower.start[1], y: 1.6 };
    const landing = moveWalkPosition(start, lower.end[0] - lower.start[0], lower.end[1] - lower.start[1], demoBuilding, "ground");
    expect(landing.z).toBeCloseTo(lower.end[1], 6);
    expect(landing.y).toBeCloseTo(3.2, 6);
    const turned = moveWalkPosition(landing, upper.start[0] - lower.end[0], upper.start[1] - lower.end[1], demoBuilding, "ground");
    expect(turned.x).toBeCloseTo(upper.start[0], 6);
    expect(turned.y).toBeCloseTo(3.2, 6);
    const moved = moveWalkPosition(turned, upper.end[0] - upper.start[0], upper.end[1] - upper.start[1], demoBuilding, "ground");
    expect(moved.z).toBeCloseTo(upper.end[1], 6);
    expect(moved.y).toBeCloseTo(4.8, 6);
  });

  it("walks back down the same flight to the ground-storey datum", () => {
    const stair = demoBuilding.stairs[0];
    const [lower, upper] = stair.flights!;
    const start = { x: upper.end[0], z: upper.end[1], y: 4.8 };
    const landing = moveWalkPosition(start, upper.start[0] - upper.end[0], upper.start[1] - upper.end[1], demoBuilding, "first");
    expect(landing.z).toBeCloseTo(upper.start[1], 6);
    expect(landing.y).toBeCloseTo(3.2, 6);
    const turned = moveWalkPosition(landing, lower.end[0] - upper.start[0], lower.end[1] - upper.start[1], demoBuilding, "first");
    expect(turned.x).toBeCloseTo(lower.end[0], 6);
    expect(turned.y).toBeCloseTo(3.2, 6);
    const moved = moveWalkPosition(turned, lower.start[0] - lower.end[0], lower.start[1] - lower.end[1], demoBuilding, "first");
    expect(moved.z).toBeCloseTo(lower.start[1], 6);
    expect(moved.y).toBeCloseTo(1.6, 6);
  });
  it("disambiguates identical plan-space stair paths using the camera floor elevation", () => {
    const makeStair = (id: string, fromLevelId: string, toLevelId: string, rise: number, risers: number) => {
      const flight = {
        start: [2, 2] as const,
        end: [2, 4] as const,
        riserCount: risers,
        treadDepth: 2 / risers,
        riserHeight: rise / risers,
      };
      return {
        id, fromLevelId, toLevelId,
        start: flight.start, end: flight.end,
        width: 1, riserCount: risers, treadDepth: flight.treadDepth,
        riserHeight: flight.riserHeight, headroom: 2.1,
        flights: [flight],
        openingBounds: [1, 1, 3, 5] as const,
      };
    };
    const fixture = {
      ...demoBuilding,
      levels: [
        { id: "ground", name: "Ground", elevation: 0, floorToFloor: 3.2 },
        { id: "first", name: "First", elevation: 3.2, floorToFloor: 3.0 },
        { id: "attic", name: "Attic", elevation: 6.2, floorToFloor: 2.8 },
      ],
      stairs: [
        makeStair("a-ground-to-first", "ground", "first", 3.2, 16),
        makeStair("z-first-to-attic", "first", "attic", 3.0, 15),
      ],
    };

    expect(stairProgressAt(2, 3, fixture)?.stairId).toBe("a-ground-to-first");
    const upper = stairProgressAt(2, 3, fixture, 4.7);
    expect(upper?.stairId).toBe("z-first-to-attic");
    expect(upper?.fromLevelId).toBe("first");
    expect(upper?.toLevelId).toBe("attic");
    expect(upper?.elevation).toBeCloseTo(4.6, 8);
  });

});


describe("joined wall-region walkthrough collision", () => {
  it("uses the finite unioned L-junction footprint instead of independent infinite baselines", () => {
    const walls = [
      { id: "l-horizontal", levelId: "ground" as const, start: [0, 0] as const, end: [4, 0] as const, thickness: 0.2, height: 3, role: "internal" as const },
      { id: "l-vertical", levelId: "ground" as const, start: [4, 0] as const, end: [4, 3] as const, thickness: 0.2, height: 3, role: "internal" as const },
    ];
    const fixture = { ...demoBuilding, walls, openings: [] };
    expect(isWalkPositionClear(4.15, 0.05, fixture, "ground")).toBe(false);
    expect(isWalkPositionClear(-0.5, -0.5, fixture, "ground")).toBe(true);
  });

  it("opens a hosted door only while the camera eye elevation is inside its clear vertical interval", () => {
    expect(isWalkPositionClear(4.6, 0.1, demoBuilding, "ground", WALK_RADIUS, 1.6)).toBe(true);
    expect(isWalkPositionClear(4.6, 0.1, demoBuilding, "ground", WALK_RADIUS, 2.2)).toBe(false);
  });
});


describe("finite-height walkthrough controller integration", () => {
  it("blocks a raised-sill door when the camera eye clears but the lower body intersects the sill band", () => {
    const wall = {
      id: "raised-sill-wall",
      levelId: "ground" as const,
      start: [0, 0] as const,
      end: [4, 0] as const,
      thickness: 0.2,
      height: 3,
      role: "external" as const,
    };
    const fixture = {
      ...demoBuilding,
      levels: [demoBuilding.levels[0]],
      walls: [wall],
      stairs: [],
      openings: [{
        id: "raised-sill-door",
        kind: "door" as const,
        hostWallId: wall.id,
        offset: 1,
        width: 2,
        sillHeight: 0.6,
        height: 1.5,
      }],
    };
    // The eye at 1.6 m is inside the 0.6–2.1 m opening, but the body's
    // 0–1.6 m vertical span still intersects the solid 0–0.6 m sill band.
    expect(isWalkPositionClear(2, 0, fixture, "ground", WALK_RADIUS, 1.6)).toBe(false);
  });

  it("detects a vertical sweep through a wall even when both endpoint poses are clear", () => {
    const wall = {
      id: "vertical-sweep-wall",
      levelId: "ground" as const,
      start: [0, 0] as const,
      end: [4, 0] as const,
      thickness: 0.2,
      height: 3,
      role: "internal" as const,
    };
    const fixture = {
      ...demoBuilding,
      levels: [demoBuilding.levels[0]],
      walls: [wall],
      stairs: [],
      openings: [],
    };
    const below = { x: 2, z: 0, y: -1 };
    const above = { x: 2, z: 0, y: 4.8 };
    expect(isWalkPositionClear(below.x, below.z, fixture, "ground", WALK_RADIUS, below.y)).toBe(true);
    expect(isWalkPositionClear(above.x, above.z, fixture, "ground", WALK_RADIUS, above.y)).toBe(true);
    expect(isWalkSweepClear(below, above, fixture, "ground")).toBe(false);
  });

  it("checks wall solids on adjacent storeys while the controller is still on the lower plan level", () => {
    // At this pose the body is above the ground-storey wall tops but overlaps
    // the first-storey internal wall at x=4. The selected plan level is ground.
    expect(isWalkPositionClear(4.2, 2.5, demoBuilding, "ground", WALK_RADIUS, 4.8)).toBe(false);
  });

  it("rebuilds cached collision geometry when an immutable building snapshot is replaced", () => {
    const wall = {
      id: "cache-invalidation-wall",
      levelId: "ground" as const,
      start: [2, 2] as const,
      end: [4, 2] as const,
      thickness: 0.2,
      height: 3,
      role: "internal" as const,
    };
    const original = {
      ...demoBuilding,
      levels: [demoBuilding.levels[0]],
      walls: [wall],
      stairs: [],
      openings: [],
    };
    expect(isWalkPositionClear(3, 2, original, "ground")).toBe(false);

    const edited = {
      ...original,
      walls: [{ ...wall, start: [2, 5] as const, end: [4, 5] as const }],
    };
    expect(isWalkPositionClear(3, 2, edited, "ground")).toBe(true);
  });
});


describe("finite-height floor-slab walkthrough collision", () => {
  const slabOnlyBuilding = {
    ...demoBuilding,
    levels: [{
      id: "ground",
      name: "Ground",
      elevation: 0,
      floorToFloor: 3.2,
      slabThickness: 0.2,
      floorRegions: [{
        outer: [[0, 0], [4, 0], [4, 4], [0, 4]] as const,
        holes: [],
      }],
    }],
    walls: [],
    openings: [],
    stairs: [],
    rooms: [],
  };

  it("allows standing contact on either slab face but blocks a continuous vertical sweep through it", () => {
    expect(isWalkPositionClear(2, 2, slabOnlyBuilding, "ground", WALK_RADIUS, 1.6)).toBe(true);
    expect(isWalkPositionClear(2, 2, slabOnlyBuilding, "ground", WALK_RADIUS, -0.2)).toBe(true);
    expect(isWalkPositionClear(2, 2, slabOnlyBuilding, "ground", WALK_RADIUS, 1.5)).toBe(false);

    const below = { x: 2, z: 2, y: -0.2 };
    const above = { x: 2, z: 2, y: 1.6 };
    expect(isWalkPositionClear(below.x, below.z, slabOnlyBuilding, "ground", WALK_RADIUS, below.y)).toBe(true);
    expect(isWalkPositionClear(above.x, above.z, slabOnlyBuilding, "ground", WALK_RADIUS, above.y)).toBe(true);
    expect(isWalkSweepClear(below, above, slabOnlyBuilding, "ground")).toBe(false);
  });

  it("allows a vertical stair transition through the destination slab opening and blocks beside it", () => {
    const stair = {
      id: "slab-stair",
      fromLevelId: "ground",
      toLevelId: "first",
      start: [1.5, 1.5] as const,
      end: [1.5, 4.7] as const,
      width: 1,
      riserCount: 16,
      treadDepth: 0.2,
      riserHeight: 0.2,
      headroom: 2.1,
      openingBounds: [0.5, 0.5, 2.5, 5.5] as const,
    };
    const building = {
      ...demoBuilding,
      levels: [
        { id: "ground", name: "Ground", elevation: 0, floorToFloor: 3.2 },
        {
          id: "first",
          name: "First",
          elevation: 3.2,
          floorToFloor: 3,
          slabThickness: 0.2,
          floorRegions: [{
            outer: [[0, 0], [4, 0], [4, 6], [0, 6]] as const,
            holes: [],
          }],
        },
      ],
      walls: [],
      openings: [],
      stairs: [stair],
      rooms: [],
    };
    const lower = { x: 1.5, z: 3.1, y: 1.6 };
    const upper = { x: 1.5, z: 3.1, y: 4.8 };
    expect(isWalkSweepClear(lower, upper, building, "ground")).toBe(true);
    expect(isWalkSweepClear(
      { ...lower, x: 0.5, z: 0.5 },
      { ...upper, x: 0.5, z: 0.5 },
      building,
      "ground",
    )).toBe(false);
  });

  it("fails closed for an opening outside the floor domain and rebuilds after snapshot replacement", () => {
    const stair = {
      id: "invalid-slab-stair",
      fromLevelId: "ground",
      toLevelId: "first",
      start: [1.5, 1.5] as const,
      end: [1.5, 4.7] as const,
      width: 1,
      riserCount: 16,
      treadDepth: 0.2,
      riserHeight: 0.2,
      headroom: 2.1,
      openingBounds: [0.5, 0.5, 2.5, 5.5] as const,
    };
    const base = {
      ...demoBuilding,
      levels: [
        { id: "ground", name: "Ground", elevation: 0, floorToFloor: 3.2 },
        {
          id: "first",
          name: "First",
          elevation: 3.2,
          floorToFloor: 3,
          slabThickness: 0.2,
          floorRegions: [{
            outer: [[0, 0], [4, 0], [4, 4], [0, 4]] as const,
            holes: [],
          }],
        },
      ],
      walls: [],
      openings: [],
      stairs: [stair],
      rooms: [],
    };
    const lower = { x: 2, z: 2, y: 1.6 };
    const upper = { x: 2, z: 2, y: 4.8 };
    expect(isWalkSweepClear(lower, upper, base, "ground")).toBe(false);

    const edited = {
      ...base,
      stairs: [],
      levels: base.levels.map(level => level.id === "first" ? {
        ...level,
        floorRegions: [{
          outer: [[5, 5], [9, 5], [9, 9], [5, 9]] as const,
          holes: [],
        }],
      } : level),
    };
    expect(isWalkSweepClear(lower, upper, edited, "ground")).toBe(true);
  });
});


describe("sloped roof walkthrough collision integration", () => {
  const roof = {
    id: "walk-roof", levelId: "ground", name: "Walkthrough roof",
    regions: [{ outer: [[0, 0], [10, 0], [10, 8], [0, 8]] as const, holes: [] as const }],
    origin: [0, 0] as const, elevationOffset: 1.5, slopeX: 0, slopeZ: 0, thickness: 0.15,
  };

  it("blocks the finite-height body at an authored roof while preserving a clear lower pose", () => {
    const building = { ...demoBuilding, roofs: [roof] };
    expect(isWalkPositionClear(2, 2, building, "ground", WALK_RADIUS, 1.6)).toBe(false);
    const highRoof = { ...building, roofs: [{ ...roof, elevationOffset: 3 }] };
    expect(isWalkPositionClear(2, 2, highRoof, "ground", WALK_RADIUS, 1.6)).toBe(true);
  });

  it("fails closed for invalid roof geometry and rebuilds cache for a replaced immutable snapshot", () => {
    const valid = { ...demoBuilding, roofs: [{ ...roof, elevationOffset: 3 }] };
    expect(isWalkPositionClear(2, 2, valid, "ground", WALK_RADIUS, 1.6)).toBe(true);
    const edited = { ...valid, roofs: [{ ...roof, elevationOffset: 1.5 }] };
    expect(isWalkPositionClear(2, 2, edited, "ground", WALK_RADIUS, 1.6)).toBe(false);
    const invalid = { ...demoBuilding, roofs: [{ ...roof, slopeX: Number.NaN }] };
    expect(isWalkPositionClear(2, 2, invalid, "ground", WALK_RADIUS, 1.6)).toBe(false);
  });
});


describe("stair solid walkthrough collision integration", () => {
  const floorRegion = { outer: [[0, 0], [10, 0], [10, 8], [0, 8]] as const, holes: [] as const };
  const building = {
    ...demoBuilding,
    walls: [],
    rooms: [],
    roofs: [],
    levels: demoBuilding.levels.map(level => ({ ...level, floorRegions: [floorRegion] })),
  };

  it("allows both validated flight sweeps through the stair opening", () => {
    expect(isWalkSweepClear(
      { x: 5.8, z: 5.05, y: WALK_BODY_HEIGHT },
      { x: 5.8, z: 2.85, y: WALK_BODY_HEIGHT + 1.6 },
      building,
      "ground",
    )).toBe(true);
    expect(isWalkSweepClear(
      { x: 6.8, z: 2.85, y: WALK_BODY_HEIGHT + 1.6 },
      { x: 6.8, z: 5.05, y: WALK_BODY_HEIGHT + 3.2 },
      building,
      "ground",
    )).toBe(true);
  });

  it("blocks a lateral escape through the flight handrail", () => {
    const stair = demoBuilding.stairs[0];
    const flight = stair.flights![0];
    const fraction = (flight.start[1] - 4) / (flight.start[1] - flight.end[1]);
    const railX = flight.start[0] + stair.width / 2 + STAIR_RAIL_SIDE_OFFSET;
    const railY = fraction * flight.riserCount * flight.riserHeight + STAIR_RAIL_HEIGHT_OFFSET;
    const eye = railY + WALK_BODY_HEIGHT / 2;
    expect(isWalkSweepClear(
      { x: flight.start[0], z: 4, y: eye },
      { x: railX, z: 4, y: eye },
      building,
      "ground",
    )).toBe(false);
  });
});



describe("finite-height ceiling walkthrough collision", () => {
  const base = {
    ...demoBuilding,
    levels: [demoBuilding.levels[0]],
    walls: [],
    openings: [],
    stairs: [],
    rooms: [],
  };
  const ceiling = {
    id: "walk-ceiling",
    levelId: "ground",
    name: "Walkthrough ceiling",
    regions: [{ outer: [[0, 0], [4, 0], [4, 4], [0, 4]] as const, holes: [] as const }],
    elevationOffset: 2.2,
    thickness: 0.15,
  };

  it("allows exact soffit contact but blocks finite-body penetration", () => {
    const building = { ...base, ceilings: [ceiling] };
    expect(isWalkPositionClear(2, 2, building, "ground", WALK_RADIUS, 1.6)).toBe(true);
    // Eye at the 2.2 m soffit is exact non-penetrating contact from below.
    expect(isWalkPositionClear(2, 2, building, "ground", WALK_RADIUS, 2.2)).toBe(true);
    // A body fully above the 2.35 m top face is also clear.
    expect(isWalkPositionClear(2, 2, building, "ground", WALK_RADIUS, 4.0)).toBe(true);
    // Eye 2.4 m gives the 1.6 m body a 0.8 m foot datum, penetrating the 2.2 m soffit.
    expect(isWalkPositionClear(2, 2, building, "ground", WALK_RADIUS, 2.4)).toBe(false);
  });

  it("preserves courtyard voids but blocks when the body reaches the ceiling boundary", () => {
    const building = {
      ...base,
      ceilings: [{
        ...ceiling,
        regions: [{
          outer: [[0, 0], [4, 0], [4, 4], [0, 4]] as const,
          holes: [[[1, 1], [1, 3], [3, 3], [3, 1]] as const],
        }],
      }],
    };
    expect(isWalkPositionClear(2, 2, building, "ground", WALK_RADIUS, 2.4)).toBe(true);
    expect(isWalkPositionClear(1.05, 2, building, "ground", WALK_RADIUS, 2.4)).toBe(false);
  });

  it("blocks a continuous vertical sweep that passes through an overhead ceiling", () => {
    const building = { ...base, ceilings: [ceiling] };
    const below = { x: 2, z: 2, y: 1.6 };
    const raised = { x: 2, z: 2, y: 2.4 };
    expect(isWalkPositionClear(below.x, below.z, building, "ground", WALK_RADIUS, below.y)).toBe(true);
    expect(isWalkSweepClear(below, raised, building, "ground")).toBe(false);
  });

  it("fails closed for malformed ceilings and rebuilds after immutable snapshot replacement", () => {
    const blocked = { ...base, ceilings: [ceiling] };
    expect(isWalkPositionClear(2, 2, blocked, "ground", WALK_RADIUS, 2.4)).toBe(false);
    const moved = { ...blocked, ceilings: [{ ...ceiling, elevationOffset: 3 }] };
    expect(isWalkPositionClear(2, 2, moved, "ground", WALK_RADIUS, 2.4)).toBe(true);
    const invalid = { ...base, ceilings: [{ ...ceiling, thickness: 0 }] };
    expect(isWalkPositionClear(2, 2, invalid, "ground", WALK_RADIUS, 1.6)).toBe(false);
  });
});


describe("parametric door-leaf walkthrough collision", () => {
  const wall = {
    id: "door-host",
    levelId: "ground" as const,
    start: [0, 0] as const,
    end: [4, 0] as const,
    thickness: 0.2,
    height: 3,
    role: "internal" as const,
  };
  const door = {
    id: "swing-door",
    kind: "door" as const,
    hostWallId: wall.id,
    offset: 1,
    width: 1,
    sillHeight: 0,
    height: 2.1,
    doorLeaf: {
      hingeSide: "start" as const,
      swingDirection: "positive" as const,
      openAngleDegrees: 0,
      thickness: 0.04,
    },
  };
  const fixture = {
    ...demoBuilding,
    levels: [demoBuilding.levels[0]],
    walls: [wall],
    openings: [door],
    stairs: [],
    rooms: [],
    roofs: [],
    ceilings: [],
  };

  it("blocks passage through a closed physical door leaf", () => {
    expect(isWalkPositionClear(1.5, 0, fixture, "ground")).toBe(false);
  });

  it("allows passage when the same door leaf is swung clear of the doorway", () => {
    const opened = {
      ...fixture,
      openings: [{ ...door, doorLeaf: { ...door.doorLeaf, openAngleDegrees: 90 } }],
    };
    expect(isWalkPositionClear(1.5, 0, opened, "ground")).toBe(true);
    expect(isWalkPositionClear(1, -0.5, opened, "ground")).toBe(false);
  });

  it("keeps legacy door openings without leaf metadata traversable", () => {
    const legacy = { ...fixture, openings: [{ ...door, doorLeaf: undefined }] };
    expect(isWalkPositionClear(1.5, 0, legacy, "ground")).toBe(true);
  });
});
