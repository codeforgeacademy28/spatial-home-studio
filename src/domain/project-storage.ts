import type { BuildingModel } from "./building";
import { validateStructuralModel } from "./structural-model";
import { validateBuildingSystems } from "./building-systems";

export const PROJECT_STORAGE_KEY = "spatial-home-studio:project";
export const PROJECT_SCHEMA_VERSION = 1;

export interface ProjectStorage {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
  removeItem(key: string): void;
}

export interface ProjectLoadResult {
  building: BuildingModel | null;
  status: "empty" | "restored" | "invalid" | "unavailable";
  message?: string;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function finitePair(value: unknown): value is readonly [number, number] {
  return Array.isArray(value) && value.length === 2 && value.every(item => typeof item === "number" && Number.isFinite(item));
}

function finiteTriple(value: unknown): value is readonly [number, number, number] {
  return Array.isArray(value) && value.length === 3 && value.every(item => typeof item === "number" && Number.isFinite(item));
}

function validatePersistedSystemsShape(value: unknown): asserts value is import("./building-systems").BuildingSystemsModel {
  if (!isRecord(value)) throw new Error("Saved project contains invalid building systems.");
  const fields = ["roofs", "ceilings", "finishMaterials", "finishes", "mepComponents"] as const;
  for (const field of fields) {
    const items = value[field];
    if (items === undefined) continue;
    if (!Array.isArray(items)) throw new Error(`Saved project contains invalid building systems: ${field} must be an array.`);
    for (const item of items) if (!isRecord(item) || typeof item.id !== "string" || !item.id.trim()) {
      throw new Error(`Saved project contains invalid building systems: ${field} contains an invalid element.`);
    }
  }
  for (const roof of (value.roofs as unknown[] | undefined) ?? []) {
    if (!isRecord(roof) || typeof roof.levelId !== "string" || !finiteBounds(roof.bounds) ||
        !["flat", "gable", "mono-pitch"].includes(String(roof.kind)) ||
        (roof.kind === "gable" && !["x", "z"].includes(String(roof.ridgeDirection))) ||
        typeof roof.riseM !== "number" || !Number.isFinite(roof.riseM) ||
        typeof roof.overhangM !== "number" || !Number.isFinite(roof.overhangM)) throw new Error("Saved project contains invalid roof geometry: INVALID_ROOF_GEOMETRY.");
  }
  for (const ceiling of (value.ceilings as unknown[] | undefined) ?? []) {
    if (!isRecord(ceiling) || typeof ceiling.levelId !== "string" ||
        typeof ceiling.elevationM !== "number" || !Number.isFinite(ceiling.elevationM) ||
        !Array.isArray(ceiling.regions) || ceiling.regions.some(region => !isRecord(region) ||
          !Array.isArray(region.outer) || region.outer.length < 3 || !region.outer.every(finitePair) ||
          !Array.isArray(region.holes) || region.holes.some(hole => !Array.isArray(hole) || hole.length < 3 || !hole.every(finitePair)))) {
      throw new Error("Saved project contains invalid ceiling geometry.");
    }
  }
  for (const material of (value.finishMaterials as unknown[] | undefined) ?? []) {
    if (!isRecord(material) || typeof material.name !== "string" || !material.name.trim() ||
        !["m", "m2", "m3", "kg", "each"].includes(String(material.unit)) ||
        typeof material.coveragePerUnit !== "number" || !Number.isFinite(material.coveragePerUnit) || material.coveragePerUnit <= 0) {
      throw new Error("Saved project contains an invalid finish material.");
    }
  }
  for (const finish of (value.finishes as unknown[] | undefined) ?? []) {
    if (!isRecord(finish) || typeof finish.levelId !== "string" ||
        !["wall", "floor", "ceiling"].includes(String(finish.surface)) ||
        typeof finish.materialId !== "string" ||
        (finish.roomId !== undefined && typeof finish.roomId !== "string") ||
        (finish.areaM2 !== undefined && (typeof finish.areaM2 !== "number" || !Number.isFinite(finish.areaM2)))) {
      throw new Error("Saved project contains an invalid finish assignment.");
    }
  }
  for (const component of (value.mepComponents as unknown[] | undefined) ?? []) {
    if (!isRecord(component) || typeof component.levelId !== "string" || typeof component.name !== "string" ||
        !["electrical", "water-supply", "drainage", "hvac", "fire"].includes(String(component.discipline)) ||
        (component.route !== undefined && (!Array.isArray(component.route) || component.route.some(segment => !isRecord(segment) || !finiteTriple(segment.start) || !finiteTriple(segment.end))))) {
      throw new Error("Saved project contains an invalid MEP component.");
    }
  }
}

function finiteBounds(value: unknown): value is readonly [number, number, number, number] {
  return Array.isArray(value) && value.length === 4 && value.every(item => typeof item === "number" && Number.isFinite(item)) &&
    value[0] < value[2] && value[1] < value[3];
}

/** Validate the persisted envelope and minimum canonical-model invariants before trusting parsed JSON. */
export function decodeBuildingProject(raw: string): BuildingModel {
  let parsed: unknown;
  try { parsed = JSON.parse(raw); } catch { throw new Error("Saved project data is not valid JSON."); }
  if (!isRecord(parsed) || parsed.schemaVersion !== PROJECT_SCHEMA_VERSION || !isRecord(parsed.building)) {
    throw new Error("Saved project format is unsupported or incomplete.");
  }
  const value = parsed.building;
  if (typeof value.id !== "string" || !value.id.trim() || typeof value.name !== "string" || !value.name.trim() ||
      value.units !== "m" || !finiteBounds(value.siteBounds) ||
      !Array.isArray(value.levels) || !Array.isArray(value.walls) || !Array.isArray(value.openings) ||
      !Array.isArray(value.stairs) || !Array.isArray(value.rooms)) {
    throw new Error("Saved project is missing required building-model fields.");
  }
  const levelIds = new Set<string>();
  for (const level of value.levels) {
    if (!isRecord(level) || typeof level.id !== "string" || !level.id.trim() || levelIds.has(level.id) ||
        typeof level.name !== "string" || !level.name.trim() ||
        ![level.elevation, level.floorToFloor].every(item => typeof item === "number" && Number.isFinite(item)) ||
        (level.floorToFloor as number) <= 0) throw new Error("Saved project contains an invalid or duplicate storey.");
    levelIds.add(level.id);
  }
  const wallIds = new Set<string>();
  for (const wall of value.walls) {
    if (!isRecord(wall) || typeof wall.id !== "string" || !wall.id.trim() || wallIds.has(wall.id) ||
        typeof wall.levelId !== "string" || !levelIds.has(wall.levelId) ||
        !finitePair(wall.start) || !finitePair(wall.end) ||
        Math.hypot(wall.end[0] - wall.start[0], wall.end[1] - wall.start[1]) <= 1e-9 ||
        ![wall.thickness, wall.height].every(item => typeof item === "number" && Number.isFinite(item) && item > 0)) {
      throw new Error("Saved project contains an invalid wall.");
    }
    wallIds.add(wall.id);
  }
  if (value.wallConstraints !== undefined) {
    if (!Array.isArray(value.wallConstraints)) throw new Error("Saved project contains invalid wall constraints.");
    const constraintIds = new Set<string>();
    const directionWalls = new Set<string>();
    const lengthWalls = new Set<string>();
    for (const constraint of value.wallConstraints) {
      if (!isRecord(constraint) || typeof constraint.id !== "string" || !constraint.id.trim() || constraintIds.has(constraint.id) ||
          typeof constraint.wallId !== "string" || !wallIds.has(constraint.wallId) ||
          !["horizontal", "vertical", "angle", "length"].includes(String(constraint.kind)) ||
          (constraint.kind === "angle" && (typeof constraint.value !== "number" || !Number.isFinite(constraint.value))) ||
          (constraint.kind === "length" && (typeof constraint.value !== "number" || !Number.isFinite(constraint.value) || constraint.value < 0.25)) ||
          ((constraint.kind === "horizontal" || constraint.kind === "vertical") && constraint.value !== undefined)) {
        throw new Error("Saved project contains an invalid wall constraint.");
      }
      constraintIds.add(constraint.id);
      const seen = constraint.kind === "length" ? lengthWalls : directionWalls;
      if (seen.has(constraint.wallId)) throw new Error("Saved project contains conflicting wall constraints.");
      seen.add(constraint.wallId);
    }
  }
  for (const room of value.rooms) {
    if (!isRecord(room) || typeof room.id !== "string" || !room.id.trim() ||
        typeof room.levelId !== "string" || !levelIds.has(room.levelId) ||
        typeof room.name !== "string" || !room.name.trim()) throw new Error("Saved project contains an invalid room.");
  }
  for (const opening of value.openings) {
    if (!isRecord(opening) || typeof opening.id !== "string" || !opening.id.trim() ||
        typeof opening.hostWallId !== "string" || !wallIds.has(opening.hostWallId) ||
        ![opening.offset, opening.width, opening.sillHeight, opening.height].every(item => typeof item === "number" && Number.isFinite(item)) ||
        (opening.offset as number) < 0 || (opening.width as number) <= 0 || (opening.sillHeight as number) < 0 || (opening.height as number) <= 0) {
      throw new Error("Saved project contains an invalid hosted opening.");
    }
  }
  for (const stair of value.stairs) {
    if (!isRecord(stair) || typeof stair.id !== "string" || !stair.id.trim() ||
        typeof stair.fromLevelId !== "string" || !levelIds.has(stair.fromLevelId) ||
        typeof stair.toLevelId !== "string" || !levelIds.has(stair.toLevelId) ||
        !finiteBounds(stair.openingBounds) || !finitePair(stair.start) || !finitePair(stair.end) ||
        ![stair.width, stair.riserCount, stair.treadDepth, stair.riserHeight, stair.headroom].every(item => typeof item === "number" && Number.isFinite(item))) {
      throw new Error("Saved project contains an invalid stair connection.");
    }
  }
  if (value.structural !== undefined) {
    if (!isRecord(value.structural) || !Array.isArray(value.structural.columns) ||
        !Array.isArray(value.structural.beams) || !Array.isArray(value.structural.foundations) ||
        value.structural.columns.some(item => !isRecord(item) || typeof item.id !== "string" || typeof item.levelId !== "string" || !finitePair(item.center)) ||
        value.structural.beams.some(item => !isRecord(item) || typeof item.id !== "string" || typeof item.levelId !== "string" || !finitePair(item.start) || !finitePair(item.end)) ||
        value.structural.foundations.some(item => !isRecord(item) || typeof item.id !== "string" || typeof item.levelId !== "string" || !finitePair(item.center)) ||
        (value.structural.nodes !== undefined && (!Array.isArray(value.structural.nodes) || value.structural.nodes.some(item => !isRecord(item) || typeof item.id !== "string" || typeof item.levelId !== "string" || !finitePair(item.position) || typeof item.elevation !== "number"))) ||
        (value.structural.connections !== undefined && (!Array.isArray(value.structural.connections) || value.structural.connections.some(item => !isRecord(item) || typeof item.id !== "string" || typeof item.nodeId !== "string" || typeof item.memberId !== "string" || typeof item.memberKind !== "string" || typeof item.memberEnd !== "string" || typeof item.type !== "string"))) ||
        (value.structural.supports !== undefined && (!Array.isArray(value.structural.supports) || value.structural.supports.some(item => !isRecord(item) || typeof item.id !== "string" || typeof item.nodeId !== "string" || typeof item.kind !== "string" || !isRecord(item.restraints)))) ||
        (value.structural.materials !== undefined && (!Array.isArray(value.structural.materials) || value.structural.materials.some(item => !isRecord(item) || typeof item.id !== "string" || typeof item.name !== "string"))) ||
        (value.structural.sections !== undefined && (!Array.isArray(value.structural.sections) || value.structural.sections.some(item => !isRecord(item) || typeof item.id !== "string" || typeof item.name !== "string"))) ||
        (value.structural.loadCases !== undefined && (!Array.isArray(value.structural.loadCases) || value.structural.loadCases.some(item => !isRecord(item) || typeof item.id !== "string" || typeof item.name !== "string" || !Array.isArray(item.loads) || item.loads.some(load => !isRecord(load) || typeof load.id !== "string" || typeof load.targetId !== "string" || typeof load.targetKind !== "string" || typeof load.kind !== "string" || !Array.isArray(load.components) || load.components.length !== 3 || !load.components.every(component => typeof component === "number" && Number.isFinite(component)))))) ||
        (value.structural.loadCombinations !== undefined && (!Array.isArray(value.structural.loadCombinations) || value.structural.loadCombinations.some(item => !isRecord(item) || typeof item.id !== "string" || typeof item.name !== "string" || !Array.isArray(item.factors) || item.factors.some(factor => !isRecord(factor) || typeof factor.loadCaseId !== "string" || typeof factor.factor !== "number"))))) {
      throw new Error("Saved project contains an invalid structural model.");
    }
    const structural = value.structural as unknown as import("./structural-model").StructuralModel;
    const structuralIssues = validateStructuralModel(structural, value.levels as { id: string }[]);
    if (structuralIssues.length) throw new Error(`Saved project contains invalid structural geometry: ${structuralIssues.map(issue => issue.code).join(", ")}`);
    const structuralIds = [...structural.columns, ...structural.beams, ...structural.foundations, ...(structural.nodes ?? []), ...(structural.connections ?? []), ...(structural.supports ?? []), ...(structural.materials ?? []), ...(structural.sections ?? []), ...(structural.loadCases ?? []), ...(structural.loadCombinations ?? []), ...(structural.loadCases ?? []).flatMap(item => item.loads)].map(item => item.id);
    const otherIds = new Set<string>([
      ...value.openings.filter(isRecord).map(item => String(item.id)),
      ...value.stairs.filter(isRecord).map(item => String(item.id)),
      ...value.rooms.filter(isRecord).map(item => String(item.id)),
    ]);
    const allIds = new Set([...wallIds, ...otherIds]);
    for (const id of structuralIds) {
      if (allIds.has(id)) throw new Error("Saved project contains duplicate building/structural element IDs.");
    }
  }
  if (value.systems !== undefined) {
    validatePersistedSystemsShape(value.systems);
    const systems = value.systems;
    const systemIssues = validateBuildingSystems(value as unknown as BuildingModel, systems);
    if (systemIssues.length) throw new Error(`Saved project contains invalid building systems: ${systemIssues.map(issue => issue.code).join(", ")}`);
    const systemIds = [ ...(systems.roofs ?? []), ...(systems.ceilings ?? []), ...(systems.finishMaterials ?? []), ...(systems.finishes ?? []), ...(systems.mepComponents ?? []) ].map(item => item.id);
    const structuralIds = isRecord(value.structural) ? [ ...(Array.isArray(value.structural.columns) ? value.structural.columns : []), ...(Array.isArray(value.structural.beams) ? value.structural.beams : []), ...(Array.isArray(value.structural.foundations) ? value.structural.foundations : []), ...(Array.isArray(value.structural.nodes) ? value.structural.nodes : []), ...(Array.isArray(value.structural.connections) ? value.structural.connections : []), ...(Array.isArray(value.structural.supports) ? value.structural.supports : []), ...(Array.isArray(value.structural.materials) ? value.structural.materials : []), ...(Array.isArray(value.structural.sections) ? value.structural.sections : []), ...(Array.isArray(value.structural.loadCases) ? value.structural.loadCases : []), ...(Array.isArray(value.structural.loadCombinations) ? value.structural.loadCombinations : []) ].filter(isRecord).map(item => String(item.id)) : [];
    const allIds = new Set<string>([...wallIds, ...structuralIds, ...value.openings.filter(isRecord).map(item => String(item.id)), ...value.stairs.filter(isRecord).map(item => String(item.id)), ...value.rooms.filter(isRecord).map(item => String(item.id))]);
    for (const id of systemIds) { if (allIds.has(id)) throw new Error("Saved project contains duplicate building/system element IDs."); allIds.add(id); }
  }
  return value as unknown as BuildingModel;
}

export function encodeBuildingProject(building: BuildingModel, savedAt = new Date().toISOString()): string {
  return JSON.stringify({ schemaVersion: PROJECT_SCHEMA_VERSION, savedAt, building });
}

export function loadBuildingProject(storage?: ProjectStorage): ProjectLoadResult {
  try {
    const target = storage ?? (typeof window !== "undefined" ? window.localStorage : undefined);
    if (!target) return { building: null, status: "unavailable", message: "Browser storage is unavailable." };
    const raw = target.getItem(PROJECT_STORAGE_KEY);
    if (raw === null) return { building: null, status: "empty" };
    return { building: decodeBuildingProject(raw), status: "restored" };
  } catch (cause) {
    return { building: null, status: "invalid", message: cause instanceof Error ? cause.message : "Unable to read saved project." };
  }
}

export function saveBuildingProject(building: BuildingModel, storage?: ProjectStorage): void {
  const target = storage ?? (typeof window !== "undefined" ? window.localStorage : undefined);
  if (!target) throw new Error("Browser storage is unavailable.");
  target.setItem(PROJECT_STORAGE_KEY, encodeBuildingProject(building));
}
