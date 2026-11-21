import type { BuildingModel, RoomBoundaryRegion } from "./building";
import { calculateStructuralQuantitySchedule } from "./structural-model";

export type Vec2 = readonly [number, number];
export type Vec3 = readonly [number, number, number];
export type RoofKind = "gable" | "mono-pitch" | "flat";
export type FinishSurface = "wall" | "floor" | "ceiling";
export type MepDiscipline = "electrical" | "water-supply" | "drainage" | "hvac" | "fire";
export type MepComponentKind =
  | "distribution-board" | "light" | "socket" | "switch" | "cable"
  | "pump" | "tank" | "valve" | "pipe" | "drain" | "fixture"
  | "air-handler" | "duct" | "diffuser" | "exhaust-fan"
  | "detector" | "alarm" | "sprinkler" | "fire-hose" | "extinguisher";

export interface RoofAssembly {
  id: string;
  levelId: string;
  kind: RoofKind;
  /** Rectangular plan footprint, metres. */
  bounds: readonly [number, number, number, number];
  /** Ridge direction for gable roofs: "x" means ridge parallel to X. */
  ridgeDirection?: "x" | "z";
  /** Rise from eaves to ridge for gable, or high-to-low rise for mono-pitch, metres. */
  riseM: number;
  /** Absolute bottom/eaves elevation in model metres; omitted means level elevation + floor-to-floor height. */
  baseElevationM?: number;
  /** Overhang on each plan edge, metres. */
  overhangM: number;
  materialId?: string;
}
export interface CeilingAssembly {
  id: string;
  levelId: string;
  /** Horizontal ceiling plan region, square metres derived from polygon rings. */
  regions: readonly RoomBoundaryRegion[];
  elevationM: number;
  materialId?: string;
}
export interface FinishAssignment {
  id: string;
  levelId: string;
  surface: FinishSurface;
  /** Optional room ID; if absent, explicit area is required. */
  roomId?: string;
  /** Explicit measured area in m² when not room-derived. */
  areaM2?: number;
  materialId: string;
  coats?: number;
  wasteFactor?: number;
}
export interface FinishMaterial {
  id: string;
  name: string;
  unit: "m2" | "m3" | "kg" | "each" | "m";
  coveragePerUnit: number;
  source?: string;
}
export interface MepRouteSegment {
  start: Vec3;
  end: Vec3;
}
export interface MepComponent {
  id: string;
  discipline: MepDiscipline;
  kind: MepComponentKind;
  levelId: string;
  name: string;
  /** Coordinates are model metres; routing is a geometric quantity, not a code check. */
  route?: readonly MepRouteSegment[];
  /** Optional equipment insertion point in native viewer coordinates [X, elevation, plan-Z], metres. */
  position?: Vec3;
  quantity?: number;
  unit?: "each" | "m" | "m2" | "m3";
  /** Electrical nameplate metadata; not a load calculation or protection design. */
  electrical?: { voltageV?: number; powerW?: number; currentA?: number; phases?: 1 | 3 };
  /** Fluid metadata; not hydraulic sizing or pressure-loss verification. */
  fluid?: { nominalDiameterMm?: number; flowM3PerS?: number; pressurePa?: number };
  /** HVAC metadata; not a ventilation or thermal-load calculation. */
  air?: { flowM3PerS?: number; pressurePa?: number };
  /** Fire-system metadata; not a fire strategy or statutory compliance result. */
  fire?: { classification?: string; coverageAreaM2?: number };
}
export interface SlabAssembly {
  id: string;
  levelId: string;
  /** Axis-aligned rectangular slab footprint in plan metres. */
  bounds: readonly [number, number, number, number];
  /** Bottom-face elevation in model metres. */
  elevationM: number;
  thicknessM: number;
  materialId?: string;
}
export interface ExcavationAssembly {
  id: string;
  levelId: string;
  /** Explicit surveyed bottom plan bounds in metres, before optional working-space and side-slope allowances. */
  bounds: readonly [number, number, number, number];
  topElevationM: number;
  bottomElevationM: number;
  /** Optional horizontal working-space allowance on each side, metres. */
  workingSpaceM?: number;
  /** Optional side batter ratio: horizontal expansion per 1 m vertical depth. Zero means vertical sides. */
  sideSlopeHorizontalToVertical?: number;
  /** Existing model elements whose excavation the measured prism serves. */
  sourceElementIds: readonly string[];
}
export interface ConstructionTakeoff {
  id: string;
  category: "reinforcement" | "formwork" | "earthwork";
  item: string;
  unit: "m" | "m2" | "m3" | "each" | "kg";
  /** Explicitly measured/user-supplied quantity; never inferred from an incomplete design. */
  quantity: number;
  basis: string;
  sourceElementIds: readonly string[];
  sourceReference: string;
}
/** One explicit bar-bending-schedule row. No bar count, length, bend allowance or steel density is inferred. */
export interface ReinforcementBarSchedule {
  id: string;
  sourceElementId: string;
  barMark: string;
  diameterMm: number;
  /** Straight/cut length before the separately authored bend allowance, metres per bar. */
  straightLengthM: number;
  bendCount: number;
  /** Total additional length for all bends in one bar, metres; explicitly supplied from the BBS. */
  bendAllowanceM: number;
  quantity: number;
  /** Explicit mass per metre from the adopted bar schedule/material specification (kg/m). */
  massPerMkg: number;
  sourceReference: string;
}
export interface BuildingSystemsModel {
  slabs?: readonly SlabAssembly[];
  reinforcementBarSchedules?: readonly ReinforcementBarSchedule[];
  constructionTakeoffs?: readonly ConstructionTakeoff[];
  excavations?: readonly ExcavationAssembly[];
  roofs?: readonly RoofAssembly[];
  ceilings?: readonly CeilingAssembly[];
  finishMaterials?: readonly FinishMaterial[];
  finishes?: readonly FinishAssignment[];
  mepComponents?: readonly MepComponent[];
}
export interface BuildingSystemIssue {
  code: string;
  elementId: string;
  message: string;
}
export interface BuildingQuantityRow {
  id: string;
  discipline: "architecture" | "structural" | "finishes" | "mep";
  item: string;
  unit: "m" | "m2" | "m3" | "each" | "kg";
  quantity: number;
  basis: string;
  sourceElementIds: readonly string[];
  materialId?: string;
}
export interface BoqRate {
  itemId: string;
  currency: "INR";
  ratePerUnit: number;
  sourceName: string;
  sourceReference: string;
  observedOn: string;
}
export interface BoqLine extends BuildingQuantityRow {
  ratePerUnit: number | null;
  amount: number | null;
  rateSource: string | null;
}
export interface BuildingBoq {
  currency: "INR";
  lines: readonly BoqLine[];
  pricedSubtotal: number;
  unpricedLineCount: number;
  exclusions: readonly string[];
}

