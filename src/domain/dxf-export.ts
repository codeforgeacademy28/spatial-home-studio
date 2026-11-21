import type { BuildingModel, RoomBoundaryRegion, RoomSpace } from "./building";
import { ENGINEERING_DISCLAIMER, ENGINEERING_STATUS, GEOMETRY_DISCLAIMER } from "./engineering-status";

export interface DxfExportOptions {
  /** Decimal places used for metric coordinates. Defaults to 6. */
  precisionDigits?: number;
  /** Maximum permitted coordinate rounding error in metres. Defaults to 1e-6 m. */
  roundingTolerance?: number;
}

function safeToken(value: string): string {
  return value.replace(/[\r\n]+/g, " ").replace(/[|]+/g, " ").trim();
}

function layerToken(value: string): string {
  const token = value.toUpperCase().replace(/[^A-Z0-9_$-]+/g, "_").replace(/^_+|_+$/g, "");
  return token || "UNNAMED";
}

function coordinates(values: readonly number[], precision: number, tolerance: number): string[] {
  return values.map(value => {
    if (!Number.isFinite(value) || Math.abs(value) > 1e9) {
      throw new Error("DXF export requires finite coordinates within ±1,000,000,000 metres");
    }
    const rounded = Number(value.toFixed(precision));
    if (Math.abs(rounded - value) > tolerance) {
      throw new Error(`DXF precision ${precision} would exceed the ${tolerance} m rounding tolerance`);
    }
    return rounded.toFixed(precision);
  });
}

function regionList(room: RoomSpace): readonly RoomBoundaryRegion[] {
  if (room.regions) return room.regions;
  if (room.boundary) return [{ outer: room.boundary, holes: [] }];
  if (room.bounds) {
    const [minX, minZ, maxX, maxZ] = room.bounds;
    return [{ outer: [[minX, minZ], [maxX, minZ], [maxX, maxZ], [minX, maxZ]], holes: [] }];
  }
  return [];
}

function lineEntity(layer: string, start: readonly [number, number], end: readonly [number, number], precision: number, tolerance: number): string[] {
  const [x1, y1] = coordinates(start, precision, tolerance);
  const [x2, y2] = coordinates(end, precision, tolerance);
  return ["0", "LINE", "8", layer, "10", x1, "20", y1, "30", "0", "11", x2, "21", y2, "31", "0"];
}

function lineEntity3D(layer: string, start: readonly [number, number, number], end: readonly [number, number, number], precision: number, tolerance: number): string[] {
  const [x1, elevation1, planZ1] = coordinates(start, precision, tolerance);
  const [x2, elevation2, planZ2] = coordinates(end, precision, tolerance);
  return ["0", "LINE", "8", layer, "10", x1, "20", planZ1, "30", elevation1, "11", x2, "21", planZ2, "31", elevation2];
}

function rectanglePoints(center: readonly [number, number], width: number, depth: number, rotationDegrees = 0): readonly (readonly [number, number])[] {
  const angle = rotationDegrees * Math.PI / 180;
  const cosine = Math.cos(angle), sine = Math.sin(angle);
  return [[-width/2,-depth/2],[width/2,-depth/2],[width/2,depth/2],[-width/2,depth/2]].map(([x,z]) => [
    center[0] + x * cosine - z * sine,
    center[1] + x * sine + z * cosine,
  ] as const);
}

function polylineEntity(layer: string, points: readonly (readonly [number, number])[], precision: number, tolerance: number): string[] {
  if (points.length < 3) throw new Error("DXF closed polygon requires at least three vertices");
  const pairs = ["0", "LWPOLYLINE", "8", layer, "90", String(points.length), "70", "1"];
  for (const point of points) {
    const [x, y] = coordinates(point, precision, tolerance);
    pairs.push("10", x, "20", y);
  }
  return pairs;
}

/**
 * Deterministic 2D plan exchange in ASCII DXF.
 * Coordinates are exported in metres (DXF INSUNITS=6); plan Z maps to DXF Y.
 * Walls are centre-lines, room/floor boundaries are closed polylines, and
 * hosted openings are dimensioned marker segments on separate layers.
 * This is geometry exchange, not a native BIM/IFC round-trip.
 */
