import type { BuildingModel, LevelId } from "../domain/building";
import { buildCeilingSolidCollisionModel, queryCeilingSolidCylinderCollision, type CeilingSolidCollisionModel } from "../geometry/ceiling-solid-collision";
import type { WallElement } from "../domain/schema";
import { buildWallNetwork, type WallBaseline } from "../geometry/wall-network";
import { buildWallOffsetPanels } from "../geometry/wall-offsets";
import { unionWallOffsetPanels } from "../geometry/wall-regions";
import { buildWallOpeningVolume } from "../geometry/wall-opening-volume";
import { buildWallSolidCollisionModel, queryWallSolidCylinderCollision, type WallSolidCollisionModel } from "../geometry/wall-solid-collision";
import { buildFloorSlabCollisionModel, queryFloorSlabCylinderCollision, type FloorSlabCollisionModel } from "../geometry/floor-slab-collision";
import { buildRoofSolidCollisionModel, queryRoofSolidCylinderCollision, type RoofSolidCollisionModel } from "../geometry/roof-solid-collision";
import { buildStairSolidCollisionModels, queryStairSolidCylinderCollision, type StairSolidCollisionModel } from "../geometry/stair-solid-collision";
import { buildDoorLeafCollisionModels, queryDoorLeafCylinderCollision, type DoorLeafCollisionModel } from "../geometry/door-leaf-collision";

export const WALK_EYE_HEIGHT = 1.6;
/** The controller uses a vertical cylinder from floor contact to eye height. */
export const WALK_BODY_HEIGHT = WALK_EYE_HEIGHT;
export const WALK_EDGE_MARGIN = 0.35;
export const WALK_RADIUS = 0.22;
const EPSILON = 1e-9;

export interface WalkPosition { x: number; z: number; y: number }

export interface StairProgress { stairId: string; fromLevelId: LevelId; toLevelId: LevelId; progress: number; elevation: number }

