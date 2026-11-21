import type { Level } from "./building";
import {
  validateStructuralModel,
  type StructuralBeam,
  type StructuralColumn,
  type StructuralConnection,
  type StructuralLoad,
  type StructuralLoadCase,
  type StructuralLoadFactor,
  type StructuralModel,
  type StructuralNode,
  type StructuralSupport,
} from "./structural-model";

/**
 * Versioned, engine-neutral boundary for an external 3D linear-frame solver.
 * The canonical model and this contract are SI; candidate-specific unit/DOF
 * conversions belong in an adapter implementation, never in the model layer.
 */
export const STRUCTURAL_FRAME_ADAPTER_CONTRACT_VERSION = 1 as const;
export const STRUCTURAL_FRAME_DOF_ORDER = ["ux", "uy", "uz", "rx", "ry", "rz"] as const;
export type StructuralFrameDof = typeof STRUCTURAL_FRAME_DOF_ORDER[number];
export type StructuralFrameMemberKind = "beam" | "column";
export type StructuralFrameRelease = "rx" | "ry" | "rz";
export type StructuralFrameVec3 = readonly [number, number, number];
export type StructuralFrameVec6 = readonly [number, number, number, number, number, number];

export const STRUCTURAL_FRAME_ADAPTER_UNITS = {
  coordinates: "m",
  translations: "m",
  rotations: "rad",
  force: "N",
  moment: "N*m",
  distributedForce: "N/m",
  elasticModulus: "Pa",
  density: "kg/m^3",
  area: "m^2",
  secondMomentOfArea: "m^4",
  torsionalConstant: "m^4",
} as const;

export const STRUCTURAL_FRAME_LOCAL_AXIS_CONVENTION =
  "right-handed-member-x-start-to-end; project-global-positive-y; global-positive-z-fallback-at-vertical; roll-about-local-positive-x-radians-v1" as const;

export interface StructuralFrameAdapterInput {
  contractVersion: typeof STRUCTURAL_FRAME_ADAPTER_CONTRACT_VERSION;
  units: typeof STRUCTURAL_FRAME_ADAPTER_UNITS;
  coordinateConvention: {
    globalX: "plan-x";
    globalY: "elevation";
    globalZ: "plan-z";
    localAxes: typeof STRUCTURAL_FRAME_LOCAL_AXIS_CONVENTION;
    nodeDofOrder: typeof STRUCTURAL_FRAME_DOF_ORDER;
  };
  analysis: {
    kind: "load-case" | "load-combination";
    id: string;
    loadFactors: readonly StructuralLoadFactor[];
  };
  nodes: readonly {
    id: string;
    positionM: StructuralFrameVec3;
  }[];
  members: readonly {
    id: string;
    kind: StructuralFrameMemberKind;
    startNodeId: string;
    endNodeId: string;
    startConnectionId: string;
    endConnectionId: string;
    /** Semantic/audit label; it does not synthesize numerical release flags. */
    startConnectionType: "rigid" | "pinned";
    /** Semantic/audit label; it does not synthesize numerical release flags. */
    endConnectionType: "rigid" | "pinned";
    localAxisRollRad: number;
    /** Explicit local rotational releases are authoritative for the numerical model. */
    startReleases: Readonly<Record<StructuralFrameRelease, boolean>>;
    /** Explicit local rotational releases are authoritative for the numerical model. */
    endReleases: Readonly<Record<StructuralFrameRelease, boolean>>;
    material: {
      id: string;
      elasticModulusPa: number;
      poissonRatio: number;
      densityKgPerM3: number;
      source: string | null;
      compressiveStrengthPa: number | null;
      tensileStrengthPa: number | null;
      yieldStrengthPa: number | null;
    };
    section: {
      id: string;
      areaM2: number;
      inertiaYM4: number;
      inertiaZM4: number;
      torsionalConstantM4: number;
      source: string | null;
    };
  }[];
  supports: readonly {
    id: string;
    nodeId: string;
    kind: StructuralSupport["kind"];
    /** Fixed flags in the exact canonical DOF order; true means restrained. */
    restraintMask: readonly [boolean, boolean, boolean, boolean, boolean, boolean];
    restrainedDofs: readonly StructuralFrameDof[];
  }[];
  loads: readonly StructuralFrameAdapterLoad[];
}

interface StructuralFrameAdapterLoadSource {
  sourceLoadCaseId: string;
  sourceLoadId: string;
  factorApplied: number;
}

export type StructuralFrameAdapterLoad =
  | (StructuralFrameAdapterLoadSource & {
      kind: "node-force";
      targetNodeId: string;
      sourceComponents: StructuralFrameVec3;
      appliedForceN: StructuralFrameVec3;
    })
  | (StructuralFrameAdapterLoadSource & {
      kind: "node-moment";
      targetNodeId: string;
      sourceComponents: StructuralFrameVec3;
      appliedMomentNm: StructuralFrameVec3;
    })
  | (StructuralFrameAdapterLoadSource & {
      kind: "member-point-force";
      targetMemberId: string;
      positionRatio: number;
      sourceComponents: StructuralFrameVec3;
      appliedForceN: StructuralFrameVec3;
    })
  | (StructuralFrameAdapterLoadSource & {
      kind: "member-distributed-force";
      targetMemberId: string;
      startRatio: number;
      endRatio: number;
      sourceStartIntensityNPerM: StructuralFrameVec3;
      sourceEndIntensityNPerM: StructuralFrameVec3;
      appliedStartIntensityNPerM: StructuralFrameVec3;
      appliedEndIntensityNPerM: StructuralFrameVec3;
    });

