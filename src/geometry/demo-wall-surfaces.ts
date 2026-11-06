import type { Storey, WallElement } from "../domain/schema";
import { demoBuilding, type LevelId } from "../domain/building";
import { buildWallNetwork, type WallBaseline } from "./wall-network";
import { buildWallOffsetPanels } from "./wall-offsets";
import { buildWallSurfaces, type WallSurfaceResult } from "./wall-surfaces";

const tolerance = { linear: 1e-8, area: 1e-10 };

/** Builds deterministic geometry fixtures for the visible starter-house preview. */
export function buildDemoWallSurfaceModels(): Record<LevelId, WallSurfaceResult> {
  const result = {} as Record<LevelId, WallSurfaceResult>;
  for (const level of demoBuilding.levels) {
    const sourceWalls = demoBuilding.walls.filter(wall => wall.levelId === level.id);
    const walls: WallElement[] = sourceWalls.map(wall => ({
      id: wall.id,
      storeyId: wall.levelId,
      start: wall.start,
      end: wall.end,
      thickness: wall.thickness,
      height: wall.height,
    }));
    const baselines: WallBaseline[] = walls.map(wall => ({
      id: wall.id,
      a: { x: wall.start[0], y: wall.start[1] },
      b: { x: wall.end[0], y: wall.end[1] },
    }));
    const network = buildWallNetwork(baselines, tolerance);
    if (!network.valid) {
      throw new Error(`Demo wall graph for ${level.id} is invalid: ${network.issues.map(issue => issue.code).join(", ")}`);
    }
    const offsets = buildWallOffsetPanels(network, walls);
    const storey: Storey = {
      id: level.id,
      name: level.name,
      elevation: level.elevation,
      floorToFloor: level.floorToFloor,
    };
    const hostIds = new Set(walls.map(wall => wall.id));
    const openings = demoBuilding.openings.filter(opening => hostIds.has(opening.hostWallId));
    result[level.id] = buildWallSurfaces(network, offsets, walls, [storey], openings);
  }
  return result;
}