export function validateStairConnection(stair: BuildingModel["stairs"][number], building: BuildingModel): string[] {
  const errors: string[] = [];
  const from = building.levels.find(level => level.id === stair.fromLevelId);
  const to = building.levels.find(level => level.id === stair.toLevelId);
  const flights = stair.flights ?? [{ start: stair.start, end: stair.end, riserCount: stair.riserCount, treadDepth: stair.treadDepth, riserHeight: stair.riserHeight }];
  const totalRisers = flights.reduce((sum, flight) => sum + flight.riserCount, 0);
  const totalRise = flights.reduce((sum, flight) => sum + flight.riserCount * flight.riserHeight, 0);
  if (!from || !to) errors.push("Stair references an unknown storey");
  if (!flights.length) errors.push("Stair must contain at least one flight");
  if (!(stair.width > 2 * WALK_RADIUS)) errors.push("Stair clear width must exceed the walkthrough collision diameter");
  if (!Number.isInteger(stair.riserCount) || stair.riserCount < 1 || totalRisers !== stair.riserCount) errors.push("Stair flight riser counts must sum to the connection riser count");
  if (!(stair.headroom >= 2.0)) errors.push("Stair headroom is below the configured 2.0 m navigation clearance");
  for (const flight of flights) {
    const length = Math.hypot(flight.end[0] - flight.start[0], flight.end[1] - flight.start[1]);
    if (!(length > EPSILON) || !Number.isInteger(flight.riserCount) || flight.riserCount < 1) errors.push("Each stair flight needs positive length and a positive integer riser count");
    if (!(flight.treadDepth > 0) || !(flight.riserHeight > 0)) errors.push("Stair tread and riser dimensions must be positive");
    if (length > EPSILON && Math.abs(flight.treadDepth * flight.riserCount - length) > 0.02) errors.push("Stair tread run does not match its flight length");
  }
  const bounds = stair.openingBounds;
  for (const flight of flights) {
    const dx = flight.end[0] - flight.start[0], dz = flight.end[1] - flight.start[1];
    const length = Math.hypot(dx, dz);
    if (length <= EPSILON) continue;
    const nx = -dz / length, nz = dx / length;
    for (const point of [flight.start, flight.end]) {
      for (const side of [-1, 1]) {
        const x = point[0] + nx * side * (stair.width / 2 + 0.04);
        const z = point[1] + nz * side * (stair.width / 2 + 0.04);
        if (x < bounds[0] || z < bounds[1] || x > bounds[2] || z > bounds[3]) errors.push("Stair flight and handrail envelope must fit inside the stairwell opening");
      }
    }
  }
  for (const landing of stair.landings ?? []) {
    if (!(landing.width > stair.width) || !(landing.depth > 0)) errors.push("Stair landing must be wider than the flight and have positive depth");
    if (!Number.isInteger(landing.riserIndex) || landing.riserIndex < 0 || landing.riserIndex > totalRisers) errors.push("Stair landing riser index is outside the connected flight");
    if (landing.center[0] - landing.width / 2 < bounds[0] || landing.center[0] + landing.width / 2 > bounds[2] || landing.center[1] - landing.depth / 2 < bounds[1] || landing.center[1] + landing.depth / 2 > bounds[3]) errors.push("Stair landing must fit inside the stairwell opening");
    if (from && Number.isInteger(landing.riserIndex) && landing.riserIndex >= 0) {
      let remaining = landing.riserIndex;
      let riseAtLanding = 0;
      for (const flight of flights) {
        const count = Math.min(remaining, flight.riserCount);
        riseAtLanding += count * flight.riserHeight;
        remaining -= count;
        if (remaining <= 0) break;
      }
      if (Math.abs(landing.elevation - (from.elevation + riseAtLanding)) > 0.005) errors.push("Stair landing elevation does not match its riser index");
    }
  }
  if (from && to && Math.abs((to.elevation - from.elevation) - totalRise) > 0.005) errors.push("Stair riser total does not match the connected storey elevation difference");
  return errors;
}

export function floorBounds(building: BuildingModel, levelId: LevelId) {
  const walls = building.walls.filter(wall => wall.levelId === levelId);
  if (!walls.length) throw new Error(`No walls found for storey ${levelId}`);
  const xs = walls.flatMap(wall => [wall.start[0], wall.end[0]]);
  const zs = walls.flatMap(wall => [wall.start[1], wall.end[1]]);
  return {
    minX: Math.min(...xs) + WALK_EDGE_MARGIN,
    maxX: Math.max(...xs) - WALK_EDGE_MARGIN,
    minZ: Math.min(...zs) + WALK_EDGE_MARGIN,
    maxZ: Math.max(...zs) - WALK_EDGE_MARGIN,
  };
}

export function clampWalkPosition(x: number, z: number, building: BuildingModel, levelId: LevelId): WalkPosition {
  const floor = floorBounds(building, levelId);
  const bounds = levelId === building.levels[0]?.id ? { minX: building.siteBounds[0], minZ: building.siteBounds[1], maxX: building.siteBounds[2], maxZ: building.siteBounds[3] } : floor;
  const level = building.levels.find(item => item.id === levelId);
  if (!level) throw new Error(`Unknown storey ${levelId}`);
  return {
    x: Math.max(bounds.minX, Math.min(bounds.maxX, x)),
    z: Math.max(bounds.minZ, Math.min(bounds.maxZ, z)),
    y: level.elevation + WALK_EYE_HEIGHT,
  };
}

