import { describe, expect, it } from "vitest";
import {
  isStructuralAnalysisSnapshotCurrent,
  serializeStructuralAnalysisSnapshot,
} from "./structural-analysis-snapshot";
import type { StructuralModel } from "./structural-model";

const levels = [{ id: "ground" }, { id: "first" }];

function model(): StructuralModel {
  return {
    columns: [{ id: "column-1", levelId: "ground", center: [0, 0], width: 0.3, depth: 0.3, height: 3, baseElevation: 0, localAxisRollRadians: 0.1, materialId: "steel", sectionId: "section-1" }],
    beams: [],
    foundations: [],
    nodes: [{ id: "base", levelId: "ground", position: [0, 0], elevation: 0 }],
    connections: [{ id: "connection-1", nodeId: "base", memberKind: "column", memberId: "column-1", memberEnd: "base", type: "rigid", endReleases: { rx: false, ry: false, rz: false } }],
    supports: [{ id: "support-1", nodeId: "base", kind: "fixed", restraints: { ux: true, uy: true, uz: true, rx: true, ry: true, rz: true } }],
    materials: [{ id: "steel", name: "Steel", category: "steel", densityKgPerM3: 7850, elasticModulusPa: 200e9, poissonRatio: 0.3 }],
    sections: [{ id: "section-1", name: "Section", areaM2: 0.01, inertiaYM4: 1e-5, inertiaZM4: 1e-5, torsionalConstantM4: 1e-6 }],
    loadCases: [{ id: "dead", name: "Dead", category: "dead", loads: [{ id: "load-1", targetKind: "node", targetId: "base", kind: "point-force", components: [0, -1000, 0] }] }],
    loadCombinations: [{ id: "service", name: "Service", factors: [{ loadCaseId: "dead", factor: 1 }] }],
  };
}

describe("structural analysis snapshot invalidation", () => {
  it("serializes equivalent object key order deterministically", () => {
    const original = model();
    const reordered = {
      ...original,
      columns: original.columns.map(column => ({
        sectionId: column.sectionId,
        materialId: column.materialId,
        baseElevation: column.baseElevation,
        height: column.height,
        depth: column.depth,
        width: column.width,
        center: column.center,
        levelId: column.levelId,
        id: column.id,
        localAxisRollRadians: column.localAxisRollRadians,
      })),
    };
    expect(serializeStructuralAnalysisSnapshot(original, levels))
      .toBe(serializeStructuralAnalysisSnapshot(reordered, levels));
  });

  const mutations: Array<[string, (source: StructuralModel) => StructuralModel]> = [
    ["member geometry", source => ({ ...source, columns: source.columns.map(item => ({ ...item, height: item.height + 0.1 })) })],
    ["member local-axis roll", source => ({ ...source, columns: source.columns.map(item => ({ ...item, localAxisRollRadians: 0.2 })) })],
    ["connection release", source => ({ ...source, connections: source.connections!.map(item => ({ ...item, endReleases: { rx: false, ry: true, rz: false } })) })],
    ["support restraint", source => ({ ...source, supports: source.supports!.map(item => ({ ...item, restraints: { ...item.restraints, rz: false } })) })],
    ["material property", source => ({ ...source, materials: source.materials!.map(item => ({ ...item, elasticModulusPa: item.elasticModulusPa * 0.99 })) })],
    ["section property", source => ({ ...source, sections: source.sections!.map(item => ({ ...item, inertiaYM4: item.inertiaYM4 * 1.01 })) })],
    ["load magnitude", source => ({ ...source, loadCases: source.loadCases!.map(item => ({ ...item, loads: item.loads.map(load => ({ ...load, components: [0, -1100, 0] as const })) })) })],
    ["load combination factor", source => ({ ...source, loadCombinations: source.loadCombinations!.map(item => ({ ...item, factors: item.factors.map(factor => ({ ...factor, factor: 1.1 })) })) })],
  ];

  it.each(mutations)("invalidates an old result when %s changes", (_label, mutate) => {
    const original = model();
    const snapshot = serializeStructuralAnalysisSnapshot(original, levels);
    expect(isStructuralAnalysisSnapshotCurrent(snapshot, mutate(original), levels)).toBe(false);
  });

  it("invalidates when storey identity changes and stays current for an unchanged model", () => {
    const original = model();
    const snapshot = serializeStructuralAnalysisSnapshot(original, levels);
    expect(isStructuralAnalysisSnapshotCurrent(snapshot, original, levels)).toBe(true);
    expect(isStructuralAnalysisSnapshotCurrent(snapshot, original, [{ id: "ground" }])).toBe(false);
  });
});
