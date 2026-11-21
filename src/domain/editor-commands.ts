import type { HostedOpening } from "./schema";
import type { BuildingModel, CeilingOpening, CeilingSurface, Level, RoomSpace, RoofSurface, StairConnection, Wall, WallConstraint } from "./building";
import { validateStructuralModel, type StructuralModel } from "./structural-model";
import { solveWallConstraints } from "./wall-constraints";
import { validateRoomBoundaryCoverage } from "../geometry/room-coverage";
import { buildCeilingPlanRegions } from "../geometry/ceiling-plan-regions";
import { isValidWindowAssemblySpec } from "./window-assembly";

export type BuildingEditCommand =
  | { type: "wall.add"; wall: Wall; index?: number }
  | { type: "wall.update"; wallId: string; patch: Partial<Omit<Wall, "id">> }
  | { type: "wall.remove"; wallId: string }
  | { type: "structural.set"; model: StructuralModel }
  | { type: "structural.clear" }
  | { type: "wallConstraint.add"; constraint: WallConstraint; index?: number }
  | { type: "wallConstraint.update"; constraintId: string; patch: Partial<Omit<WallConstraint, "id">> }
  | { type: "wallConstraint.remove"; constraintId: string }
  | { type: "level.add"; level: Level; index?: number }
  | { type: "level.update"; levelId: string; patch: Partial<Omit<Level, "id">>; /** Exact prior snapshot used by the inverse command. */ structuralSnapshot?: StructuralModel }
  | { type: "level.duplicate"; sourceLevelId: string; duplicateLevel: Level; idPrefix: string }
  | { type: "level.duplicate.remove"; levelId: string; wallIds: readonly string[]; roomIds: readonly string[]; openingIds: readonly string[]; constraintIds: readonly string[]; roofIds: readonly string[]; ceilingIds: readonly string[] }
  | { type: "level.reassign"; sourceLevelId: string; targetLevelId: string; wallIds: readonly string[]; roomIds: readonly string[]; structuralMemberIds: readonly string[]; structuralNodeIds: readonly string[] }
  | { type: "roof.add"; roof: RoofSurface; index?: number }
  | { type: "roof.update"; roofId: string; patch: Partial<Omit<RoofSurface, "id">> }
  | { type: "roof.remove"; roofId: string }
  | { type: "ceiling.add"; ceiling: CeilingSurface; index?: number }
  | { type: "ceiling.update"; ceilingId: string; patch: Partial<Omit<CeilingSurface, "id">> }
  | { type: "ceiling.remove"; ceilingId: string }
  | { type: "room.add"; room: RoomSpace; index?: number }
  | { type: "room.update"; roomId: string; patch: Partial<Omit<RoomSpace, "id">> }
  | { type: "room.remove"; roomId: string }
  | { type: "stair.add"; stair: StairConnection; index?: number }
  | { type: "stair.update"; stairId: string; patch: Partial<Omit<StairConnection, "id">> }
  | { type: "stair.remove"; stairId: string }
  | { type: "level.remove"; levelId: string }
  | { type: "opening.add"; opening: HostedOpening; index?: number }
  | { type: "opening.update"; openingId: string; patch: Partial<Omit<HostedOpening, "id">> }
  | { type: "opening.remove"; openingId: string };

export interface BuildingEditResult {
  building: BuildingModel;
  inverse: BuildingEditCommand;
}

function cloneWall(wall: Wall): Wall {
  return { ...wall, start: [wall.start[0], wall.start[1]], end: [wall.end[0], wall.end[1]] };
}

function cloneLevel(level: Level): Level {
  return {
    ...level,
    ...(level.floorRegions ? { floorRegions: level.floorRegions.map(region => ({ outer: region.outer.map(point => [point[0], point[1]] as const), holes: region.holes.map(hole => hole.map(point => [point[0], point[1]] as const)) })) } : {}),
    ...(level.roomTopologyAssignments ? { roomTopologyAssignments: level.roomTopologyAssignments.map(assignment => ({ ...assignment })) } : {}),
  };
}

function cloneRoof(roof: RoofSurface): RoofSurface {
  return {
    ...roof,
    origin: [...roof.origin] as [number, number],
    regions: roof.regions.map(region => ({
      outer: region.outer.map(point => [point[0], point[1]] as const),
      holes: region.holes.map(hole => hole.map(point => [point[0], point[1]] as const)),
    })),
  };
}

function cloneRoofPatch(patch: Partial<Omit<RoofSurface, "id">>): Partial<Omit<RoofSurface, "id">> {
  return {
    ...patch,
    ...(patch.origin ? { origin: [...patch.origin] as [number, number] } : {}),
    ...(patch.regions ? { regions: patch.regions.map(region => ({
      outer: region.outer.map(point => [point[0], point[1]] as const),
      holes: region.holes.map(hole => hole.map(point => [point[0], point[1]] as const)),
    })) } : {}),
  };
}

function cloneCeilingOpening(opening: CeilingOpening): CeilingOpening {
  return { ...opening, center: [...opening.center] as [number, number] };
}

function cloneCeiling(ceiling: CeilingSurface): CeilingSurface {
  return {
    ...ceiling,
    regions: ceiling.regions.map(region => ({
      outer: region.outer.map(point => [point[0], point[1]] as const),
      holes: region.holes.map(hole => hole.map(point => [point[0], point[1]] as const)),
    })),
    ...(ceiling.openings ? { openings: ceiling.openings.map(cloneCeilingOpening) } : {}),
  };
}

function cloneCeilingPatch(patch: Partial<Omit<CeilingSurface, "id">>): Partial<Omit<CeilingSurface, "id">> {
  return {
    ...patch,
    ...(patch.regions ? { regions: patch.regions.map(region => ({
      outer: region.outer.map(point => [point[0], point[1]] as const),
      holes: region.holes.map(hole => hole.map(point => [point[0], point[1]] as const)),
    })) } : {}),
    ...(patch.openings ? { openings: patch.openings.map(cloneCeilingOpening) } : {}),
  };
}

function cloneRoom(room: RoomSpace) {
  return { ...room, ...(room.bounds ? { bounds: [...room.bounds] as [number, number, number, number] } : {}), ...(room.boundary ? { boundary: room.boundary.map(point => [point[0], point[1]] as const) } : {}), ...(room.regions ? { regions: room.regions.map(region => ({ outer: region.outer.map(point => [point[0], point[1]] as const), holes: region.holes.map(hole => hole.map(point => [point[0], point[1]] as const)) })) } : {}) };
}

function cloneRoomPatch(patch: Partial<Omit<RoomSpace, "id">>): Partial<Omit<RoomSpace, "id">> {
  return { ...patch, ...(patch.bounds ? { bounds: [...patch.bounds] as [number, number, number, number] } : {}), ...(patch.boundary ? { boundary: patch.boundary.map(point => [point[0], point[1]] as const) } : {}), ...(patch.regions ? { regions: patch.regions.map(region => ({ outer: region.outer.map(point => [point[0], point[1]] as const), holes: region.holes.map(hole => hole.map(point => [point[0], point[1]] as const)) })) } : {}) };
}

function cloneLevelPatch(patch: Partial<Omit<Level, "id">>): Partial<Omit<Level, "id">> {
  return {
    ...patch,
    ...(patch.floorRegions ? { floorRegions: patch.floorRegions.map(region => ({ outer: region.outer.map(point => [point[0], point[1]] as const), holes: region.holes.map(hole => hole.map(point => [point[0], point[1]] as const)) })) } : {}),
    ...(patch.roomTopologyAssignments ? { roomTopologyAssignments: patch.roomTopologyAssignments.map(assignment => ({ ...assignment })) } : {}),
  };
}

function cloneStair(stair: StairConnection): StairConnection {
  return {
    ...stair,
    start: [...stair.start] as [number, number],
    end: [...stair.end] as [number, number],
    openingBounds: [...stair.openingBounds] as [number, number, number, number],
    ...(stair.flights ? { flights: stair.flights.map(flight => ({ ...flight, start: [...flight.start] as [number, number], end: [...flight.end] as [number, number] })) } : {}),
    ...(stair.landings ? { landings: stair.landings.map(landing => ({ ...landing, center: [...landing.center] as [number, number] })) } : {}),
  };
}
function cloneStairPatch(patch: Partial<Omit<StairConnection, "id">>): Partial<Omit<StairConnection, "id">> {
  return {
    ...patch,
    ...(patch.start ? { start: [...patch.start] as [number, number] } : {}),
    ...(patch.end ? { end: [...patch.end] as [number, number] } : {}),
    ...(patch.openingBounds ? { openingBounds: [...patch.openingBounds] as [number, number, number, number] } : {}),
    ...(patch.flights ? { flights: patch.flights.map(flight => ({ ...flight, start: [...flight.start] as [number, number], end: [...flight.end] as [number, number] })) } : {}),
    ...(patch.landings ? { landings: patch.landings.map(landing => ({ ...landing, center: [...landing.center] as [number, number] })) } : {}),
  };
}

