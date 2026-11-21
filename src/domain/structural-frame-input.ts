import type { Level } from "./building";
import {
  validateStructuralModel,
  type StructuralLoad,
  type StructuralMaterial,
  type StructuralModel,
  type StructuralSection,
  type StructuralSupportRestraints,
} from "./structural-model";
import { diagnoseStructuralAnalysisReadiness } from "./structural-analysis-readiness";

export type Vector3 = readonly [number, number, number];

export interface FrameInputNode {
  id: string;
  /** Solver global axes are X=east/plan-X, Y=vertical elevation, Z=plan-Z; units metres. */
  positionM: Vector3;
  restraints?: StructuralSupportRestraints;
}

export interface FrameInputElement {
  id: string;
  startNodeId: string;
  endNodeId: string;
  material: Pick<StructuralMaterial, "id" | "elasticModulusPa" | "poissonRatio" | "densityKgPerM3">;
  section: Pick<StructuralSection, "id" | "areaM2" | "inertiaYM4" | "inertiaZM4" | "torsionalConstantM4">;
  /** Deterministic right-handed member axes; section properties refer to local Y/Z. */
  localAxes: { x: Vector3; y: Vector3; z: Vector3 };
  /** Local rotational releases at each element end; true means released. */
  startEndReleases: { rx: boolean; ry: boolean; rz: boolean };
  endEndReleases: { rx: boolean; ry: boolean; rz: boolean };
  lengthM: number;
}

export interface FrameInputLoadCase {
  id: string;
  name: string;
  category: string;
  nodalLoads: readonly StructuralLoad[];
  /** Member-targeted point and distributed forces retain their originating load case. */
  memberLoads: readonly StructuralLoad[];
}

export interface FrameInputLoadCombination {
  id: string;
  name: string;
  factors: readonly { loadCaseId: string; factor: number }[];
}

export interface StructuralFrameInput {
  coordinateConvention: "global-X-planX-Y-elevation-Z-planZ";
  units: "SI";
  nodes: readonly FrameInputNode[];
  elements: readonly FrameInputElement[];
  loadCases: readonly FrameInputLoadCase[];
  loadCombinations: readonly FrameInputLoadCombination[];
  warnings: readonly string[];
}

export interface StructuralFrameInputIssue {
  code: string;
  elementId: string;
  message: string;
}

export type StructuralFrameInputResult =
  | { ok: true; input: StructuralFrameInput; issues: readonly [] }
  | { ok: false; input: null; issues: readonly StructuralFrameInputIssue[] };

const EPS = 1e-10;
const dot = (a: Vector3, b: Vector3) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const cross = (a: Vector3, b: Vector3): Vector3 => [
  a[1] * b[2] - a[2] * b[1],
  a[2] * b[0] - a[0] * b[2],
  a[0] * b[1] - a[1] * b[0],
];
const scale = (a: Vector3, factor: number): Vector3 => [a[0] * factor, a[1] * factor, a[2] * factor];
const subtract = (a: Vector3, b: Vector3): Vector3 => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const norm = (a: Vector3) => Math.hypot(a[0], a[1], a[2]);
const normalize = (a: Vector3): Vector3 => {
  const length = norm(a);
  if (!Number.isFinite(length) || length <= EPS) throw new Error("Cannot normalize a zero-length vector");
  return scale(a, 1 / length);
};

export function calculateStructuralLocalAxes(start: Vector3, end: Vector3, rollRadians = 0): { x: Vector3; y: Vector3; z: Vector3 } {
  const x = normalize(subtract(end, start));
  // Prefer global up for horizontal/sloping members. For near-vertical members,
  // use global X to avoid a numerically singular projection.
  const reference: Vector3 = Math.abs(dot(x, [0, 1, 0])) < 0.95 ? [0, 1, 0] : [1, 0, 0];
  const projected = subtract(reference, scale(x, dot(reference, x)));
  const y = normalize(projected);
  const z = normalize(cross(x, y));
  // Right-handed Rodrigues rotation about local +X. The angle is authored in radians.
  const cosine = Math.cos(rollRadians);
  const sine = Math.sin(rollRadians);
  const rolledY = normalize([
    y[0] * cosine + z[0] * sine,
    y[1] * cosine + z[1] * sine,
    y[2] * cosine + z[2] * sine,
  ]);
  const rolledZ = normalize([
    z[0] * cosine - y[0] * sine,
    z[1] * cosine - y[1] * sine,
    z[2] * cosine - y[2] * sine,
  ]);
  return { x, y: rolledY, z: rolledZ };
}

