import { describe, expect, it } from "vitest";
import { demoBuilding, type BuildingModel } from "./building";
import { decodeBuildingProject, encodeBuildingProject, loadBuildingProject, PROJECT_STORAGE_KEY, saveBuildingProject, type ProjectStorage } from "./project-storage";

class MemoryStorage implements ProjectStorage {
  private values = new Map<string, string>();
  getItem(key: string) { return this.values.get(key) ?? null; }
  setItem(key: string, value: string) { this.values.set(key, value); }
  removeItem(key: string) { this.values.delete(key); }
}

describe("versioned local project storage", () => {
  it("round-trips the canonical building model through a versioned envelope", () => {
    const raw = encodeBuildingProject(demoBuilding, "2026-11-10T00:00:00.000Z");
    expect(JSON.parse(raw)).toMatchObject({ schemaVersion: 1, savedAt: "2026-11-10T00:00:00.000Z" });
    expect(decodeBuildingProject(raw)).toEqual(demoBuilding);
  });

  it("loads and saves through an injected storage adapter", () => {
    const storage = new MemoryStorage();
    expect(loadBuildingProject(storage).status).toBe("empty");
    saveBuildingProject(demoBuilding, storage);
    expect(loadBuildingProject(storage)).toMatchObject({ status: "restored", building: demoBuilding });
    expect(storage.getItem(PROJECT_STORAGE_KEY)).not.toBeNull();
  });

  it("reports malformed JSON and unsupported schema versions without restoring a partial model", () => {
    expect(() => decodeBuildingProject("{")).toThrow(/valid JSON/);
    expect(() => decodeBuildingProject(JSON.stringify({ schemaVersion: 99, building: demoBuilding }))).toThrow(/unsupported/);
    const storage = new MemoryStorage();
    storage.setItem(PROJECT_STORAGE_KEY, "{");
    expect(loadBuildingProject(storage)).toMatchObject({ status: "invalid", building: null });
  });

  it("rejects duplicate storeys, degenerate walls and missing host references", () => {
    const duplicateLevels = { ...demoBuilding, levels: [...demoBuilding.levels, demoBuilding.levels[0]] };
    expect(() => decodeBuildingProject(encodeBuildingProject(duplicateLevels))).toThrow(/duplicate storey/);
    const invalidWall = { ...demoBuilding, walls: [{ ...demoBuilding.walls[0], end: demoBuilding.walls[0].start }] };
    expect(() => decodeBuildingProject(encodeBuildingProject(invalidWall))).toThrow(/invalid wall/);
    const invalidOpening = { ...demoBuilding, openings: [{ ...demoBuilding.openings[0], hostWallId: "missing-wall" }] };
    expect(() => decodeBuildingProject(encodeBuildingProject(invalidOpening))).toThrow(/invalid hosted opening/);
  });

  it("handles unavailable or throwing browser storage gracefully", () => {
    expect(loadBuildingProject({ getItem: () => { throw new Error("denied"); }, setItem: () => {}, removeItem: () => {} }))
      .toMatchObject({ status: "invalid", building: null, message: "denied" });
    expect(() => saveBuildingProject(demoBuilding, { getItem: () => null, setItem: () => { throw new Error("quota"); }, removeItem: () => {} }))
      .toThrow(/quota/);
  });
});


describe("persisted wall constraints", () => {
  it("round-trips valid persistent wall constraints", () => {
    const building = { ...demoBuilding, wallConstraints: [
      { id: "wall-horizontal", wallId: "g-ext-1", kind: "horizontal" as const },
      { id: "wall-length", wallId: "g-ext-2", kind: "length" as const, value: 8 },
    ] };
    expect(decodeBuildingProject(encodeBuildingProject(building)).wallConstraints).toEqual(building.wallConstraints);
  });

  it("rejects dangling and conflicting persisted constraints", () => {
    const dangling = { ...demoBuilding, wallConstraints: [{ id: "bad", wallId: "missing", kind: "horizontal" as const }] };
    expect(() => decodeBuildingProject(encodeBuildingProject(dangling))).toThrow(/invalid wall constraint/);
    const conflicting = { ...demoBuilding, wallConstraints: [
      { id: "h", wallId: "g-ext-1", kind: "horizontal" as const },
      { id: "v", wallId: "g-ext-1", kind: "vertical" as const },
    ] };
    expect(() => decodeBuildingProject(encodeBuildingProject(conflicting))).toThrow(/conflicting wall constraints/);
  });
});


