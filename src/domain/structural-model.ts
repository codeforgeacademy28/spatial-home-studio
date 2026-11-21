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
  /** User-controlled roll about the member local +X axis, in radians. */
  localAxisRollRadians?: number;
  materialId?: string;
  sectionId?: string;
}

export interface StructuralBeam {
  id: string;
  levelId: string;
  start: readonly [number, number];
  end: readonly [number, number];
  width: number;
  depth: number;
  baseElevation: number;
  /** User-controlled roll about the member local +X axis, in radians. */
  localAxisRollRadians?: number;
  materialId?: string;
  sectionId?: string;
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
  materialId?: string;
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

export interface StructuralMemberEndReleases {
  /** Local member-axis rotations: rx = torsion, ry/rz = flexural rotations. */
  rx: boolean;
  ry: boolean;
  rz: boolean;
}

export interface StructuralConnection {
  id: string;
  nodeId: string;
  memberKind: StructuralElementKind;
  memberId: string;
  memberEnd: StructuralMemberEnd;
  type: StructuralConnectionType;
  /** Explicit local rotational releases at this member end; absent means fully restrained. */
  endReleases?: StructuralMemberEndReleases;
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
export type StructuralMaterialCategory = "concrete" | "steel" | "timber" | "masonry" | "other";
export interface StructuralMaterial {
  id: string;
  name: string;
  category: StructuralMaterialCategory;
  densityKgPerM3: number;
  elasticModulusPa: number;
  poissonRatio: number;
  compressiveStrengthPa?: number;
  tensileStrengthPa?: number;
  yieldStrengthPa?: number;
  source?: string;
}

export type StructuralLoadCaseCategory = "dead" | "live" | "wind" | "seismic" | "snow" | "other";
export type StructuralLoadKind = "point-force" | "distributed-force" | "moment";
export interface StructuralLoad {
  id: string;
  targetKind: "member" | "node";
  targetId: string;
  kind: StructuralLoadKind;
  /** Global X/Y/Z components: N for forces, N/m for distributed forces, N·m for moments. */
  components: readonly [number, number, number];
  /** Optional member-load interval measured from member start; defaults to [0, 1] for distributed loads. */
  startRatio?: number;
  endRatio?: number;
  /** Required for member point forces: normalized position measured from member start, in [0, 1]. */
  positionRatio?: number;
  /** Optional global XYZ line-load intensity at the loaded interval end, in N/m; omitted means constant intensity. */
  endComponents?: readonly [number, number, number];
}
export interface StructuralLoadCase {
  id: string;
  name: string;
  category: StructuralLoadCaseCategory;
  loads: readonly StructuralLoad[];
}
export interface StructuralLoadFactor {
  loadCaseId: string;
  factor: number;
}
export interface StructuralLoadCombination {
  id: string;
  name: string;
  factors: readonly StructuralLoadFactor[];
}

/** Optional modelling arrays keep projects authored by earlier schemas compatible. */
export interface StructuralSection {
  id: string;
  name: string;
  /** SI section properties about the member's declared local axes. */
  areaM2: number;
  inertiaYM4: number;
  inertiaZM4: number;
  torsionalConstantM4: number;
  source?: string;
}

export interface StructuralModel {
  columns: readonly StructuralColumn[];
  beams: readonly StructuralBeam[];
  foundations: readonly StructuralFoundation[];
  nodes?: readonly StructuralNode[];
  connections?: readonly StructuralConnection[];
  supports?: readonly StructuralSupport[];
  materials?: readonly StructuralMaterial[];
  loadCases?: readonly StructuralLoadCase[];
  loadCombinations?: readonly StructuralLoadCombination[];
  sections?: readonly StructuralSection[];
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
  /** Density-derived mass is present only when an explicit material with density is assigned. */
  materialId: string | null;
  densityKgPerM3: number | null;
  massKg: number | null;
}

export interface StructuralQuantitySchedule {
  units: "m";
  volumeUnits: "m³";
  massUnits: "kg";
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
    /** Sum of known density-derived masses only; unassigned materials are excluded. */
    knownMassKg: number;
    elementsWithoutMaterial: number;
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
  const materials = model.materials ?? [];
  const materialsById = new Map(materials.map(material => [material.id, material]));
  const sections = model.sections ?? [];
  const sectionsById = new Map(sections.map(section => [section.id, section]));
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
    if (column.materialId && !materialsById.has(column.materialId)) issues.push({ code: "UNKNOWN_MATERIAL", elementId: column.id, message: `Column references missing material ${column.materialId}` });
    if (column.sectionId && !sectionsById.has(column.sectionId)) issues.push({ code: "UNKNOWN_SECTION", elementId: column.id, message: `Column references missing section ${column.sectionId}` });
    if (!finitePair(column.center) || !positiveFinite(column.width, column.depth, column.height) ||
        !Number.isFinite(column.baseElevation) ||
        (column.rotationDegrees !== undefined && !Number.isFinite(column.rotationDegrees)) ||
        (column.localAxisRollRadians !== undefined && !Number.isFinite(column.localAxisRollRadians))) {
      issues.push({ code: "INVALID_COLUMN_GEOMETRY", elementId: column.id, message: "Column requires finite placement/elevation and positive finite width, depth and height" });
    }
  }

