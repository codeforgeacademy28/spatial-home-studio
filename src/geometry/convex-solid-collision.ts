import type { Point2 } from "./primitives";
export type Vec3 = readonly [number, number, number];
export interface Bounds3 { min: Vec3; max: Vec3 }
export interface VerticalCylinderPose { plan: Point2; footElevation: number }
export interface VerticalCylinderSweep { start: VerticalCylinderPose; end: VerticalCylinderPose; radius: number; height: number }
/** A vertically oriented capsule with total foot-to-top height and hemispherical end caps. */
export interface VerticalCapsuleSweep extends VerticalCylinderSweep {}
export interface ConvexSupportShape { id: string; center: Vec3; bounds: Bounds3; support(direction: Vec3): Vec3 }
const dot3=(a:Vec3,b:Vec3)=>a[0]*b[0]+a[1]*b[1]+a[2]*b[2];
const add3=(a:Vec3,b:Vec3):Vec3=>[a[0]+b[0],a[1]+b[1],a[2]+b[2]];
const sub3=(a:Vec3,b:Vec3):Vec3=>[a[0]-b[0],a[1]-b[1],a[2]-b[2]];
const scale3=(a:Vec3,k:number):Vec3=>[a[0]*k,a[1]*k,a[2]*k];
const neg3=(a:Vec3):Vec3=>[-a[0],-a[1],-a[2]];
const cross3=(a:Vec3,b:Vec3):Vec3=>[a[1]*b[2]-a[2]*b[1],a[2]*b[0]-a[0]*b[2],a[0]*b[1]-a[1]*b[0]];
const len3=(a:Vec3)=>Math.hypot(a[0],a[1],a[2]);
const distanceSq3=(a:Vec3,b:Vec3)=>(a[0]-b[0])**2+(a[1]-b[1])**2+(a[2]-b[2])**2;
const triple=(a:Vec3,b:Vec3,c:Vec3)=>cross3(cross3(a,b),c);
function boundsFromCenterExtents(center:Vec3,extents:Vec3):Bounds3{return{min:[center[0]-extents[0],center[1]-extents[1],center[2]-extents[2]],max:[center[0]+extents[0],center[1]+extents[1],center[2]+extents[2]]};}
function assertShapeId(id:string):void{if(typeof id!=="string"||!id.trim())throw new Error("Convex collision solid requires a stable ID");}
export function createConvexPolyhedronSupportShape(id:string,sourceVertices:readonly Vec3[]):ConvexSupportShape{
 assertShapeId(id);
 if(!Array.isArray(sourceVertices)||sourceVertices.length<4||sourceVertices.some(p=>!Array.isArray(p)||p.length!==3||!p.every(Number.isFinite)))throw new Error("Convex solid "+id+" requires at least four finite 3D vertices");
 const vertices=sourceVertices.map(p=>[p[0],p[1],p[2]] as Vec3);
 const min:Vec3=[0,1,2].map(a=>Math.min(...vertices.map(p=>p[a]))) as unknown as Vec3;
 const max:Vec3=[0,1,2].map(a=>Math.max(...vertices.map(p=>p[a]))) as unknown as Vec3;
 const center:Vec3=[0,1,2].map(a=>(min[a]+max[a])/2) as unknown as Vec3;
 const support=(d:Vec3):Vec3=>{let best=vertices[0],projection=dot3(best,d);for(let i=1;i<vertices.length;i++){const v=dot3(vertices[i],d);if(v>projection){best=vertices[i];projection=v;}}return best;};
 return Object.freeze({id,center,bounds:Object.freeze({min,max}),support});
}
export function createOrientedBoxSupportShape(id:string,center:Vec3,halfAxes:readonly[Vec3,Vec3,Vec3]):ConvexSupportShape{
 assertShapeId(id);
 if(![...center,...halfAxes.flat()].every(Number.isFinite)||halfAxes.some(a=>len3(a)<=Number.EPSILON)||Math.abs(dot3(cross3(halfAxes[0],halfAxes[1]),halfAxes[2]))<=Number.EPSILON)throw new Error("Oriented box "+id+" has invalid centre or degenerate half-axes");
 const extents:Vec3=[0,1,2].map(a=>Math.abs(halfAxes[0][a])+Math.abs(halfAxes[1][a])+Math.abs(halfAxes[2][a])) as unknown as Vec3;
 const support=(d:Vec3):Vec3=>{let p:Vec3=center;for(const h of halfAxes)p=add3(p,scale3(h,dot3(d,h)>=0?1:-1));return p;};
 return Object.freeze({id,center,bounds:Object.freeze(boundsFromCenterExtents(center,extents)),support});
}
export function createCylinderSupportShape(id:string,start:Vec3,end:Vec3,radius:number):ConvexSupportShape{
 assertShapeId(id);if(![...start,...end,radius].every(Number.isFinite)||radius<=0)throw new Error("Cylinder "+id+" requires finite endpoints and a positive radius");
 const axisVector=sub3(end,start),length=len3(axisVector);if(length<=Number.EPSILON)throw new Error("Cylinder "+id+" requires non-zero axis length");
 const axis=scale3(axisVector,1/length),center=scale3(add3(start,end),.5);
 const extents:Vec3=[0,1,2].map(i=>radius*Math.sqrt(Math.max(0,1-axis[i]*axis[i]))) as unknown as Vec3;
 const support=(d:Vec3):Vec3=>{const axial=dot3(d,axis),cap=axial>=0?end:start,radialDirection=sub3(d,scale3(axis,axial)),radialLength=len3(radialDirection);return radialLength>0?add3(cap,scale3(radialDirection,radius/radialLength)):cap;};
 return Object.freeze({id,center,bounds:Object.freeze({min:[Math.min(start[0],end[0])-extents[0],Math.min(start[1],end[1])-extents[1],Math.min(start[2],end[2])-extents[2]] as Vec3,max:[Math.max(start[0],end[0])+extents[0],Math.max(start[1],end[1])+extents[1],Math.max(start[2],end[2])+extents[2]] as Vec3}),support});
}
export function sweptCylinderOverlapsBounds(s:VerticalCylinderSweep,b:Bounds3,t:number):boolean{
 const minX=Math.min(s.start.plan.x,s.end.plan.x)-s.radius,maxX=Math.max(s.start.plan.x,s.end.plan.x)+s.radius;
 const minZ=Math.min(s.start.plan.y,s.end.plan.y)-s.radius,maxZ=Math.max(s.start.plan.y,s.end.plan.y)+s.radius;
 const minY=Math.min(s.start.footElevation,s.end.footElevation),maxY=Math.max(s.start.footElevation,s.end.footElevation)+s.height;
 return maxX>=b.min[0]-t&&minX<=b.max[0]+t&&maxY>=b.min[1]-t&&minY<=b.max[1]+t&&maxZ>=b.min[2]-t&&minZ<=b.max[2]+t;
}
function supportSweptCylinder(d:Vec3,s:VerticalCylinderSweep,r:number,h:number):Vec3{
 const a:Vec3=[s.start.plan.x,s.start.footElevation+h/2,s.start.plan.y],b:Vec3=[s.end.plan.x,s.end.footElevation+h/2,s.end.plan.y];
 const c=dot3(sub3(b,a),d)>0?b:a,hor=Math.hypot(d[0],d[2]);
 const radial:Vec3=hor>0?[r*d[0]/hor,0,r*d[2]/hor]:[0,0,0],cap:Vec3=[0,d[1]>=0?h/2:-h/2,0];
 return add3(add3(c,radial),cap);
}
function supportSweptVerticalCapsule(d:Vec3,s:VerticalCapsuleSweep,r:number,h:number):Vec3{
 const a:Vec3=[s.start.plan.x,s.start.footElevation+h/2,s.start.plan.y],b:Vec3=[s.end.plan.x,s.end.footElevation+h/2,s.end.plan.y];
 const path=dot3(sub3(b,a),d)>0?b:a;
 const capHalfLength=Math.max(0,h/2-r);
 const cap:Vec3=[0,d[1]>=0?capHalfLength:-capHalfLength,0];
 const directionLength=len3(d);
 const sphere=directionLength>0?scale3(d,r/directionLength):[0,0,0] as Vec3;
 return add3(add3(path,cap),sphere);
}
interface SimplexUpdate{simplex:Vec3[];direction:Vec3;containsOrigin:boolean}
function updateLine(s:Vec3[],t:number):SimplexUpdate{
 const[a,b]=s,ab=sub3(b,a),ao=neg3(a);
 if(dot3(ab,ao)>0){const d=triple(ab,ao,ab);if(len3(d)<=t*Math.max(1,len3(ab)**2*len3(ao))){const den=dot3(ab,ab),p=den>0?dot3(ao,ab)/den:0,pt=t/Math.max(1,len3(ab));if(p>=-pt&&p<=1+pt)return{simplex:s,direction:ao,containsOrigin:true};return p>1?{simplex:[b],direction:neg3(b),containsOrigin:false}:{simplex:[a],direction:ao,containsOrigin:false};}return{simplex:s,direction:d,containsOrigin:false};}
 return{simplex:[a],direction:ao,containsOrigin:false};
}
function updateTriangle(s:Vec3[],t:number):SimplexUpdate{
 const[a,b,c]=s,ab=sub3(b,a),ac=sub3(c,a),ao=neg3(a),n=cross3(ab,ac);
 if(len3(n)<=t*Math.max(1,len3(ab),len3(ac))){const e:[Vec3,Vec3][]=[[a,b],[a,c],[b,c]];e.sort((x,y)=>distanceSq3(y[0],y[1])-distanceSq3(x[0],x[1]));return updateLine(e[0],t);}
 const outsideAc=cross3(n,ac);if(dot3(outsideAc,ao)>t*len3(outsideAc))return dot3(ac,ao)>t*len3(ac)?updateLine([a,c],t):updateLine([a,b],t);
 const outsideAb=cross3(ab,n);if(dot3(outsideAb,ao)>t*len3(outsideAb))return updateLine([a,b],t);
 const side=dot3(n,ao);if(Math.abs(side)<=t*len3(n))return{simplex:s,direction:n,containsOrigin:true};
 return side>0?{simplex:s,direction:n,containsOrigin:false}:{simplex:[a,c,b],direction:neg3(n),containsOrigin:false};
}
function updateTetrahedron(s:Vec3[],t:number):SimplexUpdate{
 const[a,b,c,d]=s,ao=neg3(a),faces=[{points:[a,b,c],opposite:d},{points:[a,c,d],opposite:b},{points:[a,d,b],opposite:c}];
 for(const f of faces){const[first,second,third]=f.points;let n=cross3(sub3(second,first),sub3(third,first));const nl=len3(n);if(nl<=t*Math.max(1,len3(sub3(second,first)),len3(sub3(third,first))))continue;if(dot3(n,sub3(f.opposite,first))>0)n=neg3(n);if(dot3(n,ao)>t*nl)return updateTriangle(f.points,t);}
 return{simplex:s,direction:ao,containsOrigin:true};
}
function updateSimplex(s:Vec3[],t:number):SimplexUpdate{if(s.length===2)return updateLine(s,t);if(s.length===3)return updateTriangle(s,t);if(s.length>=4)return updateTetrahedron(s.slice(0,4),t);return{simplex:s,direction:neg3(s[0]),containsOrigin:false};}

