import type { StructuralModel } from "./structural-model";

export interface StructuralLibraryMutationIssue {
  code: string;
  elementId: string;
  message: string;
}

export type StructuralLibraryMutationResult =
  | { ok: true; model: StructuralModel; issues: readonly [] }
  | { ok: false; model: null; issues: readonly [StructuralLibraryMutationIssue] };

function rejected(code: string, elementId: string, message: string): StructuralLibraryMutationResult {
  return { ok: false, model: null, issues: [{ code, elementId, message }] };
}

export function removeStructuralMaterial(model: StructuralModel, id: string): StructuralLibraryMutationResult {
  if ([...model.columns, ...model.beams, ...model.foundations].some(member => member.materialId === id)) {
    return rejected("MATERIAL_IN_USE", id, "Cannot remove a material assigned to a structural member.");
  }
  if (!(model.materials ?? []).some(item => item.id === id)) {
    return rejected("MATERIAL_NOT_FOUND", id, "The material does not exist.");
  }
  return { ok: true, model: { ...model, materials: model.materials!.filter(item => item.id !== id) }, issues: [] };
}

export function removeStructuralSection(model: StructuralModel, id: string): StructuralLibraryMutationResult {
  if ([...model.columns, ...model.beams].some(member => member.sectionId === id)) {
    return rejected("SECTION_IN_USE", id, "Cannot remove a section assigned to a beam or column.");
  }
  if (!(model.sections ?? []).some(item => item.id === id)) {
    return rejected("SECTION_NOT_FOUND", id, "The section does not exist.");
  }
  return { ok: true, model: { ...model, sections: model.sections!.filter(item => item.id !== id) }, issues: [] };
}

export function removeStructuralLoadCase(model: StructuralModel, id: string): StructuralLibraryMutationResult {
  if ((model.loadCombinations ?? []).some(item => item.factors.some(factor => factor.loadCaseId === id))) {
    return rejected("LOAD_CASE_IN_USE", id, "Cannot remove a load case referenced by a load combination.");
  }
  if (!(model.loadCases ?? []).some(item => item.id === id)) {
    return rejected("LOAD_CASE_NOT_FOUND", id, "The load case does not exist.");
  }
  return { ok: true, model: { ...model, loadCases: model.loadCases!.filter(item => item.id !== id) }, issues: [] };
}

export function removeStructuralLoadCombination(model: StructuralModel, id: string): StructuralLibraryMutationResult {
  if (!(model.loadCombinations ?? []).some(item => item.id === id)) {
    return rejected("LOAD_COMBINATION_NOT_FOUND", id, "The load combination does not exist.");
  }
  return {
    ok: true,
    model: { ...model, loadCombinations: model.loadCombinations!.filter(item => item.id !== id) },
    issues: [],
  };
}
