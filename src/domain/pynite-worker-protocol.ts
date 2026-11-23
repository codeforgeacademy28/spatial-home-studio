import { calculatePyNiteIndependentEquilibrium } from "./pynite-independent-equilibrium";
import type {
  PyNiteEquilibriumMemberResult,
  PyNiteEquilibriumNodeResult,
  PyNiteIndependentEquilibriumDiagnostic,
} from "./pynite-independent-equilibrium";
import {
  PYNITE_FEA_LICENSE,
  PYNITE_FEA_SOURCE_REVISION,
  PYNITE_FEA_SOURCE_URL,
  PYNITE_FEA_VERSION,
  type PyNiteFEA321ModelPlan,
} from "./pynite-fea-3-2-1-model-plan";

export const PYNITE_WORKER_PROTOCOL_VERSION = 1 as const;

export interface PyNiteWorkerRequest {
  protocolVersion: typeof PYNITE_WORKER_PROTOCOL_VERSION;
  plan: PyNiteFEA321ModelPlan;
}

export interface PyNiteWorkerNodeResult {
  nodeId: string;
  /** ux, uy, uz in metres followed by rx, ry, rz in radians. */
  displacementsMAndRad: readonly [number, number, number, number, number, number];
  /** Global FX, FY, FZ in newtons followed by MX, MY, MZ in newton-metres. */
  reactionsNAndNm: readonly [number, number, number, number, number, number];
}

export interface PyNiteWorkerMemberResult {
  memberId: string;
  /** fxi, fyi, fzi, mxi, myi, mzi, fxj, fyj, fzj, mxj, myj, mzj. */
  localEndActionsNAndNm: readonly [number, number, number, number, number, number, number, number, number, number, number, number];
  /** Global-coordinate equivalent of the same member-end action vector. */
  globalEndActionsNAndNm: readonly [number, number, number, number, number, number, number, number, number, number, number, number];
}

export interface PyNiteWorkerWireResult {
  status: "completed";
  solver: {
    id: "PyNiteFEA";
    version: typeof PYNITE_FEA_VERSION;
    sourceRevision: typeof PYNITE_FEA_SOURCE_REVISION;
    licenseExpression: typeof PYNITE_FEA_LICENSE;
    sourceUrl: typeof PYNITE_FEA_SOURCE_URL;
  };
  analysis: { kind: "load-case" | "load-combination"; id: string };
  units: "SI";
  resultDofOrder: readonly ["ux-m", "uy-m", "uz-m", "rx-rad", "ry-rad", "rz-rad"];
  memberEndActionOrder: readonly string[];
  nodes: readonly PyNiteWorkerNodeResult[];
  members: readonly PyNiteWorkerMemberResult[];
  verification: {
    solverStabilityCheckRequested: true;
    solverStaticsCheckRequested: true;
    independentBenchmarkVerified: false;
    designCodeCheckPerformed: false;
  };
}

export interface PyNiteWorkerResult extends PyNiteWorkerWireResult {
  /** Recomputed from canonical SI loads and returned reactions/member actions; not a design check. */
  independentEquilibrium: PyNiteIndependentEquilibriumDiagnostic;
}

export type PyNiteWorkerResponse =
  | { protocolVersion: 1; result: PyNiteWorkerWireResult }
  | { protocolVersion: 1; error: { code: string; message: string } };

export class PyNiteWorkerProtocolError extends Error {
  constructor(readonly code: string, message: string) {
    super(message);
    this.name = "PyNiteWorkerProtocolError";
  }
}

function record(value: unknown): value is Record<string, unknown> {
  return value !== null && typeof value === "object" && !Array.isArray(value);
}

function finiteTuple(value: unknown, length: number, label: string): value is readonly number[] {
  if (!Array.isArray(value) || value.length !== length || value.some(item => typeof item !== "number" || !Number.isFinite(item))) {
    throw new PyNiteWorkerProtocolError("INVALID_RESULT_VECTOR", label + " must contain " + length + " finite numbers");
  }
  return true;
}

/** Build the exact JSON-line envelope accepted by workers/pynite/worker.py. */
export function createPyNiteWorkerRequest(plan: PyNiteFEA321ModelPlan): PyNiteWorkerRequest {
  if (!plan || plan.solver.id !== "PyNiteFEA" || plan.solver.version !== PYNITE_FEA_VERSION ||
      plan.solver.sourceRevision !== PYNITE_FEA_SOURCE_REVISION ||
      plan.solver.licenseExpression !== PYNITE_FEA_LICENSE ||
      plan.solver.sourceUrl !== PYNITE_FEA_SOURCE_URL ||
      plan.solver.execution !== "not-executed") {
    throw new PyNiteWorkerProtocolError("SOLVER_PIN_MISMATCH", "Only the deterministic, pinned PyNite 3.2.1 model plan can be sent to this worker");
  }
  return { protocolVersion: PYNITE_WORKER_PROTOCOL_VERSION, plan };
}

