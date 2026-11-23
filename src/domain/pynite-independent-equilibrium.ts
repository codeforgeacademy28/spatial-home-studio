import type { PyNiteFEA321ModelPlan } from "./pynite-fea-3-2-1-model-plan";

type Vec3 = readonly [number, number, number];
type MutableVec3 = [number, number, number];

export interface PyNiteEquilibriumNodeResult {
  nodeId: string;
  reactionsNAndNm: readonly number[];
}

export interface PyNiteEquilibriumMemberResult {
  memberId: string;
  globalEndActionsNAndNm: readonly number[];
}

export interface PyNiteMemberEquilibriumDiagnostic {
  memberId: string;
  forceResidualN: Vec3;
  momentResidualNm: Vec3;
  forceResidualMagnitudeN: number;
  momentResidualMagnitudeNm: number;
  forceToleranceN: number;
  momentToleranceNm: number;
  withinTolerance: boolean;
}

export interface PyNiteIndependentEquilibriumDiagnostic {
  method: "canonical-load-resultant-v1";
  /** Numerical consistency tolerance only; not an engineering acceptance criterion. */
  absoluteToleranceN: number;
  absoluteToleranceNm: number;
  relativeTolerance: number;
  /** Deterministic local moment origin: the first submitted node, in metres. */
  momentReferencePointM: Vec3;
  globalForceResidualN: Vec3;
  globalMomentResidualNm: Vec3;
  globalForceResidualMagnitudeN: number;
  globalMomentResidualMagnitudeNm: number;
  globalForceToleranceN: number;
  globalMomentToleranceNm: number;
  globalWithinTolerance: boolean;
  members: readonly PyNiteMemberEquilibriumDiagnostic[];
  memberActionsWithinTolerance: boolean;
  withinTolerance: boolean;
}

const ABSOLUTE_FORCE_TOLERANCE_N = 1e-4;
const ABSOLUTE_MOMENT_TOLERANCE_NM = 1e-4;
const RELATIVE_TOLERANCE = 1e-8;
const DIRECTIONS: Record<"FX" | "FY" | "FZ", Vec3> = {
  FX: [1, 0, 0],
  FY: [0, 1, 0],
  FZ: [0, 0, 1],
};

const add = (a: Vec3, b: Vec3): MutableVec3 => [a[0] + b[0], a[1] + b[1], a[2] + b[2]];
const scale = (a: Vec3, factor: number): MutableVec3 => [a[0] * factor, a[1] * factor, a[2] * factor];
const subtract = (a: Vec3, b: Vec3): MutableVec3 => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const cross = (a: Vec3, b: Vec3): MutableVec3 => [
  a[1] * b[2] - a[2] * b[1],
  a[2] * b[0] - a[0] * b[2],
  a[0] * b[1] - a[1] * b[0],
];
const norm = (a: Vec3): number => Math.hypot(a[0], a[1], a[2]);
const finite = (value: number, label: string): number => {
  if (!Number.isFinite(value)) throw new Error("Non-finite equilibrium audit value: " + label);
  return value;
};
const vector3 = (values: readonly number[], offset: number, label: string): MutableVec3 => {
  const result: MutableVec3 = [
    finite(values[offset], label + "[0]"),
    finite(values[offset + 1], label + "[1]"),
    finite(values[offset + 2], label + "[2]"),
  ];
  return result;
};
const tolerance = (absolute: number, scaleValue: number): number =>
  absolute + RELATIVE_TOLERANCE * Math.max(1, scaleValue);
const assertFiniteVector = (values: readonly number[], label: string): void => {
  values.forEach((value, index) => finite(value, label + "[" + index + "]"));
};

interface MemberLoadResultant {
  forceN: MutableVec3;
  momentAboutStartNm: MutableVec3;
}

function addInto(target: MutableVec3, value: Vec3): void {
  target[0] += value[0];
  target[1] += value[1];
  target[2] += value[2];
}

function requireFactor(plan: PyNiteFEA321ModelPlan, caseName: string): number {
  const factor = plan.loadCombination.factors[caseName];
  if (typeof factor !== "number" || !Number.isFinite(factor)) {
    throw new Error("Missing or non-finite load-combination factor for " + caseName);
  }
  return factor;
}