/** Find a deterministic collision-free spawn inside any declared storey. */
export function findWalkSpawn(building: BuildingModel, levelId: LevelId): WalkPosition {
  const bounds = floorBounds(building, levelId);
  const rooms = building.rooms.filter(room => room.levelId === levelId);
  const candidates: Array<[number, number]> = [];
  for (const room of rooms) {
    if (room.boundary && room.boundary.length > 0) {
      let x = 0, z = 0;
      for (const point of room.boundary) { x += point[0]; z += point[1]; }
      candidates.push([x / room.boundary.length, z / room.boundary.length]);
    } else if (room.bounds) {
      candidates.push([(room.bounds[0] + room.bounds[2]) / 2, (room.bounds[1] + room.bounds[3]) / 2]);
    }
  }
  const offsets: Array<[number, number]> = [[0, 0], [0.4, 0], [-0.4, 0], [0, 0.4], [0, -0.4], [0.4, 0.4], [-0.4, -0.4]];
  for (const candidate of candidates) {
    for (const offset of offsets) {
      const x = candidate[0] + offset[0], z = candidate[1] + offset[1];
      if (x < bounds.minX || x > bounds.maxX || z < bounds.minZ || z > bounds.maxZ) continue;
      if (isWalkPositionClear(x, z, building, levelId)) return clampWalkPosition(x, z, building, levelId);
    }
  }
  for (let z = bounds.minZ; z <= bounds.maxZ; z += 0.5) {
    for (let x = bounds.minX; x <= bounds.maxX; x += 0.5) {
      if (isWalkPositionClear(x, z, building, levelId)) return clampWalkPosition(x, z, building, levelId);
    }
  }
  throw new Error("No collision-free walkthrough spawn exists on storey " + levelId);
}
/** Return the normalized position along a modeled stair flight, if the camera is inside its clear width. */
export function stairProgressAt(
  x: number,
  z: number,
  building: BuildingModel,
  referenceElevation?: number,
): StairProgress | null {
  const candidates: StairProgress[] = [];
  for (const stair of building.stairs) {
    if (validateStairConnection(stair, building).length > 0) continue;
    const from = building.levels.find(level => level.id === stair.fromLevelId);
    if (!from) continue;
    const flights = stair.flights ?? [{ start: stair.start, end: stair.end, riserCount: stair.riserCount, treadDepth: stair.treadDepth, riserHeight: stair.riserHeight }];
    const totalRisers = stair.riserCount;
    let completedRisers = 0;
    let completedRise = 0;
    for (const flight of flights) {
      const dx = flight.end[0] - flight.start[0], dz = flight.end[1] - flight.start[1];
      const lengthSquared = dx * dx + dz * dz;
      const raw = lengthSquared <= EPSILON ? -1 : ((x - flight.start[0]) * dx + (z - flight.start[1]) * dz) / lengthSquared;
      const progress = Math.max(0, Math.min(1, raw));
      const nearestX = flight.start[0] + dx * progress, nearestZ = flight.start[1] + dz * progress;
      const lateral = Math.hypot(x - nearestX, z - nearestZ);
      if (raw >= -EPSILON && raw <= 1 + EPSILON && lateral <= stair.width / 2 - WALK_RADIUS + EPSILON) {
        const stepPosition = progress * flight.riserCount;
        const completedSteps = Math.min(flight.riserCount, Math.floor(stepPosition));
        const phase = stepPosition - Math.floor(stepPosition);
        const transition = Math.max(0, Math.min(1, (phase - 0.78) / 0.22));
        const easedTransition = transition * transition * (3 - 2 * transition);
        const rise = completedRise + (completedSteps + easedTransition) * flight.riserHeight;
        candidates.push({
          stairId: stair.id,
          fromLevelId: stair.fromLevelId,
          toLevelId: stair.toLevelId,
          progress: (completedRisers + progress * flight.riserCount) / totalRisers,
          elevation: from.elevation + rise,
        });
      }
      completedRisers += flight.riserCount;
      completedRise += flight.riserCount * flight.riserHeight;
    }
    for (const landing of stair.landings ?? []) {
      if (Math.abs(x - landing.center[0]) <= landing.width / 2 - WALK_RADIUS && Math.abs(z - landing.center[1]) <= landing.depth / 2 - WALK_RADIUS) {
        candidates.push({
          stairId: stair.id,
          fromLevelId: stair.fromLevelId,
          toLevelId: stair.toLevelId,
          progress: landing.riserIndex / totalRisers,
          elevation: landing.elevation,
        });
      }
    }
  }
  if (candidates.length === 0) return null;
  // Several stairs may occupy the same plan coordinates on stacked storeys.
  // The camera's current floor elevation disambiguates those overlapping paths.
  candidates.sort((a, b) => {
    if (referenceElevation !== undefined) {
      const difference = Math.abs(a.elevation - referenceElevation) - Math.abs(b.elevation - referenceElevation);
      if (Math.abs(difference) > 1e-9) return difference;
    }
    return a.stairId.localeCompare(b.stairId) || a.progress - b.progress;
  });
  return candidates[0];
}

