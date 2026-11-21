import type { BuildingModel, RoomBoundaryRegion, StairConnection, StairFlight } from "../domain/building";
import type { GeometryTolerance } from "./primitives";
import {
  createCylinderSupportShape,
  createOrientedBoxSupportShape,
  querySweptVerticalCapsuleAgainstConvexSolid,
  querySweptVerticalCylinderAgainstConvexSolid,
  sweptCylinderOverlapsBounds,
  type ConvexSupportShape,
  type Vec3,
  type VerticalCapsuleSweep,
  type VerticalCylinderSweep,
} from "./convex-solid-collision";

export const STAIR_RAIL_RADIUS = 0.035;
export const STAIR_RAIL_SIDE_OFFSET = 0.04;
export const STAIR_RAIL_HEIGHT_OFFSET = 0.82;
export const STAIR_POST_RADIUS = 0.025;
export const STAIR_POST_HEIGHT = 0.96;
export const STAIR_POST_CENTER_OFFSET = 0.47;
export const STAIR_TREAD_THICKNESS = 0.07;
export const STAIR_TREAD_DEPTH_EXTRA = 0.015;
export const STAIR_RISER_DEPTH = 0.045;
export const STAIR_LANDING_THICKNESS = 0.08;
export const STAIR_END_LANDING_DEPTH = 0.6;
export const STAIR_END_LANDING_WIDTH_MARGIN = 0.1;
const STAIR_MIN_CLEAR_WIDTH = 0.44;
const EPSILON = 1e-9;

export type StairCollisionSolidKind = "walkable" | "guard";
export interface StairCollisionSolid {
  id: string;
  kind: StairCollisionSolidKind;
  shape: ConvexSupportShape;
}
export interface StairSolidCollisionModel {
  stairId: string;
  fromLevelId: string;
  toLevelId: string;
  solids: readonly StairCollisionSolid[];
}
export interface StairSolidCollisionResult {
  collides: boolean;
  collidingSolidIds: readonly string[];
  testedSolidCount: number;
}
export interface StairSolidCollisionOptions {
  /**
   * The walkthrough follows an analytic stair-elevation path rather than
   * physically resolving each riser. When on this stair, its tread/riser/
   * landing solids are therefore treated as support surfaces; guard solids
   * remain blocking in every direction.
   */
  ignoreWalkableSolids?: boolean;
}

function flightsFor(stair: StairConnection): readonly StairFlight[] {
  return stair.flights ?? [{
    start: stair.start,
    end: stair.end,
    riserCount: stair.riserCount,
    treadDepth: stair.treadDepth,
    riserHeight: stair.riserHeight,
  }];
}

