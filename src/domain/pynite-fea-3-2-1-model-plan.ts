import {
  STRUCTURAL_FRAME_ADAPTER_UNITS,
  STRUCTURAL_FRAME_DOF_ORDER,
  STRUCTURAL_FRAME_LOCAL_AXIS_CONVENTION,
  StructuralFrameAdapterError,
  type StructuralFrameAdapterInput,
  type StructuralFrameAdapterLoad,
  type StructuralFrameVec3,
} from "./structural-frame-adapter-contract";

/**
 * PyNiteFEA 3.2.1 source/API mapping. This module builds a deterministic,
 * serializable model plan; it does not execute Python or claim solver results.
 */
export const PYNITE_FEA_VERSION = "3.2.1" as const;
export const PYNITE_FEA_SOURCE_REVISION = "88787712a4b0ff2269d266dbef75612e7f8802a9" as const;
export const PYNITE_FEA_LICENSE = "MIT" as const;
export const PYNITE_FEA_SOURCE_URL =
  "https://github.com/JWock82/Pynite/tree/88787712a4b0ff2269d266dbef75612e7f8802a9" as const;
export const PYNITE_FEA_ANALYSIS_COMBINATION = "__SHS_SELECTED_ANALYSIS__" as const;
/** Exact SI standard gravity used to convert canonical mass density into PyNite rho (weight density). */
export const PYNITE_SI_STANDARD_GRAVITY_M_PER_S2 = 9.80665 as const;

export interface PyNiteNodeDefinition {
  name: string;
  xM: number;
  yM: number;
  zM: number;
}

export interface PyNiteMaterialDefinition {
  name: string;
  elasticModulusPa: number;
  shearModulusPa: number;
  poissonRatio: number;
  /** Canonical source mass density retained for provenance (kg/m^3). */
  densityKgPerM3: number;
  /** PyNite Material.rho in this SI plan: weight density (N/m^3), not mass density. */
  rhoNPerM3: number;
  /** Authored material provenance; retained for audit and not passed to PyNite's numerical API. */
  source: string | null;
  /** Provenance only: PyNite Material accepts fy but has no compression-strength constructor field. */
  compressiveStrengthPa?: number;
  /** Provenance only: PyNite Material has no tensile-strength constructor field. */
  tensileStrengthPa?: number;
  /** Maps to PyNite Material.fy when supplied; it is not used by first-order linear stiffness. */
  yieldStrengthPa?: number;
}

export interface PyNiteSectionDefinition {
  name: string;
  areaM2: number;
  inertiaYM4: number;
  inertiaZM4: number;
  torsionalConstantM4: number;
  /** Authored section provenance; retained for audit and not passed to PyNite's numerical API. */
  source: string | null;
}

export interface PyNiteMemberDefinition {
  name: string;
  iNode: string;
  jNode: string;
  materialName: string;
  sectionName: string;
  lengthM: number;
  /** PyNite's FEModel3D.add_member rotation argument is in degrees. */
  rotationDegrees: number;
  /** Canonical member kind retained because PyNite represents both as frame members. */
  sourceKind: "beam" | "column";
  /** Authored local +X roll retained separately from the PyNite basis-offset rotation. */
  sourceLocalAxisRollRad: number;
  /** Source connection identity/type and explicit releases, before pinned-end expansion. */
  startConnection: {
    id: string;
    type: "rigid" | "pinned";
    explicitReleases: { rx: boolean; ry: boolean; rz: boolean };
  };
  endConnection: {
    id: string;
    type: "rigid" | "pinned";
    explicitReleases: { rx: boolean; ry: boolean; rz: boolean };
  };
}

export interface PyNiteSupportDefinition {
  /** Canonical support identity retained for reaction/result traceability. */
  supportId: string;
  /** Canonical semantic kind; PyNite receives the explicit restraint mask, not this label. */
  sourceKind: "fixed" | "pinned" | "roller" | "custom";
  nodeName: string;
  /** PyNite def_support order: DX, DY, DZ, RX, RY, RZ. */
  restraintMask: readonly [boolean, boolean, boolean, boolean, boolean, boolean];
}

export interface PyNiteMemberReleaseDefinition {
  memberName: string;
  /** PyNite def_releases order: Dxi,Dyi,Dzi,Rxi,Ryi,Rzi,Dxj,Dyj,Dzj,Rxj,Ryj,Rzj. */
  flags: readonly [
    false, false, false, boolean, boolean, boolean,
    false, false, false, boolean, boolean, boolean,
  ];
}

export type PyNiteLoadOperation =
  | {
      kind: "node-load";
      sourceLoadId: string;
      sourceLoadCaseId: string;
      nodeName: string;
      direction: "FX" | "FY" | "FZ" | "MX" | "MY" | "MZ";
      magnitude: number;
      caseName: string;
    }
  | {
      kind: "member-point-load";
      sourceLoadId: string;
      sourceLoadCaseId: string;
      memberName: string;
      direction: "FX" | "FY" | "FZ";
      magnitudeN: number;
      distanceFromStartM: number;
      caseName: string;
    }
  | {
      kind: "member-distributed-load";
      sourceLoadId: string;
      sourceLoadCaseId: string;
      memberName: string;
      direction: "FX" | "FY" | "FZ";
      startIntensityNPerM: number;
      endIntensityNPerM: number;
      startDistanceM: number;
      endDistanceM: number;
      caseName: string;
    };

