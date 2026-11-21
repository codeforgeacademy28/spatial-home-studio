import { describe, expect, it } from "vitest";
import { demoBuilding } from "../domain/building";
import { buildStairFlightGuardSegments, buildStairSolidCollisionModels, queryStairSolidCylinderCollision } from "./stair-solid-collision";
const tolerance={linear:1e-8,area:1e-10};
const body=(x:number,z:number,footElevation:number)=>({start:{plan:{x,y:z},footElevation},end:{plan:{x,y:z},footElevation},radius:.22,height:1.6});
describe("stair tread, landing and guard solid collision",()=>{
 it("builds deterministic solids for every rendered tread, riser, landing, rail and post",()=>{
  const [model]=buildStairSolidCollisionModels(demoBuilding);
  expect(model.stairId).toBe("g-stair-main");
  expect(model.solids.filter(s=>s.kind==="guard")).toHaveLength(26);
  expect(model.solids.filter(s=>s.kind==="walkable")).toHaveLength(35);
  expect(model.solids.map(s=>s.id)).toEqual(buildStairSolidCollisionModels(demoBuilding)[0].solids.map(s=>s.id));
 });
 it("blocks walkable stair solids outside the active path but treats them as support on that path",()=>{
  const [model]=buildStairSolidCollisionModels(demoBuilding),tread=model.solids.find(s=>s.id.includes(":tread:"));
  expect(tread).toBeDefined();const c=tread!.shape.center,q=body(c[0],c[2],c[1]-.8);
  expect(queryStairSolidCylinderCollision(q,model,tolerance).collides).toBe(true);
  expect(queryStairSolidCylinderCollision(q,model,tolerance,{ignoreWalkableSolids:true}).collides).toBe(false);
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
  const rendered=stair.flights!.flatMap((flight,index)=>{
   const segments=buildStairFlightGuardSegments(stair,flight,index,fromElevation+rise);
   rise+=flight.riserCount*flight.riserHeight;
   return segments;
  });
  expect(model.solids.filter(s=>s.kind==="guard").map(s=>s.id)).toEqual(rendered.map(s=>s.id));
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
