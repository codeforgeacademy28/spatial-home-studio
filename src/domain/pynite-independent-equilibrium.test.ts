import { describe, expect, it } from "vitest";
import type { PyNiteFEA321ModelPlan } from "./pynite-fea-3-2-1-model-plan";
import { calculatePyNiteIndependentEquilibrium } from "./pynite-independent-equilibrium";

const basePlan = {
  solver: {
    id: "PyNiteFEA", version: "3.2.1", sourceRevision: "88787712a4b0ff2269d266dbef75612e7f8802a9",
    licenseExpression: "MIT", sourceUrl: "https://github.com/JWock82/Pynite/tree/88787712a4b0ff2269d266dbef75612e7f8802a9",
    execution: "not-executed",
  },
  sourceAnalysisSelection: { kind: "load-case", id: "dead" },
  units: "SI",
  nodes: [{ name: "n0", xM: 0, yM: 0, zM: 0 }, { name: "n1", xM: 2, yM: 0, zM: 0 }],
  materials: [], sections: [],
  members: [{ name: "m1", iNode: "n0", jNode: "n1", lengthM: 2 }],
  supports: [], releases: [], loads: [],
  loadCombination: { name: "__SHS_SELECTED_ANALYSIS__", factors: { dead: 1 } },
  analysis: { method: "FEModel3D.analyze_linear", log: false, checkStability: true, checkStatics: true, sparse: true },
} as unknown as PyNiteFEA321ModelPlan;

const zeroMember = () => ({ memberId: "m1", globalEndActionsNAndNm: Array(12).fill(0) });
const zeroNodes = () => [
  { nodeId: "n0", reactionsNAndNm: Array(6).fill(0) },
  { nodeId: "n1", reactionsNAndNm: Array(6).fill(0) },
];
const solve = (
  overrides: {
    loads?: PyNiteFEA321ModelPlan["loads"];
    factors?: Readonly<Record<string, number>>;
    nodes?: PyNiteFEA321ModelPlan["nodes"];
    nodeResults?: ReturnType<typeof zeroNodes>;
    memberResults?: ReturnType<typeof zeroMember>[];
  } = {},
) => {
  const plan = {
    ...basePlan,
    ...(overrides.nodes ? { nodes: overrides.nodes } : {}),
    loads: overrides.loads ?? [],
    loadCombination: { ...basePlan.loadCombination, factors: overrides.factors ?? { dead: 1 } },
  } as PyNiteFEA321ModelPlan;
  return calculatePyNiteIndependentEquilibrium(
    plan,
    overrides.nodeResults ?? zeroNodes(),
    overrides.memberResults ?? [zeroMember()],
  );
};

