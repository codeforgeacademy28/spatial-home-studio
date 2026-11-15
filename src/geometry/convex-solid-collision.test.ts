import { describe, expect, it } from "vitest";
import { createCylinderSupportShape, createOrientedBoxSupportShape, querySweptVerticalCylinderAgainstConvexSolid, type VerticalCylinderSweep } from "./convex-solid-collision";
const tolerance=1e-8;
function sweep(x0:number,z0:number,x1:number,z1:number,foot:number):VerticalCylinderSweep{return{start:{plan:{x:x0,y:z0},footElevation:foot},end:{plan:{x:x1,y:z1},footElevation:foot},radius:.22,height:1.6};}
describe("generic convex swept-cylinder collision",()=>{
 it("distinguishes exact face contact from measurable penetration",()=>{
  const box=createOrientedBoxSupportShape("slab",[0,1,0],[[1,0,0],[0,.1,0],[0,0,1]]);
  expect(querySweptVerticalCylinderAgainstConvexSolid(sweep(0,0,0,0,1.1),box,tolerance)).toBe(false);
  expect(querySweptVerticalCylinderAgainstConvexSolid(sweep(0,0,0,0,1.099),box,tolerance)).toBe(true);
  expect(querySweptVerticalCylinderAgainstConvexSolid(sweep(0,0,0,0,-1),box,tolerance)).toBe(false);
 });
 it("blocks a continuous sweep through a box when both endpoints are clear",()=>{
  const box=createOrientedBoxSupportShape("wall",[0,1,0],[[.1,0,0],[0,1,0],[0,0,1]]);
  expect(querySweptVerticalCylinderAgainstConvexSolid(sweep(-2,0,2,0,.2),box,tolerance)).toBe(true);
  expect(querySweptVerticalCylinderAgainstConvexSolid(sweep(3,0,4,0,.2),box,tolerance)).toBe(false);
 });
 it("uses an exact circular finite-cylinder support mapping for guard members",()=>{
  const rail=createCylinderSupportShape("rail",[0,0,0],[0,2,0],.05);
  expect(querySweptVerticalCylinderAgainstConvexSolid(sweep(0,0,0,0,.2),rail,tolerance)).toBe(true);
  expect(querySweptVerticalCylinderAgainstConvexSolid(sweep(.4,0,.4,0,.2),rail,tolerance)).toBe(false);
 });
 it("keeps contact classification stable after a 1,000 km translation",()=>{
  const o=1_000_000,box=createOrientedBoxSupportShape("translated-slab",[o,o+1,o],[[1,0,0],[0,.1,0],[0,0,1]]);
  const translated={start:{plan:{x:o,y:o},footElevation:o+1.1},end:{plan:{x:o,y:o},footElevation:o+1.1},radius:.22,height:1.6};
  expect(querySweptVerticalCylinderAgainstConvexSolid(translated,box,tolerance)).toBe(false);
 });
});
