import type { BuildingModel } from "./building";
import { ENGINEERING_DISCLAIMER, ENGINEERING_STATUS, GEOMETRY_DISCLAIMER } from "./engineering-status";
import { validateBuildingSystems } from "./building-systems";
import { validateStructuralModel } from "./structural-model";

export interface Ifc4ExportResult {
  text: string;
  schema: "IFC4";
  productCount: number;
  warnings: readonly string[];
}

function stepText(value: string): string {
  let encoded = "";
  for (const character of value) {
    const code = character.codePointAt(0)!;
    if (code > 0xffff) {
      const adjusted = code - 0x10000;
      encoded += "\\X2\\" + (0xd800 + (adjusted >> 10)).toString(16).padStart(4, "0") +
        (0xdc00 + (adjusted & 0x3ff)).toString(16).padStart(4, "0") + "\\X0\\";
    } else if (code === 0x5c || code > 0x7e || code < 0x20) {
      encoded += "\\X2\\" + code.toString(16).padStart(4, "0") + "\\X0\\";
    } else encoded += character === "'" ? "''" : character;
  }
  return "'" + encoded + "'";
}
function ifcGuid(source: string): string {
  const hash = (seed: bigint) => {
    let value = seed;
    for (let i = 0; i < source.length; i++) value = BigInt.asUintN(64, (value ^ BigInt(source.charCodeAt(i))) * 1099511628211n);
    return value;
  };
  let value = (hash(14695981039346656037n) << 64n) | hash(7809847782465536322n);
  value = (value & ~(15n << 76n)) | (5n << 76n);
  value = (value & ~(3n << 62n)) | (2n << 62n);
  const alphabet = "0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz_$";
  let result = "";
  for (let i = 0; i < 22; i++) { result = alphabet[Number(value & 63n)] + result; value >>= 6n; }
  return result;
}
function safeId(value: string): string {
  if (!value.trim()) throw new Error("IFC export encountered an empty source element ID");
  return value;
}

/**
 * IFC4 STEP exchange for the current canonical model.
 * Spatial and element semantics are represented with IFC4 entities and relationships.
 * A project-level SHS property set preserves the complete canonical source model for loss-aware
 * native re-import. Emitted Body geometry is intentionally limited to explicitly modelled primitives;
 * this is not a complete discipline exchange or generic IFC importer.
 */
