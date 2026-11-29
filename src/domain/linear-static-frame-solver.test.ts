import { describe, expect, it } from "vitest";
import {
  solveLinearStaticFrame,
  estimateEquilibratedConditionNumber1,
  diagnoseEquilibratedStiffness,
  StructuralSolverError,
} from "./linear-static-frame-solver";
import type { StructuralModel, StructuralSupportRestraints } from "./structural-model";
import { axialBarClosedForm, cantileverMemberPointLoadClosedForm, fixedFixedUniformLoadClosedForm, simplySupportedMidspanPointLoadClosedForm, simplySupportedUniformLoadClosedForm } from "./structural-closed-form-benchmarks";

const LEVELS = [{ id: "L0" }];
const MATERIAL = {
  id: "steel", name: "Benchmark steel", category: "steel" as const,
  densityKgPerM3: 7850, elasticModulusPa: 200e9, poissonRatio: 0.3,
};
const SECTION = {
  id: "section", name: "Benchmark section", areaM2: 0.01,
  inertiaYM4: 8e-6, inertiaZM4: 1.2e-5, torsionalConstantM4: 2e-5,
};
const FREE: StructuralSupportRestraints = {
  ux: false, uy: false, uz: false, rx: false, ry: false, rz: false,
};
const FIXED: StructuralSupportRestraints = {
  ux: true, uy: true, uz: true, rx: true, ry: true, rz: true,
};

function support(id: string, nodeId: string, restraints: StructuralSupportRestraints) {
  return { id, nodeId, kind: "custom" as const, restraints };
}

function expectStructuralErrorCode(run: () => unknown, code: string): void {
  try {
    run();
    throw new Error("Expected StructuralSolverError " + code);
  } catch (error) {
    expect(error).toBeInstanceOf(StructuralSolverError);
    expect((error as StructuralSolverError).code).toBe(code);
  }
}

function expectReferenceClose(actual: number, expected: number): void {
  const tolerance = Math.max(1e-7, Math.abs(expected) * 1e-8);
  expect(Math.abs(actual - expected)).toBeLessThanOrEqual(tolerance);
}

function expectMemberActionsBalanced(result: ReturnType<typeof solveLinearStaticFrame>): void {
  expect(result.equilibrium.memberActionsWithinTolerance).toBe(true);
  for (const member of result.memberResults) {
    expect(member.equilibrium.withinTolerance).toBe(true);
    expect(member.equilibrium.forceResidualMagnitudeN).toBeLessThanOrEqual(1e-4);
    expect(member.equilibrium.momentResidualMagnitudeNm).toBeLessThanOrEqual(1e-4);
  }
}

function beamModel(
  nodes: StructuralModel["nodes"],
  beams: NonNullable<StructuralModel["beams"]>,
  connections: NonNullable<StructuralModel["connections"]>,
  supports: NonNullable<StructuralModel["supports"]>,
  loads: NonNullable<StructuralModel["loadCases"]>[number]["loads"],
): StructuralModel {
  return {
    columns: [], beams, foundations: [], nodes, connections, supports,
    materials: [MATERIAL], sections: [SECTION],
    loadCases: [{ id: "LC1", name: "Benchmark", category: "other", loads }],
  };
}

function oneBeam(length: number, supports: NonNullable<StructuralModel["supports"]>, loads: NonNullable<StructuralModel["loadCases"]>[number]["loads"], releases?: { start?: { rx: boolean; ry: boolean; rz: boolean }; end?: { rx: boolean; ry: boolean; rz: boolean } }): StructuralModel {
  const nodes = [
    { id: "n0", levelId: "L0", position: [0, 0] as const, elevation: 0 },
    { id: "n1", levelId: "L0", position: [length, 0] as const, elevation: 0 },
  ];
  const beams = [{
    id: "b1", levelId: "L0", start: [0, 0] as const, end: [length, 0] as const,
    width: 0.1, depth: 0.2, baseElevation: 0, materialId: "steel", sectionId: "section",
  }];
  const connections = [
    { id: "c0", nodeId: "n0", memberKind: "beam" as const, memberId: "b1", memberEnd: "start" as const, type: "rigid" as const, endReleases: releases?.start },
    { id: "c1", nodeId: "n1", memberKind: "beam" as const, memberId: "b1", memberEnd: "end" as const, type: "rigid" as const, endReleases: releases?.end },
  ];
  return beamModel(nodes, beams, connections, supports, loads);
}

