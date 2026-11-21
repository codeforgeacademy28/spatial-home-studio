import type { StructuralLoadCase, StructuralModel, StructuralSupportRestraints } from "./structural-model";

export interface RigidBodyStabilityAssessment {
  /** Rank of the support constraint matrix for the six global rigid-body modes. */
  constraintRank: number;
  rigidBodyModeCount: number;
  status: "globally-restrained" | "global-rigid-body-motion" | "indeterminate";
  usedSupportIds: readonly string[];
  ignoredSupportIds: readonly string[];
  scope: "global-rigid-body-modes-only";
  warning: string;
}

export interface NodalActionResultant {
  loadCaseId: string;
  resultantForceN: readonly [number, number, number];
  resultantMomentNmAboutOrigin: readonly [number, number, number];
  forceResidualMagnitudeN: number;
  momentResidualMagnitudeNm: number;
  forceResultantWithinTolerance: boolean;
  momentResultantWithinTolerance: boolean;
  complete: boolean;
  zeroResultantWithinTolerance: boolean;
  unsupportedLoadIds: readonly string[];
  unresolvedNodeLoadIds: readonly string[];
  scope: "authored-nodal-actions-only";
  warning: string;
}

type Vector3 = readonly [number, number, number];

function finiteVector(value: Vector3): boolean {
  return value.length === 3 && value.every(Number.isFinite);
}

function cross(a: Vector3, b: Vector3): [number, number, number] {
  return [
    a[1] * b[2] - a[2] * b[1],
    a[2] * b[0] - a[0] * b[2],
    a[0] * b[1] - a[1] * b[0],
  ];
}

function restraintRow(
  restraint: keyof StructuralSupportRestraints,
  position: Vector3,
): number[] {
  const [x, y, z] = position;
  switch (restraint) {
    case "ux": return [1, 0, 0, 0, z, -y];
    case "uy": return [0, 1, 0, -z, 0, x];
    case "uz": return [0, 0, 1, y, -x, 0];
    case "rx": return [0, 0, 0, 1, 0, 0];
    case "ry": return [0, 0, 0, 0, 1, 0];
    case "rz": return [0, 0, 0, 0, 0, 1];
  }
}

/** Numerical row rank of a six-column matrix using scaled partial pivoting. */
function matrixRank(rows: readonly number[][], relativeTolerance = 1e-10): number {
  const matrix = rows.map(row => {
    const scale = Math.max(...row.map(Math.abs));
    return scale > 0 ? row.map(value => value / scale) : [...row];
  });
  let pivotRow = 0;
  for (let column = 0; column < 6 && pivotRow < matrix.length; column++) {
    let best = pivotRow;
    for (let row = pivotRow + 1; row < matrix.length; row++) {
      if (Math.abs(matrix[row][column]) > Math.abs(matrix[best][column])) best = row;
    }
    if (Math.abs(matrix[best][column]) <= relativeTolerance) continue;
    [matrix[pivotRow], matrix[best]] = [matrix[best], matrix[pivotRow]];
    const pivot = matrix[pivotRow][column];
    for (let c = column; c < 6; c++) matrix[pivotRow][c] /= pivot;
    for (let row = 0; row < matrix.length; row++) {
      if (row === pivotRow) continue;
      const factor = matrix[row][column];
      if (Math.abs(factor) <= relativeTolerance) continue;
      for (let c = column; c < 6; c++) matrix[row][c] -= factor * matrix[pivotRow][c];
    }
    pivotRow++;
  }
  return pivotRow;
}

/**
 * Screens only the six global rigid-body modes from explicit support restraints.
 * A full rank result does not detect internal member mechanisms or prove stability.
 */
