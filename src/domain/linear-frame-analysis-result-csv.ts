import type { LinearFrameAnalysisResult } from "./linear-static-frame-solver";

const headers = [
  "record_type", "analysis_kind", "analysis_id", "load_factors", "units", "stability",
  "equilibrium_within_tolerance", "global_force_residual_N", "global_moment_residual_Nm",
  "free_dof_count", "reduced_system_factorization_status", "reduced_system_solve_method", "minimum_scaled_pivot", "pivot_threshold", "condition_estimate_1_norm",
  "minimum_equilibrated_cholesky_pivot", "maximum_equilibrated_symmetry_residual", "definiteness_check_method",
  "entity_id", "dx_m", "dy_m", "dz_m", "rx_rad", "ry_rad", "rz_rad",
  "reaction_fx_N", "reaction_fy_N", "reaction_fz_N", "reaction_mx_Nm", "reaction_my_Nm", "reaction_mz_Nm",
  ...Array.from({ length: 6 }, (_, i) => `local_start_action_${i + 1}`),
  ...Array.from({ length: 6 }, (_, i) => `local_end_action_${i + 1}`),
  "local_axis_x_x", "local_axis_x_y", "local_axis_x_z",
  "local_axis_y_x", "local_axis_y_y", "local_axis_y_z",
  "local_axis_z_x", "local_axis_z_y", "local_axis_z_z",
  "member_local_force_residual_x_N", "member_local_force_residual_y_N", "member_local_force_residual_z_N",
  "member_local_moment_residual_x_Nm", "member_local_moment_residual_y_Nm", "member_local_moment_residual_z_Nm",
  "member_force_residual_magnitude_N", "member_moment_residual_magnitude_Nm",
  "member_action_equilibrium_within_tolerance",
  "solver_engine", "solver_status", "condition_estimate_method", "conditioning_warning",
  "pivot_metric_note", "limitations", "free_dof_force_residual_max_N",
  "free_dof_moment_residual_max_Nm", "global_force_residual_x_N", "global_force_residual_y_N",
  "global_force_residual_z_N", "global_moment_residual_x_Nm", "global_moment_residual_y_Nm",
  "global_moment_residual_z_Nm", "member_force_residual_max_N",
  "member_moment_residual_max_Nm", "member_actions_within_tolerance",
] as const;