function cloneStructuralModel(model: StructuralModel): StructuralModel {
  return {
    columns: model.columns.map(item => ({ ...item, center: [...item.center] as [number, number] })),
    beams: model.beams.map(item => ({ ...item, start: [...item.start] as [number, number], end: [...item.end] as [number, number] })),
    foundations: model.foundations.map(item => ({ ...item, center: [...item.center] as [number, number] })),
    ...(model.nodes ? { nodes: model.nodes.map(item => ({ ...item, position: [...item.position] as [number, number] })) } : {}),
    ...(model.connections ? { connections: model.connections.map(item => ({ ...item })) } : {}),
    ...(model.supports ? { supports: model.supports.map(item => ({ ...item, restraints: { ...item.restraints } })) } : {}),
    ...(model.materials ? { materials: model.materials.map(item => ({ ...item })) } : {}),
    ...(model.sections ? { sections: model.sections.map(item => ({ ...item })) } : {}),
    ...(model.loadCases ? { loadCases: model.loadCases.map(item => ({ ...item, loads: item.loads.map(load => ({ ...load, components: [...load.components] as [number, number, number] })) })) } : {}),
    ...(model.loadCombinations ? { loadCombinations: model.loadCombinations.map(item => ({ ...item, factors: item.factors.map(factor => ({ ...factor })) })) } : {}),
  };
}

function validateStructural(model: StructuralModel, building: BuildingModel): void {
  const issues = validateStructuralModel(model, building.levels);
  if (issues.length) throw new Error(issues.map(issue => `${issue.code}: ${issue.message}`).join("; "));
  const structuralIds = new Set([...model.columns, ...model.beams, ...model.foundations].map(item => item.id));
  const architecturalIds = new Set([...building.walls, ...building.openings, ...building.stairs, ...building.rooms, ...(building.roofs ?? []), ...(building.ceilings ?? [])].map(item => item.id));
  for (const id of structuralIds) if (architecturalIds.has(id)) throw new Error(`Structural element ID ${id} conflicts with an existing building element`);
}

function cloneOpening(opening: HostedOpening): HostedOpening {
  return {
    ...opening,
    ...(opening.doorLeaf ? { doorLeaf: { ...opening.doorLeaf } } : {}),
    ...(opening.windowAssembly ? { windowAssembly: { ...opening.windowAssembly } } : {}),
  };
}

function cloneOpeningPatch(patch: Partial<Omit<HostedOpening, "id">>): Partial<Omit<HostedOpening, "id">> {
  return {
    ...patch,
    ...(patch.doorLeaf ? { doorLeaf: { ...patch.doorLeaf } } : {}),
    ...(patch.windowAssembly ? { windowAssembly: { ...patch.windowAssembly } } : {}),
  };
}

function insertAt<T>(items: readonly T[], item: T, index?: number): T[] {
  if (index !== undefined && !Number.isFinite(index)) throw new Error("Edit insertion index must be finite");
  const position = index === undefined ? items.length : Math.max(0, Math.min(items.length, Math.trunc(index)));
  return [...items.slice(0, position), item, ...items.slice(position)];
}

function cloneCommand(command: BuildingEditCommand): BuildingEditCommand {
  switch (command.type) {
    case "structural.set":
      return { ...command, model: cloneStructuralModel(command.model) };
    case "structural.clear":
      return { ...command };
    case "wall.add":
      return { ...command, wall: cloneWall(command.wall) };
    case "wall.update":
      return {
        ...command,
        patch: {
          ...command.patch,
          ...(command.patch.start ? { start: [command.patch.start[0], command.patch.start[1]] as const } : {}),
          ...(command.patch.end ? { end: [command.patch.end[0], command.patch.end[1]] as const } : {}),
        },
      };
    case "level.add":
      return { ...command, level: cloneLevel(command.level) };
    case "level.update":
      return { ...command, patch: cloneLevelPatch(command.patch), ...(command.structuralSnapshot ? { structuralSnapshot: cloneStructuralModel(command.structuralSnapshot) } : {}) };
    case "level.duplicate":
      return { ...command, duplicateLevel: cloneLevel(command.duplicateLevel) };
    case "level.duplicate.remove":
      return { ...command, wallIds: [...command.wallIds], roomIds: [...command.roomIds], openingIds: [...command.openingIds], constraintIds: [...command.constraintIds], roofIds: [...command.roofIds], ceilingIds: [...command.ceilingIds] };
    case "roof.add":
      return { ...command, roof: cloneRoof(command.roof) };
    case "roof.update":
      return { ...command, patch: cloneRoofPatch(command.patch) };
    case "ceiling.add":
      return { ...command, ceiling: cloneCeiling(command.ceiling) };
    case "ceiling.update":
      return { ...command, patch: cloneCeilingPatch(command.patch) };
    case "level.reassign":
      return { ...command, wallIds: [...command.wallIds], roomIds: [...command.roomIds], structuralMemberIds: [...command.structuralMemberIds], structuralNodeIds: [...command.structuralNodeIds] };
    case "room.add":
      return { ...command, room: cloneRoom(command.room) };
    case "room.update":
      return { ...command, patch: cloneRoomPatch(command.patch) };
    case "stair.add":
      return { ...command, stair: cloneStair(command.stair) };
    case "stair.update":
      return { ...command, patch: cloneStairPatch(command.patch) };
    case "opening.add":
      return { ...command, opening: cloneOpening(command.opening) };
    case "opening.update":
      return { ...command, patch: cloneOpeningPatch(command.patch) };
    case "wallConstraint.add":
      return { ...command, constraint: { ...command.constraint } };
    case "wallConstraint.update":
      return { ...command, patch: { ...command.patch } };
    case "wallConstraint.remove":
    case "roof.remove":
    case "ceiling.remove":
    case "wall.remove":
    case "level.remove":
    case "room.remove":
    case "stair.remove":
    case "opening.remove":
      return { ...command };
  }
}

function validateWall(wall: Wall, building: BuildingModel): void {
  if (!wall.id.trim()) throw new Error("Wall ID cannot be empty");
  if (!building.levels.some(level => level.id === wall.levelId)) {
    throw new Error(`Wall ${wall.id} references an unknown storey ${wall.levelId}`);
  }
  if (![...wall.start, ...wall.end, wall.thickness, wall.height].every(Number.isFinite) ||
      Math.hypot(wall.end[0] - wall.start[0], wall.end[1] - wall.start[1]) <= 1e-9 ||
      wall.thickness <= 0 || wall.height <= 0) {
    throw new Error(`Wall ${wall.id} must have finite, non-degenerate geometry and positive dimensions`);
  }
}

function validateLevel(level: Level): void {
  if (!level.id.trim() || !level.name.trim() ||
      !Number.isFinite(level.elevation) || !Number.isFinite(level.floorToFloor) ||
      level.floorToFloor <= 0 ||
      (level.slabThickness !== undefined && (!Number.isFinite(level.slabThickness) || level.slabThickness <= 0))) {
    throw new Error("Storey requires a stable ID/name, finite elevation, positive floor-to-floor height and positive optional slab thickness");
  }
  if (level.roomTopologyAssignments !== undefined) {
    if (!Array.isArray(level.roomTopologyAssignments)) throw new Error("Storey room-topology assignments must be an array");
    const ringIds = new Set<string>();
    const namesByRoomId = new Map<string, string>();
    for (const assignment of level.roomTopologyAssignments) {
      if (!assignment.sourceRingId.trim() || !assignment.roomId.trim() || !assignment.name.trim() ||
          typeof assignment.sourceFingerprint !== "string" ||
          (!assignment.sourceFingerprint.startsWith("ring-v1:") && !assignment.sourceFingerprint.startsWith("region-v2:"))) {
        throw new Error("Room-topology assignment requires source ring ID, supported ring-v1/region-v2 fingerprint, semantic room ID and name");
      }
      if (ringIds.has(assignment.sourceRingId)) throw new Error("Duplicate room-topology source ring ID: " + assignment.sourceRingId);
      ringIds.add(assignment.sourceRingId);
      const existingName = namesByRoomId.get(assignment.roomId);
      if (existingName !== undefined && existingName !== assignment.name) {
        throw new Error("Conflicting names assigned to semantic room " + assignment.roomId);
      }
      namesByRoomId.set(assignment.roomId, assignment.name);
    }
  }
}