/** Parse an untrusted worker response and bind every result row to the submitted plan IDs. */
export function parsePyNiteWorkerResponse(
  value: unknown,
  plan: PyNiteFEA321ModelPlan,
): PyNiteWorkerResult {
  if (!record(value) || value.protocolVersion !== PYNITE_WORKER_PROTOCOL_VERSION) {
    throw new PyNiteWorkerProtocolError("PROTOCOL_VERSION_UNSUPPORTED", "Worker response protocol version is unsupported");
  }
  if (record(value.error)) {
    throw new PyNiteWorkerProtocolError(
      typeof value.error.code === "string" ? value.error.code : "WORKER_ERROR",
      typeof value.error.message === "string" ? value.error.message : "PyNite worker failed",
    );
  }
  if (!record(value.result)) throw new PyNiteWorkerProtocolError("RESULT_MISSING", "Worker response contains neither a result nor a structured error");
  const result = value.result;
  if (result.status !== "completed" || !record(result.solver) ||
      result.solver.id !== "PyNiteFEA" || result.solver.version !== PYNITE_FEA_VERSION ||
      result.solver.sourceRevision !== PYNITE_FEA_SOURCE_REVISION ||
      result.solver.licenseExpression !== PYNITE_FEA_LICENSE ||
      result.solver.sourceUrl !== PYNITE_FEA_SOURCE_URL ||
      result.units !== "SI" || !record(result.analysis) ||
      result.analysis.kind !== plan.sourceAnalysisSelection.kind ||
      result.analysis.id !== plan.sourceAnalysisSelection.id) {
    throw new PyNiteWorkerProtocolError("RESULT_PROVENANCE_MISMATCH", "Worker result does not match the submitted solver pin, units or analysis selection");
  }
  const expectedDofs = ["ux-m", "uy-m", "uz-m", "rx-rad", "ry-rad", "rz-rad"];
  const expectedActions = ["fxi-N", "fyi-N", "fzi-N", "mxi-Nm", "myi-Nm", "mzi-Nm",
    "fxj-N", "fyj-N", "fzj-N", "mxj-Nm", "myj-Nm", "mzj-Nm"];
  if (!Array.isArray(result.resultDofOrder) || result.resultDofOrder.length !== expectedDofs.length ||
      result.resultDofOrder.some((value, index) => value !== expectedDofs[index]) ||
      !Array.isArray(result.memberEndActionOrder) || result.memberEndActionOrder.length !== expectedActions.length ||
      result.memberEndActionOrder.some((value, index) => value !== expectedActions[index])) {
    throw new PyNiteWorkerProtocolError("RESULT_DOF_ORDER_MISMATCH", "Worker result DOF or member-action ordering is not the canonical SI ordering");
  }
  if (!Array.isArray(result.nodes) || !Array.isArray(result.members) ||
      result.nodes.length !== plan.nodes.length || result.members.length !== plan.members.length) {
    throw new PyNiteWorkerProtocolError("RESULT_TOPOLOGY_MISMATCH", "Worker result node/member counts do not match the submitted model plan");
  }
  const expectedNodes = new Set(plan.nodes.map(item => item.name));
  const expectedMembers = new Set(plan.members.map(item => item.name));
  const actualNodes = new Set<string>();
  const actualMembers = new Set<string>();
  for (const item of result.nodes) {
    if (!record(item) || typeof item.nodeId !== "string" || !expectedNodes.has(item.nodeId) || actualNodes.has(item.nodeId)) {
      throw new PyNiteWorkerProtocolError("RESULT_NODE_ID_MISMATCH", "Worker returned an unknown or duplicate node ID");
    }
    finiteTuple(item.displacementsMAndRad, 6, "Node displacement vector");
    finiteTuple(item.reactionsNAndNm, 6, "Node reaction vector");
    actualNodes.add(item.nodeId);
  }
  for (const item of result.members) {
    if (!record(item) || typeof item.memberId !== "string" || !expectedMembers.has(item.memberId) || actualMembers.has(item.memberId)) {
      throw new PyNiteWorkerProtocolError("RESULT_MEMBER_ID_MISMATCH", "Worker returned an unknown or duplicate member ID");
    }
    finiteTuple(item.localEndActionsNAndNm, 12, "Local member end-action vector");
    finiteTuple(item.globalEndActionsNAndNm, 12, "Global member end-action vector");
    actualMembers.add(item.memberId);
  }
  if (!record(result.verification) || result.verification.solverStabilityCheckRequested !== true ||
      result.verification.solverStaticsCheckRequested !== true ||
      result.verification.independentBenchmarkVerified !== false ||
      result.verification.designCodeCheckPerformed !== false) {
    throw new PyNiteWorkerProtocolError("VERIFICATION_FLAGS_INVALID", "Worker verification flags are missing or overstate independent validation");
  }
  let independentEquilibrium: PyNiteIndependentEquilibriumDiagnostic;
  try {
    independentEquilibrium = calculatePyNiteIndependentEquilibrium(
      plan,
      result.nodes as unknown as readonly PyNiteEquilibriumNodeResult[],
      result.members as unknown as readonly PyNiteEquilibriumMemberResult[],
    );
  } catch (error) {
    throw new PyNiteWorkerProtocolError(
      "INDEPENDENT_EQUILIBRIUM_AUDIT_FAILED",
      error instanceof Error ? error.message : "Independent equilibrium audit could not be calculated",
    );
  }
  return { ...(result as unknown as PyNiteWorkerWireResult), independentEquilibrium };
}
