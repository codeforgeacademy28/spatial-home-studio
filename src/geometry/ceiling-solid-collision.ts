import type { CeilingSurface, RoofSurface } from "../domain/building";
import type { GeometryTolerance } from "./primitives";
import { buildCeilingPlanRegions } from "./ceiling-plan-regions";
import {
  buildRoofSolidCollisionModel,
  queryRoofSolidCylinderCollision,
  type RoofBodySweep,
  type RoofSolidCollisionModel,
  type RoofSolidCollisionResult,
} from "./roof-solid-collision";

export type CeilingBodySweep = RoofBodySweep;
export type CeilingSolidCollisionResult = RoofSolidCollisionResult;

export interface CeilingSolidCollisionModel extends RoofSolidCollisionModel {
  ceilingId: string;
}

/**
 * Build a horizontal, finite-thickness ceiling whose visible soffit is
 * elevationOffset above the storey datum and whose thickness extends upward.
 * Parametric service openings are subtracted by the shared canonical plan
 * builder before triangulation, rendering or collision.
 */
export function buildCeilingSolidCollisionModel(
  ceiling: CeilingSurface,
  levelElevation: number,
  tolerance: GeometryTolerance,
): CeilingSolidCollisionModel {
  if (!ceiling.id.trim() || !ceiling.levelId.trim() ||
      !Number.isFinite(ceiling.elevationOffset) || !Number.isFinite(ceiling.thickness) ||
      ceiling.elevationOffset <= 0 || ceiling.thickness <= tolerance.linear) {
    throw new Error("Ceiling " + (ceiling.id || "<unknown>") + " has invalid soffit or thickness parameters");
  }
  const regions = buildCeilingPlanRegions(ceiling, tolerance);
  const roofAdapter: RoofSurface = {
    id: ceiling.id,
    levelId: ceiling.levelId,
    name: ceiling.name,
    regions: regions.map(region => ({
      outer: region.outer.map(point => [point.x, point.y] as const),
      holes: region.holes.map(hole => hole.map(point => [point.x, point.y] as const)),
    })),
    origin: [0, 0],
    elevationOffset: ceiling.elevationOffset + ceiling.thickness,
    slopeX: 0,
    slopeZ: 0,
    thickness: ceiling.thickness,
  };
  const solid = buildRoofSolidCollisionModel(roofAdapter, levelElevation, tolerance);
  return Object.freeze({ ...solid, ceilingId: ceiling.id });
}

/** Continuous swept-body query against the validated horizontal ceiling solid. */
export function queryCeilingSolidCylinderCollision(
  sweep: CeilingBodySweep,
  model: CeilingSolidCollisionModel,
  tolerance: GeometryTolerance,
): CeilingSolidCollisionResult {
  return queryRoofSolidCylinderCollision(sweep, model, tolerance);
}