const STOREY_ELEVATION_TOLERANCE = 1e-6;

/** Storeys need distinct absolute elevation datums for unambiguous vertical ownership. */
function validateLevelElevation(level: Level, existing: readonly Level[]): void {
  const duplicate = existing.find(item =>
    item.id !== level.id &&
    Math.abs(item.elevation - level.elevation) <= STOREY_ELEVATION_TOLERANCE
  );
  if (duplicate) {
    throw new Error(
      `Storey ${level.id} elevation must be distinct from storey ${duplicate.id} by more than ${STOREY_ELEVATION_TOLERANCE} m`
    );
  }
}

function validateRegions(regions: NonNullable<Level["floorRegions"]>, label: string): void {
  if (regions.length === 0) throw new Error(label + " must contain at least one polygon region");
  const target = { regions: regions.map(region => ({ outer: region.outer.map(([x, y]) => ({ x, y })), holes: region.holes.map(hole => hole.map(([x, y]) => ({ x, y }))) })) };
  validateRoomBoundaryCoverage(target, [], { linear: 1e-7, area: 1e-9 });
}

function validateRoof(roof: RoofSurface, building: BuildingModel): void {
  if (!roof.id.trim() || !roof.name.trim()) throw new Error("Roof requires a stable ID and non-empty name");
  if (!building.levels.some(level => level.id === roof.levelId)) throw new Error("Roof " + roof.id + " references an unknown storey " + roof.levelId);
  if (roof.regions.length === 0 ||
      ![...roof.origin, roof.elevationOffset, roof.slopeX, roof.slopeZ, roof.thickness].every(Number.isFinite) ||
      roof.thickness <= 0) {
    throw new Error("Roof " + roof.id + " requires finite plane parameters and positive normal thickness");
  }
  validateRegions(roof.regions, "Roof " + roof.id + " footprint");
  const target = { regions: roof.regions.map(region => ({
    outer: region.outer.map(([x, z]) => ({ x, y: z })),
    holes: region.holes.map(hole => hole.map(([x, z]) => ({ x, y: z }))),
  })) };
  const coverage = validateRoomBoundaryCoverage(target, roof.regions.map((region, index) => ({
    id: roof.id + "-region-" + index,
    regions: [{
      outer: region.outer.map(([x, z]) => ({ x, y: z })),
      holes: region.holes.map(hole => hole.map(([x, z]) => ({ x, y: z }))),
    }],
  })), { linear: 1e-7, area: 1e-9 });
  if (coverage.overlapArea > coverage.areaTolerance) throw new Error("Roof " + roof.id + " footprint regions must not overlap; represent voids as holes and nested islands as separate regions");
}

function assertRoofIdAvailable(building: BuildingModel, id: string, exceptRoofId?: string, exceptCeilingId?: string): void {
  const ids = [
    ...building.levels.map(item => item.id), ...building.walls.map(item => item.id),
    ...building.rooms.map(item => item.id), ...building.openings.map(item => item.id),
    ...building.stairs.map(item => item.id), ...(building.wallConstraints ?? []).map(item => item.id),
    ...(building.roofs ?? []).filter(item => item.id !== exceptRoofId).map(item => item.id),
    ...(building.ceilings ?? []).filter(item => item.id !== exceptCeilingId).flatMap(item => [
      item.id, ...(item.openings ?? []).map(opening => opening.id),
    ]),
    ...(building.structural ? [...building.structural.columns, ...building.structural.beams, ...building.structural.foundations,
      ...(building.structural.nodes ?? []), ...(building.structural.connections ?? []), ...(building.structural.supports ?? []),
      ...(building.structural.materials ?? []), ...(building.structural.sections ?? []), ...(building.structural.loadCases ?? []),
      ...(building.structural.loadCombinations ?? []), ...(building.structural.loadCases ?? []).flatMap(item => item.loads)].map(item => item.id) : []),
  ];
  if (ids.includes(id)) throw new Error("Duplicate building element ID: " + id);
}

function validateCeiling(ceiling: CeilingSurface, building: BuildingModel): void {
  if (!ceiling.id.trim() || !ceiling.name.trim()) throw new Error("Ceiling requires a stable ID and non-empty name");
  if (!building.levels.some(level => level.id === ceiling.levelId)) {
    throw new Error("Ceiling " + ceiling.id + " references an unknown storey " + ceiling.levelId);
  }
  if (!Number.isFinite(ceiling.elevationOffset) || !Number.isFinite(ceiling.thickness) ||
      ceiling.elevationOffset <= 0 || ceiling.thickness <= 0 || ceiling.regions.length === 0) {
    throw new Error("Ceiling " + ceiling.id + " requires a positive soffit offset, positive thickness and at least one region");
  }
  validateRegions(ceiling.regions, "Ceiling " + ceiling.id + " footprint");
  const coverage = validateRoomBoundaryCoverage(
    { regions: ceiling.regions.map(region => ({
      outer: region.outer.map(([x, z]) => ({ x, y: z })),
      holes: region.holes.map(hole => hole.map(([x, z]) => ({ x, y: z }))),
    })) },
    ceiling.regions.map((region, index) => ({
      id: ceiling.id + "-region-" + index,
      regions: [{
        outer: region.outer.map(([x, z]) => ({ x, y: z })),
        holes: region.holes.map(hole => hole.map(([x, z]) => ({ x, y: z }))),
      }],
    })),
    { linear: 1e-7, area: 1e-9 },
  );
  if (coverage.overlapArea > coverage.areaTolerance) {
    throw new Error("Ceiling " + ceiling.id + " footprint regions must not overlap; represent voids as holes and nested islands as separate regions");
  }
  const openingIds = new Set<string>();
  for (const opening of ceiling.openings ?? []) {
    if (!opening.id.trim() || !opening.name.trim() || opening.id === ceiling.id || openingIds.has(opening.id) ||
        ![...opening.center, opening.width, opening.depth, opening.rotationRad].every(Number.isFinite) ||
        opening.width <= 0 || opening.depth <= 0) {
      throw new Error("Ceiling " + ceiling.id + " contains an invalid or duplicate service-opening definition");
    }
    assertRoofIdAvailable(building, opening.id, undefined, ceiling.id);
    openingIds.add(opening.id);
  }
  buildCeilingPlanRegions(ceiling, { linear: 1e-7, area: 1e-9 });
}

function validateRoom(room: RoomSpace, building: BuildingModel): void {
  if (!room.id.trim() || !room.name.trim()) throw new Error("Room requires a stable ID and non-empty semantic name");
  if (!building.levels.some(level => level.id === room.levelId)) throw new Error(`Room ${room.id} references an unknown storey ${room.levelId}`);
  const regions = room.regions ?? (room.boundary ? [{ outer: room.boundary, holes: [] }] : []);
  if (regions.length === 0) throw new Error(`Room ${room.id} requires explicit polygon regions`);
  const coverage = regions.map(region => ({ outer: region.outer.map(([x, y]) => ({ x, y })), holes: region.holes.map(hole => hole.map(([x, y]) => ({ x, y }))) }));
  validateRoomBoundaryCoverage({ regions: coverage }, [{ id: room.id, regions: coverage }], { linear: 1e-7, area: 1e-9 });
}

function expandStairOpeningForWidth(stair: StairConnection): StairConnection {
  const flights = stair.flights ?? [{ start: stair.start, end: stair.end, riserCount: stair.riserCount, treadDepth: stair.treadDepth, riserHeight: stair.riserHeight }];
  const points: [number, number][] = [];
  for (const flight of flights) {
    const dx = flight.end[0] - flight.start[0], dz = flight.end[1] - flight.start[1];
    const length = Math.hypot(dx, dz);
    if (length <= 1e-9) continue;
    const px = -dz / length * stair.width / 2, pz = dx / length * stair.width / 2;
    points.push(
      [flight.start[0] + px, flight.start[1] + pz], [flight.start[0] - px, flight.start[1] - pz],
      [flight.end[0] + px, flight.end[1] + pz], [flight.end[0] - px, flight.end[1] - pz],
    );
  }
  for (const landing of stair.landings ?? []) {
    points.push(
      [landing.center[0] - landing.width / 2, landing.center[1] - landing.depth / 2],
      [landing.center[0] + landing.width / 2, landing.center[1] + landing.depth / 2],
    );
  }
  if (points.length === 0) return stair;
  const xs = points.map(point => point[0]), zs = points.map(point => point[1]);
  const [minX, minZ, maxX, maxZ] = stair.openingBounds;
  return {
    ...stair,
    openingBounds: [
      Math.min(minX, ...xs), Math.min(minZ, ...zs),
      Math.max(maxX, ...xs), Math.max(maxZ, ...zs),
    ],
  };
}

