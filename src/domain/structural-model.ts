import type { Level } from "./building";

export type StructuralElementKind = "column" | "beam" | "foundation";
export type FoundationKind = "isolated" | "strip" | "raft";

export interface StructuralColumn {
  id: string;
  levelId: string;
  center: readonly [number, number];
  width: number;
  depth: number;
  height: number;
  baseElevation: number;
  rotationDegrees?: number;
}

export interface StructuralBeam {
  id: string;
  levelId: string;
  start: readonly [number, number];
  end: readonly [number, number];
  width: number;
  depth: number;
  baseElevation: number;
}

export interface StructuralFoundation {
  id: string;
  levelId: string;
  kind: FoundationKind;
  center: readonly [number, number];
  width: number;
  depth: number;
  thickness: number;
  baseElevation: number;
  rotationDegrees?: number;
}

/** Renderer-neutral, metric structural primitives. These are geometric quantities, not a structural design. */
export interface StructuralNode {
  id: string;
  levelId: string;
  position: readonly [number, number];
  elevation: number;
}

export type StructuralConnectionType = "rigid" | "pinned" | "semi-rigid";
export type StructuralMemberEnd = "start" | "end" | "base" | "top" | "center";

export interface StructuralConnection {
  id: string;
  nodeId: string;
  memberKind: StructuralElementKind;
  memberId: string;
  memberEnd: StructuralMemberEnd;
  type: StructuralConnectionType;
}

export type StructuralSupportKind = "fixed" | "pinned" | "roller" | "custom";
export interface StructuralSupportRestraints {
  ux: boolean;
  uy: boolean;
  uz: boolean;
  rx: boolean;
  ry: boolean;
  rz: boolean;
}
export interface StructuralSupport {
  id: string;
  nodeId: string;
  kind: StructuralSupportKind;
  restraints: StructuralSupportRestraints;
}

/** Optional topology arrays preserve compatibility with projects authored before nodes/supports existed. */
export interface StructuralModel {
  columns: readonly StructuralColumn[];
  beams: readonly StructuralBeam[];
  foundations: readonly StructuralFoundation[];
  nodes?: readonly StructuralNode[];
  connections?: readonly StructuralConnection[];
  supports?: readonly StructuralSupport[];
}

export interface StructuralModelIssue {
  code: string;
  elementId: string;
  message: string;
}

export interface StructuralQuantityRow {
  elementId: string;
  kind: StructuralElementKind;
  levelId: string;
  volume: number;
}

export interface StructuralQuantitySchedule {
  units: "m";
  volumeUnits: "m³";
  method: "primitive-prism-geometric-volume";
  rows: readonly StructuralQuantityRow[];
  totals: {
    columnCount: number;
    beamCount: number;
    foundationCount: number;
    volume: number;
    columnVolume: number;
    beamVolume: number;
    foundationVolume: number;
  };
}

const EPSILON = 1e-9;

function finitePair(point: readonly [number, number]): boolean {
  return point.length === 2 && point.every(Number.isFinite);
}

function positiveFinite(...values: number[]): boolean {
  return values.every(value => Number.isFinite(value) && value > 0);
}

