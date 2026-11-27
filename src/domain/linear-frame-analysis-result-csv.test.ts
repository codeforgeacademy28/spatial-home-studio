import { describe, expect, it } from "vitest";
import { linearFrameAnalysisResultToCsv } from "./linear-frame-analysis-result-csv";
import type { LinearFrameAnalysisResult } from "./linear-static-frame-solver";

function result(overrides: Partial<LinearFrameAnalysisResult> = {}): LinearFrameAnalysisResult {
  return {
    engine: "spatial-home-studio-3d-euler-bernoulli-frame",
    status: "solved-experimental",
    stability: "not-certified",
    analysisSelection: { kind: "load-combination", id: "ULS, primary" },
    loadCaseId: null,
    loadCombinationId: "ULS, primary",
    loadFactors: [{ loadCaseId: "LIVE", factor: 1.5 }, { loadCaseId: "DEAD", factor: 1.2 }],
    units: "SI",
    nodeResults: [{
      nodeId: '=CMD("bad")',
      displacementM: [0.001, 0, -0.002],
      rotationRad: [0, 0.003, 0],
      reactionNAndNm: { forceN: [10, 20, 30], momentNm: [1, 2, 3] },
    }],
    memberResults: [{
      memberId: "B,1",
      localStartAction: [1, 2, 3, 4, 5, 6],
      localEndAction: [-1, -2, -3, -4, -5, -6],
      localAxes: { x: [1, 0, 0], y: [0, 1, 0], z: [0, 0, 1] },
      equilibrium: {
        localForceResidualN: [0.01, -0.02, 0.03],
        localMomentResidualNm: [0.04, -0.05, 0.06],
        forceResidualMagnitudeN: 0.037,
        momentResidualMagnitudeNm: 0.088,
        withinTolerance: true,
      },
    }],
    equilibrium: {
      freeDofForceResidualMaxN: 0.01,
      freeDofMomentResidualMaxNm: 0.02,
      globalForceResidualN: [0.001, -0.002, 0.003],
      globalMomentResidualNm: [0.004, -0.005, 0.006],
      globalForceResidualMagnitudeN: 0.0037,
      globalMomentResidualMagnitudeNm: 0.0088,
      memberForceResidualMaxN: 0.037,
      memberMomentResidualMaxNm: 0.088,
      memberActionsWithinTolerance: true,
      withinTolerance: true,
    },
    numericalDiagnostics: {
      freeDofCount: 6, minimumScaledPivot: 0.25, pivotThreshold: 1e-12,
      estimatedEquilibratedConditionNumber1: 12, minimumEquilibratedCholeskyPivot: 0.5,
      maximumEquilibratedSymmetryResidual: 0, reducedSystemFactorizationStatus: "performed",
      reducedSystemSolveMethod: "symmetric-diagonal-equilibration+scaled-partial-pivot-lu",
      definitenessCheckMethod: "Cholesky preflight", conditionEstimateMethod: "computed-inverse-1-norm",
      conditioningWarning: "screening warning", pivotMetricNote: "pivot is not condition",
    },
    limitations: ["experimental", "not a design check"],
    ...overrides,
  };
}

function parseCsvRow(line: string): string[] {
  const fields: string[] = [];
  let value = "";
  let quoted = false;
  for (let i = 0; i < line.length; i++) {
    const character = line[i]!;
    if (character === '"') {
      if (quoted && line[i + 1] === '"') {
        value += '"';
        i++;
      } else {
        quoted = !quoted;
      }
    } else if (character === "," && !quoted) {
      fields.push(value);
      value = "";
    } else {
      value += character;
    }
  }
  if (quoted) throw new Error("Unterminated CSV quote");
  fields.push(value);
  return fields;
}

function csvColumnCount(line: string): number {
  let count = 1;
  let quoted = false;
  for (let i = 0; i < line.length; i++) {
    if (line[i] === '"') {
      if (quoted && line[i + 1] === '"') i++;
      else quoted = !quoted;
    } else if (line[i] === "," && !quoted) count++;
  }
  if (quoted) throw new Error("Unterminated CSV quote");
  return count;
}