describe("persisted structural model", () => {
  const structural = {
    columns: [{ id: "column-1", levelId: "ground", center: [1, 1] as const, width: 0.3, depth: 0.3, height: 3, baseElevation: 0, materialId: "material-1", sectionId: "section-1" }],
    beams: [{ id: "beam-1", levelId: "ground", start: [1, 1] as const, end: [4, 1] as const, width: 0.25, depth: 0.45, baseElevation: 2.5 }],
    foundations: [{ id: "foundation-1", levelId: "ground", kind: "isolated" as const, center: [1, 1] as const, width: 1.2, depth: 1.2, thickness: 0.4, baseElevation: -0.4 }],
    nodes: [{ id: "node-1", levelId: "ground", position: [1, 1] as const, elevation: 0 }],
    connections: [{ id: "connection-1", nodeId: "node-1", memberKind: "column" as const, memberId: "column-1", memberEnd: "base" as const, type: "rigid" as const }],
    supports: [{ id: "support-1", nodeId: "node-1", kind: "fixed" as const, restraints: { ux: true, uy: true, uz: true, rx: true, ry: true, rz: true } }],
    materials: [{ id: "material-1", name: "Concrete C30", category: "concrete" as const, densityKgPerM3: 2400, elasticModulusPa: 30e9, poissonRatio: 0.2, compressiveStrengthPa: 30e6 }],
    sections: [{ id: "section-1", name: "Column section", areaM2: 0.09, inertiaYM4: 0.000675, inertiaZM4: 0.000675, torsionalConstantM4: 0.0009, source: "User supplied" }],
    loadCases: [{ id: "case-1", name: "Dead load", category: "dead" as const, loads: [{ id: "load-1", targetKind: "member" as const, targetId: "beam-1", kind: "distributed-force" as const, components: [0, -1000, 0] as const }] }],
    loadCombinations: [{ id: "combo-1", name: "Ultimate", factors: [{ loadCaseId: "case-1", factor: 1.4 }] }],
  };

  it("round-trips structural members without changing legacy projects", () => {
    const building = { ...demoBuilding, structural };
    expect(decodeBuildingProject(encodeBuildingProject(building)).structural).toEqual(structural);
    expect(decodeBuildingProject(encodeBuildingProject(demoBuilding)).structural).toBeUndefined();
  });

  it("rejects malformed structural coordinates, duplicate IDs and unknown storeys", () => {
    const malformed = { ...demoBuilding, structural: { ...structural, columns: [{ ...structural.columns[0], center: null }] } };
    expect(() => decodeBuildingProject(JSON.stringify({ schemaVersion: 1, savedAt: "2026-11-10T00:00:00.000Z", building: malformed }))).toThrow(/invalid structural model/);
    const duplicate = { ...demoBuilding, structural: { ...structural, beams: [{ ...structural.beams[0], id: "column-1" }] } };
    expect(() => decodeBuildingProject(encodeBuildingProject(duplicate))).toThrow(/DUPLICATE_ID/);
    const missingLevel = { ...demoBuilding, structural: { ...structural, foundations: [{ ...structural.foundations[0], levelId: "missing" }] } };
    expect(() => decodeBuildingProject(encodeBuildingProject(missingLevel))).toThrow(/UNKNOWN_LEVEL/);
    const openingIdCollision: BuildingModel = {
      ...demoBuilding,
      structural,
      ceilings: [{
        id: "ceiling-with-service-opening",
        levelId: "ground",
        name: "Ceiling",
        regions: [{ outer: [[0, 0], [8, 0], [8, 6], [0, 6]] as const, holes: [] }],
        openings: [{ id: "column-1", name: "Duct", center: [6, 3] as const, width: 0.4, depth: 0.4, rotationRad: 0 }],
        elevationOffset: 2.7,
        thickness: 0.15,
      }],
    };
    expect(() => decodeBuildingProject(encodeBuildingProject(openingIdCollision))).toThrow(/duplicate building\/structural element IDs/i);
  });
});


