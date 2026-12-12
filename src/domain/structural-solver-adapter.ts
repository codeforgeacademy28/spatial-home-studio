import type { FrameInputElement, StructuralFrameInput, Vector3 } from "./structural-frame-input";

/**
 * Adapter boundary for the Awatif 3.4.0 TypeScript reference solver.
 *
 * This module deliberately has no runtime dependency on Awatif. The exact upstream
 * functions are injected by the caller so the numerical engine can be pinned and
 * loaded separately after package/runtime provenance is resolved.
 */
export const AWATIF_SOURCE_COMMIT = "c962730396ba9cc61b09c588130251f24d9383c6";
export const AWATIF_SOURCE_VERSION = "3.4.0";

type AwatifVector6 = [number, number, number, number, number, number];
type AwatifRestraints = [boolean, boolean, boolean, boolean, boolean, boolean];
type AwatifReleaseTuple = [boolean, boolean, boolean, boolean];

export interface AwatifElementProperties {
  elasticity: number;
  area: number;
  momentInertiaZ: number;
  momentInertiaY: number;
  shearModulus: number;
  torsionalConstant: number;
}

export interface AwatifMemberEndForces {
  N: [number, number];
  Vy: [number, number];
  Vz: [number, number];
  Mx: [number, number];
  My: [number, number];
  Mz: [number, number];
}

export interface AwatifLinearFrameInput {
  /** Awatif convention: X=plan X, Y=-plan Z, Z=elevation; coordinates in m. */
  coordinateConvention: "awatif-X-planX-Y-negative-planZ-Z-elevation";
  /** Awatif solver force/moment units are kN and kN·m; geometry remains metres. */
  units: "kN-m";
  dofOrder: "ux,uy,uz,rx,ry,rz";
  nodes: number[][];
  elements: number[][];
  supports: Map<number, AwatifRestraints>;
  loads: Map<number, AwatifVector6>;
  releases: Map<number, AwatifReleaseTuple>;
  elementsProps: Map<number, AwatifElementProperties>;
  nodeIds: readonly string[];
  elementIds: readonly string[];
}

export interface AwatifAxisMap {
  /** Solver local Y and Z unit axes expressed in the project's local/global frame. */
  solverYInProject: Vector3;
  solverZInProject: Vector3;
  /** Which authored section axis aligns with each Awatif local axis. */
  solverYProjectAxis: "y" | "z";
  solverZProjectAxis: "y" | "z";
}

export interface AwatifAdapterContext {
  sourceFrame: StructuralFrameInput;
  selectedLoadsByNode: ReadonlyMap<string, AwatifVector6>;
  axisMaps: readonly AwatifAxisMap[];
}

export interface PreparedAwatifLinearStaticInput {
  input: AwatifLinearFrameInput;
  context: AwatifAdapterContext;
}

export interface StructuralSolverAdapterIssue {
  code: string;
  elementId: string;
  message: string;
}

export type AwatifPrepareResult =
  | { ok: true; prepared: PreparedAwatifLinearStaticInput; issues: readonly [] }
  | { ok: false; prepared: null; issues: readonly StructuralSolverAdapterIssue[] };

export interface AwatifLinearStaticEngine {
  getPositionsAndForces(
    nodes: number[][],
    elements: number[][],
    loads: Map<number, AwatifVector6>,
    supports: Map<number, AwatifRestraints>,
    elementsProps: Map<number, AwatifElementProperties>,
    releases?: Map<number, AwatifReleaseTuple>,
  ): { positions: number[]; internalForces: Map<number, AwatifMemberEndForces> };
  getReactions(
    nodes: number[][],
    elements: number[][],
    internalForces: Map<number, AwatifMemberEndForces>,
    loads: Map<number, AwatifVector6>,
    supports: Map<number, AwatifRestraints>,
  ): number[][];
}

export type StructuralAnalysisSelection =
  | { kind: "load-case"; id: string }
  | { kind: "load-combination"; id: string };

export interface StructuralSolverTolerance {
  forceAbsoluteN?: number;
  momentAbsoluteNm?: number;
  relative?: number;
  releaseMomentNm?: number;
}

export interface StructuralMemberEndAction {
  axialN: number;
  shearLocalYN: number;
  shearLocalZN: number;
  torsionNm: number;
  momentLocalYNm: number;
  momentLocalZNm: number;
}