const EPS = 1e-9;
const finitePositive = (n: number) => Number.isFinite(n) && n > 0;
const finiteNonNegative = (n: number) => Number.isFinite(n) && n >= 0;
const areaOfRing = (ring: readonly Vec2[]) => {
  let twice = 0;
  for (let i = 0; i < ring.length; i++) {
    const a = ring[i], b = ring[(i + 1) % ring.length];
    twice += a[0] * b[1] - b[0] * a[1];
  }
  return Math.abs(twice) / 2;
};
export function polygonRegionArea(region: RoomBoundaryRegion): number {
  return Math.max(0, areaOfRing(region.outer) - region.holes.reduce((sum, hole) => sum + areaOfRing(hole), 0));
}
export function roomFloorArea(building: BuildingModel, roomId: string): number {
  const room = building.rooms.find(item => item.id === roomId);
  if (!room) throw new Error(`Unknown room ${roomId}`);
  if (room.regions?.length) return room.regions.reduce((sum, region) => sum + polygonRegionArea(region), 0);
  if (room.boundary?.length) return areaOfRing(room.boundary);
  if (room.bounds) return Math.max(0, room.bounds[2] - room.bounds[0]) * Math.max(0, room.bounds[3] - room.bounds[1]);
  throw new Error(`Room ${roomId} has no measurable floor boundary`);
}
export function roofSurfaceArea(roof: RoofAssembly): number {
  const [x0, z0, x1, z1] = roof.bounds;
  const width = x1 - x0 + 2 * roof.overhangM;
  const depth = z1 - z0 + 2 * roof.overhangM;
  if (!finitePositive(width) || !finitePositive(depth)) throw new Error(`Roof ${roof.id} has invalid footprint`);
  if (roof.kind === "flat") return width * depth;
  if (roof.kind === "mono-pitch") return Math.hypot(depth, roof.riseM) * width;
  const ridgeAlongX = roof.ridgeDirection === "x";
  const run = (ridgeAlongX ? depth : width) / 2;
  const ridgeLength = ridgeAlongX ? width : depth;
  return 2 * ridgeLength * Math.hypot(run, roof.riseM);
}
export function validateBuildingSystems(building: BuildingModel, systems: BuildingSystemsModel): BuildingSystemIssue[] {
  const issues: BuildingSystemIssue[] = [];
  const levels = new Set(building.levels.map(level => level.id));
  const roomById = new Map(building.rooms.map(room => [room.id, room]));
  const rooms = new Set(roomById.keys());
  const materials = new Map((systems.finishMaterials ?? []).map(material => [material.id, material]));
  const ids = new Set<string>();
  const register = (id: string) => {
    if (!id.trim() || ids.has(id)) issues.push({ code: "DUPLICATE_OR_EMPTY_ID", elementId: id, message: "System element IDs must be non-empty and unique." });
    ids.add(id);
  };
  for (const slab of systems.slabs ?? []) {
    register(slab.id);
    const [x0,z0,x1,z1]=slab.bounds;
    if(!levels.has(slab.levelId)||![x0,z0,x1,z1,slab.elevationM,slab.thicknessM].every(Number.isFinite)||x1<=x0||z1<=z0||slab.thicknessM<=0) {
      issues.push({code:"INVALID_SLAB_GEOMETRY",elementId:slab.id,message:"Slab requires a valid level, ordered rectangular bounds, finite elevation and positive thickness."});
    }
  }
  const knownSourceIds=new Set<string>([
    ...building.levels.map(x=>x.id),...building.walls.map(x=>x.id),...building.openings.map(x=>x.id),
    ...building.rooms.map(x=>x.id),...building.stairs.map(x=>x.id),
    ...(building.structural?[...building.structural.columns,...building.structural.beams,...building.structural.foundations].map(x=>x.id):[]),
    ...(systems.slabs??[]).map(x=>x.id),...(systems.roofs??[]).map(x=>x.id),...(systems.ceilings??[]).map(x=>x.id),
    ...(systems.mepComponents??[]).map(x=>x.id),...(systems.finishes??[]).map(x=>x.id),
  ]);
  for(const excavation of systems.excavations??[]){
    register(excavation.id);
    const [x0,z0,x1,z1]=excavation.bounds;
    if(!levels.has(excavation.levelId)||![x0,z0,x1,z1,excavation.topElevationM,excavation.bottomElevationM].every(Number.isFinite)||
      x1<=x0||z1<=z0||excavation.topElevationM<=excavation.bottomElevationM||
      (excavation.workingSpaceM!==undefined&&!finiteNonNegative(excavation.workingSpaceM))||
      (excavation.sideSlopeHorizontalToVertical!==undefined&&!finiteNonNegative(excavation.sideSlopeHorizontalToVertical))||
      !Array.isArray(excavation.sourceElementIds)||excavation.sourceElementIds.length===0||
      excavation.sourceElementIds.some(id=>!knownSourceIds.has(id))||
      new Set(excavation.sourceElementIds).size!==excavation.sourceElementIds.length){
      issues.push({code:"INVALID_EXCAVATION_GEOMETRY",elementId:excavation.id,message:"Excavation requires a valid level, ordered plan bounds, positive explicit cut depth and unique existing source element IDs."});
    }
    knownSourceIds.add(excavation.id);
  }
  for (const bar of systems.reinforcementBarSchedules ?? []) {
    register(bar.id);
    if (!bar.barMark.trim() || !bar.sourceReference.trim() ||
      !knownSourceIds.has(bar.sourceElementId) ||
      !finitePositive(bar.diameterMm) || !finitePositive(bar.straightLengthM) ||
      !Number.isSafeInteger(bar.bendCount) || bar.bendCount < 0 ||
      !finiteNonNegative(bar.bendAllowanceM) ||
      !Number.isSafeInteger(bar.quantity) || bar.quantity < 1 ||
      !finitePositive(bar.massPerMkg)) {
      issues.push({ code: "INVALID_REINFORCEMENT_BAR_SCHEDULE", elementId: bar.id,
        message: "BBS row requires an existing source element, bar mark, positive diameter/straight length/mass per metre, whole positive count, explicit non-negative bend count/allowance and source reference." });
    }
    const totalLength = bar.quantity * (bar.straightLengthM + bar.bendAllowanceM);
    const totalMass = totalLength * bar.massPerMkg;
    if (!Number.isFinite(totalLength) || !Number.isFinite(totalMass)) {
      issues.push({ code: "REINFORCEMENT_QUANTITY_OVERFLOW", elementId: bar.id, message: "BBS length or mass exceeds the supported numeric range." });
    }
  }
  for(const takeoff of systems.constructionTakeoffs??[]){
    register(takeoff.id);
    if(!takeoff.item.trim()||!takeoff.basis.trim()||!takeoff.sourceReference.trim()||!finiteNonNegative(takeoff.quantity)||
      !["reinforcement","formwork","earthwork"].includes(takeoff.category)||!["m","m2","m3","each","kg"].includes(takeoff.unit)||
      !Array.isArray(takeoff.sourceElementIds)||takeoff.sourceElementIds.length===0||takeoff.sourceElementIds.some(id=>typeof id!=="string"||!knownSourceIds.has(id))||
      new Set(takeoff.sourceElementIds).size!==takeoff.sourceElementIds.length){
      issues.push({code:"INVALID_CONSTRUCTION_TAKEOFF",elementId:takeoff.id,message:"Construction takeoff requires a supported category/unit, finite quantity, explicit basis/reference and existing unique source element IDs."});
    }
  }
  for (const roof of systems.roofs ?? []) {
    register(roof.id);
    if (!levels.has(roof.levelId)) issues.push({ code: "UNKNOWN_LEVEL", elementId: roof.id, message: "Roof references an unknown level." });
    const [x0, z0, x1, z1] = roof.bounds;
    if (![x0, z0, x1, z1, roof.riseM, roof.overhangM, ...(roof.baseElevationM === undefined ? [] : [roof.baseElevationM])].every(Number.isFinite) || x1 <= x0 || z1 <= z0 || roof.riseM < 0 || roof.overhangM < 0) {
      issues.push({ code: "INVALID_ROOF_GEOMETRY", elementId: roof.id, message: "Roof bounds must be ordered and rise/overhang finite and non-negative." });
    }
    if (!["flat", "mono-pitch", "gable"].includes(roof.kind)) issues.push({ code: "INVALID_ROOF_KIND", elementId: roof.id, message: "Roof kind must be flat, mono-pitch or gable." });
    if (roof.kind === "gable" && !["x", "z"].includes(String(roof.ridgeDirection))) issues.push({ code: "MISSING_OR_INVALID_RIDGE_DIRECTION", elementId: roof.id, message: "Gable roof requires an explicit ridge direction of x or z." });
  }
  for (const ceiling of systems.ceilings ?? []) {
    register(ceiling.id);
    if (!levels.has(ceiling.levelId) || !Number.isFinite(ceiling.elevationM) || ceiling.regions.length === 0 ||
        ceiling.regions.some(region => !Number.isFinite(polygonRegionArea(region)) || polygonRegionArea(region) <= EPS)) {
      issues.push({ code: "INVALID_CEILING", elementId: ceiling.id, message: "Ceiling requires a valid level, finite elevation and positive polygon region area." });
    }
  }
  for (const material of systems.finishMaterials ?? []) {
    register(material.id);
    if (!material.name.trim() || !finitePositive(material.coveragePerUnit) || !["m2", "m3", "kg", "each", "m"].includes(material.unit)) issues.push({ code: "INVALID_FINISH_MATERIAL", elementId: material.id, message: "Finish material requires a name, supported quantity unit and positive coverage per unit." });
  }
  for (const finish of systems.finishes ?? []) {
    register(finish.id);
    if (!levels.has(finish.levelId) || !materials.has(finish.materialId)) issues.push({ code: "INVALID_FINISH_REFERENCE", elementId: finish.id, message: "Finish must reference an existing level and finish material." });
    if (finish.roomId && !rooms.has(finish.roomId)) issues.push({ code: "UNKNOWN_ROOM", elementId: finish.id, message: "Finish references an unknown room." });
    if (finish.roomId && roomById.get(finish.roomId)?.levelId !== finish.levelId) issues.push({ code: "FINISH_LEVEL_MISMATCH", elementId: finish.id, message: "Room-derived finish and room must belong to the same storey." });
    if (finish.roomId && finish.areaM2 !== undefined && finish.surface !== "wall") issues.push({ code: "AMBIGUOUS_FINISH_AREA", elementId: finish.id, message: "Specify either room-derived area or explicit area, not both." });
    if ((!finish.roomId || finish.surface === "wall") && !finitePositive(finish.areaM2 ?? 0)) issues.push({ code: "MISSING_FINISH_AREA", elementId: finish.id, message: "This finish requires a positive explicit measured area; wall area is never inferred from room floor area." });
    if (finish.coats !== undefined && (!Number.isSafeInteger(finish.coats) || finish.coats < 1)) issues.push({ code: "INVALID_FINISH_COATS", elementId: finish.id, message: "Finish coats must be a whole number." });
    if (finish.wasteFactor !== undefined && !finiteNonNegative(finish.wasteFactor)) issues.push({ code: "INVALID_FINISH_WASTE", elementId: finish.id, message: "Finish waste factor must be finite and non-negative." });
  }
  const allowed: Record<MepDiscipline, readonly MepComponentKind[]> = {
    electrical: ["distribution-board", "light", "socket", "switch", "cable"],
    "water-supply": ["pump", "tank", "valve", "pipe", "fixture"],
    drainage: ["pipe", "drain", "fixture"],
    hvac: ["air-handler", "duct", "diffuser", "exhaust-fan"],
    fire: ["detector", "alarm", "sprinkler", "fire-hose", "extinguisher"],
  };
  for (const component of systems.mepComponents ?? []) {
    register(component.id);
    const allowedKinds = allowed[component.discipline];
    if (!levels.has(component.levelId) || !component.name.trim() || !allowedKinds || !allowedKinds.includes(component.kind)) {
      issues.push({ code: "INVALID_MEP_COMPONENT", elementId: component.id, message: "MEP component has an invalid level, name or discipline/kind combination." });
    }
    if (component.position && (component.position.length !== 3 || !component.position.every(Number.isFinite))) issues.push({ code: "INVALID_MEP_POSITION", elementId: component.id, message: "MEP insertion position must contain three finite model-metre coordinates." });
    if (component.quantity !== undefined && !finiteNonNegative(component.quantity)) issues.push({ code: "INVALID_MEP_QUANTITY", elementId: component.id, message: "MEP quantity must be finite and non-negative." });
    if (component.unit !== undefined && !["each", "m", "m2", "m3"].includes(component.unit)) {
      issues.push({ code: "INVALID_MEP_UNIT", elementId: component.id, message: "MEP quantity unit must be each, m, m2 or m3." });
    }
    if (component.route) {
      const routedKinds = new Set<MepComponentKind>(["cable", "pipe", "duct", "drain"]);
      if (!routedKinds.has(component.kind) || component.route.length === 0) {
        issues.push({ code: "INVALID_MEP_ROUTE_KIND", elementId: component.id, message: "Only cable, pipe, duct and drain components may carry a non-empty route." });
      }
      let previousEnd: Vec3 | undefined;
      for (const segment of component.route) {
        const coordinates = [...segment.start, ...segment.end];
        if (!coordinates.every(Number.isFinite)) {
          issues.push({ code: "INVALID_MEP_ROUTE", elementId: component.id, message: "MEP route coordinates must be finite metres." });
          break;
        }
        const length = Math.hypot(segment.end[0] - segment.start[0], segment.end[1] - segment.start[1], segment.end[2] - segment.start[2]);
        if (!Number.isFinite(length) || length <= EPS) {
          issues.push({ code: "DEGENERATE_MEP_ROUTE_SEGMENT", elementId: component.id, message: "Every MEP route segment must have a finite, non-zero 3D length." });
          break;
        }
        if (previousEnd && Math.hypot(previousEnd[0] - segment.start[0], previousEnd[1] - segment.start[1], previousEnd[2] - segment.start[2]) > 1e-6) {
          issues.push({ code: "DISCONNECTED_MEP_ROUTE", elementId: component.id, message: "MEP route segments must form one continuous ordered path within 1 micrometre." });
          break;
        }
        previousEnd = segment.end;
      }
      if (component.unit !== undefined && component.unit !== "m") {
        issues.push({ code: "MEP_ROUTE_UNIT_MISMATCH", elementId: component.id, message: "Routed MEP components must use metres as their quantity unit." });
      }
    }
    for (const [group, values] of [["electrical", component.electrical], ["fluid", component.fluid], ["air", component.air], ["fire", component.fire]] as const) {
      if (values && Object.values(values).some(value => typeof value === "number" && (!Number.isFinite(value) || value < 0))) {
        issues.push({ code: "INVALID_MEP_METADATA", elementId: component.id, message: `${group} metadata values must be finite and non-negative.` });
      }
    }
    const metadataGroups = [
      { group: "electrical", values: component.electrical, allowed: component.discipline === "electrical" },
      { group: "fluid", values: component.fluid, allowed: component.discipline === "water-supply" || component.discipline === "drainage" },
      { group: "air", values: component.air, allowed: component.discipline === "hvac" },
      { group: "fire", values: component.fire, allowed: component.discipline === "fire" },
    ] as const;
    for (const metadata of metadataGroups) {
      if (metadata.values && !metadata.allowed) {
        issues.push({ code: "MEP_METADATA_DISCIPLINE_MISMATCH", elementId: component.id, message: `${metadata.group} metadata is only valid for its matching MEP discipline.` });
      }
    }
    const positiveFields: readonly [string, number | undefined][] = [
      ["electrical.voltageV", component.electrical?.voltageV],
      ["electrical.powerW", component.electrical?.powerW],
      ["electrical.currentA", component.electrical?.currentA],
      ["fluid.nominalDiameterMm", component.fluid?.nominalDiameterMm],
      ["fluid.flowM3PerS", component.fluid?.flowM3PerS],
      ["air.flowM3PerS", component.air?.flowM3PerS],
      ["fire.coverageAreaM2", component.fire?.coverageAreaM2],
    ];
    for (const [field, value] of positiveFields) {
      if (value !== undefined && !finitePositive(value)) {
        issues.push({ code: "INVALID_MEP_PHYSICAL_VALUE", elementId: component.id, message: `${field} must be finite and greater than zero when supplied.` });
      }
    }
    if (component.electrical?.phases !== undefined && component.electrical.phases !== 1 && component.electrical.phases !== 3) {
      issues.push({ code: "INVALID_MEP_PHASE_COUNT", elementId: component.id, message: "Electrical phase count must be 1 or 3." });
    }
    if (component.quantity !== undefined && component.unit === undefined) {
      issues.push({ code: "MISSING_MEP_QUANTITY_UNIT", elementId: component.id, message: "An explicit MEP quantity must declare its unit." });
    }
    if (component.fire?.classification !== undefined && !component.fire.classification.trim()) {
      issues.push({ code: "INVALID_FIRE_CLASSIFICATION", elementId: component.id, message: "Fire classification cannot be blank when supplied." });
    }
  }
  return issues;
}
export function calculateBuildingQuantities(building: BuildingModel, systems: BuildingSystemsModel = building.systems ?? {}): BuildingQuantityRow[] {
  const issues = validateBuildingSystems(building, systems);
  if (issues.length) throw new Error(`Cannot calculate quantities: ${issues.map(issue => issue.code + ":" + issue.elementId).join(", ")}`);
  const rows: BuildingQuantityRow[] = [];
  const openingsByWall = new Map<string, number>();
  for (const opening of building.openings) openingsByWall.set(opening.hostWallId, (openingsByWall.get(opening.hostWallId) ?? 0) + opening.width * opening.height);
  for (const wall of building.walls) {
    const length = Math.hypot(wall.end[0] - wall.start[0], wall.end[1] - wall.start[1]);
    const grossArea = length * wall.height;
    const netArea = Math.max(0, grossArea - Math.min(grossArea, openingsByWall.get(wall.id) ?? 0));
    rows.push({ id: `wall-area:${wall.id}`, discipline: "architecture", item: wall.role === "external" ? "External wall area" : "Internal wall area", unit: "m2", quantity: netArea, basis: "wall centreline length × height minus hosted opening areas; no junction deduction", sourceElementIds: [wall.id, ...building.openings.filter(o => o.hostWallId === wall.id).map(o => o.id)] });
    rows.push({ id: `wall-volume:${wall.id}`, discipline: "architecture", item: "Wall gross prism volume", unit: "m3", quantity: length * wall.height * wall.thickness, basis: "wall centreline length × height × thickness; openings not deducted", sourceElementIds: [wall.id] });
    rows.push({ id: `wall-length:${wall.id}`, discipline: "architecture", item: wall.role === "external" ? "External wall centreline length" : "Internal wall centreline length", unit: "m", quantity: length, basis: "plan centreline Euclidean length; no junction adjustment", sourceElementIds: [wall.id] });
    const openingArea = building.openings.filter(opening => opening.hostWallId === wall.id).reduce((sum, opening) => sum + opening.width * opening.height, 0);
    rows.push({ id: `wall-net-volume:${wall.id}`, discipline: "architecture", item: "Wall net prism volume after hosted openings", unit: "m3", quantity: Math.max(0, length * wall.height - Math.min(length * wall.height, openingArea)) * wall.thickness, basis: "gross wall prism less rectangular hosted opening area × wall thickness; no junction or reveal deductions", sourceElementIds: [wall.id, ...building.openings.filter(opening => opening.hostWallId === wall.id).map(opening => opening.id)] });
    rows.push({ id: `formwork-wall-faces:${wall.id}`, discipline: "structural", item: "Wall two-face formwork area", unit: "m2", quantity: netArea * 2, basis: "two wall faces × net wall area after hosted rectangular openings; excludes reveals, returns, junctions and temporary works", sourceElementIds: [wall.id, ...building.openings.filter(opening => opening.hostWallId === wall.id).map(opening => opening.id)] });
    for (const opening of building.openings.filter(item => item.hostWallId === wall.id)) {
      rows.push({
        id: `formwork-wall-opening-reveal:${opening.id}`, discipline: "structural",
        item: "Wall opening reveal formwork area", unit: "m2",
        quantity: (2 * opening.height + opening.width) * wall.thickness,
        basis: "two jambs + head reveal contact area = (2 × opening height + opening width) × host wall thickness; sill face excluded",
        sourceElementIds: [wall.id, opening.id],
      });
    }
  }
  for (const room of building.rooms) {
    const area = roomFloorArea(building, room.id);
    rows.push({ id: `room-floor:${room.id}`, discipline: "architecture", item: "Room floor finish area", unit: "m2", quantity: area, basis: "polygon area less explicit holes; no skirting, thresholds or slope allowance", sourceElementIds: [room.id] });
  }

  for (const opening of building.openings) {
    rows.push({ id: `opening-count:${opening.id}`, discipline: "architecture", item: `${opening.kind} opening count`, unit: "each", quantity: 1, basis: "one validated hosted opening instance", sourceElementIds: [opening.id, opening.hostWallId] });
    rows.push({ id: `opening-area:${opening.id}`, discipline: "architecture", item: `${opening.kind} opening area`, unit: "m2", quantity: opening.width * opening.height, basis: "hosted opening width × height; no reveal or frame allowance", sourceElementIds: [opening.id, opening.hostWallId] });
    rows.push({ id: `opening-perimeter:${opening.id}`, discipline: "architecture", item: `${opening.kind} opening perimeter`, unit: "m", quantity: 2 * (opening.width + opening.height), basis: "rectangular clear opening perimeter; excludes frame, jamb profile and installation allowance", sourceElementIds: [opening.id, opening.hostWallId] });
  }
  for (const stair of building.stairs) {
    const flightCount = stair.flights?.length ?? 1;
    const risers = stair.flights?.reduce((sum, flight) => sum + flight.riserCount, 0) ?? stair.riserCount;
    const [minX, minZ, maxX, maxZ] = stair.openingBounds;
    rows.push({ id: `stair-count:${stair.id}`, discipline: "architecture", item: "Stair connection count", unit: "each", quantity: 1, basis: `${flightCount} flight(s), ${risers} authored risers; no structural design`, sourceElementIds: [stair.id] });
    rows.push({ id: `stair-opening:${stair.id}`, discipline: "architecture", item: "Stair floor opening area", unit: "m2", quantity: Math.max(0, maxX - minX) * Math.max(0, maxZ - minZ), basis: "axis-aligned stair opening bounds area", sourceElementIds: [stair.id] });
    rows.push({ id: `stair-risers:${stair.id}`, discipline: "architecture", item: "Stair riser count", unit: "each", quantity: risers, basis: "sum of explicitly authored flight riser counts; not a code-compliance check", sourceElementIds: [stair.id] });
    rows.push({ id: `stair-flights:${stair.id}`, discipline: "architecture", item: "Stair flight count", unit: "each", quantity: flightCount, basis: "explicit authored flight records; landing count excluded", sourceElementIds: [stair.id] });
  }
  if (building.structural) {
    const structural = calculateStructuralQuantitySchedule(building.structural, building.levels);
    for (const row of structural.rows) {
      rows.push({ id: `structural-volume:${row.elementId}`, discipline: "structural", item: `Structural ${row.kind} geometric volume`, unit: "m3", quantity: row.volume, basis: "deterministic primitive prism volume; no junction/opening deductions", sourceElementIds: [row.elementId], ...(row.materialId ? { materialId: row.materialId } : {}) });
      if (row.massKg !== null) rows.push({ id: `structural-mass:${row.elementId}`, discipline: "structural", item: `Structural ${row.kind} density-derived mass`, unit: "kg", quantity: row.massKg, basis: "geometric volume × explicitly assigned material density", sourceElementIds: [row.elementId], ...(row.materialId ? { materialId: row.materialId } : {}) });
    }
    for(const column of building.structural.columns){
      const area=2*(column.width+column.depth)*column.height;
      rows.push({id:`formwork-column:${column.id}`,discipline:"structural",item:"Column side formwork area",unit:"m2",quantity:area,basis:"rectangular prism perimeter × height; all four sides assumed shuttered, base/top excluded",sourceElementIds:[column.id]});
    }
    for(const beam of building.structural.beams){
      const length=Math.hypot(beam.end[0]-beam.start[0],beam.end[1]-beam.start[1]);
      if (Math.abs(beam.localAxisRollRadians ?? 0) <= EPS) {
        const area=length*(2*beam.depth+beam.width);
        rows.push({id:`formwork-beam:${beam.id}`,discipline:"structural",item:"Beam three-face formwork area",unit:"m2",quantity:area,basis:"unrolled rectangular prism length × (two vertical sides + soffit width); top face excluded; rolled sections require explicit measured takeoff",sourceElementIds:[beam.id]});
      }
    }
  }
  for(const slab of systems.slabs??[]){
    const [x0,z0,x1,z1]=slab.bounds,area=(x1-x0)*(z1-z0),volume=area*slab.thicknessM;
    if(!Number.isFinite(area)||!Number.isFinite(volume))throw new Error(`Slab quantity overflows for ${slab.id}`);
    rows.push({id:`slab-area:${slab.id}`,discipline:"structural",item:"Slab plan area",unit:"m2",quantity:area,basis:"rectangular plan footprint; no openings, edge rebates or slope allowance",sourceElementIds:[slab.id],...(slab.materialId?{materialId:slab.materialId}:{})});
    rows.push({id:`slab-volume:${slab.id}`,discipline:"structural",item:"Slab geometric concrete volume",unit:"m3",quantity:volume,basis:"rectangular plan area × authored slab thickness; no openings, beams, drops or waste deduction",sourceElementIds:[slab.id],...(slab.materialId?{materialId:slab.materialId}:{})});
    const perimeter=2*((x1-x0)+(z1-z0));
    rows.push({id:`formwork-slab-soffit:${slab.id}`,discipline:"structural",item:"Slab soffit formwork area",unit:"m2",quantity:area,basis:"rectangular slab plan area; assumes full soffit shuttering, no openings deducted",sourceElementIds:[slab.id]});
    rows.push({id:`formwork-slab-edge:${slab.id}`,discipline:"structural",item:"Slab edge formwork area",unit:"m2",quantity:perimeter*slab.thicknessM,basis:"rectangular perimeter × slab thickness; all exposed edges assumed shuttered",sourceElementIds:[slab.id]});
  }
  if(building.structural) for(const foundation of building.structural.foundations){
    const area=foundation.width*foundation.depth;
    if(!Number.isFinite(area))throw new Error(`Foundation quantity overflows for ${foundation.id}`);
    rows.push({id:`foundation-footprint:${foundation.id}`,discipline:"structural",item:"Foundation plan footprint area",unit:"m2",quantity:area,basis:"authored rectangular foundation dimensions; not an excavation or bearing-area design",sourceElementIds:[foundation.id],...(foundation.materialId?{materialId:foundation.materialId}:{})});
    rows.push({id:`foundation-perimeter:${foundation.id}`,discipline:"structural",item:"Foundation plan perimeter",unit:"m",quantity:2*(foundation.width+foundation.depth),basis:"rectangular plan perimeter; not a formwork takeoff",sourceElementIds:[foundation.id]});
    const volume=area*foundation.thickness;
    if(!Number.isFinite(volume))throw new Error(`Foundation volume overflows for ${foundation.id}`);
    rows.push({id:`foundation-volume:${foundation.id}`,discipline:"structural",item:"Foundation geometric volume",unit:"m3",quantity:volume,basis:"authored rectangular plan area × foundation thickness; excludes blinding, pedestals, steps, reinforcement, excavation and waste",sourceElementIds:[foundation.id],...(foundation.materialId?{materialId:foundation.materialId}:{})});
    rows.push({id:`formwork-foundation-sides:${foundation.id}`,discipline:"structural",item:"Foundation side formwork area",unit:"m2",quantity:2*(foundation.width+foundation.depth)*foundation.thickness,basis:"rectangular footing perimeter × thickness; top/bottom contact faces excluded",sourceElementIds:[foundation.id]});
  }
  for(const excavation of systems.excavations??[]){
    const [x0,z0,x1,z1]=excavation.bounds;
    const depth=excavation.topElevationM-excavation.bottomElevationM;
    const workingSpace=excavation.workingSpaceM??0;
    const sideSlope=excavation.sideSlopeHorizontalToVertical??0;
    const bottomWidth=(x1-x0)+2*workingSpace, bottomDepth=(z1-z0)+2*workingSpace;
    const topWidth=bottomWidth+2*sideSlope*depth, topDepth=bottomDepth+2*sideSlope*depth;
    const middleWidth=(bottomWidth+topWidth)/2, middleDepth=(bottomDepth+topDepth)/2;
    const bottomArea=bottomWidth*bottomDepth, middleArea=middleWidth*middleDepth, topArea=topWidth*topDepth;
    const volume=depth*(bottomArea+4*middleArea+topArea)/6;
    if(!Number.isFinite(volume))throw new Error("Excavation quantity overflows for "+excavation.id);
    rows.push({id:"earthwork-excavation:"+excavation.id,discipline:"architecture",item:"Excavation volume with explicit working space and side batter",unit:"m3",quantity:volume,basis:`bottom surveyed bounds × cut depth; working space ${workingSpace} m per side; side slope ${sideSlope}H:1V; linear side batter integrated by prismoidal formula; no shoring, swell or disposal allowance`,sourceElementIds:[excavation.id,...excavation.sourceElementIds]});
  }
  for (const bar of systems.reinforcementBarSchedules ?? []) {
    const totalLength = bar.quantity * (bar.straightLengthM + bar.bendAllowanceM);
    const totalMass = totalLength * bar.massPerMkg;
    const basis = `BBS ${bar.barMark}: ${bar.quantity} bars × (${bar.straightLengthM} m straight + ${bar.bendAllowanceM} m explicit bend allowance/bar); Ø${bar.diameterMm} mm; ${bar.bendCount} bends/bar; explicit mass ${bar.massPerMkg} kg/m; source ${bar.sourceReference}`;
    rows.push({ id: `rebar-length:${bar.id}`, discipline: "structural", item: `Reinforcement cut length — ${bar.barMark}`, unit: "m", quantity: totalLength, basis, sourceElementIds: [bar.sourceElementId, bar.id] });
    rows.push({ id: `rebar-count:${bar.id}`, discipline: "structural", item: `Reinforcement bar count — ${bar.barMark}`, unit: "each", quantity: bar.quantity, basis, sourceElementIds: [bar.sourceElementId, bar.id] });
    rows.push({ id: `rebar-weight:${bar.id}`, discipline: "structural", item: `Reinforcement mass — ${bar.barMark} Ø${bar.diameterMm} mm`, unit: "kg", quantity: totalMass, basis, sourceElementIds: [bar.sourceElementId, bar.id] });
  }
  for(const takeoff of systems.constructionTakeoffs??[]){
    rows.push({id:`construction:${takeoff.id}`,discipline:takeoff.category==="earthwork"?"architecture":"structural",item:takeoff.item,unit:takeoff.unit,quantity:takeoff.quantity,basis:takeoff.basis+"; user-supplied measured takeoff; source "+takeoff.sourceReference,sourceElementIds:takeoff.sourceElementIds});
  }
  for (const roof of systems.roofs ?? []) {
    const [x0, z0, x1, z1] = roof.bounds;
    const planWidth = x1 - x0 + 2 * roof.overhangM;
    const planDepth = z1 - z0 + 2 * roof.overhangM;
    rows.push({ id: `roof:${roof.id}`, discipline: "architecture", item: `Roof surface area (${roof.kind})`, unit: "m2", quantity: roofSurfaceArea(roof), basis: "parametric sloped surface with plan overhang; no laps, valleys, hips or waste", sourceElementIds: [roof.id], ...(roof.materialId ? { materialId: roof.materialId } : {}) });
    rows.push({ id: `roof-plan:${roof.id}`, discipline: "architecture", item: "Roof projected plan area", unit: "m2", quantity: planWidth * planDepth, basis: "axis-aligned roof footprint including plan overhang; horizontal projection", sourceElementIds: [roof.id] });
    rows.push({ id: `roof-perimeter:${roof.id}`, discipline: "architecture", item: "Roof plan perimeter", unit: "m", quantity: 2 * (planWidth + planDepth), basis: "rectangular plan footprint including overhang; not an eaves/ridge flashing takeoff", sourceElementIds: [roof.id] });
  }
  for (const ceiling of systems.ceilings ?? []) rows.push({ id: `ceiling:${ceiling.id}`, discipline: "architecture", item: "Ceiling plan area", unit: "m2", quantity: ceiling.regions.reduce((sum, region) => sum + polygonRegionArea(region), 0), basis: "horizontal ceiling polygon area less holes", sourceElementIds: [ceiling.id], ...(ceiling.materialId ? { materialId: ceiling.materialId } : {}) });
  const materialById = new Map((systems.finishMaterials ?? []).map(material => [material.id, material]));
  for (const finish of systems.finishes ?? []) {
    const material = materialById.get(finish.materialId)!;
    const area = finish.surface !== "wall" && finish.roomId ? roomFloorArea(building, finish.roomId) : finish.areaM2!;
    const coats = finish.surface === "wall" ? (finish.coats ?? 1) : 1;
    const waste = 1 + (finish.wasteFactor ?? 0);
    const consumption = area * coats * waste / material.coveragePerUnit;
    rows.push({ id: `finish:${finish.id}`, discipline: "finishes", item: `${finish.surface} finish — ${material.name}`, unit: material.unit, quantity: consumption, basis: `area × coats × (1 + waste) ÷ coverage; coverage ${material.coveragePerUnit} m²/unit`, sourceElementIds: [finish.id, ...(finish.roomId ? [finish.roomId] : [])], materialId: finish.materialId });
  }
  for (const component of systems.mepComponents ?? []) {
    const routeLength = component.route?.reduce((sum, segment) => sum + Math.hypot(segment.end[0] - segment.start[0], segment.end[1] - segment.start[1], segment.end[2] - segment.start[2]), 0) ?? 0;
    const unit = component.unit ?? (component.route?.length ? "m" : "each");
    const quantity = component.quantity ?? (unit === "m" ? routeLength : 1);
    if (!Number.isFinite(routeLength) || !finiteNonNegative(quantity)) throw new Error(`MEP quantity overflows or is invalid for ${component.id}`);
    rows.push({ id: `mep:${component.id}`, discipline: "mep", item: `${component.discipline}: ${component.name}`, unit, quantity, basis: component.quantity !== undefined ? "explicit authored quantity" : component.route?.length ? "3D polyline segment length" : "one component", sourceElementIds: [component.id] });
  }
  return rows;
}
export function buildBoq(rows: readonly BuildingQuantityRow[], rates: readonly BoqRate[]): BuildingBoq {
  const rowIds = new Set<string>();
  for (const row of rows) {
    if (!row.id.trim() || rowIds.has(row.id) || !row.item.trim() || !row.basis.trim() ||
        !finiteNonNegative(row.quantity) ||
        !["architecture", "structural", "finishes", "mep"].includes(row.discipline) ||
        !["m", "m2", "m3", "each", "kg"].includes(row.unit) ||
        !Array.isArray(row.sourceElementIds) || row.sourceElementIds.length === 0 ||
        row.sourceElementIds.some(id => typeof id !== "string" || !id.trim()) ||
        new Set(row.sourceElementIds).size !== row.sourceElementIds.length) {
      throw new Error(`Invalid or duplicate BOQ quantity row ${row.id || "(empty ID)"}`);
    }
    rowIds.add(row.id);
  }
  const rateMap = new Map<string, BoqRate>();
  for (const rate of rates) {
    if (!rate.itemId || !finiteNonNegative(rate.ratePerUnit) || !rate.sourceName.trim() || !rate.sourceReference.trim() ||
        !/^\d{4}-\d{2}-\d{2}$/.test(rate.observedOn) ||
        Number.isNaN(Date.parse(rate.observedOn)) ||
        new Date(`${rate.observedOn}T00:00:00Z`).toISOString().slice(0, 10) !== rate.observedOn) {
      throw new Error(`Invalid sourced BOQ rate for ${rate.itemId || "(empty item)"}`);
    }
    if (rateMap.has(rate.itemId)) throw new Error(`Duplicate BOQ rate for ${rate.itemId}`);
    rateMap.set(rate.itemId, rate);
  }
  for (const itemId of rateMap.keys()) {
    if (!rowIds.has(itemId)) throw new Error(`BOQ rate references unknown quantity row ${itemId}`);
  }
  const lines = rows.map(row => {
    const rate = rateMap.get(row.id);
    if (rate && !Number.isFinite(row.quantity * rate.ratePerUnit)) throw new Error(`BOQ line amount overflows for ${row.id}`);
    const amount = rate ? row.quantity * rate.ratePerUnit : null;
    return { ...row, ratePerUnit: rate?.ratePerUnit ?? null, amount, rateSource: rate ? `${rate.sourceName} — ${rate.sourceReference} (${rate.observedOn})` : null };
  });
  const pricedSubtotal = lines.reduce((sum, line) => sum + (line.amount ?? 0), 0);
  if (!Number.isFinite(pricedSubtotal)) throw new Error("BOQ priced subtotal overflows the supported numeric range");
  return {
    currency: "INR",
    lines,
    pricedSubtotal,
    unpricedLineCount: lines.filter(line => line.amount === null).length,
    exclusions: ["No statutory measurement standard is assumed", "No labor, plant, taxes, escalation or contractor overhead unless separately priced", "Reinforcement, excavation, formwork, junction deductions and waste are included only where explicitly measured and source-referenced", "No MEP sizing, code compliance, structural design or fire strategy is implied"],
  };
}
