export type FrameNode = [number, number, number];
export type FrameElement = [number, number];
export type FrameVector6 = [number, number, number, number, number, number];
export type FrameRestraint6 = [boolean, boolean, boolean, boolean, boolean, boolean];
export type FrameRelease4 = [boolean, boolean, boolean, boolean];
export type FrameElementProps = {
  elasticity: number;
  area: number;
  momentInertiaZ: number;
  momentInertiaY: number;
  shearModulus: number;
  torsionalConstant: number;
};
export type FrameInternalForces = {
  N: [number, number];
  Vy: [number, number];
  Vz: [number, number];
  Mx: [number, number];
  My: [number, number];
  Mz: [number, number];
};
export type Mesh = {
  nodes: { val: FrameNode[] };
  elements: { val: FrameElement[] };
  loads: { val: Map<number, FrameVector6> };
  supports: { val: Map<number, FrameRestraint6> };
  releases: { val: Map<number, FrameRelease4> };
  elementsProps: { val: Map<number, FrameElementProps> };
  positions: { val: number[] };
  internalForces: { val: Map<number, FrameInternalForces> };
  reactions: { val: FrameVector6[] };
};