function validateStairGeometry(stair: StairConnection, building: BuildingModel): { flights: readonly StairFlight[]; fromElevation: number; toElevation: number } {
  const from = building.levels.find(level => level.id === stair.fromLevelId);
  const to = building.levels.find(level => level.id === stair.toLevelId);
  const flights = flightsFor(stair);
  if (!stair.id.trim() || !from || !to || !(to.elevation > from.elevation) ||
      !Number.isFinite(stair.width) || stair.width <= STAIR_MIN_CLEAR_WIDTH ||
      !Number.isFinite(stair.headroom) || stair.headroom < 2 ||
      !Array.isArray(stair.openingBounds) || stair.openingBounds.length !== 4 ||
      !stair.openingBounds.every(Number.isFinite) ||
      !(stair.openingBounds[2] > stair.openingBounds[0]) ||
      !(stair.openingBounds[3] > stair.openingBounds[1]) ||
      !Number.isInteger(stair.riserCount) || stair.riserCount < 1 || flights.length === 0) {
    throw new Error("Stair " + stair.id + " has invalid storey, opening, width, headroom or flight metadata");
  }

  let totalRisers = 0;
  let totalRise = 0;
  for (const flight of flights) {
    const length = Math.hypot(flight.end[0] - flight.start[0], flight.end[1] - flight.start[1]);
    if (![...flight.start, ...flight.end, flight.riserCount, flight.treadDepth, flight.riserHeight].every(Number.isFinite) ||
        length <= EPSILON || !Number.isInteger(flight.riserCount) || flight.riserCount < 1 ||
        !(flight.treadDepth > 0) || !(flight.riserHeight > 0) ||
        Math.abs(length - flight.riserCount * flight.treadDepth) > 0.02) {
      throw new Error("Stair " + stair.id + " contains an invalid flight geometry");
    }
    const dx = flight.end[0] - flight.start[0], dz = flight.end[1] - flight.start[1];
    const nx = -dz / length, nz = dx / length;
    for (const point of [flight.start, flight.end]) {
      for (const side of [-1, 1]) {
        const x = point[0] + nx * side * (stair.width / 2 + STAIR_RAIL_SIDE_OFFSET);
        const z = point[1] + nz * side * (stair.width / 2 + STAIR_RAIL_SIDE_OFFSET);
        if (x < stair.openingBounds[0] - EPSILON || z < stair.openingBounds[1] - EPSILON ||
            x > stair.openingBounds[2] + EPSILON || z > stair.openingBounds[3] + EPSILON) {
          throw new Error("Stair " + stair.id + " rail envelope extends outside its stairwell opening");
        }
      }
    }
    totalRisers += flight.riserCount;
    totalRise += flight.riserCount * flight.riserHeight;
  }
  if (totalRisers !== stair.riserCount || Math.abs(totalRise - (to.elevation - from.elevation)) > 0.005) {
    throw new Error("Stair " + stair.id + " flight rise does not match its connected storeys");
  }
  for (const landing of stair.landings ?? []) {
    if (![...landing.center, landing.width, landing.depth, landing.elevation, landing.riserIndex].every(Number.isFinite) ||
        !(landing.width > stair.width) || !(landing.depth > 0) ||
        !Number.isInteger(landing.riserIndex) || landing.riserIndex < 0 || landing.riserIndex > totalRisers ||
        landing.center[0] - landing.width / 2 < stair.openingBounds[0] - EPSILON ||
        landing.center[0] + landing.width / 2 > stair.openingBounds[2] + EPSILON ||
        landing.center[1] - landing.depth / 2 < stair.openingBounds[1] - EPSILON ||
        landing.center[1] + landing.depth / 2 > stair.openingBounds[3] + EPSILON) {
      throw new Error("Stair " + stair.id + " contains an invalid intermediate landing");
    }
    let remaining = landing.riserIndex;
    let riseAtLanding = 0;
    for (const flight of flights) {
      const count = Math.min(remaining, flight.riserCount);
      riseAtLanding += count * flight.riserHeight;
      remaining -= count;
      if (remaining <= 0) break;
    }
    if (Math.abs(landing.elevation - (from.elevation + riseAtLanding)) > 0.005) {
      throw new Error("Stair " + stair.id + " landing elevation does not match its riser index");
    }
  }
  return { flights, fromElevation: from.elevation, toElevation: to.elevation };
}

function addBox(
  solids: StairCollisionSolid[],
  id: string,
  kind: StairCollisionSolidKind,
  center: Vec3,
  halfAxes: readonly [Vec3, Vec3, Vec3],
): void {
  solids.push({ id, kind, shape: createOrientedBoxSupportShape(id, center, halfAxes) });
}

interface PlanRectangle { minX: number; minZ: number; maxX: number; maxZ: number }

function rectangleAround(center: readonly [number, number], width: number, depth: number): PlanRectangle {
  return { minX: center[0] - width / 2, minZ: center[1] - depth / 2,
    maxX: center[0] + width / 2, maxZ: center[1] + depth / 2 };
}