export interface PyNiteFEA321ModelPlan {
  solver: {
    id: "PyNiteFEA";
    version: typeof PYNITE_FEA_VERSION;
    sourceRevision: typeof PYNITE_FEA_SOURCE_REVISION;
    licenseExpression: typeof PYNITE_FEA_LICENSE;
    sourceUrl: typeof PYNITE_FEA_SOURCE_URL;
    execution: "not-executed";
  };
  /** Original UI/model selection identity; the worker uses the fixed internal combo name only for execution. */
  sourceAnalysisSelection: {
    kind: "load-case" | "load-combination";
    id: string;
  };
  units: "SI";
  nodes: readonly PyNiteNodeDefinition[];
  materials: readonly PyNiteMaterialDefinition[];
  sections: readonly PyNiteSectionDefinition[];
  members: readonly PyNiteMemberDefinition[];
  supports: readonly PyNiteSupportDefinition[];
  releases: readonly PyNiteMemberReleaseDefinition[];
  loads: readonly PyNiteLoadOperation[];
  loadCombination: {
    name: typeof PYNITE_FEA_ANALYSIS_COMBINATION;
    factors: Readonly<Record<string, number>>;
  };
  analysis: {
    method: "FEModel3D.analyze_linear";
    log: false;
    checkStability: true;
    checkStatics: true;
    sparse: true;
  };
}

const FORCE_DIRECTIONS = ["FX", "FY", "FZ"] as const;
const MOMENT_DIRECTIONS = ["MX", "MY", "MZ"] as const;

function compareIds(a: string, b: string): number {
  return a < b ? -1 : a > b ? 1 : 0;
}

function dot(a: StructuralFrameVec3, b: StructuralFrameVec3): number {
  return a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
}

function cross(a: StructuralFrameVec3, b: StructuralFrameVec3): StructuralFrameVec3 {
  return [
    a[1] * b[2] - a[2] * b[1],
    a[2] * b[0] - a[0] * b[2],
    a[0] * b[1] - a[1] * b[0],
  ];
}

function normalize(vector: StructuralFrameVec3, memberId: string, label: string): StructuralFrameVec3 {
  const length = Math.hypot(...vector);
  if (!Number.isFinite(length) || length <= 1e-12) {
    throw new StructuralFrameAdapterError(
      "PYNITE_LOCAL_AXIS_MAPPING_FAILED",
      "Could not construct " + label + " for PyNite member " + memberId,
      { memberId, label },
    );
  }
  return [vector[0] / length, vector[1] / length, vector[2] / length];
}

/** Python math.isclose defaults used by PyNite 3.2.1: rel_tol=1e-9, abs_tol=0. */
function pyNiteIsClose(a: number, b: number): boolean {
  return a === b || Math.abs(a - b) <= 1e-9 * Math.max(Math.abs(a), Math.abs(b));
}

function pyNiteUnrotatedLocalY(
  start: StructuralFrameVec3,
  end: StructuralFrameVec3,
  memberId: string,
): { x: StructuralFrameVec3; y: StructuralFrameVec3; z: StructuralFrameVec3 } {
  const delta: StructuralFrameVec3 = [
    end[0] - start[0],
    end[1] - start[1],
    end[2] - start[2],
  ];
  const length = Math.hypot(...delta);
  if (!Number.isFinite(length) || length <= 1e-9) {
    throw new StructuralFrameAdapterError("PYNITE_ZERO_LENGTH_MEMBER", "PyNite cannot create a zero-length member", { memberId });
  }
  const x = normalize(delta, memberId, "local x-axis");
  let y: StructuralFrameVec3;
  let z: StructuralFrameVec3;

  // These branches intentionally mirror Member3D.T() at the pinned source revision.
  if (pyNiteIsClose(start[0], end[0]) && pyNiteIsClose(start[2], end[2])) {
    y = end[1] > start[1] ? [-1, 0, 0] : [1, 0, 0];
    // PyNite explicitly fixes vertical-member local z to global +Z.
    z = [0, 0, 1];
  } else if (pyNiteIsClose(start[1], end[1])) {
    y = [0, 1, 0];
    z = normalize(cross(x, y), memberId, "PyNite local z-axis");
  } else {
    const projection: StructuralFrameVec3 = [delta[0], 0, delta[2]];
    z = end[1] > start[1]
      ? normalize(cross(projection, x), memberId, "PyNite local z-axis")
      : normalize(cross(x, projection), memberId, "PyNite local z-axis");
    y = normalize(cross(z, x), memberId, "PyNite local y-axis");
  }
  // PyNite's isclose-based vertical branch can leave tiny non-orthogonality.
  // Refuse a basis that cannot be reconciled by a rotation about local +X.
  const crossXY = cross(x, y);
  const basisError = Math.max(
    Math.abs(dot(x, y)), Math.abs(dot(x, z)), Math.abs(dot(y, z)),
    Math.abs(Math.hypot(...y) - 1), Math.abs(Math.hypot(...z) - 1),
    Math.hypot(crossXY[0] - z[0], crossXY[1] - z[1], crossXY[2] - z[2]),
  );
  if (basisError > 1e-8) {
    throw new StructuralFrameAdapterError(
      "PYNITE_LOCAL_AXIS_BASIS_UNSUPPORTED",
      "Pinned PyNite local-axis branch is not orthonormal within the adapter tolerance",
      { memberId, basisError },
    );
  }
  return { x, y, z };
}

function canonicalUnrolledLocalY(
  x: StructuralFrameVec3,
  memberId: string,
): StructuralFrameVec3 {
  const globalY: StructuralFrameVec3 = [0, 1, 0];
  const reference: StructuralFrameVec3 = Math.abs(dot(x, globalY)) > 0.99
    ? [0, 0, 1]
    : globalY;
  const projection = dot(reference, x);
  return normalize([
    reference[0] - projection * x[0],
    reference[1] - projection * x[1],
    reference[2] - projection * x[2],
  ], memberId, "canonical local y-axis");
}