export interface StructuralFrameAdapterCapabilities {
  supportedMemberKinds: readonly StructuralFrameMemberKind[];
  supportedNodeDofs: readonly StructuralFrameDof[];
  supportedSupportDofs: readonly StructuralFrameDof[];
  supportedEndReleases: readonly StructuralFrameRelease[];
  supportsLocalAxisRoll: boolean;
  supportsNodalForces: boolean;
  supportsNodalMoments: boolean;
  supportsPinnedEndConnections: boolean;
  supportsMemberPointForces: boolean;
  supportsMemberDistributedForces: boolean;
  supportsPartialSpanLoads: boolean;
  supportsLinearlyVaryingLoads: boolean;
  returnsSupportReactions: boolean;
  returnsMemberEndActions: boolean;
  returnsCanonicalLocalAxes: boolean;
}

export class StructuralFrameAdapterError extends Error {
  constructor(
    readonly code: string,
    message: string,
    readonly details: Readonly<Record<string, string | number>> = {},
  ) {
    super(message);
    this.name = "StructuralFrameAdapterError";
  }
}

function compareIds(a: string, b: string): number {
  return a < b ? -1 : a > b ? 1 : 0;
}

function scaleVector(vector: StructuralFrameVec3, factor: number, loadId: string): StructuralFrameVec3 {
  const scaled = vector.map(value => {
    const product = value * factor;
    return Object.is(product, -0) ? 0 : product;
  }) as [number, number, number];
  if (!scaled.every(Number.isFinite)) {
    throw new StructuralFrameAdapterError("LOAD_FACTOR_OVERFLOW", "Applying a load-combination factor produced a non-finite component", { loadId, factor });
  }
  return scaled;
}

function resolveSelection(
  model: StructuralModel,
  selection: string | { kind: "load-case"; id: string } | { kind: "load-combination"; id: string },
): {
  kind: "load-case" | "load-combination";
  id: string;
  factors: StructuralLoadFactor[];
  loadCases: Array<{ loadCase: StructuralLoadCase; factor: number }>;
} {
  const normalized = typeof selection === "string" ? { kind: "load-case" as const, id: selection } : selection;
  const loadCasesById = new Map((model.loadCases ?? []).map(item => [item.id, item]));
  if (normalized.kind === "load-case") {
    const loadCase = loadCasesById.get(normalized.id);
    if (!loadCase) throw new StructuralFrameAdapterError("LOAD_CASE_NOT_FOUND", "Requested load case does not exist", { loadCaseId: normalized.id });
    return {
      kind: "load-case",
      id: normalized.id,
      factors: [{ loadCaseId: normalized.id, factor: 1 }],
      loadCases: [{ loadCase, factor: 1 }],
    };
  }
  if (normalized.kind !== "load-combination") {
    throw new StructuralFrameAdapterError("INVALID_ANALYSIS_SELECTION", "Selection must identify a load case or load combination");
  }
  const combination = (model.loadCombinations ?? []).find(item => item.id === normalized.id);
  if (!combination) throw new StructuralFrameAdapterError("LOAD_COMBINATION_NOT_FOUND", "Requested load combination does not exist", { loadCombinationId: normalized.id });
  const factors = [...combination.factors].sort((a, b) => compareIds(a.loadCaseId, b.loadCaseId));
  const selected = factors.map(factor => {
    const loadCase = loadCasesById.get(factor.loadCaseId);
    if (!loadCase) throw new StructuralFrameAdapterError("UNKNOWN_COMBINATION_CASE", "Combination references a missing load case", { loadCombinationId: combination.id, loadCaseId: factor.loadCaseId });
    if (!Number.isFinite(factor.factor) || factor.factor === 0) {
      throw new StructuralFrameAdapterError("INVALID_COMBINATION_FACTOR", "Combination factors must be finite and non-zero", { loadCombinationId: combination.id, loadCaseId: factor.loadCaseId });
    }
    return { loadCase, factor: factor.factor };
  });
  return { kind: "load-combination", id: combination.id, factors, loadCases: selected };
}

function connectionFor(
  connections: ReadonlyMap<string, StructuralConnection>,
  memberId: string,
  end: "start" | "end" | "base" | "top",
): StructuralConnection {
  const connection = connections.get(memberId + ":" + end);
  if (!connection) {
    throw new StructuralFrameAdapterError("INCOMPLETE_MEMBER_TOPOLOGY", "Every frame member requires explicit start/base and end/top node connections", { memberId, end });
  }
  return connection;
}

/** Connection type is retained separately; only authored per-axis flags define releases. */
function releases(connection: StructuralConnection): Readonly<Record<StructuralFrameRelease, boolean>> {
  return {
    rx: connection.endReleases?.rx ?? false,
    ry: connection.endReleases?.ry ?? false,
    rz: connection.endReleases?.rz ?? false,
  };
}

function position(node: StructuralNode): StructuralFrameVec3 {
  return [node.position[0], node.elevation, node.position[1]];
}