const WALK_GEOMETRY_TOLERANCE = { linear: 1e-8, area: 1e-10 };

interface BuildingDoorLeafCollisionGeometry { valid: boolean; models: readonly DoorLeafCollisionModel[] }
const doorLeafCollisionCache = new WeakMap<BuildingModel, BuildingDoorLeafCollisionGeometry>();

function getBuildingDoorLeafCollisionGeometry(building: BuildingModel): BuildingDoorLeafCollisionGeometry {
  const cached = doorLeafCollisionCache.get(building);
  if (cached) return cached;
  try {
    const geometry = { valid: true, models: buildDoorLeafCollisionModels(building) };
    doorLeafCollisionCache.set(building, geometry);
    return geometry;
  } catch {
    const geometry = { valid: false, models: Object.freeze([]) };
    doorLeafCollisionCache.set(building, geometry);
    return geometry;
  }
}

interface LevelWallCollisionGeometry {
  valid: boolean;
  model?: WallSolidCollisionModel;
}

/** Building models are immutable snapshots; cache validated solid models per model/storey. */
const wallCollisionCache = new WeakMap<BuildingModel, Map<LevelId, LevelWallCollisionGeometry>>();

function buildLevelWallCollisionGeometry(building: BuildingModel, levelId: LevelId): LevelWallCollisionGeometry {
  const level = building.levels.find(item => item.id === levelId);
  const sourceWalls = building.walls.filter(wall => wall.levelId === levelId);
  if (!level) return { valid: false };
  if (sourceWalls.length === 0) return { valid: true };

  try {
    const walls: WallElement[] = sourceWalls.map(wall => ({
      id: wall.id,
      storeyId: wall.levelId,
      start: wall.start,
      end: wall.end,
      thickness: wall.thickness,
      height: wall.height,
      baseElevation: level.elevation,
    }));
    const baselines: WallBaseline[] = walls.map(wall => ({
      id: wall.id,
      a: { x: wall.start[0], y: wall.start[1] },
      b: { x: wall.end[0], y: wall.end[1] },
    }));
    const network = buildWallNetwork(baselines, WALK_GEOMETRY_TOLERANCE);
    if (!network.valid) return { valid: false };

    const offsets = buildWallOffsetPanels(network, walls);
    const regions = unionWallOffsetPanels(offsets.panels, WALK_GEOMETRY_TOLERANCE);
    const hostIds = new Set(walls.map(wall => wall.id));
    // Windows remain opaque for navigation; only explicit doors are subtracted.
    const doors = building.openings.filter(opening =>
      opening.kind === "door" && hostIds.has(opening.hostWallId),
    );
    const topElevation = Math.max(...walls.map(wall => (wall.baseElevation ?? level.elevation) + wall.height));
    const volume = buildWallOpeningVolume(
      regions,
      walls,
      doors,
      level.elevation,
      topElevation,
      WALK_GEOMETRY_TOLERANCE,
      offsets.panels,
    );
    return {
      valid: true,
      model: buildWallSolidCollisionModel(volume, WALK_GEOMETRY_TOLERANCE),
    };
  } catch {
    // Invalid or unsupported wall topology fails closed instead of permitting
    // movement through geometry that the deterministic solid pipeline rejected.
    return { valid: false };
  }
}