function validateStair(stair: StairConnection, building: BuildingModel): void {
  if (!stair.id.trim()) throw new Error("Stair ID cannot be empty");
  const from = building.levels.find(level => level.id === stair.fromLevelId);
  const to = building.levels.find(level => level.id === stair.toLevelId);
  if (!from || !to) throw new Error(`Stair ${stair.id} references an unknown storey`);
  if (from.id === to.id || to.elevation <= from.elevation) throw new Error("Stair must connect two distinct storeys and ascend to a higher elevation");
  if (![...stair.start, ...stair.end, stair.width, stair.riserCount, stair.treadDepth, stair.riserHeight, stair.headroom, ...stair.openingBounds].every(Number.isFinite) ||
      stair.width <= 0 || !Number.isInteger(stair.riserCount) || stair.riserCount < 1 ||
      stair.treadDepth <= 0 || stair.riserHeight <= 0 || stair.headroom <= 0) throw new Error(`Stair ${stair.id} has invalid dimensions`);
  if (stair.openingBounds[0] >= stair.openingBounds[2] || stair.openingBounds[1] >= stair.openingBounds[3]) throw new Error(`Stair ${stair.id} requires a non-empty axis-aligned floor opening`);
  const [openingMinX, openingMinZ, openingMaxX, openingMaxZ] = stair.openingBounds;
  const flights = stair.flights ?? [{ start: stair.start, end: stair.end, riserCount: stair.riserCount, treadDepth: stair.treadDepth, riserHeight: stair.riserHeight }];
  for (const [index, flight] of flights.entries()) {
    const dx = flight.end[0] - flight.start[0], dz = flight.end[1] - flight.start[1];
    const length = Math.hypot(dx, dz);
    if (length <= 1e-9) continue;
    const px = -dz / length * stair.width / 2, pz = dx / length * stair.width / 2;
    const footprint = [
      [flight.start[0] + px, flight.start[1] + pz], [flight.start[0] - px, flight.start[1] - pz],
      [flight.end[0] + px, flight.end[1] + pz], [flight.end[0] - px, flight.end[1] - pz],
    ] as const;
    if (footprint.some(([x, z]) => x < openingMinX - 1e-7 || x > openingMaxX + 1e-7 || z < openingMinZ - 1e-7 || z > openingMaxZ + 1e-7)) {
      throw new Error(`Stair ${stair.id} floor opening does not contain flight ${index + 1} footprint`);
    }
  }
  for (const [index, landing] of (stair.landings ?? []).entries()) {
    const halfWidth = landing.width / 2, halfDepth = landing.depth / 2;
    if (landing.center[0] - halfWidth < openingMinX - 1e-7 || landing.center[0] + halfWidth > openingMaxX + 1e-7 ||
        landing.center[1] - halfDepth < openingMinZ - 1e-7 || landing.center[1] + halfDepth > openingMaxZ + 1e-7) {
      throw new Error(`Stair ${stair.id} floor opening does not contain landing ${index + 1}`);
    }
  }
  let risers = 0, rise = 0;
  for (const [index, flight] of flights.entries()) {
    const length = Math.hypot(flight.end[0] - flight.start[0], flight.end[1] - flight.start[1]);
    if (![...flight.start, ...flight.end, flight.riserCount, flight.treadDepth, flight.riserHeight].every(Number.isFinite) ||
        !Number.isInteger(flight.riserCount) || flight.riserCount < 1 || flight.treadDepth <= 0 ||
        flight.riserHeight <= 0 || length <= 1e-6 ||
        length + 1e-7 < flight.riserCount * flight.treadDepth) {
      throw new Error(`Stair ${stair.id} flight ${index + 1} has invalid run or riser dimensions`);
    }
    risers += flight.riserCount;
    rise += flight.riserCount * flight.riserHeight;
  }
  if (risers !== stair.riserCount) throw new Error(`Stair ${stair.id} flight riser counts must sum to the total riser count`);
  if (Math.abs(rise - (to.elevation - from.elevation)) > 0.02 || Math.abs(stair.riserHeight * stair.riserCount - (to.elevation - from.elevation)) > 0.02) throw new Error(`Stair ${stair.id} total riser rise must match the storey elevation difference within 0.02 m`);
  const landings = stair.landings ?? [];
  const landingByRiser = new Map<number, typeof landings[number]>();
  for (const [index, landing] of landings.entries()) {
    if (![...landing.center, landing.width, landing.depth, landing.elevation, landing.riserIndex].every(Number.isFinite) ||
        landing.width <= 0 || landing.depth <= 0 || !Number.isInteger(landing.riserIndex) ||
        landing.riserIndex <= 0 || landing.riserIndex >= stair.riserCount || landingByRiser.has(landing.riserIndex)) {
      throw new Error(`Stair ${stair.id} landing ${index + 1} has invalid dimensions or riser index`);
    }
    landingByRiser.set(landing.riserIndex, landing);
  }
  let completedRisers = 0;
  for (let index = 0; index < flights.length - 1; index += 1) {
    completedRisers += flights[index].riserCount;
    const landing = landingByRiser.get(completedRisers);
    if (!landing) throw new Error(`Stair ${stair.id} requires a landing between flights at riser ${completedRisers}`);
    const clearance = Math.hypot(landing.width / 2 + stair.width / 2, landing.depth / 2 + stair.width / 2) + 1e-6;
    for (const [label, point] of [["incoming", flights[index].end], ["outgoing", flights[index + 1].start]] as const) {
      if (Math.hypot(point[0] - landing.center[0], point[1] - landing.center[1]) > clearance) {
        throw new Error(`Stair ${stair.id} ${label} flight does not connect to landing at riser ${completedRisers}`);
      }
    }
  }
  for (const landing of landings) {
    if (landing.riserIndex > 0 && landing.riserIndex < stair.riserCount && !flights.slice(0, -1).some((_, index) =>
      flights.slice(0, index + 1).reduce((sum, flight) => sum + flight.riserCount, 0) === landing.riserIndex)) {
      throw new Error(`Stair ${stair.id} contains an unconnected intermediate landing at riser ${landing.riserIndex}`);
    }
  }
}

function validateOpening(opening: HostedOpening, building: BuildingModel): void {
  if (!opening.id.trim()) throw new Error("Opening ID cannot be empty");
  const host = building.walls.find(wall => wall.id === opening.hostWallId);
  if (!host) throw new Error(`Opening ${opening.id} references missing host wall ${opening.hostWallId}`);
  const length = Math.hypot(host.end[0] - host.start[0], host.end[1] - host.start[1]);
  if (![opening.offset, opening.width, opening.sillHeight, opening.height].every(Number.isFinite) ||
      opening.offset < 0 || opening.width <= 0 || opening.sillHeight < 0 || opening.height <= 0 ||
      opening.offset + opening.width > length + 1e-9 ||
      opening.sillHeight + opening.height > host.height + 1e-9) {
    throw new Error(`Opening ${opening.id} has invalid dimensions or exceeds its host wall`);
  }
  if (opening.doorLeaf !== undefined) {
    const leaf = opening.doorLeaf;
    if (opening.kind !== "door" ||
        !leaf || !["start", "end"].includes(leaf.hingeSide) ||
        !["positive", "negative"].includes(leaf.swingDirection) ||
        ![leaf.openAngleDegrees, leaf.thickness].every(Number.isFinite) ||
        leaf.openAngleDegrees < 0 || leaf.openAngleDegrees > 180 ||
        leaf.thickness <= 0 || leaf.thickness > host.thickness + 1e-9) {
      throw new Error(`Door leaf on opening ${opening.id} has invalid hinge, swing, angle or thickness parameters`);
    }
  }
  if (opening.windowAssembly !== undefined &&
      (opening.doorLeaf !== undefined ||
       !isValidWindowAssemblySpec(opening.windowAssembly, opening, host.thickness))) {
    throw new Error(`Window frame/glazing assembly on opening ${opening.id} has invalid dimensions or conflicts with door-leaf metadata`);
  }
  for (const sibling of building.openings) {
    if (sibling.id === opening.id || sibling.hostWallId !== opening.hostWallId) continue;
    const horizontalOverlap = Math.min(opening.offset + opening.width, sibling.offset + sibling.width) -
      Math.max(opening.offset, sibling.offset);
    const verticalOverlap = Math.min(opening.sillHeight + opening.height, sibling.sillHeight + sibling.height) -
      Math.max(opening.sillHeight, sibling.sillHeight);
    if (horizontalOverlap > 1e-9 && verticalOverlap > 1e-9) {
      throw new Error(`Opening ${opening.id} overlaps opening ${sibling.id}`);
    }
  }
}

