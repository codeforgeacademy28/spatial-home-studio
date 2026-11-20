import type { WallOpeningVolumeResult } from "./wall-opening-volume";
import type { WallPlanRegion } from "./wall-regions";
import { queryWallRegionCapsuleCollision, queryWallRegionCollision } from "./wall-region-collision";
import { stitchWallOpeningVolume } from "./wall-volume-shell";
import type { WallSolid } from "./wall-solids";
import type { GeometryTolerance, Point2 } from "./primitives";

export interface WallBodyPose {
  /** Plan X/Z coordinates represented by the geometry core's Point2. */
  plan: Point2;
  /** Absolute elevation of the body's bottom, in metres. */
  footElevation: number;
}

/**
 * A linearly translated, vertically oriented circular cylinder.
 *
 * The cylinder keeps a constant plan radius and vertical height throughout
 * the sweep. This is an exact body model for vertical cylindrical controllers;
 * it is deliberately not described as a rounded capsule.
 */
export interface WallSolidBodySweep {
  start: WallBodyPose;
  end: WallBodyPose;
  radius: number;
  height: number;
}

export interface WallSolidCollisionTopology {
  faceCount: number;
  edgeCount: number;
  volume: number;
}

export interface WallSolidCollisionLayer {
  baseElevation: number;
  topElevation: number;
  regions: readonly WallPlanRegion[];
}

export interface WallSolidCollisionModel {
  /** Immutable cross-sections copied from the validated opening-aware volume. */
  layers: readonly WallSolidCollisionLayer[];
  /** Topology summary from the stitched, edge-closed boundary shell. */
  topology: WallSolidCollisionTopology;
}

export interface WallSolidCollisionResult {
  collides: boolean;
  /** Vertical wall-volume layer indices touched during the sweep. */
  collidingLayerIndices: readonly number[];
  /** Stable sorted IDs of the actual joined wall regions touched. */
  collidingRegionIds: readonly string[];
  /** Minimum plan-path distance to an active layer boundary, in metres. */
  minimumBoundaryDistance: number;
}

interface ParameterInterval {
  start: number;
  end: number;
}

function near(first: number, second: number, tolerance: number): boolean {
  return Math.abs(first - second) <= tolerance;
}

function volumeTolerance(volume: number, height: number, tolerance: GeometryTolerance): number {
  return Math.max(tolerance.area * Math.max(1, height), Math.abs(volume) * 1e-9, 1e-12);
}

function cloneRegion(region: WallPlanRegion): WallPlanRegion {
  return Object.freeze({
    id: region.id,
    outer: Object.freeze(region.outer.map(point => Object.freeze({ x: point.x, y: point.y }))),
    holes: Object.freeze(region.holes.map(ring =>
      Object.freeze(ring.map(point => Object.freeze({ x: point.x, y: point.y }))),
    )),
    area: region.area,
    sourceEdgeIds: Object.freeze([...region.sourceEdgeIds]),
    sourceWallIds: Object.freeze([...region.sourceWallIds]),
  });
}

/**
 * Validates the opening-aware volume and builds a reusable collision snapshot.
 *
 * The expensive stitched-shell check is performed once when the model changes,
 * not on every movement query. Each layer's source solids are checked against
 * its plan regions and elevations before the immutable collision snapshot is
 * returned.
 */
