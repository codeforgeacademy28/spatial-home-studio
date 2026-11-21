import { ShapeUtils, Vector2 } from "three";
import type { RoomBoundaryRegion, RoofSurface } from "../domain/building";
import { validateRoomBoundaryCoverage } from "./room-coverage";
import { signedRingArea, type GeometryTolerance, type Point2 } from "./primitives";
import { roofSurfacePoint } from "./roof-plane";
import { queryWallRegionCollision } from "./wall-region-collision";
import type { WallPlanRegion } from "./wall-regions";
import { createConvexPolyhedronSupportShape, querySweptVerticalCapsuleAgainstConvexSolid, querySweptVerticalCylinderAgainstConvexSolid, sweptCylinderOverlapsBounds, type ConvexSupportShape, type VerticalCapsuleSweep, type VerticalCylinderPose, type VerticalCylinderSweep, type Vec3 } from "./convex-solid-collision";

export type RoofBodyPose = VerticalCylinderPose;
export type RoofBodySweep = VerticalCylinderSweep;
export interface RoofSolidCollisionModel { roofId: string; levelId: string; prisms: readonly ConvexSupportShape[]; topology: { triangleCount: number; planAreaM2: number } }
export interface RoofSolidCollisionResult { collides: boolean; collidingPrismIds: readonly string[]; testedPrismCount: number }