function mapLoad(
  sourceLoadCaseId: string,
  load: StructuralLoad,
  factor: number,
): StructuralFrameAdapterLoad {
  const source = { sourceLoadCaseId, sourceLoadId: load.id, factorApplied: factor };
  if (load.targetKind === "node" && load.kind === "point-force") {
    return { ...source, kind: "node-force", targetNodeId: load.targetId, sourceComponents: [load.components[0], load.components[1], load.components[2]], appliedForceN: scaleVector(load.components, factor, load.id) };
  }
  if (load.targetKind === "node" && load.kind === "moment") {
    return { ...source, kind: "node-moment", targetNodeId: load.targetId, sourceComponents: [...load.components], appliedMomentNm: scaleVector(load.components, factor, load.id) };
  }
  if (load.targetKind === "member" && load.kind === "point-force") {
    return { ...source, kind: "member-point-force", targetMemberId: load.targetId, positionRatio: load.positionRatio!, sourceComponents: [...load.components], appliedForceN: scaleVector(load.components, factor, load.id) };
  }
  if (load.targetKind === "member" && load.kind === "distributed-force") {
    const end = load.endComponents ?? load.components;
    return {
      ...source,
      kind: "member-distributed-force",
      targetMemberId: load.targetId,
      startRatio: load.startRatio ?? 0,
      endRatio: load.endRatio ?? 1,
      sourceStartIntensityNPerM: [load.components[0], load.components[1], load.components[2]],
      sourceEndIntensityNPerM: [end[0], end[1], end[2]],
      appliedStartIntensityNPerM: scaleVector(load.components, factor, load.id),
      appliedEndIntensityNPerM: scaleVector(end, factor, load.id),
    };
  }
  throw new StructuralFrameAdapterError("UNSUPPORTED_LOAD_TARGET", "Load kind/target pair is not supported by the 3D frame adapter contract", { loadId: load.id });
}

/**
 * Converts the canonical project model into a stable, engine-neutral SI input.
 * It deliberately rejects unsupported foundation connections and semi-rigid
 * joints rather than silently omitting them from an external engine request.
 */
