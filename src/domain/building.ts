import type { HostedOpening } from "./schema";
import type { StructuralModel } from "./structural-model";

/**
 * Canonical starter building model.
 * All lengths are metres. Plan X/Z map to Three.js world X/Z; elevation is Y.
 * This is a small, explicit demo model—not a construction-ready design.
 */
export type LevelId = string;

export interface Level {
  id: LevelId;
  name: string;
  elevation: number;
  floorToFloor: number;
  /** Optional per-storey slab thickness in metres; top face follows elevation, thickness extends downward. Legacy default is 0.18 m. */
  slabThickness?: number;
  /** Explicit usable floor domain for room-coverage validation; never inferred from wall centrelines. */
  floorRegions?: readonly RoomBoundaryRegion[];
  /** Explicit semantic mapping for nested wall-topology rings; fingerprints invalidate mappings when source boundaries change. */
  roomTopologyAssignments?: readonly RoomTopologyAssignment[];
}

export interface WallConstraint {
  id: string;
  wallId: string;
  kind: "horizontal" | "vertical" | "angle" | "length";
  /** Degrees for angle; metres for length; omitted for cardinal constraints. */
  value?: number;
}

export interface Wall {
  id: string;
  levelId: LevelId;
  start: readonly [number, number];
  end: readonly [number, number];
  thickness: number;
  height: number;
  role: "external" | "internal";
}

export interface StairFlight {
  start: readonly [number, number];
  end: readonly [number, number];
  riserCount: number;
  treadDepth: number;
  riserHeight: number;
}

export interface StairLanding {
  center: readonly [number, number];
  width: number;
  depth: number;
  elevation: number;
  riserIndex: number;
}

export interface StairConnection {
  id: string;
  fromLevelId: LevelId;
  toLevelId: LevelId;
  start: readonly [number, number];
  end: readonly [number, number];
  width: number;
  riserCount: number;
  treadDepth: number;
  riserHeight: number;
  headroom: number;
  flights?: readonly StairFlight[];
  landings?: readonly StairLanding[];
  openingBounds: readonly [number, number, number, number];
}

export interface RoomBoundaryRegion {
  /** Closed-set outer boundary in plan X/Z coordinates. */
  outer: readonly (readonly [number, number])[];
  /** Courtyard/void boundaries excluded from this semantic room. */
  holes: readonly (readonly (readonly [number, number])[])[];
}

/**
 * A storey-relative single-plane roof surface. Plan regions preserve disconnected
 * footprints and holes. The top plane is anchored at origin and rises by slopeX
 * / slopeZ metres per plan metre; thickness is measured normal to that plane.
 */
export interface RoofSurface {
  id: string;
  levelId: LevelId;
  name: string;
  regions: readonly RoomBoundaryRegion[];
  origin: readonly [number, number];
  elevationOffset: number;
  slopeX: number;
  slopeZ: number;
  thickness: number;
}

/**
 * A rectangular ceiling penetration in plan coordinates. Rotation is radians
 * counter-clockwise in the X/Z plan. IDs are stable building-element IDs.
 */
export interface CeilingOpening {
  id: string;
  name: string;
  center: readonly [number, number];
  width: number;
  depth: number;
  rotationRad: number;
}

/**
 * Horizontal storey-relative ceiling solid. elevationOffset is the visible
 * soffit elevation above the owning storey datum; thickness extends upward.
 * Regions use plan X/Z coordinates and preserve disconnected regions/voids.
 * Optional rectangular openings are boolean-subtracted from the material.
 */
export interface CeilingSurface {
  id: string;
  levelId: LevelId;
  name: string;
  regions: readonly RoomBoundaryRegion[];
  openings?: readonly CeilingOpening[];
  elevationOffset: number;
  thickness: number;
}

export interface RoomTopologyAssignment {
  sourceRingId: string;
  sourceFingerprint: string;
  roomId: string;
  name: string;
}

export interface RoomSpace {
  id: string;
  levelId: LevelId;
  name: string;
  bounds?: readonly [number, number, number, number];
  /** Legacy single simple polygon; retained for existing projects. */
  boundary?: readonly (readonly [number, number])[];
  /** Preferred polygon-set representation; each region can contain holes. */
  regions?: readonly RoomBoundaryRegion[];
}

export interface BuildingModel {
  id: string;
  name: string;
  units: "m";
  levels: readonly Level[];
  walls: readonly Wall[];
  /** Persistent parametric constraints; omitted in legacy projects. */
  wallConstraints?: readonly WallConstraint[];
  openings: readonly HostedOpening[];
  stairs: readonly StairConnection[];
  /** Optional parametric roof planes; absent in legacy projects. */
  roofs?: readonly RoofSurface[];
  /** Optional horizontal ceiling solids; absent in legacy projects. */
  ceilings?: readonly CeilingSurface[];
  /** Optional structural geometry; absent in legacy projects. */
  structural?: StructuralModel;
  rooms: readonly RoomSpace[];
  siteBounds: readonly [number, number, number, number];
}