/** Footprints match the axis-aligned landing boxes generated below. */
function stairLandingRectangles(stair: StairConnection, flights: readonly StairFlight[]): readonly PlanRectangle[] {
  const first = flights[0], last = flights[flights.length - 1];
  return [
    rectangleAround(first.start, stair.width + STAIR_END_LANDING_WIDTH_MARGIN, STAIR_END_LANDING_DEPTH),
    ...(stair.landings ?? []).map(landing => rectangleAround(landing.center, landing.width, landing.depth)),
    rectangleAround(last.end, stair.width + STAIR_END_LANDING_WIDTH_MARGIN, STAIR_END_LANDING_DEPTH),
  ];
}

/** Liang–Barsky clipping returns the parameter interval inside a landing footprint. */
function clipSegmentToRectangle(
  start: readonly [number, number], end: readonly [number, number], rectangle: PlanRectangle,
): readonly [number, number] | null {
  const dx=end[0]-start[0], dz=end[1]-start[1];
  let lower=0, upper=1;
  const clip=(p:number,q:number):boolean=>{
    if(Math.abs(p)<=EPSILON) return q>=-EPSILON;
    const ratio=q/p;
    if(p<0){if(ratio>upper)return false;lower=Math.max(lower,ratio);}
    else {if(ratio<lower)return false;upper=Math.min(upper,ratio);}
    return true;
  };
  if(!clip(-dx,start[0]-rectangle.minX)||!clip(dx,rectangle.maxX-start[0])||
     !clip(-dz,start[1]-rectangle.minZ)||!clip(dz,rectangle.maxZ-start[1])||
     upper-lower<=EPSILON) return null;
  return [Math.max(0,lower),Math.min(1,upper)];
}

/** Rail intervals outside the union of lower/intermediate/upper landing footprints. */
function railIntervalsOutsideLandings(
  start: readonly [number, number], end: readonly [number, number], rectangles: readonly PlanRectangle[],
): readonly (readonly [number, number])[] {
  const clipped=rectangles.map(rect=>clipSegmentToRectangle(start,end,rect))
    .filter((v):v is readonly [number,number]=>v!==null);
  return intervalsOutside(clipped);
}

function pointInsideLandingFootprint(
  point: readonly [number,number], rectangles: readonly PlanRectangle[], margin=STAIR_POST_RADIUS,
): boolean {
  return rectangles.some(rect=>point[0]>=rect.minX-margin&&point[0]<=rect.maxX+margin&&
    point[1]>=rect.minZ-margin&&point[1]<=rect.maxZ+margin);
}

export interface StairGuardSegment {
  id: string;
  kind: "rail" | "post";
  start: Vec3;
  end: Vec3;
  radius: number;
}

