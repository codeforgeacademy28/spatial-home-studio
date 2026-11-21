import type { Level } from "./building";
import type { StructuralModel } from "./structural-model";

export const STRUCTURAL_ANALYSIS_SNAPSHOT_VERSION = 1 as const;

/**
 * Deterministic cache/invalidation key for authored structural-analysis inputs.
 * This is not a cryptographic digest or solver result. Exact comparison prevents
 * reuse after changes to geometry, connectivity, releases, supports, materials,
 * sections, loads, combinations or referenced storeys.
 */
export function serializeStructuralAnalysisSnapshot(
  model: StructuralModel,
  levels: readonly Pick<Level, "id">[],
): string {
  const canonical = {
    schemaVersion: STRUCTURAL_ANALYSIS_SNAPSHOT_VERSION,
    levels: [...levels].map(level => ({ id: level.id })).sort((a, b) => a.id.localeCompare(b.id)),
    structural: {
      columns: model.columns,
      beams: model.beams,
      foundations: model.foundations,
      nodes: model.nodes ?? [],
      connections: model.connections ?? [],
      supports: model.supports ?? [],
      materials: model.materials ?? [],
      sections: model.sections ?? [],
      loadCases: model.loadCases ?? [],
      loadCombinations: model.loadCombinations ?? [],
    },
  };
  return JSON.stringify(canonical, (_key, value: unknown) => {
    if (value && typeof value === "object" && !Array.isArray(value)) {
      return Object.fromEntries(
        Object.entries(value as Record<string, unknown>).sort(([left], [right]) => left.localeCompare(right)),
      );
    }
    return value;
  });
}

export function isStructuralAnalysisSnapshotCurrent(
  submittedSnapshot: string,
  model: StructuralModel,
  levels: readonly Pick<Level, "id">[],
): boolean {
  return submittedSnapshot === serializeStructuralAnalysisSnapshot(model, levels);
}