describe("experimental deterministic 3D linear-static frame solver", () => {
  it("matches exact 1-norm condition numbers for known-spectrum equilibrated matrices", () => {
    // Eigenvalues are 1-rho and 1+rho; the 1-norm condition number is
    // (1+rho)/(1-rho) for this symmetric 2x2 matrix.
    expect(estimateEquilibratedConditionNumber1([[1, 0.5], [0.5, 1]])).toBeCloseTo(3, 10);
    expect(estimateEquilibratedConditionNumber1([[1, 0.9], [0.9, 1]])).toBeCloseTo(19, 9);
  });

  it("returns null rather than a synthetic condition estimate for an empty reduced system", () => {
    expect(estimateEquilibratedConditionNumber1([])).toBeNull();
    expect(diagnoseEquilibratedStiffness([])).toEqual({ minimumCholeskyPivot: null, maximumSymmetryResidual: null });
  });

  it("returns an unresolved estimate for malformed or singular matrices", () => {
    expect(estimateEquilibratedConditionNumber1([[1, 2], [2]])).toBe(Number.POSITIVE_INFINITY);
    expect(estimateEquilibratedConditionNumber1([[1, 1], [1, 1]])).toBe(Number.POSITIVE_INFINITY);
  });

  it("keeps equilibrated condition estimates stable when finite stiffness scales overflow or underflow direct diagonal products", () => {
    // Diagonal products are 4e400 and 4e-400 respectively, so a direct
    // sqrt(diagonal[i] * diagonal[j]) loses a well-conditioned matrix.
    // Diagonal equilibration yields [[1, 1/8], [1/8, 1]], whose exact
    // induced 1-norm condition number is 9/7.
    for (const scale of [1e200, 1e-200]) {
      const estimate = estimateEquilibratedConditionNumber1([
        [scale, 0.25 * scale],
        [0.25 * scale, 4 * scale],
      ]);
      expect(estimate).toBeCloseTo(9 / 7, 10);
    }
  });

  it("reports positive-definite equilibrated stiffness and its minimum Cholesky pivot", () => {
    const result = diagnoseEquilibratedStiffness([[4, 2], [2, 3]]);
    expect(result.minimumCholeskyPivot).toBeCloseTo(2 / 3, 12);
    expect(result.maximumSymmetryResidual).toBe(0);
  });

  it("classifies a zero diagonal degree of freedom as a mechanism", () => {
    expectStructuralErrorCode(() => diagnoseEquilibratedStiffness([[0, 0], [0, 1]]), "SINGULAR_OR_MECHANISM");
  });

  it("rejects an indefinite reduced stiffness instead of solving it as an ordinary frame", () => {
    expectStructuralErrorCode(() => diagnoseEquilibratedStiffness([[1, 2], [2, 1]]), "NON_POSITIVE_DEFINITE_STIFFNESS");
  });

  it("rejects a zero or near-zero equilibrated Cholesky pivot as a mechanism", () => {
    expectStructuralErrorCode(() => diagnoseEquilibratedStiffness([[1, 1], [1, 1]]), "SINGULAR_OR_MECHANISM");
    expectStructuralErrorCode(() => diagnoseEquilibratedStiffness([[1, 1 - 1e-13], [1 - 1e-13, 1]]), "SINGULAR_OR_MECHANISM");
  });

  it("rejects material asymmetry in the reduced stiffness matrix", () => {
    expectStructuralErrorCode(() => diagnoseEquilibratedStiffness([[1, 0.1], [0.2, 1]]), "NON_SYMMETRIC_STIFFNESS");
  });

  it("keeps the Cholesky preflight scale-invariant for extreme finite stiffness magnitudes", () => {
    for (const scale of [1e200, 1e-200]) {
      const result = diagnoseEquilibratedStiffness([
        [scale, 0.25 * scale],
        [0.25 * scale, 4 * scale],
      ]);
      expect(result.minimumCholeskyPivot).toBeCloseTo(63 / 64, 12);
      expect(result.maximumSymmetryResidual).toBe(0);
    }
  });

  it("marks factorization and conditioning diagnostics not applicable when every DOF is restrained", () => {
    const model = oneBeam(2, [
      support("s0", "n0", FIXED),
      support("s1", "n1", FIXED),
    ], []);
    const result = solveLinearStaticFrame(model, LEVELS, "LC1");
    expect(result.numericalDiagnostics.freeDofCount).toBe(0);
    expect(result.numericalDiagnostics.reducedSystemFactorizationStatus).toBe("not-applicable-no-free-dofs");
    expect(result.numericalDiagnostics.reducedSystemSolveMethod).toBe("not-applicable-no-free-dofs");
    expect(result.numericalDiagnostics.minimumScaledPivot).toBeNull();
    expect(result.numericalDiagnostics.estimatedEquilibratedConditionNumber1).toBeNull();
    expect(result.numericalDiagnostics.minimumEquilibratedCholeskyPivot).toBeNull();
    expect(result.numericalDiagnostics.maximumEquilibratedSymmetryResidual).toBeNull();
    expect(result.numericalDiagnostics.conditioningWarning).toBeNull();
    expect(result.numericalDiagnostics.definitenessCheckMethod).toContain("Not applicable");
    expect(result.numericalDiagnostics.conditionEstimateMethod).toContain("Not applicable");
    expect(result.equilibrium.withinTolerance).toBe(true);
    expect(result.nodeResults.every(node => node.displacementM.every(value => value === 0) && node.rotationRad.every(value => value === 0))).toBe(true);
  });

  it("matches the closed-form axial bar displacement and support reaction", () => {
    const length = 2;
    const force = 1000;
    const model = oneBeam(length, [
      support("s0", "n0", FIXED),
      support("s1", "n1", { ...FIXED, ux: false }),
    ], [{ id: "p", targetKind: "node", targetId: "n1", kind: "point-force", components: [force, 0, 0] }]);
    const result = solveLinearStaticFrame(model, LEVELS, "LC1");
    expectMemberActionsBalanced(result);
    const tip = result.nodeResults.find(node => node.nodeId === "n1")!;
    expect(tip.displacementM[0]).toBeCloseTo(force * length / (MATERIAL.elasticModulusPa * SECTION.areaM2), 11);
    expect(result.nodeResults.find(node => node.nodeId === "n0")!.reactionNAndNm.forceN[0]).toBeCloseTo(-force, 7);
    expect(result.equilibrium.withinTolerance).toBe(true);
    expect(result.memberResults[0].localStartAction[0]).toBeCloseTo(-force, 7);
    expect(result.numericalDiagnostics.reducedSystemSolveMethod).toBe("symmetric-diagonal-equilibration+scaled-partial-pivot-lu");
    expect(result.numericalDiagnostics.estimatedEquilibratedConditionNumber1).toBeGreaterThanOrEqual(1);
    expect(Number.isFinite(result.numericalDiagnostics.estimatedEquilibratedConditionNumber1)).toBe(true);
    expect(result.numericalDiagnostics.conditionEstimateMethod).toContain("Computed 1-norm");
    expect(result.numericalDiagnostics.minimumEquilibratedCholeskyPivot).toBeGreaterThan(1e-12);
    expect(result.numericalDiagnostics.maximumEquilibratedSymmetryResidual).toBeLessThanOrEqual(64 * Number.EPSILON * result.numericalDiagnostics.freeDofCount);
    expect(result.numericalDiagnostics.definitenessCheckMethod).toContain("Cholesky");
    expect(result.numericalDiagnostics.conditioningWarning).toBeNull();
  });

  it("keeps cantilever displacement invariant when stiffness and applied load are scaled together across extreme finite ranges", () => {
    const length = 2;
    const force = -1_000;
    const expected = force * length ** 3 / (3 * MATERIAL.elasticModulusPa * SECTION.inertiaYM4);
    for (const factor of [1e140, 1e-140]) {
      const base = oneBeam(length, [support("fixed", "n0", FIXED)], [{
        id: "scaled-tip",
        targetKind: "node",
        targetId: "n1",
        kind: "point-force",
        components: [0, 0, force * factor],
      }]);
      const scaledModel: StructuralModel = {
        ...base,
        materials: (base.materials ?? []).map(material => ({
          ...material,
          elasticModulusPa: material.elasticModulusPa * factor,
        })),
      };
      const result = solveLinearStaticFrame(scaledModel, LEVELS, "LC1");
      const tip = result.nodeResults.find(node => node.nodeId === "n1")!;
      expect(Number.isFinite(tip.displacementM[2])).toBe(true);
      expect(tip.displacementM[2]).toBeCloseTo(expected, 9);
      expect(result.numericalDiagnostics.reducedSystemSolveMethod)
        .toBe("symmetric-diagonal-equilibration+scaled-partial-pivot-lu");
      expect(Number.isFinite(result.numericalDiagnostics.minimumScaledPivot)).toBe(true);
      expect(Number.isFinite(result.numericalDiagnostics.estimatedEquilibratedConditionNumber1)).toBe(true);
    }
  });

  it("rejects a finite load that overflows while being scaled into equilibrated coordinates", () => {
    const base = oneBeam(2, [support("fixed", "n0", FIXED)], [{
      id: "overflow-equilibrated-load",
      targetKind: "node",
      targetId: "n1",
      kind: "point-force",
      components: [0, 0, 1e300],
    }]);
    const scaledModel: StructuralModel = {
      ...base,
      materials: (base.materials ?? []).map(material => ({
        ...material,
        elasticModulusPa: material.elasticModulusPa * 1e-150,
      })),
    };
    expectStructuralErrorCode(
      () => solveLinearStaticFrame(scaledModel, LEVELS, "LC1"),
      "NON_FINITE_EQUILIBRATED_LOAD",
    );
  });

  it("rejects a non-zero reduced load that underflows to zero during equilibration", () => {
    const base = oneBeam(2, [support("fixed", "n0", FIXED)], [{
      id: "underflow-equilibrated-load",
      targetKind: "node",
      targetId: "n1",
      kind: "point-force",
      components: [0, 0, 1e-200],
    }]);
    const scaledModel: StructuralModel = {
      ...base,
      materials: (base.materials ?? []).map(material => ({
        ...material,
        elasticModulusPa: material.elasticModulusPa * 1e288,
      })),
    };
    expectStructuralErrorCode(
      () => solveLinearStaticFrame(scaledModel, LEVELS, "LC1"),
      "UNDERFLOW_EQUILIBRATED_LOAD",
    );
  });

  it("rejects a non-zero equilibrated displacement that underflows during physical SI recovery", () => {
    const base = oneBeam(2, [support("fixed", "n0", FIXED)], [{
      id: "underflow-recovered-displacement",
      targetKind: "node",
      targetId: "n1",
      kind: "point-force",
      components: [0, 0, 1e-200],
    }]);
    const scaledModel: StructuralModel = {
      ...base,
      materials: (base.materials ?? []).map(material => ({
        ...material,
        elasticModulusPa: material.elasticModulusPa * 1e189,
      })),
    };
    expectStructuralErrorCode(
      () => solveLinearStaticFrame(scaledModel, LEVELS, "LC1"),
      "UNDERFLOW_RECOVERED_DISPLACEMENT",
    );
  });

  it("rejects a non-finite physical displacement during unscaling instead of returning an invalid result", () => {
    const base = oneBeam(2, [support("fixed", "n0", FIXED)], [{
      id: "overflow-displacement",
      targetKind: "node",
      targetId: "n1",
      kind: "point-force",
      components: [0, 0, 1e15],
    }]);
    const scaledModel: StructuralModel = {
      ...base,
      materials: (base.materials ?? []).map(material => ({
        ...material,
        elasticModulusPa: material.elasticModulusPa * 1e-300,
      })),
    };
    expectStructuralErrorCode(
      () => solveLinearStaticFrame(scaledModel, LEVELS, "LC1"),
      "NON_FINITE_DISPLACEMENT",
    );
  });

  it("maps a diagonal plan-axis axial bar through global loads, local axes, displacements and reactions", () => {
    const length = 2;
    const force = 1_000;
    const reference = axialBarClosedForm({
      forceN: force,
      lengthM: length,
      areaM2: SECTION.areaM2,
      elasticModulusPa: MATERIAL.elasticModulusPa,
    });

    // Rotate the same axial member through several plan orientations. The
    // physical response is invariant; only its global vector components rotate.
    for (const angle of [Math.PI / 4, Math.PI / 2, 3 * Math.PI / 4]) {
      const directionX = Math.cos(angle);
      const directionZ = Math.sin(angle);
      const endX = length * directionX;
      const endZ = length * directionZ;
      const nodes = [
        { id: "n0", levelId: "L0", position: [0, 0] as const, elevation: 0 },
        { id: "n1", levelId: "L0", position: [endX, endZ] as const, elevation: 0 },
      ];
      const beams = [{
        id: "diagonal-bar", levelId: "L0", start: [0, 0] as const, end: [endX, endZ] as const,
        width: 0.1, depth: 0.2, baseElevation: 0, materialId: "steel", sectionId: "section",
      }];
      const connections = [
        { id: "start", nodeId: "n0", memberKind: "beam" as const, memberId: "diagonal-bar", memberEnd: "start" as const, type: "rigid" as const },
        { id: "end", nodeId: "n1", memberKind: "beam" as const, memberId: "diagonal-bar", memberEnd: "end" as const, type: "rigid" as const },
      ];
      const model = beamModel(nodes, beams, connections, [support("fixed", "n0", FIXED)], [{
        id: "global-axial-force", targetKind: "node", targetId: "n1", kind: "point-force",
        components: [force * directionX, 0, force * directionZ],
      }]);

      const result = solveLinearStaticFrame(model, LEVELS, "LC1");
      expectMemberActionsBalanced(result);
      const tip = result.nodeResults.find(node => node.nodeId === "n1")!;
      const base = result.nodeResults.find(node => node.nodeId === "n0")!;
      const member = result.memberResults[0]!;

      expect(tip.displacementM[0]).toBeCloseTo(reference.displacementMagnitudeM * directionX, 11);
      expect(tip.displacementM[1]).toBeCloseTo(0, 11);
      expect(tip.displacementM[2]).toBeCloseTo(reference.displacementMagnitudeM * directionZ, 11);
      expect(base.reactionNAndNm.forceN[0]).toBeCloseTo(-force * directionX, 7);
      expect(base.reactionNAndNm.forceN[1]).toBeCloseTo(0, 7);
      expect(base.reactionNAndNm.forceN[2]).toBeCloseTo(-force * directionZ, 7);

      expect(member.localAxes.x[0]).toBeCloseTo(directionX, 11);
      expect(member.localAxes.x[1]).toBeCloseTo(0, 11);
      expect(member.localAxes.x[2]).toBeCloseTo(directionZ, 11);
      expect(member.localStartAction[0]).toBeCloseTo(-force, 7);
      expect(member.localEndAction[0]).toBeCloseTo(force, 7);
      for (const index of [1, 2, 3, 4, 5]) {
        expect(Math.abs(member.localStartAction[index])).toBeLessThanOrEqual(1e-7);
        expect(Math.abs(member.localEndAction[index])).toBeLessThanOrEqual(1e-7);
      }
      expect(result.equilibrium.withinTolerance).toBe(true);
    }
  });

  it("matches the cantilever tip deflection under a transverse point load", () => {
    const length = 2;
    const force = -1000;
    const model = oneBeam(length, [support("fixed", "n0", FIXED)], [
      { id: "tip", targetKind: "node", targetId: "n1", kind: "point-force", components: [0, 0, force] },
    ]);
    const result = solveLinearStaticFrame(model, LEVELS, "LC1");
    expectMemberActionsBalanced(result);
    const tip = result.nodeResults.find(node => node.nodeId === "n1")!;
    const expected = force * length ** 3 / (3 * MATERIAL.elasticModulusPa * SECTION.inertiaYM4);
    expect(tip.displacementM[2]).toBeCloseTo(expected, 10);
    expect(result.nodeResults[0].reactionNAndNm.forceN[2]).toBeCloseTo(-force, 7);
    expect(result.equilibrium.withinTolerance).toBe(true);
  });

  it("matches the cantilever tip deflection and equilibrium for a partial-span uniform load", () => {
    const length = 3;
    const q = -400;
    const startRatio = 0.25;
    const endRatio = 0.75;
    const a = length * startRatio;
    const b = length * endRatio;
    const model = oneBeam(length, [support("fixed", "n0", FIXED)], [
      { id: "partial-udl", targetKind: "member", targetId: "b1", kind: "distributed-force", components: [0, 0, q], startRatio, endRatio },
    ]);
    const result = solveLinearStaticFrame(model, LEVELS, "LC1");
    expectMemberActionsBalanced(result);
    const tip = result.nodeResults.find(node => node.nodeId === "n1")!;
    const expected = q * (length * (b ** 3 - a ** 3) - (b ** 4 - a ** 4) / 4) /
      (6 * MATERIAL.elasticModulusPa * SECTION.inertiaYM4);
    expect(tip.displacementM[2]).toBeCloseTo(expected, 10);
    expect(result.nodeResults[0].reactionNAndNm.forceN[2]).toBeCloseTo(-q * (b - a), 7);
    expect(result.equilibrium.withinTolerance).toBe(true);
  });

  it("matches the analytical cantilever response for linearly varying member load intensity", () => {
    const length = 3;
    const startIntensity = -100;
    const endIntensity = -300;
    const model = oneBeam(length, [support("fixed", "n0", FIXED)], [
      {
        id: "varying-udl", targetKind: "member", targetId: "b1",
        kind: "distributed-force", components: [0, 0, startIntensity],
        endComponents: [0, 0, endIntensity],
      },
    ]);
    const result = solveLinearStaticFrame(model, LEVELS, "LC1");
    expectMemberActionsBalanced(result);
    const tip = result.nodeResults.find(node => node.nodeId === "n1")!;
    const expected = (4 * startIntensity + 11 * endIntensity) * length ** 4 /
      (120 * MATERIAL.elasticModulusPa * SECTION.inertiaYM4);
    expect(tip.displacementM[2]).toBeCloseTo(expected, 10);
    expect(result.nodeResults[0].reactionNAndNm.forceN[2]).toBeCloseTo(
      -(startIntensity + endIntensity) * length / 2, 7,
    );
    expect(result.equilibrium.withinTolerance).toBe(true);
  });

  it("matches cantilever interior member-point-load displacement, rotation, reactions and end action to a closed-form oracle", () => {
    const length = 3;
    const force = -1000;
    const positionRatio = 0.4;
    const reference = cantileverMemberPointLoadClosedForm({
      load: Math.abs(force), lengthM: length, positionRatio,
      elasticModulusPa: MATERIAL.elasticModulusPa, inertiaM4: SECTION.inertiaYM4,
    });
    const model = oneBeam(length, [support("fixed", "n0", FIXED)], [
      { id: "member-point", targetKind: "member", targetId: "b1", kind: "point-force", components: [0, 0, force], positionRatio },
    ]);
    const result = solveLinearStaticFrame(model, LEVELS, "LC1");
    expectMemberActionsBalanced(result);
    const tip = result.nodeResults.find(node => node.nodeId === "n1")!;
    const fixed = result.nodeResults.find(node => node.nodeId === "n0")!;
    const member = result.memberResults[0]!;

    expect(Math.abs(tip.displacementM[2])).toBeCloseTo(reference.tipDeflectionMagnitudeM, 10);
    expect(Math.abs(tip.rotationRad[1])).toBeCloseTo(reference.tipRotationMagnitudeRad, 10);
    expect(Math.abs(fixed.reactionNAndNm.forceN[2])).toBeCloseTo(reference.supportShearMagnitudeN, 7);
    expect(Math.abs(fixed.reactionNAndNm.momentNm[1])).toBeCloseTo(reference.supportMomentMagnitudeNm, 7);
    expect(Math.abs(member.localStartAction[4])).toBeCloseTo(reference.supportMomentMagnitudeNm, 7);
    expect(result.equilibrium.withinTolerance).toBe(true);
    expect(result.equilibrium.globalForceResidualMagnitudeN).toBeLessThanOrEqual(1e-4);
    expect(result.equilibrium.globalMomentResidualMagnitudeNm).toBeLessThanOrEqual(1e-4);
  });

  it("rejects an out-of-span ratio in the cantilever member-point-load oracle", () => {
    expect(() => cantileverMemberPointLoadClosedForm({
      load: 1000, lengthM: 3, positionRatio: 1.01,
      elasticModulusPa: MATERIAL.elasticModulusPa, inertiaM4: SECTION.inertiaYM4,
    })).toThrow(/position ratio.*\[0, 1\]/);
  });

  it("rejects member point forces without a finite in-span position", () => {
    const missing = oneBeam(3, [support("fixed", "n0", FIXED)], [
      { id: "missing-position", targetKind: "member", targetId: "b1", kind: "point-force", components: [0, 0, -1000] },
    ]);
    const outside = oneBeam(3, [support("fixed", "n0", FIXED)], [
      { id: "outside-position", targetKind: "member", targetId: "b1", kind: "point-force", components: [0, 0, -1000], positionRatio: 1.1 },
    ]);
    expect(() => solveLinearStaticFrame(missing, LEVELS, "LC1")).toThrowError(
      expect.objectContaining({ code: "INVALID_STRUCTURAL_MODEL" }),
    );
    expect(() => solveLinearStaticFrame(outside, LEVELS, "LC1")).toThrowError(
      expect.objectContaining({ code: "INVALID_STRUCTURAL_MODEL" }),
    );
  });

  it("rejects invalid partial-span distributed-load intervals", () => {
    const model = oneBeam(3, [support("fixed", "n0", FIXED)], [
      { id: "bad-interval", targetKind: "member", targetId: "b1", kind: "distributed-force", components: [0, 0, -100], startRatio: 0.8, endRatio: 0.2 },
    ]);
    expect(() => solveLinearStaticFrame(model, LEVELS, "LC1")).toThrowError(
      expect.objectContaining({ code: "INVALID_STRUCTURAL_MODEL" }),
    );
  });

  it("matches the cantilever closed-form tip deflection under a uniform member load", () => {
    const length = 3;
    const q = -400;
    const model = oneBeam(length, [support("fixed", "n0", FIXED)], [
      { id: "udl", targetKind: "member", targetId: "b1", kind: "distributed-force", components: [0, 0, q] },
    ]);
    const result = solveLinearStaticFrame(model, LEVELS, "LC1");
    expectMemberActionsBalanced(result);
    const tip = result.nodeResults.find(node => node.nodeId === "n1")!;
    const expected = q * length ** 4 / (8 * MATERIAL.elasticModulusPa * SECTION.inertiaYM4);
    expect(tip.displacementM[2]).toBeCloseTo(expected, 10);
    expect(result.equilibrium.withinTolerance).toBe(true);
  });

  it("matches a simply supported beam with a central point load", () => {
    const length = 4;
    const force = -1200;
    const nodes = [
      { id: "n0", levelId: "L0", position: [0, 0] as const, elevation: 0 },
      { id: "n1", levelId: "L0", position: [length / 2, 0] as const, elevation: 0 },
      { id: "n2", levelId: "L0", position: [length, 0] as const, elevation: 0 },
    ];
    const beams = [
      { id: "b1", levelId: "L0", start: [0, 0] as const, end: [length / 2, 0] as const, width: 0.1, depth: 0.2, baseElevation: 0, materialId: "steel", sectionId: "section" },
      { id: "b2", levelId: "L0", start: [length / 2, 0] as const, end: [length, 0] as const, width: 0.1, depth: 0.2, baseElevation: 0, materialId: "steel", sectionId: "section" },
    ];
    const connections = [
      { id: "c0", nodeId: "n0", memberKind: "beam" as const, memberId: "b1", memberEnd: "start" as const, type: "rigid" as const },
      { id: "c1", nodeId: "n1", memberKind: "beam" as const, memberId: "b1", memberEnd: "end" as const, type: "rigid" as const },
      { id: "c2", nodeId: "n1", memberKind: "beam" as const, memberId: "b2", memberEnd: "start" as const, type: "rigid" as const },
      { id: "c3", nodeId: "n2", memberKind: "beam" as const, memberId: "b2", memberEnd: "end" as const, type: "rigid" as const },
    ];
    const supports = [
      support("pin", "n0", { ...FREE, ux: true, uy: true, uz: true, rx: true }),
      support("roller", "n2", { ...FREE, uy: true, uz: true, rx: true }),
    ];
    const model = beamModel(nodes, beams, connections, supports, [
      { id: "mid", targetKind: "node", targetId: "n1", kind: "point-force", components: [0, force, 0] },
    ]);
    const result = solveLinearStaticFrame(model, LEVELS, "LC1");
    expectMemberActionsBalanced(result);
    const middle = result.nodeResults.find(node => node.nodeId === "n1")!;
    const expected = force * length ** 3 / (48 * MATERIAL.elasticModulusPa * SECTION.inertiaZM4);
    expect(middle.displacementM[1]).toBeCloseTo(expected, 10);
    expect(result.nodeResults[0].reactionNAndNm.forceN[1]).toBeCloseTo(-force / 2, 7);
    expect(result.nodeResults[2].reactionNAndNm.forceN[1]).toBeCloseTo(-force / 2, 7);
    expect(result.equilibrium.withinTolerance).toBe(true);
  });

  it("condenses a released local bending rotation and recovers zero end moment", () => {
    const length = 2;
    const force = -1000;
    const model = oneBeam(length, [
      support("fixed", "n0", FIXED),
      support("tip-rotation", "n1", { ...FREE, rz: true }),
    ], [
      { id: "tip", targetKind: "node", targetId: "n1", kind: "point-force", components: [0, 0, force] },
    ], { end: { rx: false, ry: false, rz: true } });
    const result = solveLinearStaticFrame(model, LEVELS, "LC1");
    expectMemberActionsBalanced(result);
    const expected = force * length ** 3 / (3 * MATERIAL.elasticModulusPa * SECTION.inertiaYM4);
    expect(result.nodeResults.find(node => node.nodeId === "n1")!.displacementM[2]).toBeCloseTo(expected, 10);
    expect(result.memberResults[0].localEndAction[5]).toBeCloseTo(0, 8);
  });

  it("honours user-controlled member local-axis roll", () => {
    const length = 2;
    const force = -1000;
    const base = oneBeam(length, [support("fixed", "n0", FIXED)], [
      { id: "tip", targetKind: "node", targetId: "n1", kind: "point-force", components: [0, 0, force] },
    ]);
    const rolled: StructuralModel = {
      ...base,
      beams: [{ ...base.beams[0], localAxisRollRadians: Math.PI / 2 }],
    };
    const result = solveLinearStaticFrame(rolled, LEVELS, "LC1");
    expectMemberActionsBalanced(result);
    const expected = force * length ** 3 / (3 * MATERIAL.elasticModulusPa * SECTION.inertiaZM4);
    expect(result.nodeResults.find(node => node.nodeId === "n1")!.displacementM[2]).toBeCloseTo(expected, 10);
  });

  it("maps vertical column geometry into global elevation and solves axial shortening", () => {
    const length = 3;
    const force = -1500;
    const model: StructuralModel = {
      columns: [{
        id: "column", levelId: "L0", center: [0, 0], width: 0.1, depth: 0.2,
        height: length, baseElevation: 0, materialId: "steel", sectionId: "section",
      }],
      beams: [], foundations: [],
      nodes: [
        { id: "base", levelId: "L0", position: [0, 0], elevation: 0 },
        { id: "top", levelId: "L1", position: [0, 0], elevation: length },
      ],
      connections: [
        { id: "base-connection", nodeId: "base", memberKind: "column", memberId: "column", memberEnd: "base", type: "rigid" },
        { id: "top-connection", nodeId: "top", memberKind: "column", memberId: "column", memberEnd: "top", type: "rigid" },
      ],
      supports: [
        support("base-support", "base", FIXED),
        support("top-lateral", "top", { ...FIXED, uy: false }),
      ],
      materials: [MATERIAL], sections: [SECTION],
      loadCases: [{
        id: "LC1", name: "Column compression", category: "other",
        loads: [{ id: "axial", targetKind: "node", targetId: "top", kind: "point-force", components: [0, force, 0] }],
      }],
    };
    const result = solveLinearStaticFrame(model, [{ id: "L0" }, { id: "L1" }], "LC1");
    expectMemberActionsBalanced(result);
    const top = result.nodeResults.find(node => node.nodeId === "top")!;
    expect(top.displacementM[1]).toBeCloseTo(force * length / (MATERIAL.elasticModulusPa * SECTION.areaM2), 10);
  });

  it("applies authored load-combination factors to nodal, member-point and varying member loads", () => {
    const length = 3;
    const pointPosition = 0.4;
    const base = oneBeam(length, [support("fixed", "n0", FIXED)], []);
    const model: StructuralModel = {
      ...base,
      loadCases: [
        {
          id: "WIND", name: "Wind", category: "wind",
          loads: [{
            id: "wind-line", targetKind: "member", targetId: "b1",
            kind: "distributed-force", components: [0, 0, -100], endComponents: [0, 0, -300],
          }],
        },
        {
          id: "LIVE", name: "Live", category: "live",
          loads: [{
            id: "live-point", targetKind: "member", targetId: "b1",
            kind: "point-force", components: [0, 0, -500], positionRatio: pointPosition,
          }],
        },
        {
          id: "DEAD", name: "Dead", category: "dead",
          loads: [{
            id: "dead-tip", targetKind: "node", targetId: "n1",
            kind: "point-force", components: [0, 0, -1000],
          }],
        },
      ],
      loadCombinations: [{
        id: "ULS-authored", name: "Authored linear combination",
        factors: [
          { loadCaseId: "WIND", factor: 0.9 },
          { loadCaseId: "LIVE", factor: 1.5 },
          { loadCaseId: "DEAD", factor: 1.35 },
        ],
      }],
    };

    const combined = solveLinearStaticFrame(model, LEVELS, { kind: "load-combination", id: "ULS-authored" });
    expectMemberActionsBalanced(combined);
    const dead = solveLinearStaticFrame(model, LEVELS, "DEAD");
    expectMemberActionsBalanced(dead);
    const live = solveLinearStaticFrame(model, LEVELS, "LIVE");
    expectMemberActionsBalanced(live);
    const wind = solveLinearStaticFrame(model, LEVELS, "WIND");
    expectMemberActionsBalanced(wind);
    const tip = combined.nodeResults.find(node => node.nodeId === "n1")!;
    const ei = MATERIAL.elasticModulusPa * SECTION.inertiaYM4;
    const a = length * pointPosition;
    const closedForm =
      1.35 * (-1000 * length ** 3 / (3 * ei)) +
      1.5 * (-500 * a ** 2 * (3 * length - a) / (6 * ei)) +
      0.9 * ((4 * -100 + 11 * -300) * length ** 4 / (120 * ei));

    expect(tip.displacementM[2]).toBeCloseTo(closedForm, 10);
    expect(tip.displacementM[2]).toBeCloseTo(
      1.35 * dead.nodeResults[1].displacementM[2] +
      1.5 * live.nodeResults[1].displacementM[2] +
      0.9 * wind.nodeResults[1].displacementM[2],
      11,
    );
    expect(combined.nodeResults[0].reactionNAndNm.forceN[2]).toBeCloseTo(2640, 7);
    expect(combined.equilibrium.withinTolerance).toBe(true);
    expect(combined.analysisSelection).toEqual({ kind: "load-combination", id: "ULS-authored" });
    expect(combined.loadCaseId).toBeNull();
    expect(combined.loadCombinationId).toBe("ULS-authored");
    expect(combined.loadFactors).toEqual([
      { loadCaseId: "DEAD", factor: 1.35 },
      { loadCaseId: "LIVE", factor: 1.5 },
      { loadCaseId: "WIND", factor: 0.9 },
    ]);

    const reordered: StructuralModel = {
      ...model,
      loadCases: [...model.loadCases!].reverse(),
      loadCombinations: [{
        ...model.loadCombinations![0],
        factors: [...model.loadCombinations![0].factors].reverse(),
      }],
    };
    const reorderedResult = solveLinearStaticFrame(reordered, LEVELS, { kind: "load-combination", id: "ULS-authored" });
    expectMemberActionsBalanced(reorderedResult);
    expect(reorderedResult.nodeResults).toEqual(combined.nodeResults);
    expect(reorderedResult.memberResults).toEqual(combined.memberResults);
    expect(reorderedResult.equilibrium).toEqual(combined.equilibrium);
    expect(reorderedResult.numericalDiagnostics).toEqual(combined.numericalDiagnostics);
  });

  it("preserves legacy load-case selection, supports negative authored factors and rejects missing/overflowing combinations", () => {
    const base = oneBeam(2, [support("fixed", "n0", FIXED)], [
      { id: "axial", targetKind: "node", targetId: "n1", kind: "point-force", components: [100, 0, 0] },
    ]);
    const legacy = solveLinearStaticFrame(base, LEVELS, "LC1");
    expectMemberActionsBalanced(legacy);
    const explicit = solveLinearStaticFrame(base, LEVELS, { kind: "load-case", id: "LC1" });
    expectMemberActionsBalanced(explicit);
    expect(explicit.nodeResults).toEqual(legacy.nodeResults);
    expect(explicit.loadFactors).toEqual([{ loadCaseId: "LC1", factor: 1 }]);

    expect(() => solveLinearStaticFrame(base, LEVELS, { kind: "load-combination", id: "missing" })).toThrowError(
      expect.objectContaining({ code: "LOAD_COMBINATION_NOT_FOUND" }),
    );

    const reversed: StructuralModel = {
      ...base,
      loadCombinations: [{ id: "reverse", name: "Reverse", factors: [{ loadCaseId: "LC1", factor: -2 }] }],
    };
    const reverseResult = solveLinearStaticFrame(reversed, LEVELS, { kind: "load-combination", id: "reverse" });
    expectMemberActionsBalanced(reverseResult);
    expect(reverseResult.nodeResults[1].displacementM[0]).toBeCloseTo(-2 * legacy.nodeResults[1].displacementM[0], 10);

    const huge: StructuralModel = {
      ...base,
      loadCases: [{
        id: "LC1", name: "Huge", category: "other",
        loads: [{ id: "huge-load", targetKind: "node", targetId: "n1", kind: "point-force", components: [1e308, 0, 0] }],
      }],
      loadCombinations: [{ id: "overflow", name: "Overflow", factors: [{ loadCaseId: "LC1", factor: 1e308 }] }],
    };
    expect(() => solveLinearStaticFrame(huge, LEVELS, { kind: "load-combination", id: "overflow" })).toThrowError(
      expect.objectContaining({ code: "COMBINATION_LOAD_OVERFLOW" }),
    );
  });

  it("rejects an unrestrained frame mechanism rather than returning made-up displacements", () => {
    const model = oneBeam(2, [], [
      { id: "load", targetKind: "node", targetId: "n1", kind: "point-force", components: [0, 0, -1] },
    ]);
    expect(() => solveLinearStaticFrame(model, LEVELS, "LC1")).toThrow(StructuralSolverError);
    try {
      solveLinearStaticFrame(model, LEVELS, "LC1");
    } catch (error) {
      expect((error as StructuralSolverError).code).toBe("SINGULAR_OR_MECHANISM");
    }
  });

  it("rejects missing explicit material or section data and semi-rigid joints", () => {
    const base = oneBeam(2, [support("fixed", "n0", FIXED)], []);
    const missing = { ...base, beams: [{ ...base.beams[0], sectionId: undefined }] };
    expect(() => solveLinearStaticFrame(missing, LEVELS, "LC1")).toThrow(/material and section/i);
    const semiRigid = {
      ...base,
      connections: base.connections!.map(connection => ({ ...connection, type: "semi-rigid" as const })),
    };
    expect(() => solveLinearStaticFrame(semiRigid, LEVELS, "LC1")).toThrow(/semi-rigid/i);
  });

  it("honours an explicit local torsion release without transferring member torsion", () => {
    const releases = { start: { rx: true, ry: false, rz: false } };
    const model = oneBeam(2, [
      support("s0", "n0", FIXED),
      support("s1", "n1", { ...FIXED, rx: true }),
    ], [
      { id: "torque", targetKind: "node", targetId: "n1", kind: "moment", components: [5, 0, 0] },
    ], releases);
    const result = solveLinearStaticFrame(model, LEVELS, "LC1");
    expectMemberActionsBalanced(result);
    expect(result.memberResults[0].localStartAction[3]).toBeCloseTo(0, 10);
    expect(result.memberResults[0].localEndAction[3]).toBeCloseTo(0, 10);
  });

  it("rejects a model above the configured dense-DOF safety limit", () => {
    const model = oneBeam(2, [support("fixed", "n0", FIXED)], []);
    expect(() => solveLinearStaticFrame(model, LEVELS, "LC1", { maxDofs: 6 })).toThrow(/safety limit/i);
  });
  it("matches the independently sourced simply supported uniform-load reactions and boundary moments", () => {
    const length = 4;
    const load = 2_000;
    const model = oneBeam(length, [
      support("pin", "n0", { ...FREE, ux: true, uy: true, uz: true, rx: true }),
      support("roller", "n1", { ...FREE, uy: true, uz: true, rx: true }),
    ], [{
      id: "reference-ss-udl", targetKind: "member", targetId: "b1",
      kind: "distributed-force", components: [0, -load, 0],
    }]);
    const reference = simplySupportedUniformLoadClosedForm({
      load, lengthM: length, elasticModulusPa: MATERIAL.elasticModulusPa, inertiaM4: SECTION.inertiaZM4,
    });
    const result = solveLinearStaticFrame(model, LEVELS, "LC1");
    expectMemberActionsBalanced(result);
    const left = result.nodeResults.find(node => node.nodeId === "n0")!;
    const right = result.nodeResults.find(node => node.nodeId === "n1")!;
    const midspanMomentFromEquilibrium = left.reactionNAndNm.forceN[1] * length / 2 - load * (length / 2) ** 2 / 2;

    expectReferenceClose(left.reactionNAndNm.forceN[1], reference.eachSupportReactionMagnitudeN);
    expectReferenceClose(right.reactionNAndNm.forceN[1], reference.eachSupportReactionMagnitudeN);
    expectReferenceClose(midspanMomentFromEquilibrium, reference.maximumMomentMagnitudeNm);
    expect(Math.abs(result.memberResults[0]!.localStartAction[5])).toBeLessThanOrEqual(1e-7);
    expect(Math.abs(result.memberResults[0]!.localEndAction[5])).toBeLessThanOrEqual(1e-7);
    expect(result.equilibrium.withinTolerance).toBe(true);
  });

  it("matches the independently sourced fixed-fixed uniform-load reactions and end moments", () => {
    const length = 4;
    const load = 2_000;
    const model = oneBeam(length, [
      support("fixed-start", "n0", FIXED),
      support("fixed-end", "n1", FIXED),
    ], [{
      id: "reference-ff-udl", targetKind: "member", targetId: "b1",
      kind: "distributed-force", components: [0, -load, 0],
    }]);
    const reference = fixedFixedUniformLoadClosedForm({
      load, lengthM: length, elasticModulusPa: MATERIAL.elasticModulusPa, inertiaM4: SECTION.inertiaZM4,
    });
    const result = solveLinearStaticFrame(model, LEVELS, "LC1");
    expectMemberActionsBalanced(result);
    const left = result.nodeResults.find(node => node.nodeId === "n0")!;
    const right = result.nodeResults.find(node => node.nodeId === "n1")!;
    const member = result.memberResults[0]!;

    expectReferenceClose(left.reactionNAndNm.forceN[1], reference.eachSupportReactionMagnitudeN);
    expectReferenceClose(right.reactionNAndNm.forceN[1], reference.eachSupportReactionMagnitudeN);
    expectReferenceClose(Math.abs(left.reactionNAndNm.momentNm[2]), reference.eachSupportMomentMagnitudeNm);
    expectReferenceClose(Math.abs(right.reactionNAndNm.momentNm[2]), reference.eachSupportMomentMagnitudeNm);
    expectReferenceClose(Math.abs(member.localStartAction[5]), reference.eachSupportMomentMagnitudeNm);
    expectReferenceClose(Math.abs(member.localEndAction[5]), reference.eachSupportMomentMagnitudeNm);
    expect(result.equilibrium.withinTolerance).toBe(true);
    expect(result.numericalDiagnostics.freeDofCount).toBe(0);
  });


  it("matches the independently sourced simply supported midspan point-load reactions, moment and deflection", () => {
    const length = 4;
    const pointLoad = 2_000;
    const midpoint = length / 2;
    const nodes = [
      { id: "n0", levelId: "L0", position: [0, 0] as const, elevation: 0 },
      { id: "nm", levelId: "L0", position: [midpoint, 0] as const, elevation: 0 },
      { id: "n1", levelId: "L0", position: [length, 0] as const, elevation: 0 },
    ];
    const makeBeam = (id: string, start: number, end: number) => ({
      id, levelId: "L0", start: [start, 0] as const, end: [end, 0] as const,
      width: 0.1, depth: 0.2, baseElevation: 0, materialId: "steel", sectionId: "section",
    });
    const beams = [makeBeam("b0", 0, midpoint), makeBeam("b1", midpoint, length)];
    const connections = [
      { id: "b0-start", nodeId: "n0", memberKind: "beam" as const, memberId: "b0", memberEnd: "start" as const, type: "rigid" as const },
      { id: "b0-end", nodeId: "nm", memberKind: "beam" as const, memberId: "b0", memberEnd: "end" as const, type: "rigid" as const },
      { id: "b1-start", nodeId: "nm", memberKind: "beam" as const, memberId: "b1", memberEnd: "start" as const, type: "rigid" as const },
      { id: "b1-end", nodeId: "n1", memberKind: "beam" as const, memberId: "b1", memberEnd: "end" as const, type: "rigid" as const },
    ];
    const model = beamModel(nodes, beams, connections, [
      support("pin", "n0", { ...FREE, ux: true, uy: true, uz: true, rx: true }),
      support("roller", "n1", { ...FREE, uy: true, uz: true, rx: true }),
    ], [{
      id: "midspan-point-load", targetKind: "node", targetId: "nm",
      kind: "point-force", components: [0, -pointLoad, 0],
    }]);
    const reference = simplySupportedMidspanPointLoadClosedForm({
      load: pointLoad, lengthM: length,
      elasticModulusPa: MATERIAL.elasticModulusPa, inertiaM4: SECTION.inertiaZM4,
    });
    const result = solveLinearStaticFrame(model, LEVELS, "LC1");
    expectMemberActionsBalanced(result);
    const left = result.nodeResults.find(node => node.nodeId === "n0")!;
    const middle = result.nodeResults.find(node => node.nodeId === "nm")!;
    const right = result.nodeResults.find(node => node.nodeId === "n1")!;

    expectReferenceClose(left.reactionNAndNm.forceN[1], reference.eachSupportReactionMagnitudeN);
    expectReferenceClose(right.reactionNAndNm.forceN[1], reference.eachSupportReactionMagnitudeN);
    expectReferenceClose(Math.abs(middle.displacementM[1]), reference.midspanDeflectionMagnitudeM);
    expectReferenceClose(Math.abs(result.memberResults[0]!.localEndAction[5]), reference.maximumMomentMagnitudeNm);
    expectReferenceClose(Math.abs(result.memberResults[1]!.localStartAction[5]), reference.maximumMomentMagnitudeNm);
    expectReferenceClose(left.reactionNAndNm.forceN[1] + right.reactionNAndNm.forceN[1], pointLoad);
    expect(result.equilibrium.withinTolerance).toBe(true);
  });

  it("rejects non-finite stiffness accumulated from individually finite member contributions, even when all DOFs are restrained", () => {
    const nodes = [
      { id: "n0", levelId: "L0", position: [0, 0] as const, elevation: 0 },
      { id: "n1", levelId: "L0", position: [1, 0] as const, elevation: 0 },
      { id: "n2", levelId: "L0", position: [2, 0] as const, elevation: 0 },
    ];
    const beams = [
      { id: "b1", levelId: "L0", start: [0, 0] as const, end: [1, 0] as const, width: 0.1, depth: 0.2, baseElevation: 0, materialId: "extreme", sectionId: "tiny" },
      { id: "b2", levelId: "L0", start: [1, 0] as const, end: [2, 0] as const, width: 0.1, depth: 0.2, baseElevation: 0, materialId: "extreme", sectionId: "tiny" },
    ];
    const connections = [
      { id: "b1-start", nodeId: "n0", memberKind: "beam" as const, memberId: "b1", memberEnd: "start" as const, type: "rigid" as const },
      { id: "b1-end", nodeId: "n1", memberKind: "beam" as const, memberId: "b1", memberEnd: "end" as const, type: "rigid" as const },
      { id: "b2-start", nodeId: "n1", memberKind: "beam" as const, memberId: "b2", memberEnd: "start" as const, type: "rigid" as const },
      { id: "b2-end", nodeId: "n2", memberKind: "beam" as const, memberId: "b2", memberEnd: "end" as const, type: "rigid" as const },
    ];
    const model: StructuralModel = {
      ...beamModel(nodes, beams, connections, [
        support("s0", "n0", FIXED),
        support("s1", "n1", FIXED),
        support("s2", "n2", FIXED),
      ], []),
      materials: [{ ...MATERIAL, id: "extreme", elasticModulusPa: 1e307 }],
      sections: [{
        ...SECTION, id: "tiny", areaM2: 10,
        inertiaYM4: 1e-307, inertiaZM4: 1e-307, torsionalConstantM4: 1e-307,
      }],
    };
    expectStructuralErrorCode(
      () => solveLinearStaticFrame(model, LEVELS, "LC1"),
      "NON_FINITE_GLOBAL_STIFFNESS",
    );
  });

  it("rejects overflow when finite nodal loads accumulate into a non-finite global load component", () => {
    const model = oneBeam(2, [
      support("s0", "n0", FIXED),
      support("s1", "n1", FIXED),
    ], [
      { id: "large-1", targetKind: "node", targetId: "n0", kind: "point-force", components: [0, Number.MAX_VALUE, 0] },
      { id: "large-2", targetKind: "node", targetId: "n0", kind: "point-force", components: [0, Number.MAX_VALUE, 0] },
    ]);
    expectStructuralErrorCode(
      () => solveLinearStaticFrame(model, LEVELS, "LC1"),
      "NON_FINITE_GLOBAL_LOAD",
    );
  });

});