export const demoBuilding: BuildingModel = {
  id: "studio-house-01",
  name: "Courtyard House",
  units: "m",
  levels: [
    { id: "ground", name: "Ground floor", elevation: 0, floorToFloor: 3.2 },
    { id: "first", name: "First floor", elevation: 3.2, floorToFloor: 3.0 },
  ],
  walls: [
    ...rectangularWalls("g", "ground", 10, 8, 0.2, 3.0),
    ...rectangularWalls("u", "first", 8, 6, 0.18, 2.8),
    { id: "g-int-1", levelId: "ground", start: [5, 0], end: [5, 8], thickness: 0.12, height: 3, role: "internal" },
    { id: "u-int-1", levelId: "first", start: [4, 0], end: [4, 6], thickness: 0.12, height: 2.8, role: "internal" },
  ],
  siteBounds: [-2, -2, 12, 10],
  rooms: [
    { id: "g-room-west", levelId: "ground", name: "Ground west room", bounds: [0, 0, 5, 8], boundary: [[0, 0], [5, 0], [5, 8], [0, 8]] },
    { id: "g-room-east", levelId: "ground", name: "Ground east room", bounds: [5, 0, 10, 8], boundary: [[5, 0], [10, 0], [10, 8], [5, 8]] },
    { id: "u-room-west", levelId: "first", name: "First west room", bounds: [0, 0, 4, 6], boundary: [[0, 0], [4, 0], [4, 6], [0, 6]] },
    { id: "u-room-east", levelId: "first", name: "First east room", bounds: [4, 0, 8, 6], boundary: [[4, 0], [8, 0], [8, 6], [4, 6]] },
  ],
  stairs: [{ id: "g-stair-main", fromLevelId: "ground", toLevelId: "first", start: [5.8, 5.05], end: [6.8, 5.05], width: 1.2, riserCount: 16, treadDepth: 2.2 / 8, riserHeight: 3.2 / 16, headroom: 2.1, openingBounds: [5.15, 2.2, 7.45, 5.7], flights: [{ start: [5.8, 5.05], end: [5.8, 2.85], riserCount: 8, treadDepth: 2.2 / 8, riserHeight: 0.2 }, { start: [6.8, 2.85], end: [6.8, 5.05], riserCount: 8, treadDepth: 2.2 / 8, riserHeight: 0.2 }], landings: [{ center: [6.3, 2.85], width: 1.8, depth: 1.2, elevation: 1.6, riserIndex: 8 }] }],
  openings: [
    { id: "g-door-main", kind: "door", hostWallId: "g-ext-1", offset: 4.2, width: 0.9, sillHeight: 0, height: 2.1 },
    { id: "g-door-internal", kind: "door", hostWallId: "g-int-1", offset: 3.2, width: 0.9, sillHeight: 0, height: 2.1 },
    { id: "u-door-internal", kind: "door", hostWallId: "u-int-1", offset: 2.4, width: 0.9, sillHeight: 0, height: 2.1 },
    { id: "g-window-north", kind: "window", hostWallId: "g-ext-3", offset: 2.0, width: 1.6, sillHeight: 0.9, height: 1.2 },
    { id: "u-window-north", kind: "window", hostWallId: "u-ext-3", offset: 2.0, width: 1.4, sillHeight: 0.9, height: 1.2 },
  ],
};

function rectangularWalls(prefix: string, levelId: LevelId, width: number, depth: number, thickness: number, height: number): Wall[] {
  const points = [[0, 0], [width, 0], [width, depth], [0, depth]] as const;
  return points.map((start, i) => ({
    id: `${prefix}-ext-${i + 1}`,
    levelId,
    start,
    end: points[(i + 1) % points.length],
    thickness,
    height,
    role: "external" as const,
  }));
}

/** Convert a wall centreline to a renderer-neutral rectangular prism descriptor. */
export function wallPrism(wall: Wall) {
  const dx = wall.end[0] - wall.start[0];
  const dz = wall.end[1] - wall.start[1];
  const length = Math.hypot(dx, dz);
  if (!Number.isFinite(length) || length <= 1e-9) {
    throw new Error(`Wall ${wall.id} has a degenerate baseline`);
  }
  return {
    length,
    centerX: (wall.start[0] + wall.end[0]) / 2,
    centerZ: (wall.start[1] + wall.end[1]) / 2,
    angleY: -Math.atan2(dz, dx),
    thickness: wall.thickness,
    height: wall.height,
  };
}