export function exportBuildingToIfc4(building: BuildingModel): Ifc4ExportResult {
  if (building.units !== "m") throw new Error("IFC4 export requires canonical metre units");
  const systemIssues = validateBuildingSystems(building, building.systems ?? {});
  if (systemIssues.length) throw new Error("IFC4 export rejected invalid building systems: " + systemIssues.map(issue => issue.code + ":" + issue.elementId).join(", "));
  if (building.structural) {
    const structuralIssues = validateStructuralModel(building.structural, building.levels);
    if (structuralIssues.length) throw new Error("IFC4 export rejected invalid structural model: " + structuralIssues.map(issue => issue.code + ":" + issue.elementId).join(", "));
  }
  safeId(building.id);
  if (!building.name.trim()) throw new Error("IFC4 export requires a non-empty project name");
  const levelIds = new Set<string>();
  for (const level of building.levels) {
    safeId(level.id);
    if (levelIds.has(level.id) || !Number.isFinite(level.elevation)) throw new Error("IFC4 export requires unique storeys with finite elevations");
    levelIds.add(level.id);
  }
  const records: string[] = [];
  let next = 1;
  const add = (type: string, args: string) => { const id = next++; records.push(`#${id}=${type}(${args});`); return id; };
  const projectId = add("IFCPROJECT", `${stepText(ifcGuid(building.id + ":project"))},$,${stepText(building.name)},'Spatial Home Studio IFC4 exchange',$,$,$,(#2),#3`);
  add("IFCGEOMETRICREPRESENTATIONCONTEXT", "'Model','Model',3,1.E-5,#10,#11");
  add("IFCUNITASSIGNMENT", "(#4,#5,#6)");
  add("IFCSIUNIT", "*,.LENGTHUNIT.,$,.METRE.");
  add("IFCSIUNIT", "*,.AREAUNIT.,$,.SQUARE_METRE.");
  add("IFCSIUNIT", "*,.VOLUMEUNIT.,$,.CUBIC_METRE.");
  add("IFCCARTESIANPOINT", "(0.,0.,0.)");
  add("IFCDIRECTION", "(0.,0.,1.)");
  add("IFCDIRECTION", "(1.,0.,0.)");
  add("IFCAXIS2PLACEMENT3D", "#7,#8,#9");
  add("IFCDIRECTION", "(0.,1.,0.)");
  // The project, representation context and SI unit assignment now reference valid IFC4 entities.
  const siteId = add("IFCSITE", `${stepText(ifcGuid(building.id + ":site"))},$,'Site',$,$,$,$,$,.ELEMENT.`);
  const buildingId = add("IFCBUILDING", `${stepText(ifcGuid(building.id + ":building"))},$,${stepText(building.name)},$,$,$,$,$,.ELEMENT.`);
  const spatialIds = new Map<string, number>();
  for (const level of building.levels) spatialIds.set(level.id, add("IFCBUILDINGSTOREY", `${stepText(ifcGuid(building.id + ":level:" + level.id))},$,${stepText(level.name)},$,$,$,$,$,.ELEMENT.,${Number(level.elevation).toExponential()}`));
  const aggregate = (key: string, parent: number, children: readonly number[]) => {
    if (children.length) add("IFCRELAGGREGATES", `${stepText(ifcGuid(building.id + ":aggregate:" + key))},$,'Spatial decomposition',$,#${parent},(${children.map(id => "#" + id).join(",")})`);
  };
  aggregate("project-site", projectId, [siteId]);
  aggregate("site-building", siteId, [buildingId]);
  aggregate("building-storeys", buildingId, [...spatialIds.values()]);
  const productsByLevel = new Map<string, number[]>();
  const materialProducts = new Map<string, number[]>();
  const contain = (levelId: string, id: number) => {
    const list = productsByLevel.get(levelId) ?? []; list.push(id); productsByLevel.set(levelId, list);
  };
  const addProperties = (key: string, owner: number, values: Record<string, string | number | boolean>) => {
    const propertyIds = Object.entries(values).map(([name, value]) => {
      const typed = typeof value === "number" ? `IFCREAL(${Number(value).toExponential()})` : typeof value === "boolean" ? `IFCBOOLEAN(${value ? ".T." : ".F."})` : `IFCTEXT(${stepText(value)})`;
      return add("IFCPROPERTYSINGLEVALUE", `${stepText(name)},$,${typed},$`);
    });
    const pset = add("IFCPROPERTYSET", `${stepText(ifcGuid(building.id + ":pset:" + key))},$,${stepText("Pset_SpatialHomeStudio_" + key)},$,${propertyIds.map(id => "#" + id).join(",") ? "(" + propertyIds.map(id => "#" + id).join(",") + ")" : "()"}`);
    add("IFCRELDEFINESBYPROPERTIES", `${stepText(ifcGuid(building.id + ":pset-rel:" + key))},$,$,$,(#${owner}),#${pset}`);
  };
  const addSweptBox = (center: readonly [number, number, number], axisX: readonly [number, number, number], length: number, thickness: number, height: number) => {
    if (![...center, ...axisX, length, thickness, height].every(Number.isFinite) ||
        length <= 0 || thickness <= 0 || height <= 0) throw new Error("IFC swept-solid dimensions and placement must be finite and positive");
    const point = add("IFCCARTESIANPOINT", `(${center.map(value => value.toExponential()).join(",")})`);
    const zDirection = add("IFCDIRECTION", "(0.,0.,1.)");
    const xDirection = add("IFCDIRECTION", `(${axisX[0].toExponential()},${axisX[1].toExponential()},${axisX[2].toExponential()})`);
    const placementAxis = add("IFCAXIS2PLACEMENT3D", `#${point},#${zDirection},#${xDirection}`);
    const localPlacement = add("IFCLOCALPLACEMENT", `$,#${placementAxis}`);
    const profilePoint = add("IFCCARTESIANPOINT", "(0.,0.)");
    const profileDirection = add("IFCDIRECTION", "(1.,0.)");
    const profileAxis = add("IFCAXIS2PLACEMENT2D", `#${profilePoint},#${profileDirection}`);
    const profile = add("IFCRECTANGLEPROFILEDEF", `.AREA.,$,#${profileAxis},${length.toExponential()},${thickness.toExponential()}`);
    const solidPoint = add("IFCCARTESIANPOINT", "(0.,0.,0.)");
    const solidZ = add("IFCDIRECTION", "(0.,0.,1.)");
    const solidX = add("IFCDIRECTION", "(1.,0.,0.)");
    const solidAxis = add("IFCAXIS2PLACEMENT3D", `#${solidPoint},#${solidZ},#${solidX}`);
    const extrusionDirection = add("IFCDIRECTION", "(0.,0.,1.)");
    const solid = add("IFCEXTRUDEDAREASOLID", `#${profile},#${solidAxis},#${extrusionDirection},${height.toExponential()}`);
    const shape = add("IFCSHAPEREPRESENTATION", `#2,'Body','SweptSolid',(#${solid})`);
    const representation = add("IFCPRODUCTDEFINITIONSHAPE", `$,$,(#${shape})`);
    return { placement: localPlacement, representation };
  };
  const addProduct = (type: string, key: string, name: string, levelId: string, values: Record<string, string | number | boolean>, body?: { placement: number; representation: number }) => {
    safeId(key);
    if (!spatialIds.has(levelId)) throw new Error(`IFC product ${key} references an unknown storey ${levelId}`);
    const suffix = type === "IFCWALL" ? ".NOTDEFINED." :
      type === "IFCBUILDINGELEMENTPROXY" ? ".USERDEFINED." :
      type === "IFCSPACE" ? "$,.ELEMENT.,.INTERNAL.,$" :
      type === "IFCOPENINGELEMENT" ? ".OPENING." :
      type === "IFCDOOR" ? "$,$,.DOOR." :
      type === "IFCWINDOW" ? "$,$,.WINDOW." :
      type === "IFCCOLUMN" ? ".COLUMN." : type === "IFCBEAM" ? ".BEAM." :
      type === "IFCFOOTING" ? (values.FoundationKind === "strip" ? ".STRIP_FOOTING." : values.FoundationKind === "raft" ? ".USERDEFINED." : ".PAD_FOOTING.") : type === "IFCSLAB" ? (values.SlabType === "LANDING" ? ".LANDING." : ".FLOOR.") : type === "IFCROOF" ? ".NOTDEFINED." :
      type === "IFCSTAIR" ? ".STRAIGHT_RUN_STAIR." : type === "IFCSTAIRFLIGHT" ? [String(values.RiserCount ?? "$"), "$", String(values.RiserHeightM ?? "$"), String(values.TreadDepthM ?? "$"), ".STRAIGHT."].join(",") :
      type === "IFCCOVERING" ? ".CEILING." : type === "IFCCABLESEGMENT" ? ".CABLESEGMENT." :
      type === "IFCPIPESEGMENT" || type === "IFCDUCTSEGMENT" ? ".RIGIDSEGMENT." : ".NOTDEFINED.";
    const placementRef = body && body.placement > 0 ? "#" + body.placement : "$";
    const id = add(type, stepText(ifcGuid(building.id + ":" + key)) + ",$," + stepText(name) + ",$," +
      stepText("SpatialHomeStudio:" + key.split(":")[0]) + "," + placementRef + "," +
      (body && body.representation > 0 ? "#" + body.representation : "$") + ",$," + suffix);
    contain(levelId, id);
    const materialName = typeof values.MaterialId === "string" ? values.MaterialId.trim() : "";
    if (materialName) {
      const materialProductsForName = materialProducts.get(materialName) ?? [];
      materialProductsForName.push(id);
      materialProducts.set(materialName, materialProductsForName);
    }
    addProperties(key, id, { ...values, EngineeringStatus: ENGINEERING_STATUS, EngineeringStatusLabel: "PRELIMINARY_NOT_FOR_CONSTRUCTION", EngineeringDisclaimer: ENGINEERING_DISCLAIMER, GeometryDisclaimer: GEOMETRY_DISCLAIMER });
    return id;
  };
  const addPrism=(origin:readonly [number,number,number],axis:readonly [number,number,number],ref:readonly [number,number,number],width:number,depth:number,length:number)=>{
    if(![...origin,...axis,...ref,width,depth,length].every(Number.isFinite)||width<=0||depth<=0||length<=0)throw new Error("Invalid IFC prism");
    const norm=(v:readonly number[])=>Math.hypot(...v),zn=norm(axis),z=axis.map(v=>v/zn),dot=ref.reduce((s,v,i)=>s+v*z[i],0),xp=ref.map((v,i)=>v-dot*z[i]),xn=norm(xp);
    if(xn<=1e-9)throw new Error("Invalid IFC prism axis");
    const x=xp.map(v=>v/xn),p=add("IFCCARTESIANPOINT","("+origin.map(v=>v.toExponential()).join(",")+")"),zd=add("IFCDIRECTION","("+z.join(",")+")"),xd=add("IFCDIRECTION","("+x.join(",")+")");
    const a=add("IFCAXIS2PLACEMENT3D","#"+p+",#"+zd+",#"+xd),placement=add("IFCLOCALPLACEMENT","$,#"+a),p0=add("IFCCARTESIANPOINT","(0.,0.)"),d0=add("IFCDIRECTION","(1.,0.)"),a2=add("IFCAXIS2PLACEMENT2D","#"+p0+",#"+d0);
    const profile=add("IFCRECTANGLEPROFILEDEF",".AREA.,$,#"+a2+","+width.toExponential()+","+depth.toExponential()),o=add("IFCCARTESIANPOINT","(0.,0.,0.)"),vz=add("IFCDIRECTION","(0.,0.,1.)"),vx=add("IFCDIRECTION","(1.,0.,0.)"),a3=add("IFCAXIS2PLACEMENT3D","#"+o+",#"+vz+",#"+vx);
    const solid=add("IFCEXTRUDEDAREASOLID","#"+profile+",#"+a3+",#"+vz+","+length.toExponential()),shape=add("IFCSHAPEREPRESENTATION","#2,'Body','SweptSolid',(#"+solid+")");
    return {placement,representation:add("IFCPRODUCTDEFINITIONSHAPE","$,$,(#"+shape+")")};
  };
  const addPointPlacement=(position:readonly [number,number,number])=>{
    if(!position.every(Number.isFinite))throw new Error("Invalid IFC product placement");
    const point=add("IFCCARTESIANPOINT","("+position.map(value=>value.toExponential()).join(",")+")");
    const z=add("IFCDIRECTION","(0.,0.,1.)"),x=add("IFCDIRECTION","(1.,0.,0.)");
    const axis=add("IFCAXIS2PLACEMENT3D","#"+point+",#"+z+",#"+x);
    return add("IFCLOCALPLACEMENT","$,#"+axis);
  };
  const addPolylineBody=(route:readonly {start:readonly [number,number,number];end:readonly [number,number,number]}[])=>{
    if(!route.length)throw new Error("Empty IFC route");
    const toIfc=(p:readonly [number,number,number])=>[p[0],p[2],p[1]];
    const coords:number[][]=[toIfc(route[0].start)];for(const s of route){if(![...s.start,...s.end].every(Number.isFinite))throw new Error("Invalid IFC route");coords.push(toIfc(s.end));}
    const ids=coords.map(p=>add("IFCCARTESIANPOINT","("+p.map(v=>v.toExponential()).join(",")+")")),line=add("IFCPOLYLINE","("+ids.map(v=>"#"+v).join(",")+")"),shape=add("IFCSHAPEREPRESENTATION","#2,'Body','Curve3D',(#"+line+")");
    return {placement:0,representation:add("IFCPRODUCTDEFINITIONSHAPE","$,$,(#"+shape+")")};
  };
  const wallIds = new Map<string, number>();
  for (const wall of building.walls) {
    const level = building.levels.find(item => item.id === wall.levelId);
    if (!level) throw new Error(`Wall ${wall.id} references an unknown storey`);
    const dx = wall.end[0] - wall.start[0], dz = wall.end[1] - wall.start[1];
    const length = Math.hypot(dx, dz);
    if (!Number.isFinite(length) || length <= 1e-9) throw new Error(`Wall ${wall.id} has a degenerate baseline`);
    const body = addSweptBox([(wall.start[0] + wall.end[0]) / 2, (wall.start[1] + wall.end[1]) / 2, level.elevation], [dx / length, dz / length, 0], length, wall.thickness, wall.height);
    wallIds.set(wall.id, addProduct("IFCWALL", "wall:" + wall.id, wall.id, wall.levelId, {
      SourceId: wall.id, LevelId: wall.levelId, StartX: wall.start[0], StartZ: wall.start[1],
      EndX: wall.end[0], EndZ: wall.end[1], ThicknessM: wall.thickness, HeightM: wall.height, Role: wall.role,
      BaseElevationM: level.elevation,
    }, body));
  }
  for (const opening of building.openings) {
    const host = wallIds.get(opening.hostWallId);
    if (!host) throw new Error(`Opening ${opening.id} references missing host wall`);
    const levelId = building.walls.find(wall => wall.id === opening.hostWallId)!.levelId;
    const hostWall = building.walls.find(wall => wall.id === opening.hostWallId)!;
    const hostLevel = building.levels.find(level => level.id === levelId)!;
    const hostLength = Math.hypot(hostWall.end[0] - hostWall.start[0], hostWall.end[1] - hostWall.start[1]);
    if (!Number.isFinite(hostLength) || hostLength <= 1e-9 ||
        ![opening.offset, opening.width, opening.sillHeight, opening.height, hostWall.thickness, hostWall.height].every(Number.isFinite) ||
        opening.offset < 0 || opening.width <= 0 || opening.offset + opening.width > hostLength + 1e-7 ||
        opening.sillHeight < 0 || opening.height <= 0 || opening.sillHeight + opening.height > hostWall.height + 1e-7) {
      throw new Error(`Opening ${opening.id} has invalid host-relative geometry for IFC export`);
    }
    const ux = (hostWall.end[0] - hostWall.start[0]) / hostLength, uz = (hostWall.end[1] - hostWall.start[1]) / hostLength;
    const center: [number, number, number] = [
      hostWall.start[0] + ux * (opening.offset + opening.width / 2),
      hostWall.start[1] + uz * (opening.offset + opening.width / 2),
      hostLevel.elevation + opening.sillHeight,
    ];
    const openingBody = addSweptBox(center, [ux, uz, 0], opening.width, hostWall.thickness + 0.02, opening.height);
    const id = addProduct("IFCOPENINGELEMENT", "opening:" + opening.id, opening.id, levelId, {
      SourceId: opening.id, HostWallId: opening.hostWallId, Kind: opening.kind,
      OffsetM: opening.offset, WidthM: opening.width, SillHeightM: opening.sillHeight, HeightM: opening.height,
    }, openingBody);
    add("IFCRELVOIDSELEMENT", `${stepText(ifcGuid(building.id + ":void:" + opening.id))},$,$,$,#${host},#${id}`);
    const fillType = opening.kind === "door" ? "IFCDOOR" : "IFCWINDOW";
    const fillThickness = opening.kind === "door" ? 0.04 : 0.06;
    const fillBody = addSweptBox(center, [ux, uz, 0], opening.width, fillThickness, opening.height);
    const fillId = addProduct(fillType, opening.kind + ":" + opening.id, opening.id, levelId, {
      SourceId: opening.id, OpeningId: opening.id, Kind: opening.kind,
      WidthM: opening.width, HeightM: opening.height, SillHeightM: opening.sillHeight,
    }, fillBody);
    add("IFCRELFILLSELEMENT", `${stepText(ifcGuid(building.id + ":fill:" + opening.id))},$,$,$,#${id},#${fillId}`);
  }
  for (const room of building.rooms) addProduct("IFCSPACE", "space:" + room.id, room.name, room.levelId, {
    SourceId: room.id, LevelId: room.levelId, Name: room.name,
  });
  if (building.structural) {
    for(const item of building.structural.columns){const a=(item.rotationDegrees??0)*Math.PI/180,body=addPrism([item.center[0],item.center[1],item.baseElevation],[0,0,1],[Math.cos(a),Math.sin(a),0],item.width,item.depth,item.height);addProduct("IFCCOLUMN","column:"+item.id,item.id,item.levelId,{SourceId:item.id,MaterialId:item.materialId??"",SectionId:item.sectionId??"",WidthM:item.width,DepthM:item.depth,HeightM:item.height},body);}
    for(const item of building.structural.beams){const dx=item.end[0]-item.start[0],dz=item.end[1]-item.start[1],len=Math.hypot(dx,dz),roll=item.localAxisRollRadians??0;if(!Number.isFinite(len)||len<=1e-9||!Number.isFinite(roll))throw new Error("Invalid beam "+item.id);const baseRef:[number,number,number]=[-dz/len,dx/len,0];const ref:[number,number,number]=[baseRef[0]*Math.cos(roll),baseRef[1]*Math.cos(roll),Math.sin(roll)];const body=addPrism([item.start[0],item.start[1],item.baseElevation],[dx/len,dz/len,0],ref,item.width,item.depth,len);addProduct("IFCBEAM","beam:"+item.id,item.id,item.levelId,{SourceId:item.id,MaterialId:item.materialId??"",SectionId:item.sectionId??"",WidthM:item.width,DepthM:item.depth,LengthM:len},body);}
    for(const item of building.structural.foundations){const a=(item.rotationDegrees??0)*Math.PI/180,body=addPrism([item.center[0],item.center[1],item.baseElevation],[0,0,1],[Math.cos(a),Math.sin(a),0],item.width,item.depth,item.thickness);addProduct("IFCFOOTING","footing:"+item.id,item.id,item.levelId,{SourceId:item.id,FoundationKind:item.kind,MaterialId:item.materialId??"",WidthM:item.width,DepthM:item.depth,ThicknessM:item.thickness},body);}
  }
  for(const item of building.systems?.slabs??[]){
    const [x0,z0,x1,z1]=item.bounds;
    if(![x0,z0,x1,z1,item.elevationM,item.thicknessM].every(Number.isFinite)||x1<=x0||z1<=z0||item.thicknessM<=0)throw new Error("Invalid slab geometry "+item.id);
    const body=addPrism([(x0+x1)/2,(z0+z1)/2,item.elevationM],[0,0,1],[1,0,0],x1-x0,z1-z0,item.thicknessM);
    addProduct("IFCSLAB","slab:"+item.id,item.id,item.levelId,{SourceId:item.id,MaterialId:item.materialId??"",ThicknessM:item.thicknessM,PlanAreaM2:(x1-x0)*(z1-z0)},body);
  }
  for(const item of building.stairs){
    const lower=building.levels.find(level=>level.id===item.fromLevelId);
    const upper=building.levels.find(level=>level.id===item.toLevelId);
    if(!lower||!upper)throw new Error("Stair references an unknown storey: "+item.id);
    const stairId=addProduct("IFCSTAIR","stair:"+item.id,item.id,item.fromLevelId,{SourceId:item.id,ToLevelId:item.toLevelId,WidthM:item.width,RiserCount:item.riserCount,TreadDepthM:item.treadDepth,RiserHeightM:item.riserHeight,HeadroomM:item.headroom});
    const flights=item.flights??[],flightIds:number[]=[];
    let baseElevation=lower.elevation;
    for(let i=0;i<flights.length;i++){
      const flight=flights[i],dx=flight.end[0]-flight.start[0],dz=flight.end[1]-flight.start[1],length=Math.hypot(dx,dz),count=flight.riserCount;
      if(!Number.isFinite(length)||length<=1e-9||!Number.isSafeInteger(count)||count<=0||!Number.isFinite(flight.treadDepth)||flight.treadDepth<=0||!Number.isFinite(flight.riserHeight)||flight.riserHeight<=0)throw new Error("Invalid stair flight: "+item.id);
      if(Math.abs(length-count*flight.treadDepth)>Math.max(0.01,length*0.01))throw new Error("Stair flight run does not reconcile with riser count × tread depth: "+item.id);
      const ux=dx/length,uz=dz/length,sx=-uz*item.width/2,sy=ux*item.width/2,vertices:number[][]=[],faces:number[][]=[];
      for(let step=0;step<count;step++){
        const a=step*flight.treadDepth,b=(step+1)*flight.treadDepth,z0=baseElevation+step*flight.riserHeight,z1=baseElevation+(step+1)*flight.riserHeight;
        const x0=flight.start[0]+ux*a,y0=flight.start[1]+uz*a,x1=flight.start[0]+ux*b,y1=flight.start[1]+uz*b;
        let n=vertices.length+1;
        vertices.push([x0-sx,y0-sy,z1],[x1-sx,y1-sy,z1],[x1+sx,y1+sy,z1],[x0+sx,y0+sy,z1]);
        faces.push([n,n+1,n+2],[n,n+2,n+3]);
        n=vertices.length+1;
        vertices.push([x1-sx,y1-sy,z0],[x1+sx,y1+sy,z0],[x1+sx,y1+sy,z1],[x1-sx,y1-sy,z1]);
        faces.push([n,n+1,n+2],[n,n+2,n+3]);
      }
      const pointList=add("IFCCARTESIANPOINTLIST3D","("+vertices.map(p=>"("+p.map(v=>v.toExponential()).join(",")+")").join(",")+")");
      const mesh=add("IFCTRIANGULATEDFACESET","#"+pointList+",$,.F.,("+faces.map(face=>"("+face.join(",")+")").join(",")+")");
      const shape=add("IFCSHAPEREPRESENTATION","#2,'Body','Tessellation',(#"+mesh+")");
      const body={placement:0,representation:add("IFCPRODUCTDEFINITIONSHAPE","$,$,(#"+shape+")")};
      flightIds.push(addProduct("IFCSTAIRFLIGHT","stair-flight:"+item.id+":"+(i+1),item.id+" flight "+(i+1),item.fromLevelId,{SourceId:item.id,FlightIndex:i+1,RiserCount:count,RiserHeightM:flight.riserHeight,TreadDepthM:flight.treadDepth,RunM:length},body));
      baseElevation+=count*flight.riserHeight;
    }
    const landingIds:number[]=[];
    for(let i=0;i<(item.landings??[]).length;i++){
      const landing=item.landings![i];
      if(![...landing.center,landing.width,landing.depth,landing.elevation].every(Number.isFinite)||landing.width<=0||landing.depth<=0)throw new Error("Invalid stair landing: "+item.id);
      const z=lower.elevation+landing.elevation,x0=landing.center[0]-landing.width/2,x1=landing.center[0]+landing.width/2,y0=landing.center[1]-landing.depth/2,y1=landing.center[1]+landing.depth/2;
      const pts=add("IFCCARTESIANPOINTLIST3D","("+[[x0,y0,z],[x1,y0,z],[x1,y1,z],[x0,y1,z]].map(p=>"("+p.map(v=>v.toExponential()).join(",")+")").join(",")+")");
      const mesh=add("IFCTRIANGULATEDFACESET","#"+pts+",$,.F.,((1,2,3),(1,3,4))");
      const shape=add("IFCSHAPEREPRESENTATION","#2,'Body','Tessellation',(#"+mesh+")");
      const body={placement:0,representation:add("IFCPRODUCTDEFINITIONSHAPE","$,$,(#"+shape+")")};
      landingIds.push(addProduct("IFCSLAB","stair-landing:"+item.id+":"+(i+1),item.id+" landing "+(i+1),item.fromLevelId,{SourceId:item.id,LandingIndex:i+1,SlabType:"LANDING",WidthM:landing.width,DepthM:landing.depth,ElevationM:z,RiserIndex:landing.riserIndex},body));
    }
    if(flightIds.length)aggregate("stair-flights:"+item.id,stairId,flightIds);
    if(landingIds.length)aggregate("stair-landings:"+item.id,stairId,landingIds);
  }
  for(const item of building.systems?.roofs??[]){const level=building.levels.find(l=>l.id===item.levelId);if(!level)throw new Error("Unknown roof level "+item.id);const [x0,z0,x1,z1]=item.bounds,r=item.riseM,o=item.overhangM;if(![x0,z0,x1,z1,r,o,...(item.baseElevationM===undefined?[]:[item.baseElevationM])].every(Number.isFinite)||x1<=x0||z1<=z0||r<0||o<0)throw new Error("Invalid roof "+item.id);const xa=x0-o,xb=x1+o,za=z0-o,zb=z1+o,b=item.baseElevationM??(level.elevation+level.floorToFloor);let v:number[][],faces:number[][];if(item.kind==="flat"){v=[[xa,za,b],[xb,za,b],[xb,zb,b],[xa,zb,b]];faces=[[1,2,3],[1,3,4]];}else if(item.kind==="mono-pitch"){v=[[xa,za,b+r],[xb,za,b+r],[xb,zb,b],[xa,zb,b]];faces=[[1,2,3],[1,3,4]];}else if(item.ridgeDirection==="x"){v=[[xa,za,b],[xb,za,b],[xb,zb,b],[xa,zb,b],[xa,(za+zb)/2,b+r],[xb,(za+zb)/2,b+r]];faces=[[1,2,6],[1,6,5],[5,6,3],[5,3,4]];}else{v=[[xa,za,b],[xb,za,b],[xb,zb,b],[xa,zb,b],[(xa+xb)/2,za,b+r],[(xa+xb)/2,zb,b+r]];faces=[[1,2,5],[2,3,6],[2,6,5],[5,6,4]];}const pts=add("IFCCARTESIANPOINTLIST3D","("+v.map(p=>"("+p.map(n=>n.toExponential()).join(",")+")").join(",")+")"),mesh=add("IFCTRIANGULATEDFACESET","#"+pts+",$,.F.,("+faces.map(face=>"("+face.join(",")+")").join(",")+")"),shape=add("IFCSHAPEREPRESENTATION","#2,'Body','Tessellation',(#"+mesh+")"),body={placement:0,representation:add("IFCPRODUCTDEFINITIONSHAPE","$,$,(#"+shape+")")};addProduct("IFCROOF","roof:"+item.id,item.id,item.levelId,{SourceId:item.id,RoofKind:item.kind,MaterialId:item.materialId??"",RiseM:r,OverhangM:o},body);}
  for(const item of building.systems?.ceilings??[])addProduct("IFCCOVERING","ceiling:"+item.id,item.id,item.levelId,{SourceId:item.id,CoveringType:"CEILING",ElevationM:item.elevationM,MaterialId:item.materialId??""});
  for(const item of building.systems?.mepComponents??[]){
    const body=item.route?.length?addPolylineBody(item.route):item.position?{placement:addPointPlacement([item.position[0],item.position[2],item.position[1]]),representation:0}:undefined;
    const entityByKind:Record<string,string>={"cable":"IFCCABLESEGMENT","pipe":"IFCPIPESEGMENT","drain":"IFCPIPESEGMENT","duct":"IFCDUCTSEGMENT","distribution-board":"IFCELECTRICDISTRIBUTIONBOARD","light":"IFCLIGHTFIXTURE","socket":"IFCOUTLET","switch":"IFCSWITCHINGDEVICE","pump":"IFCPUMP","tank":"IFCTANK","valve":"IFCVALVE","fixture":"IFCSANITARYTERMINAL","air-handler":"IFCUNITARYEQUIPMENT","diffuser":"IFCAIRTERMINAL","exhaust-fan":"IFCFAN","detector":"IFCSENSOR","alarm":"IFCALARM","sprinkler":"IFCFIRESUPPRESSIONTERMINAL","fire-hose":"IFCFIRESUPPRESSIONTERMINAL","extinguisher":"IFCFIRESUPPRESSIONTERMINAL"};
    const type=entityByKind[item.kind]??"IFCBUILDINGELEMENTPROXY";
    if(["IFCCABLESEGMENT","IFCPIPESEGMENT","IFCDUCTSEGMENT"].includes(type)&&!body)throw new Error("Missing MEP route "+item.id);
    addProduct(type,"mep:"+item.id,item.name,item.levelId,{SourceId:item.id,Discipline:item.discipline,ComponentKind:item.kind,Unit:item.unit??"",VoltageV:item.electrical?.voltageV??0,PowerW:item.electrical?.powerW??0,CurrentA:item.electrical?.currentA??0,NominalDiameterMm:item.fluid?.nominalDiameterMm??0,FlowM3PerS:item.fluid?.flowM3PerS??item.air?.flowM3PerS??0,FireClassification:item.fire?.classification??""},body);
  }
  for (const [materialName, productIds] of materialProducts) {
    const material = add("IFCMATERIAL", `${stepText(materialName)},$,import type { BuildingModel } from "./building";
import { validateBuildingSystems } from "./building-systems";
import { validateStructuralModel } from "./structural-model";

export interface Ifc4ExportResult {
  text: string;
  schema: "IFC4";
  productCount: number;
  warnings: readonly string[];
}

function stepText(value: string): string {
  let encoded = "";
  for (const character of value) {
    const code = character.codePointAt(0)!;
    if (code > 0xffff) {
      const adjusted = code - 0x10000;
      encoded += "\\X2\\" + (0xd800 + (adjusted >> 10)).toString(16).padStart(4, "0") +
        (0xdc00 + (adjusted & 0x3ff)).toString(16).padStart(4, "0") + "\\X0\\";
    } else if (code === 0x5c || code > 0x7e || code < 0x20) {
      encoded += "\\X2\\" + code.toString(16).padStart(4, "0") + "\\X0\\";
    } else encoded += character === "'" ? "''" : character;
  }
  return "'" + encoded + "'";
}
function ifcGuid(source: string): string {
  const hash = (seed: bigint) => {
    let value = seed;
    for (let i = 0; i < source.length; i++) value = BigInt.asUintN(64, (value ^ BigInt(source.charCodeAt(i))) * 1099511628211n);
    return value;
  };
  let value = (hash(14695981039346656037n) << 64n) | hash(7809847782465536322n);
  value = (value & ~(15n << 76n)) | (5n << 76n);
  value = (value & ~(3n << 62n)) | (2n << 62n);
  const alphabet = "0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz_$";
  let result = "";
  for (let i = 0; i < 22; i++) { result = alphabet[Number(value & 63n)] + result; value >>= 6n; }
  return result;
}
function safeId(value: string): string {
  if (!value.trim()) throw new Error("IFC export encountered an empty source element ID");
  return value;
}

/**
 * IFC4 STEP exchange for the current canonical model.
 * Spatial and element semantics are represented with IFC4 entities and relationships.
 * A project-level SHS property set preserves the complete canonical source model for loss-aware
 * native re-import. Emitted Body geometry is intentionally limited to explicitly modelled primitives;
 * this is not a complete discipline exchange or generic IFC importer.
 */
export function exportBuildingToIfc4(building: BuildingModel): Ifc4ExportResult {
  if (building.units !== "m") throw new Error("IFC4 export requires canonical metre units");
  const systemIssues = validateBuildingSystems(building, building.systems ?? {});
  if (systemIssues.length) throw new Error("IFC4 export rejected invalid building systems: " + systemIssues.map(issue => issue.code + ":" + issue.elementId).join(", "));
  if (building.structural) {
    const structuralIssues = validateStructuralModel(building.structural, building.levels);
    if (structuralIssues.length) throw new Error("IFC4 export rejected invalid structural model: " + structuralIssues.map(issue => issue.code + ":" + issue.elementId).join(", "));
  }
  safeId(building.id);
  if (!building.name.trim()) throw new Error("IFC4 export requires a non-empty project name");
  const levelIds = new Set<string>();
  for (const level of building.levels) {
    safeId(level.id);
    if (levelIds.has(level.id) || !Number.isFinite(level.elevation)) throw new Error("IFC4 export requires unique storeys with finite elevations");
    levelIds.add(level.id);
  }
  const records: string[] = [];
  let next = 1;
  const add = (type: string, args: string) => { const id = next++; records.push(`#${id}=${type}(${args});`); return id; };
  const projectId = add("IFCPROJECT", `${stepText(ifcGuid(building.id + ":project"))},$,${stepText(building.name)},'Spatial Home Studio IFC4 exchange',$,$,$,(#2),#3`);
  add("IFCGEOMETRICREPRESENTATIONCONTEXT", "'Model','Model',3,1.E-5,#10,#11");
  add("IFCUNITASSIGNMENT", "(#4,#5,#6)");
  add("IFCSIUNIT", "*,.LENGTHUNIT.,$,.METRE.");
  add("IFCSIUNIT", "*,.AREAUNIT.,$,.SQUARE_METRE.");
  add("IFCSIUNIT", "*,.VOLUMEUNIT.,$,.CUBIC_METRE.");
  add("IFCCARTESIANPOINT", "(0.,0.,0.)");
  add("IFCDIRECTION", "(0.,0.,1.)");
  add("IFCDIRECTION", "(1.,0.,0.)");
  add("IFCAXIS2PLACEMENT3D", "#7,#8,#9");
  add("IFCDIRECTION", "(0.,1.,0.)");
  // The project, representation context and SI unit assignment now reference valid IFC4 entities.
  const siteId = add("IFCSITE", `${stepText(ifcGuid(building.id + ":site"))},$,'Site',$,$,$,$,$,.ELEMENT.`);
  const buildingId = add("IFCBUILDING", `${stepText(ifcGuid(building.id + ":building"))},$,${stepText(building.name)},$,$,$,$,$,.ELEMENT.`);
  const spatialIds = new Map<string, number>();
  for (const level of building.levels) spatialIds.set(level.id, add("IFCBUILDINGSTOREY", `${stepText(ifcGuid(building.id + ":level:" + level.id))},$,${stepText(level.name)},$,$,$,$,$,.ELEMENT.,${Number(level.elevation).toExponential()}`));
  const aggregate = (key: string, parent: number, children: readonly number[]) => {
    if (children.length) add("IFCRELAGGREGATES", `${stepText(ifcGuid(building.id + ":aggregate:" + key))},$,'Spatial decomposition',$,#${parent},(${children.map(id => "#" + id).join(",")})`);
  };
  aggregate("project-site", projectId, [siteId]);
  aggregate("site-building", siteId, [buildingId]);
  aggregate("building-storeys", buildingId, [...spatialIds.values()]);
  const productsByLevel = new Map<string, number[]>();
  const materialProducts = new Map<string, number[]>();
  const contain = (levelId: string, id: number) => {
    const list = productsByLevel.get(levelId) ?? []; list.push(id); productsByLevel.set(levelId, list);
  };
  const addProperties = (key: string, owner: number, values: Record<string, string | number | boolean>) => {
    const propertyIds = Object.entries(values).map(([name, value]) => {
      const typed = typeof value === "number" ? `IFCREAL(${Number(value).toExponential()})` : typeof value === "boolean" ? `IFCBOOLEAN(${value ? ".T." : ".F."})` : `IFCTEXT(${stepText(value)})`;
      return add("IFCPROPERTYSINGLEVALUE", `${stepText(name)},$,${typed},$`);
    });
    const pset = add("IFCPROPERTYSET", `${stepText(ifcGuid(building.id + ":pset:" + key))},$,${stepText("Pset_SpatialHomeStudio_" + key)},$,${propertyIds.map(id => "#" + id).join(",") ? "(" + propertyIds.map(id => "#" + id).join(",") + ")" : "()"}`);
    add("IFCRELDEFINESBYPROPERTIES", `${stepText(ifcGuid(building.id + ":pset-rel:" + key))},$,$,$,(#${owner}),#${pset}`);
  };
  const addSweptBox = (center: readonly [number, number, number], axisX: readonly [number, number, number], length: number, thickness: number, height: number) => {
    if (![...center, ...axisX, length, thickness, height].every(Number.isFinite) ||
        length <= 0 || thickness <= 0 || height <= 0) throw new Error("IFC swept-solid dimensions and placement must be finite and positive");
    const point = add("IFCCARTESIANPOINT", `(${center.map(value => value.toExponential()).join(",")})`);
    const zDirection = add("IFCDIRECTION", "(0.,0.,1.)");
    const xDirection = add("IFCDIRECTION", `(${axisX[0].toExponential()},${axisX[1].toExponential()},${axisX[2].toExponential()})`);
    const placementAxis = add("IFCAXIS2PLACEMENT3D", `#${point},#${zDirection},#${xDirection}`);
    const localPlacement = add("IFCLOCALPLACEMENT", `$,#${placementAxis}`);
    const profilePoint = add("IFCCARTESIANPOINT", "(0.,0.)");
    const profileDirection = add("IFCDIRECTION", "(1.,0.)");
    const profileAxis = add("IFCAXIS2PLACEMENT2D", `#${profilePoint},#${profileDirection}`);
    const profile = add("IFCRECTANGLEPROFILEDEF", `.AREA.,$,#${profileAxis},${length.toExponential()},${thickness.toExponential()}`);
    const solidPoint = add("IFCCARTESIANPOINT", "(0.,0.,0.)");
    const solidZ = add("IFCDIRECTION", "(0.,0.,1.)");
    const solidX = add("IFCDIRECTION", "(1.,0.,0.)");
    const solidAxis = add("IFCAXIS2PLACEMENT3D", `#${solidPoint},#${solidZ},#${solidX}`);
    const extrusionDirection = add("IFCDIRECTION", "(0.,0.,1.)");
    const solid = add("IFCEXTRUDEDAREASOLID", `#${profile},#${solidAxis},#${extrusionDirection},${height.toExponential()}`);
    const shape = add("IFCSHAPEREPRESENTATION", `#2,'Body','SweptSolid',(#${solid})`);
    const representation = add("IFCPRODUCTDEFINITIONSHAPE", `$,$,(#${shape})`);
    return { placement: localPlacement, representation };
  };
  const addProduct = (type: string, key: string, name: string, levelId: string, values: Record<string, string | number | boolean>, body?: { placement: number; representation: number }) => {
    safeId(key);
    if (!spatialIds.has(levelId)) throw new Error(`IFC product ${key} references an unknown storey ${levelId}`);
    const suffix = type === "IFCWALL" ? ".NOTDEFINED." :
      type === "IFCBUILDINGELEMENTPROXY" ? ".USERDEFINED." :
      type === "IFCSPACE" ? "$,.ELEMENT.,.INTERNAL.,$" :
      type === "IFCOPENINGELEMENT" ? ".OPENING." :
      type === "IFCDOOR" ? "$,$,.DOOR." :
      type === "IFCWINDOW" ? "$,$,.WINDOW." :
      type === "IFCCOLUMN" ? ".COLUMN." : type === "IFCBEAM" ? ".BEAM." :
      type === "IFCFOOTING" ? (values.FoundationKind === "strip" ? ".STRIP_FOOTING." : values.FoundationKind === "raft" ? ".USERDEFINED." : ".PAD_FOOTING.") : type === "IFCSLAB" ? (values.SlabType === "LANDING" ? ".LANDING." : ".FLOOR.") : type === "IFCROOF" ? ".NOTDEFINED." :
      type === "IFCSTAIR" ? ".STRAIGHT_RUN_STAIR." : type === "IFCSTAIRFLIGHT" ? [String(values.RiserCount ?? "$"), "$", String(values.RiserHeightM ?? "$"), String(values.TreadDepthM ?? "$"), ".STRAIGHT."].join(",") :
      type === "IFCCOVERING" ? ".CEILING." : type === "IFCCABLESEGMENT" ? ".CABLESEGMENT." :
      type === "IFCPIPESEGMENT" || type === "IFCDUCTSEGMENT" ? ".RIGIDSEGMENT." : ".NOTDEFINED.";
    const placementRef = body && body.placement > 0 ? "#" + body.placement : "$";
    const id = add(type, stepText(ifcGuid(building.id + ":" + key)) + ",$," + stepText(name) + ",$," +
      stepText("SpatialHomeStudio:" + key.split(":")[0]) + "," + placementRef + "," +
      (body && body.representation > 0 ? "#" + body.representation : "$") + ",$," + suffix);
    contain(levelId, id);
    const materialName = typeof values.MaterialId === "string" ? values.MaterialId.trim() : "";
    if (materialName) {
      const materialProductsForName = materialProducts.get(materialName) ?? [];
      materialProductsForName.push(id);
      materialProducts.set(materialName, materialProductsForName);
    }
    addProperties(key, id, values);
    return id;
  };
  const addPrism=(origin:readonly [number,number,number],axis:readonly [number,number,number],ref:readonly [number,number,number],width:number,depth:number,length:number)=>{
    if(![...origin,...axis,...ref,width,depth,length].every(Number.isFinite)||width<=0||depth<=0||length<=0)throw new Error("Invalid IFC prism");
    const norm=(v:readonly number[])=>Math.hypot(...v),zn=norm(axis),z=axis.map(v=>v/zn),dot=ref.reduce((s,v,i)=>s+v*z[i],0),xp=ref.map((v,i)=>v-dot*z[i]),xn=norm(xp);
    if(xn<=1e-9)throw new Error("Invalid IFC prism axis");
    const x=xp.map(v=>v/xn),p=add("IFCCARTESIANPOINT","("+origin.map(v=>v.toExponential()).join(",")+")"),zd=add("IFCDIRECTION","("+z.join(",")+")"),xd=add("IFCDIRECTION","("+x.join(",")+")");
    const a=add("IFCAXIS2PLACEMENT3D","#"+p+",#"+zd+",#"+xd),placement=add("IFCLOCALPLACEMENT","$,#"+a),p0=add("IFCCARTESIANPOINT","(0.,0.)"),d0=add("IFCDIRECTION","(1.,0.)"),a2=add("IFCAXIS2PLACEMENT2D","#"+p0+",#"+d0);
    const profile=add("IFCRECTANGLEPROFILEDEF",".AREA.,$,#"+a2+","+width.toExponential()+","+depth.toExponential()),o=add("IFCCARTESIANPOINT","(0.,0.,0.)"),vz=add("IFCDIRECTION","(0.,0.,1.)"),vx=add("IFCDIRECTION","(1.,0.,0.)"),a3=add("IFCAXIS2PLACEMENT3D","#"+o+",#"+vz+",#"+vx);
    const solid=add("IFCEXTRUDEDAREASOLID","#"+profile+",#"+a3+",#"+vz+","+length.toExponential()),shape=add("IFCSHAPEREPRESENTATION","#2,'Body','SweptSolid',(#"+solid+")");
    return {placement,representation:add("IFCPRODUCTDEFINITIONSHAPE","$,$,(#"+shape+")")};
  };
  const addPointPlacement=(position:readonly [number,number,number])=>{
    if(!position.every(Number.isFinite))throw new Error("Invalid IFC product placement");
    const point=add("IFCCARTESIANPOINT","("+position.map(value=>value.toExponential()).join(",")+")");
    const z=add("IFCDIRECTION","(0.,0.,1.)"),x=add("IFCDIRECTION","(1.,0.,0.)");
    const axis=add("IFCAXIS2PLACEMENT3D","#"+point+",#"+z+",#"+x);
    return add("IFCLOCALPLACEMENT","$,#"+axis);
  };
  const addPolylineBody=(route:readonly {start:readonly [number,number,number];end:readonly [number,number,number]}[])=>{
    if(!route.length)throw new Error("Empty IFC route");
    const toIfc=(p:readonly [number,number,number])=>[p[0],p[2],p[1]];
    const coords:number[][]=[toIfc(route[0].start)];for(const s of route){if(![...s.start,...s.end].every(Number.isFinite))throw new Error("Invalid IFC route");coords.push(toIfc(s.end));}
    const ids=coords.map(p=>add("IFCCARTESIANPOINT","("+p.map(v=>v.toExponential()).join(",")+")")),line=add("IFCPOLYLINE","("+ids.map(v=>"#"+v).join(",")+")"),shape=add("IFCSHAPEREPRESENTATION","#2,'Body','Curve3D',(#"+line+")");
    return {placement:0,representation:add("IFCPRODUCTDEFINITIONSHAPE","$,$,(#"+shape+")")};
  };
  const wallIds = new Map<string, number>();
  for (const wall of building.walls) {
    const level = building.levels.find(item => item.id === wall.levelId);
    if (!level) throw new Error(`Wall ${wall.id} references an unknown storey`);
    const dx = wall.end[0] - wall.start[0], dz = wall.end[1] - wall.start[1];
    const length = Math.hypot(dx, dz);
    if (!Number.isFinite(length) || length <= 1e-9) throw new Error(`Wall ${wall.id} has a degenerate baseline`);
    const body = addSweptBox([(wall.start[0] + wall.end[0]) / 2, (wall.start[1] + wall.end[1]) / 2, level.elevation], [dx / length, dz / length, 0], length, wall.thickness, wall.height);
    wallIds.set(wall.id, addProduct("IFCWALL", "wall:" + wall.id, wall.id, wall.levelId, {
      SourceId: wall.id, LevelId: wall.levelId, StartX: wall.start[0], StartZ: wall.start[1],
      EndX: wall.end[0], EndZ: wall.end[1], ThicknessM: wall.thickness, HeightM: wall.height, Role: wall.role,
      BaseElevationM: level.elevation,
    }, body));
  }
  for (const opening of building.openings) {
    const host = wallIds.get(opening.hostWallId);
    if (!host) throw new Error(`Opening ${opening.id} references missing host wall`);
    const levelId = building.walls.find(wall => wall.id === opening.hostWallId)!.levelId;
    const hostWall = building.walls.find(wall => wall.id === opening.hostWallId)!;
    const hostLevel = building.levels.find(level => level.id === levelId)!;
    const hostLength = Math.hypot(hostWall.end[0] - hostWall.start[0], hostWall.end[1] - hostWall.start[1]);
    if (!Number.isFinite(hostLength) || hostLength <= 1e-9 ||
        ![opening.offset, opening.width, opening.sillHeight, opening.height, hostWall.thickness, hostWall.height].every(Number.isFinite) ||
        opening.offset < 0 || opening.width <= 0 || opening.offset + opening.width > hostLength + 1e-7 ||
        opening.sillHeight < 0 || opening.height <= 0 || opening.sillHeight + opening.height > hostWall.height + 1e-7) {
      throw new Error(`Opening ${opening.id} has invalid host-relative geometry for IFC export`);
    }
    const ux = (hostWall.end[0] - hostWall.start[0]) / hostLength, uz = (hostWall.end[1] - hostWall.start[1]) / hostLength;
    const center: [number, number, number] = [
      hostWall.start[0] + ux * (opening.offset + opening.width / 2),
      hostWall.start[1] + uz * (opening.offset + opening.width / 2),
      hostLevel.elevation + opening.sillHeight,
    ];
    const openingBody = addSweptBox(center, [ux, uz, 0], opening.width, hostWall.thickness + 0.02, opening.height);
    const id = addProduct("IFCOPENINGELEMENT", "opening:" + opening.id, opening.id, levelId, {
      SourceId: opening.id, HostWallId: opening.hostWallId, Kind: opening.kind,
      OffsetM: opening.offset, WidthM: opening.width, SillHeightM: opening.sillHeight, HeightM: opening.height,
    }, openingBody);
    add("IFCRELVOIDSELEMENT", `${stepText(ifcGuid(building.id + ":void:" + opening.id))},$,$,$,#${host},#${id}`);
    const fillType = opening.kind === "door" ? "IFCDOOR" : "IFCWINDOW";
    const fillThickness = opening.kind === "door" ? 0.04 : 0.06;
    const fillBody = addSweptBox(center, [ux, uz, 0], opening.width, fillThickness, opening.height);
    const fillId = addProduct(fillType, opening.kind + ":" + opening.id, opening.id, levelId, {
      SourceId: opening.id, OpeningId: opening.id, Kind: opening.kind,
      WidthM: opening.width, HeightM: opening.height, SillHeightM: opening.sillHeight,
    }, fillBody);
    add("IFCRELFILLSELEMENT", `${stepText(ifcGuid(building.id + ":fill:" + opening.id))},$,$,$,#${id},#${fillId}`);
  }
  for (const room of building.rooms) addProduct("IFCSPACE", "space:" + room.id, room.name, room.levelId, {
    SourceId: room.id, LevelId: room.levelId, Name: room.name,
  });
  if (building.structural) {
    for(const item of building.structural.columns){const a=(item.rotationDegrees??0)*Math.PI/180,body=addPrism([item.center[0],item.center[1],item.baseElevation],[0,0,1],[Math.cos(a),Math.sin(a),0],item.width,item.depth,item.height);addProduct("IFCCOLUMN","column:"+item.id,item.id,item.levelId,{SourceId:item.id,MaterialId:item.materialId??"",SectionId:item.sectionId??"",WidthM:item.width,DepthM:item.depth,HeightM:item.height},body);}
    for(const item of building.structural.beams){const dx=item.end[0]-item.start[0],dz=item.end[1]-item.start[1],len=Math.hypot(dx,dz),roll=item.localAxisRollRadians??0;if(!Number.isFinite(len)||len<=1e-9||!Number.isFinite(roll))throw new Error("Invalid beam "+item.id);const baseRef:[number,number,number]=[-dz/len,dx/len,0];const ref:[number,number,number]=[baseRef[0]*Math.cos(roll),baseRef[1]*Math.cos(roll),Math.sin(roll)];const body=addPrism([item.start[0],item.start[1],item.baseElevation],[dx/len,dz/len,0],ref,item.width,item.depth,len);addProduct("IFCBEAM","beam:"+item.id,item.id,item.levelId,{SourceId:item.id,MaterialId:item.materialId??"",SectionId:item.sectionId??"",WidthM:item.width,DepthM:item.depth,LengthM:len},body);}
    for(const item of building.structural.foundations){const a=(item.rotationDegrees??0)*Math.PI/180,body=addPrism([item.center[0],item.center[1],item.baseElevation],[0,0,1],[Math.cos(a),Math.sin(a),0],item.width,item.depth,item.thickness);addProduct("IFCFOOTING","footing:"+item.id,item.id,item.levelId,{SourceId:item.id,FoundationKind:item.kind,MaterialId:item.materialId??"",WidthM:item.width,DepthM:item.depth,ThicknessM:item.thickness},body);}
  }
  for(const item of building.systems?.slabs??[]){
    const [x0,z0,x1,z1]=item.bounds;
    if(![x0,z0,x1,z1,item.elevationM,item.thicknessM].every(Number.isFinite)||x1<=x0||z1<=z0||item.thicknessM<=0)throw new Error("Invalid slab geometry "+item.id);
    const body=addPrism([(x0+x1)/2,(z0+z1)/2,item.elevationM],[0,0,1],[1,0,0],x1-x0,z1-z0,item.thicknessM);
    addProduct("IFCSLAB","slab:"+item.id,item.id,item.levelId,{SourceId:item.id,MaterialId:item.materialId??"",ThicknessM:item.thicknessM,PlanAreaM2:(x1-x0)*(z1-z0)},body);
  }
  for(const item of building.stairs){
    const lower=building.levels.find(level=>level.id===item.fromLevelId);
    const upper=building.levels.find(level=>level.id===item.toLevelId);
    if(!lower||!upper)throw new Error("Stair references an unknown storey: "+item.id);
    const stairId=addProduct("IFCSTAIR","stair:"+item.id,item.id,item.fromLevelId,{SourceId:item.id,ToLevelId:item.toLevelId,WidthM:item.width,RiserCount:item.riserCount,TreadDepthM:item.treadDepth,RiserHeightM:item.riserHeight,HeadroomM:item.headroom});
    const flights=item.flights??[],flightIds:number[]=[];
    let baseElevation=lower.elevation;
    for(let i=0;i<flights.length;i++){
      const flight=flights[i],dx=flight.end[0]-flight.start[0],dz=flight.end[1]-flight.start[1],length=Math.hypot(dx,dz),count=flight.riserCount;
      if(!Number.isFinite(length)||length<=1e-9||!Number.isSafeInteger(count)||count<=0||!Number.isFinite(flight.treadDepth)||flight.treadDepth<=0||!Number.isFinite(flight.riserHeight)||flight.riserHeight<=0)throw new Error("Invalid stair flight: "+item.id);
      if(Math.abs(length-count*flight.treadDepth)>Math.max(0.01,length*0.01))throw new Error("Stair flight run does not reconcile with riser count × tread depth: "+item.id);
      const ux=dx/length,uz=dz/length,sx=-uz*item.width/2,sy=ux*item.width/2,vertices:number[][]=[],faces:number[][]=[];
      for(let step=0;step<count;step++){
        const a=step*flight.treadDepth,b=(step+1)*flight.treadDepth,z0=baseElevation+step*flight.riserHeight,z1=baseElevation+(step+1)*flight.riserHeight;
        const x0=flight.start[0]+ux*a,y0=flight.start[1]+uz*a,x1=flight.start[0]+ux*b,y1=flight.start[1]+uz*b;
        let n=vertices.length+1;
        vertices.push([x0-sx,y0-sy,z1],[x1-sx,y1-sy,z1],[x1+sx,y1+sy,z1],[x0+sx,y0+sy,z1]);
        faces.push([n,n+1,n+2],[n,n+2,n+3]);
        n=vertices.length+1;
        vertices.push([x1-sx,y1-sy,z0],[x1+sx,y1+sy,z0],[x1+sx,y1+sy,z1],[x1-sx,y1-sy,z1]);
        faces.push([n,n+1,n+2],[n,n+2,n+3]);
      }
      const pointList=add("IFCCARTESIANPOINTLIST3D","("+vertices.map(p=>"("+p.map(v=>v.toExponential()).join(",")+")").join(",")+")");
      const mesh=add("IFCTRIANGULATEDFACESET","#"+pointList+",$,.F.,("+faces.map(face=>"("+face.join(",")+")").join(",")+")");
      const shape=add("IFCSHAPEREPRESENTATION","#2,'Body','Tessellation',(#"+mesh+")");
      const body={placement:0,representation:add("IFCPRODUCTDEFINITIONSHAPE","$,$,(#"+shape+")")};
      flightIds.push(addProduct("IFCSTAIRFLIGHT","stair-flight:"+item.id+":"+(i+1),item.id+" flight "+(i+1),item.fromLevelId,{SourceId:item.id,FlightIndex:i+1,RiserCount:count,RiserHeightM:flight.riserHeight,TreadDepthM:flight.treadDepth,RunM:length},body));
      baseElevation+=count*flight.riserHeight;
    }
    const landingIds:number[]=[];
    for(let i=0;i<(item.landings??[]).length;i++){
      const landing=item.landings![i];
      if(![...landing.center,landing.width,landing.depth,landing.elevation].every(Number.isFinite)||landing.width<=0||landing.depth<=0)throw new Error("Invalid stair landing: "+item.id);
      const z=lower.elevation+landing.elevation,x0=landing.center[0]-landing.width/2,x1=landing.center[0]+landing.width/2,y0=landing.center[1]-landing.depth/2,y1=landing.center[1]+landing.depth/2;
      const pts=add("IFCCARTESIANPOINTLIST3D","("+[[x0,y0,z],[x1,y0,z],[x1,y1,z],[x0,y1,z]].map(p=>"("+p.map(v=>v.toExponential()).join(",")+")").join(",")+")");
      const mesh=add("IFCTRIANGULATEDFACESET","#"+pts+",$,.F.,((1,2,3),(1,3,4))");
      const shape=add("IFCSHAPEREPRESENTATION","#2,'Body','Tessellation',(#"+mesh+")");
      const body={placement:0,representation:add("IFCPRODUCTDEFINITIONSHAPE","$,$,(#"+shape+")")};
      landingIds.push(addProduct("IFCSLAB","stair-landing:"+item.id+":"+(i+1),item.id+" landing "+(i+1),item.fromLevelId,{SourceId:item.id,LandingIndex:i+1,SlabType:"LANDING",WidthM:landing.width,DepthM:landing.depth,ElevationM:z,RiserIndex:landing.riserIndex},body));
    }
    if(flightIds.length)aggregate("stair-flights:"+item.id,stairId,flightIds);
    if(landingIds.length)aggregate("stair-landings:"+item.id,stairId,landingIds);
  }
  for(const item of building.systems?.roofs??[]){const level=building.levels.find(l=>l.id===item.levelId);if(!level)throw new Error("Unknown roof level "+item.id);const [x0,z0,x1,z1]=item.bounds,r=item.riseM,o=item.overhangM;if(![x0,z0,x1,z1,r,o,...(item.baseElevationM===undefined?[]:[item.baseElevationM])].every(Number.isFinite)||x1<=x0||z1<=z0||r<0||o<0)throw new Error("Invalid roof "+item.id);const xa=x0-o,xb=x1+o,za=z0-o,zb=z1+o,b=item.baseElevationM??(level.elevation+level.floorToFloor);let v:number[][],faces:number[][];if(item.kind==="flat"){v=[[xa,za,b],[xb,za,b],[xb,zb,b],[xa,zb,b]];faces=[[1,2,3],[1,3,4]];}else if(item.kind==="mono-pitch"){v=[[xa,za,b+r],[xb,za,b+r],[xb,zb,b],[xa,zb,b]];faces=[[1,2,3],[1,3,4]];}else if(item.ridgeDirection==="x"){v=[[xa,za,b],[xb,za,b],[xb,zb,b],[xa,zb,b],[xa,(za+zb)/2,b+r],[xb,(za+zb)/2,b+r]];faces=[[1,2,6],[1,6,5],[5,6,3],[5,3,4]];}else{v=[[xa,za,b],[xb,za,b],[xb,zb,b],[xa,zb,b],[(xa+xb)/2,za,b+r],[(xa+xb)/2,zb,b+r]];faces=[[1,2,5],[2,3,6],[2,6,5],[5,6,4]];}const pts=add("IFCCARTESIANPOINTLIST3D","("+v.map(p=>"("+p.map(n=>n.toExponential()).join(",")+")").join(",")+")"),mesh=add("IFCTRIANGULATEDFACESET","#"+pts+",$,.F.,("+faces.map(face=>"("+face.join(",")+")").join(",")+")"),shape=add("IFCSHAPEREPRESENTATION","#2,'Body','Tessellation',(#"+mesh+")"),body={placement:0,representation:add("IFCPRODUCTDEFINITIONSHAPE","$,$,(#"+shape+")")};addProduct("IFCROOF","roof:"+item.id,item.id,item.levelId,{SourceId:item.id,RoofKind:item.kind,MaterialId:item.materialId??"",RiseM:r,OverhangM:o},body);}
  for(const item of building.systems?.ceilings??[])addProduct("IFCCOVERING","ceiling:"+item.id,item.id,item.levelId,{SourceId:item.id,CoveringType:"CEILING",ElevationM:item.elevationM,MaterialId:item.materialId??""});
  for(const item of building.systems?.mepComponents??[]){
    const body=item.route?.length?addPolylineBody(item.route):item.position?{placement:addPointPlacement([item.position[0],item.position[2],item.position[1]]),representation:0}:undefined;
    const entityByKind:Record<string,string>={"cable":"IFCCABLESEGMENT","pipe":"IFCPIPESEGMENT","drain":"IFCPIPESEGMENT","duct":"IFCDUCTSEGMENT","distribution-board":"IFCELECTRICDISTRIBUTIONBOARD","light":"IFCLIGHTFIXTURE","socket":"IFCOUTLET","switch":"IFCSWITCHINGDEVICE","pump":"IFCPUMP","tank":"IFCTANK","valve":"IFCVALVE","fixture":"IFCSANITARYTERMINAL","air-handler":"IFCUNITARYEQUIPMENT","diffuser":"IFCAIRTERMINAL","exhaust-fan":"IFCFAN","detector":"IFCSENSOR","alarm":"IFCALARM","sprinkler":"IFCFIRESUPPRESSIONTERMINAL","fire-hose":"IFCFIRESUPPRESSIONTERMINAL","extinguisher":"IFCFIRESUPPRESSIONTERMINAL"};
    const type=entityByKind[item.kind]??"IFCBUILDINGELEMENTPROXY";
    if(["IFCCABLESEGMENT","IFCPIPESEGMENT","IFCDUCTSEGMENT"].includes(type)&&!body)throw new Error("Missing MEP route "+item.id);
    addProduct(type,"mep:"+item.id,item.name,item.levelId,{SourceId:item.id,Discipline:item.discipline,ComponentKind:item.kind,Unit:item.unit??"",VoltageV:item.electrical?.voltageV??0,PowerW:item.electrical?.powerW??0,CurrentA:item.electrical?.currentA??0,NominalDiameterMm:item.fluid?.nominalDiameterMm??0,FlowM3PerS:item.fluid?.flowM3PerS??item.air?.flowM3PerS??0,FireClassification:item.fire?.classification??""},body);
  }
);
    add("IFCRELASSOCIATESMATERIAL", `${stepText(ifcGuid(building.id + ":material-association:" + materialName))},$,$,$,(${productIds.map(id => "#" + id).join(",")}),#${material}`);
  }
  for (const [levelId, ids] of productsByLevel) {
    const storey = spatialIds.get(levelId);
    if (!storey) throw new Error(`Product references unknown storey ${levelId}`);
    add("IFCRELCONTAINEDINSPATIALSTRUCTURE", `${stepText(ifcGuid(building.id + ":contain:" + levelId))},$,$,$,(${ids.map(id => "#" + id).join(",")}),#${storey}`);
  }
  const payload = stepText(JSON.stringify(building));
  const payloadProperty = add("IFCPROPERTYSINGLEVALUE", `'CanonicalBuildingModelJson',$,IFCTEXT(${payload}),$`);
  const payloadSet = add("IFCPROPERTYSET", `${stepText(ifcGuid(building.id + ":canonical-payload"))},$,'Pset_SpatialHomeStudio_CanonicalModel',$,(#${payloadProperty})`);
  add("IFCRELDEFINESBYPROPERTIES", `${stepText(ifcGuid(building.id + ":canonical-payload-rel"))},$,$,$,(#${projectId}),#${payloadSet}`);
  const header = [
    "ISO-10303-21;", "HEADER;",
    "FILE_DESCRIPTION(('ViewDefinition [CoordinationView]'),'2;1');",
    "FILE_NAME('spatial-home-studio.ifc','2026-11-21T00:00:00',('Spatial Home Studio'),('Spatial Home Studio'),'Spatial Home Studio','Spatial Home Studio','');",
    "FILE_SCHEMA(('IFC4'));", "ENDSEC;", "DATA;",
  ].join("\n");
  const footer = "ENDSEC;\nEND-ISO-10303-21;\n";
  const text = header + "\n" + records.join("\n") + "\n" + footer;
  return {
    text, schema: "IFC4",
    productCount: building.walls.length + building.openings.length * 2 + building.rooms.length + building.stairs.reduce((sum, stair) => sum + (stair.landings?.length ?? 0), 0) +
      building.stairs.length + (building.systems?.slabs?.length ?? 0) +
      (building.stairs.reduce((sum, stair) => sum + (stair.flights?.length ?? 0), 0)) +
      (building.structural?.columns.length ?? 0) +
      (building.structural?.beams.length ?? 0) + (building.structural?.foundations.length ?? 0) +
      (building.systems?.roofs?.length ?? 0) + (building.systems?.ceilings?.length ?? 0) +
      (building.systems?.mepComponents?.length ?? 0),
    warnings: [
      "IFC4 geometry includes wall/opening/door/window swept solids, structural column/beam/foundation/slab prisms, parametric roof surface tessellation and routed MEP polylines.",
      "Stair flights emit tread-top and riser surface tessellation and authored landings emit top-surface tessellation only; tread/landing thickness, undersides, stringers and handrails are not emitted. MEP devices carry discipline-specific IFC entity semantics but non-routed devices and ceilings still have no Body representations.",
      "Roof tessellation is a single surface without assembly thickness, layers, fascia, gutters or structural framing. Foundation primitives are not geotechnical or structural design outputs.",
      "Generic IFC4 import is now available only for metre-based storeys and vertical rectangular IfcWall swept solids; openings, arbitrary profiles, structural members, stairs, roofs, ceilings, materials and MEP are not imported. Independent schema validation and external BIM round-trip have not yet been run. All exported quantities and geometry remain preliminary.",
    ],
  };
}

