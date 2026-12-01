import { describe, expect, it } from "vitest";
import type { PyNiteFEA321ModelPlan } from "./pynite-fea-3-2-1-model-plan";
import {
  createPyNiteWorkerRequest,
  parsePyNiteWorkerResponse,
  PyNiteWorkerProtocolError,
} from "./pynite-worker-protocol";

const plan = {
  solver: {
    id: "PyNiteFEA", version: "3.2.1", sourceRevision: "88787712a4b0ff2269d266dbef75612e7f8802a9",
    licenseExpression: "MIT", sourceUrl: "https://github.com/JWock82/Pynite/tree/88787712a4b0ff2269d266dbef75612e7f8802a9",
    execution: "not-executed",
  },
  sourceAnalysisSelection: { kind: "load-case", id: "dead" },
  units: "SI",
  nodes: [{ name: "n0", xM: 0, yM: 0, zM: 0 }, { name: "n1", xM: 1, yM: 0, zM: 0 }],
  materials: [], sections: [],
  members: [{ name: "beam-1", iNode: "n0", jNode: "n1", lengthM: 1 }],
  supports: [], releases: [], loads: [],
  loadCombination: { name: "__SHS_SELECTED_ANALYSIS__", factors: { dead: 1 } },
  analysis: { method: "FEModel3D.analyze_linear", log: false, checkStability: true, checkStatics: true, sparse: true },
} as unknown as PyNiteFEA321ModelPlan;

function resultEnvelope() {
  const vector6 = [0, 0, 0, 0, 0, 0];
  const vector12 = Array(12).fill(0);
  return {
    protocolVersion: 1,
    result: {
      status: "completed",
      solver: { id: "PyNiteFEA", version: "3.2.1", sourceRevision: "88787712a4b0ff2269d266dbef75612e7f8802a9", licenseExpression: "MIT", sourceUrl: "https://github.com/JWock82/Pynite/tree/88787712a4b0ff2269d266dbef75612e7f8802a9" },
      analysis: { kind: "load-case", id: "dead" },
      units: "SI",
      resultDofOrder: ["ux-m", "uy-m", "uz-m", "rx-rad", "ry-rad", "rz-rad"],
      memberEndActionOrder: ["fxi-N", "fyi-N", "fzi-N", "mxi-Nm", "myi-Nm", "mzi-Nm", "fxj-N", "fyj-N", "fzj-N", "mxj-Nm", "myj-Nm", "mzj-Nm"],
      nodes: [
        { nodeId: "n0", displacementsMAndRad: vector6, reactionsNAndNm: vector6 },
        { nodeId: "n1", displacementsMAndRad: vector6, reactionsNAndNm: vector6 },
      ],
      members: [{ memberId: "beam-1", localEndActionsNAndNm: vector12, globalEndActionsNAndNm: vector12 }],
      verification: {
        solverStabilityCheckRequested: true, solverStaticsCheckRequested: true,
        independentBenchmarkVerified: false, designCodeCheckPerformed: false,
      },
    },
  };
}

describe("PyNite worker protocol", () => {
  it("wraps only the pinned, not-yet-executed model plan", () => {
    expect(createPyNiteWorkerRequest(plan)).toEqual({ protocolVersion: 1, plan });
    expect(() => createPyNiteWorkerRequest({
      ...plan, solver: { ...plan.solver, sourceRevision: "other" },
    } as unknown as PyNiteFEA321ModelPlan)).toThrowError(PyNiteWorkerProtocolError);
  });

  it("accepts finite result rows only when all node/member IDs match the plan", () => {
    const parsed = parsePyNiteWorkerResponse(resultEnvelope(), plan);
    expect(parsed.nodes).toHaveLength(2);
    expect(parsed.members[0].memberId).toBe("beam-1");
    expect(parsed.independentEquilibrium.method).toBe("canonical-load-resultant-v1");
    expect(parsed.independentEquilibrium.withinTolerance).toBe(true);
  });

  it("rejects duplicate, missing and unknown result topology", () => {
    const duplicate = resultEnvelope();
    duplicate.result.nodes[1].nodeId = "n0";
    expect(() => parsePyNiteWorkerResponse(duplicate, plan)).toThrowError(/unknown or duplicate node ID/);
    const missing = resultEnvelope();
    missing.result.members = [];
    expect(() => parsePyNiteWorkerResponse(missing, plan)).toThrowError(/counts do not match/);
  });

  it("rejects non-finite displacements and solver provenance mismatch", () => {
    const invalidVector = resultEnvelope();
    invalidVector.result.nodes[0].displacementsMAndRad[1] = Number.NaN;
    expect(() => parsePyNiteWorkerResponse(invalidVector, plan)).toThrowError(/finite numbers/);
    const wrongPin = resultEnvelope();
    wrongPin.result.solver.sourceRevision = "other";
    expect(() => parsePyNiteWorkerResponse(wrongPin, plan)).toThrowError(/does not match/);
  });

  it("rejects non-canonical result vector ordering", () => {
    const wrongOrder = resultEnvelope();
    wrongOrder.result.memberEndActionOrder[0] = "fyi-N";
    expect(() => parsePyNiteWorkerResponse(wrongOrder, plan)).toThrowError(/ordering is not the canonical SI ordering/);
  });

  it("propagates structured worker errors without inventing partial results", () => {
    expect(() => parsePyNiteWorkerResponse({
      protocolVersion: 1, error: { code: "UNSTABLE_MODEL", message: "Singular stiffness matrix" },
    }, plan)).toThrowError("Singular stiffness matrix");
  });
});