/** Shared renderer/collision guard geometry, with rail/post gaps at landing footprints. */
export function buildStairFlightGuardSegments(
  stair: StairConnection,
  flight: StairFlight,
  flightIndex: number,
  baseElevation: number,
  landingRectangles: readonly PlanRectangle[] = stairLandingRectangles(stair, flightsFor(stair)),
): readonly StairGuardSegment[] {
  const dx=flight.end[0]-flight.start[0], dz=flight.end[1]-flight.start[1];
  const length=Math.hypot(dx,dz);
  if(!Number.isFinite(length)||length<=EPSILON||!Number.isFinite(baseElevation)) {
    throw new Error("Stair "+stair.id+" has invalid guard-segment geometry");
  }
  const topElevation=baseElevation+flight.riserCount*flight.riserHeight;
  const guards:StairGuardSegment[]=[];
  const interpolate=(a:number,b:number,t:number)=>a+(b-a)*t;
  for(const side of [-1,1]){
    const offset=stair.width/2+STAIR_RAIL_SIDE_OFFSET;
    const ox=-dz/length*side*offset, oz=dx/length*side*offset;
    const sx=flight.start[0]+ox, sz=flight.start[1]+oz;
    const ex=flight.end[0]+ox, ez=flight.end[1]+oz;
    const railId=stair.id+":flight:"+flightIndex+":rail:"+side;
    railIntervalsOutsideLandings([sx,sz],[ex,ez],landingRectangles).forEach(([t0,t1],segmentIndex)=>{
      guards.push({
        id:railId+":segment:"+segmentIndex,
        kind:"rail",
        start:[
          interpolate(sx,ex,t0),
          interpolate(baseElevation+STAIR_RAIL_HEIGHT_OFFSET,topElevation+STAIR_RAIL_HEIGHT_OFFSET,t0),
          interpolate(sz,ez,t0),
        ],
        end:[
          interpolate(sx,ex,t1),
          interpolate(baseElevation+STAIR_RAIL_HEIGHT_OFFSET,topElevation+STAIR_RAIL_HEIGHT_OFFSET,t1),
          interpolate(sz,ez,t1),
        ],
        radius:STAIR_RAIL_RADIUS,
      });
    });
    for(let index=0;index<=flight.riserCount;index++){
      const fraction=index/flight.riserCount;
      const plan:readonly [number,number]=[sx+(ex-sx)*fraction,sz+(ez-sz)*fraction];
      if(pointInsideLandingFootprint(plan,landingRectangles)) continue;
      const center:Vec3=[
        plan[0],
        baseElevation+(topElevation-baseElevation)*fraction+STAIR_POST_CENTER_OFFSET,
        plan[1],
      ];
      const halfHeight=STAIR_POST_HEIGHT/2;
      guards.push({
        id:stair.id+":flight:"+flightIndex+":post:"+side+":"+index,
        kind:"post",
        start:[center[0],center[1]-halfHeight,center[2]],
        end:[center[0],center[1]+halfHeight,center[2]],
        radius:STAIR_POST_RADIUS,
      });
    }
  }
  return Object.freeze(guards.map(guard=>Object.freeze({
    ...guard,
    start:Object.freeze([...guard.start]) as Vec3,
    end:Object.freeze([...guard.end]) as Vec3,
  })));
}

function polygonArea2(polygon: readonly (readonly [number, number])[]): number {
  let area=0;
  for(let index=0;index<polygon.length;index++){
    const next=polygon[(index+1)%polygon.length];
    area+=polygon[index][0]*next[1]-next[0]*polygon[index][1];
  }
  return area;
}

function flightCorridorPolygon(
  flight: StairFlight,
  halfWidth: number,
  startExtension = 0,
  endExtension = 0,
): readonly (readonly [number,number])[] {
  const dx=flight.end[0]-flight.start[0], dz=flight.end[1]-flight.start[1];
  const length=Math.hypot(dx,dz);
  if(length<=EPSILON) throw new Error("Cannot build a guard opening for a degenerate stair flight");
  const ux=dx/length,uz=dz/length;
  const sx=flight.start[0]-ux*startExtension,sz=flight.start[1]-uz*startExtension;
  const ex=flight.end[0]+ux*endExtension,ez=flight.end[1]+uz*endExtension;
  const nx=-uz*halfWidth,nz=ux*halfWidth;
  const points: [number,number][]=[
    [sx+nx,sz+nz],
    [ex+nx,ez+nz],
    [ex-nx,ez-nz],
    [sx-nx,sz-nz],
  ];
  if(polygonArea2(points)<0) points.reverse();
  return points;
}

/**
 * Derive the actual upper-storey slab cutout from the canonical stair solids.
 * The legacy openingBounds remains a conservative validation envelope only;
 * it is not used as the cut geometry. Flight corridors follow their authored
 * direction and landing footprints match the axis-aligned landing solids.
 */
