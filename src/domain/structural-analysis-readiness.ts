import {
  validateStructuralModel,
  type StructuralModel,
  type StructuralElementKind,
  type StructuralMemberEnd,
} from "./structural-model";
import type { Level } from "./building";

export type StructuralAnalysisReadinessSeverity = "blocker" | "warning";

export interface StructuralAnalysisReadinessIssue {
  code: string;
  severity: StructuralAnalysisReadinessSeverity;
  elementId: string;
  message: string;
}

/**
 * Conservative preflight for a future linear-static 3D frame adapter.
 *
 * This is not a solver and does not establish stability, adequacy or code compliance.
 * It only checks whether the current authored model contains the minimum explicit
 * data expected by a two-node beam/column frame formulation.
 */
export function diagnoseStructuralAnalysisReadiness(
  model: StructuralModel,
  levels: readonly Pick<Level, "id">[],
): StructuralAnalysisReadinessIssue[] {
  const issues: StructuralAnalysisReadinessIssue[] = [];
  const add = (
    code: string,
    severity: StructuralAnalysisReadinessSeverity,
    elementId: string,
    message: string,
  ) => issues.push({ code, severity, elementId, message });

  for (const issue of validateStructuralModel(model, levels)) {
    add(issue.code, "blocker", issue.elementId, issue.message);
  }

  const members: Array<{
    id: string;
    kind: StructuralElementKind;
    ends: StructuralMemberEnd[];
    materialId?: string;
    sectionId?: string;
  }> = [
    ...model.columns.map(member => ({
      id: member.id, kind: "column" as const, ends: ["base", "top"] as StructuralMemberEnd[],
      materialId: member.materialId, sectionId: member.sectionId,
    })),
    ...model.beams.map(member => ({
      id: member.id, kind: "beam" as const, ends: ["start", "end"] as StructuralMemberEnd[],
      materialId: member.materialId, sectionId: member.sectionId,
    })),
  ];

  const connections = model.connections ?? [];
  const frameMemberIds = new Set(members.map(member => member.id));
  if (members.length === 0) {
    add("NO_FRAME_MEMBERS", "blocker", "",
      "No beam or column frame members are authored. Foundation envelopes alone cannot be analysed by the initial frame adapter.");
  }
  for (const member of members) {
    if (!member.materialId) {
      add("MISSING_MEMBER_MATERIAL", "blocker", member.id,
        "Assign an explicit material before frame analysis; no material defaults are inferred.");
    }
    if (!member.sectionId) {
      add("MISSING_MEMBER_SECTION", "blocker", member.id,
        "Assign explicit A, Iy, Iz and J section properties before frame analysis.");
    }
    for (const end of member.ends) {
      const attached = connections.filter(connection =>
        connection.memberId === member.id && connection.memberKind === member.kind &&
        connection.memberEnd === end,
      );
      if (attached.length !== 1) {
        add("MEMBER_END_NOT_EXPLICITLY_CONNECTED", "blocker", member.id,
          `Expected exactly one explicit structural node connection at ${end}; found ${attached.length}.`);
      } else if (attached[0].type === "semi-rigid") {
        add("SEMI_RIGID_CONNECTION_UNSUPPORTED", "blocker", attached[0].id,
          "Semi-rigid joints require rotational spring stiffness; a rigid or pinned idealization must be explicitly selected for this prototype.");
      }
    }
  }

  if (model.foundations.length > 0) {
    add("FOUNDATIONS_NOT_IN_FRAME_SOLVER", "warning", "",
      "Foundation envelopes are not soil springs or foundation elements in the frame solver; support restraints remain idealized boundary conditions.");
  }

  const supports = model.supports ?? [];
  if (members.length > 0 && supports.length === 0) {
    add("NO_EXPLICIT_SUPPORTS", "blocker", "",
      "At least one explicit support condition is required before a frame solve can be attempted.");
  } else if (members.length > 0) {
    const connectedFrameNodes = new Set(connections
      .filter(connection => frameMemberIds.has(connection.memberId))
      .map(connection => connection.nodeId));
    const activeFrameSupports = supports.filter(support => connectedFrameNodes.has(support.nodeId));
    if (activeFrameSupports.length === 0) {
      add("NO_SUPPORT_ON_FRAME_NODE", "blocker", "",
        "No support is attached to a node connected to a beam or column frame member.");
    }
    add("STABILITY_REQUIRES_SOLVER_RANK_CHECK", "warning", "",
      "Support count is not a stability proof. The solver must detect mechanisms and singular/reduced stiffness matrices and refuse unstable results.");
  }

  for (const loadCase of model.loadCases ?? []) {
    if (loadCase.loads.length === 0) {
      add("EMPTY_LOAD_CASE", "warning", loadCase.id,
        "This load case contains no actions and will not contribute to a result.");
    }
    for (const load of loadCase.loads) {
      if (load.kind === "distributed-force" &&
          (load.targetKind !== "member" || !frameMemberIds.has(load.targetId))) {
        add("DISTRIBUTED_LOAD_TARGET_UNSUPPORTED", "blocker", load.id,
          "The initial frame adapter supports distributed loads on beam and column frame members only.");
      }
      if (load.kind === "point-force" && load.targetKind === "member" &&
          !frameMemberIds.has(load.targetId)) {
        add("MEMBER_POINT_LOAD_TARGET_UNSUPPORTED", "blocker", load.id,
          "Member point forces must target an explicit connected beam or column frame member.");
      }
      if ((load.kind === "point-force" && load.targetKind === "node" &&
          !(model.nodes ?? []).some(node => node.id === load.targetId)) ||
          (load.kind === "moment" &&
          (load.targetKind !== "node" || !(model.nodes ?? []).some(node => node.id === load.targetId)))) {
        add("NODAL_LOAD_TARGET_UNSUPPORTED", "blocker", load.id,
          "Nodal point forces and moments must target explicit structural nodes.");
      }
    }
  }

  if ((model.loadCases ?? []).length === 0) {
    add("NO_LOAD_CASES", "warning", "",
      "No load cases are defined; analysis would have no authored actions.");
  }
  if ((model.loadCombinations ?? []).length === 0) {
    add("NO_LOAD_COMBINATIONS", "warning", "",
      "No user-authored load combinations exist. Do not invent jurisdictional factors.");
  }

  return issues.sort((a, b) =>
    a.severity.localeCompare(b.severity) ||
    a.code.localeCompare(b.code) ||
    a.elementId.localeCompare(b.elementId),
  );
}

export function isStructuralAnalysisInputReady(
  model: StructuralModel,
  levels: readonly Pick<Level, "id">[],
): boolean {
  return !diagnoseStructuralAnalysisReadiness(model, levels)
    .some(issue => issue.severity === "blocker");
}