describe("persisted parametric storey slab thickness", () => {
  it("round-trips explicit thickness while preserving legacy projects without the field", () => {
    const building = {
      ...demoBuilding,
      levels: demoBuilding.levels.map((level, index) =>
        index === 0 ? { ...level, slabThickness: 0.24 } : level,
      ),
    };
    expect(decodeBuildingProject(encodeBuildingProject(building)).levels[0].slabThickness).toBe(0.24);
    expect(decodeBuildingProject(encodeBuildingProject(demoBuilding)).levels[0].slabThickness).toBeUndefined();
  });

  it("rejects zero, negative, null and non-finite persisted slab thickness", () => {
    for (const slabThickness of [0, -0.1, null, Number.NaN, Number.POSITIVE_INFINITY]) {
      const building = {
        ...demoBuilding,
        levels: demoBuilding.levels.map((level, index) =>
          index === 0 ? { ...level, slabThickness } : level,
        ),
      };
      const raw = JSON.stringify({ schemaVersion: 1, savedAt: "2026-11-13T00:00:00.000Z", building });
      expect(() => decodeBuildingProject(raw)).toThrow(/slab thickness/);
    }
  });
});


describe("persisted parametric roof planes", () => {
  const roof = {
    id: "roof-main",
    levelId: "ground",
    name: "Main roof",
    regions: [
      { outer: [[0, 0], [8, 0], [8, 6], [0, 6]], holes: [[[2, 2], [2, 4], [4, 4], [4, 2]]] },
      { outer: [[2.5, 2.5], [3.5, 2.5], [3.5, 3.5], [2.5, 3.5]], holes: [] },
    ],
    origin: [4, 3],
    elevationOffset: 3,
    slopeX: 0.05,
    slopeZ: 0.12,
    thickness: 0.18,
  } as const;

  it("round-trips roofs with disconnected/void-capable region data and preserves legacy projects", () => {
    const building = { ...demoBuilding, roofs: [roof] };
    expect(decodeBuildingProject(encodeBuildingProject(building)).roofs).toEqual([roof]);
    expect(decodeBuildingProject(encodeBuildingProject(demoBuilding)).roofs).toBeUndefined();
  });

  it("rejects malformed roof parameters, rings, unknown storeys and duplicate IDs", () => {
    const invalidRoofs = [
      { ...roof, thickness: 0 },
      { ...roof, origin: [0, Number.NaN] },
      { ...roof, levelId: "missing" },
      { ...roof, regions: [{ outer: [[0, 0], [2, 2], [0, 2], [2, 0]], holes: [] }] },
      { ...roof, regions: [
        { outer: [[0, 0], [5, 0], [5, 5], [0, 5]], holes: [] },
        { outer: [[4, 4], [8, 4], [8, 8], [4, 8]], holes: [] },
      ] },
      { ...roof, id: "g-ext-1" },
    ];
    for (const invalidRoof of invalidRoofs) {
      const raw = JSON.stringify({ schemaVersion: 1, savedAt: "2026-11-13T00:00:00.000Z", building: { ...demoBuilding, roofs: [invalidRoof] } });
      expect(() => decodeBuildingProject(raw)).toThrow();
    }
  });
});