function parseStepString(raw: string): string {
  if (!raw.startsWith("'") || !raw.endsWith("'")) throw new Error("Expected IFC STEP string");
  const unquoted = raw.slice(1, -1).replace(/''/g, "'");
  return unquoted.replace(/\\X2\\([0-9A-Fa-f]+)\\X0\\/g, (_match, hex: string) => {
    if (hex.length % 4 !== 0) throw new Error("Malformed IFC X2 Unicode escape");
    let result = "";
    for (let index = 0; index < hex.length; index += 4) result += String.fromCharCode(Number.parseInt(hex.slice(index, index + 4), 16));
    return result;
  });
}
function stepReferences(input: string): number[] {
  const references: number[] = [];
  let quoted = false;
  for (let i = 0; i < input.length; i++) {
    if (input[i] === "'") {
      if (quoted && input[i + 1] === "'") { i++; continue; }
      quoted = !quoted;
    } else if (!quoted && input[i] === "#") {
      let end = i + 1;
      while (end < input.length && input.charCodeAt(end) >= 48 && input.charCodeAt(end) <= 57) end++;
      if (end > i + 1) { references.push(Number(input.slice(i + 1, end))); i = end - 1; }
    }
  }
  return references;
}

function splitStepArguments(input: string): string[] {
  const result: string[] = [];
  let depth = 0, quoted = false, current = "";
  for (let i = 0; i < input.length; i++) {
    const char = input[i];
    if (char === "'") {
      if (quoted && input[i + 1] === "'") { current += "''"; i++; continue; }
      quoted = !quoted;
    }
    if (!quoted) {
      if (char === "(") depth++;
      if (char === ")") depth--;
      if (char === "," && depth === 0) { result.push(current.trim()); current = ""; continue; }
    }
    current += char;
  }
  if (quoted || depth !== 0) throw new Error("Malformed IFC STEP argument list");
  if (current.trim()) result.push(current.trim());
  return result;
}