export interface StructuralSolverNodeResult {
  id: string;
  displacementM: Vector3;
  /** Awatif's public result API returns translated positions, not nodal rotations. */
  rotationRad: null;
  reactionForceN: Vector3;
  reactionMomentNm: Vector3;
}

export interface StructuralSolverElementResult {
  id: string;
  start: StructuralMemberEndAction;
  end: StructuralMemberEndAction;
}

export interface StructuralEquilibriumCheck {
  appliedForceN: Vector3;
  reactionForceN: Vector3;
  residualForceN: Vector3;
  residualForceMagnitudeN: number;
  forceToleranceN: number;
  appliedMomentNmAboutOrigin: Vector3;
  reactionMomentNmAboutOrigin: Vector3;
  residualMomentNmAboutOrigin: Vector3;
  residualMomentMagnitudeNm: number;
  momentToleranceNm: number;
  forceWithinTolerance: boolean;
  momentWithinTolerance: boolean;
  withinTolerance: boolean;
}

export interface StructuralReleaseCheck {
  elementId: string;
  end: "start" | "end";
  axis: "ry" | "rz";
  residualMomentNm: number;
  toleranceNm: number;
  withinTolerance: boolean;
}

export interface AwatifMappedLinearStaticResult {
  status: "computed-unverified";
  solver: {
    name: "Awatif";
    sourceVersion: string;
    sourceCommit: string;
  };
  loadSelection: StructuralAnalysisSelection;
  nodes: readonly StructuralSolverNodeResult[];
  elements: readonly StructuralSolverElementResult[];
  equilibrium: StructuralEquilibriumCheck;
  releaseChecks: readonly StructuralReleaseCheck[];
  memberReleasesWithinTolerance: boolean;
  engineeringReviewRequired: true;
  safetyDetermination: "not-performed";
  warnings: readonly string[];
}

export type AwatifSolveResult =
  | { ok: true; result: AwatifMappedLinearStaticResult; issues: readonly [] }
  | { ok: false; result: null; issues: readonly StructuralSolverAdapterIssue[] };

const AXIS_TOLERANCE = 1e-8;
const LENGTH_TOLERANCE_M = 1e-6;
const N_TO_KN = 1e-3;
const KN_TO_N = 1e3;

const dot = (a: Vector3, b: Vector3): number =>
  a[0] * b[0] + a[1] * b[1] + a[2] * b[2];

const cross = (a: Vector3, b: Vector3): Vector3 => [
  a[1] * b[2] - a[2] * b[1],
  a[2] * b[0] - a[0] * b[2],
  a[0] * b[1] - a[1] * b[0],
];

const magnitude = (value: Vector3): number => Math.hypot(value[0], value[1], value[2]);

const addVector = (target: number[], value: readonly number[]): void => {
  for (let index = 0; index < 3; index++) target[index] += value[index];
};

const finiteVector = (value: readonly number[]): boolean =>
  value.length === 3 && value.every(Number.isFinite);

function canonicalZero(value: number): number {
  return value === 0 ? 0 : value;
}

function toAwatifPosition(positionM: Vector3): [number, number, number] {
  return [canonicalZero(positionM[0]), canonicalZero(-positionM[2]), canonicalZero(positionM[1])];
}

function toProjectVector(vector: readonly number[]): Vector3 {
  return [canonicalZero(vector[0]), canonicalZero(vector[2]), canonicalZero(-vector[1])];
}

function sortedIssues(issues: StructuralSolverAdapterIssue[]): StructuralSolverAdapterIssue[] {
  return issues.sort((a, b) =>
    a.code.localeCompare(b.code) ||
    a.elementId.localeCompare(b.elementId) ||
    a.message.localeCompare(b.message),
  );
}

/**
 * Reproduces the orientation basis used by Awatif's getTransformationMatrix,
 * then expresses its axes back in Spatial Home Studio's X/elevation/plan-Z frame.
 * Awatif's solver treats global Z as vertical and has a special exact-vertical case.
 */