/** Shared continuous GJK query for vertically swept convex controller shapes. */
function querySweptVerticalShapeAgainstConvexSolid(
 sweep:VerticalCylinderSweep,
 solid:ConvexSupportShape,
 linearTolerance:number,
 supportSweep:(direction:Vec3,sweep:VerticalCylinderSweep,radius:number,height:number)=>Vec3,
 shapeName:string,
 requireCapsuleDimensions:boolean,
):boolean{
 if(![sweep.start.plan.x,sweep.start.plan.y,sweep.start.footElevation,sweep.end.plan.x,sweep.end.plan.y,sweep.end.footElevation,sweep.radius,sweep.height,linearTolerance].every(Number.isFinite)||
    sweep.radius<0||sweep.height<=0||linearTolerance<0||sweep.height<=2*linearTolerance||
    (requireCapsuleDimensions&&sweep.height<2*sweep.radius)) {
  throw new Error("Swept "+shapeName+" and geometry tolerance must be finite and valid");
 }
 if(!sweptCylinderOverlapsBounds(sweep,solid.bounds,linearTolerance))return false;
 const radius=Math.max(0,sweep.radius-linearTolerance),height=sweep.height-2*linearTolerance;
 const adjusted:VerticalCylinderSweep={...sweep,start:{...sweep.start,footElevation:sweep.start.footElevation+linearTolerance},end:{...sweep.end,footElevation:sweep.end.footElevation+linearTolerance}};
 const origin=solid.center;
 const local:VerticalCylinderSweep={...adjusted,start:{plan:{x:adjusted.start.plan.x-origin[0],y:adjusted.start.plan.y-origin[2]},footElevation:adjusted.start.footElevation-origin[1]},end:{plan:{x:adjusted.end.plan.x-origin[0],y:adjusted.end.plan.y-origin[2]},footElevation:adjusted.end.footElevation-origin[1]}};
 const localSupport=(d:Vec3)=>sub3(solid.support(d),origin),ext=[solid.bounds.max[0]-solid.bounds.min[0],solid.bounds.max[1]-solid.bounds.min[1],solid.bounds.max[2]-solid.bounds.min[2]];
 const move=Math.hypot(local.end.plan.x-local.start.plan.x,local.end.plan.y-local.start.plan.y,local.end.footElevation-local.start.footElevation);
 const scale=Math.max(1,radius,height,move,Math.hypot(...ext)),tol=Math.max(Number.EPSILON*scale*64,linearTolerance*1e-3);
 const start:Vec3=[local.start.plan.x,local.start.footElevation+height/2,local.start.plan.y],end:Vec3=[local.end.plan.x,local.end.footElevation+height/2,local.end.plan.y];
 let direction=neg3(scale3(add3(start,end),.5));if(len3(direction)<=tol)direction=[1,0,0];
 const support=(d:Vec3)=>sub3(supportSweep(d,local,radius,height),localSupport(neg3(d)));
 let simplex:Vec3[]=[support(direction)];direction=neg3(simplex[0]);
 for(let i=0;i<64;i++){const dl=len3(direction);if(dl<=tol)return true;const p=support(direction);if(dot3(p,direction)<-tol*dl)return false;if(simplex.some(q=>distanceSq3(q,p)<=tol*tol*.0625))return true;simplex=[p,...simplex];const update=updateSimplex(simplex,tol);if(update.containsOrigin)return true;simplex=update.simplex;direction=update.direction;}
 return true;
}

/** Continuous GJK query for the existing flat-ended vertical cylinder controller. */
export function querySweptVerticalCylinderAgainstConvexSolid(sweep:VerticalCylinderSweep,solid:ConvexSupportShape,linearTolerance:number):boolean{
 return querySweptVerticalShapeAgainstConvexSolid(sweep,solid,linearTolerance,supportSweptCylinder,"cylinder",false);
}

/** Continuous GJK query for a vertically swept capsule with spherical end caps. */
export function querySweptVerticalCapsuleAgainstConvexSolid(sweep:VerticalCapsuleSweep,solid:ConvexSupportShape,linearTolerance:number):boolean{
 return querySweptVerticalShapeAgainstConvexSolid(sweep,solid,linearTolerance,supportSweptVerticalCapsule,"capsule",true);
}