function csvCell(value: string | number | boolean | null): string {
  if (value === null) return "";
  if (typeof value === "number") {
    if (!Number.isFinite(value)) throw new RangeError("Structural analysis export cannot contain non-finite numeric values");
    return Object.is(value, -0) ? "0" : String(value);
  }
  const text = String(value);
  // Prevent spreadsheet formula execution from model-controlled identifiers/labels.
  const safe = /^[\u0000-\u0020]*[=+@\-]/.test(text) ? "'" + text : text;
  return '"' + safe.replace(/"/g, '""') + '"';
}

function compareIds(a: string, b: string): number {
  return a < b ? -1 : a > b ? 1 : 0;
}

/** Deterministic UTF-8 CSV snapshot of the exact experimental solver result and audit metadata. */
export function linearFrameAnalysisResultToCsv(result: LinearFrameAnalysisResult): string {
  const factors = [...result.loadFactors].sort((a, b) => compareIds(a.loadCaseId, b.loadCaseId))
    .map(item => `${item.loadCaseId}=${item.factor}`).join(";");
  const audit = [
    result.engine, result.status, result.numericalDiagnostics.conditionEstimateMethod,
    result.numericalDiagnostics.conditioningWarning, result.numericalDiagnostics.pivotMetricNote,
    result.limitations.join("; "), result.equilibrium.freeDofForceResidualMaxN,
    result.equilibrium.freeDofMomentResidualMaxNm, ...result.equilibrium.globalForceResidualN,
    ...result.equilibrium.globalMomentResidualNm, result.equilibrium.memberForceResidualMaxN,
    result.equilibrium.memberMomentResidualMaxNm, result.equilibrium.memberActionsWithinTolerance,
  ];
  const metadata = [
    "analysis", result.analysisSelection.kind, result.analysisSelection.id, factors, result.units, result.stability,
    result.equilibrium.withinTolerance, result.equilibrium.globalForceResidualMagnitudeN,
    result.equilibrium.globalMomentResidualMagnitudeNm, result.numericalDiagnostics.freeDofCount,
    result.numericalDiagnostics.reducedSystemFactorizationStatus, result.numericalDiagnostics.reducedSystemSolveMethod,
    result.numericalDiagnostics.minimumScaledPivot,
    result.numericalDiagnostics.pivotThreshold, result.numericalDiagnostics.estimatedEquilibratedConditionNumber1,
    result.numericalDiagnostics.minimumEquilibratedCholeskyPivot,
    result.numericalDiagnostics.maximumEquilibratedSymmetryResidual,
    result.numericalDiagnostics.definitenessCheckMethod,
    null, ...Array(42).fill(null), ...audit,
  ];
  const rows: Array<readonly (string | number | boolean | null)[]> = [
    headers, metadata,
  ];
  for (const node of [...result.nodeResults].sort((a, b) => compareIds(a.nodeId, b.nodeId))) {
    rows.push([
      "node", result.analysisSelection.kind, result.analysisSelection.id, factors, result.units, result.stability,
      result.equilibrium.withinTolerance, result.equilibrium.globalForceResidualMagnitudeN,
      result.equilibrium.globalMomentResidualMagnitudeNm, result.numericalDiagnostics.freeDofCount,
      result.numericalDiagnostics.reducedSystemFactorizationStatus, result.numericalDiagnostics.reducedSystemSolveMethod,
      result.numericalDiagnostics.minimumScaledPivot,
      result.numericalDiagnostics.pivotThreshold, result.numericalDiagnostics.estimatedEquilibratedConditionNumber1,
      result.numericalDiagnostics.minimumEquilibratedCholeskyPivot,
      result.numericalDiagnostics.maximumEquilibratedSymmetryResidual,
      result.numericalDiagnostics.definitenessCheckMethod, node.nodeId,
      ...node.displacementM, ...node.rotationRad, ...node.reactionNAndNm.forceN, ...node.reactionNAndNm.momentNm,
      ...Array(30).fill(null), ...audit,
    ]);
  }
  for (const member of [...result.memberResults].sort((a, b) => compareIds(a.memberId, b.memberId))) {
    rows.push([
      "member", result.analysisSelection.kind, result.analysisSelection.id, factors, result.units, result.stability,
      result.equilibrium.withinTolerance, result.equilibrium.globalForceResidualMagnitudeN,
      result.equilibrium.globalMomentResidualMagnitudeNm, result.numericalDiagnostics.freeDofCount,
      result.numericalDiagnostics.reducedSystemFactorizationStatus, result.numericalDiagnostics.reducedSystemSolveMethod,
      result.numericalDiagnostics.minimumScaledPivot,
      result.numericalDiagnostics.pivotThreshold, result.numericalDiagnostics.estimatedEquilibratedConditionNumber1,
      result.numericalDiagnostics.minimumEquilibratedCholeskyPivot,
      result.numericalDiagnostics.maximumEquilibratedSymmetryResidual,
      result.numericalDiagnostics.definitenessCheckMethod, member.memberId,
      ...Array(12).fill(null), ...member.localStartAction, ...member.localEndAction,
      ...member.localAxes.x, ...member.localAxes.y, ...member.localAxes.z,
      ...member.equilibrium.localForceResidualN, ...member.equilibrium.localMomentResidualNm,
      member.equilibrium.forceResidualMagnitudeN, member.equilibrium.momentResidualMagnitudeNm,
      member.equilibrium.withinTolerance, ...audit,
    ]);
  }
  return rows.map(row => {
    if (row.length !== headers.length) throw new Error(`Structural analysis CSV row width mismatch: expected ${headers.length}, received ${row.length}`);
    return row.map(csvCell).join(",");
  }).join("\r\n") + "\r\n";
}
