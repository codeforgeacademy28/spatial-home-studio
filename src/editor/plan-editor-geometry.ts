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

export interface PlanSegment {
  start: PlanPoint;
  end: PlanPoint;
}

/** Snap to the nearest point on an existing segment when it falls within the UI tolerance. */
export function snapPlanPointToSegments(
  point: PlanPoint,
  segments: readonly PlanSegment[],
  tolerance = 0.15,
): PlanPoint {
  if (![...point, tolerance].every(Number.isFinite) || tolerance < 0) {
    throw new Error("Snap point and tolerance must be finite; tolerance cannot be negative");
  }
  let nearest: PlanPoint = point;
  let nearestDistance = tolerance;
  for (const segment of segments) {
    if (![...segment.start, ...segment.end].every(Number.isFinite)) {
      throw new Error("Snap segments must have finite endpoints");
    }
    const dx = segment.end[0] - segment.start[0];
    const dz = segment.end[1] - segment.start[1];
    const lengthSquared = dx * dx + dz * dz;
    if (lengthSquared <= 1e-18) continue;
    const t = Math.max(0, Math.min(1, ((point[0] - segment.start[0]) * dx + (point[1] - segment.start[1]) * dz) / lengthSquared));
    const candidate: PlanPoint = [segment.start[0] + t * dx, segment.start[1] + t * dz];
    const distance = Math.hypot(point[0] - candidate[0], point[1] - candidate[1]);
    const lexicallyEarlier = candidate[0] < nearest[0] - 1e-12 ||
      (Math.abs(candidate[0] - nearest[0]) <= 1e-12 && candidate[1] < nearest[1] - 1e-12);
    if (distance < nearestDistance - 1e-12 ||
        (distance <= tolerance + 1e-12 && Math.abs(distance - nearestDistance) <= 1e-12 && lexicallyEarlier)) {
      nearest = [Number(candidate[0].toFixed(10)), Number(candidate[1].toFixed(10))];
      nearestDistance = distance;
    }
  }
  return nearest;
}


/** Resize a segment from its fixed start while preserving its current direction. */
export function resizePlanSegment(start: PlanPoint, end: PlanPoint, requestedLength: number): PlanPoint {
  if (![...start, ...end, requestedLength].every(Number.isFinite) || requestedLength < 0.25) {
    throw new Error("Wall length and endpoints must be finite; wall length must be at least 0.25 m");
  }
  const currentLength = planWallLength(start, end);
  if (currentLength < 1e-12) throw new Error("Cannot resize a zero-length wall segment");
  const scale = requestedLength / currentLength;
  return [Number((start[0] + (end[0] - start[0]) * scale).toFixed(10)), Number((start[1] + (end[1] - start[1]) * scale).toFixed(10))];
}


/** Projects a plan point onto a wall and clamps the opening to its host extent. */
export function projectPointToSegmentOffset(point: PlanPoint, start: PlanPoint, end: PlanPoint, openingWidth: number): number {
  if (![...point, ...start, ...end, openingWidth].every(Number.isFinite) || openingWidth <= 0) throw new Error("Opening drag geometry must be finite and width must be positive");
  const dx = end[0] - start[0], dz = end[1] - start[1];
  const lengthSquared = dx * dx + dz * dz;
  if (lengthSquared <= 1e-18) throw new Error("Cannot place an opening on a zero-length wall");
  const length = Math.sqrt(lengthSquared);
  if (openingWidth > length + 1e-9) throw new Error("Opening is wider than its host wall");
  const projection = ((point[0] - start[0]) * dx + (point[1] - start[1]) * dz) / lengthSquared;
  const offset = Math.max(0, Math.min(length - openingWidth, projection * length - openingWidth / 2));
  return Number(offset.toFixed(10));
}


import { signedRingArea, validateSimpleRing } from "../geometry/primitives";

/** Validates a simple polygon and returns a deterministic counter-clockwise ring. */
export function normalizePlanPolygon(points: readonly PlanPoint[]): PlanPoint[] {
  const compact: PlanPoint[] = [];
  for (const point of points) {
    if (!point.every(Number.isFinite)) throw new Error("Polygon vertices must have finite plan coordinates");
    const previous = compact[compact.length - 1];
    if (!previous || Math.hypot(point[0] - previous[0], point[1] - previous[1]) > 1e-7) compact.push([Number(point[0].toFixed(10)), Number(point[1].toFixed(10))]);
  }
  if (compact.length > 2 && Math.hypot(compact[0][0] - compact[compact.length - 1][0], compact[0][1] - compact[compact.length - 1][1]) <= 1e-7) compact.pop();
  const ring = compact.map(([x, y]) => ({ x, y }));
  const checked = validateSimpleRing(ring, { linear: 1e-7, area: 1e-9 });
  if (!checked.valid) throw new Error(`Polygon must be a simple closed boundary: ${checked.errors.join("; ")}`);
  return signedRingArea(ring) > 0 ? compact : compact.reverse();
}


/** Returns the wall direction in degrees from plan +X toward plan +Z. */
export function planWallAngleDegrees(start: PlanPoint, end: PlanPoint): number {
  if (![...start, ...end].every(Number.isFinite)) throw new Error("Wall endpoints must be finite");
  if (planWallLength(start, end) < 1e-12) throw new Error("Cannot measure the angle of a zero-length wall");
  const degrees = Math.atan2(end[1] - start[1], end[0] - start[0]) * 180 / Math.PI;
  return Number(degrees.toFixed(10));
}

/** Rotates a wall about its fixed start point while preserving its exact length. */
export function rotatePlanSegment(start: PlanPoint, end: PlanPoint, angleDegrees: number): PlanPoint {
  if (![...start, ...end, angleDegrees].every(Number.isFinite)) throw new Error("Wall endpoints and angle must be finite");
  const length = planWallLength(start, end);
  if (length < 1e-12) throw new Error("Cannot rotate a zero-length wall segment");
  const radians = angleDegrees * Math.PI / 180;
  return [
    Number((start[0] + length * Math.cos(radians)).toFixed(10)),
    Number((start[1] + length * Math.sin(radians)).toFixed(10)),
  ];
}


export type PlanAxisConstraint = "horizontal" | "vertical";

/**
 * Applies an explicit orthogonal constraint from a fixed start point.
 * The current segment length is preserved; the dominant original axis
 * determines direction, with ties resolving to horizontal for determinism.
 */
export function constrainPlanSegment(start: PlanPoint, end: PlanPoint, axis: PlanAxisConstraint): PlanPoint {
  if (![...start, ...end].every(Number.isFinite)) throw new Error("Wall endpoints must be finite");
  const length = planWallLength(start, end);
  if (length < 1e-12) throw new Error("Cannot constrain a zero-length wall segment");
  if (axis === "horizontal") {
    const direction = Math.abs(end[0] - start[0]) >= Math.abs(end[1] - start[1]) ? Math.sign(end[0] - start[0]) : 1;
    return [Number((start[0] + direction * length).toFixed(10)), start[1]];
  }
  if (axis === "vertical") {
    const direction = Math.abs(end[1] - start[1]) >= Math.abs(end[0] - start[0]) ? Math.sign(end[1] - start[1]) : 1;
    return [start[0], Number((start[1] + direction * length).toFixed(10))];
  }
  throw new Error("Unsupported wall axis constraint");
}