/** Re-imports the loss-aware canonical SHS property set from this IFC4 export. */
export function importBuildingFromIfc4(text: string): BuildingModel {
  if (text.length > 50_000_000) throw new Error("IFC file exceeds the 50 MB import limit");
  if (!text.startsWith("ISO-10303-21;") || !text.includes("FILE_SCHEMA(('IFC4'));") || !text.includes("END-ISO-10303-21;")) {
    throw new Error("Expected a complete IFC4 STEP exchange file");
  }
  const records = new Map<number, { type: string; args: string[] }>();
  let outerQuoted = false;
  for (let cursor = 0; cursor < text.length; cursor++) {
    if (text[cursor] === "'") {
      if (outerQuoted && text[cursor + 1] === "'") { cursor++; continue; }
      outerQuoted = !outerQuoted;
      continue;
    }
    if (outerQuoted || text[cursor] !== "#") continue;
    let endId = cursor + 1;
    while (endId < text.length && text.charCodeAt(endId) >= 48 && text.charCodeAt(endId) <= 57) endId++;
    if (endId === cursor + 1) continue;
    let start = endId;
    while ([" ", "\t", "\r", "\n"].includes(text[start])) start++;
    if (text[start] !== "=") continue;
    start++;
    while ([" ", "\t", "\r", "\n"].includes(text[start])) start++;
    const typeMatch = /^[A-Z0-9_]+/.exec(text.slice(start));
    if (!typeMatch) continue;
    const type = typeMatch[0];
    start += type.length;
    while ([" ", "\t", "\r", "\n"].includes(text[start])) start++;
    if (text[start] !== "(") continue;
    const id = Number(text.slice(cursor + 1, endId));
    if (!Number.isSafeInteger(id) || id <= 0 || records.has(id)) throw new Error("IFC file contains an invalid or duplicate entity ID");
    let depth = 1, quoted = false, finish = start + 1;
    for (; finish < text.length && depth > 0; finish++) {
      const char = text[finish];
      if (char === "'") {
        if (quoted && text[finish + 1] === "'") { finish++; continue; }
        quoted = !quoted;
      } else if (!quoted) {
        if (char === "(") depth++;
        else if (char === ")") depth--;
      }
    }
    if (depth !== 0 || quoted) throw new Error("IFC entity has an unterminated STEP argument list");
    let terminator = finish;
    while ([" ", "\t", "\r", "\n"].includes(text[terminator])) terminator++;
    if (text[terminator] !== ";") throw new Error("IFC entity is missing its STEP terminator");
    records.set(id, { type, args: splitStepArguments(text.slice(start + 1, finish - 1)) });
    cursor = terminator;
  }
  const project = [...records.values()].filter(record => record.type === "IFCPROJECT");
  if (project.length !== 1) throw new Error("IFC4 file must contain exactly one IfcProject");
  for (const [id, record] of records) {
    for (const argument of record.args) {
      for (const reference of stepReferences(argument)) {
        if (!records.has(reference)) throw new Error(`IFC entity #${id} contains a dangling reference to #${reference}`);
      }
    }
  }
  const globalIds = new Set<string>();
  for (const record of records.values()) {
    if (["IFCPROJECT","IFCSITE","IFCBUILDING","IFCBUILDINGSTOREY","IFCWALL","IFCOPENINGELEMENT","IFCDOOR","IFCWINDOW","IFCSPACE","IFCBUILDINGELEMENTPROXY","IFCCOLUMN","IFCBEAM","IFCFOOTING","IFCSLAB","IFCSTAIR","IFCSTAIRFLIGHT","IFCROOF","IFCCOVERING","IFCCABLESEGMENT","IFCPIPESEGMENT","IFCDUCTSEGMENT","IFCELECTRICDISTRIBUTIONBOARD","IFCLIGHTFIXTURE","IFCOUTLET","IFCSWITCHINGDEVICE","IFCPUMP","IFCTANK","IFCVALVE","IFCSANITARYTERMINAL","IFCUNITARYEQUIPMENT","IFCAIRTERMINAL","IFCFAN","IFCSENSOR","IFCALARM","IFCFIRESUPPRESSIONTERMINAL","IFCRELAGGREGATES","IFCRELCONTAINEDINSPATIALSTRUCTURE","IFCRELDEFINESBYPROPERTIES","IFCRELVOIDSELEMENT","IFCRELFILLSELEMENT"].includes(record.type)) {
      const globalId = record.args[0];
      if (!globalId || !/^'[0-9A-Za-z_$]{22}'$/.test(globalId) || globalIds.has(globalId)) throw new Error("IFC file contains an invalid or duplicate GlobalId");
      globalIds.add(globalId);
    }
  }
  const properties = [...records.values()].filter(record => record.type === "IFCPROPERTYSINGLEVALUE");
  for (const property of properties) {
    if (property.args[0] !== "'CanonicalBuildingModelJson'") continue;
    const value = property.args[2];
    const match = /^IFCTEXT\(('(?:''|[^'])*')\)$/.exec(value ?? "");
    if (!match) throw new Error("IFC canonical model property is malformed");
    let parsed: unknown;
    try { parsed = JSON.parse(parseStepString(match[1])); } catch { throw new Error("IFC canonical model property contains invalid JSON"); }
    if (!parsed || typeof parsed !== "object" || (parsed as { units?: unknown }).units !== "m" ||
        !Array.isArray((parsed as { levels?: unknown }).levels) || !Array.isArray((parsed as { walls?: unknown }).walls)) {
      throw new Error("IFC canonical model property does not contain a supported building model");
    }
    return parsed as BuildingModel;
  }
  throw new Error("IFC4 file does not contain the Spatial Home Studio canonical-model property; generic IFC import is not yet supported");
}