/** Validate IDs, storey references and positive finite primitive geometry in metres. */
export function validateStructuralModel(
  model: StructuralModel,
  levels: readonly Pick<Level, "id">[],
): StructuralModelIssue[] {
  const issues: StructuralModelIssue[] = [];
  const levelIds = new Set(levels.map(level => level.id));
  const ids = new Set<string>();
  const register = (id: string, kind: string) => {
    if (!id.trim()) issues.push({ code: "EMPTY_ID", elementId: id, message: `${kind} ID cannot be empty` });
    else if (ids.has(id)) issues.push({ code: "DUPLICATE_ID", elementId: id, message: `Duplicate structural element ID: ${id}` });
    else ids.add(id);
  };
  const checkLevel = (id: string, levelId: string) => {
    if (!levelIds.has(levelId)) issues.push({ code: "UNKNOWN_LEVEL", elementId: id, message: `Structural element references unknown storey ${levelId}` });
  };

  for (const column of model.columns) {
    register(column.id, "column");
    checkLevel(column.id, column.levelId);
    if (!finitePair(column.center) || !positiveFinite(column.width, column.depth, column.height) ||
        !Number.isFinite(column.baseElevation) ||
        (column.rotationDegrees !== undefined && !Number.isFinite(column.rotationDegrees))) {
      issues.push({ code: "INVALID_COLUMN_GEOMETRY", elementId: column.id, message: "Column requires finite placement/elevation and positive finite width, depth and height" });
    }
  }

  for (const beam of model.beams) {
    register(beam.id, "beam");
    checkLevel(beam.id, beam.levelId);
    const length = finitePair(beam.start) && finitePair(beam.end)
      ? Math.hypot(beam.end[0] - beam.start[0], beam.end[1] - beam.start[1])
      : 0;
    if (!finitePair(beam.start) || !finitePair(beam.end) || !Number.isFinite(length) || length <= EPSILON ||
        !positiveFinite(beam.width, beam.depth) || !Number.isFinite(beam.baseElevation)) {
      issues.push({ code: "INVALID_BEAM_GEOMETRY", elementId: beam.id, message: "Beam requires a non-degenerate finite baseline, finite elevation and positive finite width/depth" });
    }
  }

  for (const foundation of model.foundations) {
    register(foundation.id, "foundation");
    checkLevel(foundation.id, foundation.levelId);
    if (!finitePair(foundation.center) || !positiveFinite(foundation.width, foundation.depth, foundation.thickness) ||
        !Number.isFinite(foundation.baseElevation) ||
        (foundation.rotationDegrees !== undefined && !Number.isFinite(foundation.rotationDegrees)) ||
        !["isolated", "strip", "raft"].includes(foundation.kind)) {
      issues.push({ code: "INVALID_FOUNDATION_GEOMETRY", elementId: foundation.id, message: "Foundation requires a supported kind, finite placement/elevation and positive finite width, depth and thickness" });
    }
  }
  const nodes = model.nodes ?? [];
  const connections = model.connections ?? [];
  const supports = model.supports ?? [];
  const nodeById = new Map(nodes.map(node => [node.id, node]));
  for (const node of nodes) {
    register(node.id, "node");
    checkLevel(node.id, node.levelId);
    if (!finitePair(node.position) || !Number.isFinite(node.elevation)) {
      issues.push({ code: "INVALID_NODE_GEOMETRY", elementId: node.id, message: "Node requires finite plan position and elevation" });
    }
  }

  const memberById = new Map<string, { kind: StructuralElementKind; levelId: string; expected: Partial<Record<StructuralMemberEnd, readonly [number, number]>> }>();
  for (const item of model.columns) memberById.set(item.id, { kind: "column", levelId: item.levelId, expected: { base: item.center, top: item.center } });
  for (const item of model.beams) memberById.set(item.id, { kind: "beam", levelId: item.levelId, expected: { start: item.start, end: item.end } });
  for (const item of model.foundations) memberById.set(item.id, { kind: "foundation", levelId: item.levelId, expected: { center: item.center } });
  const attachedEnds = new Set<string>();
  for (const connection of connections) {
    register(connection.id, "connection");
    const node = nodeById.get(connection.nodeId);
    const member = memberById.get(connection.memberId);
    if (!node) issues.push({ code: "DANGLING_CONNECTION_NODE", elementId: connection.id, message: `Connection references missing node ${connection.nodeId}` });
    if (!member || member.kind !== connection.memberKind) {
      issues.push({ code: "DANGLING_CONNECTION_MEMBER", elementId: connection.id, message: `Connection references missing or mismatched ${connection.memberKind} ${connection.memberId}` });
      continue;
    }
    if (!["rigid", "pinned", "semi-rigid"].includes(connection.type)) {
      issues.push({ code: "INVALID_CONNECTION_TYPE", elementId: connection.id, message: "Connection type must be rigid, pinned or semi-rigid" });
    }
    const validEnd = member.kind === "beam" ? ["start", "end"].includes(connection.memberEnd)
      : member.kind === "column" ? ["base", "top"].includes(connection.memberEnd)
      : ["center"].includes(connection.memberEnd);
    if (!validEnd) {
      issues.push({ code: "INVALID_MEMBER_END", elementId: connection.id, message: `Connection end ${connection.memberEnd} is not valid for ${member.kind}` });
      continue;
    }
    const key = `${connection.memberId}:${connection.memberEnd}`;
    if (attachedEnds.has(key)) issues.push({ code: "DUPLICATE_MEMBER_CONNECTION", elementId: connection.id, message: "A member end may connect to only one node" });
    attachedEnds.add(key);
    if (node) {
      if (node.levelId !== member.levelId) issues.push({ code: "CONNECTION_LEVEL_MISMATCH", elementId: connection.id, message: "Connected node and member must belong to the same storey" });
      const expected = member.expected[connection.memberEnd];
      if (expected && Math.hypot(node.position[0] - expected[0], node.position[1] - expected[1]) > 0.02) {
        issues.push({ code: "CONNECTION_POSITION_MISMATCH", elementId: connection.id, message: "Connected node must coincide with the member end within 0.02 m" });
      }
    }
  }

  const supportedNodes = new Set<string>();
  for (const support of supports) {
    register(support.id, "support");
    if (!nodeById.has(support.nodeId)) issues.push({ code: "DANGLING_SUPPORT_NODE", elementId: support.id, message: `Support references missing node ${support.nodeId}` });
    if (!["fixed", "pinned", "roller", "custom"].includes(support.kind)) issues.push({ code: "INVALID_SUPPORT_KIND", elementId: support.id, message: "Support kind must be fixed, pinned, roller or custom" });
    const restraints = support.restraints;
    if (!restraints || !["ux", "uy", "uz", "rx", "ry", "rz"].every(key => typeof restraints[key as keyof StructuralSupportRestraints] === "boolean") ||
        !Object.values(restraints).some(value => value === true)) {
      issues.push({ code: "INVALID_SUPPORT_RESTRAINTS", elementId: support.id, message: "Support must define boolean restraints and restrain at least one degree of freedom" });
    }
    if (supportedNodes.has(support.nodeId)) issues.push({ code: "DUPLICATE_NODE_SUPPORT", elementId: support.id, message: "A node may have only one support condition" });
    supportedNodes.add(support.nodeId);
  }
  return issues;
}