/**
 * Returns the exact PyNite rotation in degrees that reproduces this project's
 * canonical local-axis convention plus the authored roll. The offset is
 * geometry-dependent because PyNite uses a different near-vertical fallback.
 */
export function getPyNiteFEA321MemberRotationDegrees(
  start: StructuralFrameVec3,
  end: StructuralFrameVec3,
  authoredRollRadians: number,
  memberId = "member",
): number {
  if (!Number.isFinite(authoredRollRadians)) {
    throw new StructuralFrameAdapterError("PYNITE_INVALID_MEMBER_ROLL", "Member roll must be finite radians", { memberId });
  }
  const delta: StructuralFrameVec3 = [end[0] - start[0], end[1] - start[1], end[2] - start[2]];
  if (!Number.isFinite(Math.hypot(...delta)) || Math.hypot(...delta) <= 1e-9) {
    throw new StructuralFrameAdapterError("PYNITE_ZERO_LENGTH_MEMBER", "PyNite cannot create a zero-length member", { memberId });
  }
  const x = normalize(delta, memberId, "canonical local x-axis");
  const canonicalY0 = canonicalUnrolledLocalY(x, memberId);
  const canonicalZ0 = cross(x, canonicalY0);
  const cosine = Math.cos(authoredRollRadians);
  const sine = Math.sin(authoredRollRadians);
  const targetY = normalize([
    cosine * canonicalY0[0] + sine * canonicalZ0[0],
    cosine * canonicalY0[1] + sine * canonicalZ0[1],
    cosine * canonicalY0[2] + sine * canonicalZ0[2],
  ], memberId, "rolled canonical local y-axis");

  const pyNiteBase = pyNiteUnrotatedLocalY(start, end, memberId);
  const signedSine = dot(pyNiteBase.z, targetY);
  const signedCosine = dot(pyNiteBase.y, targetY);
  let angle = Math.atan2(signedSine, signedCosine);
  // Normalize to [-pi, pi) and remove IEEE negative zero for stable JSON.
  angle = ((angle + Math.PI) % (2 * Math.PI) + 2 * Math.PI) % (2 * Math.PI) - Math.PI;
  if (Object.is(angle, -0) || Math.abs(angle) < 1e-14) angle = 0;
  const degrees = angle * 180 / Math.PI;
  if (!Number.isFinite(degrees)) {
    throw new StructuralFrameAdapterError("PYNITE_INVALID_MEMBER_ROTATION", "Mapped PyNite member rotation is non-finite", { memberId });
  }
  return Object.is(degrees, -0) ? 0 : degrees;
}

function memberLength(
  input: StructuralFrameAdapterInput,
  memberId: string,
  startNodeId: string,
  endNodeId: string,
): number {
  const nodes = new Map(input.nodes.map(node => [node.id, node]));
  const start = nodes.get(startNodeId);
  const end = nodes.get(endNodeId);
  if (!start || !end) {
    throw new StructuralFrameAdapterError("PYNITE_MEMBER_NODE_MISSING", "PyNite plan member references a missing canonical node", { memberId });
  }
  const length = Math.hypot(
    end.positionM[0] - start.positionM[0],
    end.positionM[1] - start.positionM[1],
    end.positionM[2] - start.positionM[2],
  );
  if (!Number.isFinite(length) || length <= 1e-9) {
    throw new StructuralFrameAdapterError("PYNITE_ZERO_LENGTH_MEMBER", "PyNite member length must be finite and greater than 1e-9 m", { memberId });
  }
  return length;
}

function appendLoadOperations(
  load: StructuralFrameAdapterLoad,
  lengths: ReadonlyMap<string, number>,
  output: PyNiteLoadOperation[],
): void {
  if (load.kind === "node-force" || load.kind === "node-moment") {
    const directions = load.kind === "node-force" ? FORCE_DIRECTIONS : MOMENT_DIRECTIONS;
    const components = load.sourceComponents;
    directions.forEach((direction, index) => {
      if (components[index] === 0) return;
      output.push({
        kind: "node-load",
        sourceLoadId: load.sourceLoadId,
        sourceLoadCaseId: load.sourceLoadCaseId,
        nodeName: load.targetNodeId,
        direction,
        magnitude: components[index],
        caseName: load.sourceLoadCaseId,
      });
    });
    return;
  }

  const length = lengths.get(load.targetMemberId);
  if (length === undefined) {
    throw new StructuralFrameAdapterError("PYNITE_MEMBER_LOAD_TARGET_MISSING", "Member load references a member without a mapped length", { memberId: load.targetMemberId, loadId: load.sourceLoadId });
  }
  if (load.kind === "member-point-force") {
    FORCE_DIRECTIONS.forEach((direction, index) => {
      const magnitudeN = load.sourceComponents[index];
      if (magnitudeN === 0) return;
      output.push({
        kind: "member-point-load",
        sourceLoadId: load.sourceLoadId,
        sourceLoadCaseId: load.sourceLoadCaseId,
        memberName: load.targetMemberId,
        direction,
        magnitudeN,
        distanceFromStartM: load.positionRatio * length,
        caseName: load.sourceLoadCaseId,
      });
    });
    return;
  }

  FORCE_DIRECTIONS.forEach((direction, index) => {
    const startIntensityNPerM = load.sourceStartIntensityNPerM[index];
    const endIntensityNPerM = load.sourceEndIntensityNPerM[index];
    if (startIntensityNPerM === 0 && endIntensityNPerM === 0) return;
    output.push({
      kind: "member-distributed-load",
      sourceLoadId: load.sourceLoadId,
      sourceLoadCaseId: load.sourceLoadCaseId,
      memberName: load.targetMemberId,
      direction,
      startIntensityNPerM,
      endIntensityNPerM,
      startDistanceM: load.startRatio * length,
      endDistanceM: load.endRatio * length,
      caseName: load.sourceLoadCaseId,
    });
  });
}


