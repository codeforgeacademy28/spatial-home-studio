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
export interface StructuralModel {
  columns: readonly StructuralColumn[];
  beams: readonly StructuralBeam[];
  foundations: readonly StructuralFoundation[];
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
  const register = (id: string, kind: StructuralElementKind) => {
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