function awatifAxesInProject(start: Vector3, end: Vector3): {
  x: Vector3;
  y: Vector3;
  z: Vector3;
} | null {
  const a = toAwatifPosition(start);
  const b = toAwatifPosition(end);
  const dx = b[0] - a[0];
  const dy = b[1] - a[1];
  const dz = b[2] - a[2];
  const length = Math.hypot(dx, dy, dz);
  if (!Number.isFinite(length) || length <= 1e-10) return null;

  const l = dx / length;
  const m = dy / length;
  const n = dz / length;
  const horizontal = Math.sqrt(l * l + m * m);

  let localX: Vector3;
  let localY: Vector3;
  let localZ: Vector3;

  if (n === 1) {
    localX = [0, 0, 1];
    localY = [0, 1, 0];
    localZ = [-1, 0, 0];
  } else if (n === -1) {
    localX = [0, 0, -1];
    localY = [0, 1, 0];
    localZ = [1, 0, 0];
  } else {
    if (!Number.isFinite(horizontal) || horizontal <= 1e-10) return null;
    localX = [l, m, n];
    localY = [-m / horizontal, l / horizontal, 0];
    localZ = [
      (-l * n) / horizontal,
      (-m * n) / horizontal,
      horizontal,
    ];
  }

  return {
    x: toProjectVector(localX),
    y: toProjectVector(localY),
    z: toProjectVector(localZ),
  };
}

function mapAxisConvention(
  element: FrameInputElement,
  start: Vector3,
  end: Vector3,
): AwatifAxisMap | null {
  const solverAxes = awatifAxesInProject(start, end);
  if (!solverAxes) return null;

  const authored = element.localAxes;
  if (Math.abs(dot(authored.x, solverAxes.x) - 1) > AXIS_TOLERANCE) return null;

  const authoredYOnSolverY = dot(authored.y, solverAxes.y);
  const authoredYOnSolverZ = dot(authored.y, solverAxes.z);
  const authoredZOnSolverY = dot(authored.z, solverAxes.y);
  const authoredZOnSolverZ = dot(authored.z, solverAxes.z);

  const direct =
    Math.abs(Math.abs(authoredYOnSolverY) - 1) <= AXIS_TOLERANCE &&
    Math.abs(authoredYOnSolverZ) <= AXIS_TOLERANCE &&
    Math.abs(authoredZOnSolverY) <= AXIS_TOLERANCE &&
    Math.abs(Math.abs(authoredZOnSolverZ) - 1) <= AXIS_TOLERANCE;

  const swapped =
    Math.abs(authoredYOnSolverY) <= AXIS_TOLERANCE &&
    Math.abs(Math.abs(authoredYOnSolverZ) - 1) <= AXIS_TOLERANCE &&
    Math.abs(Math.abs(authoredZOnSolverY) - 1) <= AXIS_TOLERANCE &&
    Math.abs(authoredZOnSolverZ) <= AXIS_TOLERANCE;

  if (!direct && !swapped) return null;

  return {
    solverYInProject: solverAxes.y,
    solverZInProject: solverAxes.z,
    solverYProjectAxis: Math.abs(authoredYOnSolverY) > 0.5 ? "y" : "z",
    solverZProjectAxis: Math.abs(authoredZOnSolverY) > 0.5 ? "y" : "z",
  };
}

function releaseForProjectAxis(
  element: FrameInputElement,
  end: "start" | "end",
  axis: "y" | "z",
): boolean {
  const releases = end === "start" ? element.startEndReleases : element.endEndReleases;
  return axis === "y" ? releases.ry : releases.rz;
}

function selectedCaseFactors(
  frame: StructuralFrameInput,
  selection: StructuralAnalysisSelection,
  add: (code: string, elementId: string, message: string) => void,
): Array<{ loadCaseId: string; factor: number }> {
  if (selection.kind === "load-case") {
    if (!frame.loadCases.some(loadCase => loadCase.id === selection.id)) {
      add("UNKNOWN_LOAD_CASE", selection.id, "The selected load case does not exist in the frame input.");
      return [];
    }
    return [{ loadCaseId: selection.id, factor: 1 }];
  }

  const combination = frame.loadCombinations.find(item => item.id === selection.id);
  if (!combination) {
    add("UNKNOWN_LOAD_COMBINATION", selection.id, "The selected load combination does not exist in the frame input.");
    return [];
  }

  const seen = new Set<string>();
  const factors = [...combination.factors].sort((a, b) => a.loadCaseId.localeCompare(b.loadCaseId));
  for (const factor of factors) {
    if (seen.has(factor.loadCaseId)) {
      add("DUPLICATE_COMBINATION_FACTOR", combination.id, "A load case may appear only once in a combination.");
    }
    seen.add(factor.loadCaseId);
    if (!Number.isFinite(factor.factor) || factor.factor === 0) {
      add("INVALID_COMBINATION_FACTOR", combination.id, "Combination factors must be finite and non-zero.");
    }
    if (!frame.loadCases.some(loadCase => loadCase.id === factor.loadCaseId)) {
      add("UNKNOWN_COMBINATION_CASE", combination.id, "The combination references a missing load case.");
    }
  }
  return factors;
}