/**
 * Converts the authored structural submodel into an explicit 3D frame-input DTO.
 * This is not an Awatif binding or a solver. It never snaps coordinates, invents
 * material/section data, or guesses connection releases.
 */
export function buildStructuralFrameInput(
  model: StructuralModel,
  levels: readonly Pick<Level, "id">[],
): StructuralFrameInputResult {
  const issues: StructuralFrameInputIssue[] = [];
  const add = (code: string, elementId: string, message: string) =>
    issues.push({ code, elementId, message });

  for (const issue of validateStructuralModel(model, levels)) {
    add(issue.code, issue.elementId, issue.message);
  }
  for (const issue of diagnoseStructuralAnalysisReadiness(model, levels)) {
    if (issue.severity === "blocker") add(issue.code, issue.elementId, issue.message);
  }

  const frameMembers = [
    ...model.columns.map(member => ({ id: member.id, kind: "column" as const, startEnd: "base" as const, endEnd: "top" as const })),
    ...model.beams.map(member => ({ id: member.id, kind: "beam" as const, startEnd: "start" as const, endEnd: "end" as const })),
  ];
  const connectionByEnd = new Map(
    (model.connections ?? []).map(connection => [`${connection.memberId}:${connection.memberEnd}`, connection]),
  );
  const frameNodeIds = new Set((model.connections ?? [])
    .filter(connection => frameMembers.some(member => member.id === connection.memberId))
    .map(connection => connection.nodeId));
  for (const loadCase of model.loadCases ?? []) {
    for (const load of loadCase.loads) {
      if (load.targetKind === "node" && !frameNodeIds.has(load.targetId)) {
        add("LOAD_NODE_NOT_IN_FRAME_MODEL", load.id,
          "Nodal loads must target a node connected to an analysed beam or column; disconnected nodes are not silently added to the frame model.");
      }
    }
  }
  for (const member of frameMembers) {
    for (const end of [member.startEnd, member.endEnd]) {
      const connection = connectionByEnd.get(`${member.id}:${end}`);
      if (connection?.type === "pinned" && !connection.endReleases) {
        add("PINNED_RELEASES_REQUIRED", connection.id,
          "Pinned connection requires explicit local rx/ry/rz release flags; no release pattern is inferred from the label.");
      } else if (connection?.type === "semi-rigid") {
        add("SEMI_RIGID_STIFFNESS_UNAVAILABLE", connection.id,
          "Semi-rigid joints require explicit rotational spring stiffness, which is not represented by the current model.");
      }
    }
  }

  if (issues.length) {
    const unique = new Map(issues.map(issue => [`${issue.code}:${issue.elementId}:${issue.message}`, issue]));
    return { ok: false, input: null, issues: [...unique.values()].sort((a, b) =>
      a.code.localeCompare(b.code) || a.elementId.localeCompare(b.elementId) || a.message.localeCompare(b.message),
    ) };
  }

  const nodeById = new Map((model.nodes ?? []).map(node => [node.id, node]));
  const supportByNode = new Map((model.supports ?? []).map(support => [support.nodeId, support]));
  const nodes: FrameInputNode[] = (model.nodes ?? [])
    .filter(node => frameMembers.some(member =>
      (connectionByEnd.get(`${member.id}:${member.startEnd}`)?.nodeId === node.id) ||
      (connectionByEnd.get(`${member.id}:${member.endEnd}`)?.nodeId === node.id),
    ))
    .map(node => {
      const support = supportByNode.get(node.id);
      return {
        id: node.id,
        positionM: [node.position[0], node.elevation, node.position[1]] as const,
        ...(support ? { restraints: { ...support.restraints } } : {}),
      };
    })
    .sort((a, b) => a.id.localeCompare(b.id));

  const materials = new Map((model.materials ?? []).map(material => [material.id, material]));
  const sections = new Map((model.sections ?? []).map(section => [section.id, section]));
  const elements: FrameInputElement[] = frameMembers.map(member => {
    const authored = member.kind === "column"
      ? model.columns.find(item => item.id === member.id)!
      : model.beams.find(item => item.id === member.id)!;
    const startConnection = connectionByEnd.get(`${member.id}:${member.startEnd}`)!;
    const endConnection = connectionByEnd.get(`${member.id}:${member.endEnd}`)!;
    const startNode = nodeById.get(startConnection.nodeId)!;
    const endNode = nodeById.get(endConnection.nodeId)!;
    const start: Vector3 = [startNode.position[0], startNode.elevation, startNode.position[1]];
    const end: Vector3 = [endNode.position[0], endNode.elevation, endNode.position[1]];
    const material = materials.get(authored.materialId!)!;
    const section = sections.get(authored.sectionId!)!;
    const rollRadians = authored.localAxisRollRadians ?? 0;
    const releases = (connection: typeof startConnection) => ({
      rx: connection.endReleases?.rx ?? false,
      ry: connection.endReleases?.ry ?? false,
      rz: connection.endReleases?.rz ?? false,
    });
    return {
      id: member.id,
      startNodeId: startNode.id,
      endNodeId: endNode.id,
      material: {
        id: material.id, elasticModulusPa: material.elasticModulusPa,
        poissonRatio: material.poissonRatio, densityKgPerM3: material.densityKgPerM3,
      },
      section: {
        id: section.id, areaM2: section.areaM2, inertiaYM4: section.inertiaYM4,
        inertiaZM4: section.inertiaZM4, torsionalConstantM4: section.torsionalConstantM4,
      },
      localAxes: calculateStructuralLocalAxes(start, end, rollRadians),
      startEndReleases: releases(startConnection),
      endEndReleases: releases(endConnection),
      lengthM: norm(subtract(end, start)),
    };
  }).sort((a, b) => a.id.localeCompare(b.id));

  const loadCases: FrameInputLoadCase[] = (model.loadCases ?? []).map(loadCase => ({
    id: loadCase.id,
    name: loadCase.name,
    category: loadCase.category,
    nodalLoads: loadCase.loads.filter(load => load.targetKind === "node").sort((a, b) => a.id.localeCompare(b.id)),
    memberLoads: loadCase.loads.filter(load => load.targetKind === "member").sort((a, b) => a.id.localeCompare(b.id)),
  })).sort((a, b) => a.id.localeCompare(b.id));

  const loadCombinations: FrameInputLoadCombination[] = (model.loadCombinations ?? []).map(combination => ({
    id: combination.id,
    name: combination.name,
    factors: [...combination.factors].sort((a, b) => a.loadCaseId.localeCompare(b.loadCaseId)),
  })).sort((a, b) => a.id.localeCompare(b.id));

  return {
    ok: true,
    issues: [],
    input: {
      coordinateConvention: "global-X-planX-Y-elevation-Z-planZ",
      units: "SI",
      nodes,
      elements,
      loadCases,
      loadCombinations,
      warnings: [
        "No solver has been invoked; this DTO is not an analysis result.",
        "Local axes use a deterministic global-reference basis plus authored local-X roll; verify solver axis and Iy/Iz conventions before interpreting results.",
        "Member-end releases are local rotational rx/ry/rz flags; translational releases and semi-rigid springs remain unsupported.",
        "Load cases and load-combination factors are preserved by identity; combinations are not expanded or interpreted by this DTO.",
      ],
    },
  };
}