function getLevelWallCollisionGeometry(building: BuildingModel, levelId: LevelId): LevelWallCollisionGeometry {
  let levels = wallCollisionCache.get(building);
  if (!levels) {
    levels = new Map<LevelId, LevelWallCollisionGeometry>();
    wallCollisionCache.set(building, levels);
  }
  const cached = levels.get(levelId);
  if (cached) return cached;
  const geometry = buildLevelWallCollisionGeometry(building, levelId);
  levels.set(levelId, geometry);
  return geometry;
}

interface LevelFloorSlabCollisionGeometry {
  valid: boolean;
  model: FloorSlabCollisionModel | null;
}

/** Floor slabs are derived from the same immutable project snapshot as wall solids. */
const floorSlabCollisionCache = new WeakMap<BuildingModel, Map<LevelId, LevelFloorSlabCollisionGeometry>>();

function buildLevelFloorSlabCollisionGeometry(
  building: BuildingModel,
  levelId: LevelId,
): LevelFloorSlabCollisionGeometry {
  try {
    return {
      valid: true,
      model: buildFloorSlabCollisionModel(building, levelId, WALK_GEOMETRY_TOLERANCE),
    };
  } catch {
    // Invalid floor topology/openings fail closed rather than permitting a fall-through.
    return { valid: false, model: null };
  }
}

function getLevelFloorSlabCollisionGeometry(
  building: BuildingModel,
  levelId: LevelId,
): LevelFloorSlabCollisionGeometry {
  let levels = floorSlabCollisionCache.get(building);
  if (!levels) {
    levels = new Map<LevelId, LevelFloorSlabCollisionGeometry>();
    floorSlabCollisionCache.set(building, levels);
  }
  const cached = levels.get(levelId);
  if (cached) return cached;
  const geometry = buildLevelFloorSlabCollisionGeometry(building, levelId);
  levels.set(levelId, geometry);
  return geometry;
}

interface BuildingRoofCollisionGeometry { valid: boolean; models: readonly RoofSolidCollisionModel[] }
const roofCollisionCache = new WeakMap<BuildingModel, BuildingRoofCollisionGeometry>();

function getBuildingRoofCollisionGeometry(building: BuildingModel): BuildingRoofCollisionGeometry {
  const cached = roofCollisionCache.get(building);
  if (cached) return cached;
  try {
    const models = (building.roofs ?? []).map(roof => {
      const level = building.levels.find(candidate => candidate.id === roof.levelId);
      if (!level) throw new Error(`Roof ${roof.id} references an unknown storey`);
      return buildRoofSolidCollisionModel(roof, level.elevation, WALK_GEOMETRY_TOLERANCE);
    });
    const geometry = { valid: true, models: Object.freeze(models) };
    roofCollisionCache.set(building, geometry);
    return geometry;
  } catch {
    const geometry = { valid: false, models: Object.freeze([]) };
    roofCollisionCache.set(building, geometry);
    return geometry;
  }
}

interface BuildingCeilingCollisionGeometry { valid: boolean; models: readonly CeilingSolidCollisionModel[] }
const ceilingCollisionCache = new WeakMap<BuildingModel, BuildingCeilingCollisionGeometry>();

function getBuildingCeilingCollisionGeometry(building: BuildingModel): BuildingCeilingCollisionGeometry {
  const cached = ceilingCollisionCache.get(building);
  if (cached) return cached;
  try {
    const models = (building.ceilings ?? []).map(ceiling => {
      const level = building.levels.find(candidate => candidate.id === ceiling.levelId);
      if (!level) throw new Error(`Ceiling ${ceiling.id} references an unknown storey`);
      return buildCeilingSolidCollisionModel(ceiling, level.elevation, WALK_GEOMETRY_TOLERANCE);
    });
    const geometry = { valid: true, models: Object.freeze(models) };
    ceilingCollisionCache.set(building, geometry);
    return geometry;
  } catch {
    const geometry = { valid: false, models: Object.freeze([]) };
    ceilingCollisionCache.set(building, geometry);
    return geometry;
  }
}

