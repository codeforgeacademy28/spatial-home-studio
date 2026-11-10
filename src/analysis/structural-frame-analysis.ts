import type { BuildingModel } from "../domain/building";
import { validateStructuralModel, type StructuralElementKind, type StructuralModel, type StructuralLoadCase } from "../domain/structural-model";
import { getPositionsAndForces } from "./awatif-frame/l-solver/getPositionsAndForces";
import { getReactions } from "./awatif-frame/l-solver/getReactions";
import type { FrameElement, FrameElementProps, FrameInternalForces, FrameNode, FrameVector6 } from "./awatif-frame/mesh-types";

export type StructuralAnalysisSelection =
  | { kind: "load-case"; id: string }
  | { kind: "load-combination"; id: string };

export interface StructuralFrameNodeResult {
  nodeId: string;
  originalPosition: FrameNode;
  deformedPosition: FrameNode;
  displacement: [number, number, number];
  reaction: FrameVector6;
}

export interface StructuralFrameMemberResult {
  memberId: string;
  memberKind: "column" | "beam";
  internalForces: FrameInternalForces;
}

export interface StructuralFrameAnalysisResult {
  engine: { name: "Awatif"; version: "3.4.0"; sourceRevision: string; license: "MIT" };
  method: "linear-static-3d-frame";
  units: { length: "m"; force: "N"; moment: "N·m"; stress: "Pa" };
  nodes: StructuralFrameNodeResult[];
  members: StructuralFrameMemberResult[];
  equilibrium: { forceResidual: [number, number, number]; momentResidual: [number, number, number] };
  warnings: string[];
}

const SOURCE_REVISION = "c962730396ba9cc61b09c588130251f24d9383c6";
const EPSILON = 1e-9;

function fail(message: string): never {
  throw new Error(`FRAME_ANALYSIS_INVALID_MODEL: ${message}`);
}

function selectedLoadCases(model: StructuralModel, selection: StructuralAnalysisSelection): Array<{ loadCase: StructuralLoadCase; factor: number }> {
  if (selection.kind === "load-case") {
    const loadCase = model.loadCases?.find(item => item.id === selection.id);
    if (!loadCase) fail(`Unknown load case ${selection.id}`);
    return [{ loadCase, factor: 1 }];
  }
  const combination = model.loadCombinations?.find(item => item.id === selection.id);
  if (!combination) fail(`Unknown load combination ${selection.id}`);
  return combination.factors.map(item => {
    const loadCase = model.loadCases?.find(candidate => candidate.id === item.loadCaseId);
    if (!loadCase) fail(`Load combination references missing case ${item.loadCaseId}`);
    return { loadCase, factor: item.factor };
  });
}

/**
 * Runs a deliberately narrow, deterministic first-order linear-static 3D frame analysis.
 * Only connected beams/columns, explicit material+section records, node point forces/moments,
 * and explicit support restraints are supported. Foundations, distributed loads, semi-rigid
 * joints, shells, walls, nonlinear effects and code design are rejected/not modelled.
 */
