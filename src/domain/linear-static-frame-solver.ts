import {
  validateStructuralModel,
  type StructuralBeam,
  type StructuralColumn,
  type StructuralConnection,
  type StructuralLoad,
  type StructuralLoadCase,
  type StructuralLoadFactor,
  type StructuralMaterial,
  type StructuralModel,
  type StructuralNode,
  type StructuralSection,
} from "./structural-model";
import type { Level } from "./building";

type Vec3 = readonly [number, number, number];
type Mat = number[][];

export type StructuralDof = "ux" | "uy" | "uz" | "rx" | "ry" | "rz";

export type LinearFrameAnalysisSelection =
  | string
  | { kind: "load-case"; id: string }
  | { kind: "load-combination"; id: string };

export interface LinearFrameSolverOptions {
  /** Relative LU scaled-pivot and equilibrated Cholesky-pivot threshold; not a condition-number estimate. */
  relativePivotTolerance?: number;
  /** Dense solver safety limit; 360 DOFs is 60 six-DOF nodes. */
  maxDofs?: number;
  forceEquilibriumToleranceN?: number;
  momentEquilibriumToleranceNm?: number;
}

export interface FrameNodeResult {
  nodeId: string;
  displacementM: Vec3;
  rotationRad: Vec3;
  reactionNAndNm: Vec3AndMoment;
}

export interface Vec3AndMoment {
  forceN: Vec3;
  momentNm: Vec3;
}

export interface FrameMemberEquilibriumResult {
  /** Residual of the two local end actions plus the member's consistent equivalent nodal load. */
  localForceResidualN: Vec3;
  localMomentResidualNm: Vec3;
  forceResidualMagnitudeN: number;
  momentResidualMagnitudeNm: number;
  withinTolerance: boolean;
}

export interface FrameMemberResult {
  memberId: string;
  /** Local start/end actions in [Fx,Fy,Fz,Mx,My,Mz], SI units. */
  localStartAction: readonly [number, number, number, number, number, number];
  localEndAction: readonly [number, number, number, number, number, number];
  localAxes: { x: Vec3; y: Vec3; z: Vec3 };
  equilibrium: FrameMemberEquilibriumResult;
}

export interface FrameEquilibriumResult {
  freeDofForceResidualMaxN: number;
  freeDofMomentResidualMaxNm: number;
  globalForceResidualN: Vec3;
  globalMomentResidualNm: Vec3;
  globalForceResidualMagnitudeN: number;
  globalMomentResidualMagnitudeNm: number;
  memberForceResidualMaxN: number;
  memberMomentResidualMaxNm: number;
  memberActionsWithinTolerance: boolean;
  withinTolerance: boolean;
}

export interface LinearFrameAnalysisResult {
  engine: "spatial-home-studio-3d-euler-bernoulli-frame";
  status: "solved-experimental";
  stability: "not-certified";
  analysisSelection: { kind: "load-case" | "load-combination"; id: string };
  /** Null for combination results; use analysisSelection/loadFactors for the exact source. */
  loadCaseId: string | null;
  loadCombinationId: string | null;
  /** Explicit authored factors applied by linear superposition, sorted by load-case ID. */
  loadFactors: readonly StructuralLoadFactor[];
  units: "SI";
  nodeResults: readonly FrameNodeResult[];
  memberResults: readonly FrameMemberResult[];
  equilibrium: FrameEquilibriumResult;
  numericalDiagnostics: {
    freeDofCount: number;
    minimumScaledPivot: number | null;
    pivotThreshold: number;
    estimatedEquilibratedConditionNumber1: number | null;
    minimumEquilibratedCholeskyPivot: number | null;
    maximumEquilibratedSymmetryResidual: number | null;
    reducedSystemFactorizationStatus: "performed" | "not-applicable-no-free-dofs";
    reducedSystemSolveMethod: "symmetric-diagonal-equilibration+scaled-partial-pivot-lu" | "not-applicable-no-free-dofs";
    definitenessCheckMethod: string;
    conditionEstimateMethod: string;
    conditioningWarning: string | null;
    pivotMetricNote: string;
  };
  limitations: readonly string[];
}

export class StructuralSolverError extends Error {
  constructor(
    readonly code: string,
    message: string,
    readonly details: Readonly<Record<string, number | string>> = {},
  ) {
    super(message);
    this.name = "StructuralSolverError";
  }
}

interface FrameMember {
  id: string;
  startNodeId: string;
  endNodeId: string;
  startIndex: number;
  endIndex: number;
  material: StructuralMaterial;
  section: StructuralSection;
  roll: number;
  startConnection: StructuralConnection;
  endConnection: StructuralConnection;
}

interface ElementState {
  member: FrameMember;
  transform: Mat;
  localStiffness: Mat;
  condensedStiffness: Mat;
  localLoad: number[];
  condensedLoad: number[];
  releasedBendingDofs: number[];
  releasedTorsion: boolean;
  length: number;
  axes: { x: Vec3; y: Vec3; z: Vec3 };
}

const DOF_PER_NODE = 6;
const RELEASE_TOLERANCE = 1e-12;
const LIMITATIONS = [
  "Linear static analysis only; small-displacement, first-order theory.",
  "Prismatic, straight, two-node 3D Euler-Bernoulli frame members; shear deformation is neglected.",
  "Isotropic linear-elastic materials and constant section properties are assumed.",
  "Nodal point forces/moments, positioned member point forces and linearly varying global member line loads over validated full/partial intervals are supported.",
  "Authored load-combination factors are applied by linear superposition only; no jurisdictional factors, design combinations or load envelopes are inferred.",
  "Semi-rigid joints, springs, foundations/soil interaction, plates/shells, trusses, thermal actions, P-Delta, buckling, dynamics, nonlinear materials and code checks are not implemented.",
  "A successful factorization and equilibrium check do not certify stability, strength, serviceability, constructability or code compliance; qualified structural-engineer review is mandatory.",
] as const;

function compareIds(a: string, b: string): number {
  return a < b ? -1 : a > b ? 1 : 0;
}

function zeros(rows: number, columns = rows): Mat {
  return Array.from({ length: rows }, () => Array(columns).fill(0));
}

function dot(a: Vec3, b: Vec3): number {
  return a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
}

function cross(a: Vec3, b: Vec3): [number, number, number] {
  return [
    a[1] * b[2] - a[2] * b[1],
    a[2] * b[0] - a[0] * b[2],
    a[0] * b[1] - a[1] * b[0],
  ];
}

function norm(a: Vec3): number {
  return Math.hypot(a[0], a[1], a[2]);
}

function scale(a: Vec3, value: number): [number, number, number] {
  return [a[0] * value, a[1] * value, a[2] * value];
}