/** Apply one validated immutable edit and return its inverse for undo. */
export function applyBuildingEdit(
  building: BuildingModel,
  command: BuildingEditCommand,
): BuildingEditResult {
  switch (command.type) {
    case "structural.set": {
      const model = cloneStructuralModel(command.model);
      validateStructural(model, building);
      const previous = building.structural;
      return { building: { ...building, structural: model }, inverse: previous ? { type: "structural.set", model: cloneStructuralModel(previous) } : { type: "structural.clear" } };
    }
    case "structural.clear": {
      if (!building.structural) throw new Error("No structural model exists to clear");
      return { building: { ...building, structural: undefined }, inverse: { type: "structural.set", model: cloneStructuralModel(building.structural) } };
    }
    case "wallConstraint.add": {
      if ((building.wallConstraints ?? []).some(item => item.id === command.constraint.id)) throw new Error(`Duplicate wall constraint ID: ${command.constraint.id}`);
      const constraint = { ...command.constraint };
      const candidate = { ...building, wallConstraints: insertAt(building.wallConstraints ?? [], constraint, command.index) };
      const solved = solveWallConstraints(candidate);
      return { building: { ...candidate, walls: solved.walls }, inverse: { type: "wallConstraint.remove", constraintId: constraint.id } };
    }
    case "wallConstraint.update": {
      const current = (building.wallConstraints ?? []).find(item => item.id === command.constraintId);
      if (!current) throw new Error(`Unknown wall constraint ID: ${command.constraintId}`);
      const updated = { ...current, ...command.patch, id: current.id };
      const candidate = { ...building, wallConstraints: (building.wallConstraints ?? []).map(item => item.id === current.id ? updated : item) };
      const solved = solveWallConstraints(candidate);
      return { building: { ...candidate, walls: solved.walls }, inverse: { type: "wallConstraint.update", constraintId: current.id, patch: { wallId: current.wallId, kind: current.kind, value: current.value } } };
    }
    case "wallConstraint.remove": {
      const current = (building.wallConstraints ?? []).find(item => item.id === command.constraintId);
      if (!current) throw new Error(`Unknown wall constraint ID: ${command.constraintId}`);
      return { building: { ...building, wallConstraints: (building.wallConstraints ?? []).filter(item => item.id !== current.id) }, inverse: { type: "wallConstraint.add", constraint: { ...current }, index: (building.wallConstraints ?? []).findIndex(item => item.id === current.id) } };
    }
    case "wall.add": {
      if (building.walls.some(wall => wall.id === command.wall.id)) {
        throw new Error(`Duplicate wall ID: ${command.wall.id}`);
      }
      const wall = cloneWall(command.wall);
      validateWall(wall, building);
      return {
        building: { ...building, walls: insertAt(building.walls, wall, command.index) },
        inverse: { type: "wall.remove", wallId: wall.id },
      };
    }
    case "wall.update": {
      const current = building.walls.find(wall => wall.id === command.wallId);
      if (!current) throw new Error(`Unknown wall ID: ${command.wallId}`);
      const updated = cloneWall({ ...current, ...command.patch, id: current.id });
      validateWall(updated, building);
      const candidateBuilding = {
        ...building,
        walls: building.walls.map(wall => wall.id === current.id ? updated : wall),
      };
      const solvedBuilding = solveWallConstraints(candidateBuilding);
      const geometryBuilding = { ...candidateBuilding, walls: solvedBuilding.walls };
      for (const opening of geometryBuilding.openings.filter(item => item.hostWallId === current.id)) {
        validateOpening(opening, geometryBuilding);
      }
      return {
        building: geometryBuilding,
        inverse: {
          type: "wall.update",
          wallId: current.id,
          patch: {
            levelId: current.levelId,
            start: [current.start[0], current.start[1]],
            end: [current.end[0], current.end[1]],
            thickness: current.thickness,
            height: current.height,
            role: current.role,
          },
        },
      };
    }
    case "wall.remove": {
      const wall = building.walls.find(item => item.id === command.wallId);
      if (!wall) throw new Error(`Unknown wall ID: ${command.wallId}`);
      if (building.openings.some(opening => opening.hostWallId === wall.id)) {
        throw new Error(`Cannot remove wall ${wall.id} while hosted openings still reference it`);
      }
      if (building.wallConstraints?.some(constraint => constraint.wallId === wall.id)) {
        throw new Error(`Cannot remove wall ${wall.id} while wall constraints still reference it`);
      }
      return {
        building: { ...building, walls: building.walls.filter(item => item.id !== wall.id) },
        inverse: { type: "wall.add", wall: cloneWall(wall), index: building.walls.findIndex(item => item.id === wall.id) },
      };
    }
    case "level.add": {
      if (building.levels.some(level => level.id === command.level.id)) {
        throw new Error(`Duplicate storey ID: ${command.level.id}`);
      }
      const level = cloneLevel(command.level);
      validateLevel(level);
      validateLevelElevation(level, building.levels);
      return {
        building: { ...building, levels: insertAt(building.levels, level, command.index) },
        inverse: { type: "level.remove", levelId: level.id },
      };
    }
    case "level.update": {
      const current = building.levels.find(item => item.id === command.levelId);
      if (!current) throw new Error(`Unknown storey ID: ${command.levelId}`);
      const updated = cloneLevel({ ...current, ...command.patch, id: current.id });
      validateLevel(updated);
      validateLevelElevation(updated, building.levels);
      if (updated.floorRegions) validateRegions(updated.floorRegions, `Storey ${updated.id} floor boundary`);
      let candidateStructural = command.structuralSnapshot
        ? cloneStructuralModel(command.structuralSnapshot)
        : building.structural;
      const candidateBuilding = {
        ...building,
        levels: building.levels.map(item => item.id === current.id ? updated : item),
      };
      if (updated.elevation !== current.elevation && !command.structuralSnapshot) {
        const delta = updated.elevation - current.elevation;
        const structural = building.structural;
        if (structural) {
          const nodes = (structural.nodes ?? []).map(node => node.levelId === current.id
            ? { ...node, elevation: node.elevation + delta }
            : { ...node });
          const nodeById = new Map(nodes.map(node => [node.id, node]));
          const topConnectionByMember = new Map((structural.connections ?? [])
            .filter(connection => connection.memberKind === "column" && connection.memberEnd === "top")
            .map(connection => [connection.memberId, connection]));
          const columns = structural.columns.map(column => {
            const baseElevation = column.baseElevation + (column.levelId === current.id ? delta : 0);
            const topConnection = topConnectionByMember.get(column.id);
            const topNode = topConnection ? nodeById.get(topConnection.nodeId) : undefined;
            const height = topNode
              ? topNode.elevation - baseElevation
              : column.height;
            if (!Number.isFinite(height) || height <= 0) {
              throw new Error(`Storey elevation change would make structural column ${column.id} non-positive; adjust its connected storey/member geometry first`);
            }
            return { ...column, baseElevation, height };
          });
          const beams = structural.beams.map(beam => ({
            ...beam,
            ...(beam.levelId === current.id ? { baseElevation: beam.baseElevation + delta } : {}),
          }));
          const foundations = structural.foundations.map(foundation => ({
            ...foundation,
            ...(foundation.levelId === current.id ? { baseElevation: foundation.baseElevation + delta } : {}),
          }));
          candidateStructural = { ...structural, columns, beams, foundations, nodes };
          const structuralIssues = validateStructuralModel(candidateStructural, candidateBuilding.levels);
          if (structuralIssues.length) {
            throw new Error(structuralIssues.map(issue => `${issue.code}: ${issue.message}`).join("; "));
          }
          candidateBuilding.structural = candidateStructural;
        }
        // Stair elevation/rise relationships are checked in the same atomic transaction.
        for (const stair of candidateBuilding.stairs) validateStair(stair, candidateBuilding);
      } else if (command.structuralSnapshot && candidateStructural) {
        const structuralIssues = validateStructuralModel(candidateStructural, candidateBuilding.levels);
        if (structuralIssues.length) {
          throw new Error(structuralIssues.map(issue => `${issue.code}: ${issue.message}`).join("; "));
        }
        candidateBuilding.structural = candidateStructural;
      }
      return {
        building: candidateBuilding,
        inverse: {
          type: "level.update",
          levelId: current.id,
          patch: {
            name: current.name,
            elevation: current.elevation,
            floorToFloor: current.floorToFloor,
            slabThickness: current.slabThickness,
            floorRegions: current.floorRegions ? cloneLevel(current).floorRegions : undefined,
            roomTopologyAssignments: current.roomTopologyAssignments ? cloneLevel(current).roomTopologyAssignments : undefined,
          },
          ...(building.structural ? { structuralSnapshot: cloneStructuralModel(building.structural) } : {}),
        },
      };
    }
    case "level.duplicate": {
      const source = building.levels.find(level => level.id === command.sourceLevelId);
      if (!source) throw new Error(`Cannot duplicate unknown storey ${command.sourceLevelId}`);
      if (!command.idPrefix.trim()) throw new Error("Storey duplication requires a non-empty ID prefix");
      if (building.structural && (
        [...building.structural.columns, ...building.structural.beams, ...building.structural.foundations].some(item => item.levelId === source.id) ||
        (building.structural.nodes ?? []).some(node => node.levelId === source.id)
      )) throw new Error("Storey duplication is blocked while structural members or nodes belong to the source storey; duplicate its connected frame topology as a reviewed operation first");
      // Source ring IDs depend on wall topology; duplicated walls receive new IDs.
      const duplicateLevel = cloneLevel({ ...command.duplicateLevel, roomTopologyAssignments: undefined });
      validateLevel(duplicateLevel);
      validateLevelElevation(duplicateLevel, building.levels);
      if (building.levels.some(level => level.id === duplicateLevel.id)) throw new Error(`Duplicate storey ID: ${duplicateLevel.id}`);
      if (duplicateLevel.id === source.id) throw new Error("Duplicated storey must have a new ID");
      const sourceWalls = building.walls.filter(item => item.levelId === source.id);
      const sourceRooms = building.rooms.filter(item => item.levelId === source.id);
      const sourceRoofs = (building.roofs ?? []).filter(item => item.levelId === source.id);
      const sourceCeilings = (building.ceilings ?? []).filter(item => item.levelId === source.id);
      const sourceWallIds = new Set(sourceWalls.map(item => item.id));
      const sourceOpenings = building.openings.filter(item => sourceWallIds.has(item.hostWallId));
      const sourceConstraints = (building.wallConstraints ?? []).filter(item => sourceWallIds.has(item.wallId));
      const walls = sourceWalls.map(item => cloneWall({ ...item, id: command.idPrefix + item.id, levelId: duplicateLevel.id }));
      const rooms = sourceRooms.map(item => cloneRoom({ ...item, id: command.idPrefix + item.id, levelId: duplicateLevel.id }));
      const wallIdMap = new Map(sourceWalls.map(item => [item.id, command.idPrefix + item.id]));
      const openings = sourceOpenings.map(item => cloneOpening({ ...item, id: command.idPrefix + item.id, hostWallId: wallIdMap.get(item.hostWallId)! }));
      const constraints = sourceConstraints.map(item => ({ ...item, id: command.idPrefix + item.id, wallId: wallIdMap.get(item.wallId)! }));
      const roofs = sourceRoofs.map(item => cloneRoof({ ...item, id: command.idPrefix + item.id, levelId: duplicateLevel.id }));
      const ceilings = sourceCeilings.map(item => cloneCeiling({
        ...item,
        id: command.idPrefix + item.id,
        levelId: duplicateLevel.id,
        ...(item.openings ? { openings: item.openings.map(opening => ({
          ...opening, id: command.idPrefix + opening.id, center: [...opening.center] as [number, number],
        })) } : {}),
      }));
      const allIds = [
        ...walls.map(item => item.id), ...rooms.map(item => item.id), ...openings.map(item => item.id),
        ...constraints.map(item => item.id), ...roofs.map(item => item.id), ...ceilings.map(item => item.id),
        ...ceilings.flatMap(item => (item.openings ?? []).map(opening => opening.id)),
      ];
      if (new Set(allIds).size !== allIds.length) throw new Error("Storey duplication generated colliding element IDs");
      const existingIds = new Set([
        ...building.levels.map(item => item.id), ...building.walls.map(item => item.id), ...building.rooms.map(item => item.id),
        ...building.openings.map(item => item.id), ...building.stairs.map(item => item.id),
        ...(building.wallConstraints ?? []).map(item => item.id), ...(building.roofs ?? []).map(item => item.id),
        ...(building.ceilings ?? []).flatMap(item => [item.id, ...(item.openings ?? []).map(opening => opening.id)]),
        ...(building.structural ? [...building.structural.columns, ...building.structural.beams, ...building.structural.foundations,
          ...(building.structural.nodes ?? []), ...(building.structural.connections ?? []), ...(building.structural.supports ?? []),
          ...(building.structural.materials ?? []), ...(building.structural.sections ?? []), ...(building.structural.loadCases ?? []),
          ...(building.structural.loadCombinations ?? []), ...(building.structural.loadCases ?? []).flatMap(item => item.loads)].map(item => item.id) : []),
      ]);
      if (existingIds.has(duplicateLevel.id)) {
        throw new Error("Storey duplication generated an ID collision with an existing building entity");
      }
      const collision = allIds.find(id => existingIds.has(id));
      if (collision) throw new Error(`Storey duplication ID collision: ${collision}`);
      const candidate = {
        ...building,
        levels: insertAt(building.levels, duplicateLevel),
        walls: [...building.walls, ...walls],
        rooms: [...building.rooms, ...rooms],
        openings: [...building.openings, ...openings],
        wallConstraints: [...(building.wallConstraints ?? []), ...constraints],
        roofs: [...(building.roofs ?? []), ...roofs],
        ceilings: [...(building.ceilings ?? []), ...ceilings],
      };
      for (const wall of walls) validateWall(wall, candidate);
      for (const room of rooms) validateRoom(room, candidate);
      for (const opening of openings) validateOpening(opening, candidate);
      for (const roof of roofs) validateRoof(roof, candidate);
      for (const ceiling of ceilings) validateCeiling(ceiling, candidate);
      const solved = solveWallConstraints(candidate);
      const next = { ...candidate, walls: solved.walls };
      return {
        building: next,
        inverse: {
          type: "level.duplicate.remove",
          levelId: duplicateLevel.id,
          wallIds: walls.map(item => item.id),
          roomIds: rooms.map(item => item.id),
          openingIds: openings.map(item => item.id),
          constraintIds: constraints.map(item => item.id),
          roofIds: roofs.map(item => item.id),
          ceilingIds: ceilings.map(item => item.id),
        },
      };
    }
    case "level.duplicate.remove": {
      const level = building.levels.find(item => item.id === command.levelId);
      if (!level) throw new Error(`Unknown duplicated storey ID: ${command.levelId}`);
      const idSets = [command.wallIds, command.roomIds, command.openingIds, command.constraintIds, command.roofIds, command.ceilingIds];
      if (idSets.some(ids => new Set(ids).size !== ids.length)) throw new Error("Duplicate removal contains repeated element IDs");
      if (command.wallIds.some(id => !building.walls.some(item => item.id === id && item.levelId === level.id)) ||
          command.roomIds.some(id => !building.rooms.some(item => item.id === id && item.levelId === level.id)) ||
          command.openingIds.some(id => !building.openings.some(item => item.id === id)) ||
          command.constraintIds.some(id => !(building.wallConstraints ?? []).some(item => item.id === id)) ||
          command.roofIds.some(id => !(building.roofs ?? []).some(item => item.id === id && item.levelId === level.id)) ||
          command.ceilingIds.some(id => !(building.ceilings ?? []).some(item => item.id === id && item.levelId === level.id))) {
        throw new Error("Duplicated storey contents changed before undo; refusing a partial removal");
      }
      const wallIds = new Set(command.wallIds), roomIds = new Set(command.roomIds), openingIds = new Set(command.openingIds), constraintIds = new Set(command.constraintIds), roofIds = new Set(command.roofIds), ceilingIds = new Set(command.ceilingIds);
      const walls = building.walls.filter(item => !wallIds.has(item.id));
      if (building.openings.some(item => wallIds.has(item.hostWallId) && !openingIds.has(item.id))) throw new Error("Cannot undo storey duplication while additional openings reference duplicated walls");
      if ((building.wallConstraints ?? []).some(item => wallIds.has(item.wallId) && !constraintIds.has(item.id))) throw new Error("Cannot undo storey duplication while additional constraints reference duplicated walls");
      if (building.walls.some(item => item.levelId === level.id && !wallIds.has(item.id)) ||
          building.rooms.some(item => item.levelId === level.id && !roomIds.has(item.id)) ||
          (building.roofs ?? []).some(item => item.levelId === level.id && !roofIds.has(item.id)) ||
          (building.ceilings ?? []).some(item => item.levelId === level.id && !ceilingIds.has(item.id)) ||
          building.stairs.some(item => item.fromLevelId === level.id || item.toLevelId === level.id) ||
          (building.structural && (
            [...building.structural.columns, ...building.structural.beams, ...building.structural.foundations].some(item => item.levelId === level.id) ||
            (building.structural.nodes ?? []).some(item => item.levelId === level.id)
          ))) throw new Error("Cannot undo storey duplication while additional building elements reference the duplicated storey");
      const next = {
        ...building,
        levels: building.levels.filter(item => item.id !== level.id),
        walls,
        rooms: building.rooms.filter(item => !roomIds.has(item.id)),
        roofs: (building.roofs ?? []).filter(item => !roofIds.has(item.id)),
        ceilings: (building.ceilings ?? []).filter(item => !ceilingIds.has(item.id)),
        openings: building.openings.filter(item => !openingIds.has(item.id)),
        wallConstraints: (building.wallConstraints ?? []).filter(item => !constraintIds.has(item.id)),
      };
      return { building: next, inverse: command };
    }
    case "level.reassign": {
      const source = building.levels.find(level => level.id === command.sourceLevelId);
      const target = building.levels.find(level => level.id === command.targetLevelId);
      if (!source || !target) throw new Error("Bulk reassignment requires existing source and target storeys");
      if (source.id === target.id) throw new Error("Source and target storeys must be different");
      const collections = [
        ["wall", command.wallIds], ["room", command.roomIds],
        ["structural member", command.structuralMemberIds], ["structural node", command.structuralNodeIds],
      ] as const;
      for (const [label, ids] of collections) {
        if (new Set(ids).size !== ids.length) throw new Error(`Bulk reassignment contains duplicate ${label} IDs`);
      }
      if (collections.every(([, ids]) => ids.length === 0)) throw new Error("Select at least one element to reassign");
      const wallById = new Map(building.walls.map(item => [item.id, item]));
      const roomById = new Map(building.rooms.map(item => [item.id, item]));
      const nodeById = new Map((building.structural?.nodes ?? []).map(item => [item.id, item]));
      for (const id of command.wallIds) {
        const item = wallById.get(id);
        if (!item || item.levelId !== source.id) throw new Error(`Wall ${id} is missing or does not belong to source storey ${source.id}`);
      }
      for (const id of command.roomIds) {
        const item = roomById.get(id);
        if (!item || item.levelId !== source.id) throw new Error(`Room ${id} is missing or does not belong to source storey ${source.id}`);
      }
      for (const id of command.structuralMemberIds) {
        const item = [...(building.structural?.columns ?? []), ...(building.structural?.beams ?? []), ...(building.structural?.foundations ?? [])].find(value => value.id === id);
        if (!item || item.levelId !== source.id) throw new Error(`Structural member ${id} is missing or does not belong to source storey ${source.id}`);
      }
      for (const id of command.structuralNodeIds) {
        const item = nodeById.get(id);
        if (!item || item.levelId !== source.id) throw new Error(`Structural node ${id} is missing or does not belong to source storey ${source.id}`);
      }
      if ((command.structuralMemberIds.length > 0 || command.structuralNodeIds.length > 0) && !building.structural) {
        throw new Error("Structural reassignment requires an existing structural model");
      }
      const delta = target.elevation - source.elevation;
      const wallIds = new Set(command.wallIds);
      const roomIds = new Set(command.roomIds);
      const memberIdsToMove = new Set(command.structuralMemberIds);
      const nodeIdsToMove = new Set(command.structuralNodeIds);
      const walls = building.walls.map(item => wallIds.has(item.id) ? { ...item, levelId: target.id } : item);
      const rooms = building.rooms.map(item => roomIds.has(item.id) ? { ...item, levelId: target.id } : item);
      let structural = building.structural;
      if (structural) {
        const nodes = (structural.nodes ?? []).map(node => nodeIdsToMove.has(node.id)
          ? { ...node, levelId: target.id, elevation: node.elevation + delta }
          : node);
        const nodeMap = new Map(nodes.map(node => [node.id, node]));
        const topConnections = new Map((structural.connections ?? [])
          .filter(connection => connection.memberKind === "column" && connection.memberEnd === "top")
          .map(connection => [connection.memberId, connection]));
        const columns = structural.columns.map(column => {
          const selected = memberIdsToMove.has(column.id);
          const baseElevation = column.baseElevation + (selected ? delta : 0);
          const topConnection = topConnections.get(column.id);
          const topNode = topConnection ? nodeMap.get(topConnection.nodeId) : undefined;
          const topNodeMoved = Boolean(topNode && nodeIdsToMove.has(topNode.id));
          const height = topNode && (selected || topNodeMoved)
            ? topNode.elevation - baseElevation
            : column.height;
          if (!Number.isFinite(height) || height <= 0) {
            throw new Error(`Bulk reassignment would make column ${column.id} non-positive; include/review its connected nodes or choose a compatible target elevation`);
          }
          return { ...column, ...(selected ? { levelId: target.id } : {}), baseElevation, height };
        });
        const beams = structural.beams.map(beam => memberIdsToMove.has(beam.id)
          ? { ...beam, levelId: target.id, baseElevation: beam.baseElevation + delta }
          : beam);
        const foundations = structural.foundations.map(foundation => memberIdsToMove.has(foundation.id)
          ? { ...foundation, levelId: target.id, baseElevation: foundation.baseElevation + delta }
          : foundation);
        structural = { ...structural, columns, beams, foundations, nodes };
        const issues = validateStructuralModel(structural, building.levels);
        if (issues.length) throw new Error(issues.map(issue => `${issue.code}: ${issue.message}`).join("; "));
      }
      const next = { ...building, walls, rooms, ...(structural ? { structural } : {}) };
      return {
        building: next,
        inverse: {
          type: "level.reassign",
          sourceLevelId: target.id,
          targetLevelId: source.id,
          wallIds: command.wallIds,
          roomIds: command.roomIds,
          structuralMemberIds: command.structuralMemberIds,
          structuralNodeIds: command.structuralNodeIds,
        },
      };
    }
    case "roof.add": {
      const roof = cloneRoof(command.roof);
      assertRoofIdAvailable(building, roof.id);
      validateRoof(roof, building);
      return { building: { ...building, roofs: insertAt(building.roofs ?? [], roof, command.index) }, inverse: { type: "roof.remove", roofId: roof.id } };
    }
    case "roof.update": {
      const current = (building.roofs ?? []).find(item => item.id === command.roofId);
      if (!current) throw new Error("Unknown roof ID: " + command.roofId);
      const updated = cloneRoof({ ...current, ...cloneRoofPatch(command.patch), id: current.id });
      assertRoofIdAvailable(building, updated.id, current.id);
      validateRoof(updated, building);
      return { building: { ...building, roofs: (building.roofs ?? []).map(item => item.id === current.id ? updated : item) }, inverse: { type: "roof.update", roofId: current.id, patch: cloneRoof(current) } };
    }
    case "roof.remove": {
      const current = (building.roofs ?? []).find(item => item.id === command.roofId);
      if (!current) throw new Error("Unknown roof ID: " + command.roofId);
      return { building: { ...building, roofs: (building.roofs ?? []).filter(item => item.id !== current.id) }, inverse: { type: "roof.add", roof: cloneRoof(current), index: (building.roofs ?? []).findIndex(item => item.id === current.id) } };
    }
    case "ceiling.add": {
      const ceiling = cloneCeiling(command.ceiling);
      assertRoofIdAvailable(building, ceiling.id);
      validateCeiling(ceiling, building);
      return {
        building: { ...building, ceilings: insertAt(building.ceilings ?? [], ceiling, command.index) },
        inverse: { type: "ceiling.remove", ceilingId: ceiling.id },
      };
    }
    case "ceiling.update": {
      const current = (building.ceilings ?? []).find(item => item.id === command.ceilingId);
      if (!current) throw new Error("Unknown ceiling ID: " + command.ceilingId);
      const updated = cloneCeiling({ ...current, ...cloneCeilingPatch(command.patch), id: current.id });
      assertRoofIdAvailable(building, updated.id, undefined, current.id);
      validateCeiling(updated, building);
      return {
        building: { ...building, ceilings: (building.ceilings ?? []).map(item => item.id === current.id ? updated : item) },
        inverse: { type: "ceiling.update", ceilingId: current.id, patch: cloneCeiling(current) },
      };
    }
    case "ceiling.remove": {
      const current = (building.ceilings ?? []).find(item => item.id === command.ceilingId);
      if (!current) throw new Error("Unknown ceiling ID: " + command.ceilingId);
      return {
        building: { ...building, ceilings: (building.ceilings ?? []).filter(item => item.id !== current.id) },
        inverse: { type: "ceiling.add", ceiling: cloneCeiling(current), index: (building.ceilings ?? []).findIndex(item => item.id === current.id) },
      };
    }
    case "room.add": {
      if (building.rooms.some(room => room.id === command.room.id)) throw new Error(`Duplicate room ID: ${command.room.id}`);
      const room = cloneRoom(command.room); validateRoom(room, building);
      return { building: { ...building, rooms: insertAt(building.rooms, room, command.index) }, inverse: { type: "room.remove", roomId: room.id } };
    }
    case "room.update": {
      const current = building.rooms.find(item => item.id === command.roomId);
      if (!current) throw new Error(`Unknown room ID: ${command.roomId}`);
      const updated = cloneRoom({ ...current, ...command.patch, id: current.id }); validateRoom(updated, building);
      return { building: { ...building, rooms: building.rooms.map(item => item.id === current.id ? updated : item) }, inverse: { type: "room.update", roomId: current.id, patch: cloneRoom(current) } };
    }
    case "room.remove": {
      const current = building.rooms.find(item => item.id === command.roomId);
      if (!current) throw new Error(`Unknown room ID: ${command.roomId}`);
      return { building: { ...building, rooms: building.rooms.filter(item => item.id !== current.id) }, inverse: { type: "room.add", room: cloneRoom(current), index: building.rooms.findIndex(item => item.id === current.id) } };
    }
    case "stair.add": {
      if (building.stairs.some(stair => stair.id === command.stair.id)) throw new Error(`Duplicate stair ID: ${command.stair.id}`);
      const stair = cloneStair(command.stair); validateStair(stair, building);
      return { building: { ...building, stairs: insertAt(building.stairs, stair, command.index) }, inverse: { type: "stair.remove", stairId: stair.id } };
    }
    case "stair.update": {
      const current = building.stairs.find(item => item.id === command.stairId);
      if (!current) throw new Error(`Unknown stair ID: ${command.stairId}`);
      const merged = cloneStair({ ...current, ...cloneStairPatch(command.patch), id: current.id });
      const updated = command.patch.width !== undefined && command.patch.width > current.width
        ? expandStairOpeningForWidth(merged)
        : merged;
      validateStair(updated, building);
      return { building: { ...building, stairs: building.stairs.map(item => item.id === current.id ? updated : item) }, inverse: { type: "stair.update", stairId: current.id, patch: cloneStair(current) } };
    }
    case "stair.remove": {
      const current = building.stairs.find(item => item.id === command.stairId);
      if (!current) throw new Error(`Unknown stair ID: ${command.stairId}`);
      return { building: { ...building, stairs: building.stairs.filter(item => item.id !== current.id) }, inverse: { type: "stair.add", stair: cloneStair(current), index: building.stairs.findIndex(item => item.id === current.id) } };
    }
    case "level.remove": {
      const level = building.levels.find(item => item.id === command.levelId);
      if (!level) throw new Error(`Unknown storey ID: ${command.levelId}`);
      if (building.levels.length <= 1) throw new Error("Cannot remove the final storey");
      if (building.structural && (
        [...building.structural.columns, ...building.structural.beams, ...building.structural.foundations]
          .some(item => item.levelId === level.id) ||
        (building.structural.nodes ?? []).some(node => node.levelId === level.id)
      )) {
        throw new Error("Cannot remove storey " + level.id + " while structural elements reference it, including standalone structural nodes");
      }
      if ((level.floorRegions?.length ?? 0) > 0 ||
          building.walls.some(wall => wall.levelId === level.id) ||
          building.rooms.some(room => room.levelId === level.id) ||
          (building.roofs ?? []).some(roof => roof.levelId === level.id) ||
          (building.ceilings ?? []).some(ceiling => ceiling.levelId === level.id) ||
          building.stairs.some(stair => stair.fromLevelId === level.id || stair.toLevelId === level.id)) {
        throw new Error(`Cannot remove storey ${level.id} while building elements reference it`);
      }
      return {
        building: { ...building, levels: building.levels.filter(item => item.id !== level.id) },
        inverse: { type: "level.add", level: { ...level }, index: building.levels.findIndex(item => item.id === level.id) },
      };
    }
    case "opening.add": {
      if (building.openings.some(opening => opening.id === command.opening.id)) {
        throw new Error(`Duplicate opening ID: ${command.opening.id}`);
      }
      const opening = cloneOpening(command.opening);
      validateOpening(opening, building);
      return {
        building: { ...building, openings: insertAt(building.openings, opening, command.index) },
        inverse: { type: "opening.remove", openingId: opening.id },
      };
    }
    case "opening.update": {
      const current = building.openings.find(item => item.id === command.openingId);
      if (!current) throw new Error(`Unknown opening ID: ${command.openingId}`);
      const updated = cloneOpening({ ...current, ...command.patch, id: current.id });
      validateOpening(updated, building);
      return {
        building: { ...building, openings: building.openings.map(item => item.id === current.id ? updated : item) },
        inverse: {
          type: "opening.update",
          openingId: current.id,
          patch: {
            kind: current.kind,
            hostWallId: current.hostWallId,
            offset: current.offset,
            width: current.width,
            sillHeight: current.sillHeight,
            height: current.height,
            doorLeaf: current.doorLeaf ? { ...current.doorLeaf } : undefined,
            windowAssembly: current.windowAssembly ? { ...current.windowAssembly } : undefined,
          },
        },
      };
    }
    case "opening.remove": {
      const opening = building.openings.find(item => item.id === command.openingId);
      if (!opening) throw new Error(`Unknown opening ID: ${command.openingId}`);
      return {
        building: { ...building, openings: building.openings.filter(item => item.id !== opening.id) },
        inverse: { type: "opening.add", opening: cloneOpening(opening), index: building.openings.findIndex(item => item.id === opening.id) },
      };
    }
  }
  throw new Error("Unsupported building edit command");
}

