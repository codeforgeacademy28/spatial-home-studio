import type { BuildingModel, RoomBoundaryRegion, RoomSpace } from "./building";

export interface RoomQuantityRow {
  roomId: string;
  levelId: string;
  roomName: string;
  regionCount: number;
  holeCount: number;
  floorArea: number;
  boundaryPerimeter: number;
}

export interface RoomLevelQuantityTotal {
  levelId: string;
  roomCount: number;
  floorArea: number;
  boundaryPerimeter: number;
}

export interface RoomAreaSchedule {
  units: "m";
  areaUnits: "m²";
  method: "authored-room-polygon-area-minus-holes";
  rows: readonly RoomQuantityRow[];
  levelTotals: readonly RoomLevelQuantityTotal[];
  totals: {
    roomCount: number;
    regionCount: number;
    holeCount: number;
    floorArea: number;
    boundaryPerimeter: number;
  };
}

function ringMetrics(ring: readonly (readonly [number, number])[], label: string) {
  if (ring.length < 3) throw new Error(`${label} must contain at least three vertices`);
  let twiceArea = 0;
  let perimeter = 0;
  for (let index = 0; index < ring.length; index += 1) {
    const current = ring[index];
    const next = ring[(index + 1) % ring.length];
    if (![...current, ...next].every(Number.isFinite)) throw new Error(`${label} contains non-finite coordinates`);
    const dx = next[0] - current[0];
    const dz = next[1] - current[1];
    if (Math.hypot(dx, dz) <= 1e-9) throw new Error(`${label} contains a degenerate edge`);
    twiceArea += current[0] * next[1] - next[0] * current[1];
    perimeter += Math.hypot(dx, dz);
  }
  const area = Math.abs(twiceArea) / 2;
  if (!Number.isFinite(area) || area <= 1e-9 || !Number.isFinite(perimeter)) {
    throw new Error(`${label} must enclose a finite positive area`);
  }
  return { area, perimeter };
}

function roomRegions(room: RoomSpace): readonly RoomBoundaryRegion[] {
  if (room.regions) return room.regions;
  if (room.boundary) return [{ outer: room.boundary, holes: [] }];
  throw new Error(`Room ${room.id} has no explicit polygon boundary`);
}

/**
 * Produce a deterministic room floor-area/perimeter schedule from authored
 * canonical polygons. Hole areas are deducted; hole boundaries contribute to
 * perimeter. This does not infer rooms from walls or apply finish/wall offsets.
 */
export function calculateRoomAreaSchedule(building: Pick<BuildingModel, "levels" | "rooms">): RoomAreaSchedule {
  const levelIds = new Set<string>();
  for (const level of building.levels) {
    if (!level.id.trim() || levelIds.has(level.id)) throw new Error(`Missing or duplicate storey ID: ${level.id}`);
    levelIds.add(level.id);
  }

  const roomIds = new Set<string>();
  const rows = building.rooms.map(room => {
    if (!room.id.trim() || roomIds.has(room.id)) throw new Error(`Missing or duplicate room ID: ${room.id}`);
    roomIds.add(room.id);
    if (!room.name.trim() || !levelIds.has(room.levelId)) {
      throw new Error(`Room ${room.id} has an empty name or unknown storey reference`);
    }
    const regions = roomRegions(room);
    if (regions.length === 0) throw new Error(`Room ${room.id} must contain at least one polygon region`);
    let floorArea = 0;
    let boundaryPerimeter = 0;
    let holeCount = 0;
    for (const [regionIndex, region] of regions.entries()) {
      const outer = ringMetrics(region.outer, `Room ${room.id} region ${regionIndex + 1} outer ring`);
      floorArea += outer.area;
      boundaryPerimeter += outer.perimeter;
      for (const [holeIndex, hole] of region.holes.entries()) {
        const metrics = ringMetrics(hole, `Room ${room.id} region ${regionIndex + 1} hole ${holeIndex + 1}`);
        floorArea -= metrics.area;
        boundaryPerimeter += metrics.perimeter;
        holeCount += 1;
      }
    }
    if (!Number.isFinite(floorArea) || floorArea <= 1e-9) {
      throw new Error(`Room ${room.id} must have positive net floor area after hole deductions`);
    }
    return { roomId: room.id, levelId: room.levelId, roomName: room.name, regionCount: regions.length, holeCount, floorArea, boundaryPerimeter };
  }).sort((a, b) => a.levelId.localeCompare(b.levelId) || a.roomName.localeCompare(b.roomName) || a.roomId.localeCompare(b.roomId));

  const levelTotals = building.levels.map(level => {
    const levelRows = rows.filter(row => row.levelId === level.id);
    return {
      levelId: level.id,
      roomCount: levelRows.length,
      floorArea: levelRows.reduce((sum, row) => sum + row.floorArea, 0),
      boundaryPerimeter: levelRows.reduce((sum, row) => sum + row.boundaryPerimeter, 0),
    };
  }).filter(total => total.roomCount > 0).sort((a, b) => a.levelId.localeCompare(b.levelId));

  return {
    units: "m",
    areaUnits: "m²",
    method: "authored-room-polygon-area-minus-holes",
    rows,
    levelTotals,
    totals: {
      roomCount: rows.length,
      regionCount: rows.reduce((sum, row) => sum + row.regionCount, 0),
      holeCount: rows.reduce((sum, row) => sum + row.holeCount, 0),
      floorArea: rows.reduce((sum, row) => sum + row.floorArea, 0),
      boundaryPerimeter: rows.reduce((sum, row) => sum + row.boundaryPerimeter, 0),
    },
  };
}
