import type { BuildingModel, Level, Wall, StairConnection, StairFlight, StairLanding } from "./building";
import type { HostedOpening } from "./schema";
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
function productOrigin(records: Map<number, StepEntity>, placementId: number | null, visited = new Set<number>()): { origin: number[]; x: number[]; z: number[] } | null {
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
      const axisNorm=Math.hypot(...axis),planNorm=Math.hypot(axis[0],axis[1]);
      if(axisNorm<=1e-9)continue;
      const ux=planNorm>1e-9?axis[0]/planNorm:0,uy=planNorm>1e-9?axis[1]/planNorm:0;
      const start=[origin[0]-ux*length/2,origin[1]-uy*length/2];
      const end=[origin[0]+ux*length/2,origin[1]+uy*length/2];
      const profilePerpWorld = objectX.map((value,i) => value*localY[0] + objectY[i]*localY[1] + objectZ[i]*localY[2]);
      const extrusionWorld = objectX.map((value,i) => value*solidPlacement.z[0] + objectY[i]*solidPlacement.z[1] + objectZ[i]*solidPlacement.z[2]);
      return { start, end, thickness, height, baseElevation: origin[2], origin, profileAxis: [ux, uy], profileAxis3: axis.map(value=>value/axisNorm), profilePerp: [profilePerpWorld[0], profilePerpWorld[1]], profilePerp3: profilePerpWorld, extrusionVector: extrusionWorld.map(value => value*height), profileLength: length };
    }
  }
  return null;
}


function tupleList(value: string | undefined): number[][] {
  if (!value?.startsWith("(") || !value.endsWith(")")) return [];
  return splitArgs(value.slice(1, -1)).map(item => tuple(item)).filter((item): item is number[] => !!item && item.length >= 3);
}
function typedText(value: string | undefined): string {
  if (!value) return "";
  const match = /IFC(?:TEXT|LABEL|IDENTIFIER)\('((?:''|[^'])*)'\)/.exec(value);
  return match ? match[1].replace(/''/g, "'") : stepString(value);
}
function typedNumber(value: string | undefined): number | null {
  if (!value) return null;
  const match = /(?:IFCREAL|IFCLENGTHMEASURE|IFCPOSITIVELENGTHMEASURE|IFCINTEGER|IFCNUMBER)\(([-+0-9.Ee]+)\)/.exec(value);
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
      if (mesh?.type !== "IFCTRIANGULATEDFACESET" && mesh?.type !== "IFCPOLYGONALFACESET") continue;
      const pointListId = ref(mesh.args[0]), pointList = pointListId ? records.get(pointListId) : undefined;
      if (pointList?.type !== "IFCCARTESIANPOINTLIST3D") continue;
      const localPoints = tupleList(pointList.args[0]);
      if (mesh.type === "IFCTRIANGULATEDFACESET") {
        const triangles = tupleList(mesh.args[3]);
        if (!triangles.length || triangles.some(face => face.length !== 3 || face.some(index => !Number.isSafeInteger(index) || index < 1 || index > localPoints.length))) continue;
      } else {
        const faceIds = listRefs(mesh.args[2]);
        if (!faceIds.length || faceIds.some(faceId => {
          const face = records.get(faceId);
          const indices = face?.type === "IFCINDEXEDPOLYGONALFACE" || face?.type === "IFCINDEXEDPOLYGONALFACEWITHVOIDS"
            ? tuple(face.args[0]) : null;
          return !indices || indices.length < 3 || indices.some(index => !Number.isSafeInteger(index) || index < 1 || index > localPoints.length);
        })) continue;
      }
      for (const local of localPoints) {
        const world = placement.origin.map((origin,i) => origin + placement.x[i]*local[0] + y[i]*local[1] + placement.z[i]*local[2]);
        if (world.every(Number.isFinite)) points.push(world);
      }
    }
  }
  return points;
}