/**
 * Recomputes whole-model and member free-body equilibrium from the submitted
 * canonical SI loads plus mapped PyNite reactions/member-end actions.
 *
 * This deliberately does not trust PyNite's check_statics flag or worker-supplied
 * pass flags. It is a numerical consistency audit, not a design/safety check.
 */
export function calculatePyNiteIndependentEquilibrium(
  plan: PyNiteFEA321ModelPlan,
  nodeResults: readonly PyNiteEquilibriumNodeResult[],
  memberResults: readonly PyNiteEquilibriumMemberResult[],
): PyNiteIndependentEquilibriumDiagnostic {
  if (plan.nodes.length === 0 || plan.members.length === 0) {
    throw new Error("Equilibrium audit requires a non-empty frame model with nodes and members");
  }
  const nodesById = new Map(plan.nodes.map(node => [node.name, node]));
  const membersById = new Map(plan.members.map(member => [member.name, member]));
  const resultNodesById = new Map(nodeResults.map(node => [node.nodeId, node]));
  const resultMembersById = new Map(memberResults.map(member => [member.memberId, member]));

  if (resultNodesById.size !== plan.nodes.length || plan.nodes.some(node => !resultNodesById.has(node.name))) {
    throw new Error("Equilibrium audit requires exactly one result row for every submitted node");
  }
  if (resultMembersById.size !== plan.members.length || plan.members.some(member => !resultMembersById.has(member.name))) {
    throw new Error("Equilibrium audit requires exactly one result row for every submitted member");
  }

  const referenceNode = plan.nodes[0];
  if (!referenceNode) throw new Error("Equilibrium audit requires at least one analysis node");
  const momentReferencePoint: Vec3 = [
    finite(referenceNode.xM, "moment reference X"),
    finite(referenceNode.yM, "moment reference Y"),
    finite(referenceNode.zM, "moment reference Z"),
  ];

  const memberLoads = new Map<string, MemberLoadResultant>();
  for (const member of plan.members) {
    const start = nodesById.get(member.iNode);
    const end = nodesById.get(member.jNode);
    if (!start || !end) throw new Error("Equilibrium audit found a member with a missing endpoint: " + member.name);
    const delta: Vec3 = [end.xM - start.xM, end.yM - start.yM, end.zM - start.zM];
    const geometricLength = norm(delta);
    if (!Number.isFinite(geometricLength) || geometricLength <= 0 ||
        !Number.isFinite(member.lengthM) ||
        Math.abs(geometricLength - member.lengthM) > 1e-9 * Math.max(1, geometricLength)) {
      throw new Error("Equilibrium audit found inconsistent member geometry: " + member.name);
    }
    memberLoads.set(member.name, { forceN: [0, 0, 0], momentAboutStartNm: [0, 0, 0] });
  }

  const globalForce: MutableVec3 = [0, 0, 0];
  const globalMoment: MutableVec3 = [0, 0, 0];
  let globalForceScale = 0;
  let globalMomentScale = 0;

  for (const load of plan.loads) {
    const factor = requireFactor(plan, load.caseName);
    if (load.kind === "node-load") {
      const node = nodesById.get(load.nodeName);
      if (!node) throw new Error("Equilibrium audit found an unknown nodal load target: " + load.nodeName);
      const position: Vec3 = [node.xM, node.yM, node.zM];
      const magnitude = finite(load.magnitude * factor, "nodal load " + load.sourceLoadId);
      if (load.direction === "MX" || load.direction === "MY" || load.direction === "MZ") {
        const axis = load.direction === "MX" ? [1, 0, 0] as const
          : load.direction === "MY" ? [0, 1, 0] as const : [0, 0, 1] as const;
        const couple = scale(axis, magnitude);
        addInto(globalMoment, couple);
        globalMomentScale += norm(couple);
      } else {
        const force = scale(DIRECTIONS[load.direction], magnitude);
        const moment = cross(subtract(position, momentReferencePoint), force);
        addInto(globalForce, force);
        addInto(globalMoment, moment);
        globalForceScale += norm(force);
        globalMomentScale += norm(moment);
      }
      continue;
    }

    const member = membersById.get(load.memberName);
    if (!member) throw new Error("Equilibrium audit found an unknown member load target: " + load.memberName);
    const startNode = nodesById.get(member.iNode)!;
    const endNode = nodesById.get(member.jNode)!;
    const start: Vec3 = [startNode.xM, startNode.yM, startNode.zM];
    const delta: Vec3 = [endNode.xM - startNode.xM, endNode.yM - startNode.yM, endNode.zM - startNode.zM];
    const memberLoad = memberLoads.get(member.name)!;
    const axis = DIRECTIONS[load.direction];

    if (load.kind === "member-point-load") {
      const force = scale(axis, finite(load.magnitudeN * factor, "member point load " + load.sourceLoadId));
      const positionRatio = load.distanceFromStartM / member.lengthM;
      const relativePosition = scale(delta, positionRatio);
      const momentAboutStart = cross(relativePosition, force);
      const position: Vec3 = add(start, relativePosition);
      const globalMomentContribution = cross(subtract(position, momentReferencePoint), force);
      addInto(memberLoad.forceN, force);
      addInto(memberLoad.momentAboutStartNm, momentAboutStart);
      addInto(globalForce, force);
      addInto(globalMoment, globalMomentContribution);
      globalForceScale += norm(force);
      globalMomentScale += norm(globalMomentContribution);
    } else {
      const startIntensity = finite(load.startIntensityNPerM * factor, "distributed load start " + load.sourceLoadId);
      const endIntensity = finite(load.endIntensityNPerM * factor, "distributed load end " + load.sourceLoadId);
      const span = load.endDistanceM - load.startDistanceM;
      const resultantMagnitude = span * (startIntensity + endIntensity) / 2;
      // Integral x*w(x) dx, measured from the member start. This remains
      // defined when opposite-signed intensities produce a zero net force.
      const firstMomentAboutMemberStart = load.startDistanceM * resultantMagnitude +
        span * span * (startIntensity / 6 + endIntensity / 3);
      const force = scale(axis, resultantMagnitude);
      const momentAboutStart = scale(cross(delta, axis), firstMomentAboutMemberStart / member.lengthM);
      const globalMomentContribution = add(cross(subtract(start, momentReferencePoint), force), momentAboutStart);
      addInto(memberLoad.forceN, force);
      addInto(memberLoad.momentAboutStartNm, momentAboutStart);
      addInto(globalForce, force);
      addInto(globalMoment, globalMomentContribution);
      globalForceScale += norm(force);
      globalMomentScale += norm(globalMomentContribution);
    }
  }

  for (const node of plan.nodes) {
    const result = resultNodesById.get(node.name)!;
    if (!Array.isArray(result.reactionsNAndNm) || result.reactionsNAndNm.length !== 6) {
      throw new Error("Equilibrium audit received an invalid reaction vector for node " + node.name);
    }
    const reactionForce = vector3(result.reactionsNAndNm, 0, "reaction force " + node.name);
    const reactionMoment = vector3(result.reactionsNAndNm, 3, "reaction moment " + node.name);
    const position: Vec3 = [node.xM, node.yM, node.zM];
    const momentFromReactionForce = cross(subtract(position, momentReferencePoint), reactionForce);
    addInto(globalForce, reactionForce);
    addInto(globalMoment, add(momentFromReactionForce, reactionMoment));
    globalForceScale += norm(reactionForce);
    globalMomentScale += norm(momentFromReactionForce) + norm(reactionMoment);
  }

  const globalForceResidual = globalForce;
  const globalMomentResidual = globalMoment;
  assertFiniteVector(globalForceResidual, "global force residual");
  assertFiniteVector(globalMomentResidual, "global moment residual");
  finite(globalForceScale, "global force scale");
  finite(globalMomentScale, "global moment scale");
  const globalForceMagnitude = finite(norm(globalForceResidual), "global force residual magnitude");
  const globalMomentMagnitude = finite(norm(globalMomentResidual), "global moment residual magnitude");
  const globalForceTolerance = tolerance(ABSOLUTE_FORCE_TOLERANCE_N, globalForceScale);
  const globalMomentTolerance = tolerance(ABSOLUTE_MOMENT_TOLERANCE_NM, globalMomentScale);
  finite(globalForceTolerance, "global force tolerance");
  finite(globalMomentTolerance, "global moment tolerance");
  const globalWithinTolerance = globalForceMagnitude <= globalForceTolerance &&
    globalMomentMagnitude <= globalMomentTolerance;

  const memberDiagnostics = plan.members.map(member => {
    const result = resultMembersById.get(member.name)!;
    if (!Array.isArray(result.globalEndActionsNAndNm) || result.globalEndActionsNAndNm.length !== 12) {
      throw new Error("Equilibrium audit received an invalid global end-action vector for member " + member.name);
    }
    const actions = result.globalEndActionsNAndNm;
    const startForce = vector3(actions, 0, "start force " + member.name);
    const startMoment = vector3(actions, 3, "start moment " + member.name);
    const endForce = vector3(actions, 6, "end force " + member.name);
    const endMoment = vector3(actions, 9, "end moment " + member.name);
    const startNode = nodesById.get(member.iNode)!;
    const endNode = nodesById.get(member.jNode)!;
    const delta: Vec3 = [endNode.xM - startNode.xM, endNode.yM - startNode.yM, endNode.zM - startNode.zM];
    const load = memberLoads.get(member.name)!;
    const endForceMoment = cross(delta, endForce);
    const forceResidual = add(add(startForce, endForce), load.forceN);
    const momentResidual = add(add(add(startMoment, endMoment), endForceMoment), load.momentAboutStartNm);
    assertFiniteVector(forceResidual, "member force residual " + member.name);
    assertFiniteVector(momentResidual, "member moment residual " + member.name);
    const forceMagnitude = finite(norm(forceResidual), "member force residual magnitude " + member.name);
    const momentMagnitude = finite(norm(momentResidual), "member moment residual magnitude " + member.name);
    const forceScale = norm(startForce) + norm(endForce) + norm(load.forceN);
    const momentScale = norm(startMoment) + norm(endMoment) + norm(endForceMoment) + norm(load.momentAboutStartNm);
    const forceTolerance = tolerance(ABSOLUTE_FORCE_TOLERANCE_N, forceScale);
    const momentTolerance = tolerance(ABSOLUTE_MOMENT_TOLERANCE_NM, momentScale);
    finite(forceTolerance, "member force tolerance " + member.name);
    finite(momentTolerance, "member moment tolerance " + member.name);
    return {
      memberId: member.name,
      forceResidualN: forceResidual,
      momentResidualNm: momentResidual,
      forceResidualMagnitudeN: forceMagnitude,
      momentResidualMagnitudeNm: momentMagnitude,
      forceToleranceN: forceTolerance,
      momentToleranceNm: momentTolerance,
      withinTolerance: forceMagnitude <= forceTolerance && momentMagnitude <= momentTolerance,
    };
  });

  const memberActionsWithinTolerance = memberDiagnostics.every(item => item.withinTolerance);
  return {
    method: "canonical-load-resultant-v1",
    absoluteToleranceN: ABSOLUTE_FORCE_TOLERANCE_N,
    absoluteToleranceNm: ABSOLUTE_MOMENT_TOLERANCE_NM,
    relativeTolerance: RELATIVE_TOLERANCE,
    momentReferencePointM: momentReferencePoint,
    globalForceResidualN: globalForceResidual,
    globalMomentResidualNm: globalMomentResidual,
    globalForceResidualMagnitudeN: globalForceMagnitude,
    globalMomentResidualMagnitudeNm: globalMomentMagnitude,
    globalForceToleranceN: globalForceTolerance,
    globalMomentToleranceNm: globalMomentTolerance,
    globalWithinTolerance,
    members: memberDiagnostics,
    memberActionsWithinTolerance,
    withinTolerance: globalWithinTolerance && memberActionsWithinTolerance,
  };
}