export function createStructuralFrameAdapterInput(
  model: StructuralModel,
  levels: readonly Pick<Level, "id">[],
  selection: string | { kind: "load-case"; id: string } | { kind: "load-combination"; id: string },
): StructuralFrameAdapterInput {
  const issues = validateStructuralModel(model, levels);
  if (issues.length) {
    throw new StructuralFrameAdapterError(
      "INVALID_STRUCTURAL_MODEL",
      "Structural model validation failed: " + issues.map(issue => issue.code + " (" + issue.elementId + ")").join(", "),
      { issueCount: issues.length },
    );
  }

  const nodes = [...(model.nodes ?? [])].sort((a, b) => compareIds(a.id, b.id));
  if (!nodes.length) throw new StructuralFrameAdapterError("NO_STRUCTURAL_NODES", "At least one explicit structural node is required");
  if ((model.foundations ?? []).length > 0) {
    throw new StructuralFrameAdapterError("FOUNDATION_ELEMENTS_UNSUPPORTED", "Foundation geometry is not part of the current frame-solver adapter contract; no foundation behaviour is silently omitted");
  }
  const nodeById = new Map(nodes.map(node => [node.id, node]));
  const nodeIds = new Set(nodeById.keys());

  const connectionByEnd = new Map<string, StructuralConnection>();
  for (const connection of model.connections ?? []) {
    if (connection.memberKind === "foundation") {
      throw new StructuralFrameAdapterError("FOUNDATION_CONNECTION_UNSUPPORTED", "Foundation connections are not supported by the 3D frame adapter contract", { connectionId: connection.id });
    }
    if (connection.type === "semi-rigid") {
      throw new StructuralFrameAdapterError("SEMI_RIGID_UNSUPPORTED", "Semi-rigid joints require explicit rotational spring stiffness and cannot be approximated as rigid or pinned", { connectionId: connection.id });
    }
    connectionByEnd.set(connection.memberId + ":" + connection.memberEnd, connection);
  }

  const materials = new Map((model.materials ?? []).map(item => [item.id, item]));
  const sections = new Map((model.sections ?? []).map(item => [item.id, item]));
  const memberRecords: Array<{ id: string; kind: StructuralFrameMemberKind; item: StructuralBeam | StructuralColumn }> = [
    ...model.beams.map(item => ({ id: item.id, kind: "beam" as const, item })),
    ...model.columns.map(item => ({ id: item.id, kind: "column" as const, item })),
  ];
  memberRecords.sort((a, b) => compareIds(a.id, b.id));
  if (!memberRecords.length) throw new StructuralFrameAdapterError("NO_FRAME_MEMBERS", "At least one connected beam or column is required");

  const connectedNodes = new Set<string>();
  const members = memberRecords.map(record => {
    const startEnd = record.kind === "beam" ? "start" : "base";
    const endEnd = record.kind === "beam" ? "end" : "top";
    const start = connectionFor(connectionByEnd, record.id, startEnd);
    const end = connectionFor(connectionByEnd, record.id, endEnd);
    if (!nodeIds.has(start.nodeId) || !nodeIds.has(end.nodeId)) {
      throw new StructuralFrameAdapterError("DANGLING_MEMBER_NODE", "Member connection references a missing analysis node", { memberId: record.id });
    }
    if (start.nodeId === end.nodeId) throw new StructuralFrameAdapterError("ZERO_LENGTH_MEMBER", "Member start and end must reference different nodes", { memberId: record.id });
    const materialId = record.item.materialId;
    const sectionId = record.item.sectionId;
    if (!materialId || !sectionId) throw new StructuralFrameAdapterError("MATERIAL_AND_SECTION_REQUIRED", "Every frame member requires explicit material and section properties", { memberId: record.id });
    const material = materials.get(materialId);
    const section = sections.get(sectionId);
    if (!material || !section) throw new StructuralFrameAdapterError("MATERIAL_OR_SECTION_MISSING", "Member material or section reference could not be resolved", { memberId: record.id });
    const roll = record.item.localAxisRollRadians ?? 0;
    if (!Number.isFinite(roll)) throw new StructuralFrameAdapterError("INVALID_LOCAL_AXIS_ROLL", "Local-axis roll must be finite radians", { memberId: record.id });
    connectedNodes.add(start.nodeId);
    connectedNodes.add(end.nodeId);
    return {
      id: record.id,
      kind: record.kind,
      startNodeId: start.nodeId,
      endNodeId: end.nodeId,
      startConnectionId: start.id,
      endConnectionId: end.id,
      startConnectionType: start.type as "rigid" | "pinned",
      endConnectionType: end.type as "rigid" | "pinned",
      localAxisRollRad: roll,
      startReleases: releases(start),
      endReleases: releases(end),
      material: {
        id: material.id,
        elasticModulusPa: material.elasticModulusPa,
        poissonRatio: material.poissonRatio,
        densityKgPerM3: material.densityKgPerM3,
        source: material.source ?? null,
        compressiveStrengthPa: material.compressiveStrengthPa ?? null,
        tensileStrengthPa: material.tensileStrengthPa ?? null,
        yieldStrengthPa: material.yieldStrengthPa ?? null,
      },
      section: {
        id: section.id,
        areaM2: section.areaM2,
        inertiaYM4: section.inertiaYM4,
        inertiaZM4: section.inertiaZM4,
        torsionalConstantM4: section.torsionalConstantM4,
        source: section.source ?? null,
      },
    };
  });

  const isolated = nodes.filter(node => !connectedNodes.has(node.id));
  if (isolated.length) throw new StructuralFrameAdapterError("ISOLATED_NODES", "Every adapter analysis node must connect to a frame member", { nodeIds: isolated.map(node => node.id).join(",") });

  const supports = [...(model.supports ?? [])].sort((a, b) => compareIds(a.id, b.id)).map(support => {
    const mask = STRUCTURAL_FRAME_DOF_ORDER.map(dof => support.restraints[dof]) as [boolean, boolean, boolean, boolean, boolean, boolean];
    return {
      id: support.id,
      nodeId: support.nodeId,
      kind: support.kind,
      restraintMask: mask,
      restrainedDofs: STRUCTURAL_FRAME_DOF_ORDER.filter(dof => support.restraints[dof]),
    };
  });

  const resolved = resolveSelection(model, selection);
  const selectedLoads = resolved.loadCases.flatMap(({ loadCase, factor }) =>
    loadCase.loads.map(load => mapLoad(loadCase.id, load, factor)),
  ).sort((a, b) => compareIds(a.sourceLoadId, b.sourceLoadId) || compareIds(a.sourceLoadCaseId, b.sourceLoadCaseId));

  return {
    contractVersion: STRUCTURAL_FRAME_ADAPTER_CONTRACT_VERSION,
    units: STRUCTURAL_FRAME_ADAPTER_UNITS,
    coordinateConvention: {
      globalX: "plan-x",
      globalY: "elevation",
      globalZ: "plan-z",
      localAxes: STRUCTURAL_FRAME_LOCAL_AXIS_CONVENTION,
      nodeDofOrder: STRUCTURAL_FRAME_DOF_ORDER,
    },
    analysis: { kind: resolved.kind, id: resolved.id, loadFactors: resolved.factors },
    nodes: nodes.map(node => ({ id: node.id, positionM: position(node) })),
    members,
    supports,
    loads: selectedLoads,
  };
}

