import { describe, expect, it } from "vitest";
import {
  removeStructuralLoadCase,
  removeStructuralLoadCombination,
  removeStructuralMaterial,
  removeStructuralSection,
} from "./structural-library";
import type { StructuralModel } from "./structural-model";

const base: StructuralModel = {
  columns: [{ id: "c1", levelId: "ground", center: [0, 0], width: 0.3, depth: 0.3, height: 3, baseElevation: 0, materialId: "m1", sectionId: "s1" }],
  beams: [{ id: "b1", levelId: "ground", start: [0, 0], end: [4, 0], width: 0.2, depth: 0.3, baseElevation: 3, materialId: "m1", sectionId: "s1" }],
  foundations: [{ id: "f1", levelId: "ground", kind: "isolated", center: [0, 0], width: 1, depth: 1, thickness: 0.4, baseElevation: -0.4, materialId: "m1" }],
  materials: [{ id: "m1", name: "Concrete", category: "concrete", densityKgPerM3: 2400, elasticModulusPa: 30e9, poissonRatio: 0.2 }],
  sections: [{ id: "s1", name: "RHS", areaM2: 0.01, inertiaYM4: 1e-5, inertiaZM4: 1e-5, torsionalConstantM4: 1e-5 }],
  loadCases: [{ id: "dead", name: "Dead", category: "dead", loads: [] }],
  loadCombinations: [{ id: "combo", name: "Combination", factors: [{ loadCaseId: "dead", factor: 1.2 }] }],
};

describe("safe structural library mutations", () => {
  it("prevents deleting materials and sections that are assigned to members", () => {
    expect(removeStructuralMaterial(base, "m1")).toMatchObject({ ok: false, issues: [{ code: "MATERIAL_IN_USE" }] });
    expect(removeStructuralSection(base, "s1")).toMatchObject({ ok: false, issues: [{ code: "SECTION_IN_USE" }] });
  });

  it("removes unused material and section definitions immutably", () => {
    const source = { ...base, columns: [], beams: [], foundations: [] };
    const noMaterial = removeStructuralMaterial(source, "m1");
    expect(noMaterial.ok).toBe(true);
    if (noMaterial.ok) expect(noMaterial.model.materials).toEqual([]);
    const noSection = removeStructuralSection(source, "s1");
    expect(noSection.ok).toBe(true);
    if (noSection.ok) expect(noSection.model.sections).toEqual([]);
    expect(source.materials).toHaveLength(1);
    expect(source.sections).toHaveLength(1);
  });

  it("prevents deleting load cases referenced by combinations", () => {
    expect(removeStructuralLoadCase(base, "dead")).toMatchObject({ ok: false, issues: [{ code: "LOAD_CASE_IN_USE" }] });
  });

  it("removes unused load cases and combinations without changing other entries", () => {
    const source = {
      ...base,
      loadCases: [...base.loadCases!, { id: "wind", name: "Wind", category: "wind" as const, loads: [] }],
      loadCombinations: [{ id: "combo", name: "Combination", factors: [{ loadCaseId: "dead", factor: 1.2 }] }],
    };
    const noWind = removeStructuralLoadCase(source, "wind");
    expect(noWind.ok).toBe(true);
    if (noWind.ok) expect(noWind.model.loadCases?.map(item => item.id)).toEqual(["dead"]);
    const noCombo = removeStructuralLoadCombination(source, "combo");
    expect(noCombo.ok).toBe(true);
    if (noCombo.ok) expect(noCombo.model.loadCombinations).toEqual([]);
  });
});