/**
 * Build an explicit Awatif request for a single authored load case or combination.
 * Unsupported semantics fail closed; this function never runs a solver.
 */
export function buildAwatifLinearStaticInput(
  frame: StructuralFrameInput,
  selection: StructuralAnalysisSelection,
): AwatifPrepareResult {
  const issues: StructuralSolverAdapterIssue[] = [];
  const add = (code: string, elementId: string, message: string) =>
    issues.push({ code, elementId, message });

  if (frame.coordinateConvention !== "global-X-planX-Y-elevation-Z-planZ" || frame.units !== "SI") {
    add("UNSUPPORTED_FRAME_CONVENTION", "", "The adapter requires the canonical SI X/plan-X, Y/elevation, Z/plan-Z frame input.");
  }
  if (frame.nodes.length === 0) add("EMPTY_FRAME_MODEL", "", "At least one connected frame node is required.");
  if (frame.elements.length === 0) add("EMPTY_FRAME_MODEL", "", "At least one beam or column element is required.");

  const nodes = [...frame.nodes].sort((a, b) => a.id.localeCompare(b.id));
  const elements = [...frame.elements].sort((a, b) => a.id.localeCompare(b.id));
  const nodeIds = nodes.map(node => node.id);
  const elementIds = elements.map(element => element.id);
  const nodeIndex = new Map(nodeIds.map((id, index) => [id, index]));
  const nodeById = new Map(nodes.map(node => [node.id, node]));
  const seenNodeIds = new Set<string>();
  for (const node of nodes) {
    if (seenNodeIds.has(node.id)) add("DUPLICATE_NODE_ID", node.id, "Node IDs must be unique.");
    seenNodeIds.add(node.id);
    if (!finiteVector(node.positionM)) add("INVALID_NODE_COORDINATES", node.id, "Node coordinates must be finite SI metres.");
  }
  const seenElementIds = new Set<string>();
  for (const element of elements) {
    if (seenElementIds.has(element.id)) add("DUPLICATE_ELEMENT_ID", element.id, "Element IDs must be unique.");
    seenElementIds.add(element.id);
  }

  const factors = selectedCaseFactors(frame, selection, add);
  const loadCaseById = new Map(frame.loadCases.map(loadCase => [loadCase.id, loadCase]));
  const selectedLoadsByNode = new Map<string, AwatifVector6>();

  for (const { loadCaseId, factor } of factors) {
    const loadCase = loadCaseById.get(loadCaseId);
    if (!loadCase) continue;
    for (const load of [...loadCase.memberLoads].sort((a, b) => a.id.localeCompare(b.id))) {
      add("UNSUPPORTED_DISTRIBUTED_MEMBER_LOAD", load.id,
        "Awatif's public nodal solver path does not accept member loads; distributed loads are rejected rather than lumped approximately.");
    }
    for (const load of [...loadCase.nodalLoads].sort((a, b) => a.id.localeCompare(b.id))) {
      if (load.targetKind !== "node" || !nodeIndex.has(load.targetId)) {
        add("UNRESOLVED_FRAME_LOAD_NODE", load.id, "Nodal actions must target a node in the analysed frame.");
        continue;
      }
      if (load.kind !== "point-force" && load.kind !== "moment") {
        add("UNSUPPORTED_NODAL_LOAD_KIND", load.id, "Only explicit nodal point forces and nodal moments are supported.");
        continue;
      }
      if (!finiteVector(load.components)) {
        add("INVALID_NODAL_LOAD", load.id, "Nodal load components must be finite SI values.");
        continue;
      }
      const current: AwatifVector6 = selectedLoadsByNode.get(load.targetId) ?? [0, 0, 0, 0, 0, 0];
      const c = load.components;
      const contribution: AwatifVector6 = load.kind === "point-force"
        ? [c[0] * factor, c[1] * factor, c[2] * factor, 0, 0, 0]
        : [0, 0, 0, c[0] * factor, c[1] * factor, c[2] * factor];
      for (let index = 0; index < 6; index++) current[index] += contribution[index];
      selectedLoadsByNode.set(load.targetId, current);
    }
  }

  const solverNodes = nodes.map(node => toAwatifPosition(node.positionM));
  const solverElements: number[][] = [];
  const supports = new Map<number, AwatifRestraints>();
  const loads = new Map<number, AwatifVector6>();
  const releases = new Map<number, AwatifReleaseTuple>();
  const elementsProps = new Map<number, AwatifElementProperties>();
  const axisMaps: AwatifAxisMap[] = [];

  for (const node of nodes) {
    const index = nodeIndex.get(node.id)!;
    if (node.restraints) {
      const r = node.restraints;
      supports.set(index, [r.ux, r.uz, r.uy, r.rx, r.rz, r.ry]);
    }
    const selected = selectedLoadsByNode.get(node.id);
    if (selected) {
      loads.set(index, [
        canonicalZero(selected[0] * N_TO_KN),
        canonicalZero(-selected[2] * N_TO_KN),
        canonicalZero(selected[1] * N_TO_KN),
        canonicalZero(selected[3] * N_TO_KN),
        canonicalZero(-selected[5] * N_TO_KN),
        canonicalZero(selected[4] * N_TO_KN),
      ]);
    }
  }

  for (let index = 0; index < elements.length; index++) {
    const element = elements[index];
    const startIndex = nodeIndex.get(element.startNodeId);
    const endIndex = nodeIndex.get(element.endNodeId);
    if (startIndex === undefined || endIndex === undefined) {
      add("UNRESOLVED_ELEMENT_NODE", element.id, "Every element end must reference an explicit frame node.");
      continue;
    }
    const startNode = nodeById.get(element.startNodeId)!;
    const endNode = nodeById.get(element.endNodeId)!;
    const calculatedLength = Math.hypot(
      endNode.positionM[0] - startNode.positionM[0],
      endNode.positionM[1] - startNode.positionM[1],
      endNode.positionM[2] - startNode.positionM[2],
    );
    if (!Number.isFinite(calculatedLength) || calculatedLength <= 1e-10 ||
        Math.abs(calculatedLength - element.lengthM) > LENGTH_TOLERANCE_M) {
      add("INVALID_ELEMENT_LENGTH", element.id, "Element length must be finite, non-zero and consistent with its explicit end nodes.");
      continue;
    }

    const axisMap = mapAxisConvention(element, startNode.positionM, endNode.positionM);
    if (!axisMap) {
      add("UNSUPPORTED_LOCAL_AXIS_ORIENTATION", element.id,
        "Awatif's geometry-derived local axes do not match this member's authored local Y/Z axes; arbitrary roll is rejected.");
      continue;
    }
    axisMaps[index] = axisMap;

    const material = element.material;
    const section = element.section;
    const properties = [
      material.elasticModulusPa,
      material.densityKgPerM3,
      section.areaM2,
      section.inertiaYM4,
      section.inertiaZM4,
      section.torsionalConstantM4,
    ];
    if (!properties.every(value => Number.isFinite(value) && value > 0) ||
        !Number.isFinite(material.poissonRatio) ||
        material.poissonRatio <= -1 || material.poissonRatio >= 0.5) {
      add("INVALID_MATERIAL_OR_SECTION", element.id,
        "Awatif requires positive finite E, density, A, Iy, Iz and J plus a valid Poisson ratio.");
      continue;
    }

    if (element.startEndReleases.rx || element.endEndReleases.rx) {
      add("UNSUPPORTED_TORSIONAL_RELEASE", element.id,
        "Awatif exposes only local My/Mz releases; torsional rx releases cannot be represented.");
      continue;
    }

    const solverIy = axisMap.solverYProjectAxis === "y" ? section.inertiaYM4 : section.inertiaZM4;
    const solverIz = axisMap.solverZProjectAxis === "y" ? section.inertiaYM4 : section.inertiaZM4;
    const shearModulusPa = material.elasticModulusPa / (2 * (1 + material.poissonRatio));
    elementsProps.set(index, {
      elasticity: material.elasticModulusPa * N_TO_KN,
      area: section.areaM2,
      momentInertiaY: solverIy,
      momentInertiaZ: solverIz,
      shearModulus: shearModulusPa * N_TO_KN,
      torsionalConstant: section.torsionalConstantM4,
    });

    const release: AwatifReleaseTuple = [
      releaseForProjectAxis(element, "start", axisMap.solverYProjectAxis),
      releaseForProjectAxis(element, "start", axisMap.solverZProjectAxis),
      releaseForProjectAxis(element, "end", axisMap.solverYProjectAxis),
      releaseForProjectAxis(element, "end", axisMap.solverZProjectAxis),
    ];
    if (release.some(Boolean)) releases.set(index, release);
    solverElements.push([startIndex, endIndex]);
  }

  if (issues.length > 0) {
    return { ok: false, prepared: null, issues: sortedIssues(issues) };
  }

  const input: AwatifLinearFrameInput = {
    coordinateConvention: "awatif-X-planX-Y-negative-planZ-Z-elevation",
    units: "kN-m",
    dofOrder: "ux,uy,uz,rx,ry,rz",
    nodes: solverNodes,
    elements: solverElements,
    supports,
    loads,
    releases,
    elementsProps,
    nodeIds,
    elementIds,
  };
  return {
    ok: true,
    prepared: {
      input,
      context: { sourceFrame: frame, selectedLoadsByNode, axisMaps },
    },
    issues: [],
  };
}

