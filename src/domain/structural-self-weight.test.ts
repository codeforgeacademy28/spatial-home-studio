import { describe, expect, it } from "vitest";
import { generateStructuralSelfWeightLoadCase, STANDARD_GRAVITY_M_PER_S2 } from "./structural-self-weight";
import type { StructuralModel } from "./structural-model";

const levels = [{ id: "ground" }];
function model(): StructuralModel {
  return {
    columns: [{ id: "c1", levelId: "ground", center: [0, 0], width: 0.3, depth: 0.3, height: 3, baseElevation: 0, materialId: "steel", sectionId: "s1" }],
    beams: [{ id: "b1", levelId: "ground", start: [0, 0], end: [4, 0], width: 0.25, depth: 0.4, baseElevation: 3, materialId: "concrete", sectionId: "s2" }],
    foundations: [{ id: "f1", levelId: "ground", kind: "isolated", center: [0, 0], width: 1, depth: 1, thickness: 0.4, baseElevation: -0.4, materialId: "concrete" }],
    materials: [
      { id: "steel", name: "Steel", category: "steel", densityKgPerM3: 7850, elasticModulusPa: 200e9, poissonRatio: 0.3 },
      { id: "concrete", name: "Concrete", category: "concrete", densityKgPerM3: 2400, elasticModulusPa: 30e9, poissonRatio: 0.2 },
    ],
    sections: [
      { id: "s1", name: "Column", areaM2: 0.01, inertiaYM4: 1e-5, inertiaZM4: 1e-5, torsionalConstantM4: 1e-5 },
      { id: "s2", name: "Beam", areaM2: 0.02, inertiaYM4: 2e-5, inertiaZM4: 2e-5, torsionalConstantM4: 2e-5 },
    ],
  };
}

