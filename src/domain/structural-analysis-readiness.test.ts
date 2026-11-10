import { describe, expect, it } from "vitest";
import {
  diagnoseStructuralAnalysisReadiness,
  isStructuralAnalysisInputReady,
} from "./structural-analysis-readiness";
import type { StructuralModel } from "./structural-model";

const levels = [{ id: "ground" }];

function validFrame(): StructuralModel {
  return {
    columns: [{
      id: "column-1", levelId: "ground", center: [0, 0], width: 0.3, depth: 0.3,
      height: 3, baseElevation: 0, materialId: "steel", sectionId: "section-1",
    }],
    beams: [],
    foundations: [],
    nodes: [
      { id: "base-node", levelId: "ground", position: [0, 0], elevation: 0 },
      { id: "top-node", levelId: "ground", position: [0, 0], elevation: 3 },
    ],
    connections: [
      { id: "base-link", nodeId: "base-node", memberKind: "column", memberId: "column-1", memberEnd: "base", type: "rigid" },
      { id: "top-link", nodeId: "top-node", memberKind: "column", memberId: "column-1", memberEnd: "top", type: "rigid" },
    ],
    supports: [{
      id: "support-1", nodeId: "base-node", kind: "fixed",
      restraints: { ux: true, uy: true, uz: true, rx: true, ry: true, rz: true },
    }],
    materials: [{
      id: "steel", name: "User supplied steel", category: "steel", densityKgPerM3: 7850,
      elasticModulusPa: 200e9, poissonRatio: 0.3, source: "Test fixture only",
    }],
    sections: [{
      id: "section-1", name: "User supplied section", areaM2: 0.01,
      inertiaYM4: 8e-6, inertiaZM4: 8e-6, torsionalConstantM4: 1e-5,
      source: "Test fixture only",
    }],
    loadCases: [{
      id: "dead", name: "Dead (test)", category: "dead",
      loads: [{
        id: "top-load", targetKind: "node", targetId: "top-node",
        kind: "point-force", components: [0, -1000, 0],
      }],
    }],
    loadCombinations: [{
      id: "service", name: "Test combination", factors: [{ loadCaseId: "dead", factor: 1 }],
    }],
  };
}

describe("structural analysis readiness", () => {
  it("accepts an explicitly connected, supported frame input without claiming stability", () => {
    const model = validFrame();
    expect(isStructuralAnalysisInputReady(model, levels)).toBe(true);
    expect(diagnoseStructuralAnalysisReadiness(model, levels)).toEqual([
      expect.objectContaining({ code: "STABILITY_REQUIRES_SOLVER_RANK_CHECK", severity: "warning" }),
    ]);
  });

  it("blocks members without explicit material and analytical section properties", () => {
    const base = validFrame();
    const model: StructuralModel = { ...base, columns: [{ ...base.columns[0], materialId: undefined, sectionId: undefined }] };
    const codes = diagnoseStructuralAnalysisReadiness(model, levels).map(issue => issue.code);
    expect(codes).toContain("MISSING_MEMBER_MATERIAL");
    expect(codes).toContain("MISSING_MEMBER_SECTION");
    expect(isStructuralAnalysisInputReady(model, levels)).toBe(false);
  });

  it("requires explicit connections at both ends of every frame member", () => {
    const base = validFrame();
    const model: StructuralModel = { ...base, connections: [base.connections![0]] };
    expect(diagnoseStructuralAnalysisReadiness(model, levels)
      .filter(issue => issue.code === "MEMBER_END_NOT_EXPLICITLY_CONNECTED")).toHaveLength(1);
  });

  it("blocks unsupported semi-rigid joints and refuses to infer rotational stiffness", () => {
    const base = validFrame();
    const model: StructuralModel = { ...base, connections: base.connections!.map(connection =>
      connection.memberEnd === "top" ? { ...connection, type: "semi-rigid" as const } : connection,
    ) };
    expect(diagnoseStructuralAnalysisReadiness(model, levels)
      .map(issue => issue.code)).toContain("SEMI_RIGID_CONNECTION_UNSUPPORTED");
  });

  it("does not require frame supports when the model contains no beam or column members", () => {
    const model: StructuralModel = { columns: [], beams: [], foundations: [] };
    const codes = diagnoseStructuralAnalysisReadiness(model, levels).map(issue => issue.code);
    expect(codes).toContain("NO_FRAME_MEMBERS");
    expect(codes).not.toContain("NO_EXPLICIT_SUPPORTS");
    expect(isStructuralAnalysisInputReady(model, levels)).toBe(false);
  });

  it("requires supports to be attached to a frame-connected node", () => {
    const base = validFrame();
    const model: StructuralModel = {
      ...base,
      nodes: [...base.nodes!, { id: "unused", levelId: "ground", position: [8, 8], elevation: 0 }],
      supports: [{ ...base.supports![0], nodeId: "unused" }],
    };
    expect(diagnoseStructuralAnalysisReadiness(model, levels)
      .map(issue => issue.code)).toContain("NO_SUPPORT_ON_FRAME_NODE");
  });

  it("accepts member point forces only with an explicit normalized position", () => {
    const base = validFrame();
    const model: StructuralModel = { ...base, loadCases: [{
      id: "dead", name: "Dead", category: "dead",
      loads: [{ id: "member-point", targetKind: "member", targetId: "column-1",
        kind: "point-force", components: [0, -100, 0], positionRatio: 0.5 }],
    }] };
    expect(diagnoseStructuralAnalysisReadiness(model, levels)
      .map(issue => issue.code)).not.toContain("NODAL_LOAD_TARGET_UNSUPPORTED");
    expect(isStructuralAnalysisInputReady(model, levels)).toBe(true);

    const invalid: StructuralModel = { ...model, loadCases: [{
      ...model.loadCases![0], loads: [{ ...model.loadCases![0].loads[0], positionRatio: undefined }],
    }] };
    expect(diagnoseStructuralAnalysisReadiness(invalid, levels)
      .map(issue => issue.code)).toContain("INVALID_STRUCTURAL_MODEL");
    expect(isStructuralAnalysisInputReady(invalid, levels)).toBe(false);
  });

  it("blocks models without supports and warns that support count is not a stability proof", () => {
    const base = validFrame();
    const model: StructuralModel = { ...base, supports: [] };
    expect(diagnoseStructuralAnalysisReadiness(model, levels)
      .map(issue => issue.code)).toContain("NO_EXPLICIT_SUPPORTS");
    expect(isStructuralAnalysisInputReady(model, levels)).toBe(false);
  });

  it("allows distributed loads on columns and beams in the frame adapter", () => {
    const base = validFrame();
    const columnLoad: StructuralModel = { ...base, loadCases: [{
      id: "dead", name: "Dead", category: "dead",
      loads: [{
        id: "column-load", targetKind: "member", targetId: "column-1",
        kind: "distributed-force", components: [0, -100, 0],
      }],
    }] };
    expect(diagnoseStructuralAnalysisReadiness(columnLoad, levels)
      .map(issue => issue.code)).not.toContain("DISTRIBUTED_LOAD_TARGET_UNSUPPORTED");
    expect(isStructuralAnalysisInputReady(columnLoad, levels)).toBe(true);
  });

  it("returns deterministic diagnostics independent of authored collection order", () => {
    const model = validFrame();
    const reversed = { ...model, connections: [...model.connections!].reverse() };
    expect(diagnoseStructuralAnalysisReadiness(model, levels))
      .toEqual(diagnoseStructuralAnalysisReadiness(reversed, levels));
  });
});
