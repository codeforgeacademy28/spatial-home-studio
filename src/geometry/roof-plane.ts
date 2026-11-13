import type { RoofSurface } from "../domain/building";

export type RoofPlanPoint = readonly [number, number];
export type RoofWorldPoint = readonly [number, number, number];

/** Unit normal of the roof's top plane, oriented toward positive world elevation. */
export function roofPlaneNormal(roof: Pick<RoofSurface, "slopeX" | "slopeZ">): RoofWorldPoint {
  if (![roof.slopeX, roof.slopeZ].every(Number.isFinite)) {
    throw new Error("Roof slopes must be finite");
  }
  const length = Math.hypot(roof.slopeX, 1, roof.slopeZ);
  const x = -roof.slopeX / length;
  const z = -roof.slopeZ / length;
  return [x === 0 ? 0 : x, 1 / length, z === 0 ? 0 : z];
}

/**
 * Evaluate a roof point in world coordinates. normalDepth is measured from the
 * top plane along its downward unit normal, so the underside is a true normal
 * offset rather than a vertical thickness approximation.
 */
export function roofSurfacePoint(
  roof: RoofSurface,
  levelElevation: number,
  point: RoofPlanPoint,
  normalDepth = 0,
): RoofWorldPoint {
  if (![levelElevation, point[0], point[1], roof.origin[0], roof.origin[1],
    roof.elevationOffset, roof.slopeX, roof.slopeZ, roof.thickness, normalDepth].every(Number.isFinite) ||
      roof.thickness <= 0 || normalDepth < 0 || normalDepth > roof.thickness + 1e-9) {
    throw new Error("Roof point requires finite coordinates and a depth within its positive thickness");
  }
  const normal = roofPlaneNormal(roof);
  const topY = levelElevation + roof.elevationOffset +
    roof.slopeX * (point[0] - roof.origin[0]) +
    roof.slopeZ * (point[1] - roof.origin[1]);
  return [
    point[0] - normal[0] * normalDepth,
    topY - normal[1] * normalDepth,
    point[1] - normal[2] * normalDepth,
  ];
}