function invalidOutput(message: string): AwatifSolveResult {
  return {
    ok: false,
    result: null,
    issues: [{ code: "INVALID_SOLVER_OUTPUT", elementId: "", message }],
  };
}

function localActionInProjectAxes(
  projectAxis: Vector3,
  solverY: Vector3,
  solverZ: Vector3,
  valueY: number,
  valueZ: number,
): number {
  return dot(projectAxis, solverY) * valueY + dot(projectAxis, solverZ) * valueZ;
}

function calculateEquilibrium(
  prepared: PreparedAwatifLinearStaticInput,
  nodes: readonly StructuralSolverNodeResult[],
  tolerance: Required<StructuralSolverTolerance>,
): StructuralEquilibriumCheck {
  const sourceNodes = new Map(prepared.context.sourceFrame.nodes.map(node => [node.id, node]));
  const appliedForce: number[] = [0, 0, 0];
  const appliedMoment: number[] = [0, 0, 0];
  const reactionForce: number[] = [0, 0, 0];
  const reactionMoment: number[] = [0, 0, 0];
  let forceScale = 0;
  let momentScale = 0;

  for (const [nodeId, load] of prepared.context.selectedLoadsByNode) {
    const node = sourceNodes.get(nodeId);
    if (!node) continue;
    const force: Vector3 = [load[0], load[1], load[2]];
    const moment: Vector3 = [load[3], load[4], load[5]];
    addVector(appliedForce, force);
    const contribution = cross(node.positionM, force);
    addVector(appliedMoment, [contribution[0] + moment[0], contribution[1] + moment[1], contribution[2] + moment[2]]);
    forceScale += magnitude(force);
    momentScale += magnitude(contribution) + magnitude(moment);
  }

  for (const nodeResult of nodes) {
    const source = sourceNodes.get(nodeResult.id);
    if (!source) continue;
    addVector(reactionForce, nodeResult.reactionForceN);
    const contribution = cross(source.positionM, nodeResult.reactionForceN);
    addVector(reactionMoment, [
      contribution[0] + nodeResult.reactionMomentNm[0],
      contribution[1] + nodeResult.reactionMomentNm[1],
      contribution[2] + nodeResult.reactionMomentNm[2],
    ]);
    forceScale += magnitude(nodeResult.reactionForceN);
    momentScale += magnitude(contribution) + magnitude(nodeResult.reactionMomentNm);
  }

  const residualForce: Vector3 = [
    appliedForce[0] + reactionForce[0],
    appliedForce[1] + reactionForce[1],
    appliedForce[2] + reactionForce[2],
  ];
  const residualMoment: Vector3 = [
    appliedMoment[0] + reactionMoment[0],
    appliedMoment[1] + reactionMoment[1],
    appliedMoment[2] + reactionMoment[2],
  ];
  const residualForceMagnitudeN = magnitude(residualForce);
  const residualMomentMagnitudeNm = magnitude(residualMoment);
  const forceToleranceN = tolerance.forceAbsoluteN + tolerance.relative * Math.max(1, forceScale);
  const momentToleranceNm = tolerance.momentAbsoluteNm + tolerance.relative * Math.max(1, momentScale);
  const forceWithinTolerance = residualForceMagnitudeN <= forceToleranceN;
  const momentWithinTolerance = residualMomentMagnitudeNm <= momentToleranceNm;

  return {
    appliedForceN: appliedForce as unknown as Vector3,
    reactionForceN: reactionForce as unknown as Vector3,
    residualForceN: residualForce,
    residualForceMagnitudeN,
    forceToleranceN,
    appliedMomentNmAboutOrigin: appliedMoment as unknown as Vector3,
    reactionMomentNmAboutOrigin: reactionMoment as unknown as Vector3,
    residualMomentNmAboutOrigin: residualMoment,
    residualMomentMagnitudeNm,
    momentToleranceNm,
    forceWithinTolerance,
    momentWithinTolerance,
    withinTolerance: forceWithinTolerance && momentWithinTolerance,
  };
}