describe("linear frame analysis CSV", () => {
  it("exports SI node results, member actions, local axes and complete solver audit metadata", () => {
    const csv = linearFrameAnalysisResultToCsv(result());
    const header = parseCsvRow(csv.split(/\r?\n/, 1)[0]!);
    expect(header.filter(column => column === "definiteness_check_method")).toHaveLength(1);
    expect(csv).toContain('"analysis_kind","analysis_id"');
    expect(csv).toContain('"load-combination","ULS, primary"');
    expect(csv).toContain('"DEAD=1.2;LIVE=1.5"');
    expect(csv).toContain('"member","load-combination","ULS, primary"');
    expect(csv).toContain('"B,1"');
    expect(csv).toContain("local_axis_z_z");
    expect(csv).toContain("condition_estimate_method");
    expect(csv).toContain("reduced_system_factorization_status");
    expect(csv).toContain("reduced_system_solve_method");
    expect(csv).toContain("minimum_equilibrated_cholesky_pivot");
    expect(csv).toContain("maximum_equilibrated_symmetry_residual");
    expect(csv).toContain('"Cholesky preflight"');
    expect(csv).toContain('"computed-inverse-1-norm"');
    expect(csv).toContain('"screening warning"');
    expect(csv).toContain('"experimental; not a design check"');
    expect(csv).toContain("global_force_residual_x_N");
    expect(csv).toContain("0.001,-0.002,0.003,0.004,-0.005,0.006");
    expect(csv).toContain("free_dof_force_residual_max_N");
    expect(csv).toContain("member_local_force_residual_x_N");
    expect(csv).toContain("member_action_equilibrium_within_tolerance");
    expect(csv).toContain('0.01,-0.02,0.03,0.04,-0.05,0.06,0.037,0.088,"true"');
    expect(csv).toContain(",1,0,0,0,1,0,0,0,1");
  });

  it("aligns metadata audit fields with their named CSV columns", () => {
    const rows = linearFrameAnalysisResultToCsv(result()).trimEnd().split("\r\n");
    const headers = parseCsvRow(rows[0]!);
    const metadata = parseCsvRow(rows[1]!);
    expect(metadata.length).toBe(headers.length);
    expect(metadata[headers.indexOf("dx_m")]).toBe("");
    expect(metadata[headers.indexOf("solver_engine")]).toBe("spatial-home-studio-3d-euler-bernoulli-frame");
    expect(metadata[headers.indexOf("condition_estimate_method")]).toBe("computed-inverse-1-norm");
    expect(metadata[headers.indexOf("reduced_system_factorization_status")]).toBe("performed");
    expect(metadata[headers.indexOf("reduced_system_solve_method")]).toBe("symmetric-diagonal-equilibration+scaled-partial-pivot-lu");
    expect(metadata[headers.indexOf("minimum_equilibrated_cholesky_pivot")]).toBe("0.5");
    expect(metadata[headers.indexOf("member_actions_within_tolerance")]).toBe("true");
  });

  it("exports empty-system factorization metrics as blank rather than synthetic numeric values", () => {
    const base = result();
    const csv = linearFrameAnalysisResultToCsv({
      ...base,
      numericalDiagnostics: {
        ...base.numericalDiagnostics,
        freeDofCount: 0,
        reducedSystemFactorizationStatus: "not-applicable-no-free-dofs",
        reducedSystemSolveMethod: "not-applicable-no-free-dofs",
        minimumScaledPivot: null,
        estimatedEquilibratedConditionNumber1: null,
        minimumEquilibratedCholeskyPivot: null,
        maximumEquilibratedSymmetryResidual: null,
        definitenessCheckMethod: "Not applicable: no free DOFs",
        conditionEstimateMethod: "Not applicable: no free DOFs",
        conditioningWarning: null,
        pivotMetricNote: "Not applicable: no free DOFs",
      },
    });
    const rows = csv.trimEnd().split(/\r?\n/);
    const headers = parseCsvRow(rows[0]!);
    const metadata = parseCsvRow(rows[1]!);
    expect(metadata[headers.indexOf("reduced_system_factorization_status")]).toBe("not-applicable-no-free-dofs");
    expect(metadata[headers.indexOf("reduced_system_solve_method")]).toBe("not-applicable-no-free-dofs");
    for (const column of ["minimum_scaled_pivot", "condition_estimate_1_norm", "minimum_equilibrated_cholesky_pivot", "maximum_equilibrated_symmetry_residual"]) {
      expect(metadata[headers.indexOf(column)]).toBe("");
    }
    expect(metadata[headers.indexOf("definiteness_check_method")]).toBe("Not applicable: no free DOFs");
  });

  it("sorts node and member records by ID independent of input order", () => {
    const base = result();
    const node = { ...base.nodeResults[0]!, nodeId: "A-node" };
    const member = { ...base.memberResults[0]!, memberId: "A-member" };
    const first = linearFrameAnalysisResultToCsv({ ...base, nodeResults: [base.nodeResults[0]!, node], memberResults: [base.memberResults[0]!, member] });
    const second = linearFrameAnalysisResultToCsv({ ...base, nodeResults: [node, base.nodeResults[0]!], memberResults: [member, base.memberResults[0]!] });
    expect(first).toBe(second);
  });

  it("neutralizes spreadsheet formulas in model-controlled IDs", () => {
    const csv = linearFrameAnalysisResultToCsv(result());
    expect(csv).toContain(',"\'=CMD(""bad"")",');
  });

  it("rejects non-finite solver values rather than exporting misleading blanks", () => {
    const base = result();
    const node = { ...base.nodeResults[0]!, displacementM: [Number.NaN, 0, 0] as const };
    expect(() => linearFrameAnalysisResultToCsv({ ...base, nodeResults: [node] })).toThrow(/non-finite/);
  });

  it("rejects non-finite member-action diagnostics", () => {
    const base = result();
    const member = {
      ...base.memberResults[0]!,
      equilibrium: { ...base.memberResults[0]!.equilibrium, momentResidualMagnitudeNm: Number.POSITIVE_INFINITY },
    };
    expect(() => linearFrameAnalysisResultToCsv({ ...base, memberResults: [member] })).toThrow(/non-finite/);
  });

  it("emits the same number of fields in every row", () => {
    const rows = linearFrameAnalysisResultToCsv(result()).trimEnd().split("\r\n").map(csvColumnCount);
    expect(new Set(rows).size).toBe(1);
  });
});