export function buildStairOpeningFootprintRegions(
  stair: StairConnection,
  building: BuildingModel,
): readonly RoomBoundaryRegion[] {
  const validated = validateStairGeometry(stair, building);
  const bounds = stair.openingBounds;
  const flightHalfWidth = stair.width / 2 + STAIR_RAIL_SIDE_OFFSET;
  const flightFootprints = validated.flights.map(flight =>
    flightCorridorPolygon(flight, flightHalfWidth),
  );
  const landingFootprints = stairLandingRectangles(stair, validated.flights).map(rectangle => [
    [rectangle.minX, rectangle.minZ],
    [rectangle.maxX, rectangle.minZ],
    [rectangle.maxX, rectangle.maxZ],
    [rectangle.minX, rectangle.maxZ],
  ] as const);
  const footprints = [...flightFootprints, ...landingFootprints];

  if (footprints.length === 0) throw new Error("Stair " + stair.id + " has no opening footprint");
  for (const [index, polygon] of footprints.entries()) {
    if (polygon.length < 3 || !Number.isFinite(polygonArea2(polygon)) ||
        Math.abs(polygonArea2(polygon)) <= EPSILON) {
      throw new Error("Stair " + stair.id + " has a degenerate opening footprint");
    }
    for (const [x, z] of polygon) {
      if (!Number.isFinite(x) || !Number.isFinite(z) ||
          x < bounds[0] - EPSILON || z < bounds[1] - EPSILON ||
          x > bounds[2] + EPSILON || z > bounds[3] + EPSILON) {
        throw new Error("Stair " + stair.id + " opening footprint " + (index + 1) +
          " extends outside its declared opening bounds");
      }
    }
  }

  return Object.freeze(footprints.map(polygon => Object.freeze({
    outer: Object.freeze(polygon.map(([x, z]) => Object.freeze([x, z] as const))),
    holes: Object.freeze([]),
  })));
}

/** Clip a plan segment to a convex flight corridor using oriented half-planes. */
function clipSegmentToConvexPolygon(
  start: readonly [number,number],
  end: readonly [number,number],
  polygon: readonly (readonly [number,number])[],
): readonly [number,number] | null {
  const orientation=polygonArea2(polygon);
  if(Math.abs(orientation)<=EPSILON) return null;
  const sign=orientation>0?1:-1;
  const dx=end[0]-start[0], dz=end[1]-start[1];
  let lower=0, upper=1;
  for(let index=0;index<polygon.length;index++){
    const a=polygon[index], b=polygon[(index+1)%polygon.length];
    const ex=b[0]-a[0], ez=b[1]-a[1];
    const atStart=sign*(ex*(start[1]-a[1])-ez*(start[0]-a[0]));
    const along=sign*(ex*dz-ez*dx);
    if(Math.abs(along)<=EPSILON){
      if(atStart < -EPSILON) return null;
      continue;
    }
    const boundary=(-EPSILON-atStart)/along;
    if(along>0) lower=Math.max(lower,boundary);
    else upper=Math.min(upper,boundary);
    if(lower>upper+EPSILON) return null;
  }
  const clippedStart=Math.max(0,lower), clippedEnd=Math.min(1,upper);
  return clippedEnd-clippedStart>EPSILON?[clippedStart,clippedEnd]:null;
}

function pointInsideConvexPolygon(
  point: readonly [number,number],
  polygon: readonly (readonly [number,number])[],
  margin=0,
): boolean {
  const orientation=polygonArea2(polygon);
  if(Math.abs(orientation)<=EPSILON) return false;
  const sign=orientation>0?1:-1;
  for(let index=0;index<polygon.length;index++){
    const a=polygon[index],b=polygon[(index+1)%polygon.length];
    const ex=b[0]-a[0],ez=b[1]-a[1];
    const edgeLength=Math.hypot(ex,ez);
    const distance=sign*(ex*(point[1]-a[1])-ez*(point[0]-a[0]))/edgeLength;
    if(distance < -margin-EPSILON) return false;
  }
  return true;
}

function intervalsOutside(clipped: readonly (readonly [number,number])[]): readonly (readonly [number,number])[] {
  const merged:Array<[number,number]>=[];
  for(const interval of [...clipped].sort((a,b)=>a[0]-b[0])){
    const previous=merged[merged.length-1];
    if(previous&&interval[0]<=previous[1]+EPSILON) previous[1]=Math.max(previous[1],interval[1]);
    else merged.push([interval[0],interval[1]]);
  }
  const visible:Array<[number,number]>=[];
  let cursor=0;
  for(const interval of merged){
    if(interval[0]>cursor+EPSILON) visible.push([cursor,interval[0]]);
    cursor=Math.max(cursor,interval[1]);
  }
  if(cursor<1-EPSILON) visible.push([cursor,1]);
  return visible;
}

