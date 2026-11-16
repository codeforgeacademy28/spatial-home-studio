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
export const PYNITE_FEA_SOURCE_REVISION = "cfd2cd75f4c8d7141f5cdff250d1362e67668393" as const;
export const PYNITE_FEA_LICENSE = "MIT" as const;
export const PYNITE_FEA_SOURCE_URL =
  "https://github.com/JWock82/Pynite/tree/cfd2cd75f4c8d7141f5cdff250d1362e67668393" as const;
export const PYNITE_FEA_ANALYSIS_COMBINATION = "__SHS_SELECTED_ANALYSIS__" as const;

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
  densityKgPerM3: number;
  yieldStrengthPa?: number;
}

export interface PyNiteSectionDefinition {
  name: string;
  areaM2: number;
  inertiaYM4: number;
  inertiaZM4: number;
  torsionalConstantM4: number;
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
}

export interface PyNiteSupportDefinition {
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

/**
 * Builds a deterministic, SI PyNiteFEA 3.2.1 model-construction plan.
 * It maps the unscaled source loads to source load cases and applies authored
 * factors only through one PyNite load combination (never twice).
 */
export function createPyNiteFEA321ModelPlan(
  input: StructuralFrameAdapterInput,
): PyNiteFEA321ModelPlan {
  const unitsMatch = Object.entries(STRUCTURAL_FRAME_ADAPTER_UNITS).every(
    ([key, value]) => input.units[key as keyof typeof STRUCTURAL_FRAME_ADAPTER_UNITS] === value,
  );
  const convention = input.coordinateConvention;
  const coordinatesMatch = convention.globalX === "plan-x" &&
    convention.globalY === "elevation" &&
    convention.globalZ === "plan-z" &&
    convention.localAxes === STRUCTURAL_FRAME_LOCAL_AXIS_CONVENTION &&
    convention.nodeDofOrder.every((dof, index) => dof === STRUCTURAL_FRAME_DOF_ORDER[index]);
  if (input.contractVersion !== 1 || !unitsMatch || !coordinatesMatch) {
    throw new StructuralFrameAdapterError("PYNITE_INPUT_CONTRACT_UNSUPPORTED", "PyNite plan requires the complete canonical contract v1 SI unit and coordinate/DOF conventions");
  }
  if (input.nodes.length === 0 || input.members.length === 0) {
    throw new StructuralFrameAdapterError("PYNITE_EMPTY_FRAME", "PyNite plan requires at least one node and one frame member");
  }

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
    if (![material.elasticModulusPa, material.poissonRatio, material.densityKgPerM3, shearModulusPa].every(Number.isFinite) ||
        material.elasticModulusPa <= 0 || material.poissonRatio <= -1 || material.poissonRatio >= 0.5 ||
        material.densityKgPerM3 <= 0 || shearModulusPa <= 0) {
      throw new StructuralFrameAdapterError("PYNITE_INVALID_MATERIAL", "PyNite isotropic material conversion requires finite E, density and Poisson ratio in the valid range", { materialId: material.id });
    }
    const definition: PyNiteMaterialDefinition = {
      name: material.id,
      elasticModulusPa: material.elasticModulusPa,
      shearModulusPa,
      poissonRatio: material.poissonRatio,
      densityKgPerM3: material.densityKgPerM3,
    };
    if (material.yieldStrengthPa !== null) {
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
  }));

  const supports = [...input.supports].sort((a, b) => compareIds(a.id, b.id)).map(support => ({
    nodeName: support.nodeId,
    restraintMask: support.restraintMask,
  }));

  const releases = [...input.members].sort((a, b) => compareIds(a.id, b.id)).map(member => ({
    memberName: member.id,
    flags: [
      false, false, false,
      member.startReleases.rx, member.startReleases.ry, member.startReleases.rz,
      false, false, false,
      member.endReleases.rx, member.endReleases.ry, member.endReleases.rz,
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
