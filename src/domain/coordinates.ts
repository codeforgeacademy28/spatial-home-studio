export type PlanPoint = Readonly<{ x: number; y: number }>;
export type WorldOrigin = readonly [x: number, elevation: number, z: number];

/**
 * Convert plan X/Y into Three.js world X/Z around an explicit world origin.
 * Positive yaw follows Three.js's positive rotation about world Y.
 */
export function planToWorld(
  point: PlanPoint,
  origin: WorldOrigin = [0, 0, 0],
  yawRadians = 0,
): { x: number; y: number; z: number } {
  assertFinite(point.x, "point.x");
  assertFinite(point.y, "point.y");
  assertFinite(yawRadians, "yawRadians");
  const cos = Math.cos(yawRadians);
  const sin = Math.sin(yawRadians);
  return {
    x: origin[0] + cos * point.x + sin * point.y,
    y: origin[1],
    z: origin[2] - sin * point.x + cos * point.y,
  };
}

/** Inverse of planToWorld; all inputs are in metres/radians. */
export function worldToPlan(
  point: Readonly<{ x: number; z: number }>,
  origin: WorldOrigin = [0, 0, 0],
  yawRadians = 0,
): PlanPoint {
  assertFinite(point.x, "point.x");
  assertFinite(point.z, "point.z");
  assertFinite(yawRadians, "yawRadians");
  const dx = point.x - origin[0];
  const dz = point.z - origin[2];
  const cos = Math.cos(yawRadians);
  const sin = Math.sin(yawRadians);
  return {
    x: cos * dx - sin * dz,
    y: sin * dx + cos * dz,
  };
}

function assertFinite(value: number, name: string): void {
  if (!Number.isFinite(value)) throw new Error(`${name} must be finite`);
}