export function findStructuralFrameAdapterIncompatibilities(
  input: StructuralFrameAdapterInput,
  capabilities: StructuralFrameAdapterCapabilities,
): string[] {
  const issues: string[] = [];
  if (!capabilities.supportsPinnedEndConnections &&
      input.members.some(member => member.startConnectionType === "pinned" || member.endConnectionType === "pinned")) {
    issues.push("pinned-end-connections-required");
  }
  for (const dof of STRUCTURAL_FRAME_DOF_ORDER) {
    if (!capabilities.supportedNodeDofs.includes(dof)) issues.push("node-dof:" + dof);
    if (!capabilities.supportedSupportDofs.includes(dof)) issues.push("support-dof:" + dof);
  }
  for (const member of input.members) {
    if (!capabilities.supportedMemberKinds.includes(member.kind)) issues.push("member-kind:" + member.kind + ":" + member.id);
    for (const release of STRUCTURAL_FRAME_DOF_ORDER.slice(3) as readonly StructuralFrameRelease[]) {
      if ((member.startReleases[release] || member.endReleases[release]) && !capabilities.supportedEndReleases.includes(release)) {
        issues.push("member-end-release:" + release + ":" + member.id);
      }
    }
    if (member.localAxisRollRad !== 0 && !capabilities.supportsLocalAxisRoll) issues.push("local-axis-roll:" + member.id);
  }
  for (const load of input.loads) {
    if (load.kind === "node-force" && !capabilities.supportsNodalForces) issues.push("nodal-force:" + load.sourceLoadId);
    if (load.kind === "node-moment" && !capabilities.supportsNodalMoments) issues.push("nodal-moment:" + load.sourceLoadId);
    if (load.kind === "member-point-force" && !capabilities.supportsMemberPointForces) issues.push("member-point-force:" + load.sourceLoadId);
    if (load.kind === "member-distributed-force") {
      if (!capabilities.supportsMemberDistributedForces) issues.push("member-distributed-force:" + load.sourceLoadId);
      if ((load.startRatio !== 0 || load.endRatio !== 1) && !capabilities.supportsPartialSpanLoads) issues.push("partial-span-load:" + load.sourceLoadId);
      if (load.appliedStartIntensityNPerM.some((value, index) => value !== load.appliedEndIntensityNPerM[index]) && !capabilities.supportsLinearlyVaryingLoads) {
        issues.push("linearly-varying-load:" + load.sourceLoadId);
      }
    }
  }
  if (!capabilities.returnsMemberEndActions) issues.push("member-end-action-results-required");
  if (!capabilities.returnsSupportReactions) issues.push("support-reactions-required");
  if (!capabilities.returnsCanonicalLocalAxes) issues.push("canonical-local-axes-required");
  return issues.sort(compareIds);
}

export interface StructuralFrameAdapterRawResult {
  units: "SI";
  /** IDs and arrays must follow the stable input.nodes order exactly. */
  nodeResults: readonly {
    nodeId: string;
    displacementM: StructuralFrameVec3;
    rotationRad: StructuralFrameVec3;
    reactionNAndNm: { forceN: StructuralFrameVec3; momentNm: StructuralFrameVec3 };
  }[];
  /** IDs and arrays must follow the stable input.members order exactly. */
  memberResults: readonly {
    memberId: string;
    localStartAction: StructuralFrameVec6;
    localEndAction: StructuralFrameVec6;
    localAxes: { x: StructuralFrameVec3; y: StructuralFrameVec3; z: StructuralFrameVec3 };
    equilibrium: {
      localForceResidualN: StructuralFrameVec3;
      localMomentResidualNm: StructuralFrameVec3;
      forceResidualMagnitudeN: number;
      momentResidualMagnitudeNm: number;
    };
  }[];
  equilibrium: {
    freeDofForceResidualMaxN: number;
    freeDofMomentResidualMaxNm: number;
    globalForceResidualN: StructuralFrameVec3;
    globalMomentResidualNm: StructuralFrameVec3;
    globalForceResidualMagnitudeN: number;
    globalMomentResidualMagnitudeNm: number;
    /** Adapter tolerances in SI; mapper recomputes pass/fail flags from residuals. */
    forceToleranceN: number;
    momentToleranceNm: number;
  };
  numericalDiagnostics: {
    freeDofCount: number;
    minimumScaledPivot: number | null;
    estimatedEquilibratedConditionNumber1: number | null;
    conditionEstimateMethod: string;
    conditioningWarning: string | null;
  };
}

export interface StructuralFrameAdapterProvenance {
  id: string;
  version: string;
  sourceRevision: string;
  licenseExpression: string;
  /** SHA-256 of the exact executable artifact used by the adapter. */
  artifactSha256: string;
}

export interface StructuralFrameSolverAdapter {
  readonly provenance: StructuralFrameAdapterProvenance;
  readonly capabilities: StructuralFrameAdapterCapabilities;
  solve(input: StructuralFrameAdapterInput): Promise<StructuralFrameAdapterRawResult>;
}

export interface StructuralFrameAdapterMappedResult {
  status: "experimental-unverified";
  stability: "not-certified";
  solver: StructuralFrameAdapterProvenance;
  analysis: StructuralFrameAdapterInput["analysis"];
  units: "SI";
  nodeResults: readonly StructuralFrameAdapterRawResult["nodeResults"][number][];
  memberResults: readonly (Omit<StructuralFrameAdapterRawResult["memberResults"][number], "equilibrium"> & {
    equilibrium: StructuralFrameAdapterRawResult["memberResults"][number]["equilibrium"] & { withinTolerance: boolean };
  })[];
  equilibrium: {
    freeDofForceResidualMaxN: number;
    freeDofMomentResidualMaxNm: number;
    globalForceResidualN: StructuralFrameVec3;
    globalMomentResidualNm: StructuralFrameVec3;
    globalForceResidualMagnitudeN: number;
    globalMomentResidualMagnitudeNm: number;
    memberForceResidualMaxN: number;
    memberMomentResidualMaxNm: number;
    memberActionsWithinTolerance: boolean;
    withinTolerance: boolean;
  };
  numericalDiagnostics: StructuralFrameAdapterRawResult["numericalDiagnostics"];
  limitations: readonly string[];
}

function assertFiniteVector(values: readonly number[], expectedLength: number, label: string): void {
  if (values.length !== expectedLength || !values.every(Number.isFinite)) {
    throw new StructuralFrameAdapterError("INVALID_ADAPTER_RESULT_VECTOR", label + " must have " + expectedLength + " finite SI components");
  }
}