function assertValid(model: StructuralModel, levels: readonly Pick<Level, "id">[]): void {
  const issues = validateStructuralModel(model, levels);
  if (issues.length) throw new Error(issues.map(issue => `${issue.code}: ${issue.message}`).join("; "));
}

/**
 * Calculate simple prism volumes. Beam volume uses centreline length × width × depth;
 * column/foundation volumes use width × depth × height/thickness. Junction overlap,
 * reinforcement, excavation, soil, load paths and design-code checks are excluded.
 */
export function calculateStructuralQuantitySchedule(
  model: StructuralModel,
  levels: readonly Pick<Level, "id">[],
): StructuralQuantitySchedule {
  assertValid(model, levels);
  const rows: StructuralQuantityRow[] = [
    ...model.columns.map(item => ({
      elementId: item.id, kind: "column" as const, levelId: item.levelId,
      volume: item.width * item.depth * item.height,
    })),
    ...model.beams.map(item => ({
      elementId: item.id, kind: "beam" as const, levelId: item.levelId,
      volume: Math.hypot(item.end[0] - item.start[0], item.end[1] - item.start[1]) * item.width * item.depth,
    })),
    ...model.foundations.map(item => ({
      elementId: item.id, kind: "foundation" as const, levelId: item.levelId,
      volume: item.width * item.depth * item.thickness,
    })),
  ].sort((a, b) => a.levelId.localeCompare(b.levelId) || a.kind.localeCompare(b.kind) || a.elementId.localeCompare(b.elementId));

  const sum = (kind: StructuralElementKind) => rows.filter(row => row.kind === kind).reduce((total, row) => total + row.volume, 0);
  const columnVolume = sum("column");
  const beamVolume = sum("beam");
  const foundationVolume = sum("foundation");
  return {
    units: "m",
    volumeUnits: "m³",
    method: "primitive-prism-geometric-volume",
    rows,
    totals: {
      columnCount: model.columns.length,
      beamCount: model.beams.length,
      foundationCount: model.foundations.length,
      volume: columnVolume + beamVolume + foundationVolume,
      columnVolume,
      beamVolume,
      foundationVolume,
    },
  };
}