function effectiveTolerance(tolerance: StructuralSolverTolerance = {}): Required<StructuralSolverTolerance> | null {
  const result = {
    forceAbsoluteN: tolerance.forceAbsoluteN ?? 1e-3,
    momentAbsoluteNm: tolerance.momentAbsoluteNm ?? 1e-3,
    relative: tolerance.relative ?? 1e-8,
    releaseMomentNm: tolerance.releaseMomentNm ?? 1e-3,
  };
  return Object.values(result).every(value => Number.isFinite(value) && value >= 0) ? result : null;
}

/** Map Awatif's absolute positions, reactions and local member actions back to SI. */
export function mapAwatifLinearStaticResults(
  prepared: PreparedAwatifLinearStaticInput,
  positions: readonly number[],
  internalForces: ReadonlyMap<number, AwatifMemberEndForces>,
  reactions: readonly (readonly number[])[],
  selection: StructuralAnalysisSelection,
  requestedTolerance: StructuralSolverTolerance = {},
): AwatifSolveResult {
  const tolerance = effectiveTolerance(requestedTolerance);
  if (!tolerance) {
    return {
      ok: false,
      result: null,
      issues: [{ code: "INVALID_TOLERANCE", elementId: "", message: "Solver verification tolerances must be finite and non-negative." }],
    };
  }

  const { input, context } = prepared;
  if (positions.length !== input.nodes.length * 3 || !positions.every(Number.isFinite)) {
    return invalidOutput("Awatif returned a non-finite or incorrectly sized positions vector.");
  }
  if (reactions.length !== input.nodes.length || reactions.some(value => value.length !== 6 || !value.every(Number.isFinite))) {
    return invalidOutput("Awatif returned a non-finite or incorrectly sized reaction vector.");
  }

  const nodes: StructuralSolverNodeResult[] = input.nodeIds.map((id, index) => {
    const original = input.nodes[index];
    const dx = positions[index * 3] - original[0];
    const dy = positions[index * 3 + 1] - original[1];
    const dz = positions[index * 3 + 2] - original[2];
    const displacementM = toProjectVector([dx, dy, dz]);
    const rawReaction = reactions[index];
    const reactionForceN = toProjectVector(rawReaction.slice(0, 3)).map(value => value * KN_TO_N) as unknown as Vector3;
    const reactionMomentNm = toProjectVector(rawReaction.slice(3, 6)).map(value => value * KN_TO_N) as unknown as Vector3;
    return { id, displacementM, rotationRad: null, reactionForceN, reactionMomentNm };
  });

  const sourceElements = [...context.sourceFrame.elements].sort((a, b) => a.id.localeCompare(b.id));
  const elements: StructuralSolverElementResult[] = [];
  const releaseChecks: StructuralReleaseCheck[] = [];

  for (let index = 0; index < input.elementIds.length; index++) {
    const raw = internalForces.get(index);
    if (!raw) return invalidOutput("Awatif did not return internal actions for every analysed element.");
    const rawFields = [raw.N, raw.Vy, raw.Vz, raw.Mx, raw.My, raw.Mz];
    if (rawFields.some(field => field.length !== 2 || !field.every(Number.isFinite))) {
      return invalidOutput("Awatif returned non-finite or incorrectly sized member-end actions.");
    }

    const sourceElement = sourceElements[index];
    const axes = context.axisMaps[index];
    if (!sourceElement || !axes) return invalidOutput("Adapter result mapping lost its deterministic element identity or local-axis mapping.");

    const makeEnd = (endIndex: 0 | 1): StructuralMemberEndAction => ({
      axialN: raw.N[endIndex] * KN_TO_N,
      shearLocalYN: localActionInProjectAxes(sourceElement.localAxes.y, axes.solverYInProject, axes.solverZInProject, raw.Vy[endIndex], raw.Vz[endIndex]) * KN_TO_N,
      shearLocalZN: localActionInProjectAxes(sourceElement.localAxes.z, axes.solverYInProject, axes.solverZInProject, raw.Vy[endIndex], raw.Vz[endIndex]) * KN_TO_N,
      torsionNm: raw.Mx[endIndex] * KN_TO_N,
      momentLocalYNm: localActionInProjectAxes(sourceElement.localAxes.y, axes.solverYInProject, axes.solverZInProject, raw.My[endIndex], raw.Mz[endIndex]) * KN_TO_N,
      momentLocalZNm: localActionInProjectAxes(sourceElement.localAxes.z, axes.solverYInProject, axes.solverZInProject, raw.My[endIndex], raw.Mz[endIndex]) * KN_TO_N,
    });

    const start = makeEnd(0);
    const end = makeEnd(1);
    elements.push({ id: sourceElement.id, start, end });

    for (const endName of ["start", "end"] as const) {
      const authoredReleases = endName === "start" ? sourceElement.startEndReleases : sourceElement.endEndReleases;
      for (const axis of ["ry", "rz"] as const) {
        if (!authoredReleases[axis]) continue;
        const action = endName === "start" ? start : end;
        const residualMomentNm = axis === "ry" ? action.momentLocalYNm : action.momentLocalZNm;
        releaseChecks.push({
          elementId: sourceElement.id,
          end: endName,
          axis,
          residualMomentNm,
          toleranceNm: tolerance.releaseMomentNm,
          withinTolerance: Math.abs(residualMomentNm) <= tolerance.releaseMomentNm,
        });
      }
    }
  }

  const equilibrium = calculateEquilibrium(prepared, nodes, tolerance);
  const memberReleasesWithinTolerance = releaseChecks.every(check => check.withinTolerance);
  return {
    ok: true,
    issues: [],
    result: {
      status: "computed-unverified",
      solver: { name: "Awatif", sourceVersion: AWATIF_SOURCE_VERSION, sourceCommit: AWATIF_SOURCE_COMMIT },
      loadSelection: selection,
      nodes,
      elements,
      equilibrium,
      releaseChecks,
      memberReleasesWithinTolerance,
      engineeringReviewRequired: true,
      safetyDetermination: "not-performed",
      warnings: [
        ...context.sourceFrame.warnings,
        "Linear-static frame output is unverified. Equilibrium and release checks are diagnostics, not proof of stability, capacity, code compliance or structural adequacy.",
        "Nodal rotations are not exposed by the selected Awatif TypeScript result API and are returned as unavailable.",
      ],
    },
  };
}