function assertLocalAxes(
  axes: StructuralFrameAdapterRawResult["memberResults"][number]["localAxes"],
  label: string,
): void {
  const vectors = [axes.x, axes.y, axes.z];
  vectors.forEach((vector, index) => assertFiniteVector(vector, 3, label + " axis " + index));
  const dot = (a: StructuralFrameVec3, b: StructuralFrameVec3) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
  const cross = (a: StructuralFrameVec3, b: StructuralFrameVec3): StructuralFrameVec3 => [
    a[1] * b[2] - a[2] * b[1],
    a[2] * b[0] - a[0] * b[2],
    a[0] * b[1] - a[1] * b[0],
  ];
  const tolerance = 1e-8;
  if (vectors.some(vector => Math.abs(Math.hypot(...vector) - 1) > tolerance) ||
      Math.abs(dot(axes.x, axes.y)) > tolerance ||
      Math.abs(dot(axes.x, axes.z)) > tolerance ||
      Math.abs(dot(axes.y, axes.z)) > tolerance ||
      cross(axes.x, axes.y).some((value, index) => Math.abs(value - axes.z[index]) > tolerance)) {
    throw new StructuralFrameAdapterError("INVALID_ADAPTER_LOCAL_AXES", label + " local axes must be an orthonormal right-handed basis in canonical member coordinates");
  }
}

function expectedCanonicalLocalAxes(
  input: StructuralFrameAdapterInput,
  member: StructuralFrameAdapterInput["members"][number],
): { x: StructuralFrameVec3; y: StructuralFrameVec3; z: StructuralFrameVec3 } {
  const nodeById = new Map(input.nodes.map(node => [node.id, node]));
  const start = nodeById.get(member.startNodeId)!;
  const end = nodeById.get(member.endNodeId)!;
  const delta: StructuralFrameVec3 = [
    end.positionM[0] - start.positionM[0],
    end.positionM[1] - start.positionM[1],
    end.positionM[2] - start.positionM[2],
  ];
  const length = Math.hypot(...delta);
  if (!Number.isFinite(length) || length <= 1e-9) {
    throw new StructuralFrameAdapterError("INVALID_ADAPTER_MEMBER_GEOMETRY", "Adapter member geometry is degenerate", { memberId: member.id });
  }
  const x = delta.map(value => value / length) as [number, number, number];
  const dot = (a: StructuralFrameVec3, b: StructuralFrameVec3) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
  const cross = (a: StructuralFrameVec3, b: StructuralFrameVec3): StructuralFrameVec3 => [
    a[1] * b[2] - a[2] * b[1],
    a[2] * b[0] - a[0] * b[2],
    a[0] * b[1] - a[1] * b[0],
  ];
  const reference: StructuralFrameVec3 = Math.abs(dot(x, [0, 1, 0])) > 0.99 ? [0, 0, 1] : [0, 1, 0];
  const projection = dot(reference, x);
  const projected: StructuralFrameVec3 = [
    reference[0] - projection * x[0],
    reference[1] - projection * x[1],
    reference[2] - projection * x[2],
  ];
  const projectedLength = Math.hypot(...projected);
  const y0 = projected.map(value => value / projectedLength) as [number, number, number];
  const z0 = cross(x, y0);
  const cosine = Math.cos(member.localAxisRollRad);
  const sine = Math.sin(member.localAxisRollRad);
  return {
    x,
    y: [
      cosine * y0[0] + sine * z0[0],
      cosine * y0[1] + sine * z0[1],
      cosine * y0[2] + sine * z0[2],
    ],
    z: [
      -sine * y0[0] + cosine * z0[0],
      -sine * y0[1] + cosine * z0[1],
      -sine * y0[2] + cosine * z0[2],
    ],
  };
}

/**
 * Maps ordered engine arrays back to stable project IDs and rejects incomplete,
 * non-finite, non-SI or malformed responses. It never upgrades a result to safe
 * or certified; independent equilibrium and engineering review remain required.
 */