export function buildWallSolidCollisionModel(
  volume: WallOpeningVolumeResult,
  tolerance: GeometryTolerance,
): WallSolidCollisionModel {
  if (!Array.isArray(volume.layers) ||
      ![tolerance.linear, tolerance.area, volume.baseVolume, volume.removedVolume,
        volume.remainingVolume].every(Number.isFinite) ||
      tolerance.linear < 0 || tolerance.area < 0 ||
      volume.baseVolume < -tolerance.area ||
      volume.removedVolume < -tolerance.area ||
      volume.remainingVolume < -tolerance.area) {
    throw new Error("Wall volume and geometry tolerances must be finite and non-negative");
  }

  const layers: WallSolidCollisionLayer[] = [];
  let calculatedVolume = 0;
  let totalHeight = 0;
  let previousTop: number | undefined;

  for (let layerIndex = 0; layerIndex < volume.layers.length; layerIndex += 1) {
    const layer = volume.layers[layerIndex];
    if (![layer.baseElevation, layer.topElevation].every(Number.isFinite) ||
        layer.topElevation <= layer.baseElevation + tolerance.linear) {
      throw new Error("Wall collision layers must have finite positive vertical intervals");
    }
    if (previousTop !== undefined &&
        !near(previousTop, layer.baseElevation, tolerance.linear)) {
      throw new Error("Wall collision layers must be ordered and vertically contiguous");
    }
    previousTop = layer.topElevation;
    const layerHeight = layer.topElevation - layer.baseElevation;
    totalHeight += layerHeight;

    if (!layer.regions || !Array.isArray(layer.regions.regions) ||
        !layer.solids || !Array.isArray(layer.solids.solids) ||
        !Number.isFinite(layer.solids.faceCount)) {
      throw new Error("Wall collision layer is missing its validated regions or solids");
    }

    const regions = layer.regions.regions as readonly WallPlanRegion[];
    const solids = layer.solids.solids as readonly WallSolid[];

    // Reuse the canonical region validator before copying any collision input.
    queryWallRegionCollision({
      start: { x: 0, y: 0 },
      end: { x: 0, y: 0 },
      radius: 0,
    }, regions, tolerance);

    const solidsById = new Map<string, WallSolid>();
    for (const solid of solids) {
      if (!solid.id || solidsById.has(solid.id)) {
        throw new Error("Wall collision layer contains a missing or duplicate solid ID");
      }
      solidsById.set(solid.id, solid);
    }
    if (solidsById.size !== regions.length) {
      throw new Error("Wall collision layer solid count does not match its region count");
    }
    if (layer.solids.faceCount !== solids.reduce(
      (sum: number, solid: WallSolid) => sum + solid.faces.length, 0,
    )) {
      throw new Error("Wall collision layer face count is inconsistent");
    }

    const copiedRegions = [...regions]
      .sort((first, second) => first.id.localeCompare(second.id))
      .map(region => {
        const solid = solidsById.get(region.id + ":solid");
        if (!solid) throw new Error("Wall collision region has no corresponding extruded solid");
        const expectedVolume = region.area * layerHeight;
        const areaTolerance = Math.max(tolerance.area, Math.abs(region.area) * 1e-9);
        const expectedVolumeTolerance = volumeTolerance(expectedVolume, layerHeight, tolerance);
        if (!near(solid.baseElevation, layer.baseElevation, tolerance.linear) ||
            !near(solid.topElevation, layer.topElevation, tolerance.linear) ||
            !near(solid.planArea, region.area, areaTolerance) ||
            !near(solid.volume, expectedVolume, expectedVolumeTolerance)) {
          throw new Error("Wall collision solid metadata does not match its source region and layer");
        }
        calculatedVolume += expectedVolume;
        return cloneRegion(region);
      });

    layers.push(Object.freeze({
      baseElevation: layer.baseElevation,
      topElevation: layer.topElevation,
      regions: Object.freeze(copiedRegions),
    }));
  }

  const summaryTolerance = volumeTolerance(volume.remainingVolume, totalHeight, tolerance);
  if (!near(volume.baseVolume, volume.removedVolume + volume.remainingVolume, summaryTolerance) ||
      !near(calculatedVolume, volume.remainingVolume, summaryTolerance)) {
    throw new Error("Wall collision volume totals do not match the validated layer solids");
  }

  // This constructs the actual external boundary and rejects open/non-manifold
  // topology, including mismatched edge segmentation between adjacent bands.
  const shell = stitchWallOpeningVolume(volume, tolerance);
  if (!near(shell.volume, calculatedVolume, summaryTolerance)) {
    throw new Error("Stitched wall boundary volume does not match its layer regions");
  }

  return Object.freeze({
    layers: Object.freeze(layers),
    topology: Object.freeze({
      faceCount: shell.faces.length,
      edgeCount: shell.edgeCount,
      volume: calculatedVolume,
    }),
  });
}

/**
 * Returns the parameter interval where a translating vertical body overlaps
 * one wall layer in elevation. The body occupies [foot, foot + height].
 */
function verticalOverlapInterval(
  startFoot: number,
  endFoot: number,
  layerBase: number,
  layerTop: number,
  bodyHeight: number,
  linearTolerance: number,
): ParameterInterval | null {
  const minimumFoot = layerBase - bodyHeight - linearTolerance;
  const maximumFoot = layerTop + linearTolerance;
  const delta = endFoot - startFoot;

  if (Math.abs(delta) <= linearTolerance) {
    return startFoot >= minimumFoot && startFoot <= maximumFoot
      ? { start: 0, end: 1 }
      : null;
  }

  const first = (minimumFoot - startFoot) / delta;
  const second = (maximumFoot - startFoot) / delta;
  const lower = Math.max(0, Math.min(first, second));
  const upper = Math.min(1, Math.max(first, second));
  if (lower > upper) return null;
  return { start: Math.max(0, lower), end: Math.min(1, upper) };
}

function interpolate(first: number, second: number, parameter: number): number {
  return first + (second - first) * parameter;
}