function assertNonEmptyId(value: string, label: string, code: string): void {
  if (typeof value !== "string" || value.trim().length === 0) {
    throw new StructuralFrameAdapterError(code, label + " must have a non-empty stable ID");
  }
}

function assertFiniteVector(values: readonly number[], label: string, details: Readonly<Record<string, string | number>> = {}): void {
  if (values.length !== 3 || values.some(value => !Number.isFinite(value))) {
    throw new StructuralFrameAdapterError("PYNITE_INVALID_LOAD_VECTOR", label + " must contain exactly three finite SI components", details);
  }
}

function assertScaledVector(
  source: readonly number[],
  applied: readonly number[],
  factor: number,
  label: string,
  loadId: string,
): void {
  assertFiniteVector(source, label + " source", { loadId });
  assertFiniteVector(applied, label + " applied", { loadId });
  for (let index = 0; index < 3; index++) {
    const expectedRaw = source[index] * factor;
    const expected = Object.is(expectedRaw, -0) ? 0 : expectedRaw;
    const actual = applied[index];
    const tolerance = 1e-12 * Math.max(1, Math.abs(expected));
    if (!Number.isFinite(expected) || Math.abs(actual - expected) > tolerance) {
      throw new StructuralFrameAdapterError(
        "PYNITE_LOAD_FACTOR_MISMATCH",
        label + " applied components do not match the source components and selected combination factor",
        { loadId, component: index, factor },
      );
    }
  }
}

/**
 * Validates the public serializer boundary even when callers construct the
 * engine-neutral contract directly instead of using createStructuralFrameAdapterInput.
 * No malformed references or non-finite properties may reach a Python worker.
 */