export function buildStairLandingGuardSegments(
  stair: StairConnection,
  fromElevation: number,
  toElevation: number,
  flights: readonly StairFlight[] = flightsFor(stair),
): readonly StairGuardSegment[] {
  if(!Number.isFinite(fromElevation)||!Number.isFinite(toElevation)) throw new Error("Stair landing guard elevations must be finite");
  const first=flights[0],last=flights[flights.length-1];
  const halfWidth=stair.width/2+STAIR_RAIL_SIDE_OFFSET+STAIR_RAIL_RADIUS;
  const footprints=[
    {
      rectangle:rectangleAround(first.start,stair.width+STAIR_END_LANDING_WIDTH_MARGIN,STAIR_END_LANDING_DEPTH),
      elevation:fromElevation,
      corridors:[flightCorridorPolygon(first,halfWidth,STAIR_END_LANDING_DEPTH/2,0)],
    },
    ...(stair.landings??[]).map(landing=>({
      rectangle:rectangleAround(landing.center,landing.width,landing.depth),
      elevation:landing.elevation,
      corridors:flights.map(flight=>flightCorridorPolygon(flight,halfWidth)),
    })),
    {
      rectangle:rectangleAround(last.end,stair.width+STAIR_END_LANDING_WIDTH_MARGIN,STAIR_END_LANDING_DEPTH),
      elevation:toElevation,
      corridors:[flightCorridorPolygon(last,halfWidth,0,STAIR_END_LANDING_DEPTH/2)],
    },
  ];
  const guards:StairGuardSegment[]=[];
  footprints.forEach(({rectangle,elevation,corridors},landingIndex)=>{
    const corners:readonly (readonly [number,number])[]=[
      [rectangle.minX,rectangle.minZ],[rectangle.maxX,rectangle.minZ],
      [rectangle.maxX,rectangle.maxZ],[rectangle.minX,rectangle.maxZ],
    ];
    const posts=new Map<string,readonly [number,number]>();
    for(let edgeIndex=0;edgeIndex<corners.length;edgeIndex++){
      const start=corners[edgeIndex],end=corners[(edgeIndex+1)%corners.length];
      const clipped=corridors.map(polygon=>clipSegmentToConvexPolygon(start,end,polygon))
        .filter((interval):interval is readonly [number,number]=>interval!==null);
      const visible=intervalsOutside(clipped);
      visible.forEach(([t0,t1],segmentIndex)=>{
        const x0=start[0]+(end[0]-start[0])*t0,z0=start[1]+(end[1]-start[1])*t0;
        const x1=start[0]+(end[0]-start[0])*t1,z1=start[1]+(end[1]-start[1])*t1;
        const id=stair.id+":landing:"+landingIndex+":edge:"+edgeIndex+":rail:"+segmentIndex;
        guards.push({
          id,kind:"rail",
          start:[x0,elevation+STAIR_RAIL_HEIGHT_OFFSET,z0],
          end:[x1,elevation+STAIR_RAIL_HEIGHT_OFFSET,z1],
          radius:STAIR_RAIL_RADIUS,
        });
      });
      const edgeLength=Math.hypot(end[0]-start[0],end[1]-start[1]);
      const divisions=Math.max(1,Math.ceil(edgeLength/0.9));
      for(let index=0;index<=divisions;index++){
        const fraction=index/divisions;
        const point:readonly [number,number]=[
          start[0]+(end[0]-start[0])*fraction,
          start[1]+(end[1]-start[1])*fraction,
        ];
        if(corridors.some(polygon=>pointInsideConvexPolygon(point,polygon,STAIR_POST_RADIUS))) continue;
        posts.set(point[0].toPrecision(12)+":"+point[1].toPrecision(12),point);
      }
    }
    let postIndex=0;
    for(const point of posts.values()){
      const centerY=elevation+STAIR_POST_CENTER_OFFSET,halfHeight=STAIR_POST_HEIGHT/2;
      guards.push({
        id:stair.id+":landing:"+landingIndex+":post:"+postIndex++,
        kind:"post",
        start:[point[0],centerY-halfHeight,point[1]],
        end:[point[0],centerY+halfHeight,point[1]],
        radius:STAIR_POST_RADIUS,
      });
    }
  });
  return Object.freeze(guards.map(guard=>Object.freeze({...guard,start:Object.freeze([...guard.start]) as Vec3,end:Object.freeze([...guard.end]) as Vec3})));
}