describe("persisted parametric ceilings", () => {
  const ceiling = {
    id: "ceiling-main",
    levelId: "ground",
    name: "Main ceiling",
    regions: [
      { outer: [[0, 0], [8, 0], [8, 6], [0, 6]], holes: [[[2, 2], [2, 4], [4, 4], [4, 2]]] },
      { outer: [[2.5, 2.5], [3.5, 2.5], [3.5, 3.5], [2.5, 3.5]], holes: [] },
    ],
    openings: [{
      id: "ceiling-opening-main",
      name: "Duct penetration",
      center: [6, 3],
      width: 0.6,
      depth: 0.4,
      rotationRad: Math.PI / 4,
    }],
    elevationOffset: 2.7,
    thickness: 0.15,
  } as const;

  it("round-trips ceiling regions and rectangular service openings and preserves legacy projects without ceilings", () => {
    const building = { ...demoBuilding, ceilings: [ceiling] };
    expect(decodeBuildingProject(encodeBuildingProject(building)).ceilings).toEqual([ceiling]);
    expect(decodeBuildingProject(encodeBuildingProject(demoBuilding)).ceilings).toBeUndefined();
  });

  it("rejects invalid ceiling parameters, topology, storey references and duplicate IDs", () => {
    const invalidCeilings = [
      { ...ceiling, thickness: 0 },
      { ...ceiling, elevationOffset: Number.POSITIVE_INFINITY },
      { ...ceiling, levelId: "missing" },
      { ...ceiling, regions: [{ outer: [[0, 0], [2, 2], [0, 2], [2, 0]], holes: [] }] },
      { ...ceiling, regions: [
        { outer: [[0, 0], [5, 0], [5, 5], [0, 5]], holes: [] },
        { outer: [[4, 4], [8, 4], [8, 8], [4, 8]], holes: [] },
      ] },
      { ...ceiling, id: "g-ext-1" },
      { ...ceiling, openings: [{ id: "opening-invalid", name: "Invalid", center: [2, 2], width: 0, depth: 0.5, rotationRad: 0 }] },
      { ...ceiling, openings: [{ id: "opening-outside", name: "Outside", center: [9, 3], width: 0.5, depth: 0.5, rotationRad: 0 }] },
      { ...ceiling, openings: [
        { id: "opening-a", name: "A", center: [6, 3], width: 0.6, depth: 0.6, rotationRad: 0 },
        { id: "opening-b", name: "B", center: [6.1, 3.1], width: 0.6, depth: 0.6, rotationRad: 0 },
      ] },
    ];
    for (const invalidCeiling of invalidCeilings) {
      const raw = JSON.stringify({
        schemaVersion: 1,
        savedAt: "2026-11-16T00:00:00.000Z",
        building: { ...demoBuilding, ceilings: [invalidCeiling] },
      });
      expect(() => decodeBuildingProject(raw)).toThrow();
    }
    const duplicate = JSON.stringify({
      schemaVersion: 1,
      savedAt: "2026-11-16T00:00:00.000Z",
      building: { ...demoBuilding, ceilings: [{ ...ceiling, id: "g-room-east" }] },
    });
    expect(() => decodeBuildingProject(duplicate)).toThrow(/duplicate building element IDs/i);
  });
});


describe("persisted parametric door leaves", () => {
  const leaf = {
    hingeSide: "start" as const,
    swingDirection: "positive" as const,
    openAngleDegrees: 90,
    thickness: 0.04,
  };

  it("round-trips door-leaf pose while preserving legacy hosted openings", () => {
    const building = {
      ...demoBuilding,
      openings: demoBuilding.openings.map(opening =>
        opening.id === "g-door-main" ? { ...opening, doorLeaf: leaf } : opening,
      ),
    };
    const restored = decodeBuildingProject(encodeBuildingProject(building));
    expect(restored.openings.find(opening => opening.id === "g-door-main")?.doorLeaf).toEqual(leaf);
    expect(decodeBuildingProject(encodeBuildingProject(demoBuilding)).openings.find(opening => opening.id === "g-door-main")?.doorLeaf).toBeUndefined();
  });

  it("rejects door-leaf metadata on windows and invalid hinge, angle or thickness values", () => {
    const invalid = [
      { ...leaf, openAngleDegrees: 181 },
      { ...leaf, openAngleDegrees: Number.NaN },
      { ...leaf, thickness: 0 },
      { ...leaf, thickness: 0.3 },
      { ...leaf, hingeSide: "middle" },
      { ...leaf, swingDirection: "inside" },
    ];
    for (const doorLeaf of invalid) {
      const building = {
        ...demoBuilding,
        openings: demoBuilding.openings.map(opening =>
          opening.id === "g-door-main" ? { ...opening, doorLeaf } : opening,
        ),
      };
      expect(() => decodeBuildingProject(encodeBuildingProject(building as unknown as BuildingModel))).toThrow(/door leaf/i);
    }
    const windowBuilding = {
      ...demoBuilding,
      openings: demoBuilding.openings.map(opening =>
        opening.id === "g-window-north" ? { ...opening, doorLeaf: leaf } : opening,
      ),
    };
    expect(() => decodeBuildingProject(encodeBuildingProject(windowBuilding as unknown as BuildingModel))).toThrow(/door leaf/i);
  });
});