function validatePyNitePlanInput(input: StructuralFrameAdapterInput): void {
  const nodeById = new Map<string, StructuralFrameAdapterInput["nodes"][number]>();
  for (const node of input.nodes) {
    if (!node || typeof node !== "object") {
      throw new StructuralFrameAdapterError("PYNITE_INVALID_NODE", "Every node entry must be an object");
    }
    assertNonEmptyId(node.id, "Node", "PYNITE_INVALID_NODE_ID");
    if (nodeById.has(node.id)) {
      throw new StructuralFrameAdapterError("PYNITE_DUPLICATE_NODE_ID", "Node IDs must be unique in a PyNite model plan", { nodeId: node.id });
    }
    if (!Array.isArray(node.positionM) || node.positionM.length !== 3 || node.positionM.some(value => !Number.isFinite(value))) {
      throw new StructuralFrameAdapterError("PYNITE_INVALID_NODE_COORDINATE", "Node coordinates must be finite SI metres", { nodeId: node.id });
    }
    nodeById.set(node.id, node);
  }

  const memberById = new Map<string, StructuralFrameAdapterInput["members"][number]>();
  const connectedNodeIds = new Set<string>();
  const connectionIds = new Set<string>();
  for (const member of input.members) {
    if (!member || typeof member !== "object") {
      throw new StructuralFrameAdapterError("PYNITE_INVALID_MEMBER", "Every PyNite member entry must be an object");
    }
    assertNonEmptyId(member.id, "Member", "PYNITE_INVALID_MEMBER_ID");
    if (memberById.has(member.id)) {
      throw new StructuralFrameAdapterError("PYNITE_DUPLICATE_MEMBER_ID", "Member IDs must be unique in a PyNite model plan", { memberId: member.id });
    }
    if (!nodeById.has(member.startNodeId) || !nodeById.has(member.endNodeId) || member.startNodeId === member.endNodeId) {
      throw new StructuralFrameAdapterError("PYNITE_MEMBER_NODE_MISSING", "Every member must reference two distinct existing nodes", { memberId: member.id });
    }
    if (member.kind !== "beam" && member.kind !== "column") {
      throw new StructuralFrameAdapterError("PYNITE_INVALID_MEMBER_KIND", "PyNite frame members must be beams or columns", { memberId: member.id });
    }
    for (const [end, connectionId] of [
      ["start", member.startConnectionId],
      ["end", member.endConnectionId],
    ] as const) {
      assertNonEmptyId(connectionId, end + " connection", "PYNITE_INVALID_CONNECTION_ID");
      if (connectionIds.has(connectionId)) {
        throw new StructuralFrameAdapterError(
          "PYNITE_DUPLICATE_CONNECTION_ID",
          "Every member end must retain a unique source connection ID",
          { memberId: member.id, connectionId, end },
        );
      }
      connectionIds.add(connectionId);
    }
    if (!["rigid", "pinned"].includes(member.startConnectionType) ||
        !["rigid", "pinned"].includes(member.endConnectionType)) {
      throw new StructuralFrameAdapterError("PYNITE_INVALID_CONNECTION_TYPE", "Only explicit rigid or pinned member-end connections are supported; semi-rigid joints require rotational spring stiffness", { memberId: member.id });
    }
    if (!member.material || typeof member.material !== "object") {
      throw new StructuralFrameAdapterError("PYNITE_INVALID_MATERIAL", "Every member must reference a material definition", { memberId: member.id });
    }
    if (!member.section || typeof member.section !== "object") {
      throw new StructuralFrameAdapterError("PYNITE_INVALID_SECTION", "Every member must reference a section definition", { memberId: member.id });
    }
    assertNonEmptyId(member.material.id, "Material", "PYNITE_INVALID_MATERIAL");
    assertNonEmptyId(member.section.id, "Section", "PYNITE_INVALID_SECTION");
    if (!Number.isFinite(member.localAxisRollRad)) {
      throw new StructuralFrameAdapterError("PYNITE_INVALID_MEMBER_ROLL", "Member roll must be finite radians", { memberId: member.id });
    }
    const releaseAxes = ["rx", "ry", "rz"] as const;
    for (const [end, connectionType, releases] of [
      ["start", member.startConnectionType, member.startReleases],
      ["end", member.endConnectionType, member.endReleases],
    ] as const) {
      if (!releases || typeof releases !== "object" ||
          releaseAxes.some(axis => typeof releases[axis] !== "boolean")) {
        throw new StructuralFrameAdapterError(
          "PYNITE_INVALID_MEMBER_RELEASE",
          "Both member ends must define boolean rx, ry and rz release flags",
          { memberId: member.id, end },
        );
      }
      if (connectionType === "pinned" && !releaseAxes.some(axis => releases[axis])) {
        throw new StructuralFrameAdapterError(
          "PYNITE_PINNED_RELEASES_REQUIRED",
          "A pinned connection label does not infer a release pattern; author at least one rotational rx/ry/rz release explicitly",
          { memberId: member.id, end },
        );
      }
    }
    const material = member.material;
    const shearModulusPa = material.elasticModulusPa / (2 * (1 + material.poissonRatio));
    const rhoNPerM3 = material.densityKgPerM3 * PYNITE_SI_STANDARD_GRAVITY_M_PER_S2;
    if (![material.elasticModulusPa, material.poissonRatio, material.densityKgPerM3, shearModulusPa, rhoNPerM3].every(Number.isFinite) ||
        material.elasticModulusPa <= 0 || material.poissonRatio <= -1 || material.poissonRatio >= 0.5 ||
        material.densityKgPerM3 <= 0 || shearModulusPa <= 0 ||
        [material.compressiveStrengthPa, material.tensileStrengthPa, material.yieldStrengthPa].some(value =>
          value !== null && value !== undefined && (!Number.isFinite(value) || value <= 0))) {
      throw new StructuralFrameAdapterError("PYNITE_INVALID_MATERIAL", "Material properties and optional strengths must be finite, positive SI values with a valid isotropic Poisson ratio", { materialId: material.id });
    }
    const section = member.section;
    if (![section.areaM2, section.inertiaYM4, section.inertiaZM4, section.torsionalConstantM4].every(Number.isFinite) ||
        section.areaM2 <= 0 || section.inertiaYM4 <= 0 || section.inertiaZM4 <= 0 || section.torsionalConstantM4 <= 0) {
      throw new StructuralFrameAdapterError("PYNITE_INVALID_SECTION", "Section area, both second moments and torsional constant must be finite positive SI values", { sectionId: section.id });
    }
    memberById.set(member.id, member);
    connectedNodeIds.add(member.startNodeId);
    connectedNodeIds.add(member.endNodeId);
  }
  const isolatedNodeIds = [...nodeById.keys()].filter(id => !connectedNodeIds.has(id)).sort(compareIds);
  if (isolatedNodeIds.length) {
    throw new StructuralFrameAdapterError("PYNITE_ISOLATED_NODE", "Every plan node must belong to at least one frame member", { nodeIds: isolatedNodeIds.join(",") });
  }

  const supportIds = new Set<string>();
  const supportedNodeIds = new Set<string>();
  for (const support of input.supports) {
    if (!support || typeof support !== "object") {
      throw new StructuralFrameAdapterError("PYNITE_INVALID_SUPPORT", "Every support entry must be an object");
    }
    assertNonEmptyId(support.id, "Support", "PYNITE_INVALID_SUPPORT");
    if (supportIds.has(support.id)) {
      throw new StructuralFrameAdapterError("PYNITE_DUPLICATE_SUPPORT_ID", "Support IDs must be unique", { supportId: support.id });
    }
    supportIds.add(support.id);
    if (!nodeById.has(support.nodeId)) {
      throw new StructuralFrameAdapterError("PYNITE_SUPPORT_NODE_MISSING", "Support references a node that is not in the model plan", { supportId: support.id, nodeId: support.nodeId });
    }
    if (!["fixed", "pinned", "roller", "custom"].includes(support.kind)) {
      throw new StructuralFrameAdapterError("PYNITE_INVALID_SUPPORT", "Support kind must be fixed, pinned, roller or custom", { supportId: support.id });
    }
    if (supportedNodeIds.has(support.nodeId)) {
      throw new StructuralFrameAdapterError("PYNITE_DUPLICATE_SUPPORT_NODE", "A node may have only one support definition; combine its restraints before serialization", { nodeId: support.nodeId });
    }
    supportedNodeIds.add(support.nodeId);
    if (!Array.isArray(support.restraintMask) || !Array.isArray(support.restrainedDofs) ||
        support.restraintMask.length !== 6 || support.restraintMask.some(value => typeof value !== "boolean") ||
        !support.restraintMask.some(Boolean)) {
      throw new StructuralFrameAdapterError("PYNITE_INVALID_SUPPORT_MASK", "Support must define six boolean global restraints and restrain at least one DOF", { supportId: support.id });
    }
    const expectedDofs = STRUCTURAL_FRAME_DOF_ORDER.filter((_, index) => support.restraintMask[index]);
    if (support.restrainedDofs.length !== expectedDofs.length ||
        expectedDofs.some((dof, index) => support.restrainedDofs[index] !== dof)) {
      throw new StructuralFrameAdapterError("PYNITE_SUPPORT_DOF_MISMATCH", "Support restrainedDofs must exactly match the six-entry restraint mask in canonical order", { supportId: support.id });
    }
  }

  assertNonEmptyId(input.analysis.id, "Analysis selection", "PYNITE_INVALID_ANALYSIS_SELECTION");
  if (input.analysis.kind !== "load-case" && input.analysis.kind !== "load-combination") {
    throw new StructuralFrameAdapterError("PYNITE_INVALID_ANALYSIS_SELECTION", "Analysis selection must be a load case or load combination");
  }
  if (!input.analysis.loadFactors.length) {
    throw new StructuralFrameAdapterError("PYNITE_INVALID_LOAD_COMBINATION", "At least one selected load-case factor is required");
  }
  const factors = new Map<string, number>();
  for (const item of input.analysis.loadFactors) {
    if (!item || typeof item !== "object") {
      throw new StructuralFrameAdapterError("PYNITE_INVALID_LOAD_COMBINATION", "Every load-case factor must be an object");
    }
    assertNonEmptyId(item.loadCaseId, "Load case", "PYNITE_INVALID_LOAD_COMBINATION");
    if (!Number.isFinite(item.factor) || item.factor === 0 || factors.has(item.loadCaseId)) {
      throw new StructuralFrameAdapterError("PYNITE_INVALID_LOAD_COMBINATION", "Selected load-case factors must be unique, finite and non-zero", { loadCaseId: item.loadCaseId });
    }
    factors.set(item.loadCaseId, item.factor);
  }
  if (input.analysis.kind === "load-case" &&
      (input.analysis.loadFactors.length !== 1 || input.analysis.loadFactors[0].loadCaseId !== input.analysis.id || input.analysis.loadFactors[0].factor !== 1)) {
    throw new StructuralFrameAdapterError("PYNITE_INVALID_LOAD_CASE_SELECTION", "A selected load case must contain exactly its own case with factor 1");
  }

  const loadIds = new Set<string>();
  for (const load of input.loads) {
    if (!load || typeof load !== "object" ||
        !["node-force", "node-moment", "member-point-force", "member-distributed-force"].includes(load.kind)) {
      throw new StructuralFrameAdapterError("PYNITE_INVALID_LOAD", "Every load entry must use a supported canonical load kind");
    }
    assertNonEmptyId(load.sourceLoadId, "Load", "PYNITE_INVALID_LOAD_ID");
    assertNonEmptyId(load.sourceLoadCaseId, "Load case", "PYNITE_INVALID_LOAD_ID");
    if (loadIds.has(load.sourceLoadId)) {
      throw new StructuralFrameAdapterError("PYNITE_DUPLICATE_LOAD_ID", "Load IDs must be unique in a selected analysis", { loadId: load.sourceLoadId });
    }
    loadIds.add(load.sourceLoadId);
    const selectedFactor = factors.get(load.sourceLoadCaseId);
    if (selectedFactor === undefined) {
      throw new StructuralFrameAdapterError("PYNITE_LOAD_CASE_NOT_SELECTED", "A load references a case absent from the selected analysis factors", { loadId: load.sourceLoadId, loadCaseId: load.sourceLoadCaseId });
    }
    if (!Number.isFinite(load.factorApplied) || load.factorApplied !== selectedFactor) {
      throw new StructuralFrameAdapterError("PYNITE_LOAD_FACTOR_MISMATCH", "Load factor provenance must exactly match its selected load-case factor", { loadId: load.sourceLoadId, loadCaseId: load.sourceLoadCaseId });
    }
    if (load.kind === "node-force" || load.kind === "node-moment") {
      if (!nodeById.has(load.targetNodeId)) {
        throw new StructuralFrameAdapterError("PYNITE_LOAD_TARGET_MISSING", "Nodal load references a node absent from the model plan", { loadId: load.sourceLoadId, nodeId: load.targetNodeId });
      }
      assertScaledVector(
        load.sourceComponents,
        load.kind === "node-force" ? load.appliedForceN : load.appliedMomentNm,
        selectedFactor,
        "Nodal load",
        load.sourceLoadId,
      );
      continue;
    }
    if (!memberById.has(load.targetMemberId)) {
      throw new StructuralFrameAdapterError("PYNITE_LOAD_TARGET_MISSING", "Member load references a member absent from the model plan", { loadId: load.sourceLoadId, memberId: load.targetMemberId });
    }
    if (load.kind === "member-point-force") {
      if (!Number.isFinite(load.positionRatio) || load.positionRatio < 0 || load.positionRatio > 1) {
        throw new StructuralFrameAdapterError("PYNITE_INVALID_MEMBER_LOAD_POSITION", "Member point-load position must be finite and within [0,1]", { loadId: load.sourceLoadId });
      }
      assertScaledVector(load.sourceComponents, load.appliedForceN, selectedFactor, "Member point load", load.sourceLoadId);
      continue;
    }
    if (!Number.isFinite(load.startRatio) || !Number.isFinite(load.endRatio) ||
        load.startRatio < 0 || load.endRatio > 1 || load.startRatio >= load.endRatio) {
      throw new StructuralFrameAdapterError("PYNITE_INVALID_MEMBER_LOAD_INTERVAL", "Distributed member-load interval must satisfy 0 <= start < end <= 1", { loadId: load.sourceLoadId });
    }
    assertScaledVector(load.sourceStartIntensityNPerM, load.appliedStartIntensityNPerM, selectedFactor, "Distributed load start", load.sourceLoadId);
    assertScaledVector(load.sourceEndIntensityNPerM, load.appliedEndIntensityNPerM, selectedFactor, "Distributed load end", load.sourceLoadId);
  }
}

