import { describe, expect, it } from "vitest";
import { demoBuilding } from "./building";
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
  });
});


describe("persisted architectural systems and MEP model", () => {
  it("round-trips roofs, ceilings, finish assemblies and MEP components", () => {
    const building = { ...demoBuilding, systems: {
      roofs: [{ id: "roof-a", levelId: "first", kind: "gable" as const, ridgeDirection: "x" as const, bounds: [0, 0, 8, 6] as const, riseM: 2, overhangM: 0.3 }],
      ceilings: [{ id: "ceiling-a", levelId: "ground", elevationM: 2.8, regions: [{ outer: [[0,0],[5,0],[5,8],[0,8]] as const, holes: [] }] }],
      finishMaterials: [{ id: "finish-material-a", name: "Ceramic tile", unit: "m2" as const, coveragePerUnit: 1 }],
      finishes: [{ id: "finish-a", levelId: "ground", surface: "floor" as const, areaM2: 40, materialId: "finish-material-a" }],
      mepComponents: [{ id: "mep-a", discipline: "electrical" as const, kind: "light" as const, levelId: "ground", name: "LED downlight", quantity: 8, unit: "each" as const }],
    } };
    expect(decodeBuildingProject(encodeBuildingProject(building)).systems).toEqual(building.systems);
  });

  it("rejects dangling MEP levels and invalid roof geometry", () => {
    const badMep = { ...demoBuilding, systems: { mepComponents: [{ id: "mep-bad", discipline: "electrical" as const, kind: "light" as const, levelId: "missing", name: "Light" }] } };
    expect(() => decodeBuildingProject(encodeBuildingProject(badMep))).toThrow(/UNKNOWN_LEVEL/);
    const badRoof = { ...demoBuilding, systems: { roofs: [{ id: "roof-bad", levelId: "ground", kind: "flat" as const, bounds: [5,5,1,1] as const, riseM: 0, overhangM: 0 }] } };
    expect(() => decodeBuildingProject(encodeBuildingProject(badRoof))).toThrow(/INVALID_ROOF_GEOMETRY/);
  });
});