export function mapStructuralFrameAdapterResult(
  input: StructuralFrameAdapterInput,
  provenance: StructuralFrameAdapterProvenance,
  raw: StructuralFrameAdapterRawResult,
): StructuralFrameAdapterMappedResult {
  if (raw.units !== "SI") throw new StructuralFrameAdapterError("ADAPTER_RESULT_UNITS_MISMATCH", "External adapter result must be normalized to SI before mapping");
  if (!provenance.id.trim() || !provenance.version.trim() ||
      !/^[a-f0-9]{40}([a-f0-9]{24})?$/i.test(provenance.sourceRevision) ||
      !provenance.licenseExpression.trim() || !/^[a-f0-9]{64}$/i.test(provenance.artifactSha256)) {
    throw new StructuralFrameAdapterError("INCOMPLETE_SOLVER_PROVENANCE", "Solver ID, version, immutable Git source revision, SPDX license expression and executable SHA-256 are required");
  }
  if (raw.nodeResults.length !== input.nodes.length || raw.memberResults.length !== input.members.length) {
    throw new StructuralFrameAdapterError("ADAPTER_RESULT_COUNT_MISMATCH", "Solver result counts must exactly match the requested stable node/member arrays", {
      expectedNodes: input.nodes.length, actualNodes: raw.nodeResults.length,
      expectedMembers: input.members.length, actualMembers: raw.memberResults.length,
    });
  }

  const nodeResults = raw.nodeResults.map((result, index) => {
    const id = input.nodes[index].id;
    if (result.nodeId !== id) {
      throw new StructuralFrameAdapterError("ADAPTER_NODE_ORDER_MISMATCH", "Adapter node results must be returned in canonical input order with matching stable IDs", { expectedNodeId: id, actualNodeId: result.nodeId });
    }
    assertFiniteVector(result.displacementM, 3, "Node " + id + " displacement");
    assertFiniteVector(result.rotationRad, 3, "Node " + id + " rotation");
    assertFiniteVector(result.reactionNAndNm.forceN, 3, "Node " + id + " reaction force");
    assertFiniteVector(result.reactionNAndNm.momentNm, 3, "Node " + id + " reaction moment");
    return { ...result };
  });

  const memberResults = raw.memberResults.map((result, index) => {
    const member = input.members[index];
    if (result.memberId !== member.id) {
      throw new StructuralFrameAdapterError("ADAPTER_MEMBER_ORDER_MISMATCH", "Adapter member results must be returned in canonical input order with matching stable IDs", { expectedMemberId: member.id, actualMemberId: result.memberId });
    }
    assertFiniteVector(result.localStartAction, 6, "Member " + member.id + " start action");
    assertFiniteVector(result.localEndAction, 6, "Member " + member.id + " end action");
    assertFiniteVector(result.equilibrium.localForceResidualN, 3, "Member " + member.id + " force residual");
    assertFiniteVector(result.equilibrium.localMomentResidualNm, 3, "Member " + member.id + " moment residual");
    const forceMagnitude = Math.hypot(...result.equilibrium.localForceResidualN);
    const momentMagnitude = Math.hypot(...result.equilibrium.localMomentResidualNm);
    if (![result.equilibrium.forceResidualMagnitudeN, result.equilibrium.momentResidualMagnitudeNm].every(Number.isFinite) ||
        result.equilibrium.forceResidualMagnitudeN < 0 || result.equilibrium.momentResidualMagnitudeNm < 0 ||
        Math.abs(forceMagnitude - result.equilibrium.forceResidualMagnitudeN) > Math.max(1e-9, forceMagnitude * 1e-8) ||
        Math.abs(momentMagnitude - result.equilibrium.momentResidualMagnitudeNm) > Math.max(1e-9, momentMagnitude * 1e-8)) {
      throw new StructuralFrameAdapterError("INVALID_ADAPTER_MEMBER_EQUILIBRIUM", "Member equilibrium magnitudes must match the supplied residual vectors", { memberId: member.id });
    }
    assertLocalAxes(result.localAxes, "Member " + member.id);
    const expectedAxes = expectedCanonicalLocalAxes(input, member);
    for (const axis of ["x", "y", "z"] as const) {
      if (result.localAxes[axis].some((value, component) => Math.abs(value - expectedAxes[axis][component]) > 1e-8)) {
        throw new StructuralFrameAdapterError("ADAPTER_LOCAL_AXIS_CONVENTION_MISMATCH", "Adapter local axes must match the canonical right-handed axis and user-roll convention", { memberId: member.id, axis });
      }
    }
    const releasedDofs: Array<{ flag: boolean; actionIndex: number; end: "start" | "end" }> = [
      { flag: member.startReleases.rx, actionIndex: 3, end: "start" },
      { flag: member.startReleases.ry, actionIndex: 4, end: "start" },
      { flag: member.startReleases.rz, actionIndex: 5, end: "start" },
      { flag: member.endReleases.rx, actionIndex: 3, end: "end" },
      { flag: member.endReleases.ry, actionIndex: 4, end: "end" },
      { flag: member.endReleases.rz, actionIndex: 5, end: "end" },
    ];
    for (const release of releasedDofs) {
      const actions = release.end === "start" ? result.localStartAction : result.localEndAction;
      if (release.flag && Math.abs(actions[release.actionIndex]) > 1e-6) {
        throw new StructuralFrameAdapterError("RELEASED_END_ACTION_NONZERO", "Adapter returned a non-zero action at an explicitly released local rotational DOF", { memberId: member.id, end: release.end, dof: release.actionIndex });
      }
    }
    return {
      memberId: member.id,
      localStartAction: result.localStartAction,
      localEndAction: result.localEndAction,
      localAxes: result.localAxes,
      equilibrium: {
        ...result.equilibrium,
        withinTolerance: result.equilibrium.forceResidualMagnitudeN <= raw.equilibrium.forceToleranceN &&
          result.equilibrium.momentResidualMagnitudeNm <= raw.equilibrium.momentToleranceNm,
      },
    };
  });

  const eq = raw.equilibrium;
  const equilibriumNumbers = [
    eq.freeDofForceResidualMaxN, eq.freeDofMomentResidualMaxNm,
    ...eq.globalForceResidualN, ...eq.globalMomentResidualNm,
    eq.globalForceResidualMagnitudeN, eq.globalMomentResidualMagnitudeNm,
    eq.forceToleranceN, eq.momentToleranceNm,
  ];
  const globalForceMagnitude = Math.hypot(...eq.globalForceResidualN);
  const globalMomentMagnitude = Math.hypot(...eq.globalMomentResidualNm);
  if (!equilibriumNumbers.every(Number.isFinite) ||
      [eq.freeDofForceResidualMaxN, eq.freeDofMomentResidualMaxNm, eq.globalForceResidualMagnitudeN, eq.globalMomentResidualMagnitudeNm, eq.forceToleranceN, eq.momentToleranceNm].some(value => value < 0) ||
      Math.abs(globalForceMagnitude - eq.globalForceResidualMagnitudeN) > Math.max(1e-9, globalForceMagnitude * 1e-8) ||
      Math.abs(globalMomentMagnitude - eq.globalMomentResidualMagnitudeNm) > Math.max(1e-9, globalMomentMagnitude * 1e-8)) {
    throw new StructuralFrameAdapterError("INVALID_ADAPTER_EQUILIBRIUM", "Global equilibrium magnitudes must match finite residual vectors and non-negative SI tolerances");
  }
  const memberForceResidualMaxN = Math.max(0, ...memberResults.map(member => member.equilibrium.forceResidualMagnitudeN));
  const memberMomentResidualMaxNm = Math.max(0, ...memberResults.map(member => member.equilibrium.momentResidualMagnitudeNm));
  const memberActionsWithinTolerance = memberResults.every(member => member.equilibrium.withinTolerance);
  const equilibrium = {
    freeDofForceResidualMaxN: eq.freeDofForceResidualMaxN,
    freeDofMomentResidualMaxNm: eq.freeDofMomentResidualMaxNm,
    globalForceResidualN: eq.globalForceResidualN,
    globalMomentResidualNm: eq.globalMomentResidualNm,
    globalForceResidualMagnitudeN: eq.globalForceResidualMagnitudeN,
    globalMomentResidualMagnitudeNm: eq.globalMomentResidualMagnitudeNm,
    memberForceResidualMaxN,
    memberMomentResidualMaxNm,
    memberActionsWithinTolerance,
    withinTolerance: eq.freeDofForceResidualMaxN <= eq.forceToleranceN &&
      eq.freeDofMomentResidualMaxNm <= eq.momentToleranceNm &&
      eq.globalForceResidualMagnitudeN <= eq.forceToleranceN &&
      eq.globalMomentResidualMagnitudeNm <= eq.momentToleranceNm &&
      memberActionsWithinTolerance,
  };

  const diagnostics = raw.numericalDiagnostics;
  const restrainedDofCount = input.supports.reduce((count, support) =>
    count + support.restraintMask.filter(Boolean).length, 0);
  const expectedFreeDofCount = input.nodes.length * STRUCTURAL_FRAME_DOF_ORDER.length - restrainedDofCount;
  if (diagnostics.freeDofCount !== expectedFreeDofCount) {
    throw new StructuralFrameAdapterError("ADAPTER_FREE_DOF_COUNT_MISMATCH", "Adapter free-DOF count does not match the canonical six-DOF support mapping", {
      expectedFreeDofCount, actualFreeDofCount: diagnostics.freeDofCount,
    });
  }
  if (!Number.isInteger(diagnostics.freeDofCount) || diagnostics.freeDofCount < 0 ||
      (diagnostics.minimumScaledPivot !== null && (!Number.isFinite(diagnostics.minimumScaledPivot) || diagnostics.minimumScaledPivot < 0)) ||
      (diagnostics.estimatedEquilibratedConditionNumber1 !== null &&
        (!Number.isFinite(diagnostics.estimatedEquilibratedConditionNumber1) || diagnostics.estimatedEquilibratedConditionNumber1 < 1)) ||
      !diagnostics.conditionEstimateMethod.trim()) {
    throw new StructuralFrameAdapterError("INVALID_ADAPTER_NUMERICAL_DIAGNOSTICS", "Adapter numerical diagnostics are incomplete or non-finite");
  }

  return {
    status: "experimental-unverified",
    stability: "not-certified",
    solver: { ...provenance },
    analysis: input.analysis,
    units: "SI",
    nodeResults,
    memberResults,
    equilibrium,
    numericalDiagnostics: { ...diagnostics },
    limitations: [
      "External solver output is normalized by an adapter contract; candidate-specific numerical equivalence has not been established by this mapper.",
      "A mapped result is experimental and not certified; equilibrium checks and successful factorization do not establish structural adequacy or safety.",
      "Qualified structural-engineer review and applicable jurisdictional code checks remain mandatory.",
    ],
  };
}

/**
 * Executes a candidate only after an explicit capability check, then maps its
 * response through the strict SI/provenance/result contract. No candidate is
 * implicitly selected and no failure is converted into a synthetic result.
 */
export async function runStructuralFrameSolverAdapter(
  adapter: StructuralFrameSolverAdapter,
  input: StructuralFrameAdapterInput,
): Promise<StructuralFrameAdapterMappedResult> {
  const incompatibilities = findStructuralFrameAdapterIncompatibilities(input, adapter.capabilities);
  if (incompatibilities.length) {
    throw new StructuralFrameAdapterError(
      "ADAPTER_CAPABILITY_MISMATCH",
      "Selected solver adapter cannot represent the complete requested model: " + incompatibilities.join(", "),
      { incompatibilityCount: incompatibilities.length },
    );
  }
  let raw: StructuralFrameAdapterRawResult;
  try {
    raw = await adapter.solve(input);
  } catch {
    throw new StructuralFrameAdapterError(
      "ADAPTER_EXECUTION_FAILED",
      "External solver adapter failed before returning a mappable result",
      { adapterId: adapter.provenance.id },
    );
  }
  return mapStructuralFrameAdapterResult(input, adapter.provenance, raw);
}