  for (const beam of model.beams) {
    register(beam.id, "beam");
    checkLevel(beam.id, beam.levelId);
    const length = finitePair(beam.start) && finitePair(beam.end)
      ? Math.hypot(beam.end[0] - beam.start[0], beam.end[1] - beam.start[1])
      : 0;
    if (beam.materialId && !materialsById.has(beam.materialId)) issues.push({ code: "UNKNOWN_MATERIAL", elementId: beam.id, message: `Beam references missing material ${beam.materialId}` });
    if (beam.sectionId && !sectionsById.has(beam.sectionId)) issues.push({ code: "UNKNOWN_SECTION", elementId: beam.id, message: `Beam references missing section ${beam.sectionId}` });
    if (!finitePair(beam.start) || !finitePair(beam.end) || !Number.isFinite(length) || length <= EPSILON ||
        !positiveFinite(beam.width, beam.depth) || !Number.isFinite(beam.baseElevation) ||
        (beam.localAxisRollRadians !== undefined && !Number.isFinite(beam.localAxisRollRadians))) {
      issues.push({ code: "INVALID_BEAM_GEOMETRY", elementId: beam.id, message: "Beam requires a non-degenerate finite baseline, finite elevation and positive finite width/depth" });
    }
  }

  for (const foundation of model.foundations) {
    register(foundation.id, "foundation");
    checkLevel(foundation.id, foundation.levelId);
    if (foundation.materialId && !materialsById.has(foundation.materialId)) issues.push({ code: "UNKNOWN_MATERIAL", elementId: foundation.id, message: `Foundation references missing material ${foundation.materialId}` });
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

  const memberById = new Map<string, { kind: StructuralElementKind; levelId: string; expected: Partial<Record<StructuralMemberEnd, readonly [number, number]>>; expectedElevation: Partial<Record<StructuralMemberEnd, number>> }>();
  for (const item of model.columns) memberById.set(item.id, { kind: "column", levelId: item.levelId, expected: { base: item.center, top: item.center }, expectedElevation: { base: item.baseElevation, top: item.baseElevation + item.height } });
  for (const item of model.beams) memberById.set(item.id, { kind: "beam", levelId: item.levelId, expected: { start: item.start, end: item.end }, expectedElevation: { start: item.baseElevation, end: item.baseElevation } });
  for (const item of model.foundations) memberById.set(item.id, { kind: "foundation", levelId: item.levelId, expected: { center: item.center }, expectedElevation: { center: item.baseElevation } });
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
    if (connection.endReleases !== undefined &&
        !["rx", "ry", "rz"].every(axis => typeof connection.endReleases?.[axis as keyof typeof connection.endReleases] === "boolean")) {
      issues.push({ code: "INVALID_MEMBER_END_RELEASES", elementId: connection.id,
        message: "Member-end releases must explicitly define boolean local rx, ry and rz rotational release flags" });
    }
    if (connection.type === "pinned" && (!connection.endReleases || !Object.values(connection.endReleases).some(Boolean))) {
      issues.push({ code: "PINNED_RELEASES_REQUIRED", elementId: connection.id,
        message: "A pinned connection requires explicit local rotational release flags; the generic pinned label is not interpreted as a release pattern" });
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
      const isColumnTop = member.kind === "column" && connection.memberEnd === "top";
      if (node.levelId !== member.levelId && !isColumnTop) issues.push({ code: "CONNECTION_LEVEL_MISMATCH", elementId: connection.id, message: "Connected node and member must belong to the same storey, except a column top may connect to the next storey node" });
      const expected = member.expected[connection.memberEnd];
      if (expected && Math.hypot(node.position[0] - expected[0], node.position[1] - expected[1]) > 0.02) {
        issues.push({ code: "CONNECTION_POSITION_MISMATCH", elementId: connection.id, message: "Connected node must coincide with the member end within 0.02 m" });
      }
      const expectedElevation = member.expectedElevation[connection.memberEnd];
      if (expectedElevation !== undefined && Math.abs(node.elevation - expectedElevation) > 0.02) {
        issues.push({ code: "CONNECTION_ELEVATION_MISMATCH", elementId: connection.id, message: "Connected node elevation must coincide with the member end within 0.02 m" });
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
  for (const material of materials) {
    register(material.id, "material");
    if (!material.name.trim() || !["concrete", "steel", "timber", "masonry", "other"].includes(material.category) ||
        !positiveFinite(material.densityKgPerM3, material.elasticModulusPa) ||
        !Number.isFinite(material.poissonRatio) || material.poissonRatio <= -1 || material.poissonRatio >= 0.5 ||
        [material.compressiveStrengthPa, material.tensileStrengthPa, material.yieldStrengthPa].some(value => value !== undefined && (!Number.isFinite(value) || value <= 0))) {
      issues.push({ code: "INVALID_MATERIAL", elementId: material.id, message: "Material requires a name, supported category, positive density/modulus, valid Poisson ratio and positive optional strengths" });
    }
  }
  for (const section of sections) {
    register(section.id, "section");
    if (!section.name.trim() || !positiveFinite(section.areaM2, section.inertiaYM4, section.inertiaZM4, section.torsionalConstantM4)) {
      issues.push({ code: "INVALID_SECTION", elementId: section.id, message: "Section requires a name and positive finite SI area, both second moments of area and torsional constant" });
    }
  }
  const memberIds = new Set([...model.columns, ...model.beams, ...model.foundations].map(item => item.id));
  const nodeIds = new Set(nodes.map(node => node.id));
  const loadCases = model.loadCases ?? [];
  const loadCaseIds = new Set(loadCases.map(loadCase => loadCase.id));
  for (const loadCase of loadCases) {
    register(loadCase.id, "load case");
    if (!loadCase.name.trim() || !["dead", "live", "wind", "seismic", "snow", "other"].includes(loadCase.category)) {
      issues.push({ code: "INVALID_LOAD_CASE", elementId: loadCase.id, message: "Load case requires a name and supported category" });
    }
    for (const load of loadCase.loads) {
      register(load.id, "load");
      const targetExists = load.targetKind === "member" ? memberIds.has(load.targetId) : load.targetKind === "node" ? nodeIds.has(load.targetId) : false;
      if (!targetExists) issues.push({ code: "DANGLING_LOAD_TARGET", elementId: load.id, message: `Load references missing ${load.targetKind} ${load.targetId}` });
      const targetKindValid =
        (load.kind === "distributed-force" && load.targetKind === "member") ||
        (load.kind === "point-force" && (load.targetKind === "node" || load.targetKind === "member")) ||
        (load.kind === "moment" && load.targetKind === "node");
      const memberPointPositionValid = load.targetKind !== "member" || load.kind !== "point-force" ||
        (load.positionRatio !== undefined && Number.isFinite(load.positionRatio) &&
          load.positionRatio >= 0 && load.positionRatio <= 1 &&
          load.startRatio === undefined && load.endRatio === undefined);
      const locationMetadataValid = load.targetKind !== "node" ||
        (load.positionRatio === undefined && load.startRatio === undefined && load.endRatio === undefined);
      const distributedPositionValid = load.kind !== "distributed-force" ||
        (load.positionRatio === undefined &&
          Number.isFinite(load.startRatio ?? 0) && Number.isFinite(load.endRatio ?? 1) &&
          (load.startRatio ?? 0) >= 0 && (load.endRatio ?? 1) <= 1 &&
          (load.endRatio ?? 1) > (load.startRatio ?? 0));
      const endComponentsValid = load.endComponents === undefined ||
        (load.kind === "distributed-force" && load.targetKind === "member" &&
          load.endComponents.length === 3 && load.endComponents.every(Number.isFinite));
      const hasNonZeroIntensity = load.components.some(component => Math.abs(component) > EPSILON) ||
        (load.endComponents?.some(component => Math.abs(component) > EPSILON) ?? false);
      if (!["point-force", "distributed-force", "moment"].includes(load.kind) || !targetKindValid ||
          !memberPointPositionValid || !locationMetadataValid || !distributedPositionValid || !endComponentsValid ||
          load.components.length !== 3 || !load.components.every(Number.isFinite) || !hasNonZeroIntensity) {
        issues.push({ code: "INVALID_LOAD", elementId: load.id, message: "Load requires a supported type, compatible target and finite non-zero global components" });
      }
    }
  }
  for (const combination of model.loadCombinations ?? []) {
    register(combination.id, "load combination");
    if (!combination.name.trim() || !combination.factors.length) issues.push({ code: "INVALID_LOAD_COMBINATION", elementId: combination.id, message: "Load combination requires a name and at least one factor" });
    const seenCases = new Set<string>();
    for (const factor of combination.factors) {
      if (!loadCaseIds.has(factor.loadCaseId)) issues.push({ code: "UNKNOWN_COMBINATION_CASE", elementId: combination.id, message: `Combination references missing load case ${factor.loadCaseId}` });
      if (!Number.isFinite(factor.factor) || factor.factor === 0) issues.push({ code: "INVALID_COMBINATION_FACTOR", elementId: combination.id, message: "Combination factors must be finite and non-zero" });
      if (seenCases.has(factor.loadCaseId)) issues.push({ code: "DUPLICATE_COMBINATION_FACTOR", elementId: combination.id, message: "A load case may appear only once in a combination" });
      seenCases.add(factor.loadCaseId);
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
  const materials = new Map((model.materials ?? []).map(material => [material.id, material]));
  const withMaterialQuantity = (
    elementId: string, kind: StructuralElementKind, levelId: string,
    volume: number, materialId?: string,
  ): StructuralQuantityRow => {
    if (!Number.isFinite(volume) || volume <= 0) {
      throw new Error(`Structural element ${elementId} produces a non-finite or non-positive geometric volume.`);
    }
    const material = materialId ? materials.get(materialId) : undefined;
    const densityKgPerM3 = material?.densityKgPerM3 ?? null;
    const massKg = densityKgPerM3 === null ? null : volume * densityKgPerM3;
    if (massKg !== null && !Number.isFinite(massKg)) {
      throw new Error(`Structural element ${elementId} produces a non-finite density-derived mass.`);
    }
    return {
      elementId, kind, levelId, volume,
      materialId: material?.id ?? null,
      densityKgPerM3,
      massKg,
    };
  };
  const rows: StructuralQuantityRow[] = [
    ...model.columns.map(item => withMaterialQuantity(
      item.id, "column", item.levelId, item.width * item.depth * item.height, item.materialId,
    )),
    ...model.beams.map(item => withMaterialQuantity(
      item.id, "beam", item.levelId,
      Math.hypot(item.end[0] - item.start[0], item.end[1] - item.start[1]) * item.width * item.depth,
      item.materialId,
    )),
    ...model.foundations.map(item => withMaterialQuantity(
      item.id, "foundation", item.levelId, item.width * item.depth * item.thickness, item.materialId,
    )),
  ].sort((a, b) => a.levelId.localeCompare(b.levelId) || a.kind.localeCompare(b.kind) || a.elementId.localeCompare(b.elementId));

  const sum = (kind: StructuralElementKind) => rows.filter(row => row.kind === kind).reduce((total, row) => total + row.volume, 0);
  const columnVolume = sum("column");
  const beamVolume = sum("beam");
  const foundationVolume = sum("foundation");
  const totalVolume = columnVolume + beamVolume + foundationVolume;
  if (![columnVolume, beamVolume, foundationVolume, totalVolume].every(Number.isFinite)) {
    throw new Error("Structural quantity volume totals exceed the finite numeric range.");
  }
  const knownMassKg = rows.reduce((total, row) => total + (row.massKg ?? 0), 0);
  if (!Number.isFinite(knownMassKg)) {
    throw new Error("Structural quantity total mass exceeds the finite numeric range.");
  }
  const elementsWithoutMaterial = rows.filter(row => row.massKg === null).length;
  return {
    units: "m",
    volumeUnits: "m³",
    massUnits: "kg",
    method: "primitive-prism-geometric-volume",
    rows,
    totals: {
      columnCount: model.columns.length,
      beamCount: model.beams.length,
      foundationCount: model.foundations.length,
      volume: totalVolume,
      columnVolume,
      beamVolume,
      foundationVolume,
      knownMassKg,
      elementsWithoutMaterial,
    },
  };
}
