import type { BuildingModel, LevelId, Wall } from "../domain/building";

export const WALK_EYE_HEIGHT = 1.6;
export const WALK_EDGE_MARGIN = 0.35;
export const WALK_RADIUS = 0.22;
const EPSILON = 1e-9;

export interface WalkPosition { x: number; z: number; y: number }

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
  const bounds = floorBounds(building, levelId);
  const level = building.levels.find(item => item.id === levelId);
  if (!level) throw new Error(`Unknown storey ${levelId}`);
  return {
    x: Math.max(bounds.minX, Math.min(bounds.maxX, x)),
    z: Math.max(bounds.minZ, Math.min(bounds.maxZ, z)),
    y: level.elevation + WALK_EYE_HEIGHT,
  };
}

function pointSegmentDistance(point: readonly [number, number], wall: Wall) {
  const dx = wall.end[0] - wall.start[0];
  const dz = wall.end[1] - wall.start[1];
  const lengthSquared = dx * dx + dz * dz;
  const t = Math.max(0, Math.min(1, ((point[0] - wall.start[0]) * dx + (point[1] - wall.start[1]) * dz) / lengthSquared));
  const nearestX = wall.start[0] + t * dx;
  const nearestZ = wall.start[1] + t * dz;
  return { distance: Math.hypot(point[0] - nearestX, point[1] - nearestZ), along: t * Math.sqrt(lengthSquared) };
}

/** True when the camera's horizontal collision disc does not overlap a wall.
 * Only explicit hosted door openings are traversable; windows remain solid.
 */
export function isWalkPositionClear(
  x: number,
  z: number,
  building: BuildingModel,
  levelId: LevelId,
  radius = WALK_RADIUS,
): boolean {
  const point: [number, number] = [x, z];
  const walls = building.walls.filter(wall => wall.levelId === levelId);
  for (const wall of walls) {
    const hit = pointSegmentDistance(point, wall);
    const clearance = wall.thickness / 2 + radius;
    if (hit.distance >= clearance - EPSILON) continue;
    const door = building.openings.find(opening =>
      opening.hostWallId === wall.id &&
      opening.kind === "door" &&
      hit.along >= opening.offset - radius &&
      hit.along <= opening.offset + opening.width + radius &&
      WALK_EYE_HEIGHT <= opening.sillHeight + opening.height + EPSILON &&
      WALK_EYE_HEIGHT >= opening.sillHeight - EPSILON,
    );
    if (!door) return false;
  }
  return true;
}

/**
 * Move in bounded substeps so a fast key frame cannot tunnel through walls.
 * When a diagonal step is blocked, resolve its axes independently so the
 * camera can continue along the wall instead of stopping completely.
 */
export function moveWalkPosition(
  from: WalkPosition,
  dx: number,
  dz: number,
  building: BuildingModel,
  levelId: LevelId,
): WalkPosition {
  const distance = Math.hypot(dx, dz);
  const steps = Math.max(1, Math.ceil(distance / (WALK_RADIUS * 0.5)));
  const stepX = dx / steps;
  const stepZ = dz / steps;
  let current = clampWalkPosition(from.x, from.z, building, levelId);

  for (let index = 0; index < steps; index += 1) {
    const diagonal = clampWalkPosition(current.x + stepX, current.z + stepZ, building, levelId);
    if (isWalkPositionClear(diagonal.x, diagonal.z, building, levelId)) {
      current = diagonal;
      continue;
    }

    // Deterministic axis resolution gives the unobstructed component a chance
    // to advance while preserving the same collision and floor-bound checks.
    const alongX = clampWalkPosition(current.x + stepX, current.z, building, levelId);
    if (isWalkPositionClear(alongX.x, alongX.z, building, levelId)) current = alongX;

    const alongZ = clampWalkPosition(current.x, current.z + stepZ, building, levelId);
    if (isWalkPositionClear(alongZ.x, alongZ.z, building, levelId)) current = alongZ;
  }

  return current;
}
