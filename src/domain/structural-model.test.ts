import { describe, expect, it } from "vitest";
import { demoBuilding } from "./building";
import { calculateStructuralQuantitySchedule, validateStructuralModel, type StructuralModel } from "./structural-model";

const model: StructuralModel = {
  columns: [{ id: "c1", levelId: "ground", center: [1, 2], width: 0.3, depth: 0.4, height: 3, baseElevation: 0 }],
  beams: [{ id: "b1", levelId: "ground", start: [0, 0], end: [4, 0], width: 0.25, depth: 0.5, baseElevation: 2.5 }],
  foundations: [{ id: "f1", levelId: "ground", kind: "isolated", center: [1, 2], width: 1.5, depth: 1.5, thickness: 0.45, baseElevation: -0.45 }],
};

describe("deterministic structural primitives", () => {
  it("validates and calculates stable geometric prism quantities", () => {
    expect(validateStructuralModel(model, demoBuilding.levels)).toEqual([]);
    const result = calculateStructuralQuantitySchedule(model, demoBuilding.levels);
    expect(result.rows.map(row => row.elementId)).toEqual(["b1", "c1", "f1"]);
    expect(result.totals.columnVolume).toBeCloseTo(0.36);
    expect(result.totals.beamVolume).toBeCloseTo(0.5);
    expect(result.totals.foundationVolume).toBeCloseTo(1.0125);
    expect(result.totals.volume).toBeCloseTo(1.8725);
  });

  it("rejects duplicate IDs across structural element kinds", () => {
    const invalid = { ...model, beams: [{ ...model.beams[0], id: "c1" }] };
    expect(validateStructuralModel(invalid, demoBuilding.levels)).toContainEqual(expect.objectContaining({ code: "DUPLICATE_ID", elementId: "c1" }));
    expect(() => calculateStructuralQuantitySchedule(invalid, demoBuilding.levels)).toThrow(/DUPLICATE_ID/);
  });

  it("rejects unknown storeys and malformed dimensions", () => {
    const invalid = {
      ...model,
      columns: [{ ...model.columns[0], levelId: "missing", width: 0 }],
    };
    const issues = validateStructuralModel(invalid, demoBuilding.levels);
    expect(issues.map(issue => issue.code)).toEqual(expect.arrayContaining(["UNKNOWN_LEVEL", "INVALID_COLUMN_GEOMETRY"]));
  });

  it("rejects zero-length beams and unsupported foundation kinds", () => {
    const invalid = {
      ...model,
      beams: [{ ...model.beams[0], end: [0, 0] as const }],
      foundations: [{ ...model.foundations[0], kind: "pile" as never }],
    };
    const issues = validateStructuralModel(invalid, demoBuilding.levels);
    expect(issues.map(issue => issue.code)).toEqual(expect.arrayContaining(["INVALID_BEAM_GEOMETRY", "INVALID_FOUNDATION_GEOMETRY"]));
  });

  it("validates structural nodes, member-end connections and support restraints", () => {
    const topology: StructuralModel = {
      ...model,
      nodes: [{ id: "node-1", levelId: "ground", position: [0, 0], elevation: 2.5 }],
      connections: [{ id: "connection-1", nodeId: "node-1", memberKind: "beam", memberId: "b1", memberEnd: "start", type: "pinned", endReleases: { rx: false, ry: true, rz: true } }],
      supports: [{ id: "support-1", nodeId: "node-1", kind: "fixed", restraints: { ux: true, uy: true, uz: true, rx: true, ry: true, rz: true } }],
    };
    expect(validateStructuralModel(topology, demoBuilding.levels)).toEqual([]);
    const dangling = { ...topology, connections: [{ ...topology.connections![0], memberId: "missing" }] };
    expect(validateStructuralModel(dangling, demoBuilding.levels).map(issue => issue.code)).toContain("DANGLING_CONNECTION_MEMBER");
    const misplaced = { ...topology, nodes: [{ ...topology.nodes![0], position: [0.5, 0] as const }] };
    expect(validateStructuralModel(misplaced, demoBuilding.levels).map(issue => issue.code)).toContain("CONNECTION_POSITION_MISMATCH");
    const unrestrained = { ...topology, supports: [{ ...topology.supports![0], restraints: { ux: false, uy: false, uz: false, rx: false, ry: false, rz: false } }] };
    expect(validateStructuralModel(unrestrained, demoBuilding.levels).map(issue => issue.code)).toContain("INVALID_SUPPORT_RESTRAINTS");
  });

  it("checks member-end elevations and permits a column top to connect across storeys", () => {
    const wrongBeamElevation: StructuralModel = {
      ...model,
      nodes: [{ id: "beam-node", levelId: "ground", position: [0, 0], elevation: 2.7 }],
      connections: [{ id: "beam-connection", nodeId: "beam-node", memberKind: "beam", memberId: "b1", memberEnd: "start", type: "rigid" }],
    };
    expect(validateStructuralModel(wrongBeamElevation, demoBuilding.levels).map(issue => issue.code)).toContain("CONNECTION_ELEVATION_MISMATCH");
    const multiStoreyColumn: StructuralModel = {
      ...model,
      columns: [{ ...model.columns[0], height: 3.0 }],
      nodes: [{ id: "upper-node", levelId: "first", position: [1, 2], elevation: 3.0 }],
      connections: [{ id: "column-top", nodeId: "upper-node", memberKind: "column", memberId: "c1", memberEnd: "top", type: "rigid" }],
    };
    expect(validateStructuralModel(multiStoreyColumn, demoBuilding.levels)).toEqual([]);
    const misplacedTop = { ...multiStoreyColumn, nodes: [{ ...multiStoreyColumn.nodes![0], elevation: 3.1 }] };
    expect(validateStructuralModel(misplacedTop, demoBuilding.levels).map(issue => issue.code)).toContain("CONNECTION_ELEVATION_MISMATCH");
  });
  it("rejects duplicate member-end connections and duplicate supports at one node", () => {
    const topology: StructuralModel = {
      ...model,
      nodes: [{ id: "node-1", levelId: "ground", position: [0, 0], elevation: 2.75 }],
      connections: [
        { id: "connection-1", nodeId: "node-1", memberKind: "beam", memberId: "b1", memberEnd: "start", type: "pinned", endReleases: { rx: false, ry: true, rz: true } },
        { id: "connection-2", nodeId: "node-1", memberKind: "beam", memberId: "b1", memberEnd: "start", type: "rigid" },
      ],
      supports: [
        { id: "support-1", nodeId: "node-1", kind: "fixed", restraints: { ux: true, uy: true, uz: true, rx: true, ry: true, rz: true } },
        { id: "support-2", nodeId: "node-1", kind: "pinned", restraints: { ux: true, uy: true, uz: true, rx: false, ry: false, rz: false } },
      ],
    };
    const codes = validateStructuralModel(topology, demoBuilding.levels).map(issue => issue.code);
    expect(codes).toContain("DUPLICATE_MEMBER_CONNECTION");
    expect(codes).toContain("DUPLICATE_NODE_SUPPORT");
  });

  it("validates material properties, load targets and load combinations", () => {
    const defined: StructuralModel = {
      ...model,
      materials: [{ id: "mat-1", name: "Concrete C30", category: "concrete", densityKgPerM3: 2400, elasticModulusPa: 30e9, poissonRatio: 0.2, compressiveStrengthPa: 30e6 }],
      beams: [{ ...model.beams[0], materialId: "mat-1" }],
      nodes: [{ id: "node-load", levelId: "ground", position: [0, 0], elevation: 2.75 }],
      loadCases: [{ id: "dead-1", name: "Dead load", category: "dead", loads: [{ id: "load-1", targetKind: "member", targetId: "b1", kind: "distributed-force", components: [0, -1000, 0] }] }],
      loadCombinations: [{ id: "combo-1", name: "Ultimate 1", factors: [{ loadCaseId: "dead-1", factor: 1.4 }] }],
    };
    expect(validateStructuralModel(defined, demoBuilding.levels)).toEqual([]);
    const variableMemberLoad: StructuralModel = {
      ...defined,
      loadCases: [{ ...defined.loadCases![0], loads: [{
        id: "variable-member-load", targetKind: "member", targetId: "b1",
        kind: "distributed-force", components: [0, -500, 0], endComponents: [0, -900, 0],
      }] }],
    };
    expect(validateStructuralModel(variableMemberLoad, demoBuilding.levels)).toEqual([]);
    const invalidEndIntensity: StructuralModel = {
      ...variableMemberLoad,
      loadCases: [{ ...variableMemberLoad.loadCases![0], loads: [{
        ...variableMemberLoad.loadCases![0].loads[0], endComponents: [0, Number.NaN, 0],
      }] }],
    };
    expect(validateStructuralModel(invalidEndIntensity, demoBuilding.levels).map(issue => issue.code)).toContain("INVALID_LOAD");
    const memberPointLoad: StructuralModel = {
      ...defined,
      loadCases: [{ ...defined.loadCases![0], loads: [{
        id: "member-point", targetKind: "member", targetId: "b1",
        kind: "point-force", components: [0, -500, 0], positionRatio: 0.5,
      }] }],
    };
    expect(validateStructuralModel(memberPointLoad, demoBuilding.levels)).toEqual([]);
    const invalidMemberPoint = {
      ...memberPointLoad,
      loadCases: [{ ...memberPointLoad.loadCases![0], loads: [{
        ...memberPointLoad.loadCases![0].loads[0], positionRatio: 1.2,
      }] }],
    };
    expect(validateStructuralModel(invalidMemberPoint, demoBuilding.levels).map(issue => issue.code)).toContain("INVALID_LOAD");
    const badMaterial = { ...defined, materials: [{ ...defined.materials![0], poissonRatio: 0.5 }] };
    expect(validateStructuralModel(badMaterial, demoBuilding.levels).map(issue => issue.code)).toContain("INVALID_MATERIAL");
    const danglingLoad = { ...defined, loadCases: [{ ...defined.loadCases![0], loads: [{ ...defined.loadCases![0].loads[0], targetId: "missing" }] }] };
    expect(validateStructuralModel(danglingLoad, demoBuilding.levels).map(issue => issue.code)).toContain("DANGLING_LOAD_TARGET");
    const incompatibleLoad = { ...defined, loadCases: [{ ...defined.loadCases![0], loads: [{ ...defined.loadCases![0].loads[0], targetKind: "node" as const, kind: "distributed-force" as const }] }] };
    expect(validateStructuralModel(incompatibleLoad, demoBuilding.levels).map(issue => issue.code)).toContain("INVALID_LOAD");
    const invalidCombination = { ...defined, loadCombinations: [{ ...defined.loadCombinations![0], factors: [{ loadCaseId: "missing", factor: 0 }] }] };
    expect(validateStructuralModel(invalidCombination, demoBuilding.levels).map(issue => issue.code)).toEqual(expect.arrayContaining(["UNKNOWN_COMBINATION_CASE", "INVALID_COMBINATION_FACTOR"]));
  });

  it("validates explicit SI section properties and member references", () => {
    const sectioned: StructuralModel = {
      ...model,
      sections: [{ id: "section-1", name: "RHS reference section", areaM2: 0.004, inertiaYM4: 2.1e-5, inertiaZM4: 3.4e-5, torsionalConstantM4: 1.8e-5, source: "User supplied manufacturer table" }],
      columns: [{ ...model.columns[0], sectionId: "section-1" }],
    };
    expect(validateStructuralModel(sectioned, demoBuilding.levels)).toEqual([]);
    const missing = { ...sectioned, columns: [{ ...sectioned.columns[0], sectionId: "missing" }] };
    expect(validateStructuralModel(missing, demoBuilding.levels).map(issue => issue.code)).toContain("UNKNOWN_SECTION");
    const invalid = { ...sectioned, sections: [{ ...sectioned.sections![0], inertiaYM4: 0 }] };
    expect(validateStructuralModel(invalid, demoBuilding.levels).map(issue => issue.code)).toContain("INVALID_SECTION");
  });

  it("rejects non-finite member local-axis roll and malformed release flags", () => {
    const badRoll: StructuralModel = {
      ...model,
      beams: [{ ...model.beams[0], localAxisRollRadians: Number.NaN }],
    };
    expect(validateStructuralModel(badRoll, demoBuilding.levels).map(issue => issue.code)).toContain("INVALID_BEAM_GEOMETRY");
    const badRelease: StructuralModel = {
      ...model,
      nodes: [{ id: "beam-node", levelId: "ground", position: [0, 0], elevation: 2.5 }],
      connections: [{
        id: "beam-release", nodeId: "beam-node", memberKind: "beam", memberId: "b1",
        memberEnd: "start", type: "pinned", endReleases: { rx: false, ry: true } as never,
      }],
    };
    expect(validateStructuralModel(badRelease, demoBuilding.levels).map(issue => issue.code)).toContain("INVALID_MEMBER_END_RELEASES");
  });

  it("accepts finite non-zero loads below geometric tolerance for numerical diagnostics", () => {
    const tinyLoad: StructuralModel = {
      ...model,
      nodes: [{ id: "tiny-load-node", levelId: "ground", position: [0, 0], elevation: 0 }],
      loadCases: [{
        id: "tiny-load-case", name: "Tiny finite load", category: "other",
        loads: [{
          id: "tiny-load", targetKind: "node", targetId: "tiny-load-node",
          kind: "point-force", components: [0, 0, 1e-200],
        }],
      }],
    };
    expect(validateStructuralModel(tinyLoad, demoBuilding.levels)).toEqual([]);
  });

  it("does not mutate source geometry and remains deterministic", () => {
    const before = JSON.stringify(model);
    const first = calculateStructuralQuantitySchedule(model, demoBuilding.levels);
    const second = calculateStructuralQuantitySchedule(model, demoBuilding.levels);
    expect(JSON.stringify(model)).toBe(before);
    expect(first).toEqual(second);
  });
});