export function assessGlobalRigidBodyRestraints(model: StructuralModel): RigidBodyStabilityAssessment {
  const nodes = new Map((model.nodes ?? []).map(node => [node.id, node]));
  const rows: number[][] = [];
  const usedSupportIds: string[] = [];
  const ignoredSupportIds: string[] = [];
  const dofs = ["ux", "uy", "uz", "rx", "ry", "rz"] as const;

  for (const support of model.supports ?? []) {
    const node = nodes.get(support.nodeId);
    if (!node || !node.position.every(Number.isFinite) || !Number.isFinite(node.elevation)) {
      ignoredSupportIds.push(support.id);
      continue;
    }
    const position: Vector3 = [node.position[0], node.elevation, node.position[1]];
    const active = dofs.filter(dof => support.restraints?.[dof] === true);
    if (active.length === 0) {
      ignoredSupportIds.push(support.id);
      continue;
    }
    usedSupportIds.push(support.id);
    for (const dof of active) rows.push(restraintRow(dof, position));
  }

  const constraintRank = matrixRank(rows);
  const rigidBodyModeCount = 6 - constraintRank;
  return {
    constraintRank,
    rigidBodyModeCount,
    status: ignoredSupportIds.length > 0 ? "indeterminate"
      : rigidBodyModeCount === 0 ? "globally-restrained" : "global-rigid-body-motion",
    usedSupportIds,
    ignoredSupportIds,
    scope: "global-rigid-body-modes-only",
    warning: "This is a rigid-body restraint screen only. It does not detect internal mechanisms, member instability, second-order effects, singular stiffness, connection flexibility or code compliance.",
  };
}

/**
 * Sums authored nodal forces and moments about the global origin.
 * Member distributed loads are intentionally reported as unsupported; no reactions
 * or member-end actions are inferred by this resultant bookkeeping utility.
 */
export function calculateNodalActionResultant(
  model: StructuralModel,
  loadCase: StructuralLoadCase,
  tolerances: { forceN?: number; momentNm?: number } = {},
): NodalActionResultant {
  const forceTolerance = tolerances.forceN ?? 1e-6;
  const momentTolerance = tolerances.momentNm ?? 1e-6;
  if (!Number.isFinite(forceTolerance) || forceTolerance < 0 ||
      !Number.isFinite(momentTolerance) || momentTolerance < 0) {
    throw new Error("Resultant tolerances must be finite and non-negative");
  }

  const nodes = new Map((model.nodes ?? []).map(node => [node.id, node]));
  const force: [number, number, number] = [0, 0, 0];
  const moment: [number, number, number] = [0, 0, 0];
  const unsupportedLoadIds: string[] = [];
  const unresolvedNodeLoadIds: string[] = [];

  for (const load of loadCase.loads) {
    if (load.targetKind !== "node" || (load.kind !== "point-force" && load.kind !== "moment")) {
      unsupportedLoadIds.push(load.id);
      continue;
    }
    const node = nodes.get(load.targetId);
    if (!node || !node.position.every(Number.isFinite) || !Number.isFinite(node.elevation)) {
      unresolvedNodeLoadIds.push(load.id);
      continue;
    }
    if (!finiteVector(load.components)) {
      unresolvedNodeLoadIds.push(load.id);
      continue;
    }
    if (load.kind === "point-force") {
      const position: Vector3 = [node.position[0], node.elevation, node.position[1]];
      const contribution = cross(position, load.components);
      for (let i = 0; i < 3; i++) {
        force[i] += load.components[i];
        moment[i] += contribution[i];
      }
    } else {
      for (let i = 0; i < 3; i++) moment[i] += load.components[i];
    }
  }

  const forceResidualMagnitudeN = Math.hypot(...force);
  const momentResidualMagnitudeNm = Math.hypot(...moment);
  const complete = unsupportedLoadIds.length === 0 && unresolvedNodeLoadIds.length === 0;
  const forceResultantWithinTolerance = forceResidualMagnitudeN <= forceTolerance;
  const momentResultantWithinTolerance = momentResidualMagnitudeNm <= momentTolerance;
  return {
    loadCaseId: loadCase.id,
    resultantForceN: force,
    resultantMomentNmAboutOrigin: moment,
    forceResidualMagnitudeN,
    momentResidualMagnitudeNm,
    forceResultantWithinTolerance,
    momentResultantWithinTolerance,
    complete,
    zeroResultantWithinTolerance: complete && forceResultantWithinTolerance && momentResultantWithinTolerance,
    unsupportedLoadIds,
    unresolvedNodeLoadIds,
    scope: "authored-nodal-actions-only",
    warning: "This reports the resultant of authored nodal actions only. It does not calculate support reactions, member forces, distributed-load resultants, deflections or structural adequacy.",
  };
}
