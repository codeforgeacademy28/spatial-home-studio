import type { WallElement } from "../domain/schema";
import { demoBuilding, type LevelId } from "../domain/building";
import { buildWallNetwork, type WallBaseline } from "./wall-network";
import { buildWallOffsetPanels } from "./wall-offsets";
import { unionWallOffsetPanels } from "./wall-regions";
import { buildWallOpeningVolume } from "./wall-opening-volume";
import { stitchWallOpeningVolume, type WallUnifiedBoundaryShell } from "./wall-volume-shell";

const tolerance = { linear: 1e-8, area: 1e-10 };

/** Build closed, opening-aware boundary shells for the starter building's storeys. */
export function buildDemoWallVolumeShells(): Record<LevelId, WallUnifiedBoundaryShell> {
  const result = {} as Record<LevelId, WallUnifiedBoundaryShell>;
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
    if (!walls.length) throw new Error(`Demo storey ${level.id} has no walls`);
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
    const regions = unionWallOffsetPanels(offsets.panels, tolerance);
    const hostIds = new Set(walls.map(wall => wall.id));
    const openings = demoBuilding.openings.filter(opening => hostIds.has(opening.hostWallId));
    const topElevation = level.elevation + walls[0].height;
    const volume = buildWallOpeningVolume(regions, walls, openings, level.elevation, topElevation, tolerance, offsets.panels);
    result[level.id] = stitchWallOpeningVolume(volume, tolerance);
  }
  return result;
}
