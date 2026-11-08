import type { LevelId } from "../domain/building";

const LEVEL_BOUNDS: Record<LevelId, { width: number; depth: number; elevation: number }> = {
  ground: { width: 10, depth: 8, elevation: 0 },
  first: { width: 8, depth: 6, elevation: 3.2 },
};

export const WALK_EYE_HEIGHT = 1.6;
export const WALK_EDGE_MARGIN = 0.35;

export function clampWalkPosition(x: number, z: number, levelId: LevelId) {
  const bounds = LEVEL_BOUNDS[levelId];
  return {
    x: Math.max(WALK_EDGE_MARGIN, Math.min(bounds.width - WALK_EDGE_MARGIN, x)),
    z: Math.max(WALK_EDGE_MARGIN, Math.min(bounds.depth - WALK_EDGE_MARGIN, z)),
    y: bounds.elevation + WALK_EYE_HEIGHT,
  };
}
