import { describe, expect, it } from "vitest";
import { demoBuilding } from "../domain/building";
import { buildStairFlightGuardSegments, buildStairLandingGuardSegments, buildStairSolidCollisionModels, queryStairSolidCylinderCollision } from "./stair-solid-collision";
const tolerance={linear:1e-8,area:1e-10};
const body=(x:number,z:number,footElevation:number)=>({start:{plan:{x,y:z},footElevation},end:{plan:{x,y:z},footElevation},radius:.22,height:1.6});
describe("stair tread, landing and guard solid collision",()=>{
 it("builds deterministic solids for every rendered tread, riser, landing, rail and post",()=>{
  const [model]=buildStairSolidCollisionModels(demoBuilding);
  expect(model.stairId).toBe("g-stair-main");
  const stair=demoBuilding.stairs[0],from=demoBuilding.levels.find(level=>level.id===stair.fromLevelId)!,to=demoBuilding.levels.find(level=>level.id===stair.toLevelId)!;
  const expectedFlight=stair.flights!.flatMap((flight,index)=>buildStairFlightGuardSegments(stair,flight,index,from.elevation+stair.flights!.slice(0,index).reduce((sum,item)=>sum+item.riserCount*item.riserHeight,0)));
  const expectedLanding=buildStairLandingGuardSegments(stair,from.elevation,to.elevation);
  expect(model.solids.filter(s=>s.kind==="guard").map(s=>s.id)).toEqual([...expectedFlight,...expectedLanding].map(s=>s.id));
  expect(model.solids.filter(s=>s.kind==="walkable")).toHaveLength(35);
  expect(model.solids.map(s=>s.id)).toEqual(buildStairSolidCollisionModels(demoBuilding)[0].solids.map(s=>s.id));
 });
 it("blocks walkable stair solids outside the active path but treats them as support on that path",()=>{
  const [model]=buildStairSolidCollisionModels(demoBuilding),tread=model.solids.find(s=>s.id.includes(":tread:"));
  expect(tread).toBeDefined();const c=tread!.shape.center,q=body(c[0],c[2],c[1]-.8);
  expect(queryStairSolidCylinderCollision(q,model,tolerance).collides).toBe(true);
  expect(queryStairSolidCylinderCollision(q,model,tolerance,{ignoreWalkableSolids:true}).collides).toBe(false);
 });
 it("rejects an exact polygonal stair opening that clips a flight footprint",()=>{
  const stair={...demoBuilding.stairs[0],openingRegions:[{
    outer:[[5.7,2.2],[7.45,2.2],[7.45,5.7],[5.7,5.7]] as const,holes:[],
  }]};
  expect(()=>buildStairSolidCollisionModels({...demoBuilding,stairs:[stair]}))
    .toThrow(/polygonal opening does not contain flight 1 footprint/);
 });
 it("keeps rails blocking while active stair walkable surfaces are ignored",()=>{
  const [model]=buildStairSolidCollisionModels(demoBuilding),rail=model.solids.find(s=>s.id.includes(":rail:"));
  expect(rail).toBeDefined();const c=rail!.shape.center;
  const result=queryStairSolidCylinderCollision(body(c[0],c[2],c[1]-.8),model,tolerance,{ignoreWalkableSolids:true});
  expect(result.collides).toBe(true);expect(result.collidingSolidIds).toContain(rail!.id);
 });
 it("uses the same segmented flight-guard descriptors for collision and rendering",()=>{
  const stair=demoBuilding.stairs[0];
  const [model]=buildStairSolidCollisionModels(demoBuilding);
  const fromElevation=demoBuilding.levels.find(level=>level.id===stair.fromLevelId)!.elevation;
  let rise=0;
  const renderedFlight=stair.flights!.flatMap((flight,index)=>{
   const segments=buildStairFlightGuardSegments(stair,flight,index,fromElevation+rise);
   rise+=flight.riserCount*flight.riserHeight;
   return segments;
  });
  const renderedLanding=buildStairLandingGuardSegments(stair,fromElevation,demoBuilding.levels.find(level=>level.id===stair.toLevelId)!.elevation);
  expect(model.solids.filter(s=>s.kind==="guard").map(s=>s.id)).toEqual([...renderedFlight,...renderedLanding].map(s=>s.id));
 });
 it("blocks an unconnected intermediate-landing edge while leaving flight openings traversable",()=>{
  const stair=demoBuilding.stairs[0],from=demoBuilding.levels.find(level=>level.id===stair.fromLevelId)!,to=demoBuilding.levels.find(level=>level.id===stair.toLevelId)!;
  const guards=buildStairLandingGuardSegments(stair,from.elevation,to.elevation);
  expect(guards.some(guard=>guard.kind==="rail"&&Math.abs(guard.start[2]-2.25)<1e-8&&Math.abs(guard.end[2]-2.25)<1e-8)).toBe(true);
  expect(guards.some(guard=>guard.kind==="rail"&&Math.abs(guard.start[2]-5.35)<1e-8&&Math.abs(guard.end[2]-5.35)<1e-8)).toBe(false);
  const [model]=buildStairSolidCollisionModels(demoBuilding);
  const edgeSweep={start:{plan:{x:6.3,y:2.0},footElevation:1.6},end:{plan:{x:6.3,y:2.5},footElevation:1.6},radius:.22,height:1.6};
  expect(queryStairSolidCylinderCollision(edgeSweep,model,tolerance,{ignoreWalkableSolids:true}).collides).toBe(true);
 });
 it("leaves a clear guard gap through the intermediate switchback landing",()=>{
  const [model]=buildStairSolidCollisionModels(demoBuilding);
  const sweep={start:{plan:{x:5.8,y:2.85},footElevation:1.6},end:{plan:{x:6.8,y:2.85},footElevation:1.6},radius:.22,height:1.6};
  expect(queryStairSolidCylinderCollision(sweep,model,tolerance,{ignoreWalkableSolids:true}).collides).toBe(false);
 });
 it("blocks a continuous vertical sweep through a guard post",()=>{
  const [model]=buildStairSolidCollisionModels(demoBuilding),post=model.solids.find(s=>s.id.includes(":post:"));
  expect(post).toBeDefined();const c=post!.shape.center;
  const q={start:{plan:{x:c[0],y:c[2]},footElevation:c[1]-2},end:{plan:{x:c[0],y:c[2]},footElevation:c[1]+2},radius:.22,height:1.6};
  expect(queryStairSolidCylinderCollision(q,model,tolerance,{ignoreWalkableSolids:true}).collides).toBe(true);
 });
 it("rejects invalid stair geometry rather than creating permissive solids",()=>{
  const invalid={...demoBuilding,stairs:[{...demoBuilding.stairs[0],width:.2}]};
  expect(()=>buildStairSolidCollisionModels(invalid)).toThrow(/invalid storey, opening, width, headroom or flight metadata/);
 });
});