/**
 * Small in-memory command history for editor interactions. Each successful
 * command is atomic; failed edits do not alter the current snapshot or stacks.
 * Snapshots are immutable-by-convention and are suitable for synchronized 2D/3D
 * views; persistence and collaborative conflict resolution are separate layers.
 */
export class BuildingEditHistory {
  private current: BuildingModel;
  private readonly past: Array<{ command: BuildingEditCommand; inverse: BuildingEditCommand }> = [];
  private readonly future: Array<{ command: BuildingEditCommand; inverse: BuildingEditCommand }> = [];

  constructor(initial: BuildingModel) {
    this.current = initial;
  }

  get snapshot(): BuildingModel {
    return this.current;
  }

  get canUndo(): boolean {
    return this.past.length > 0;
  }

  get canRedo(): boolean {
    return this.future.length > 0;
  }

  execute(command: BuildingEditCommand): BuildingModel {
    const stableCommand = cloneCommand(command);
    const result = applyBuildingEdit(this.current, stableCommand);
    this.current = result.building;
    this.past.push({ command: stableCommand, inverse: cloneCommand(result.inverse) });
    this.future.length = 0;
    return this.current;
  }

  undo(): BuildingModel {
    const transaction = this.past[this.past.length - 1];
    if (!transaction) return this.current;
    const result = applyBuildingEdit(this.current, transaction.inverse);
    this.current = result.building;
    this.past.pop();
    this.future.push(transaction);
    return this.current;
  }

  redo(): BuildingModel {
    const transaction = this.future[this.future.length - 1];
    if (!transaction) return this.current;
    const result = applyBuildingEdit(this.current, transaction.command);
    this.current = result.building;
    this.future.pop();
    this.past.push({ command: transaction.command, inverse: result.inverse });
    return this.current;
  }
}
