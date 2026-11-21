import type { Level } from "./building";
import {
  validateStructuralModel,
  type StructuralLoadCase,
  type StructuralModel,
} from "./structural-model";

export const STANDARD_GRAVITY_M_PER_S2 = 9.80665;

export interface StructuralSelfWeightOptions {
  /** Explicitly authored gravity magnitude in m/s²; defaults to standard gravity. */
  gravityMPerS2?: number;
  /** Stable ID reserved for the generated dead-load case. */
  loadCaseId?: string;
  loadCaseName?: string;
}

export interface StructuralSelfWeightIssue {
  code: string;
  elementId: string;
  message: string;
}

export type StructuralSelfWeightResult =
  | { ok: true; model: StructuralModel; loadCase: StructuralLoadCase; issues: readonly [] }
  | { ok: false; model: null; loadCase: null; issues: readonly StructuralSelfWeightIssue[] };

/**
 * Create or replace one explicitly identified dead-load case with member self-weight.
 *
 * Line load is rho * A * g (N/m), directed along global negative Y. It uses the
 * authored analytical section area and material density, not the visible member
 * envelope dimensions. Foundations, slabs, walls, finishes and imposed loads are
 * intentionally excluded; this is not a complete building dead-load generator.
 */
export function generateStructuralSelfWeightLoadCase(
  model: StructuralModel,
  levels: readonly Pick<Level, "id">[],
  options: StructuralSelfWeightOptions = {},
): StructuralSelfWeightResult {
  const gravity = options.gravityMPerS2 ?? STANDARD_GRAVITY_M_PER_S2;
  const loadCaseId = options.loadCaseId ?? "generated-self-weight";
  const loadCaseName = options.loadCaseName ?? "Generated member self-weight";
  const issues: StructuralSelfWeightIssue[] = [];
  const add = (code: string, elementId: string, message: string) =>
    issues.push({ code, elementId, message });

  if (!Number.isFinite(gravity) || gravity <= 0) {
    add("INVALID_GRAVITY", "", "Gravity magnitude must be a positive finite value in m/s².");
  }
  if (!loadCaseId.trim() || !loadCaseName.trim()) {
    add("INVALID_LOAD_CASE_IDENTITY", loadCaseId, "Generated load case requires a non-empty ID and name.");
  }
  for (const issue of validateStructuralModel(model, levels)) {
    add(issue.code, issue.elementId, issue.message);
  }

  const materials = new Map((model.materials ?? []).map(item => [item.id, item]));
  const sections = new Map((model.sections ?? []).map(item => [item.id, item]));
  const members = [
    ...model.columns.map(member => ({
      id: member.id, materialId: member.materialId, sectionId: member.sectionId, lengthM: member.height,
    })),
    ...model.beams.map(member => ({
      id: member.id, materialId: member.materialId, sectionId: member.sectionId,
      lengthM: Math.hypot(member.end[0] - member.start[0], member.end[1] - member.start[1]),
    })),
  ];

  if (members.length === 0) {
    add("SELF_WEIGHT_NO_FRAME_MEMBERS", "", "No beam or column members are available for member self-weight generation.");
  }

  const generatedCaseIds = new Set([loadCaseId]);
  const existingGeneratedLoadIds = new Set((model.loadCases ?? [])
    .filter(item => !generatedCaseIds.has(item.id))
    .flatMap(item => item.loads.map(load => load.id)));

  for (const member of members) {
    if (!member.materialId || !materials.has(member.materialId)) {
      add("SELF_WEIGHT_MATERIAL_REQUIRED", member.id, "Assign a valid material with density before generating member self-weight.");
    }
    if (!member.sectionId || !sections.has(member.sectionId)) {
      add("SELF_WEIGHT_SECTION_REQUIRED", member.id, "Assign a valid analytical section with area before generating member self-weight.");
    }
  }

  const existing = (model.loadCases ?? []).find(item => item.id === loadCaseId);
  if (existing && existing.category !== "dead") {
    add("SELF_WEIGHT_CASE_CATEGORY_CONFLICT", existing.id, "The reserved generated self-weight load case ID is already used by a non-dead load case.");
  }
  // The generated case may also contain manually authored dead loads. Preserve
  // those; only replace records in the reserved generated-ID namespace.
  for (const load of existing?.loads ?? []) {
    if (load.id.startsWith("self-weight:") &&
        (load.targetKind !== "member" || load.kind !== "distributed-force" ||
          load.id !== `self-weight:${load.targetId}`)) {
      add("SELF_WEIGHT_RESERVED_LOAD_ID_CONFLICT", load.id,
        "Loads in the self-weight ID namespace must be generated member distributed-force records; rename this user-authored load before refreshing self-weight.");
    }
  }
  if (issues.length) {
    const unique = new Map(issues.map(issue => [`${issue.code}:${issue.elementId}:${issue.message}`, issue]));
    return {
      ok: false, model: null, loadCase: null,
      issues: [...unique.values()].sort((a, b) =>
        a.code.localeCompare(b.code) || a.elementId.localeCompare(b.elementId) || a.message.localeCompare(b.message)),
    };
  }

  const loads = members.map(member => {
    const material = materials.get(member.materialId!)!;
    const section = sections.get(member.sectionId!)!;
    const forcePerMetre = material.densityKgPerM3 * section.areaM2 * gravity;
    return {
      id: `self-weight:${member.id}`,
      targetKind: "member" as const,
      targetId: member.id,
      kind: "distributed-force" as const,
      components: [0, -forcePerMetre, 0] as const,
    };
  }).sort((a, b) => a.targetId.localeCompare(b.targetId));

  for (const load of loads) {
    if (existingGeneratedLoadIds.has(load.id)) {
      add("SELF_WEIGHT_LOAD_ID_CONFLICT", load.id,
        "A user-authored load already uses a reserved generated self-weight load ID; rename that load before refreshing self-weight.");
    }
  }
  if (issues.length) {
    const unique = new Map(issues.map(issue => [`${issue.code}:${issue.elementId}:${issue.message}`, issue]));
    return {
      ok: false, model: null, loadCase: null,
      issues: [...unique.values()].sort((a, b) =>
        a.code.localeCompare(b.code) || a.elementId.localeCompare(b.elementId) || a.message.localeCompare(b.message)),
    };
  }

  const preservedUserLoads = (existing?.loads ?? []).filter(load => !load.id.startsWith("self-weight:"));
  const loadCase: StructuralLoadCase = {
    id: loadCaseId,
    name: loadCaseName,
    category: "dead",
    loads: [...preservedUserLoads, ...loads].sort((a, b) => a.id.localeCompare(b.id)),
  };
  const loadCases = [
    ...(model.loadCases ?? []).filter(item => item.id !== loadCaseId),
    loadCase,
  ].sort((a, b) => a.id.localeCompare(b.id));

  return {
    ok: true,
    model: { ...model, loadCases },
    loadCase,
    issues: [],
  };
}