function productPolylinePoints(records: Map<number, StepEntity>, product: StepEntity): number[][] {
  const shapeId=ref(product.args[6]),shape=shapeId?records.get(shapeId):undefined;
  if(shape?.type!=="IFCPRODUCTDEFINITIONSHAPE")return [];
  const placement=productOrigin(records,ref(product.args[5]));
  if(!placement)return [];
  const cross=(a:number[],b:number[])=>[a[1]*b[2]-a[2]*b[1],a[2]*b[0]-a[0]*b[2],a[0]*b[1]-a[1]*b[0]];
  const y=cross(placement.z,placement.x),points:number[][]=[];
  for(const repId of listRefs(shape.args[2])){
    const rep=records.get(repId);
    if(rep?.type!=="IFCSHAPEREPRESENTATION"||stepString(rep.args[1]).toLowerCase()!=="body")continue;
    for(const itemId of listRefs(rep.args[3])){
      const line=records.get(itemId);
      if(line?.type!=="IFCPOLYLINE")continue;
      for(const pointId of listRefs(line.args[0])){
        const local=point(records,pointId);
        if(!local||local.length<3)continue;
        points.push(placement.origin.map((origin,i)=>origin+placement.x[i]*local[0]+y[i]*local[1]+placement.z[i]*local[2]));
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
  return levels.filter(level => above ? level.elevation >= elevation - 1e-5 : level.elevation <= elevation + 1e-5)
    .sort((a,b) => Math.abs(a.elevation-elevation)-Math.abs(b.elevation-elevation))[0];
}
export interface GenericIfc4ImportResult {
  building: BuildingModel;
  warnings: readonly string[];
  imported: { storeys: number; walls: number; openings: number; columns: number; beams: number; foundations: number; slabs: number; stairs: number; roofs: number; mepComponents: number };
}

/**
 * Conservative generic IFC4 import. Supported native mappings are deliberately
 * limited to rectangular swept solids, triangulated and indexed polygonal roof/stair meshes,
 * and recognized MEP routes/devices. Unsupported geometry is reported rather
 * than approximated. Units other than metres are rejected.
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
  const rootedTypes = new Set(["IFCPROJECT","IFCSITE","IFCBUILDING","IFCBUILDINGSTOREY","IFCWALL","IFCWALLSTANDARDCASE","IFCOPENINGELEMENT","IFCDOOR","IFCWINDOW","IFCSPACE","IFCBUILDINGELEMENTPROXY","IFCCOLUMN","IFCBEAM","IFCFOOTING","IFCSLAB","IFCSTAIR","IFCSTAIRFLIGHT","IFCROOF","IFCCOVERING","IFCCABLESEGMENT","IFCPIPESEGMENT","IFCDUCTSEGMENT","IFCELECTRICDISTRIBUTIONBOARD","IFCLIGHTFIXTURE","IFCOUTLET","IFCSWITCHINGDEVICE","IFCPUMP","IFCTANK","IFCVALVE","IFCSANITARYTERMINAL","IFCUNITARYEQUIPMENT","IFCAIRTERMINAL","IFCFAN","IFCSENSOR","IFCALARM","IFCFIRESUPPRESSIONTERMINAL","IFCRELCONTAINEDINSPATIALSTRUCTURE","IFCRELAGGREGATES","IFCRELVOIDSELEMENT","IFCRELFILLSELEMENT","IFCRELASSOCIATESMATERIAL"]);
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
  const warnings: string[] = [
    "PRELIMINARY_NOT_VALIDATED: Imported geometry is not construction-certified and does not establish structural adequacy, safety or statutory/code compliance. Verify source geometry and obtain qualified professional review before construction use.",
  ];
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

  const properties = propertyValues(records);
  const walls: Wall[] = [];
  const openings: HostedOpening[] = [];
  const nativeWallByIfcId = new Map<number, { wall: Wall; geometry: NonNullable<ReturnType<typeof extrudedRectangle>> }>();
  const columns: StructuralColumn[] = [];
  const beams: StructuralBeam[] = [];
  const foundations: StructuralFoundation[] = [];
  const slabs: SlabAssembly[] = [];
  const roofs: RoofAssembly[] = [];
  const stairs: StairConnection[] = [];
  const mepComponents: import("./building-systems").MepComponent[] = [];
  const levelFor = (entityId: number, elevation: number) => containingStorey.get(entityId) ??
    (levels.length === 1 ? levels[0].id : nearestLevel(levels, elevation)?.id);
  const productName = (entity: StepEntity, fallback: string) => stepString(entity.args[2]) || fallback;
  const materialByProduct = new Map<number, string>();
  const materialNames = new Map<number, string>();
  for (const [materialId, material] of records) if (material.type === "IFCMATERIAL") {
    const name = stepString(material.args[0]).trim();
    if (name) materialNames.set(materialId, "ifc-material:" + name);
  }
  for (const relation of records.values()) if (relation.type === "IFCRELASSOCIATESMATERIAL") {
    const materialId = ref(relation.args[5]), materialName = materialId ? materialNames.get(materialId) : undefined;
    if (!materialName) continue;
    for (const productId of listRefs(relation.args[4])) materialByProduct.set(productId, materialName);
  }

  const rotationDegrees = (axis: readonly number[]) => Math.atan2(axis[1], axis[0]) * 180 / Math.PI;

  for (const [entityId, entity] of records) {
    if (entity.type !== "IFCWALL" && entity.type !== "IFCWALLSTANDARDCASE") continue;
    const geometry = extrudedRectangle(records, entity);
    if (!geometry) { warnings.push("Wall " + entityId + " was skipped: unsupported Body representation or placement."); continue; }
    const levelId = levelFor(entityId, geometry.baseElevation);
    if (!levelId) { warnings.push("Wall " + entityId + " was skipped because its storey is ambiguous."); continue; }
    const role = (stepString(entity.args[4]) + " " + stepString(entity.args[8])).toLowerCase().includes("external") ? "external" : "internal";
    const nativeWall: Wall = {
      id: "ifc-wall-" + (stepString(entity.args[0]) || entityId), levelId,
      start: geometry.start as [number, number], end: geometry.end as [number, number],
      thickness: geometry.thickness, height: geometry.height, role,
    };
    walls.push(nativeWall);
    nativeWallByIfcId.set(entityId, { wall: nativeWall, geometry });
  }

  const fillKindByOpening = new Map<number, "door" | "window">();
  for (const relation of records.values()) if (relation.type === "IFCRELFILLSELEMENT") {
    const openingId = ref(relation.args[4]), fillId = ref(relation.args[5]);
    const fill = fillId ? records.get(fillId) : undefined;
    if (openingId && fill?.type === "IFCDOOR") fillKindByOpening.set(openingId, "door");
    else if (openingId && fill?.type === "IFCWINDOW") fillKindByOpening.set(openingId, "window");
  }
  for (const relation of records.values()) {
    if (relation.type !== "IFCRELVOIDSELEMENT") continue;
    const hostId = ref(relation.args[4]), openingId = ref(relation.args[5]);
    const host = hostId ? nativeWallByIfcId.get(hostId) : undefined;
    const openingEntity = openingId ? records.get(openingId) : undefined;
    if (!host || openingEntity?.type !== "IFCOPENINGELEMENT") {
      warnings.push("IFC void relationship was not mapped: host must be a supported wall and opening must be IfcOpeningElement.");
      continue;
    }
    const geometry = extrudedRectangle(records, openingEntity);
    if (!geometry) { warnings.push("Opening #" + openingId + " was skipped: supported rectangular swept Body geometry is required."); continue; }
    const wallDx = host.wall.end[0] - host.wall.start[0], wallDz = host.wall.end[1] - host.wall.start[1];
    const wallLength = Math.hypot(wallDx, wallDz);
    const axisDot = Math.abs((geometry.profileAxis[0] * wallDx + geometry.profileAxis[1] * wallDz) / wallLength);
    const width = axisDot >= 0.9 ? geometry.profileLength : axisDot <= 0.1 ? geometry.thickness : 0;
    const offset = ((geometry.origin[0] - host.wall.start[0]) * wallDx + (geometry.origin[1] - host.wall.start[1]) * wallDz) / wallLength;
    const sillHeight = geometry.baseElevation - host.geometry.baseElevation;
    const height = geometry.height;
    const kind = fillKindByOpening.get(openingId!) ?? "door";
    if (!width || width <= 0 || offset - width / 2 < -1e-4 || offset + width / 2 > wallLength + 1e-4 ||
      sillHeight < -1e-4 || sillHeight + height > host.wall.height + 1e-4) {
      warnings.push("Opening #" + openingId + " was skipped: its projected width, offset or vertical extent does not fit the host wall.");
      continue;
    }
    openings.push({
      id: "ifc-opening-" + (stepString(openingEntity.args[0]) || openingId),
      kind, hostWallId: host.wall.id, offset: Math.max(0, Math.min(wallLength, offset)),
      width, sillHeight: Math.max(0, sillHeight), height,
    });
  }

  for (const [entityId, entity] of records) {
    if (!["IFCCOLUMN", "IFCBEAM", "IFCFOOTING"].includes(entity.type)) continue;
    const geometry = extrudedRectangle(records, entity);
    if (!geometry) { warnings.push(entity.type + " #" + entityId + " was skipped: only rectangular-profile vertical-extrusion Body solids are supported."); continue; }
    const levelId = levelFor(entityId, geometry.baseElevation);
    if (!levelId) { warnings.push(entity.type + " #" + entityId + " was skipped because its storey is ambiguous."); continue; }
    const sourceId = stepString(properties.get(entityId)?.get("SourceId") ?? "") || stepString(entity.args[0]) || String(entityId);
    const center = [geometry.origin[0], geometry.origin[1]] as const;
    const angle = rotationDegrees(geometry.profileAxis);
    if (entity.type === "IFCCOLUMN") {
      const axisVertical = Math.abs(geometry.extrusionVector[0]) < 1e-6 && Math.abs(geometry.extrusionVector[1]) < 1e-6 && geometry.extrusionVector[2] > 0;
      if (!axisVertical) { warnings.push("Column " + sourceId + " was skipped: native column mapping requires a vertical extrusion axis."); continue; }
      columns.push({
        id: "ifc-column-" + sourceId, levelId, center,
        width: geometry.profileLength, depth: geometry.thickness, height: geometry.height,
        baseElevation: geometry.baseElevation, rotationDegrees: angle, ...(materialByProduct.get(entityId)?{materialId:materialByProduct.get(entityId)}:{}),
      });
    } else if (entity.type === "IFCFOOTING") {
      const axisVertical = Math.abs(geometry.extrusionVector[0]) < 1e-6 && Math.abs(geometry.extrusionVector[1]) < 1e-6 && geometry.extrusionVector[2] > 0;
      if (!axisVertical) { warnings.push("Foundation " + sourceId + " was skipped: native foundation mapping requires a vertical extrusion axis."); continue; }
      const predefined = entity.args[8] ?? "";
      const authoredKind = typedText(properties.get(entityId)?.get("FoundationKind"));
      const kind = authoredKind === "isolated" || authoredKind === "strip" || authoredKind === "raft"
        ? authoredKind
        : predefined === ".STRIP_FOOTING." ? "strip"
        : predefined === ".PAD_FOOTING." ? "isolated" : null;
      if (!kind) { warnings.push("Foundation " + sourceId + " was skipped: IFC predefined type " + predefined + " has no lossless native foundation-kind mapping."); continue; }
      foundations.push({
        id: "ifc-foundation-" + sourceId, levelId, kind, center,
        width: geometry.profileLength, depth: geometry.thickness, thickness: geometry.height,
        baseElevation: geometry.baseElevation, rotationDegrees: angle, ...(materialByProduct.get(entityId)?{materialId:materialByProduct.get(entityId)}:{}),
      });
    } else {
      const dx = geometry.extrusionVector[0], dy = geometry.extrusionVector[1];
      const length = Math.hypot(dx, dy);
      const axis=[dx/length,dy/length,0];
      const reference=[-axis[1],axis[0],0];
      const vertical=[0,0,1];
      const dot=(a:readonly number[],b:readonly number[])=>a[0]*b[0]+a[1]*b[1]+a[2]*b[2];
      if (length <= 1e-8 || Math.abs(geometry.extrusionVector[2]) > 1e-6 ||
          Math.abs(dot(geometry.profileAxis3,axis))>1e-5 || Math.abs(dot(geometry.profilePerp3,axis))>1e-5 ||
          Math.abs(dot(geometry.profileAxis3,geometry.profilePerp3))>1e-5) {
        warnings.push("Beam " + sourceId + " was skipped: swept profile axes are not an orthogonal horizontal-member cross-section."); continue;
      }
      const roll=Math.atan2(dot(geometry.profileAxis3,vertical),dot(geometry.profileAxis3,reference));
      beams.push({
        id: "ifc-beam-" + sourceId, levelId,
        start: [geometry.origin[0], geometry.origin[1]],
        end: [geometry.origin[0] + dx, geometry.origin[1] + dy],
        width: geometry.profileLength, depth: geometry.thickness,
        baseElevation: geometry.origin[2], ...(materialByProduct.get(entityId)?{materialId:materialByProduct.get(entityId)}:{}),
        ...(Math.abs(roll)>1e-8?{localAxisRollRadians:roll}:{}),
      });
    }
  }

  const aggregateParent = new Map<number, number>();
  for (const entity of records.values()) if (entity.type === "IFCRELAGGREGATES") {
    const parent = ref(entity.args[4]);
    if (parent) for (const child of listRefs(entity.args[5])) aggregateParent.set(child,parent);
  }
  for (const [entityId, entity] of records) {
    if (entity.type !== "IFCSLAB") continue;
    const values = properties.get(entityId);
    if (values?.get("SlabType") === "'LANDING'") continue;
    const geometry = extrudedRectangle(records, entity);
    if (!geometry) { warnings.push("Slab #" + entityId + " was skipped: only rectangular-profile extruded Body solids are supported."); continue; }
    const vertical = Math.abs(geometry.extrusionVector[0]) < 1e-6 && Math.abs(geometry.extrusionVector[1]) < 1e-6 && geometry.extrusionVector[2] > 0;
    const axisAligned = (Math.abs(geometry.profileAxis[0]) > 1-1e-6 && Math.abs(geometry.profilePerp[1]) > 1-1e-6) ||
      (Math.abs(geometry.profileAxis[1]) > 1-1e-6 && Math.abs(geometry.profilePerp[0]) > 1-1e-6);
    if (!vertical || !axisAligned) { warnings.push("Slab #" + entityId + " was skipped: native rectangular slab mapping requires a vertical extrusion and axis-aligned footprint."); continue; }
    const levelId = levelFor(entityId, geometry.baseElevation);
    if (!levelId) { warnings.push("Slab #" + entityId + " was skipped because its storey is ambiguous."); continue; }
    const corners = [-1,1].flatMap(a => [-1,1].map(b => [
      geometry.origin[0] + a*geometry.profileLength/2*geometry.profileAxis[0] + b*geometry.thickness/2*geometry.profilePerp[0],
      geometry.origin[1] + a*geometry.profileLength/2*geometry.profileAxis[1] + b*geometry.thickness/2*geometry.profilePerp[1],
    ]));
    const bounds = [Math.min(...corners.map(p=>p[0])),Math.min(...corners.map(p=>p[1])),Math.max(...corners.map(p=>p[0])),Math.max(...corners.map(p=>p[1]))] as [number,number,number,number];
    const sourceId = stepString(values?.get("SourceId") ?? "") || stepString(entity.args[0]) || String(entityId);
    slabs.push({ id:"ifc-slab-"+sourceId, levelId, bounds, elevationM:geometry.baseElevation, thicknessM:geometry.height, ...(materialByProduct.get(entityId)?{materialId:materialByProduct.get(entityId)}:{}) });
  }

  for (const [entityId, entity] of records) {
    if (entity.type !== "IFCROOF") continue;
    const points = productMeshPoints(records, entity), bounds = bounds3(points);
    if (!bounds || points.length < 4) { warnings.push("Roof #" + entityId + " was skipped: no supported triangulated Body geometry."); continue; }
    const [minX,minY,minZ] = bounds.min, [maxX,maxY,maxZ] = bounds.max;
    const spanX=maxX-minX, spanY=maxY-minY, rise=maxZ-minZ;
    if (spanX<=1e-6 || spanY<=1e-6 || rise<0) { warnings.push("Roof #" + entityId + " was skipped: degenerate tessellated bounds."); continue; }
    const eps=Math.max(1e-5,rise*1e-5);
    const high=points.filter(point=>point[2]>=maxZ-eps);
    const low=points.filter(point=>point[2]<=minZ+eps);
    let kind: RoofAssembly["kind"] | null = null, ridgeDirection: "x"|"z"|undefined;
    const midX=(minX+maxX)/2,midY=(minY+maxY)/2;
    const onBounds=(value:number,minimum:number,maximum:number)=>Math.abs(value-minimum)<eps||Math.abs(value-maximum)<eps;
    if (rise<=eps) {
      if(points.every(point=>onBounds(point[0],minX,maxX)&&onBounds(point[1],minY,maxY)))kind="flat";
    } else if (high.length>=2 &&
      Math.max(...high.map(p=>p[1]))-Math.min(...high.map(p=>p[1]))<eps &&
      Math.abs(high.reduce((sum,p)=>sum+p[1],0)/high.length-midY)<eps &&
      points.every(point=>onBounds(point[0],minX,maxX)&&(onBounds(point[1],minY,maxY)||Math.abs(point[1]-midY)<eps))) {
      kind="gable"; ridgeDirection="x";
    } else if (high.length>=2 &&
      Math.max(...high.map(p=>p[0]))-Math.min(...high.map(p=>p[0]))<eps &&
      Math.abs(high.reduce((sum,p)=>sum+p[0],0)/high.length-midX)<eps &&
      points.every(point=>onBounds(point[1],minY,maxY)&&(onBounds(point[0],minX,maxX)||Math.abs(point[0]-midX)<eps))) {
      kind="gable"; ridgeDirection="z";
    } else {
      const highAtMinY=high.every(point=>Math.abs(point[1]-minY)<eps);
      const lowAtMaxY=low.every(point=>Math.abs(point[1]-maxY)<eps);
      const axisAligned=points.every(point=>onBounds(point[0],minX,maxX)&&onBounds(point[1],minY,maxY));
      if (highAtMinY && lowAtMaxY && axisAligned) kind="mono-pitch";
      else if (high.every(point=>Math.abs(point[1]-maxY)<eps)) { warnings.push("Roof #" + entityId + " was skipped: mono-pitch high edge orientation is not representable without mirroring."); continue; }
    }
    if (!kind) { warnings.push("Roof #" + entityId + " was skipped: tessellation is not a supported flat, mono-pitch or symmetric gable surface."); continue; }
    const levelId = levelFor(entityId, minZ);
    if (!levelId) { warnings.push("Roof #" + entityId + " was skipped because its storey is ambiguous."); continue; }
    const sourceId = stepString(properties.get(entityId)?.get("SourceId") ?? "") || stepString(entity.args[0]) || String(entityId);
    roofs.push({ id:"ifc-roof-"+sourceId, levelId, kind, bounds:[minX,minY,maxX,maxY], riseM:rise, baseElevationM:minZ, overhangM:0, ridgeDirection, ...(materialByProduct.get(entityId)?{materialId:materialByProduct.get(entityId)}:{}) });
  }

  for (const [stairId, stairEntity] of records) {
    if (stairEntity.type !== "IFCSTAIR") continue;
    const childFlights = [...records.entries()].filter(([id,child]) => child.type === "IFCSTAIRFLIGHT" && aggregateParent.get(id) === stairId);
    if (!childFlights.length) { warnings.push("Stair #" + stairId + " was not imported: no aggregated IfcStairFlight geometry."); continue; }
    const stairProps = properties.get(stairId) ?? new Map<string,string>();
    const headroom = typedNumber(stairProps.get("HeadroomM"));
    const sourceId = stepString(stairProps.get("SourceId") ?? "") || stepString(stairEntity.args[0]) || String(stairId);
    if (!headroom || headroom <= 0) { warnings.push("Stair " + sourceId + " was not imported: explicit HeadroomM property is required by the native stair model and cannot be safely inferred."); continue; }
    const flightRecords = childFlights.map(([id,entity]) => {
      const mesh = productMeshPoints(records,entity), box = bounds3(mesh), props = properties.get(id) ?? new Map<string,string>();
      if (!box || mesh.length < 4) return null;
      const count = typedNumber(entity.args[8]) ?? typedNumber(props.get("RiserCount"));
      const riserHeight = typedNumber(entity.args[10]) ?? typedNumber(props.get("RiserHeightM"));
      const treadDepth = typedNumber(entity.args[11]) ?? typedNumber(props.get("TreadDepthM"));
      if (!count || !riserHeight || !treadDepth || count<=0 || riserHeight<=0 || treadDepth<=0) return null;
      const dx=box.max[0]-box.min[0],dy=box.max[1]-box.min[1],alongX=dx>=dy;
      const low=mesh.reduce((best,p)=>p[2]<best[2]?p:best,mesh[0]);
      const high=mesh.reduce((best,p)=>p[2]>best[2]?p:best,mesh[0]);
      const centerX=(box.min[0]+box.max[0])/2,centerY=(box.min[1]+box.max[1])/2;
      const start = alongX ? [high[0]>low[0]?box.min[0]:box.max[0],centerY] as const : [centerX,high[1]>low[1]?box.min[1]:box.max[1]] as const;
      const end = alongX ? [high[0]>low[0]?box.max[0]:box.min[0],centerY] as const : [centerX,high[1]>low[1]?box.max[1]:box.min[1]] as const;
      const run = Math.hypot(end[0]-start[0],end[1]-start[1]);
      if (Math.abs(run-count*treadDepth)>Math.max(0.03,run*0.03)) return null;
      return { id, entity, box, mesh, flight:{start,end,riserCount:count,treadDepth,riserHeight} as StairFlight,
        width:alongX?dy:dx, flightIndex:typedNumber(props.get("FlightIndex")) ?? Number.MAX_SAFE_INTEGER };
    }).filter((item): item is NonNullable<typeof item> => item!==null)
      .sort((a,b)=>a.flightIndex-b.flightIndex || a.id-b.id);
    if (!flightRecords.length || flightRecords.length!==childFlights.length) {
      warnings.push("Stair " + sourceId + " was not imported: one or more flights lack supported tessellation or reconciled riser/run metadata."); continue;
    }
    const totalBottom = Math.min(...flightRecords.map(item=>item.box.min[2]));
    const totalTop = Math.max(...flightRecords.map(item=>item.box.max[2]));
    const lowerLevelId = containingStorey.get(stairId) ?? nearestLevel(levels,totalBottom)?.id;
    const lowerLevel = levels.find(level=>level.id===lowerLevelId);
    const requestedTo = typedText(stairProps.get("ToLevelId"));
    const upperLevel = levels.find(level=>level.id===requestedTo) ?? nearestLevel(levels,totalTop,true);
    if (!lowerLevel || !upperLevel || upperLevel.id===lowerLevel.id) { warnings.push("Stair " + sourceId + " was not imported: lower/upper storeys cannot be resolved unambiguously from containment and flight elevations."); continue; }
    const allStairPoints = flightRecords.flatMap(item=>item.mesh);
    const stairBox = bounds3(allStairPoints)!;
    const width = Math.max(...flightRecords.map(item=>item.width));
    const flights = flightRecords.map(item=>item.flight);
    const totalRisers = flights.reduce((sum,item)=>sum+item.riserCount,0);
    const totalRun = flights.reduce((sum,item)=>sum+Math.hypot(item.end[0]-item.start[0],item.end[1]-item.start[1]),0);
    const riserHeight = flights.reduce((sum,item)=>sum+item.riserCount*item.riserHeight,0)/totalRisers;
    const treadDepth = totalRun/totalRisers;
    const landingRecords = [...records.entries()].filter(([childId,child]) => child.type === "IFCSLAB" && aggregateParent.get(childId) === stairId);
    const landings: StairLanding[] = [];
    for (const [landingId,landingEntity] of landingRecords) {
      const mesh=productMeshPoints(records,landingEntity),box=bounds3(mesh),landingProps=properties.get(landingId)??new Map<string,string>();
      if(!box)continue;
      landings.push({
        center:[(box.min[0]+box.max[0])/2,(box.min[1]+box.max[1])/2],
        width:box.max[0]-box.min[0],depth:box.max[1]-box.min[1],
        elevation:box.max[2]-lowerLevel.elevation,
        riserIndex:typedNumber(landingProps.get("RiserIndex"))??0,
      });
    }
    stairs.push({
      id:"ifc-stair-"+sourceId, fromLevelId:lowerLevel.id, toLevelId:upperLevel.id,
      start:flights[0]!.start, end:flights[flights.length-1]!.end, width,
      riserCount:totalRisers, treadDepth, riserHeight, headroom,
      flights, landings,
      openingBounds:[
        Math.min(stairBox.min[0],...landings.map(item=>item.center[0]-item.width/2)),
        Math.min(stairBox.min[1],...landings.map(item=>item.center[1]-item.depth/2)),
        Math.max(stairBox.max[0],...landings.map(item=>item.center[0]+item.width/2)),
        Math.max(stairBox.max[1],...landings.map(item=>item.center[1]+item.depth/2)),
      ],
    });
  }

  const mepClassMap: Record<string,{discipline:"electrical"|"water-supply"|"drainage"|"hvac"|"fire";kind:"distribution-board"|"light"|"socket"|"switch"|"cable"|"pump"|"tank"|"valve"|"pipe"|"drain"|"fixture"|"air-handler"|"duct"|"diffuser"|"exhaust-fan"|"detector"|"alarm"|"sprinkler"}> = {
    IFCCABLESEGMENT:{discipline:"electrical",kind:"cable"},
    IFCPIPESEGMENT:{discipline:"water-supply",kind:"pipe"},
    IFCDUCTSEGMENT:{discipline:"hvac",kind:"duct"},
    IFCELECTRICDISTRIBUTIONBOARD:{discipline:"electrical",kind:"distribution-board"},
    IFCLIGHTFIXTURE:{discipline:"electrical",kind:"light"},
    IFCOUTLET:{discipline:"electrical",kind:"socket"},
    IFCSWITCHINGDEVICE:{discipline:"electrical",kind:"switch"},
    IFCPUMP:{discipline:"water-supply",kind:"pump"},
    IFCTANK:{discipline:"water-supply",kind:"tank"},
    IFCVALVE:{discipline:"water-supply",kind:"valve"},
    IFCSANITARYTERMINAL:{discipline:"water-supply",kind:"fixture"},
    IFCUNITARYEQUIPMENT:{discipline:"hvac",kind:"air-handler"},
    IFCAIRTERMINAL:{discipline:"hvac",kind:"diffuser"},
    IFCFAN:{discipline:"hvac",kind:"exhaust-fan"},
    IFCSENSOR:{discipline:"fire",kind:"detector"},
    IFCALARM:{discipline:"fire",kind:"alarm"},
    IFCFIRESUPPRESSIONTERMINAL:{discipline:"fire",kind:"sprinkler"},
  };
  for(const [entityId,entity] of records){
    const mapping=mepClassMap[entity.type];
    if(!mapping)continue;
    const props=properties.get(entityId)??new Map<string,string>();
    const name=productName(entity,entity.type.replace(/^IFC/,""));
    const sourceId=typedText(props.get("SourceId"))||stepString(entity.args[0])||String(entityId);
    const routePoints=productPolylinePoints(records,entity);
    const toNative=(point:number[])=>[point[0],point[2],point[1]] as [number,number,number];
    const route=routePoints.slice(1).map((point,index)=>({start:toNative(routePoints[index]),end:toNative(point)}));
    const placement=productOrigin(records,ref(entity.args[5]));
    const elevation=routePoints.length?routePoints[0][2]:(placement?placement.origin[2]:0);
    const levelId=levelFor(entityId,elevation);
    if(!levelId){warnings.push("MEP product "+sourceId+" was skipped because its storey is ambiguous.");continue;}
    const disciplineText=typedText(props.get("Discipline"));
    const kindText=typedText(props.get("ComponentKind"));
    const disciplines=["electrical","water-supply","drainage","hvac","fire"];
    const kinds=["distribution-board","light","socket","switch","cable","pump","tank","valve","pipe","drain","fixture","air-handler","duct","diffuser","exhaust-fan","detector","alarm","sprinkler","fire-hose","extinguisher"];
    const discipline=disciplines.includes(disciplineText)?disciplineText as typeof mapping.discipline:mapping.discipline;
    const kind=kinds.includes(kindText)?kindText as typeof mapping.kind:mapping.kind;
    const unitText=typedText(props.get("Unit"));
    const unit=["each","m","m2","m3"].includes(unitText)?unitText as "each"|"m"|"m2"|"m3":(route.length?"m":undefined);
    const voltage=typedNumber(props.get("VoltageV"));
    const power=typedNumber(props.get("PowerW"));
    const current=typedNumber(props.get("CurrentA"));
    const diameter=typedNumber(props.get("NominalDiameterMm"));
    const flow=typedNumber(props.get("FlowM3PerS"));
    const fireClass=typedText(props.get("FireClassification"));
    mepComponents.push({
      id:"ifc-mep-"+sourceId,discipline,kind,levelId,name,
      ...(route.length?{route}:{}),
      ...(!route.length && entity.args[5] !== "$" && placement ? {position:[placement.origin[0],placement.origin[2],placement.origin[1]] as [number,number,number]} : {}),
      ...(unit?{unit}:{}),
      ...(voltage!==null||power!==null||current!==null?{electrical:{
        ...(voltage!==null&&voltage>0?{voltageV:voltage}:{}),
        ...(power!==null&&power>0?{powerW:power}:{}),
        ...(current!==null&&current>0?{currentA:current}:{}),
      }}:{}),
      ...(diameter!==null||flow!==null?{fluid:{
        ...(diameter!==null&&diameter>0?{nominalDiameterMm:diameter}:{}),
        ...(flow!==null&&flow>0?{flowM3PerS:flow}:{}),
      }}:{}),
      ...(fireClass?{fire:{classification:fireClass}}:{}),
    });
    if(["IFCCABLESEGMENT","IFCPIPESEGMENT","IFCDUCTSEGMENT"].includes(entity.type)&&!route.length)
      warnings.push("Routed MEP "+sourceId+" has no supported IfcPolyline Body and was imported as a semantic component without route geometry.");
  }
  const planPoints: number[][] = walls.flatMap(wall=>[wall.start,wall.end].map(point=>[point[0],point[1]]));
  const addRectBounds=(center:readonly [number,number],width:number,depth:number,degrees:number)=>{
    const angle=degrees*Math.PI/180,c=Math.cos(angle),s=Math.sin(angle);
    for(const a of [-1,1])for(const b of [-1,1])planPoints.push([
      center[0]+a*width/2*c-b*depth/2*s,
      center[1]+a*width/2*s+b*depth/2*c,
    ]);
  };
  for(const item of columns)addRectBounds(item.center,item.width,item.depth,item.rotationDegrees??0);
  for(const item of foundations)addRectBounds(item.center,item.width,item.depth,item.rotationDegrees??0);
  for(const item of beams){
    const dx=item.end[0]-item.start[0],dy=item.end[1]-item.start[1],length=Math.hypot(dx,dy);
    const nx=length>0?-dy/length*item.width/2:0,ny=length>0?dx/length*item.width/2:0;
    planPoints.push([item.start[0]-nx,item.start[1]-ny],[item.start[0]+nx,item.start[1]+ny],[item.end[0]-nx,item.end[1]-ny],[item.end[0]+nx,item.end[1]+ny]);
  }
  for(const item of [...slabs,...roofs])planPoints.push([item.bounds[0],item.bounds[1]],[item.bounds[2],item.bounds[3]]);
  for(const item of stairs)planPoints.push([item.openingBounds[0],item.openingBounds[1]],[item.openingBounds[2],item.openingBounds[3]]);
  for(const item of mepComponents){
    if(item.position)planPoints.push([item.position[0],item.position[2]]);
    for(const segment of item.route??[])planPoints.push([segment.start[0],segment.start[2]],[segment.end[0],segment.end[2]]);
  }
  const minX=Math.min(0,...planPoints.map(point=>point[0])),minZ=Math.min(0,...planPoints.map(point=>point[1]));
  const maxX=Math.max(1,...planPoints.map(point=>point[0])),maxZ=Math.max(1,...planPoints.map(point=>point[1]));
  const id = "ifc-project-" + (stepString(project.args[0]) || "imported");
  const structural: StructuralModel = { columns, beams, foundations };
  const systems: BuildingSystemsModel = { slabs, roofs, mepComponents };
  const building: BuildingModel = {
    id, name: projectName, units: "m", levels, walls, openings, stairs, rooms: [],
    ...(columns.length||beams.length||foundations.length?{structural}:{}),
    ...(slabs.length||roofs.length||mepComponents.length?{systems}:{}),
    siteBounds: [minX, minZ, maxX, maxZ],
  };
  if(!walls.length)warnings.push("No supported rectangular IfcWall Body geometry was imported.");
  if(!columns.length&&!beams.length&&!foundations.length)warnings.push("No supported structural column, beam or footing swept-solid geometry was imported.");
  if(!slabs.length)warnings.push("No supported rectangular IfcSlab Body geometry was imported.");
  if(!stairs.length)warnings.push("No complete native stair connections were imported; stair assemblies require aggregated flight meshes and an explicit HeadroomM property.");
  if(!roofs.length)warnings.push("No supported flat, mono-pitch or symmetric gable IfcRoof tessellation was imported.");
  if(!mepComponents.length)warnings.push("No recognized MEP product classes were imported.");
  warnings.push("Generic IFC import supports hosted rectangular void openings on mapped walls and direct IfcMaterial associations on mapped structural/slab/roof products. Unsupported fills, material layer/profile sets, spaces, arbitrary profiles, mapped representations, boolean clipping, non-metre units, ceilings and finishes are reported rather than fabricated.");
  return { building, warnings, imported: { storeys: storeyEntities.length, walls: walls.length, openings: openings.length, columns:columns.length, beams:beams.length, foundations:foundations.length, slabs:slabs.length, stairs:stairs.length, roofs:roofs.length, mepComponents:mepComponents.length } };
}
