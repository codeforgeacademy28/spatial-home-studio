export type PlanBounds = readonly [minX: number, minZ: number, maxX: number, maxZ: number];
export type PlanPoint = readonly [x: number, z: number];

export function snapPlanCoordinate(value: number, gridSize = 0.25): number {
  if (!Number.isFinite(value)) throw new Error("Plan coordinate must be finite");
  if (!Number.isFinite(gridSize) || gridSize <= 0) throw new Error("Grid size must be finite and positive");
  const snapped = Math.round(value / gridSize) * gridSize;
  return Object.is(snapped, -0) ? 0 : Number(snapped.toFixed(10));
}

/** Maps a pointer position into model metres for an SVG stretched to its viewBox. */
export function clientPointToPlan(
  clientX: number,
  clientY: number,
  rect: Pick<DOMRect, "left" | "top" | "width" | "height">,
  bounds: PlanBounds,
  gridSize = 0.25,
): PlanPoint {
  const [minX, minZ, maxX, maxZ] = bounds;
  if (![clientX, clientY, rect.left, rect.top, rect.width, rect.height, ...bounds].every(Number.isFinite) ||
      rect.width <= 0 || rect.height <= 0 || maxX <= minX || maxZ <= minZ) {
    throw new Error("Plan viewport and bounds must be finite and non-degenerate");
  }
  const x = minX + ((clientX - rect.left) / rect.width) * (maxX - minX);
  const z = minZ + ((clientY - rect.top) / rect.height) * (maxZ - minZ);
  return [
    snapPlanCoordinate(x, gridSize),
    snapPlanCoordinate(z, gridSize),
  ];
}

export function planWallLength(start: PlanPoint, end: PlanPoint): number {
  if (![...start, ...end].every(Number.isFinite)) throw new Error("Wall endpoints must be finite");
  return Math.hypot(end[0] - start[0], end[1] - start[1]);
}