export function analyzeLinearStaticFrame(
  building: BuildingModel,
  selection: StructuralAnalysisSelection,
): StructuralFrameAnalysisResult {
  const model = building.structural;
  if (!model) fail("The building has no structural model");
  const issues = validateStructuralModel(model, building.levels);
  if (issues.length) fail(issues.map(item => `${item.code}: ${item.message}`).join("; "));

  const frameMembers: Array<{ id: string; kind: "column" | "beam"; levelId: string; startEnd: "start" | "base"; finishEnd: "end" | "top"; materialId?: string; sectionId?: string }> = [
    ...model.columns.map(item => ({ id: item.id, kind: "column" as const, levelId: item.levelId, startEnd: "base" as const, finishEnd: "top" as const, materialId: item.materialId, sectionId: item.sectionId })),
    ...model.beams.map(item => ({ id: item.id, kind: "beam" as const, levelId: item.levelId, startEnd: "start" as const, finishEnd: "end" as const, materialId: item.materialId, sectionId: item.sectionId })),
  ].sort((a, b) => a.id.localeCompare(b.id));
  if (!frameMembers.length) fail("No beam or column members are available for frame analysis");
  if (model.foundations.length) fail("Foundation elements are not part of the frame solver; analyse only an explicitly isolated frame submodel");

  const nodesById = new Map((model.nodes ?? []).map(node => [node.id, node]));
  const connections = model.connections ?? [];
  const memberEnds = new Map<string, { startNodeId: string; endNodeId: string }>();
  const frameNodeIds = new Set<string>();
  for (const member of frameMembers) {
    if (!member.materialId || !member.sectionId) fail(`Member ${member.id} needs an assigned material and analytical section`);
    const material = model.materials?.find(item => item.id === member.materialId);
    const section = model.sections?.find(item => item.id === member.sectionId);
    if (!material || !section) fail(`Member ${member.id} has a missing material or section definition`);
    const start = connections.find(item => item.memberId === member.id && item.memberEnd === member.startEnd);
    const end = connections.find(item => item.memberId === member.id && item.memberEnd === member.finishEnd);
    if (!start || !end) fail(`Member ${member.id} must have explicit connected nodes at both ends`);
    if (start.type === "semi-rigid" || end.type === "semi-rigid") fail(`Member ${member.id} uses a semi-rigid connection, which this frame solver does not support`);
    if (start.memberKind !== member.kind || end.memberKind !== member.kind) fail(`Member ${member.id} connection kinds are inconsistent`);
    if (!nodesById.has(start.nodeId) || !nodesById.has(end.nodeId)) fail(`Member ${member.id} references a missing endpoint node`);
    if (start.nodeId === end.nodeId) fail(`Member ${member.id} cannot connect both ends to the same node`);
    memberEnds.set(member.id, { startNodeId: start.nodeId, endNodeId: end.nodeId });
    frameNodeIds.add(start.nodeId);
    frameNodeIds.add(end.nodeId);
  }

  const frameNodes = [...frameNodeIds].map(id => nodesById.get(id)!).sort((a, b) => a.id.localeCompare(b.id));
  const nodeIndex = new Map(frameNodes.map((node, index) => [node.id, index]));
  const nodes: FrameNode[] = frameNodes.map(node => [node.position[0], node.elevation, node.position[1]]);
  const elements: FrameElement[] = [];
  const elementProps = new Map<number, FrameElementProps>();
  const releases = new Map<number, [boolean, boolean, boolean, boolean]>();
  const memberOrder: Array<{ id: string; kind: "column" | "beam" }> = [];

  for (const member of frameMembers) {
    const endpoints = memberEnds.get(member.id)!;
    const startIndex = nodeIndex.get(endpoints.startNodeId);
    const endIndex = nodeIndex.get(endpoints.endNodeId);
    if (startIndex === undefined || endIndex === undefined) fail(`Member ${member.id} has an invalid node mapping`);
    const index = elements.length;
    elements.push([startIndex, endIndex]);
    memberOrder.push({ id: member.id, kind: member.kind });
    const material = model.materials!.find(item => item.id === member.materialId)!;
    const section = model.sections!.find(item => item.id === member.sectionId)!;
    const shearModulus = material.elasticModulusPa / (2 * (1 + material.poissonRatio));
    const props: FrameElementProps = {
      elasticity: material.elasticModulusPa,
      area: section.areaM2,
      momentInertiaY: section.inertiaYM4,
      momentInertiaZ: section.inertiaZM4,
      shearModulus,
      torsionalConstant: section.torsionalConstantM4,
    };
    if (![props.elasticity, props.area, props.momentInertiaY, props.momentInertiaZ, props.shearModulus, props.torsionalConstant].every(value => Number.isFinite(value) && value > 0)) {
      fail(`Member ${member.id} has invalid material or section properties`);
    }
    elementProps.set(index, props);
    const startConnection = connections.find(item => item.memberId === member.id && item.memberEnd === member.startEnd)!;
    const endConnection = connections.find(item => item.memberId === member.id && item.memberEnd === member.finishEnd)!;
    releases.set(index, [
      startConnection.type === "pinned", startConnection.type === "pinned",
      endConnection.type === "pinned", endConnection.type === "pinned",
    ]);
  }

  const supports = new Map<number, [boolean, boolean, boolean, boolean, boolean, boolean]>();
  for (const support of model.supports ?? []) {
    const index = nodeIndex.get(support.nodeId);
    if (index === undefined) fail(`Support ${support.id} is not attached to an analysed frame node`);
    const r = support.restraints;
    supports.set(index, [r.ux, r.uy, r.uz, r.rx, r.ry, r.rz]);
  }

  const loads = new Map<number, FrameVector6>();
  for (const { loadCase, factor } of selectedLoadCases(model, selection)) {
    for (const load of loadCase.loads) {
      if (load.targetKind !== "node" || (load.kind !== "point-force" && load.kind !== "moment")) {
        fail(`Load ${load.id} is not a nodal point force or nodal moment; distributed/member loads are not supported by this prototype`);
      }
      const index = nodeIndex.get(load.targetId);
      if (index === undefined) fail(`Load ${load.id} targets a node outside the analysed frame`);
      const vector: FrameVector6 = load.kind === "point-force"
        ? [load.components[0] * factor, load.components[1] * factor, load.components[2] * factor, 0, 0, 0]
        : [0, 0, 0, load.components[0] * factor, load.components[1] * factor, load.components[2] * factor];
      const current = loads.get(index) ?? [0, 0, 0, 0, 0, 0];
      loads.set(index, current.map((value, i) => value + vector[i]) as FrameVector6);
    }
  }

  let solved: ReturnType<typeof getPositionsAndForces>;
  try {
    solved = getPositionsAndForces(nodes, elements, loads, supports, elementProps, releases);
  } catch (cause) {
    throw new Error(`FRAME_ANALYSIS_SOLVER_FAILED: ${cause instanceof Error ? cause.message : "Numerical solver failed"}`);
  }
  if (solved.positions.length !== nodes.length * 3 || !solved.positions.every(Number.isFinite)) {
    fail("Solver returned missing or non-finite deformed coordinates");
  }
  for (const forces of solved.internalForces.values()) {
    if (!Object.values(forces).flat().every(Number.isFinite)) fail("Solver returned non-finite member forces");
  }
  const reactions = getReactions(nodes, elements, solved.internalForces, loads, supports);
  if (reactions.some(vector => !vector.every(Number.isFinite))) fail("Solver returned non-finite support reactions");

  const forceResidual: [number, number, number] = [0, 0, 0];
  const momentResidual: [number, number, number] = [0, 0, 0];
  const addMoment = (position: FrameNode, force: FrameVector6, sign: number) => {
    momentResidual[0] += sign * (position[1] * force[2] - position[2] * force[1] + force[3]);
    momentResidual[1] += sign * (position[2] * force[0] - position[0] * force[2] + force[4]);
    momentResidual[2] += sign * (position[0] * force[1] - position[1] * force[0] + force[5]);
  };
  for (let i = 0; i < nodes.length; i++) {
    const applied = loads.get(i) ?? [0, 0, 0, 0, 0, 0];
    const reaction = reactions[i] ?? [0, 0, 0, 0, 0, 0];
    for (let axis = 0; axis < 3; axis++) forceResidual[axis] += applied[axis] + reaction[axis];
    addMoment(nodes[i], applied, 1);
    addMoment(nodes[i], reaction, 1);
  }

  const warnings: string[] = [];
  const forceScale = Math.max(1, ...[...loads.values()].flat().map(Math.abs));
  const momentScale = Math.max(1, ...nodes.flatMap((node, index) => {
    const load = loads.get(index) ?? [0, 0, 0, 0, 0, 0];
    return [Math.hypot(node[0], node[1], node[2]) * Math.hypot(load[0], load[1], load[2]), Math.abs(load[3]), Math.abs(load[4]), Math.abs(load[5])];
  }));
  if (Math.hypot(...forceResidual) > Math.max(EPSILON, forceScale * 1e-7)) warnings.push("Global force equilibrium residual exceeds the prototype tolerance.");
  if (Math.hypot(...momentResidual) > Math.max(EPSILON, momentScale * 1e-7)) warnings.push("Global moment equilibrium residual exceeds the prototype tolerance.");

  const nodeResults = frameNodes.map((node, index) => ({
    nodeId: node.id,
    originalPosition: nodes[index],
    deformedPosition: [solved.positions[index * 3], solved.positions[index * 3 + 1], solved.positions[index * 3 + 2]] as FrameNode,
    displacement: [
      solved.positions[index * 3] - nodes[index][0],
      solved.positions[index * 3 + 1] - nodes[index][1],
      solved.positions[index * 3 + 2] - nodes[index][2],
    ] as [number, number, number],
    reaction: reactions[index] ?? [0, 0, 0, 0, 0, 0],
  }));
  const memberResults = memberOrder.map((member, index) => {
    const forces = solved.internalForces.get(index);
    if (!forces) fail(`Solver omitted internal forces for member ${member.id}`);
    return { memberId: member.id, memberKind: member.kind, internalForces: forces };
  });

  return {
    engine: { name: "Awatif", version: "3.4.0", sourceRevision: SOURCE_REVISION, license: "MIT" },
    method: "linear-static-3d-frame",
    units: { length: "m", force: "N", moment: "N·m", stress: "Pa" },
    nodes: nodeResults,
    members: memberResults,
    equilibrium: { forceResidual, momentResidual },
    warnings,
  };
}