function subtract(a: Vec3, b: Vec3): [number, number, number] {
  return [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
}

function normalize(a: Vec3, label: string): [number, number, number] {
  const length = norm(a);
  if (!Number.isFinite(length) || length <= 1e-12) {
    throw new StructuralSolverError("DEGENERATE_MEMBER", label + " has zero or invalid length");
  }
  return scale(a, 1 / length);
}

function nodePosition(node: StructuralNode): Vec3 {
  return [node.position[0], node.elevation, node.position[1]];
}

/** Right-handed member axes; local +y follows projected global +Y unless nearly parallel. */
function makeLocalAxes(start: Vec3, end: Vec3, roll: number): { x: Vec3; y: Vec3; z: Vec3 } {
  const x = normalize(subtract(end, start), "Member");
  const vertical: Vec3 = [0, 1, 0];
  const alternate: Vec3 = [0, 0, 1];
  const reference = Math.abs(dot(x, vertical)) > 0.99 ? alternate : vertical;
  const projected = subtract(reference, scale(x, dot(reference, x)));
  const y0 = normalize(projected, "Local-axis reference");
  const z0 = normalize(cross(x, y0), "Local z axis");
  const cosine = Math.cos(roll);
  const sine = Math.sin(roll);
  const y = [
    cosine * y0[0] + sine * z0[0],
    cosine * y0[1] + sine * z0[1],
    cosine * y0[2] + sine * z0[2],
  ] as const;
  const z = [
    -sine * y0[0] + cosine * z0[0],
    -sine * y0[1] + cosine * z0[1],
    -sine * y0[2] + cosine * z0[2],
  ] as const;
  return { x, y, z };
}

function transformation(axes: { x: Vec3; y: Vec3; z: Vec3 }): Mat {
  const t = zeros(12);
  const rows = [axes.x, axes.y, axes.z];
  for (let block = 0; block < 4; block++) {
    for (let r = 0; r < 3; r++) {
      for (let c = 0; c < 3; c++) t[block * 3 + r][block * 3 + c] = rows[r][c];
    }
  }
  return t;
}

function multiply(a: Mat, b: Mat): Mat {
  const out = zeros(a.length, b[0]?.length ?? 0);
  for (let i = 0; i < a.length; i++) {
    for (let k = 0; k < b.length; k++) {
      const value = a[i][k];
      if (value === 0) continue;
      for (let j = 0; j < b[k].length; j++) out[i][j] += value * b[k][j];
    }
  }
  return out;
}

function transpose(a: Mat): Mat {
  return a[0]?.map((_, column) => a.map(row => row[column])) ?? [];
}

function multiplyVector(a: Mat, b: readonly number[]): number[] {
  return a.map(row => row.reduce((sum, value, index) => sum + value * b[index], 0));
}

function addInto(target: number[], source: readonly number[]): void {
  for (let i = 0; i < target.length; i++) target[i] += source[i];
}

/**
 * Computes the inverse 1-norm from all LU inverse columns after diagonal equilibration.
 * This floating-point diagnostic is not a stability certificate.
 */
export function estimateEquilibratedConditionNumber1(matrix: readonly (readonly number[])[]): number | null {
  const n = matrix.length;
  if (n === 0) return null;
  if (matrix.some(row => row.length !== n || row.some(value => !Number.isFinite(value)))) return Number.POSITIVE_INFINITY;
  const diagonal = matrix.map((row, index) => row[index]);
  if (diagonal.some(value => !Number.isFinite(value) || value <= 0)) return Number.POSITIVE_INFINITY;
  // Take square roots before multiplying. The direct product diagonal[i] * diagonal[j]
  // can overflow (or underflow to zero) even when both diagonal entries are finite
  // and the diagonally equilibrated matrix is perfectly well-conditioned.
  const diagonalRoots = diagonal.map(value => Math.sqrt(value));
  if (diagonalRoots.some(value => !Number.isFinite(value) || value === 0)) return Number.POSITIVE_INFINITY;
  const scaled = matrix.map((row, i) => row.map((value, j) => value / (diagonalRoots[i] * diagonalRoots[j])));
  if (scaled.some(row => row.some(value => !Number.isFinite(value)))) return Number.POSITIVE_INFINITY;
  let norm1 = 0;
  for (let column = 0; column < n; column++) {
    let sum = 0;
    for (let row = 0; row < n; row++) sum += Math.abs(scaled[row][column]);
    norm1 = Math.max(norm1, sum);
  }
  if (!Number.isFinite(norm1) || norm1 === 0) return Number.POSITIVE_INFINITY;

  // P*A = L*U; permutation[i] is the original row at factored row i.
  const lu = scaled.map(row => [...row]);
  const permutation = Array.from({ length: n }, (_, i) => i);
  let matrixScale = 0;
  for (const row of lu) for (const value of row) matrixScale = Math.max(matrixScale, Math.abs(value));
  if (!Number.isFinite(matrixScale) || matrixScale === 0) return Number.POSITIVE_INFINITY;
  for (let column = 0; column < n; column++) {
    let pivotRow = column;
    for (let row = column + 1; row < n; row++) {
      if (Math.abs(lu[row][column]) > Math.abs(lu[pivotRow][column])) pivotRow = row;
    }
    if (Math.abs(lu[pivotRow][column]) <= Number.EPSILON * matrixScale * n) return Number.POSITIVE_INFINITY;
    if (pivotRow !== column) {
      [lu[column], lu[pivotRow]] = [lu[pivotRow], lu[column]];
      [permutation[column], permutation[pivotRow]] = [permutation[pivotRow], permutation[column]];
    }
    for (let row = column + 1; row < n; row++) {
      lu[row][column] /= lu[column][column];
      for (let j = column + 1; j < n; j++) lu[row][j] -= lu[row][column] * lu[column][j];
    }
  }

  const solveFactored = (rhs: readonly number[], transposeSystem: boolean): number[] => {
    const value = [...rhs];
    if (!transposeSystem) {
      const permuted = permutation.map(originalRow => value[originalRow]);
      for (let row = 0; row < n; row++) {
        for (let column = 0; column < row; column++) permuted[row] -= lu[row][column] * permuted[column];
      }
      for (let row = n - 1; row >= 0; row--) {
        for (let column = row + 1; column < n; column++) permuted[row] -= lu[row][column] * permuted[column];
        permuted[row] /= lu[row][row];
      }
      return permuted;
    }
    // Solve U^T*y=b, L^T*z=y, then x=P^T*z.
    for (let row = 0; row < n; row++) {
      for (let column = 0; column < row; column++) value[row] -= lu[column][row] * value[column];
      value[row] /= lu[row][row];
    }
    for (let row = n - 1; row >= 0; row--) {
      for (let column = row + 1; column < n; column++) value[row] -= lu[column][row] * value[column];
    }
    const result = Array(n).fill(0);
    permutation.forEach((originalRow, factoredRow) => { result[originalRow] = value[factoredRow]; });
    return result;
  };

  // Compute every inverse column from the same LU factorization. Unlike a
  // bounded iterative estimator, this obtains the 1-norm of the computed inverse
  // directly and avoids a potentially severe underestimate on small matrices.
  let inverseNorm = 0;
  for (let column = 0; column < n; column++) {
    const unit = Array(n).fill(0);
    unit[column] = 1;
    const inverseColumn = solveFactored(unit, false);
    const columnSum = inverseColumn.reduce((sum, value) => sum + Math.abs(value), 0);
    if (!Number.isFinite(columnSum)) return Number.POSITIVE_INFINITY;
    inverseNorm = Math.max(inverseNorm, columnSum);
  }
  const condition = norm1 * inverseNorm;
  return Number.isFinite(condition) ? Math.max(1, condition) : Number.POSITIVE_INFINITY;
}

/**
 * Checks the reduced elastic stiffness after symmetric diagonal equilibration.
 * Dimensionless Cholesky pivots screen for loss of positive definiteness and
 * near-mechanisms before the general LU solve. This is not a stability certificate.
 */
export interface EquilibratedStiffnessDiagnostics {
  minimumCholeskyPivot: number | null;
  maximumSymmetryResidual: number | null;
}

export function diagnoseEquilibratedStiffness(
  matrix: readonly (readonly number[])[],
  relativePivotTolerance = 1e-12,
): EquilibratedStiffnessDiagnostics {
  const n = matrix.length;
  if (!Number.isFinite(relativePivotTolerance) || relativePivotTolerance <= 0 || relativePivotTolerance >= 1) {
    throw new StructuralSolverError("INVALID_STIFFNESS_DIAGNOSTIC_OPTIONS", "The equilibrated Cholesky pivot tolerance must be finite and between zero and one");
  }
  if (n === 0) return { minimumCholeskyPivot: null, maximumSymmetryResidual: null };
  if (matrix.some(row => row.length !== n || row.some(value => !Number.isFinite(value)))) {
    throw new StructuralSolverError("INVALID_STIFFNESS_MATRIX", "Reduced stiffness matrix must be square and finite");
  }

  const diagonal = matrix.map((row, index) => row[index]);
  const negativeDiagonalIndex = diagonal.findIndex(value => value < 0);
  if (negativeDiagonalIndex >= 0) {
    throw new StructuralSolverError("NON_POSITIVE_STIFFNESS_DIAGONAL", "Reduced elastic stiffness has a negative diagonal entry", {
      index: negativeDiagonalIndex,
      value: diagonal[negativeDiagonalIndex],
    });
  }
  const zeroDiagonalIndex = diagonal.findIndex(value => value === 0);
  if (zeroDiagonalIndex >= 0) {
    throw new StructuralSolverError("SINGULAR_OR_MECHANISM", "Reduced elastic stiffness has an unconstrained zero-stiffness degree of freedom", {
      index: zeroDiagonalIndex,
      value: diagonal[zeroDiagonalIndex],
    });
  }
  const roots = diagonal.map(value => Math.sqrt(value));
  if (roots.some(value => !Number.isFinite(value) || value === 0)) {
    throw new StructuralSolverError("INVALID_STIFFNESS_SCALING", "Reduced stiffness diagonal cannot be safely equilibrated");
  }
  const equilibrated = matrix.map((row, i) => row.map((value, j) => {
    const denominator = roots[i] * roots[j];
    return denominator > 0 && Number.isFinite(denominator) ? value / denominator : Number.NaN;
  }));
  if (equilibrated.some(row => row.some(value => !Number.isFinite(value)))) {
    throw new StructuralSolverError("INVALID_STIFFNESS_SCALING", "Equilibrated reduced stiffness contains a non-finite entry");
  }

  let maximumSymmetryResidual = 0;
  const symmetryFactor = 64 * Number.EPSILON * Math.max(1, n);
  for (let i = 0; i < n; i++) {
    for (let j = i + 1; j < n; j++) {
      const a = equilibrated[i][j];
      const b = equilibrated[j][i];
      const symmetryScale = Math.max(1, Math.abs(a), Math.abs(b));
      const relativeResidual = Math.abs(a / symmetryScale - b / symmetryScale);
      maximumSymmetryResidual = Math.max(maximumSymmetryResidual, relativeResidual);
      if (relativeResidual > symmetryFactor) {
        throw new StructuralSolverError("NON_SYMMETRIC_STIFFNESS", "Reduced elastic stiffness lost symmetry beyond floating-point assembly tolerance", {
          row: i,
          column: j,
          relativeSymmetryResidual: relativeResidual,
          tolerance: symmetryFactor,
        });
      }
    }
  }

  const lower = zeros(n);
  let minimumCholeskyPivot = Number.POSITIVE_INFINITY;
  for (let row = 0; row < n; row++) {
    for (let column = 0; column <= row; column++) {
      let accumulated = 0;
      for (let k = 0; k < column; k++) accumulated += lower[row][k] * lower[column][k];
      if (row === column) {
        const pivot = equilibrated[row][row] - accumulated;
        if (!Number.isFinite(pivot)) {
          throw new StructuralSolverError("NON_FINITE_STIFFNESS_FACTOR", "Equilibrated Cholesky factorization produced a non-finite pivot", { row });
        }
        if (pivot < -relativePivotTolerance) {
          throw new StructuralSolverError("NON_POSITIVE_DEFINITE_STIFFNESS", "Reduced elastic stiffness is indefinite; inspect stiffness assembly, releases and support conditions", {
            row,
            choleskyPivot: pivot,
            threshold: relativePivotTolerance,
          });
        }
        if (pivot <= relativePivotTolerance) {
          throw new StructuralSolverError("SINGULAR_OR_MECHANISM", "Reduced elastic stiffness has a zero or unresolved Cholesky pivot; an internal mechanism or insufficient restraint may exist", {
            row,
            choleskyPivot: pivot,
            threshold: relativePivotTolerance,
          });
        }
        minimumCholeskyPivot = Math.min(minimumCholeskyPivot, pivot);
        lower[row][column] = Math.sqrt(pivot);
      } else {
        const symmetricEntry = equilibrated[row][column] / 2 + equilibrated[column][row] / 2;
        lower[row][column] = (symmetricEntry - accumulated) / lower[column][column];
        if (!Number.isFinite(lower[row][column])) {
          throw new StructuralSolverError("NON_FINITE_STIFFNESS_FACTOR", "Equilibrated Cholesky factorization produced a non-finite coefficient", {
            row,
            column,
          });
        }
      }
    }
  }

  return { minimumCholeskyPivot, maximumSymmetryResidual };
}

/** Scaled partial-pivot Gaussian elimination. The reported pivot metric is not a condition number. */
function solveDense(
  input: Mat,
  rhs: readonly number[],
  relativeTolerance: number,
  failureCode = "SINGULAR_OR_MECHANISM",
): { solution: number[]; minimumScaledPivot: number | null } {
  const n = input.length;
  if (n === 0) return { solution: [], minimumScaledPivot: null };
  const a = input.map(row => [...row]);
  const b = [...rhs];
  const rowScale = a.map(row => Math.max(...row.map(Math.abs)));
  for (let i = 0; i < n; i++) {
    if (!Number.isFinite(rowScale[i]) || rowScale[i] === 0 || !Number.isFinite(b[i])) {
      throw new StructuralSolverError(failureCode, "Stiffness system contains an empty or non-finite equation", { row: i });
    }
  }

  let minimumScaledPivot = 1;
  for (let column = 0; column < n; column++) {
    let pivotRow = column;
    let bestRatio = -1;
    for (let row = column; row < n; row++) {
      const ratio = Math.abs(a[row][column]) / rowScale[row];
      if (ratio > bestRatio) {
        bestRatio = ratio;
        pivotRow = row;
      }
    }
    if (!Number.isFinite(bestRatio) || bestRatio <= relativeTolerance) {
      throw new StructuralSolverError(
        failureCode,
        "Reduced stiffness matrix is singular or numerically unresolved; a mechanism, missing restraint or invalid stiffness may exist",
        { column, scaledPivot: bestRatio, threshold: relativeTolerance },
      );
    }
    minimumScaledPivot = Math.min(minimumScaledPivot, bestRatio);
    if (pivotRow !== column) {
      [a[column], a[pivotRow]] = [a[pivotRow], a[column]];
      [b[column], b[pivotRow]] = [b[pivotRow], b[column]];
      [rowScale[column], rowScale[pivotRow]] = [rowScale[pivotRow], rowScale[column]];
    }
    const pivot = a[column][column];
    for (let row = column + 1; row < n; row++) {
      const factor = a[row][column] / pivot;
      a[row][column] = 0;
      for (let c = column + 1; c < n; c++) a[row][c] -= factor * a[column][c];
      b[row] -= factor * b[column];
    }
  }

  const solution = Array(n).fill(0);
  for (let row = n - 1; row >= 0; row--) {
    let value = b[row];
    for (let c = row + 1; c < n; c++) value -= a[row][c] * solution[c];
    solution[row] = value / a[row][row];
    if (!Number.isFinite(solution[row])) {
      throw new StructuralSolverError(failureCode, "Stiffness solution contains a non-finite displacement", { row });
    }
  }
  return { solution, minimumScaledPivot };
}

/**
 * Solves K u = f in symmetric diagonally equilibrated coordinates.
 *
 * With D = diag(sqrt(Kii)), A = D^-1 K D^-1 and g = D^-1 f,
 * solve A y = g, then recover u = D^-1 y. The same equilibrated
 * stiffness is used by the Cholesky and condition diagnostics.
 */
function solveSymmetricallyEquilibrated(
  input: Mat,
  rhs: readonly number[],
  relativeTolerance: number,
): { solution: number[]; minimumScaledPivot: number | null } {
  const n = input.length;
  if (n === 0) return { solution: [], minimumScaledPivot: null };
  if (rhs.length !== n || input.some(row => row.length !== n || row.some(value => !Number.isFinite(value))) ||
      rhs.some(value => !Number.isFinite(value))) {
    throw new StructuralSolverError("INVALID_EQUILIBRATED_SYSTEM", "Reduced stiffness and load vector must be square, dimensionally aligned and finite");
  }

  const diagonal = input.map((row, index) => row[index]);
  if (diagonal.some(value => !Number.isFinite(value) || value <= 0)) {
    throw new StructuralSolverError("INVALID_STIFFNESS_SCALING", "Reduced stiffness must have positive finite diagonal entries before symmetric equilibration");
  }
  const roots = diagonal.map(value => Math.sqrt(value));
  if (roots.some(value => !Number.isFinite(value) || value === 0)) {
    throw new StructuralSolverError("INVALID_STIFFNESS_SCALING", "Reduced stiffness diagonal cannot be safely equilibrated");
  }

  const equilibrated = input.map((row, i) => row.map((value, j) => {
    const denominator = roots[i] * roots[j];
    return denominator > 0 && Number.isFinite(denominator) ? value / denominator : Number.NaN;
  }));
  if (equilibrated.some(row => row.some(value => !Number.isFinite(value)))) {
    throw new StructuralSolverError("INVALID_STIFFNESS_SCALING", "Equilibrated reduced stiffness contains a non-finite entry");
  }

  const equilibratedLoads = rhs.map((value, index) => value / roots[index]);
  if (equilibratedLoads.some(value => !Number.isFinite(value))) {
    throw new StructuralSolverError("NON_FINITE_EQUILIBRATED_LOAD", "Reduced load vector became non-finite during symmetric stiffness equilibration");
  }
  const underflowedLoadIndex = rhs.findIndex((value, index) => value !== 0 && equilibratedLoads[index] === 0);
  if (underflowedLoadIndex >= 0) {
    throw new StructuralSolverError(
      "UNDERFLOW_EQUILIBRATED_LOAD",
      "A non-zero reduced load became zero during symmetric stiffness equilibration; refusing to solve a changed load system",
      { dofIndex: underflowedLoadIndex, originalLoad: rhs[underflowedLoadIndex], diagonalRoot: roots[underflowedLoadIndex] },
    );
  }

  const solved = solveDense(equilibrated, equilibratedLoads, relativeTolerance);
  const solution = solved.solution.map((value, index) => value / roots[index]);
  if (solution.some(value => !Number.isFinite(value))) {
    throw new StructuralSolverError("NON_FINITE_DISPLACEMENT", "Unscaled displacement recovery produced a non-finite value");
  }
  const underflowedDisplacementIndex = solved.solution.findIndex((value, index) => value !== 0 && solution[index] === 0);
  if (underflowedDisplacementIndex >= 0) {
    throw new StructuralSolverError(
      "UNDERFLOW_RECOVERED_DISPLACEMENT",
      "A non-zero equilibrated displacement became zero when converted back to physical SI units",
      { dofIndex: underflowedDisplacementIndex, equilibratedDisplacement: solved.solution[underflowedDisplacementIndex], diagonalRoot: roots[underflowedDisplacementIndex] },
    );
  }
  return { solution, minimumScaledPivot: solved.minimumScaledPivot };
}

function localStiffness(length: number, material: StructuralMaterial, section: StructuralSection): Mat {
  const e = material.elasticModulusPa;
  const g = e / (2 * (1 + material.poissonRatio));
  const { areaM2: area, inertiaYM4: iy, inertiaZM4: iz, torsionalConstantM4: j } = section;
  const k = zeros(12);
  const axial = e * area / length;
  k[0][0] = k[6][6] = axial;
  k[0][6] = k[6][0] = -axial;
  const torsion = g * j / length;
  k[3][3] = k[9][9] = torsion;
  k[3][9] = k[9][3] = -torsion;

  const bendingZ = [
    [12 * e * iz / length ** 3, 6 * e * iz / length ** 2, -12 * e * iz / length ** 3, 6 * e * iz / length ** 2],
    [6 * e * iz / length ** 2, 4 * e * iz / length, -6 * e * iz / length ** 2, 2 * e * iz / length],
    [-12 * e * iz / length ** 3, -6 * e * iz / length ** 2, 12 * e * iz / length ** 3, -6 * e * iz / length ** 2],
    [6 * e * iz / length ** 2, 2 * e * iz / length, -6 * e * iz / length ** 2, 4 * e * iz / length],
  ];
  const bendingZDofs = [1, 5, 7, 11];
  const bendingY = [
    [12 * e * iy / length ** 3, -6 * e * iy / length ** 2, -12 * e * iy / length ** 3, -6 * e * iy / length ** 2],
    [-6 * e * iy / length ** 2, 4 * e * iy / length, 6 * e * iy / length ** 2, 2 * e * iy / length],
    [-12 * e * iy / length ** 3, 6 * e * iy / length ** 2, 12 * e * iy / length ** 3, 6 * e * iy / length ** 2],
    [-6 * e * iy / length ** 2, 2 * e * iy / length, 6 * e * iy / length ** 2, 4 * e * iy / length],
  ];
  const bendingYDofs = [2, 4, 8, 10];
  for (let i = 0; i < 4; i++) {
    for (let j = 0; j < 4; j++) {
      k[bendingZDofs[i]][bendingZDofs[j]] = bendingZ[i][j];
      k[bendingYDofs[i]][bendingYDofs[j]] = bendingY[i][j];
    }
  }
  return k;
}

function equivalentDistributedLoad(
  length: number,
  axes: { x: Vec3; y: Vec3; z: Vec3 },
  startLoad: Vec3,
  startRatio = 0,
  endRatio = 1,
  endLoad: Vec3 = startLoad,
): number[] {
  const p = Array(12).fill(0);
  // Three-point Gauss-Legendre integrates the cubic Hermite interpolation
  // multiplied by linearly varying intensity (degree four) exactly.
  const root = Math.sqrt(3 / 5);
  const gauss = [
    { point: -root, weight: 5 / 9 },
    { point: 0, weight: 8 / 9 },
    { point: root, weight: 5 / 9 },
  ];
  const halfSpan = (endRatio - startRatio) / 2;
  const centre = (endRatio + startRatio) / 2;
  for (const sample of gauss) {
    const ratio = centre + halfSpan * sample.point;
    const fraction = (ratio - startRatio) / (endRatio - startRatio);
    const load: Vec3 = [
      startLoad[0] + (endLoad[0] - startLoad[0]) * fraction,
      startLoad[1] + (endLoad[1] - startLoad[1]) * fraction,
      startLoad[2] + (endLoad[2] - startLoad[2]) * fraction,
    ];
    const qx = dot(axes.x, load);
    const qy = dot(axes.y, load);
    const qz = dot(axes.z, load);
    const r2 = ratio * ratio;
    const r3 = r2 * ratio;
    const axialStart = 1 - ratio;
    const axialEnd = ratio;
    const n1 = 1 - 3 * r2 + 2 * r3;
    const n2 = length * (ratio - 2 * r2 + r3);
    const n3 = 3 * r2 - 2 * r3;
    const n4 = length * (-r2 + r3);
    const nz2 = -n2;
    const nz4 = -n4;
    const weight = length * halfSpan * sample.weight;
    p[0] += qx * axialStart * weight;
    p[6] += qx * axialEnd * weight;
    p[1] += qy * n1 * weight;
    p[5] += qy * n2 * weight;
    p[7] += qy * n3 * weight;
    p[11] += qy * n4 * weight;
    p[2] += qz * n1 * weight;
    p[4] += qz * nz2 * weight;
    p[8] += qz * n3 * weight;
    p[10] += qz * nz4 * weight;
  }
  return p;
}

function equivalentPointForce(
  length: number,
  axes: { x: Vec3; y: Vec3; z: Vec3 },
  force: Vec3,
  positionRatio: number,
): number[] {
  const px = dot(axes.x, force);
  const py = dot(axes.y, force);
  const pz = dot(axes.z, force);
  const r2 = positionRatio * positionRatio;
  const r3 = r2 * positionRatio;
  const n1 = 1 - 3 * r2 + 2 * r3;
  const n2 = length * (positionRatio - 2 * r2 + r3);
  const n3 = 3 * r2 - 2 * r3;
  const n4 = length * (-r2 + r3);
  const p = Array(12).fill(0);
  p[0] = px * (1 - positionRatio);
  p[6] = px * positionRatio;
  p[1] = py * n1;
  p[5] = py * n2;
  p[7] = py * n3;
  p[11] = py * n4;
  p[2] = pz * n1;
  p[4] = -pz * n2;
  p[8] = pz * n3;
  p[10] = -pz * n4;
  return p;
}

function releaseDofs(start: StructuralConnection, end: StructuralConnection): {
  bending: number[];
  torsion: boolean;
} {
  const flags = [
    start.endReleases?.rx ?? false,
    start.endReleases?.ry ?? false,
    start.endReleases?.rz ?? false,
    end.endReleases?.rx ?? false,
    end.endReleases?.ry ?? false,
    end.endReleases?.rz ?? false,
  ];
  return {
    torsion: flags[0] || flags[3],
    bending: [
      ...(flags[1] ? [4] : []),
      ...(flags[2] ? [5] : []),
      ...(flags[4] ? [10] : []),
      ...(flags[5] ? [11] : []),
    ],
  };
}

/** Static condensation of released bending rotations; a torsional release removes member torsion transfer. */
function condenseReleases(
  stiffness: Mat,
  load: readonly number[],
  bendingReleased: readonly number[],
  releaseTorsion: boolean,
  tolerance: number,
): { stiffness: Mat; load: number[] } {
  const k = stiffness.map(row => [...row]);
  const p = [...load];
  if (releaseTorsion) {
    for (const dof of [3, 9]) {
      for (let i = 0; i < 12; i++) {
        k[dof][i] = 0;
        k[i][dof] = 0;
      }
      p[dof] = 0;
    }
  }
  if (bendingReleased.length === 0) return { stiffness: k, load: p };

  const released = [...bendingReleased];
  const retained = Array.from({ length: 12 }, (_, i) => i).filter(i => !released.includes(i));
  const krr = released.map(i => released.map(j => k[i][j]));
  const kra = released.map(i => retained.map(j => k[i][j]));
  const kar = retained.map(i => released.map(j => k[i][j]));
  const kcond = k.map(row => [...row]);
  const pcond = [...p];

  const solvedColumns: number[][] = [];
  for (let column = 0; column < retained.length; column++) {
    const rhs = kra.map(row => row[column]);
    solvedColumns.push(solveDense(krr, rhs, tolerance, "RELEASE_CONDENSATION_FAILED").solution);
  }
  const solvedLoad = solveDense(krr, released.map(i => p[i]), tolerance, "RELEASE_CONDENSATION_FAILED").solution;
  for (let i = 0; i < retained.length; i++) {
    for (let j = 0; j < retained.length; j++) {
      let correction = 0;
      for (let r = 0; r < released.length; r++) correction += kar[i][r] * solvedColumns[j][r];
      kcond[retained[i]][retained[j]] = k[retained[i]][retained[j]] - correction;
    }
    let loadCorrection = 0;
    for (let r = 0; r < released.length; r++) loadCorrection += kar[i][r] * solvedLoad[r];
    pcond[retained[i]] = p[retained[i]] - loadCorrection;
  }
  for (const dof of released) {
    for (let i = 0; i < 12; i++) {
      kcond[dof][i] = 0;
      kcond[i][dof] = 0;
    }
    pcond[dof] = 0;
  }
  return { stiffness: kcond, load: pcond };
}

function memberList(model: StructuralModel, nodes: readonly StructuralNode[]): FrameMember[] {
  const nodeIds = new Set(nodes.map(node => node.id));
  const materialById = new Map((model.materials ?? []).map(item => [item.id, item]));
  const sectionById = new Map((model.sections ?? []).map(item => [item.id, item]));
  const connectionByEnd = new Map<string, StructuralConnection>();
  for (const connection of model.connections ?? []) {
    if (connection.memberKind === "foundation") {
      throw new StructuralSolverError("FOUNDATION_CONNECTION_UNSUPPORTED", "Foundation connections are not frame members in this solver", { memberId: connection.memberId });
    }
    if (connection.type === "semi-rigid") {
      throw new StructuralSolverError("SEMI_RIGID_UNSUPPORTED", "Semi-rigid joints require rotational spring stiffness and are not supported", { connectionId: connection.id });
    }
    connectionByEnd.set(connection.memberId + ":" + connection.memberEnd, connection);
  }

  const records: Array<{ id: string; kind: "beam" | "column"; item: StructuralBeam | StructuralColumn }> = [
    ...model.beams.map(item => ({ id: item.id, kind: "beam" as const, item })),
    ...model.columns.map(item => ({ id: item.id, kind: "column" as const, item })),
  ];
  records.sort((a, b) => compareIds(a.id, b.id));
  const out: FrameMember[] = [];

  for (const record of records) {
    const startEnd = record.kind === "beam" ? "start" : "base";
    const endEnd = record.kind === "beam" ? "end" : "top";
    const startConnection = connectionByEnd.get(record.id + ":" + startEnd);
    const endConnection = connectionByEnd.get(record.id + ":" + endEnd);
    if (!startConnection || !endConnection) {
      throw new StructuralSolverError("INCOMPLETE_MEMBER_TOPOLOGY", "Every frame member requires explicit start/base and end/top node connections", { memberId: record.id });
    }
    if (!nodeIds.has(startConnection.nodeId) || !nodeIds.has(endConnection.nodeId)) {
      throw new StructuralSolverError("DANGLING_MEMBER_NODE", "Frame member connection references an unknown node", { memberId: record.id });
    }
    if (startConnection.nodeId === endConnection.nodeId) {
      throw new StructuralSolverError("ZERO_LENGTH_MEMBER", "Frame member start and end cannot reference the same node", { memberId: record.id });
    }
    const item = record.item;
    if (!item.materialId || !item.sectionId) {
      throw new StructuralSolverError("MATERIAL_AND_SECTION_REQUIRED", "Every analysed frame member must explicitly reference a material and section; geometric width/depth are not substituted for engineering properties", { memberId: record.id });
    }
    const material = materialById.get(item.materialId);
    const section = sectionById.get(item.sectionId);
    if (!material || !section) {
      throw new StructuralSolverError("MATERIAL_OR_SECTION_MISSING", "Frame member material or section reference could not be resolved", { memberId: record.id });
    }
    const roll = item.localAxisRollRadians ?? 0;
    if (!Number.isFinite(roll)) throw new StructuralSolverError("INVALID_LOCAL_AXIS_ROLL", "Member local-axis roll must be finite", { memberId: record.id });
    out.push({
      id: record.id,
      startNodeId: startConnection.nodeId,
      endNodeId: endConnection.nodeId,
      startIndex: -1,
      endIndex: -1,
      material,
      section,
      roll,
      startConnection,
      endConnection,
    });
  }
  return out;
}

function buildElementState(
  member: FrameMember,
  start: Vec3,
  end: Vec3,
  memberLoads: readonly StructuralLoad[],
  tolerance: number,
): ElementState {
  const delta = subtract(end, start);
  const length = norm(delta);
  if (!Number.isFinite(length) || length <= 1e-9) {
    throw new StructuralSolverError("ZERO_LENGTH_MEMBER", "Connected frame member has zero or invalid length", { memberId: member.id });
  }
  const axes = makeLocalAxes(start, end, member.roll);
  const transform = transformation(axes);
  const stiffness = localStiffness(length, member.material, member.section);
  const localLoad = Array(12).fill(0);
  for (const load of memberLoads) {
    const p = load.kind === "distributed-force"
      ? equivalentDistributedLoad(length, axes, load.components, load.startRatio ?? 0, load.endRatio ?? 1, load.endComponents ?? load.components)
      : equivalentPointForce(length, axes, load.components, load.positionRatio!);
    addInto(localLoad, p);
  }
  const releases = releaseDofs(member.startConnection, member.endConnection);
  const condensed = condenseReleases(stiffness, localLoad, releases.bending, releases.torsion, tolerance);
  return {
    member, transform, localStiffness: stiffness, condensedStiffness: condensed.stiffness,
    localLoad, condensedLoad: condensed.load, releasedBendingDofs: releases.bending,
    releasedTorsion: releases.torsion, length, axes,
  };
}

function transformElementToGlobal(state: ElementState): { stiffness: Mat; load: number[] } {
  const tTranspose = transpose(state.transform);
  return {
    stiffness: multiply(tTranspose, multiply(state.condensedStiffness, state.transform)),
    load: multiplyVector(tTranspose, state.condensedLoad),
  };
}

function recoverMemberActions(state: ElementState, globalDisplacements: readonly number[]): {
  start: [number, number, number, number, number, number];
  end: [number, number, number, number, number, number];
} {
  const indices = [
    ...Array.from({ length: 6 }, (_, i) => state.member.startIndex * 6 + i),
    ...Array.from({ length: 6 }, (_, i) => state.member.endIndex * 6 + i),
  ];
  const globalElementDisplacements = indices.map(index => globalDisplacements[index]);
  const localDisplacements = multiplyVector(state.transform, globalElementDisplacements);
  const released = state.releasedBendingDofs;
  if (released.length > 0) {
    const retained = Array.from({ length: 12 }, (_, i) => i).filter(i => !released.includes(i));
    const krr = released.map(i => released.map(j => state.localStiffness[i][j]));
    const kra = released.map(i => retained.map(j => state.localStiffness[i][j]));
    const rhs = released.map((dof, i) => {
      let value = state.localLoad[dof];
      for (let j = 0; j < retained.length; j++) value -= kra[i][j] * localDisplacements[retained[j]];
      return value;
    });
    const solved = solveDense(krr, rhs, RELEASE_TOLERANCE, "RELEASE_RECOVERY_FAILED").solution;
    released.forEach((dof, index) => { localDisplacements[dof] = solved[index]; });
  }
  const force = multiplyVector(state.localStiffness, localDisplacements)
    .map((value, index) => value - state.localLoad[index]);
  if (state.releasedTorsion) {
    force[3] = 0;
    force[9] = 0;
  }
  for (const dof of released) force[dof] = 0;
  return {
    start: force.slice(0, 6) as [number, number, number, number, number, number],
    end: force.slice(6, 12) as [number, number, number, number, number, number],
  };
}

function calculateMemberActionEquilibrium(
  state: ElementState,
  actions: { start: readonly [number, number, number, number, number, number]; end: readonly [number, number, number, number, number, number] },
  forceToleranceN: number,
  momentToleranceNm: number,
): FrameMemberEquilibriumResult {
  // Element end actions are local resisting actions (K u - f_eq). The
  // consistent equivalent nodal load is added back to check the member's
  // free-body force and moment balance independently of global nodal balance.
  const load = state.localLoad;
  const endArm: Vec3 = [state.length, 0, 0];
  const endForce: Vec3 = [actions.end[0], actions.end[1], actions.end[2]];
  const loadEndForce: Vec3 = [load[6], load[7], load[8]];
  const actionEndMoment = cross(endArm, endForce);
  const loadEndMoment = cross(endArm, loadEndForce);
  const localForceResidualN: [number, number, number] = [0, 1, 2].map(axis =>
    actions.start[axis] + actions.end[axis] + load[axis] + load[axis + 6],
  ) as [number, number, number];
  const localMomentResidualNm: [number, number, number] = [
    actions.start[3] + actions.end[3] + load[3] + load[9] + actionEndMoment[0] + loadEndMoment[0],
    actions.start[4] + actions.end[4] + load[4] + load[10] + actionEndMoment[1] + loadEndMoment[1],
    actions.start[5] + actions.end[5] + load[5] + load[11] + actionEndMoment[2] + loadEndMoment[2],
  ];
  const forceResidualMagnitudeN = norm(localForceResidualN);
  const momentResidualMagnitudeNm = norm(localMomentResidualNm);
  if (![...localForceResidualN, ...localMomentResidualNm, forceResidualMagnitudeN, momentResidualMagnitudeNm].every(Number.isFinite)) {
    throw new StructuralSolverError("NON_FINITE_MEMBER_ACTION_EQUILIBRIUM", "Recovered member actions produced a non-finite local equilibrium residual", {
      memberId: state.member.id,
    });
  }
  return {
    localForceResidualN,
    localMomentResidualNm,
    forceResidualMagnitudeN,
    momentResidualMagnitudeNm,
    withinTolerance: forceResidualMagnitudeN <= forceToleranceN && momentResidualMagnitudeNm <= momentToleranceNm,
  };
}

function resolveLoadSelection(
  model: StructuralModel,
  selection: LinearFrameAnalysisSelection,
): {
  kind: "load-case" | "load-combination";
  id: string;
  factors: StructuralLoadFactor[];
  loadCases: Array<{ loadCase: StructuralLoadCase; factor: number }>;
} {
  const normalized = typeof selection === "string"
    ? { kind: "load-case" as const, id: selection }
    : selection;
  const loadCasesById = new Map((model.loadCases ?? []).map(loadCase => [loadCase.id, loadCase]));

  if (normalized.kind === "load-case") {
    const loadCase = loadCasesById.get(normalized.id);
    if (!loadCase) {
      throw new StructuralSolverError("LOAD_CASE_NOT_FOUND", "Requested load case does not exist", { loadCaseId: normalized.id });
    }
    return {
      kind: "load-case",
      id: normalized.id,
      factors: [{ loadCaseId: normalized.id, factor: 1 }],
      loadCases: [{ loadCase, factor: 1 }],
    };
  }

  if (normalized.kind !== "load-combination") {
    throw new StructuralSolverError("INVALID_ANALYSIS_SELECTION", "Analysis selection must identify a load case or load combination");
  }
  const combination = (model.loadCombinations ?? []).find(item => item.id === normalized.id);
  if (!combination) {
    throw new StructuralSolverError("LOAD_COMBINATION_NOT_FOUND", "Requested load combination does not exist", { loadCombinationId: normalized.id });
  }

  const factors = [...combination.factors].sort((a, b) => compareIds(a.loadCaseId, b.loadCaseId));
  const selected = factors.map(factor => {
    const loadCase = loadCasesById.get(factor.loadCaseId);
    if (!loadCase) {
      throw new StructuralSolverError("UNKNOWN_COMBINATION_CASE", "Load combination references a missing load case", {
        loadCombinationId: combination.id,
        loadCaseId: factor.loadCaseId,
      });
    }
    if (!Number.isFinite(factor.factor) || factor.factor === 0) {
      throw new StructuralSolverError("INVALID_COMBINATION_FACTOR", "Load combination factors must be finite and non-zero", {
        loadCombinationId: combination.id,
        loadCaseId: factor.loadCaseId,
      });
    }
    return { loadCase, factor: factor.factor };
  });

  return {
    kind: "load-combination",
    id: combination.id,
    factors,
    loadCases: selected,
  };
}

function scaleCombinationLoad(load: StructuralLoad, factor: number): StructuralLoad {
  const components = load.components.map(value => value * factor) as [number, number, number];
  const endComponents = load.endComponents?.map(value => value * factor) as [number, number, number] | undefined;
  if (!components.every(Number.isFinite) || (endComponents && !endComponents.every(Number.isFinite))) {
    throw new StructuralSolverError("COMBINATION_LOAD_OVERFLOW", "Applying the authored load-combination factor produced a non-finite load component", {
      loadId: load.id,
      factor,
    });
  }
  return {
    ...load,
    components,
    ...(endComponents ? { endComponents } : {}),
  };
}

/**
 * Deterministic linear-static 3D frame solver. The solver accepts only explicit
 * node/member connectivity and explicit material/section properties; it never
 * infers a load path or substitutes geometric dimensions for section properties.
 */
export function solveLinearStaticFrame(
  model: StructuralModel,
  levels: readonly Pick<Level, "id">[],
  selection: LinearFrameAnalysisSelection,
  options: LinearFrameSolverOptions = {},
): LinearFrameAnalysisResult {
  const tolerance = options.relativePivotTolerance ?? 1e-12;
  const maxDofs = options.maxDofs ?? 360;
  const forceTolerance = options.forceEquilibriumToleranceN ?? 1e-4;
  const momentTolerance = options.momentEquilibriumToleranceNm ?? 1e-4;
  if (!Number.isFinite(tolerance) || tolerance <= 0 || tolerance >= 1 ||
      !Number.isInteger(maxDofs) || maxDofs < 6 ||
      !Number.isFinite(forceTolerance) || forceTolerance < 0 ||
      !Number.isFinite(momentTolerance) || momentTolerance < 0) {
    throw new StructuralSolverError("INVALID_SOLVER_OPTIONS", "Solver tolerances and maximum DOFs must be finite, positive and within their supported ranges");
  }

  const issues = validateStructuralModel(model, levels);
  if (issues.length > 0) {
    throw new StructuralSolverError("INVALID_STRUCTURAL_MODEL", "Structural model validation failed: " + issues.map(issue => issue.code + " (" + issue.elementId + ")").join(", "), { issueCount: issues.length });
  }
  const resolvedSelection = resolveLoadSelection(model, selection);
  const selectedLoads = resolvedSelection.loadCases
    .flatMap(({ loadCase, factor }) => loadCase.loads.map(load => scaleCombinationLoad(load, factor)))
    .sort((a, b) => compareIds(a.id, b.id));
  const nodes = [...(model.nodes ?? [])].sort((a, b) => compareIds(a.id, b.id));
  const nodeIds = new Set(nodes.map(node => node.id));
  if (nodes.length === 0) throw new StructuralSolverError("NO_STRUCTURAL_NODES", "At least one explicitly modelled structural node is required");
  const members = memberList(model, nodes);
  if (members.length === 0) throw new StructuralSolverError("NO_FRAME_MEMBERS", "At least one connected beam or column is required for frame analysis");
  const dofCount = nodes.length * DOF_PER_NODE;
  if (dofCount > maxDofs) {
    throw new StructuralSolverError("MODEL_SIZE_LIMIT", "Dense frame solver safety limit exceeded", { dofs: dofCount, maxDofs });
  }

  const nodeIndex = new Map(nodes.map((node, index) => [node.id, index]));
  const connectedNodeIds = new Set<string>();
  for (const member of members) {
    member.startIndex = nodeIndex.get(member.startNodeId)!;
    member.endIndex = nodeIndex.get(member.endNodeId)!;
    connectedNodeIds.add(member.startNodeId);
    connectedNodeIds.add(member.endNodeId);
  }
  const isolated = nodes.filter(node => !connectedNodeIds.has(node.id));
  if (isolated.length > 0) {
    throw new StructuralSolverError("ISOLATED_NODES", "Every analysis node must connect to at least one frame member", { nodeIds: isolated.map(node => node.id).join(",") });
  }

  const memberIds = new Set(members.map(member => member.id));
  for (const load of selectedLoads) {
    if (!load.components.every(Number.isFinite) ||
        (load.endComponents !== undefined && !load.endComponents.every(Number.isFinite))) {
      throw new StructuralSolverError("INVALID_LOAD_COMPONENTS", "Load start/end components must all be finite", { loadId: load.id });
    }
    if (load.endComponents !== undefined && load.kind !== "distributed-force") {
      throw new StructuralSolverError("END_COMPONENTS_ON_NON_DISTRIBUTED_LOAD", "End intensity components are valid only for distributed member loads", { loadId: load.id });
    }
    if (load.targetKind === "member" && load.kind !== "distributed-force" && load.kind !== "point-force") {
      throw new StructuralSolverError("UNSUPPORTED_MEMBER_LOAD_KIND", "Only point-force and distributed-force loads may target frame members", { loadId: load.id });
    }
    if (load.targetKind === "node" && (load.startRatio !== undefined || load.endRatio !== undefined || load.positionRatio !== undefined)) {
      throw new StructuralSolverError("MEMBER_LOAD_LOCATION_ON_NODE", "Member load interval and position metadata cannot be applied to nodal loads", { loadId: load.id });
    }
    if (load.targetKind === "node" && load.kind === "distributed-force") {
      throw new StructuralSolverError("UNSUPPORTED_NODAL_LOAD_KIND", "Distributed forces must target a connected frame member", { loadId: load.id });
    }
    if (load.kind === "distributed-force") {
      if (load.positionRatio !== undefined) {
        throw new StructuralSolverError("DISTRIBUTED_LOAD_POINT_POSITION", "Distributed member loads cannot specify a point position", { loadId: load.id });
      }
      const startRatio = load.startRatio ?? 0;
      const endRatio = load.endRatio ?? 1;
      if (!Number.isFinite(startRatio) || !Number.isFinite(endRatio) || startRatio < 0 || endRatio > 1 || endRatio <= startRatio) {
        throw new StructuralSolverError("INVALID_MEMBER_LOAD_INTERVAL", "Distributed member load interval must satisfy 0 <= startRatio < endRatio <= 1", { loadId: load.id, startRatio, endRatio });
      }
    }
    if (load.targetKind === "member" && load.kind === "point-force") {
      if (load.startRatio !== undefined || load.endRatio !== undefined) {
        throw new StructuralSolverError("POINT_LOAD_INTERVAL_METADATA", "Member point forces cannot specify a distributed-load interval", { loadId: load.id });
      }
      if (load.positionRatio === undefined || !Number.isFinite(load.positionRatio) || load.positionRatio < 0 || load.positionRatio > 1) {
        throw new StructuralSolverError("INVALID_MEMBER_POINT_POSITION", "Member point-force position must be finite and satisfy 0 <= positionRatio <= 1", { loadId: load.id, positionRatio: load.positionRatio ?? "missing" });
      }
    }
    if (load.targetKind === "member" && !memberIds.has(load.targetId)) {
      throw new StructuralSolverError("UNSUPPORTED_MEMBER_LOAD_TARGET", "Distributed loads can target only connected beam or column frame members", { loadId: load.id, targetId: load.targetId });
    }
    if (load.targetKind === "node" && !nodeIds.has(load.targetId)) {
      throw new StructuralSolverError("UNKNOWN_LOAD_NODE", "Nodal load references an unknown analysis node", { loadId: load.id });
    }
  }

  const nodesById = new Map(nodes.map(node => [node.id, node]));
  const memberLoads = new Map<string, StructuralLoad[]>();
  const orderedLoads = selectedLoads;
  for (const load of orderedLoads) {
    if (load.targetKind === "member") {
      const list = memberLoads.get(load.targetId) ?? [];
      list.push(load);
      memberLoads.set(load.targetId, list);
    }
  }

  const globalStiffness = zeros(dofCount);
  const globalLoads = Array(dofCount).fill(0);
  const elementStates: ElementState[] = [];
  for (const member of members) {
    const startNode = nodesById.get(member.startNodeId)!;
    const endNode = nodesById.get(member.endNodeId)!;
    const state = buildElementState(member, nodePosition(startNode), nodePosition(endNode), memberLoads.get(member.id) ?? [], tolerance);
    const global = transformElementToGlobal(state);
    const globalDofs = [
      ...Array.from({ length: 6 }, (_, i) => member.startIndex * 6 + i),
      ...Array.from({ length: 6 }, (_, i) => member.endIndex * 6 + i),
    ];
    for (let i = 0; i < 12; i++) {
      globalLoads[globalDofs[i]] += global.load[i];
      for (let j = 0; j < 12; j++) globalStiffness[globalDofs[i]][globalDofs[j]] += global.stiffness[i][j];
    }
    elementStates.push(state);
  }

  for (const load of orderedLoads) {
    if (load.targetKind !== "node") continue;
    const index = nodeIndex.get(load.targetId)! * 6;
    if (load.kind === "point-force") {
      globalLoads[index] += load.components[0];
      globalLoads[index + 1] += load.components[1];
      globalLoads[index + 2] += load.components[2];
    } else if (load.kind === "moment") {
      globalLoads[index + 3] += load.components[0];
      globalLoads[index + 4] += load.components[1];
      globalLoads[index + 5] += load.components[2];
    }
  }

  // Finite authored values can still overflow while element contributions are
  // transformed and accumulated. Check the assembled system before restraint
  // reduction so fully restrained models cannot bypass these guards.
  for (let row = 0; row < dofCount; row++) {
    if (!Number.isFinite(globalLoads[row])) {
      throw new StructuralSolverError(
        "NON_FINITE_GLOBAL_LOAD",
        "Assembled global load vector contains a non-finite component after load accumulation",
        { dofIndex: row },
      );
    }
    for (let column = 0; column < dofCount; column++) {
      if (!Number.isFinite(globalStiffness[row][column])) {
        throw new StructuralSolverError(
          "NON_FINITE_GLOBAL_STIFFNESS",
          "Assembled global stiffness contains a non-finite entry after member contributions were accumulated",
          { row, column },
        );
      }
    }
  }

  const fixed = new Set<number>();
  for (const support of [...(model.supports ?? [])].sort((a, b) => compareIds(a.id, b.id))) {
    const base = nodeIndex.get(support.nodeId)! * 6;
    const flags = [support.restraints.ux, support.restraints.uy, support.restraints.uz, support.restraints.rx, support.restraints.ry, support.restraints.rz];
    flags.forEach((isFixed, dof) => { if (isFixed) fixed.add(base + dof); });
  }
  const free = Array.from({ length: dofCount }, (_, index) => index).filter(index => !fixed.has(index));
  const reducedStiffness = free.map(i => free.map(j => globalStiffness[i][j]));
  const reducedLoads = free.map(index => globalLoads[index]);
  const definiteness = diagnoseEquilibratedStiffness(reducedStiffness, tolerance);
  const estimatedCondition = estimateEquilibratedConditionNumber1(reducedStiffness);
  const solved = solveSymmetricallyEquilibrated(reducedStiffness, reducedLoads, tolerance);
  const displacements = Array(dofCount).fill(0);
  free.forEach((globalDof, index) => { displacements[globalDof] = solved.solution[index]; });

  const residual = multiplyVector(globalStiffness, displacements).map((value, index) => value - globalLoads[index]);
  const nonFiniteResidualDof = residual.findIndex(value => !Number.isFinite(value));
  if (nonFiniteResidualDof >= 0) {
    throw new StructuralSolverError(
      "NON_FINITE_GLOBAL_RESIDUAL",
      "Global stiffness-displacement residual contains a non-finite force or moment component; reactions cannot be reported",
      { dofIndex: nonFiniteResidualDof },
    );
  }
  let freeDofForceResidualMaxN = 0;
  let freeDofMomentResidualMaxNm = 0;
  for (const index of free) {
    if (index % 6 < 3) freeDofForceResidualMaxN = Math.max(freeDofForceResidualMaxN, Math.abs(residual[index]));
    else freeDofMomentResidualMaxNm = Math.max(freeDofMomentResidualMaxNm, Math.abs(residual[index]));
  }

  const nodeResults: FrameNodeResult[] = nodes.map((node, index) => {
    const base = index * 6;
    const reactions = Array.from({ length: 6 }, (_, dof) => fixed.has(base + dof) ? residual[base + dof] : 0);
    return {
      nodeId: node.id,
      displacementM: [displacements[base], displacements[base + 1], displacements[base + 2]],
      rotationRad: [displacements[base + 3], displacements[base + 4], displacements[base + 5]],
      reactionNAndNm: { forceN: reactions.slice(0, 3) as [number, number, number], momentNm: reactions.slice(3, 6) as [number, number, number] },
    };
  });

  const memberResults = elementStates.map(state => {
    const actions = recoverMemberActions(state, displacements);
    const memberEquilibrium = calculateMemberActionEquilibrium(state, actions, forceTolerance, momentTolerance);
    return {
      memberId: state.member.id,
      localStartAction: actions.start,
      localEndAction: actions.end,
      localAxes: state.axes,
      equilibrium: memberEquilibrium,
    };
  });

  const totalForce: [number, number, number] = [0, 0, 0];
  const totalMoment: [number, number, number] = [0, 0, 0];
  nodes.forEach((node, index) => {
    const base = index * 6;
    const force: Vec3 = [
      globalLoads[base] + nodeResults[index].reactionNAndNm.forceN[0],
      globalLoads[base + 1] + nodeResults[index].reactionNAndNm.forceN[1],
      globalLoads[base + 2] + nodeResults[index].reactionNAndNm.forceN[2],
    ];
    const couple: Vec3 = [
      globalLoads[base + 3] + nodeResults[index].reactionNAndNm.momentNm[0],
      globalLoads[base + 4] + nodeResults[index].reactionNAndNm.momentNm[1],
      globalLoads[base + 5] + nodeResults[index].reactionNAndNm.momentNm[2],
    ];
    const position = nodePosition(node);
    const momentFromForce = cross(position, force);
    for (let axis = 0; axis < 3; axis++) {
      totalForce[axis] += force[axis];
      totalMoment[axis] += couple[axis] + momentFromForce[axis];
    }
  });
  const nonFiniteForceComponent = totalForce.findIndex(value => !Number.isFinite(value));
  if (nonFiniteForceComponent >= 0) {
    throw new StructuralSolverError(
      "NON_FINITE_GLOBAL_EQUILIBRIUM_RESULTANT",
      "Global force resultant became non-finite while summing nodal loads and support reactions",
      { resultant: "force", component: nonFiniteForceComponent },
    );
  }
  const nonFiniteMomentComponent = totalMoment.findIndex(value => !Number.isFinite(value));
  if (nonFiniteMomentComponent >= 0) {
    throw new StructuralSolverError(
      "NON_FINITE_GLOBAL_EQUILIBRIUM_RESULTANT",
      "Global moment resultant became non-finite while summing nodal loads and support reactions",
      { resultant: "moment", component: nonFiniteMomentComponent },
    );
  }
  const forceMagnitude = norm(totalForce);
  const momentMagnitude = norm(totalMoment);
  const memberForceResidualMaxN = Math.max(0, ...memberResults.map(member => member.equilibrium.forceResidualMagnitudeN));
  const memberMomentResidualMaxNm = Math.max(0, ...memberResults.map(member => member.equilibrium.momentResidualMagnitudeNm));
  const memberActionsWithinTolerance = memberResults.every(member => member.equilibrium.withinTolerance);
  const equilibrium: FrameEquilibriumResult = {
    freeDofForceResidualMaxN,
    freeDofMomentResidualMaxNm,
    globalForceResidualN: totalForce,
    globalMomentResidualNm: totalMoment,
    globalForceResidualMagnitudeN: forceMagnitude,
    globalMomentResidualMagnitudeNm: momentMagnitude,
    memberForceResidualMaxN,
    memberMomentResidualMaxNm,
    memberActionsWithinTolerance,
    withinTolerance: freeDofForceResidualMaxN <= forceTolerance &&
      freeDofMomentResidualMaxNm <= momentTolerance &&
      forceMagnitude <= forceTolerance && momentMagnitude <= momentTolerance &&
      memberActionsWithinTolerance,
  };

  return {
    engine: "spatial-home-studio-3d-euler-bernoulli-frame",
    status: "solved-experimental",
    stability: "not-certified",
    analysisSelection: { kind: resolvedSelection.kind, id: resolvedSelection.id },
    loadCaseId: resolvedSelection.kind === "load-case" ? resolvedSelection.id : null,
    loadCombinationId: resolvedSelection.kind === "load-combination" ? resolvedSelection.id : null,
    loadFactors: resolvedSelection.factors,
    units: "SI",
    nodeResults,
    memberResults,
    equilibrium,
    numericalDiagnostics: {
      freeDofCount: free.length,
      minimumScaledPivot: solved.minimumScaledPivot,
      pivotThreshold: tolerance,
      estimatedEquilibratedConditionNumber1: estimatedCondition,
      minimumEquilibratedCholeskyPivot: definiteness.minimumCholeskyPivot,
      maximumEquilibratedSymmetryResidual: definiteness.maximumSymmetryResidual,
      reducedSystemFactorizationStatus: free.length === 0 ? "not-applicable-no-free-dofs" : "performed",
      reducedSystemSolveMethod: free.length === 0
        ? "not-applicable-no-free-dofs"
        : "symmetric-diagonal-equilibration+scaled-partial-pivot-lu",
      definitenessCheckMethod: free.length === 0
        ? "Not applicable: no free DOFs; no reduced stiffness Cholesky factorization was performed."
        : "Symmetric diagonal equilibration followed by Cholesky factorization; dimensionless pivot screening only, not a stability certificate",
      conditionEstimateMethod: free.length === 0
        ? "Not applicable: no free DOFs; no reduced stiffness condition estimate was computed."
        : "Computed 1-norm condition estimate from LU inverse columns on diagonally equilibrated reduced stiffness",
      conditioningWarning: estimatedCondition === null ? null : !Number.isFinite(estimatedCondition) ? "Condition estimate is unresolved; do not interpret the solution as numerically reliable." : estimatedCondition >= 1e10 ? "Estimated equilibrated condition number is high (>= 1e10); results may be sensitive to input precision and modelling assumptions." : null,
      pivotMetricNote: solved.minimumScaledPivot === null
        ? "Not applicable: no free DOFs; no elimination pivots were generated."
        : "Minimum scaled elimination pivot on the symmetrically equilibrated reduced stiffness; a screening metric only, not a matrix condition number or stability certificate.",
    },
    limitations: [...LIMITATIONS],
  };
}