interface BuildingStairCollisionGeometry { valid: boolean; models: readonly StairSolidCollisionModel[] }
const stairCollisionCache = new WeakMap<BuildingModel, BuildingStairCollisionGeometry>();

function getBuildingStairCollisionGeometry(building: BuildingModel): BuildingStairCollisionGeometry {
  const cached = stairCollisionCache.get(building);
  if (cached) return cached;
  try {
    const geometry = { valid: true, models: buildStairSolidCollisionModels(building) };
    stairCollisionCache.set(building, geometry);
    return geometry;
  } catch {
    const geometry = { valid: false, models: Object.freeze([]) };
    stairCollisionCache.set(building, geometry);
    return geometry;
  }
}

/**
 * Tests a complete finite-height body sweep against every storey's validated
 * wall-solid, horizontal floor-slab, sloped roof and horizontal ceiling solids.
 * This matters on stairs and beneath overhead geometry: the body may overlap
 * geometry owned by any storey. Slab/roof/ceiling contact within the declared
 * tolerance is non-penetrating.
 *
 * The caller supplies immutable BuildingModel snapshots. A new snapshot has a
 * new WeakMap identity and therefore cannot reuse geometry cached for an edit.
 */
export function isWalkSweepClear(
  from: WalkPosition,
  to: WalkPosition,
  building: BuildingModel,
  levelId: LevelId,
  radius = WALK_RADIUS,
): boolean {
  const level = building.levels.find(item => item.id === levelId);
  if (!level || ![from.x, from.y, from.z, to.x, to.y, to.z, radius].every(Number.isFinite) || radius < 0) {
    return false;
  }

  const levelsWithWalls = building.levels.filter(candidate =>
    building.walls.some(wall => wall.levelId === candidate.id),
  );
  for (const candidateLevel of levelsWithWalls) {
    const geometry = getLevelWallCollisionGeometry(building, candidateLevel.id);
    if (!geometry.valid) return false;
    if (!geometry.model) continue;

    try {
      const result = queryWallSolidCylinderCollision({
        start: {
          plan: { x: from.x, y: from.z },
          footElevation: from.y - WALK_BODY_HEIGHT,
        },
        end: {
          plan: { x: to.x, y: to.z },
          footElevation: to.y - WALK_BODY_HEIGHT,
        },
        radius,
        height: WALK_BODY_HEIGHT,
      }, geometry.model, WALK_GEOMETRY_TOLERANCE);
      if (result.collides) return false;
    } catch {
      // A malformed cached model or query fails closed.
      return false;
    }
  }

  // Hosted door openings remove wall material; an authored leaf restores the
  // actual swung panel as a separate convex solid for both closed and open poses.
  const doorLeafGeometry = getBuildingDoorLeafCollisionGeometry(building);
  if (!doorLeafGeometry.valid) return false;
  try {
    const doorSweep = {
      start: { plan: { x: from.x, y: from.z }, footElevation: from.y - WALK_BODY_HEIGHT },
      end: { plan: { x: to.x, y: to.z }, footElevation: to.y - WALK_BODY_HEIGHT },
      radius,
      height: WALK_BODY_HEIGHT,
    };
    if (queryDoorLeafCylinderCollision(doorSweep, doorLeafGeometry.models, WALK_GEOMETRY_TOLERANCE.linear).collides) return false;
  } catch {
    return false;
  }

  // Horizontal slabs are checked on every storey, not just the active plan
  // level. A stair transition can put the body through an adjacent floor.
  for (const candidateLevel of building.levels) {
    const geometry = getLevelFloorSlabCollisionGeometry(building, candidateLevel.id);
    if (!geometry.valid) return false;
    if (!geometry.model) continue;

    try {
      const result = queryFloorSlabCylinderCollision({
        start: {
          plan: { x: from.x, y: from.z },
          footElevation: from.y - WALK_BODY_HEIGHT,
        },
        end: {
          plan: { x: to.x, y: to.z },
          footElevation: to.y - WALK_BODY_HEIGHT,
        },
        radius,
        height: WALK_BODY_HEIGHT,
      }, geometry.model, WALK_GEOMETRY_TOLERANCE);
      if (result.collides) return false;
    } catch {
      // A malformed cached slab model or query fails closed.
      return false;
    }
  }
  const roofGeometry = getBuildingRoofCollisionGeometry(building);
  if (!roofGeometry.valid) return false;
  for (const model of roofGeometry.models) {
    try {
      const result = queryRoofSolidCylinderCollision({
        start: { plan: { x: from.x, y: from.z }, footElevation: from.y - WALK_BODY_HEIGHT },
        end: { plan: { x: to.x, y: to.z }, footElevation: to.y - WALK_BODY_HEIGHT },
        radius,
        height: WALK_BODY_HEIGHT,
      }, model, WALK_GEOMETRY_TOLERANCE);
      if (result.collides) return false;
    } catch {
      return false;
    }
  }

  // Ceiling solids are checked across all storeys. The controller's finite
  // vertical body is the clearance envelope; this is geometric collision, not
  // a jurisdictional stair headroom or accessibility certification.
  const ceilingGeometry = getBuildingCeilingCollisionGeometry(building);
  if (!ceilingGeometry.valid) return false;
  for (const model of ceilingGeometry.models) {
    try {
      const result = queryCeilingSolidCylinderCollision({
        start: { plan: { x: from.x, y: from.z }, footElevation: from.y - WALK_BODY_HEIGHT },
        end: { plan: { x: to.x, y: to.z }, footElevation: to.y - WALK_BODY_HEIGHT },
        radius,
        height: WALK_BODY_HEIGHT,
      }, model, WALK_GEOMETRY_TOLERANCE);
      if (result.collides) return false;
    } catch {
      return false;
    }
  }

  const stairGeometry = getBuildingStairCollisionGeometry(building);
  if (!stairGeometry.valid) return false;
  const startStair = stairProgressAt(from.x, from.z, building, from.y - WALK_BODY_HEIGHT);
  const endStair = stairProgressAt(to.x, to.z, building, to.y - WALK_BODY_HEIGHT);
  const activeStairIds = new Set([startStair?.stairId, endStair?.stairId].filter((id): id is string => Boolean(id)));
  const stairSweep = {
    start: { plan: { x: from.x, y: from.z }, footElevation: from.y - WALK_BODY_HEIGHT },
    end: { plan: { x: to.x, y: to.z }, footElevation: to.y - WALK_BODY_HEIGHT },
    radius,
    height: WALK_BODY_HEIGHT,
  };
  for (const model of stairGeometry.models) {
    try {
      const result = queryStairSolidCylinderCollision(stairSweep, model, WALK_GEOMETRY_TOLERANCE, {
        ignoreWalkableSolids: activeStairIds.has(model.stairId),
      });
      if (result.collides) return false;
    } catch {
      return false;
    }
  }
  return true;
}