describe("persisted parametric window assemblies", () => {
  const windowAssembly = { frameWidth: 0.05, frameDepth: 0.06, glazingThickness: 0.006 };

  it("round-trips fixed frame/glazing metadata and preserves legacy windows", () => {
    const building = {
      ...demoBuilding,
      openings: demoBuilding.openings.map(opening =>
        opening.id === "g-window-north" ? { ...opening, windowAssembly } : opening,
      ),
    };
    const restored = decodeBuildingProject(encodeBuildingProject(building));
    expect(restored.openings.find(opening => opening.id === "g-window-north")?.windowAssembly).toEqual(windowAssembly);
    expect(decodeBuildingProject(encodeBuildingProject(demoBuilding)).openings.find(opening => opening.id === "g-window-north")?.windowAssembly).toBeUndefined();
  });

  it("rejects impossible frames, glazing thicker than the frame and mixed door metadata", () => {
    const invalidSpecs = [
      { ...windowAssembly, frameWidth: 0.7 },
      { ...windowAssembly, frameDepth: 0.5 },
      { ...windowAssembly, glazingThickness: 0.07 },
    ];
    for (const spec of invalidSpecs) {
      const building = {
        ...demoBuilding,
        openings: demoBuilding.openings.map(opening =>
          opening.id === "g-window-north" ? { ...opening, windowAssembly: spec } : opening,
        ),
      };
      expect(() => decodeBuildingProject(encodeBuildingProject(building as unknown as BuildingModel))).toThrow(/window frame\/glazing/i);
    }
    const mixed = {
      ...demoBuilding,
      openings: demoBuilding.openings.map(opening =>
        opening.id === "g-window-north" ? {
          ...opening, windowAssembly,
          doorLeaf: { hingeSide: "start" as const, swingDirection: "positive" as const, openAngleDegrees: 0, thickness: 0.04 },
        } : opening,
      ),
    };
    expect(() => decodeBuildingProject(encodeBuildingProject(mixed as unknown as BuildingModel))).toThrow(/door leaf/i);
  });
});

describe("persisted nested room-topology assignments", () => {
  const assignment = {
    sourceRingId: "ring:outer",
    sourceFingerprint: "ring-v1:[[0,0],[4,0],[4,4],[0,4]]",
    roomId: "courtyard-suite",
    name: "Courtyard suite",
  };

  it("round-trips explicit per-storey semantic assignments", () => {
    const building = {
      ...demoBuilding,
      levels: demoBuilding.levels.map(level => level.id === "ground"
        ? { ...level, roomTopologyAssignments: [assignment] }
        : level),
    };
    expect(decodeBuildingProject(encodeBuildingProject(building))).toEqual(building);
  });

  it("rejects malformed, duplicate and conflicting assignments", () => {
    const withAssignments = (assignments: unknown[]) => ({
      ...demoBuilding,
      levels: demoBuilding.levels.map(level => level.id === "ground"
        ? { ...level, roomTopologyAssignments: assignments }
        : level),
    });
    expect(() => decodeBuildingProject(encodeBuildingProject(withAssignments([
      { ...assignment, sourceFingerprint: "not-a-ring-fingerprint" },
    ]) as unknown as BuildingModel))).toThrow(/invalid room-topology assignment/i);
    expect(() => decodeBuildingProject(encodeBuildingProject(withAssignments([
      assignment, assignment,
    ]) as unknown as BuildingModel))).toThrow(/duplicate room-topology source ring/i);
    expect(() => decodeBuildingProject(encodeBuildingProject(withAssignments([
      assignment, { ...assignment, sourceRingId: "ring:inner", name: "Different name" },
    ]) as unknown as BuildingModel))).toThrow(/conflicting names/i);
  });
});


describe("persisted complete nested-region fingerprints", () => {
  it("round-trips region-v2 assignments while retaining legacy ring-v1 compatibility", () => {
    const assignment = {
      sourceRingId: "ring:outer",
      sourceFingerprint: 'region-v2:{"outer":"ring-v1:[]","holes":[]}',
      roomId: "main", name: "Main",
    };
    const building = {
      ...demoBuilding,
      levels: demoBuilding.levels.map(level => level.id === "ground" ? { ...level, roomTopologyAssignments: [assignment] } : level),
    };
    expect(decodeBuildingProject(encodeBuildingProject(building))).toEqual(building);
  });
});
