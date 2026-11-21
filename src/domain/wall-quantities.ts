import type { BuildingModel, Wall } from "./building";
import type { HostedOpening } from "./schema";

export interface WallQuantityRow {
  wallId: string;
  levelId: string;
  role: Wall["role"];
  length: number;
  thickness: number;
  height: number;
  grossVolume: number;
  grossFaceArea: number;
  openingFaceArea: number;
  netFaceArea: number;
  bothFacesNetArea: number;
  openingIds: readonly string[];
  openingVolume: number;
  netVolume: number;
}

export interface WallQuantityTakeoff {
  units: "m";
  method: "wall-centreline-prism-minus-hosted-openings";
  rows: readonly WallQuantityRow[];
  totals: {
    wallCount: number;
    grossVolume: number;
    openingVolume: number;
    netVolume: number;
    grossFaceArea: number;
    openingFaceArea: number;
    netFaceArea: number;
    bothFacesNetArea: number;
  };
}

/**
 * Deterministic preliminary wall-material takeoff.
 *
 * Each wall is estimated as centreline length × thickness × height; hosted
 * door/window voids are deducted as width × host thickness × opening height.
 * This is a per-wall run estimate, not a boolean-unioned building quantity:
 * intersecting wall junctions may be counted more than once. It also reports
 * net area for one wall face and both faces, useful as a preliminary finish
 * area. It excludes waste, lintels, reinforcement, mortar and material density.
 */
export function calculateWallQuantityTakeoff(building: Pick<BuildingModel, "walls" | "openings">): WallQuantityTakeoff {
  const wallById = new Map<string, Wall>();
  for (const wall of building.walls) {
    if (!wall.id.trim() || wallById.has(wall.id)) throw new Error(`Missing or duplicate wall ID: ${wall.id}`);
    if (![...wall.start, ...wall.end, wall.thickness, wall.height].every(Number.isFinite) ||
        wall.thickness <= 0 || wall.height <= 0) {
      throw new Error(`Wall ${wall.id} has invalid dimensions`);
    }
    const length = Math.hypot(wall.end[0] - wall.start[0], wall.end[1] - wall.start[1]);
    if (!Number.isFinite(length) || length <= 1e-9) throw new Error(`Wall ${wall.id} has a degenerate baseline`);
    wallById.set(wall.id, wall);
  }

  const openingsByWall = new Map<string, HostedOpening[]>();
  const openingIds = new Set<string>();
  for (const opening of building.openings) {
    if (!opening.id.trim() || openingIds.has(opening.id)) throw new Error(`Missing or duplicate opening ID: ${opening.id}`);
    openingIds.add(opening.id);
    const host = wallById.get(opening.hostWallId);
    if (!host) throw new Error(`Opening ${opening.id} references missing host wall ${opening.hostWallId}`);
    const length = Math.hypot(host.end[0] - host.start[0], host.end[1] - host.start[1]);
    if (![opening.offset, opening.width, opening.sillHeight, opening.height].every(Number.isFinite) ||
        opening.offset < 0 || opening.width <= 0 || opening.sillHeight < 0 || opening.height <= 0 ||
        opening.offset + opening.width > length + 1e-8 ||
        opening.sillHeight + opening.height > host.height + 1e-8) {
      throw new Error(`Opening ${opening.id} has invalid dimensions or exceeds host wall ${host.id}`);
    }
    const list = openingsByWall.get(host.id) ?? [];
    for (const existing of list) {
      const horizontalOverlap = Math.min(existing.offset + existing.width, opening.offset + opening.width) -
        Math.max(existing.offset, opening.offset);
      const verticalOverlap = Math.min(existing.sillHeight + existing.height, opening.sillHeight + opening.height) -
        Math.max(existing.sillHeight, opening.sillHeight);
      if (horizontalOverlap > 1e-8 && verticalOverlap > 1e-8) {
        throw new Error(`Openings ${existing.id} and ${opening.id} overlap on host wall ${host.id}`);
      }
    }
    list.push(opening);
    openingsByWall.set(host.id, list);
  }

  const rows = building.walls.map(wall => {
    const length = Math.hypot(wall.end[0] - wall.start[0], wall.end[1] - wall.start[1]);
    const grossVolume = length * wall.thickness * wall.height;
    const hosted = openingsByWall.get(wall.id) ?? [];
    const openingVolume = hosted.reduce((sum, opening) => sum + opening.width * wall.thickness * opening.height, 0);
    const grossFaceArea = length * wall.height;
    const openingFaceArea = hosted.reduce((sum, opening) => sum + opening.width * opening.height, 0);
    if (openingVolume > grossVolume + Math.max(1e-8, grossVolume * 1e-9)) {
      throw new Error(`Hosted openings remove more volume than wall ${wall.id} contains`);
    }
    return {
      wallId: wall.id,
      levelId: wall.levelId,
      role: wall.role,
      length,
      thickness: wall.thickness,
      height: wall.height,
      grossVolume,
      grossFaceArea,
      openingFaceArea,
      netFaceArea: Math.max(0, grossFaceArea - openingFaceArea),
      bothFacesNetArea: Math.max(0, grossFaceArea - openingFaceArea) * 2,
      openingIds: hosted.map(opening => opening.id).sort(),
      openingVolume,
      netVolume: Math.max(0, grossVolume - openingVolume),
    };
  }).sort((a, b) => a.levelId.localeCompare(b.levelId) || a.wallId.localeCompare(b.wallId));

  const totals = rows.reduce((sum, row) => ({
    wallCount: sum.wallCount + 1,
    grossVolume: sum.grossVolume + row.grossVolume,
    openingVolume: sum.openingVolume + row.openingVolume,
    netVolume: sum.netVolume + row.netVolume,
    grossFaceArea: sum.grossFaceArea + row.grossFaceArea,
    openingFaceArea: sum.openingFaceArea + row.openingFaceArea,
    netFaceArea: sum.netFaceArea + row.netFaceArea,
    bothFacesNetArea: sum.bothFacesNetArea + row.bothFacesNetArea,
  }), { wallCount: 0, grossVolume: 0, openingVolume: 0, netVolume: 0, grossFaceArea: 0, openingFaceArea: 0, netFaceArea: 0, bothFacesNetArea: 0 });

  return { units: "m", method: "wall-centreline-prism-minus-hosted-openings", rows, totals };
}