function addFlightSolids(
  solids: StairCollisionSolid[],
  stair: StairConnection,
  flight: StairFlight,
  flightIndex: number,
  baseElevation: number,
  landingRectangles: readonly PlanRectangle[],
): void {
  const dx = flight.end[0] - flight.start[0], dz = flight.end[1] - flight.start[1];
  const length = Math.hypot(dx, dz);
  const ux = dx / length, uz = dz / length;
  const axisX: Vec3 = [uz, 0, -ux];
  const axisZ: Vec3 = [ux, 0, uz];
  for (const guard of buildStairFlightGuardSegments(stair,flight,flightIndex,baseElevation,landingRectangles)) {
    solids.push({
      id:guard.id,
      kind:"guard",
      shape:createCylinderSupportShape(guard.id,guard.start,guard.end,guard.radius),
    });
  }

  for (let index = 0; index < flight.riserCount; index += 1) {
    const fraction = (index + 0.5) / flight.riserCount;
    const x = flight.start[0] + dx * fraction;
    const z = flight.start[1] + dz * fraction;
    const top = baseElevation + (index + 1) * flight.riserHeight;
    const treadId = stair.id + ":flight:" + flightIndex + ":tread:" + index;
    addBox(solids, treadId, "walkable",
      [x, top - STAIR_TREAD_THICKNESS / 2, z],
      [
        [axisX[0] * stair.width / 2, 0, axisX[2] * stair.width / 2],
        [0, STAIR_TREAD_THICKNESS / 2, 0],
        [axisZ[0] * (flight.treadDepth + STAIR_TREAD_DEPTH_EXTRA) / 2, 0, axisZ[2] * (flight.treadDepth + STAIR_TREAD_DEPTH_EXTRA) / 2],
      ],
    );

    const riserId = stair.id + ":flight:" + flightIndex + ":riser:" + index;
    addBox(solids, riserId, "walkable",
      [x - ux * flight.treadDepth / 2, top - flight.riserHeight / 2, z - uz * flight.treadDepth / 2],
      [
        [axisX[0] * stair.width / 2, 0, axisX[2] * stair.width / 2],
        [0, flight.riserHeight / 2, 0],
        [axisZ[0] * STAIR_RISER_DEPTH / 2, 0, axisZ[2] * STAIR_RISER_DEPTH / 2],
      ],
    );
  }
}

