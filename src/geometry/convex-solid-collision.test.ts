import { describe, expect, it } from "vitest";
import { createCylinderSupportShape, createOrientedBoxSupportShape, querySweptVerticalCapsuleAgainstConvexSolid, querySweptVerticalCylinderAgainstConvexSolid, type VerticalCylinderSweep } from "./convex-solid-collision";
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

describe("generic convex swept-capsule collision",()=>{
 const capsule=(x:number,z:number,foot:number)=>({
  start:{plan:{x,y:z},footElevation:foot},
  end:{plan:{x,y:z},footElevation:foot},
  radius:.22,height:1.6,
 });
 it("uses spherical lower and upper end caps instead of a flat-ended cylinder",()=>{
  const upper=createOrientedBoxSupportShape("upper-edge",[.22,1.75,0],[[.01,0,0],[0,.01,0],[0,0,.1]]);
  const lower=createOrientedBoxSupportShape("lower-edge",[.22,.25,0],[[.01,0,0],[0,.01,0],[0,0,.1]]);
  expect(querySweptVerticalCapsuleAgainstConvexSolid(capsule(0,0,.2),upper,tolerance)).toBe(false);
  expect(querySweptVerticalCapsuleAgainstConvexSolid(capsule(0,0,.2),lower,tolerance)).toBe(false);
  // The flat-ended cylinder reaches these same corner regions and is deliberately more conservative.
  expect(querySweptVerticalCylinderAgainstConvexSolid(capsule(0,0,.2),upper,tolerance)).toBe(true);
  expect(querySweptVerticalCylinderAgainstConvexSolid(capsule(0,0,.2),lower,tolerance)).toBe(true);
 });
 it("retains the full-radius central body and detects continuous tunnelling",()=>{
  const body=createOrientedBoxSupportShape("body",[.2,1,0],[[.02,0,0],[0,.2,0],[0,0,.2]]);
  expect(querySweptVerticalCapsuleAgainstConvexSolid(capsule(0,0,.2),body,tolerance)).toBe(true);
  const wall=createOrientedBoxSupportShape("swept-wall",[0,1,0],[[.1,0,0],[0,1,0],[0,0,1]]);
  const moving={...capsule(-2,0,.2),end:{plan:{x:2,y:0},footElevation:.2}};
  expect(querySweptVerticalCapsuleAgainstConvexSolid(moving,wall,tolerance)).toBe(true);
 });
 it("rejects a capsule whose total height is smaller than its diameter",()=>{
  expect(()=>querySweptVerticalCapsuleAgainstConvexSolid({...capsule(0,0,0),height:.4},createOrientedBoxSupportShape("box",[0,0,0],[[1,0,0],[0,1,0],[0,0,1]]),tolerance)).toThrow(/capsule/);
 });
});
