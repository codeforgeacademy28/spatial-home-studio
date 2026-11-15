import type { BuildingModel, StairConnection, StairFlight } from "../domain/building";
import type { GeometryTolerance } from "./primitives";
import {
  createCylinderSupportShape,
  createOrientedBoxSupportShape,
  querySweptVerticalCylinderAgainstConvexSolid,
  sweptCylinderOverlapsBounds,
  type ConvexSupportShape,
  type Vec3,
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

function addFlightSolids(
  solids: StairCollisionSolid[],
  stair: StairConnection,
  flight: StairFlight,
  flightIndex: number,
  baseElevation: number,
): void {
  const dx = flight.end[0] - flight.start[0], dz = flight.end[1] - flight.start[1];
  const length = Math.hypot(dx, dz);
  const ux = dx / length, uz = dz / length;
  const axisX: Vec3 = [uz, 0, -ux];
  const axisZ: Vec3 = [ux, 0, uz];
  const angle = Math.atan2(dx, dz);
  const topElevation = baseElevation + flight.riserCount * flight.riserHeight;

  for (const side of [-1, 1]) {
    const offset = stair.width / 2 + STAIR_RAIL_SIDE_OFFSET;
    const ox = -uz * side * offset, oz = ux * side * offset;
    const sx = flight.start[0] + ox, sz = flight.start[1] + oz;
    const ex = flight.end[0] + ox, ez = flight.end[1] + oz;
    const railId = stair.id + ":flight:" + flightIndex + ":rail:" + side;
    solids.push({
      id: railId,
      kind: "guard",
      shape: createCylinderSupportShape(
        railId,
        [sx, baseElevation + STAIR_RAIL_HEIGHT_OFFSET, sz],
        [ex, topElevation + STAIR_RAIL_HEIGHT_OFFSET, ez],
        STAIR_RAIL_RADIUS,
      ),
    });
    for (let index = 0; index <= flight.riserCount; index += 1) {
      const fraction = index / flight.riserCount;
      const center: Vec3 = [
        sx + (ex - sx) * fraction,
        baseElevation + (topElevation - baseElevation) * fraction + STAIR_POST_CENTER_OFFSET,
        sz + (ez - sz) * fraction,
      ];
      const halfHeight = STAIR_POST_HEIGHT / 2;
      const postId = stair.id + ":flight:" + flightIndex + ":post:" + side + ":" + index;
      solids.push({
        id: postId,
        kind: "guard",
        shape: createCylinderSupportShape(
          postId,
          [center[0], center[1] - halfHeight, center[2]],
          [center[0], center[1] + halfHeight, center[2]],
          STAIR_POST_RADIUS,
        ),
      });
    }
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
    let accumulatedRise = 0;
    validated.flights.forEach((flight, flightIndex) => {
      addFlightSolids(solids, stair, flight, flightIndex, validated.fromElevation + accumulatedRise);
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