function cleanRing(source:readonly (readonly[number,number])[],ccw:boolean,label:string,tolerance:GeometryTolerance):Point2[]{
 if(!Array.isArray(source)||source.length<3||source.some(p=>!Array.isArray(p)||p.length!==2||!p.every(Number.isFinite)))throw new Error(label+" must contain at least three finite plan points");
 const points=source.map(([x,y])=>({x,y}));if(points.length>3&&points[0].x===points[points.length-1].x&&points[0].y===points[points.length-1].y)points.pop();
 const area=signedRingArea(points);if(!Number.isFinite(area)||Math.abs(area)<=tolerance.area)throw new Error(label+" has degenerate plan area");
 return(area>0)===ccw?points:[...points].reverse();
}
function normalizedRegion(source:RoomBoundaryRegion,id:string,tolerance:GeometryTolerance):WallPlanRegion{
 const outer=cleanRing(source.outer,true,"Roof "+id+" outer ring",tolerance),holes=source.holes.map((ring,index)=>cleanRing(ring,false,"Roof "+id+" hole "+(index+1),tolerance));
 const area=signedRingArea(outer)+holes.reduce((sum,hole)=>sum+signedRingArea(hole),0);
 const region:WallPlanRegion={id,outer,holes,area,sourceEdgeIds:[],sourceWallIds:[]};
 queryWallRegionCollision({start:{x:0,y:0},end:{x:0,y:0},radius:0},[region],tolerance);return region;
}
export function buildRoofSolidCollisionModel(roof:RoofSurface,levelElevation:number,tolerance:GeometryTolerance):RoofSolidCollisionModel{
 if(![levelElevation,tolerance.linear,tolerance.area,roof.elevationOffset,roof.slopeX,roof.slopeZ,roof.thickness,roof.origin[0],roof.origin[1]].every(Number.isFinite)||tolerance.linear<0||tolerance.area<0||roof.thickness<=tolerance.linear||!roof.id.trim()||!roof.levelId.trim()||!Array.isArray(roof.regions)||roof.regions.length===0)throw new Error("Roof "+(roof.id||"<unknown>")+" has invalid solid parameters or geometry tolerance");
 const regions=roof.regions.map((region,index)=>normalizedRegion(region,roof.id+":region:"+(index+1),tolerance));
 const coverage=validateRoomBoundaryCoverage({regions:regions.map(r=>({outer:r.outer,holes:r.holes}))},regions.map(r=>({id:r.id,regions:[{outer:r.outer,holes:r.holes}]})),tolerance);
 if(coverage.overlapArea>coverage.areaTolerance)throw new Error("Roof "+roof.id+" contains overlapping footprint regions");
 const prisms:ConvexSupportShape[]=[];let planAreaM2=0;
 for(const region of regions){
  planAreaM2+=region.area;const contour=region.outer.map(p=>new Vector2(p.x,p.y)),holes=region.holes.map(r=>r.map(p=>new Vector2(p.x,p.y)));
  const triangles=ShapeUtils.triangulateShape(contour,holes),flattened=[...region.outer,...region.holes.flat()];
  if(triangles.length===0)throw new Error("Roof "+roof.id+" region "+region.id+" could not be triangulated");
  let triangulatedArea=0;
  triangles.forEach((indices,index)=>{
   if(indices.length!==3||indices.some(i=>!Number.isInteger(i)||i<0||i>=flattened.length))throw new Error("Roof "+roof.id+" region "+region.id+" produced an invalid triangle index");
   const points=indices.map(i=>flattened[i]),area=Math.abs(signedRingArea(points));
   if(!Number.isFinite(area)||area<=tolerance.area)throw new Error("Roof "+roof.id+" produced a degenerate triangle");
   triangulatedArea+=area;
   const top=points.map(p=>roofSurfacePoint(roof,levelElevation,[p.x,p.y],0)),bottom=points.map(p=>roofSurfacePoint(roof,levelElevation,[p.x,p.y],roof.thickness));
   const vertices=[...top,...bottom] as Vec3[];
   if(vertices.some(p=>!p.every(Number.isFinite)))throw new Error("Roof "+roof.id+" produced non-finite solid vertices");
   prisms.push(createConvexPolyhedronSupportShape(region.id+":triangle:"+(index+1),vertices));
  });
  if(Math.abs(triangulatedArea-region.area)>Math.max(tolerance.area,region.area*1e-8))throw new Error("Roof "+roof.id+" triangulation does not preserve its polygon-with-holes area");
 }
 return Object.freeze({roofId:roof.id,levelId:roof.levelId,prisms:Object.freeze(prisms),topology:Object.freeze({triangleCount:prisms.length,planAreaM2})});
}
export function queryRoofSolidCylinderCollision(sweep:RoofBodySweep,model:RoofSolidCollisionModel,tolerance:GeometryTolerance):RoofSolidCollisionResult{
 if(![sweep.start.plan.x,sweep.start.plan.y,sweep.start.footElevation,sweep.end.plan.x,sweep.end.plan.y,sweep.end.footElevation,sweep.radius,sweep.height,tolerance.linear,tolerance.area].every(Number.isFinite)||sweep.radius<0||sweep.height<=0||tolerance.linear<0||tolerance.area<0||sweep.height<=2*tolerance.linear)throw new Error("Roof body sweep and geometry tolerances must be finite and valid");
 const collidingPrismIds:string[]=[];let testedPrismCount=0;
 for(const prism of model.prisms){if(!sweptCylinderOverlapsBounds(sweep,prism.bounds,tolerance.linear))continue;testedPrismCount++;if(querySweptVerticalCylinderAgainstConvexSolid(sweep,prism,tolerance.linear))collidingPrismIds.push(prism.id);}
 return{collides:collidingPrismIds.length>0,collidingPrismIds:collidingPrismIds.sort(),testedPrismCount};
}


/** Exact support-mapped rounded-capsule query against roof convex prisms. */
export function queryRoofSolidCapsuleCollision(sweep:VerticalCapsuleSweep,model:RoofSolidCollisionModel,tolerance:GeometryTolerance):RoofSolidCollisionResult{
 if(![sweep.start.plan.x,sweep.start.plan.y,sweep.start.footElevation,sweep.end.plan.x,sweep.end.plan.y,sweep.end.footElevation,sweep.radius,sweep.height,tolerance.linear,tolerance.area].every(Number.isFinite)||sweep.radius<0||sweep.height<2*sweep.radius||tolerance.linear<0||tolerance.area<0||sweep.height<=2*tolerance.linear)throw new Error("Roof capsule sweep and geometry tolerances must be finite and valid");
 const collidingPrismIds:string[]=[];let testedPrismCount=0;
 for(const prism of model.prisms){if(!sweptCylinderOverlapsBounds(sweep,prism.bounds,tolerance.linear))continue;testedPrismCount++;if(querySweptVerticalCapsuleAgainstConvexSolid(sweep,prism,tolerance.linear))collidingPrismIds.push(prism.id);}
 return{collides:collidingPrismIds.length>0,collidingPrismIds:collidingPrismIds.sort(),testedPrismCount};
}
