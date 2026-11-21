import type { BuildingModel, Level, Wall, StairConnection, StairFlight } from "./building";
import type { StructuralModel, StructuralColumn, StructuralBeam, StructuralFoundation } from "./structural-model";
import type { BuildingSystemsModel, RoofAssembly, SlabAssembly } from "./building-systems";

interface StepEntity { type: string; args: string[] }
function splitArgs(input: string): string[] {
  const result: string[] = [];
  let depth = 0, quoted = false, current = "";
  for (let i = 0; i < input.length; i++) {
    const ch = input[i];
    if (ch === "'") {
      if (quoted && input[i + 1] === "'") { current += "''"; i++; continue; }
      quoted = !quoted;
    }
    if (!quoted) {
      if (ch === "(") depth++;
      else if (ch === ")") depth--;
      else if (ch === "," && depth === 0) { result.push(current.trim()); current = ""; continue; }
    }
    current += ch;
  }
  if (quoted || depth !== 0) throw new Error("Malformed IFC STEP argument list");
  if (current.trim()) result.push(current.trim());
  return result;
}
function parseEntities(text: string): Map<number, StepEntity> {
  const records = new Map<number, StepEntity>();
  let quoted = false;
  for (let i = 0; i < text.length; i++) {
    if (text[i] === "'") {
      if (quoted && text[i + 1] === "'") { i++; continue; }
      quoted = !quoted; continue;
    }
    if (quoted || text[i] !== "#") continue;
    let end = i + 1;
    while (/[0-9]/.test(text[end] ?? "")) end++;
    if (end === i + 1) continue;
    let start = end;
    while (/\s/.test(text[start] ?? "")) start++;
    if (text[start++] !== "=") continue;
    while (/\s/.test(text[start] ?? "")) start++;
    const type = /^[A-Z0-9_]+/.exec(text.slice(start))?.[0];
    if (!type) continue;
    start += type.length;
    while (/\s/.test(text[start] ?? "")) start++;
    if (text[start] !== "(") continue;
    const id = Number(text.slice(i + 1, end));
    if (!Number.isSafeInteger(id) || id <= 0 || records.has(id)) throw new Error("Invalid or duplicate IFC entity ID");
    let depth = 1, inString = false, finish = start + 1;
    for (; finish < text.length && depth; finish++) {
      const ch = text[finish];
      if (ch === "'") {
        if (inString && text[finish + 1] === "'") { finish++; continue; }
        inString = !inString;
      } else if (!inString) {
        if (ch === "(") depth++;
        if (ch === ")") depth--;
      }
    }
    if (depth || inString) throw new Error("Unterminated IFC entity");
    let terminator = finish;
    while (/\s/.test(text[terminator] ?? "")) terminator++;
    if (text[terminator] !== ";") throw new Error("IFC entity missing terminator");
    records.set(id, { type, args: splitArgs(text.slice(start + 1, finish - 1)) });
    i = terminator;
  }
  return records;
}
function ref(value: string | undefined): number | null {
  const match = /^#(\d+)$/.exec(value ?? "");
  return match ? Number(match[1]) : null;
}
function listRefs(value: string | undefined): number[] {
  return [...(value ?? "").matchAll(/#(\d+)/g)].map(match => Number(match[1]));
}
function references(value: string): number[] {
  const result:number[]=[];
  let quoted=false;
  for(let i=0;i<value.length;i++){
    if(value[i]==="'"){
      if(quoted&&value[i+1]==="'"){i++;continue;}
      quoted=!quoted;continue;
    }
    if(quoted||value[i]!=="#")continue;
    let finish=i+1;while(/[0-9]/.test(value[finish]??""))finish++;
    if(finish>i+1){result.push(Number(value.slice(i+1,finish)));i=finish-1;}
  }
  return result;
}
function stepString(value: string | undefined): string {
  if (!value || value === "$" || value === "*") return "";
  if (!value.startsWith("'") || !value.endsWith("'")) return "";
  return value.slice(1, -1).replace(/''/g, "'");
}
function number(value: string | undefined): number | null {
  if (!value || value === "$" || value === "*") return null;
  const parsed = Number(value);
  return Number.isFinite(parsed) ? parsed : null;
}
function tuple(value: string | undefined): number[] | null {
  if (!value?.startsWith("(") || !value.endsWith(")")) return null;
  const values = value.slice(1, -1).split(",").map(part => Number(part.trim()));
  return values.length >= 2 && values.every(Number.isFinite) ? values : null;
}
function point(records: Map<number, StepEntity>, id: number | null): number[] | null {
  if (!id) return null;
  const entity = records.get(id);
  return entity?.type === "IFCCARTESIANPOINT" ? tuple(entity.args[0]) : null;
}
function direction(records: Map<number, StepEntity>, id: number | null): number[] | null {
  if (!id) return null;
  const entity = records.get(id);
  return entity?.type === "IFCDIRECTION" ? tuple(entity.args[0]) : null;
}
function axisPlacement(records: Map<number, StepEntity>, id: number | null) {
  if (!id) return { origin: [0, 0, 0], x: [1, 0, 0], z: [0, 0, 1] };
  const entity = records.get(id);
  if (!entity || entity.type !== "IFCAXIS2PLACEMENT3D") return null;
  const origin = point(records, ref(entity.args[0]));
  const z = direction(records, ref(entity.args[1])) ?? [0, 0, 1];
  const x = direction(records, ref(entity.args[2])) ?? [1, 0, 0];
  if (!origin || origin.length < 3 || z.length < 3 || x.length < 3) return null;
  return { origin, x, z };
}
function productOrigin(records: Map<number, StepEntity>, placementId: number | null, visited = new Set<number>()) {
  if (!placementId) return { origin: [0, 0, 0], x: [1, 0, 0], z: [0, 0, 1] };
  if (visited.has(placementId) || visited.size > 64) return null;
  visited.add(placementId);
  const local = records.get(placementId);
  if (!local || local.type !== "IFCLOCALPLACEMENT") return null;
  const parent = ref(local.args[0]);
  const relative = axisPlacement(records, ref(local.args[1]));
  if (!relative) return null;
  if (!parent) return relative;
  const parentPlacement = productOrigin(records, parent, visited);
  if (!parentPlacement) return null;
  const cross = (a:number[],b:number[]) => [a[1]*b[2]-a[2]*b[1],a[2]*b[0]-a[0]*b[2],a[0]*b[1]-a[1]*b[0]];
  const parentY=cross(parentPlacement.z,parentPlacement.x);
  const combine=(v:number[])=>parentPlacement.x.map((value,i)=>value*v[0]+parentY[i]*v[1]+parentPlacement.z[i]*v[2]);
  const translated=combine(relative.origin);
  return {
    origin: parentPlacement.origin.map((value,i)=>value+translated[i]),
    x: combine(relative.x),
    z: combine(relative.z),
  };
}
function extrudedRectangle(records: Map<number, StepEntity>, product: StepEntity) {
  const shapeId = ref(product.args[6]);
  const shape = shapeId ? records.get(shapeId) : undefined;
  if (shape?.type !== "IFCPRODUCTDEFINITIONSHAPE") return null;
  for (const representationId of listRefs(shape.args[2])) {
    const representation = records.get(representationId);
    if (representation?.type !== "IFCSHAPEREPRESENTATION" || stepString(representation.args[1]).toLowerCase() !== "body") continue;
    for (const solidId of listRefs(representation.args[3])) {
      const solid = records.get(solidId);
      if (solid?.type !== "IFCEXTRUDEDAREASOLID") continue;
      const profileId = ref(solid.args[0]), profile = profileId ? records.get(profileId) : undefined;
      if (profile?.type !== "IFCRECTANGLEPROFILEDEF") continue;
      const length = number(profile.args[3]), thickness = number(profile.args[4]), height = number(solid.args[3]);
      if (!length || !thickness || !height || length <= 0 || thickness <= 0 || height <= 0) continue;
      const objectPlacement = productOrigin(records, ref(product.args[5]));
      const solidPlacement = axisPlacement(records, ref(solid.args[1]));
      const profilePlacementId = ref(profile.args[2]);
      const profilePlacement = profilePlacementId ? records.get(profilePlacementId) : undefined;
      const profileOffset = profilePlacement?.type === "IFCAXIS2PLACEMENT2D" ? point(records, ref(profilePlacement.args[0])) : [0, 0];
      if (!objectPlacement || !solidPlacement || !profileOffset || profileOffset.length < 2) continue;
      const cross = (a:number[],b:number[]) => [a[1]*b[2]-a[2]*b[1],a[2]*b[0]-a[0]*b[2],a[0]*b[1]-a[1]*b[0]];
      const unit = (v:number[]) => { const n=Math.hypot(...v); return n>1e-9?v.map(value=>value/n):null; };
      const objectX=unit(objectPlacement.x),objectZ=unit(objectPlacement.z);
      const solidX=unit(solidPlacement.x),solidZ=unit(solidPlacement.z);
      const extrusion=direction(records,ref(solid.args[2]));
      if(!objectX||!objectZ||!solidX||!solidZ||!extrusion||Math.abs(extrusion[0])>1e-6||Math.abs(extrusion[1])>1e-6||Math.abs(extrusion[2]-1)>1e-6)continue;
      const objectY=cross(objectZ,objectX),solidY=cross(solidZ,solidX);
      const profileDirection=profilePlacement?.type==="IFCAXIS2PLACEMENT2D"?direction(records,ref(profilePlacement.args[1]))??[1,0]:[1,0];
      const profileNorm=Math.hypot(profileDirection[0],profileDirection[1]);
      if(profileNorm<=1e-9)continue;
      const profileX=[profileDirection[0]/profileNorm,profileDirection[1]/profileNorm],profileY=[-profileX[1],profileX[0]];
      const localX=solidX.map((value,i)=>value*profileX[0]+solidY[i]*profileX[1]);
      const localY=solidX.map((value,i)=>value*profileY[0]+solidY[i]*profileY[1]);
      const local=[solidPlacement.origin[0]+localX[0]*profileOffset[0]+localY[0]*profileOffset[1],solidPlacement.origin[1]+localX[1]*profileOffset[0]+localY[1]*profileOffset[1],solidPlacement.origin[2]+localX[2]*profileOffset[0]+localY[2]*profileOffset[1]];
      const origin=objectPlacement.origin.map((value,i)=>value+objectX[i]*local[0]+objectY[i]*local[1]+objectZ[i]*local[2]);
      const axis=objectX.map((value,i)=>value*localX[0]+objectY[i]*localX[1]+objectZ[i]*localX[2]);
      const axisNorm=Math.hypot(...axis);
      if(axisNorm<=1e-9||Math.abs(axis[2]/axisNorm)>1e-6)continue;
      const ux=axis[0]/axisNorm,uy=axis[1]/axisNorm;
      const start=[origin[0]-ux*length/2,origin[1]-uy*length/2];
      const end=[origin[0]+ux*length/2,origin[1]+uy*length/2];
      const profilePerpWorld = objectX.map((value,i) => value*localY[0] + objectY[i]*localY[1] + objectZ[i]*localY[2]);
      return { start, end, thickness, height, baseElevation: origin[2], origin, profileAxis: [ux, uy], profilePerp: [profilePerpWorld[0], profilePerpWorld[1]], extrusionVector: objectZ.map(value => value*height), profileLength: length };
    }
  }
  return null;
}


function tupleList(value: string | undefined): number[][] {
  if (!value?.startsWith("(") || !value.endsWith(")")) return [];
  return splitArgs(value.slice(1, -1)).map(item => tuple(item)).filter((item): item is number[] => !!item && item.length >= 3);
}
function typedNumber(value: string | undefined): number | null {
  if (!value) return null;
  const match = /(?:IFCREAL|IFCLENGTHMEASURE|IFCPOSITIVELENGTHMEASURE|IFCINTEGER|IFCNUMBER)\\(([-+0-9.Ee]+)\\)/.exec(value);
  return match ? number(match[1]) : number(value);
}
function propertyValues(records: Map<number, StepEntity>): Map<number, Map<string, string>> {
  const result = new Map<number, Map<string, string>>();
  for (const relation of records.values()) {
    if (relation.type !== "IFCRELDEFINESBYPROPERTIES") continue;
    const propertySetId = ref(relation.args[5]);
    const propertySet = propertySetId ? records.get(propertySetId) : undefined;
    if (propertySet?.type !== "IFCPROPERTYSET") continue;
    const values = new Map<string, string>();
    for (const propertyId of listRefs(propertySet.args[4])) {
      const property = records.get(propertyId);
      if (property?.type !== "IFCPROPERTYSINGLEVALUE") continue;
      const name = stepString(property.args[0]);
      if (name) values.set(name, property.args[2] ?? "");
    }
    for (const ownerId of listRefs(relation.args[4])) result.set(ownerId, new Map([...(result.get(ownerId) ?? new Map()), ...values]));
  }
  return result;
}
function productMeshPoints(records: Map<number, StepEntity>, product: StepEntity): number[][] {
  const shapeId = ref(product.args[6]), shape = shapeId ? records.get(shapeId) : undefined;
  if (shape?.type !== "IFCPRODUCTDEFINITIONSHAPE") return [];
  const placement = productOrigin(records, ref(product.args[5]));
  if (!placement) return [];
  const cross = (a:number[],b:number[]) => [a[1]*b[2]-a[2]*b[1],a[2]*b[0]-a[0]*b[2],a[0]*b[1]-a[1]*b[0]];
  const y = cross(placement.z, placement.x);
  const points: number[][] = [];
  for (const repId of listRefs(shape.args[2])) {
    const rep = records.get(repId);
    if (rep?.type !== "IFCSHAPEREPRESENTATION" || stepString(rep.args[1]).toLowerCase() !== "body") continue;
    for (const itemId of listRefs(rep.args[3])) {
      const mesh = records.get(itemId);
      if (mesh?.type !== "IFCTRIANGULATEDFACESET") continue;
      const pointListId = ref(mesh.args[0]), pointList = pointListId ? records.get(pointListId) : undefined;
      if (pointList?.type !== "IFCCARTESIANPOINTLIST3D") continue;
      for (const local of tupleList(pointList.args[0])) {
        const world = placement.origin.map((origin,i) => origin + placement.x[i]*local[0] + y[i]*local[1] + placement.z[i]*local[2]);
        if (world.every(Number.isFinite)) points.push(world);
      }
    }
  }
  return points;
}
function bounds3(points: readonly number[][]) {
  if (!points.length) return null;
  return {
    min: [0,1,2].map(axis => Math.min(...points.map(point => point[axis]))),
    max: [0,1,2].map(axis => Math.max(...points.map(point => point[axis]))),
  };
}
function nearestLevel(levels: readonly Level[], elevation: number, above = false): Level | undefined {
  return levels.filter(level => above ? level.elevation > elevation + 1e-5 : level.elevation <= elevation + 1e-5)
    .sort((a,b) => Math.abs(a.elevation-elevation)-Math.abs(b.elevation-elevation))[0];
}
export interface GenericIfc4ImportResult {
  building: BuildingModel;
  warnings: readonly string[];
  imported: { storeys: number; walls: number };
}

/**
 * Conservative generic IFC4 import. It imports storeys and rectangular IfcWall
 * swept solids only; unsupported geometry is reported, never approximated silently.
 * Units other than metres are rejected until a fully general unit conversion path exists.
 */
export function importGenericIfc4(text: string): GenericIfc4ImportResult {
  if (text.length > 50_000_000) throw new Error("IFC file exceeds the 50 MB import limit");
  if (!text.startsWith("ISO-10303-21;") || !text.includes("FILE_SCHEMA(('IFC4'))") || !text.includes("END-ISO-10303-21;")) {
    throw new Error("Expected a complete IFC4 STEP file");
  }
  const records = parseEntities(text);
  const projects = [...records.entries()].filter(([, entity]) => entity.type === "IFCPROJECT");
  if (projects.length !== 1) throw new Error("Generic IFC import requires exactly one IfcProject");
  for (const [id, entity] of records) for (const argument of entity.args) {
    for (const reference of references(argument)) if (!records.has(reference)) {
      throw new Error(`IFC entity #${id} contains a dangling reference to #${reference}`);
    }
  }
  const rootedTypes = new Set(["IFCPROJECT","IFCSITE","IFCBUILDING","IFCBUILDINGSTOREY","IFCWALL","IFCWALLSTANDARDCASE","IFCOPENINGELEMENT","IFCDOOR","IFCWINDOW","IFCSPACE","IFCBUILDINGELEMENTPROXY","IFCCOLUMN","IFCBEAM","IFCFOOTING","IFCSLAB","IFCSTAIR","IFCSTAIRFLIGHT","IFCROOF","IFCCOVERING","IFCCABLESEGMENT","IFCPIPESEGMENT","IFCDUCTSEGMENT","IFCELECTRICDISTRIBUTIONBOARD","IFCLIGHTFIXTURE","IFCOUTLET","IFCSWITCHINGDEVICE","IFCPUMP","IFCTANK","IFCVALVE","IFCSANITARYTERMINAL","IFCUNITARYEQUIPMENT","IFCAIRTERMINAL","IFCFAN","IFCSENSOR","IFCALARM","IFCFIRESUPPRESSIONTERMINAL","IFCRELCONTAINEDINSPATIALSTRUCTURE","IFCRELAGGREGATES"]);
  const globalIds = new Set<string>();
  for (const entity of records.values()) if (rootedTypes.has(entity.type)) {
    const globalId=stepString(entity.args[0]);
    if(!/^[0-9A-Za-z_$]{22}$/.test(globalId)||globalIds.has(globalId)) throw new Error("IFC file contains an invalid or duplicate GlobalId");
    globalIds.add(globalId);
  }
  const project = projects[0][1];
  const unitAssignment = [...records.values()].find(entity => entity.type === "IFCUNITASSIGNMENT");
  const unitRefs = listRefs(unitAssignment?.args[0]);
  const units = unitRefs.map(id => records.get(id)).filter(Boolean);
  if (!units.some(entity => entity?.type === "IFCSIUNIT" && entity.args[1] === ".LENGTHUNIT." && entity.args[3] === ".METRE.")) {
    throw new Error("Generic IFC import currently requires SI metre project units");
  }
  const projectName = stepString(project.args[2]) || "Imported IFC4 project";
  const warnings: string[] = [];
  const storeyEntities = [...records.entries()].filter(([, entity]) => entity.type === "IFCBUILDINGSTOREY");
  const storeyElevations = storeyEntities.map(([, entity]) => number(entity.args[9]) ?? productOrigin(records, ref(entity.args[5]))?.origin[2] ?? 0);
  const levels: Level[] = storeyEntities.map(([id, entity], index) => {
    const globalId = stepString(entity.args[0]);
    const levelId = "ifc-level-" + (globalId || id);
    const nextElevation = storeyElevations[index + 1];
    const previousElevation = storeyElevations[index - 1];
    const floorToFloor = nextElevation !== undefined && nextElevation > storeyElevations[index]
      ? nextElevation - storeyElevations[index]
      : previousElevation !== undefined && storeyElevations[index] > previousElevation
        ? storeyElevations[index] - previousElevation : 0;
    if (floorToFloor === 0) warnings.push("Storey " + (stepString(entity.args[2]) || id) + " has no derivable floor-to-floor height; it is set to zero and must be authored.");
    return { id: levelId, name: stepString(entity.args[2]) || "Storey " + (index + 1), elevation: storeyElevations[index], floorToFloor };
  });
  if (!levels.length) levels.push({ id: "ifc-level-0", name: "Imported storey", elevation: 0, floorToFloor: 0 });
  const storeyByEntity = new Map<number, Level>();
  storeyEntities.forEach(([id], index) => storeyByEntity.set(id, levels[index]));
  const containingStorey = new Map<number, string>();
  for (const entity of records.values()) {
    if (entity.type !== "IFCRELCONTAINEDINSPATIALSTRUCTURE") continue;
    const storeyRef = ref(entity.args[5]), storey = storeyRef ? storeyByEntity.get(storeyRef) : undefined;
    if (storey) for (const productRef of listRefs(entity.args[4])) containingStorey.set(productRef, storey.id);
  }
  const walls: Wall[] = [];
  for (const [id, entity] of records) {
    if (entity.type !== "IFCWALL" && entity.type !== "IFCWALLSTANDARDCASE") continue;
    const geometry = extrudedRectangle(records, entity);
    if (!geometry) { warnings.push("Wall " + id + " was skipped: only vertical rectangular IFC Body swept solids are currently supported."); continue; }
    const containedLevel = containingStorey.get(id);
    if (!containedLevel && levels.length > 1) { warnings.push("Wall " + id + " was skipped because it has no unambiguous IfcRelContainedInSpatialStructure storey."); continue; }
    const levelId = containedLevel ?? levels[0].id;
    const role = (stepString(entity.args[4]) + " " + stepString(entity.args[8])).toLowerCase().includes("external") ? "external" : "internal";
    walls.push({
      id: "ifc-wall-" + (stepString(entity.args[0]) || id),
      levelId, start: geometry.start as [number, number], end: geometry.end as [number, number],
      thickness: geometry.thickness, height: geometry.height, role,
    });
  }
  if (!walls.length) warnings.push("No supported rectangular IfcWall Body geometry was imported.");
  const all = walls.flatMap(wall => [wall.start, wall.end]);
  const minX = Math.min(0, ...all.map(p => p[0])), minZ = Math.min(0, ...all.map(p => p[1]));
  const maxX = Math.max(1, ...all.map(p => p[0])), maxZ = Math.max(1, ...all.map(p => p[1]));
  const id = "ifc-project-" + (stepString(project.args[0]) || "imported");
  const building: BuildingModel = {
    id, name: projectName, units: "m", levels, walls, openings: [], stairs: [], rooms: [],
    siteBounds: [minX, minZ, maxX, maxZ],
  };
  warnings.push("Generic import currently excludes openings/fills, spaces, stairs, structural members, roofs, ceilings, finishes and MEP. Unsupported entities are not silently converted.");
  return { building, warnings, imported: { storeys: storeyEntities.length, walls: walls.length } };
}