describe("deterministic structural self-weight generation", () => {
  it("calculates downward global-Y line loads from density, section area and gravity", () => {
    const result = generateStructuralSelfWeightLoadCase(model(), levels);
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.loadCase.category).toBe("dead");
    expect(result.loadCase.loads).toEqual([
      {
        id: "self-weight:b1", targetKind: "member", targetId: "b1", kind: "distributed-force",
        components: [0, -2400 * 0.02 * STANDARD_GRAVITY_M_PER_S2, 0],
      },
      {
        id: "self-weight:c1", targetKind: "member", targetId: "c1", kind: "distributed-force",
        components: [0, -7850 * 0.01 * STANDARD_GRAVITY_M_PER_S2, 0],
      },
    ]);
    expect(result.loadCase.loads.some(load => load.targetId === "f1")).toBe(false);
  });

  it("supports an explicit gravity value and is deterministic without mutating the source", () => {
    const source = model();
    const before = JSON.stringify(source);
    const first = generateStructuralSelfWeightLoadCase(source, levels, { gravityMPerS2: 9.81 });
    const second = generateStructuralSelfWeightLoadCase(source, levels, { gravityMPerS2: 9.81 });
    expect(first).toEqual(second);
    expect(JSON.stringify(source)).toBe(before);
    if (first.ok) expect(first.loadCase.loads[0].components[1]).toBe(-2400 * 0.02 * 9.81);
  });

  it("replaces only its reserved generated case and preserves user-authored cases", () => {
    const source = {
      ...model(),
      loadCases: [{ id: "live-1", name: "Live", category: "live" as const, loads: [] }],
    };
    const first = generateStructuralSelfWeightLoadCase(source, levels);
    expect(first.ok).toBe(true);
    if (!first.ok) return;
    const updated = generateStructuralSelfWeightLoadCase({
      ...first.model,
      loadCases: first.model.loadCases!.map(item => item.id === "live-1" ? { ...item, name: "Occupancy live" } : item),
    }, levels);
    expect(updated.ok).toBe(true);
    if (!updated.ok) return;
    expect(updated.model.loadCases?.map(item => item.id)).toEqual(["generated-self-weight", "live-1"]);
    expect(updated.model.loadCases?.find(item => item.id === "live-1")?.name).toBe("Occupancy live");
  });

  it("blocks missing material/section data and invalid gravity instead of creating partial loads", () => {
    const source = model();
    const incomplete = {
      ...source,
      beams: [{ ...source.beams[0], materialId: undefined, sectionId: undefined }],
    };
    const result = generateStructuralSelfWeightLoadCase(incomplete, levels);
    expect(result.ok).toBe(false);
    if (!result.ok) expect(result.issues.map(issue => issue.code)).toEqual(expect.arrayContaining([
      "SELF_WEIGHT_MATERIAL_REQUIRED", "SELF_WEIGHT_SECTION_REQUIRED",
    ]));
    const invalidGravity = generateStructuralSelfWeightLoadCase(source, levels, { gravityMPerS2: 0 });
    expect(invalidGravity.ok).toBe(false);
  });

  it("rejects collisions with non-dead user load cases", () => {
    const source = {
      ...model(),
      loadCases: [{ id: "generated-self-weight", name: "Wind", category: "wind" as const, loads: [] }],
    };
    const result = generateStructuralSelfWeightLoadCase(source, levels);
    expect(result.ok).toBe(false);
    if (!result.ok) expect(result.issues[0].code).toBe("SELF_WEIGHT_CASE_CATEGORY_CONFLICT");
  });
  it("blocks an empty frame and collisions with user-authored load IDs", () => {
    const empty = generateStructuralSelfWeightLoadCase({
      columns: [], beams: [], foundations: [],
    }, levels);
    expect(empty.ok).toBe(false);
    if (!empty.ok) expect(empty.issues.map(issue => issue.code)).toContain("SELF_WEIGHT_NO_FRAME_MEMBERS");

    const source = {
      ...model(),
      loadCases: [{
        id: "user-dead", name: "User dead", category: "dead" as const,
        loads: [{
          id: "self-weight:c1", targetKind: "member" as const, targetId: "b1",
          kind: "distributed-force" as const, components: [0, -10, 0] as const,
        }],
      }],
    };
    const collision = generateStructuralSelfWeightLoadCase(source, levels);
    expect(collision.ok).toBe(false);
    if (!collision.ok) expect(collision.issues.map(issue => issue.code)).toContain("SELF_WEIGHT_LOAD_ID_CONFLICT");
  });

  it("preserves manually authored loads inside the reserved dead-load case when refreshing generated self-weight", () => {
    const first = generateStructuralSelfWeightLoadCase(model(), levels);
    expect(first.ok).toBe(true);
    if (!first.ok) return;
    const manual = {
      id: "manual-dead-load", targetKind: "member" as const, targetId: "b1",
      kind: "distributed-force" as const, components: [0, -125, 0] as const,
    };
    const edited = {
      ...first.model,
      loadCases: first.model.loadCases!.map(item => item.id === "generated-self-weight"
        ? { ...item, loads: [...item.loads, manual] } : item),
    };
    const refreshed = generateStructuralSelfWeightLoadCase(edited, levels, { gravityMPerS2: 9.81 });
    expect(refreshed.ok).toBe(true);
    if (!refreshed.ok) return;
    expect(refreshed.loadCase.loads).toContainEqual(manual);
    expect(refreshed.loadCase.loads.filter(load => load.id.startsWith("self-weight:"))).toHaveLength(2);
    expect(refreshed.loadCase.loads.find(load => load.id === "self-weight:b1")?.components[1])
      .toBe(-2400 * 0.02 * 9.81);
  });

  it("rejects malformed records that occupy the reserved self-weight load ID namespace", () => {
    const source = {
      ...model(),
      loadCases: [{ id: "generated-self-weight", name: "Dead", category: "dead" as const, loads: [{
        id: "self-weight:custom", targetKind: "node" as const, targetId: "n1",
        kind: "point-force" as const, components: [0, -10, 0] as const,
      }] }],
    };
    const result = generateStructuralSelfWeightLoadCase(source, levels);
    expect(result.ok).toBe(false);
    if (!result.ok) expect(result.issues.map(issue => issue.code)).toContain("SELF_WEIGHT_RESERVED_LOAD_ID_CONFLICT");
  });

});