/** Build collision solids from the same parametric dimensions used by StairMesh. */
export function buildStairSolidCollisionModels(building: BuildingModel): readonly StairSolidCollisionModel[] {
  const ids = new Set<string>();
  return Object.freeze(building.stairs.map(stair => {
    if (ids.has(stair.id)) throw new Error("Duplicate stair collision ID " + stair.id);
    ids.add(stair.id);
    const validated = validateStairGeometry(stair, building);
    const solids: StairCollisionSolid[] = [];
    const landingRectangles=stairLandingRectangles(stair,validated.flights);
    let accumulatedRise = 0;
    validated.flights.forEach((flight, flightIndex) => {
      addFlightSolids(solids,stair,flight,flightIndex,validated.fromElevation+accumulatedRise,landingRectangles);
      accumulatedRise += flight.riserCount * flight.riserHeight;
    });

    const lowerId = stair.id + ":lower-landing";
    addBox(solids, lowerId, "walkable",
      [validated.flights[0].start[0], validated.fromElevation - STAIR_LANDING_THICKNESS / 2, validated.flights[0].start[1]],
      [[(stair.width + STAIR_END_LANDING_WIDTH_MARGIN) / 2, 0, 0], [0, STAIR_LANDING_THICKNESS / 2, 0], [0, 0, STAIR_END_LANDING_DEPTH / 2]],
    );
    const lastFlight = validated.flights[validated.flights.length - 1];
    const upperId = stair.id + ":upper-landing";
    addBox(solids, upperId, "walkable",
      [lastFlight.end[0], validated.toElevation - STAIR_LANDING_THICKNESS / 2, lastFlight.end[1]],
      [[(stair.width + STAIR_END_LANDING_WIDTH_MARGIN) / 2, 0, 0], [0, STAIR_LANDING_THICKNESS / 2, 0], [0, 0, STAIR_END_LANDING_DEPTH / 2]],
    );
    for (let index = 0; index < (stair.landings ?? []).length; index += 1) {
      const landing = stair.landings![index];
      const id = stair.id + ":landing:" + index;
      addBox(solids, id, "walkable",
        [landing.center[0], landing.elevation - STAIR_LANDING_THICKNESS / 2, landing.center[1]],
        [[landing.width / 2, 0, 0], [0, STAIR_LANDING_THICKNESS / 2, 0], [0, 0, landing.depth / 2]],
      );
    }
    for (const guard of buildStairLandingGuardSegments(stair,validated.fromElevation,validated.toElevation,validated.flights)) {
      solids.push({
        id:guard.id,
        kind:"guard",
        shape:createCylinderSupportShape(guard.id,guard.start,guard.end,guard.radius),
      });
    }
    return Object.freeze({
      stairId: stair.id,
      fromLevelId: stair.fromLevelId,
      toLevelId: stair.toLevelId,
      solids: Object.freeze(solids),
    });
  }));
}

export function queryStairSolidCylinderCollision(
  sweep: VerticalCylinderSweep,
  model: StairSolidCollisionModel,
  tolerance: GeometryTolerance,
  options: StairSolidCollisionOptions = {},
): StairSolidCollisionResult {
  const collidingSolidIds: string[] = [];
  let testedSolidCount = 0;
  for (const solid of model.solids) {
    if (options.ignoreWalkableSolids && solid.kind === "walkable") continue;
    if (!sweptCylinderOverlapsBounds(sweep, solid.shape.bounds, tolerance.linear)) continue;
    testedSolidCount += 1;
    if (querySweptVerticalCylinderAgainstConvexSolid(sweep, solid.shape, tolerance.linear)) collidingSolidIds.push(solid.id);
  }
  return { collides: collidingSolidIds.length > 0, collidingSolidIds: collidingSolidIds.sort(), testedSolidCount };
}


/** Exact rounded-capsule sweep against stair treads, landings, posts and guards. */
export function queryStairSolidCapsuleCollision(sweep: VerticalCapsuleSweep, model: StairSolidCollisionModel, tolerance: GeometryTolerance, options: StairSolidCollisionOptions = {}): StairSolidCollisionResult {
  const collidingSolidIds: string[] = [];
  let testedSolidCount = 0;
  for (const solid of model.solids) {
    if (options.ignoreWalkableSolids && solid.kind === "walkable") continue;
    if (!sweptCylinderOverlapsBounds(sweep, solid.shape.bounds, tolerance.linear)) continue;
    testedSolidCount += 1;
    if (querySweptVerticalCapsuleAgainstConvexSolid(sweep, solid.shape, tolerance.linear)) collidingSolidIds.push(solid.id);
  }
  return { collides: collidingSolidIds.length > 0, collidingSolidIds: collidingSolidIds.sort(), testedSolidCount };
}