/**
 * Builds a deterministic, SI PyNiteFEA 3.2.1 model-construction plan.
 * It maps the unscaled source loads to source load cases and applies authored
 * factors only through one PyNite load combination (never twice).
 */
export function createPyNiteFEA321ModelPlan(
  input: StructuralFrameAdapterInput,
): PyNiteFEA321ModelPlan {
  // Treat the public boundary as untrusted runtime data: JSON callers can
  // bypass TypeScript and must receive a stable adapter error, not a TypeError.
  if (!input || typeof input !== "object" ||
      !input.units || typeof input.units !== "object" || Array.isArray(input.units) ||
      !input.coordinateConvention || typeof input.coordinateConvention !== "object" ||
      !Array.isArray(input.coordinateConvention.nodeDofOrder) ||
      !Array.isArray(input.nodes) || !Array.isArray(input.members) ||
      !Array.isArray(input.supports) || !Array.isArray(input.loads) ||
      !input.analysis || typeof input.analysis !== "object" ||
      !Array.isArray(input.analysis.loadFactors)) {
    throw new StructuralFrameAdapterError(
      "PYNITE_INPUT_SHAPE_INVALID",
      "PyNite model-plan input must contain units, coordinate convention, node/member/support/load arrays and an analysis with load factors",
    );
  }

  const unitsMatch = Object.keys(input.units).length === Object.keys(STRUCTURAL_FRAME_ADAPTER_UNITS).length &&
    Object.entries(STRUCTURAL_FRAME_ADAPTER_UNITS).every(
      ([key, value]) => input.units[key as keyof typeof STRUCTURAL_FRAME_ADAPTER_UNITS] === value,
    );
  const convention = input.coordinateConvention;
  const coordinatesMatch = convention.globalX === "plan-x" &&
    convention.globalY === "elevation" &&
    convention.globalZ === "plan-z" &&
    convention.localAxes === STRUCTURAL_FRAME_LOCAL_AXIS_CONVENTION &&
    convention.nodeDofOrder.length === STRUCTURAL_FRAME_DOF_ORDER.length &&
    convention.nodeDofOrder.every((dof, index) => dof === STRUCTURAL_FRAME_DOF_ORDER[index]);
  if (input.contractVersion !== 1 || !unitsMatch || !coordinatesMatch) {
    throw new StructuralFrameAdapterError("PYNITE_INPUT_CONTRACT_UNSUPPORTED", "PyNite plan requires the complete canonical contract v1 SI unit and coordinate/DOF conventions");
  }
  if (input.nodes.length === 0 || input.members.length === 0) {
    throw new StructuralFrameAdapterError("PYNITE_EMPTY_FRAME", "PyNite plan requires at least one node and one frame member");
  }

  validatePyNitePlanInput(input);

  const nodes = [...input.nodes].sort((a, b) => compareIds(a.id, b.id));
  const nodeDefinitions = nodes.map(node => ({
    name: node.id,
    xM: node.positionM[0],
    yM: node.positionM[1],
    zM: node.positionM[2],
  }));
  const nodeById = new Map(nodes.map(node => [node.id, node]));

  const memberLengths = new Map<string, number>();
  const memberDefinitions = [...input.members].sort((a, b) => compareIds(a.id, b.id)).map(member => {
    const start = nodeById.get(member.startNodeId);
    const end = nodeById.get(member.endNodeId);
    if (!start || !end) {
      throw new StructuralFrameAdapterError("PYNITE_MEMBER_NODE_MISSING", "PyNite plan member references a missing canonical node", { memberId: member.id });
    }
    const lengthM = memberLength(input, member.id, member.startNodeId, member.endNodeId);
    memberLengths.set(member.id, lengthM);
    return {
      name: member.id,
      iNode: member.startNodeId,
      jNode: member.endNodeId,
      materialName: member.material.id,
      sectionName: member.section.id,
      lengthM,
      rotationDegrees: getPyNiteFEA321MemberRotationDegrees(
        start.positionM,
        end.positionM,
        member.localAxisRollRad,
        member.id,
      ),
      sourceKind: member.kind,
      sourceLocalAxisRollRad: member.localAxisRollRad,
      startConnection: {
        id: member.startConnectionId,
        type: member.startConnectionType,
        explicitReleases: { ...member.startReleases },
      },
      endConnection: {
        id: member.endConnectionId,
        type: member.endConnectionType,
        explicitReleases: { ...member.endReleases },
      },
    };
  });

  const sortedMembers = [...input.members].sort((a, b) => compareIds(a.id, b.id));
  const materialsById = new Map<string, StructuralFrameAdapterInput["members"][number]["material"]>();
  const sectionsById = new Map<string, StructuralFrameAdapterInput["members"][number]["section"]>();
  for (const member of sortedMembers) {
    const existingMaterial = materialsById.get(member.material.id);
    const materialSignature = (value: typeof member.material) => JSON.stringify([
      value.elasticModulusPa, value.poissonRatio, value.densityKgPerM3, value.source,
      value.compressiveStrengthPa, value.tensileStrengthPa, value.yieldStrengthPa,
    ]);
    if (existingMaterial && materialSignature(existingMaterial) !== materialSignature(member.material)) {
      throw new StructuralFrameAdapterError("PYNITE_CONFLICTING_MATERIAL_DEFINITION", "Members reference conflicting properties for the same material ID", { materialId: member.material.id });
    }
    materialsById.set(member.material.id, member.material);
    const existingSection = sectionsById.get(member.section.id);
    const sectionSignature = (value: typeof member.section) => JSON.stringify([
      value.areaM2, value.inertiaYM4, value.inertiaZM4, value.torsionalConstantM4, value.source,
    ]);
    if (existingSection && sectionSignature(existingSection) !== sectionSignature(member.section)) {
      throw new StructuralFrameAdapterError("PYNITE_CONFLICTING_SECTION_DEFINITION", "Members reference conflicting properties for the same section ID", { sectionId: member.section.id });
    }
    sectionsById.set(member.section.id, member.section);
  }
  const materials = [...materialsById.values()].sort((a, b) => compareIds(a.id, b.id)).map(material => {
    const shearModulusPa = material.elasticModulusPa / (2 * (1 + material.poissonRatio));
    // PyNite Material.rho is weight density (N/m^3), while the canonical
    // structural model stores mass density (kg/m^3).
    const rhoNPerM3 = material.densityKgPerM3 * PYNITE_SI_STANDARD_GRAVITY_M_PER_S2;
    if (![material.elasticModulusPa, material.poissonRatio, material.densityKgPerM3, shearModulusPa, rhoNPerM3].every(Number.isFinite) ||
        material.elasticModulusPa <= 0 || material.poissonRatio <= -1 || material.poissonRatio >= 0.5 ||
        material.densityKgPerM3 <= 0 || shearModulusPa <= 0 || rhoNPerM3 <= 0) {
      throw new StructuralFrameAdapterError("PYNITE_INVALID_MATERIAL", "PyNite isotropic material conversion requires finite E, density and Poisson ratio in the valid range", { materialId: material.id });
    }
    const definition: PyNiteMaterialDefinition = {
      name: material.id,
      elasticModulusPa: material.elasticModulusPa,
      shearModulusPa,
      poissonRatio: material.poissonRatio,
      densityKgPerM3: material.densityKgPerM3,
      rhoNPerM3,
      source: material.source,
    };
    if (material.compressiveStrengthPa !== null && material.compressiveStrengthPa !== undefined) {
      definition.compressiveStrengthPa = material.compressiveStrengthPa;
    }
    if (material.tensileStrengthPa !== null && material.tensileStrengthPa !== undefined) {
      definition.tensileStrengthPa = material.tensileStrengthPa;
    }
    if (material.yieldStrengthPa !== null && material.yieldStrengthPa !== undefined) {
      definition.yieldStrengthPa = material.yieldStrengthPa;
    }
    return definition;
  });

  const sections = [...sectionsById.values()].sort((a, b) => compareIds(a.id, b.id)).map(section => ({
    name: section.id,
    areaM2: section.areaM2,
    inertiaYM4: section.inertiaYM4,
    inertiaZM4: section.inertiaZM4,
    torsionalConstantM4: section.torsionalConstantM4,
    source: section.source,
  }));

  const supports = [...input.supports].sort((a, b) => compareIds(a.id, b.id)).map(support => ({
    supportId: support.id,
    sourceKind: support.kind,
    nodeName: support.nodeId,
    restraintMask: support.restraintMask,
  }));

  const releases = [...input.members].sort((a, b) => compareIds(a.id, b.id)).map(member => ({
    memberName: member.id,
    // Connection type is retained as semantic provenance only. PyNite receives
    // exactly the authored local rotational release mask; a pinned label must
    // never silently release an additional torsional or bending DOF.
    flags: [
      false, false, false,
      member.startReleases.rx,
      member.startReleases.ry,
      member.startReleases.rz,
      false, false, false,
      member.endReleases.rx,
      member.endReleases.ry,
      member.endReleases.rz,
    ] as const,
  }));

  const loads: PyNiteLoadOperation[] = [];
  [...input.loads]
    .sort((a, b) => compareIds(a.sourceLoadId, b.sourceLoadId) || compareIds(a.sourceLoadCaseId, b.sourceLoadCaseId))
    .forEach(load => appendLoadOperations(load, memberLengths, loads));

  const sortedFactors = [...input.analysis.loadFactors].sort((a, b) => compareIds(a.loadCaseId, b.loadCaseId));
  const factorIds = new Set<string>();
  if (sortedFactors.length === 0 || sortedFactors.some(item => {
    if (!item.loadCaseId.trim() || !Number.isFinite(item.factor) || item.factor === 0 || factorIds.has(item.loadCaseId)) return true;
    factorIds.add(item.loadCaseId);
    return false;
  })) {
    throw new StructuralFrameAdapterError("PYNITE_INVALID_LOAD_COMBINATION", "PyNite plan requires unique load-case IDs and finite non-zero authored factors");
  }
  const factors = Object.fromEntries(sortedFactors.map(item => [item.loadCaseId, item.factor]));

  return {
    solver: {
      id: "PyNiteFEA",
      version: PYNITE_FEA_VERSION,
      sourceRevision: PYNITE_FEA_SOURCE_REVISION,
      licenseExpression: PYNITE_FEA_LICENSE,
      sourceUrl: PYNITE_FEA_SOURCE_URL,
      execution: "not-executed",
    },
    sourceAnalysisSelection: {
      kind: input.analysis.kind,
      id: input.analysis.id,
    },
    units: "SI",
    nodes: nodeDefinitions,
    materials,
    sections,
    members: memberDefinitions,
    supports,
    releases,
    loads,
    loadCombination: {
      name: PYNITE_FEA_ANALYSIS_COMBINATION,
      factors,
    },
    analysis: {
      method: "FEModel3D.analyze_linear",
      log: false,
      checkStability: true,
      checkStatics: true,
      sparse: true,
    },
  };
}
