import { describe, expect, it } from "vitest";
import { demoBuilding } from "../domain/building";
import type { StructuralModel } from "../domain/structural-model";
import { analyzeLinearStaticFrame } from "./structural-frame-analysis";

function cantileverModel(loadKind: "point-force" | "distributed-force" = "point-force"): StructuralModel {
  return {
    columns: [{ id: "column-1", levelId: "ground", center: [0, 0], width: 0.1, depth: 0.1, height: 3, baseElevation: 0, materialId: "steel-1", sectionId: "section-1" }],
    beams: [],
    foundations: [],
    nodes: [
      { id: "base", levelId: "ground", position: [0, 0], elevation: 0 },
      { id: "tip", levelId: "ground", position: [0, 0], elevation: 3 },
    ],
    connections: [
      { id: "base-connection", nodeId: "base", memberKind: "column", memberId: "column-1", memberEnd: "base", type: "rigid" },
      { id: "tip-connection", nodeId: "tip", memberKind: "column", memberId: "column-1", memberEnd: "top", type: "rigid" },
    ],
    supports: [{ id: "base-support", nodeId: "base", kind: "fixed", restraints: { ux: true, uy: true, uz: true, rx: true, ry: true, rz: true } }],
    materials: [{ id: "steel-1", name: "Test elastic material", category: "steel", densityKgPerM3: 7850, elasticModulusPa: 200e9, poissonRatio: 0.3, yieldStrengthPa: 250e6 }],
    sections: [{ id: "section-1", name: "Test solid section", areaM2: 0.01, inertiaYM4: 8.333333333e-6, inertiaZM4: 8.333333333e-6, torsionalConstantM4: 1.666666666e-5 }],
    loadCases: [{ id: "lateral", name: "Lateral point load", category: "other", loads: [{
      id: "tip-load", targetKind: loadKind === "point-force" ? "node" : "member", targetId: loadKind === "point-force" ? "tip" : "column-1",
      kind: loadKind, components: [1000, 0, 0],
    }] }],
  };
}

describe("Awatif-backed linear-static frame adapter", () => {
  it("matches the Euler-Bernoulli cantilever tip displacement and support reaction", () => {
    const model = cantileverModel();
    const result = analyzeLinearStaticFrame({ ...demoBuilding, structural: model }, { kind: "load-case", id: "lateral" });
    const tip = result.nodes.find(node => node.nodeId === "tip")!;
    const base = result.nodes.find(node => node.nodeId === "base")!;
    const expected = 1000 * 3 ** 3 / (3 * 200e9 * 8.333333333e-6);
    expect(tip.displacement[0]).toBeCloseTo(expected, 7);
    expect(base.reaction[0]).toBeCloseTo(-1000, 6);
    expect(Math.hypot(...result.equilibrium.forceResidual)).toBeLessThan(1e-6);
    expect(result.warnings).toEqual([]);
    expect(result.engine).toMatchObject({ name: "Awatif", version: "3.4.0", license: "MIT" });
  });

  it("rejects distributed loads until their consistent nodal load mapping is implemented", () => {
    expect(() => analyzeLinearStaticFrame({ ...demoBuilding, structural: cantileverModel("distributed-force") }, { kind: "load-case", id: "lateral" }))
      .toThrow(/distributed\/member loads are not supported/);
  });

  it("rejects a frame member without an explicit material or section", () => {
    const model = cantileverModel();
    const incomplete = { ...model, columns: [{ ...model.columns[0], sectionId: undefined }] };
    expect(() => analyzeLinearStaticFrame({ ...demoBuilding, structural: incomplete }, { kind: "load-case", id: "lateral" }))
      .toThrow(/needs an assigned material and analytical section/);
  });
});