/** True when the complete finite-height controller body clears all storeys' wall, slab and roof solids. */
export function isWalkPositionClear(
  x: number,
  z: number,
  building: BuildingModel,
  levelId: LevelId,
  radius = WALK_RADIUS,
  eyeElevation?: number,
): boolean {
  const level = building.levels.find(item => item.id === levelId);
  if (!level) return false;
  const eye = eyeElevation ?? level.elevation + WALK_EYE_HEIGHT;
  const pose = { x, z, y: eye };
  return isWalkSweepClear(pose, pose, building, levelId, radius);
}

/**
 * Move in bounded stair-following substeps. Each substep is itself a
 * continuous finite-height body sweep, so plan-space and vertical tunnelling
 * are both rejected. When a diagonal step is blocked, resolve its axes
 * independently so the camera can continue along the wall.
 */
export function moveWalkPosition(
  from: WalkPosition,
  dx: number,
  dz: number,
  building: BuildingModel,
  levelId: LevelId,
): WalkPosition {
  const level = building.levels.find(item => item.id === levelId);
  if (!level) throw new Error(`Unknown storey ${levelId}`);
  if (![from.x, from.y, from.z, dx, dz].every(Number.isFinite)) {
    throw new Error("Walk movement coordinates and deltas must be finite");
  }
  const distance = Math.hypot(dx, dz);
  const steps = Math.max(1, Math.ceil(distance / (WALK_RADIUS * 0.5)));
  const stepX = dx / steps;
  const stepZ = dz / steps;
  const boundedStart = clampWalkPosition(from.x, from.z, building, levelId);
  // Normalize the supplied camera pose to its floor/stair datum before
  // sweeping. The controller never treats an arbitrary stale Y value as a
  // real vertical teleport through the building.
  const startStair = stairProgressAt(
    boundedStart.x,
    boundedStart.z,
    building,
    from.y - WALK_BODY_HEIGHT,
  );
  let current = {
    ...boundedStart,
    y: startStair ? startStair.elevation + WALK_EYE_HEIGHT : level.elevation + WALK_EYE_HEIGHT,
  };

  for (let index = 0; index < steps; index += 1) {
    const currentFoot = current.y - WALK_BODY_HEIGHT;
    const diagonal = clampWalkPosition(current.x + stepX, current.z + stepZ, building, levelId);
    const currentStair = stairProgressAt(current.x, current.z, building, currentFoot);
    const nextStair = stairProgressAt(diagonal.x, diagonal.z, building, currentFoot);
    const mayLeaveStair = !currentStair || currentStair.progress <= 0.015 || currentStair.progress >= 0.985;
    const diagonalTarget = {
      ...diagonal,
      y: nextStair ? nextStair.elevation + WALK_EYE_HEIGHT : level.elevation + WALK_EYE_HEIGHT,
    };
    if (isWalkSweepClear(current, diagonalTarget, building, levelId) && (mayLeaveStair || nextStair)) {
      current = diagonalTarget;
      continue;
    }

    // Deterministic axis resolution gives the unobstructed component a chance
    // to advance while preserving the same continuous body-sweep validation.
    const alongX = clampWalkPosition(current.x + stepX, current.z, building, levelId);
    const xStair = stairProgressAt(alongX.x, alongX.z, building, current.y - WALK_BODY_HEIGHT);
    const xTarget = { ...alongX, y: xStair ? xStair.elevation + WALK_EYE_HEIGHT : current.y };
    if (isWalkSweepClear(current, xTarget, building, levelId) && (mayLeaveStair || xStair)) {
      current = xTarget;
    }

    const zFoot = current.y - WALK_BODY_HEIGHT;
    const zCurrentStair = stairProgressAt(current.x, current.z, building, zFoot);
    const mayLeaveZStair = !zCurrentStair || zCurrentStair.progress <= 0.015 || zCurrentStair.progress >= 0.985;
    const alongZ = clampWalkPosition(current.x, current.z + stepZ, building, levelId);
    const zStair = stairProgressAt(alongZ.x, alongZ.z, building, zFoot);
    const zTarget = { ...alongZ, y: zStair ? zStair.elevation + WALK_EYE_HEIGHT : current.y };
    if (isWalkSweepClear(current, zTarget, building, levelId) && (mayLeaveZStair || zStair)) {
      current = zTarget;
    }
  }

  return current;
}