/**
 * Tests a finite-height vertical cylinder swept linearly through the actual
 * opening-aware joined wall solids.
 *
 * For each vertical wall band, the body path is clipped to the exact parameter
 * interval in which its vertical span overlaps that band. The resulting plan
 * segment is then tested continuously against the boolean-unioned polygon
 * regions, including real holes and hosted door/window voids. This prevents
 * both plan-space tunnelling and false blocking by walls wholly above/below the
 * body. Slabs, ceilings, stairs, railings and rounded capsule end-caps are not
 * represented by this wall-only query.
 */
export function queryWallSolidCylinderCollision(
  sweep: WallSolidBodySweep,
  model: WallSolidCollisionModel,
  tolerance: GeometryTolerance,
): WallSolidCollisionResult {
  if (![sweep.start.plan.x, sweep.start.plan.y, sweep.start.footElevation,
    sweep.end.plan.x, sweep.end.plan.y, sweep.end.footElevation,
    sweep.radius, sweep.height, tolerance.linear, tolerance.area].every(Number.isFinite) ||
      sweep.radius < 0 || sweep.height <= 0 ||
      tolerance.linear < 0 || tolerance.area < 0) {
    throw new Error("Body sweep dimensions, coordinates and tolerances must be finite and non-negative");
  }

  const collidingLayerIndices: number[] = [];
  const collidingRegionIds = new Set<string>();
  let minimumBoundaryDistance = Number.POSITIVE_INFINITY;

  for (let layerIndex = 0; layerIndex < model.layers.length; layerIndex += 1) {
    const layer = model.layers[layerIndex];
    const interval = verticalOverlapInterval(
      sweep.start.footElevation,
      sweep.end.footElevation,
      layer.baseElevation,
      layer.topElevation,
      sweep.height,
      tolerance.linear,
    );
    if (!interval || layer.regions.length === 0) continue;

    const planSweep = {
      start: {
        x: interpolate(sweep.start.plan.x, sweep.end.plan.x, interval.start),
        y: interpolate(sweep.start.plan.y, sweep.end.plan.y, interval.start),
      },
      end: {
        x: interpolate(sweep.start.plan.x, sweep.end.plan.x, interval.end),
        y: interpolate(sweep.start.plan.y, sweep.end.plan.y, interval.end),
      },
      radius: sweep.radius,
    };
    const result = queryWallRegionCollision(planSweep, layer.regions, tolerance);
    minimumBoundaryDistance = Math.min(minimumBoundaryDistance, result.minimumBoundaryDistance);
    if (result.collides) {
      collidingLayerIndices.push(layerIndex);
      for (const id of result.collidingRegionIds) collidingRegionIds.add(id);
    }
  }

  return {
    collides: collidingLayerIndices.length > 0,
    collidingLayerIndices,
    collidingRegionIds: [...collidingRegionIds].sort(),
    minimumBoundaryDistance,
  };
}


/** Capsule sweep against wall bands using the actual spherical-cap cross-section. */
export function queryWallSolidCapsuleCollision(sweep: WallSolidBodySweep, model: WallSolidCollisionModel, tolerance: GeometryTolerance): WallSolidCollisionResult {
  if (![sweep.start.plan.x,sweep.start.plan.y,sweep.start.footElevation,sweep.end.plan.x,sweep.end.plan.y,sweep.end.footElevation,sweep.radius,sweep.height,tolerance.linear,tolerance.area].every(Number.isFinite) || sweep.radius < 0 || sweep.height < 2*sweep.radius || tolerance.linear < 0 || tolerance.area < 0) throw new Error("Capsule wall sweep and tolerances must be finite and valid");
  const collidingLayerIndices:number[]=[]; const collidingRegionIds=new Set<string>(); let minimumBoundaryDistance=Number.POSITIVE_INFINITY;
  for(let i=0;i<model.layers.length;i++){
    const layer=model.layers[i]; if(!layer.regions.length)continue;
    const result=queryWallRegionCapsuleCollision({start:sweep.start.plan,end:sweep.end.plan,startFootElevation:sweep.start.footElevation,endFootElevation:sweep.end.footElevation,radius:sweep.radius,height:sweep.height,regionBaseElevation:layer.baseElevation,regionTopElevation:layer.topElevation},layer.regions,tolerance);
    minimumBoundaryDistance=Math.min(minimumBoundaryDistance,result.minimumBoundaryDistance);
    if(result.collides){collidingLayerIndices.push(i);for(const id of result.collidingRegionIds)collidingRegionIds.add(id);}
  }
  return {collides:collidingLayerIndices.length>0,collidingLayerIndices,collidingRegionIds:[...collidingRegionIds].sort(),minimumBoundaryDistance};
}