describe("PyNite independent equilibrium audit", () => {
  it("checks global force balance and member axial end-action balance with combination factors applied once", () => {
    const diagnostic = solve({
      factors: { dead: 1.5 },
      loads: [{
        kind: "node-load", sourceLoadId: "tip", sourceLoadCaseId: "dead",
        nodeName: "n1", direction: "FX", magnitude: 1000, caseName: "dead",
      }],
      nodeResults: [
        { nodeId: "n0", reactionsNAndNm: [-1500, 0, 0, 0, 0, 0] },
        { nodeId: "n1", reactionsNAndNm: [0, 0, 0, 0, 0, 0] },
      ],
      memberResults: [{
        memberId: "m1",
        globalEndActionsNAndNm: [-1500, 0, 0, 0, 0, 0, 1500, 0, 0, 0, 0, 0],
      }],
    });
    expect(diagnostic.globalForceResidualMagnitudeN).toBeLessThan(1e-8);
    expect(diagnostic.globalWithinTolerance).toBe(true);
    expect(diagnostic.members[0].forceResidualMagnitudeN).toBe(0);
    expect(diagnostic.memberActionsWithinTolerance).toBe(true);
    expect(diagnostic.withinTolerance).toBe(true);
  });

  it("includes the moment arm of nodal forces in global moment equilibrium", () => {
    const diagnostic = solve({
      loads: [{
        kind: "node-load", sourceLoadId: "tip", sourceLoadCaseId: "dead",
        nodeName: "n1", direction: "FY", magnitude: -10, caseName: "dead",
      }],
      nodeResults: [
        { nodeId: "n0", reactionsNAndNm: [0, 10, 0, 0, 0, 20] },
        { nodeId: "n1", reactionsNAndNm: [0, 0, 0, 0, 0, 0] },
      ],
    });
    expect(diagnostic.globalMomentResidualNm).toEqual([0, 0, 0]);
    expect(diagnostic.globalWithinTolerance).toBe(true);
  });

  it("checks member point-load force and moment equilibrium in global coordinates", () => {
    const diagnostic = solve({
      loads: [{
        kind: "member-point-load", sourceLoadId: "mid", sourceLoadCaseId: "dead",
        memberName: "m1", direction: "FY", magnitudeN: -20,
        distanceFromStartM: 0.5, caseName: "dead",
      }],
      nodeResults: [
        { nodeId: "n0", reactionsNAndNm: [0, 15, 0, 0, 0, 0] },
        { nodeId: "n1", reactionsNAndNm: [0, 5, 0, 0, 0, 0] },
      ],
      memberResults: [{
        memberId: "m1",
        globalEndActionsNAndNm: [0, 15, 0, 0, 0, 0, 0, 5, 0, 0, 0, 0],
      }],
    });
    expect(diagnostic.withinTolerance).toBe(true);
    expect(diagnostic.members[0].forceResidualMagnitudeN).toBeLessThan(1e-8);
    expect(diagnostic.members[0].momentResidualMagnitudeNm).toBeLessThan(1e-8);
  });

  it("integrates linearly varying distributed loads without a centroid division", () => {
    const diagnostic = solve({
      loads: [{
        kind: "member-distributed-load", sourceLoadId: "triangular", sourceLoadCaseId: "dead",
        memberName: "m1", direction: "FY", startIntensityNPerM: -10,
        endIntensityNPerM: -20, startDistanceM: 0, endDistanceM: 2, caseName: "dead",
      }],
      nodeResults: [
        { nodeId: "n0", reactionsNAndNm: [0, 13.333333333333334, 0, 0, 0, 0] },
        { nodeId: "n1", reactionsNAndNm: [0, 16.666666666666668, 0, 0, 0, 0] },
      ],
      memberResults: [{
        memberId: "m1",
        globalEndActionsNAndNm: [0, 13.333333333333334, 0, 0, 0, 0, 0, 16.666666666666668, 0, 0, 0, 0],
      }],
    });
    expect(diagnostic.withinTolerance).toBe(true);
  });

  it("preserves the first moment of a zero-resultant sign-changing distributed load", () => {
    const diagnostic = solve({
      loads: [{
        kind: "member-distributed-load", sourceLoadId: "reversing", sourceLoadCaseId: "dead",
        memberName: "m1", direction: "FY", startIntensityNPerM: -10,
        endIntensityNPerM: 10, startDistanceM: 0, endDistanceM: 2, caseName: "dead",
      }],
      nodeResults: [
        { nodeId: "n0", reactionsNAndNm: [0, 0, 0, 0, 0, -20 / 3] },
        { nodeId: "n1", reactionsNAndNm: [0, 0, 0, 0, 0, 0] },
      ],
      memberResults: [{
        memberId: "m1",
        globalEndActionsNAndNm: [0, 0, 0, 0, 0, -20 / 3, 0, 0, 0, 0, 0, 0],
      }],
    });
    expect(diagnostic.globalForceResidualMagnitudeN).toBe(0);
    expect(diagnostic.globalMomentResidualMagnitudeNm).toBeLessThan(1e-8);
    expect(diagnostic.withinTolerance).toBe(true);
  });

  it("reports out-of-tolerance global and member residuals instead of converting them into a pass", () => {
    const diagnostic = solve({
      loads: [{
        kind: "node-load", sourceLoadId: "tip", sourceLoadCaseId: "dead",
        nodeName: "n1", direction: "FX", magnitude: 1000, caseName: "dead",
      }],
      nodeResults: [
        { nodeId: "n0", reactionsNAndNm: [-990, 0, 0, 0, 0, 0] },
        { nodeId: "n1", reactionsNAndNm: [0, 0, 0, 0, 0, 0] },
      ],
      memberResults: [{
        memberId: "m1",
        globalEndActionsNAndNm: [-990, 0, 0, 0, 0, 0, 1000, 0, 0, 0, 0, 0],
      }],
    });
    expect(diagnostic.globalWithinTolerance).toBe(false);
    expect(diagnostic.memberActionsWithinTolerance).toBe(false);
    expect(diagnostic.withinTolerance).toBe(false);
    expect(diagnostic.globalForceResidualN[0]).toBe(10);
  });

  it("rejects an empty frame model instead of returning a vacuous equilibrium pass", () => {
    const emptyPlan = { ...basePlan, members: [] } as unknown as PyNiteFEA321ModelPlan;
    expect(() => calculatePyNiteIndependentEquilibrium(emptyPlan, zeroNodes(), [])).toThrow(/non-empty frame model/);
  });

  it("keeps moment residuals stable under a large global coordinate translation", () => {
    const offset = [1e9, -2e9, 3e9] as const;
    const diagnostic = solve({
      nodes: [
        { name: "n0", xM: offset[0], yM: offset[1], zM: offset[2] },
        { name: "n1", xM: offset[0] + 2, yM: offset[1], zM: offset[2] },
      ],
      loads: [{
        kind: "member-point-load", sourceLoadId: "mid", sourceLoadCaseId: "dead",
        memberName: "m1", direction: "FY", magnitudeN: -20,
        distanceFromStartM: 0.5, caseName: "dead",
      }],
      nodeResults: [
        { nodeId: "n0", reactionsNAndNm: [0, 15, 0, 0, 0, 0] },
        { nodeId: "n1", reactionsNAndNm: [0, 5, 0, 0, 0, 0] },
      ],
      memberResults: [{
        memberId: "m1",
        globalEndActionsNAndNm: [0, 15, 0, 0, 0, 0, 0, 5, 0, 0, 0, 0],
      }],
    });
    expect(diagnostic.momentReferencePointM).toEqual(offset);
    expect(diagnostic.globalMomentResidualMagnitudeNm).toBeLessThan(1e-8);
    expect(diagnostic.withinTolerance).toBe(true);
  });
});
