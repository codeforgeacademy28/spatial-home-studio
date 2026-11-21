import type { BuildingModel, CeilingOpening, CeilingSurface } from "./building";
import type { DoorLeafSpec } from "./schema";
import { validateStructuralModel } from "./structural-model";
import { validateRoomBoundaryCoverage } from "../geometry/room-coverage";
import { buildCeilingPlanRegions } from "../geometry/ceiling-plan-regions";
import { isValidWindowAssemblySpec } from "./window-assembly";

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

function finiteBounds(value: unknown): value is readonly [number, number, number, number] {
  return Array.isArray(value) && value.length === 4 && value.every(item => typeof item === "number" && Number.isFinite(item)) &&
    value[0] < value[2] && value[1] < value[3];
}

function finiteRing(value: unknown): value is readonly (readonly [number, number])[] {
  return Array.isArray(value) && value.length >= 3 && value.every(finitePair);
}

function isRoofRegion(value: unknown): value is { outer: readonly (readonly [number, number])[]; holes: readonly (readonly (readonly [number, number])[])[] } {
  return isRecord(value) && finiteRing(value.outer) && Array.isArray(value.holes) && value.holes.every(finiteRing);
}

function isCeilingOpening(value: unknown): value is CeilingOpening {
  return isRecord(value) &&
    typeof value.id === "string" && value.id.trim().length > 0 &&
    typeof value.name === "string" && value.name.trim().length > 0 &&
    finitePair(value.center) &&
    [value.width, value.depth, value.rotationRad].every(item => typeof item === "number" && Number.isFinite(item)) &&
    (value.width as number) > 0 && (value.depth as number) > 0;
}