/**
 * Execute an injected Awatif-compatible engine and validate every returned quantity.
 * The caller is responsible for supplying the exact pinned upstream implementation.
 */
export function solveWithAwatifLinearStatic(
  frame: StructuralFrameInput,
  selection: StructuralAnalysisSelection,
  engine: AwatifLinearStaticEngine,
  requestedTolerance: StructuralSolverTolerance = {},
): AwatifSolveResult {
  const preparedResult = buildAwatifLinearStaticInput(frame, selection);
  if (!preparedResult.ok) {
    return { ok: false, result: null, issues: preparedResult.issues };
  }
  if (!effectiveTolerance(requestedTolerance)) {
    return {
      ok: false,
      result: null,
      issues: [{ code: "INVALID_TOLERANCE", elementId: "", message: "Solver verification tolerances must be finite and non-negative." }],
    };
  }

  const prepared = preparedResult.prepared;
  const input = prepared.input;
  try {
    const solved = engine.getPositionsAndForces(
      input.nodes,
      input.elements,
      input.loads,
      input.supports,
      input.elementsProps,
      input.releases,
    );
    const reactions = engine.getReactions(
      input.nodes,
      input.elements,
      solved.internalForces,
      input.loads,
      input.supports,
    );
    return mapAwatifLinearStaticResults(
      prepared,
      solved.positions,
      solved.internalForces,
      reactions,
      selection,
      requestedTolerance,
    );
  } catch {
    return {
      ok: false,
      result: null,
      issues: [{
        code: "SOLVER_EXECUTION_FAILED",
        elementId: "",
        message: "Awatif linear-static execution failed. No solver results were accepted or substituted.",
      }],
    };
  }
}