export function buildingPlanToDxf(building: BuildingModel, options: DxfExportOptions = {}): string {
  const precision = options.precisionDigits ?? 6;
  const tolerance = options.roundingTolerance ?? 1e-6;
  if (building.units !== "m") throw new Error("DXF export currently requires canonical metre units");
  if (!Number.isInteger(precision) || precision < 0 || precision > 9) throw new Error("DXF precisionDigits must be an integer from 0 through 9");
  if (!Number.isFinite(tolerance) || tolerance <= 0) throw new Error("DXF roundingTolerance must be positive and finite");

  const levels = new Map(building.levels.map(level => [level.id, level]));
  const walls = new Map(building.walls.map(wall => [wall.id, wall]));
  const layerNames = new Set<string>(["0", "A-ROOM", "A-FLOOR-BOUNDARY", "A-ROOF", "A-ROOF-RIDGE", "A-CEILING", "S-COLUMN", "S-BEAM", "S-FOUNDATION"]);
  for (const level of building.levels) {
    const suffix = layerToken(level.id);
    layerNames.add(`A-WALL-${suffix}`);
    layerNames.add(`A-DOOR-${suffix}`);
    layerNames.add(`A-WINDOW-${suffix}`);
    for (const discipline of ["ELECTRICAL", "WATER-SUPPLY", "DRAINAGE", "HVAC", "FIRE"]) layerNames.add(`MEP-${discipline}-${suffix}`);
  }
  const entities: string[] = [];
  const push = (items: string[]) => entities.push(...items);

  for (const wall of building.walls) {
    if (!levels.has(wall.levelId)) throw new Error(`Wall ${wall.id} references unknown storey ${wall.levelId}`);
    if (![...wall.start, ...wall.end, wall.thickness, wall.height].every(Number.isFinite) ||
        wall.thickness <= 0 || wall.height <= 0 ||
        Math.hypot(wall.end[0] - wall.start[0], wall.end[1] - wall.start[1]) <= 1e-9) {
      throw new Error(`Wall ${wall.id} has invalid geometry or dimensions`);
    }
    push(lineEntity(`A-WALL-${layerToken(wall.levelId)}`, wall.start, wall.end, precision, tolerance));
  }

  for (const opening of building.openings) {
    const host = walls.get(opening.hostWallId);
    if (!host) throw new Error(`Opening ${opening.id} references missing host wall ${opening.hostWallId}`);
    const length = Math.hypot(host.end[0] - host.start[0], host.end[1] - host.start[1]);
    if (![opening.offset, opening.width, opening.sillHeight, opening.height].every(Number.isFinite) ||
        opening.offset < 0 || opening.width <= 0 || opening.offset + opening.width > length + 1e-7 ||
        opening.sillHeight < 0 || opening.height <= 0 || opening.sillHeight + opening.height > host.height + 1e-7) {
      throw new Error(`Opening ${opening.id} has invalid host-relative dimensions`);
    }
    const ux = (host.end[0] - host.start[0]) / length;
    const uz = (host.end[1] - host.start[1]) / length;
    const start: [number, number] = [host.start[0] + ux * opening.offset, host.start[1] + uz * opening.offset];
    const end: [number, number] = [host.start[0] + ux * (opening.offset + opening.width), host.start[1] + uz * (opening.offset + opening.width)];
    const kind = opening.kind === "door" ? "DOOR" : "WINDOW";
    push(lineEntity(`A-${kind}-${layerToken(host.levelId)}`, start, end, precision, tolerance));
  }

  for (const room of building.rooms) {
    if (!levels.has(room.levelId)) throw new Error(`Room ${room.id} references unknown storey ${room.levelId}`);
    const regions = regionList(room);
    if (regions.length === 0) throw new Error(`Room ${room.id} has no exportable boundary`);
    for (const region of regions) {
      push(polylineEntity("A-ROOM", region.outer, precision, tolerance));
      for (const hole of region.holes) push(polylineEntity("A-ROOM", hole, precision, tolerance));
    }
  }

  for (const level of building.levels) {
    for (const region of level.floorRegions ?? []) {
      push(polylineEntity("A-FLOOR-BOUNDARY", region.outer, precision, tolerance));
      for (const hole of region.holes) push(polylineEntity("A-FLOOR-BOUNDARY", hole, precision, tolerance));
    }
  }

  const systems = building.systems;
  if (systems) {
    for (const roof of systems.roofs ?? []) {
      if (!levels.has(roof.levelId)) throw new Error(`Roof ${roof.id} references unknown storey ${roof.levelId}`);
      const [x0, z0, x1, z1] = roof.bounds;
      if (![x0,z0,x1,z1,roof.riseM,roof.overhangM].every(Number.isFinite) || x1 <= x0 || z1 <= z0 || roof.overhangM < 0) {
        throw new Error(`Roof ${roof.id} has invalid footprint`);
      }
      const edge = roof.overhangM;
      push(polylineEntity("A-ROOF", [[x0-edge,z0-edge],[x1+edge,z0-edge],[x1+edge,z1+edge],[x0-edge,z1+edge]], precision, tolerance));
      if (roof.kind === "gable") {
        if (roof.ridgeDirection === "x") push(lineEntity("A-ROOF-RIDGE", [x0-edge,(z0+z1)/2], [x1+edge,(z0+z1)/2], precision, tolerance));
        else if (roof.ridgeDirection === "z") push(lineEntity("A-ROOF-RIDGE", [(x0+x1)/2,z0-edge], [(x0+x1)/2,z1+edge], precision, tolerance));
        else throw new Error(`Roof ${roof.id} has an invalid ridge direction`);
      }
    }
    for (const ceiling of systems.ceilings ?? []) {
      if (!levels.has(ceiling.levelId)) throw new Error(`Ceiling ${ceiling.id} references unknown storey ${ceiling.levelId}`);
      for (const region of ceiling.regions) {
        push(polylineEntity("A-CEILING", region.outer, precision, tolerance));
        for (const hole of region.holes) push(polylineEntity("A-CEILING", hole, precision, tolerance));
      }
    }
    for (const component of systems.mepComponents ?? []) {
      if (!levels.has(component.levelId)) throw new Error(`MEP component ${component.id} references unknown storey ${component.levelId}`);
      const layer = `MEP-${layerToken(component.discipline)}-${layerToken(component.levelId)}`;
      for (const segment of component.route ?? []) push(lineEntity3D(layer, segment.start, segment.end, precision, tolerance));
    }
  }

  const structural = building.structural;
  if (structural) {
    for (const column of structural.columns) push(polylineEntity("S-COLUMN", rectanglePoints(column.center, column.width, column.depth, column.rotationDegrees), precision, tolerance));
    for (const beam of structural.beams) push(lineEntity("S-BEAM", beam.start, beam.end, precision, tolerance));
    for (const foundation of structural.foundations) push(polylineEntity("S-FOUNDATION", rectanglePoints(foundation.center, foundation.width, foundation.depth, foundation.rotationDegrees), precision, tolerance));
  }

  const header = [
    "0", "SECTION", "2", "HEADER",
    "9", "$ACADVER", "1", "AC1015",
    "9", "$INSUNITS", "70", "6",
    "9", "$MEASUREMENT", "70", "1",
    "9", "$LUNITS", "70", "2",
    "0", "ENDSEC",
  ];
  const layers = [...layerNames].sort();
  const tables = ["0", "SECTION", "2", "TABLES", "0", "TABLE", "2", "LTYPE", "70", "1", "0", "LTYPE", "2", "CONTINUOUS", "70", "0", "3", "Solid line", "72", "65", "73", "0", "40", "0", "0", "ENDTAB", "0", "TABLE", "2", "LAYER", "70", String(layers.length)];
  for (const layer of layers) tables.push("0", "LAYER", "2", layer, "70", "0", "62", "7", "6", "CONTINUOUS");
  tables.push("0", "ENDTAB", "0", "ENDSEC");
  const provenance = [
    "999", "Spatial Home Studio deterministic plan export",
    "999", `Source building ID: ${safeToken(building.id)}`,
    "999", `Source building name: ${safeToken(building.name)}`,
    "999", "Coordinate units: metres; plan X/Z mapped to DXF X/Y",
    "999", `Coordinate precision: ${precision} decimal places; tolerance: ${tolerance} m`,
    "999", "Walls exported as centrelines; openings as host-baseline markers; roofs/ceilings as outlines; MEP routes as 3D lines; no BIM semantics or structural certification",
    "999", `Engineering status: ${ENGINEERING_STATUS}; not for construction`,
    "999", safeToken(ENGINEERING_DISCLAIMER),
    "999", safeToken(GEOMETRY_DISCLAIMER),
  ];
  return [...header, ...tables, "0", "SECTION", "2", "ENTITIES", ...provenance, ...entities, "0", "ENDSEC", "0", "EOF", ""].join("\n");
}