function isDoorLeafSpec(value: unknown): value is DoorLeafSpec {
  return isRecord(value) &&
    (value.hingeSide === "start" || value.hingeSide === "end") &&
    (value.swingDirection === "positive" || value.swingDirection === "negative") &&
    typeof value.openAngleDegrees === "number" && Number.isFinite(value.openAngleDegrees) &&
    value.openAngleDegrees >= 0 && value.openAngleDegrees <= 180 &&
    typeof value.thickness === "number" && Number.isFinite(value.thickness) && value.thickness > 0;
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
    if (level.slabThickness !== undefined &&
        (typeof level.slabThickness !== "number" || !Number.isFinite(level.slabThickness) || level.slabThickness <= 0)) {
      throw new Error(`Saved project contains invalid slab thickness for storey ${level.id}.`);
    }
    if (level.roomTopologyAssignments !== undefined) {
      if (!Array.isArray(level.roomTopologyAssignments)) throw new Error("Saved project contains invalid room-topology assignments.");
      const ringIds = new Set<string>();
      const namesByRoomId = new Map<string, string>();
      for (const assignment of level.roomTopologyAssignments) {
        if (!isRecord(assignment) || typeof assignment.sourceRingId !== "string" || !assignment.sourceRingId.trim() ||
            typeof assignment.sourceFingerprint !== "string" ||
            (!assignment.sourceFingerprint.startsWith("ring-v1:") && !assignment.sourceFingerprint.startsWith("region-v2:")) ||
            typeof assignment.roomId !== "string" || !assignment.roomId.trim() ||
            typeof assignment.name !== "string" || !assignment.name.trim()) {
          throw new Error(`Saved project contains an invalid room-topology assignment for storey ${level.id}.`);
        }
        if (ringIds.has(assignment.sourceRingId)) throw new Error("Saved project contains duplicate room-topology source ring IDs.");
        ringIds.add(assignment.sourceRingId);
        const previousName = namesByRoomId.get(assignment.roomId);
        if (previousName !== undefined && previousName !== assignment.name) {
          throw new Error("Saved project contains conflicting names for one semantic room ID.");
        }
        namesByRoomId.set(assignment.roomId, assignment.name);
      }
    }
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
        (opening.kind !== "door" && opening.kind !== "window") ||
        typeof opening.hostWallId !== "string" || !wallIds.has(opening.hostWallId) ||
        ![opening.offset, opening.width, opening.sillHeight, opening.height].every(item => typeof item === "number" && Number.isFinite(item)) ||
        (opening.offset as number) < 0 || (opening.width as number) <= 0 || (opening.sillHeight as number) < 0 || (opening.height as number) <= 0) {
      throw new Error("Saved project contains an invalid hosted opening.");
    }
    if (opening.doorLeaf !== undefined) {
      const host = value.walls.find(item => isRecord(item) && item.id === opening.hostWallId);
      if (opening.kind !== "door" || !isDoorLeafSpec(opening.doorLeaf) || !isRecord(host) ||
          (opening.doorLeaf.thickness > (host.thickness as number) + 1e-9)) {
        throw new Error("Saved project contains an invalid parametric door leaf.");
      }
    }
    if (opening.windowAssembly !== undefined) {
      const host = value.walls.find(item => isRecord(item) && item.id === opening.hostWallId);
      const openingShape = {
        kind: opening.kind as "door" | "window",
        width: opening.width as number,
        height: opening.height as number,
      };
      if (opening.doorLeaf !== undefined || !isRecord(host) ||
          !isValidWindowAssemblySpec(opening.windowAssembly, openingShape, host.thickness as number)) {
        throw new Error("Saved project contains invalid parametric window frame/glazing metadata.");
      }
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
  const roofIds = new Set<string>();
  if (value.roofs !== undefined) {
    if (!Array.isArray(value.roofs)) throw new Error("Saved project contains invalid roof collection data.");
    for (const roof of value.roofs) {
      if (!isRecord(roof) || typeof roof.id !== "string" || !roof.id.trim() || roofIds.has(roof.id) ||
          typeof roof.levelId !== "string" || !levelIds.has(roof.levelId) ||
          typeof roof.name !== "string" || !roof.name.trim() || !finitePair(roof.origin) ||
          ![roof.elevationOffset, roof.slopeX, roof.slopeZ, roof.thickness].every(item => typeof item === "number" && Number.isFinite(item)) ||
          (roof.thickness as number) <= 0 || !Array.isArray(roof.regions) || roof.regions.length === 0 ||
          !roof.regions.every(isRoofRegion)) {
        throw new Error("Saved project contains an invalid parametric roof.");
      }
      const regions = roof.regions as { outer: readonly (readonly [number, number])[]; holes: readonly (readonly (readonly [number, number])[])[] }[];
      try {
        const target = { regions: regions.map(region => ({
          outer: region.outer.map(([x, z]) => ({ x, y: z })),
          holes: region.holes.map(hole => hole.map(([x, z]) => ({ x, y: z }))),
        })) };
        const coverage = validateRoomBoundaryCoverage(target, regions.map((region, index) => ({
          id: roof.id + "-region-" + index,
          regions: [{
            outer: region.outer.map(([x, z]) => ({ x, y: z })),
            holes: region.holes.map(hole => hole.map(([x, z]) => ({ x, y: z }))),
          }],
        })), { linear: 1e-7, area: 1e-9 });
        if (coverage.overlapArea > coverage.areaTolerance) throw new Error("Saved roof footprint regions overlap.");
      } catch {
        throw new Error("Saved project contains invalid roof footprint topology.");
      }
      roofIds.add(roof.id);
    }
  }
  const ceilingIds = new Set<string>();
  const ceilingOpeningIds = new Set<string>();
  if (value.ceilings !== undefined) {
    if (!Array.isArray(value.ceilings)) throw new Error("Saved project contains invalid ceiling collection data.");
    for (const ceiling of value.ceilings) {
      if (!isRecord(ceiling) || typeof ceiling.id !== "string" || !ceiling.id.trim() || ceilingIds.has(ceiling.id) ||
          typeof ceiling.levelId !== "string" || !levelIds.has(ceiling.levelId) ||
          typeof ceiling.name !== "string" || !ceiling.name.trim() ||
          ![ceiling.elevationOffset, ceiling.thickness].every(item => typeof item === "number" && Number.isFinite(item)) ||
          (ceiling.elevationOffset as number) <= 0 || (ceiling.thickness as number) <= 0 ||
          !Array.isArray(ceiling.regions) || ceiling.regions.length === 0 || !ceiling.regions.every(isRoofRegion) ||
          (ceiling.openings !== undefined && (!Array.isArray(ceiling.openings) || !ceiling.openings.every(isCeilingOpening)))) {
        throw new Error("Saved project contains an invalid parametric ceiling.");
      }
      const regions = ceiling.regions as { outer: readonly (readonly [number, number])[]; holes: readonly (readonly (readonly [number, number])[])[] }[];
      try {
        const target = { regions: regions.map(region => ({
          outer: region.outer.map(([x, z]) => ({ x, y: z })),
          holes: region.holes.map(hole => hole.map(([x, z]) => ({ x, y: z }))),
        })) };
        const coverage = validateRoomBoundaryCoverage(target, regions.map((region, index) => ({
          id: ceiling.id + "-region-" + index,
          regions: [{
            outer: region.outer.map(([x, z]) => ({ x, y: z })),
            holes: region.holes.map(hole => hole.map(([x, z]) => ({ x, y: z }))),
          }],
        })), { linear: 1e-7, area: 1e-9 });
        if (coverage.overlapArea > coverage.areaTolerance) throw new Error("Saved ceiling footprint regions overlap.");
        buildCeilingPlanRegions(ceiling as unknown as CeilingSurface, { linear: 1e-7, area: 1e-9 });
      } catch {
        throw new Error("Saved project contains invalid ceiling footprint or service-opening topology.");
      }
      for (const opening of (ceiling.openings ?? []) as CeilingOpening[]) {
        if (ceilingOpeningIds.has(opening.id) || opening.id === ceiling.id) {
          throw new Error("Saved project contains duplicate ceiling service-opening IDs.");
        }
        ceilingOpeningIds.add(opening.id);
      }
      ceilingIds.add(ceiling.id);
    }
  }
  const occupiedElementIds = new Set<string>([
    ...levelIds, ...wallIds,
    ...value.rooms.filter(isRecord).map(item => String(item.id)),
    ...value.openings.filter(isRecord).map(item => String(item.id)),
    ...value.stairs.filter(isRecord).map(item => String(item.id)),
    ...(Array.isArray(value.wallConstraints) ? value.wallConstraints.filter(isRecord).map(item => String(item.id)) : []),
  ]);
  for (const id of ceilingOpeningIds) {
    if (occupiedElementIds.has(id)) throw new Error("Saved project contains duplicate building element IDs.");
    occupiedElementIds.add(id);
  }
  for (const id of [...roofIds, ...ceilingIds]) {
    if (occupiedElementIds.has(id)) throw new Error("Saved project contains duplicate building element IDs.");
    occupiedElementIds.add(id);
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
      ...roofIds,
      ...ceilingIds,
      ...ceilingOpeningIds,
    ]);
    const allIds = new Set([...wallIds, ...otherIds]);
    for (const id of structuralIds) {
      if (allIds.has(id)) throw new Error("Saved project contains duplicate building/structural element IDs.");
    }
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
