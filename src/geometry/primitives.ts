/**
 * Renderer-independent planar geometry primitives.
 *
 * Coordinates are caller-defined physical units (the building model uses metres).
 * Tolerances are explicit and must be selected by the calling operation; this
 * module never applies a hidden project-wide epsilon.
 */
export type Point2 = Readonly<{ x: number; y: number }>;
export type Segment2 = Readonly<{ a: Point2; b: Point2 }>;
export type Ring2 = readonly Point2[];

export interface GeometryTolerance {
  /** Linear tolerance in the same units as the input coordinates. */
  linear: number;
  /** Area tolerance in squared coordinate units. */
  area: number;
}

export type SegmentRelation = "none" | "touch" | "cross" | "overlap";

export interface RingValidation {
  valid: boolean;
  signedArea: number;
  errors: string[];
}

function finitePoint(p: Point2, label: string): void {
  if (!Number.isFinite(p.x) || !Number.isFinite(p.y)) {
    throw new Error(`${label} must contain finite coordinates`);
  }
}

function assertTolerance(t: GeometryTolerance): void {
  if (!Number.isFinite(t.linear) || t.linear < 0 ||
      !Number.isFinite(t.area) || t.area < 0) {
    throw new Error("Geometry tolerances must be finite and non-negative");
  }
}

export function distance2(a: Point2, b: Point2): number {
  finitePoint(a, "a");
  finitePoint(b, "b");
  return Math.hypot(b.x - a.x, b.y - a.y);
}

/** Twice the signed triangle area; positive means counter-clockwise. */
export function orient2d(a: Point2, b: Point2, c: Point2): number {
  finitePoint(a, "a");
  finitePoint(b, "b");
  finitePoint(c, "c");
  return (b.x - a.x) * (c.y - a.y) - (b.y - a.y) * (c.x - a.x);
}

export function signedRingArea(ring: Ring2): number {
  if (ring.length < 3) return 0;
  const origin = ring[0];
  finitePoint(origin, "ring[0]");
  let twiceArea = 0;
  for (let i = 0; i < ring.length; i += 1) {
    const p = ring[i];
    const q = ring[(i + 1) % ring.length];
    finitePoint(p, `ring[${i}]`);
    finitePoint(q, `ring[${(i + 1) % ring.length}]`);
    const px = p.x - origin.x;
    const py = p.y - origin.y;
    const qx = q.x - origin.x;
    const qy = q.y - origin.y;
    twiceArea += px * qy - qx * py;
  }
  return twiceArea / 2;
}

/** Selects a deterministic local origin for well-conditioned polygon booleans. */
export function minimumCoordinateOrigin(rings: readonly Ring2[]): Point2 {
  let minX = Number.POSITIVE_INFINITY;
  let minY = Number.POSITIVE_INFINITY;
  for (const ring of rings) {
    for (const point of ring) {
      finitePoint(point, "geometry ring");
      minX = Math.min(minX, point.x);
      minY = Math.min(minY, point.y);
    }
  }
  return Number.isFinite(minX) && Number.isFinite(minY)
    ? { x: minX, y: minY }
    : { x: 0, y: 0 };
}

/**
 * Tests finite-segment membership using the declared physical linear tolerance.
 * The orientation determinant is compared in area units: linear tolerance is
 * multiplied by segment length, with the explicit area tolerance retained as
 * a numerical/area floor.
 */
/**
 * Euclidean distance from a point to a finite segment, including its endpoint caps.
 * A zero-length segment is treated as its single endpoint.
 */
export function distancePointToSegment(point: Point2, segment: Segment2): number {
  finitePoint(point, "point");
  finitePoint(segment.a, "segment.a");
  finitePoint(segment.b, "segment.b");
  const dx = segment.b.x - segment.a.x;
  const dy = segment.b.y - segment.a.y;
  const segmentLength = Math.hypot(dx, dy);
  if (segmentLength === 0) return distance2(point, segment.a);

  const ux = dx / segmentLength;
  const uy = dy / segmentLength;
  const projectedDistance = (point.x - segment.a.x) * ux +
    (point.y - segment.a.y) * uy;
  const clampedDistance = Math.max(0, Math.min(segmentLength, projectedDistance));
  const closest = {
    x: segment.a.x + ux * clampedDistance,
    y: segment.a.y + uy * clampedDistance,
  };
  return distance2(point, closest);
}

/**
 * Tests finite-segment membership using the declared Euclidean physical linear
 * tolerance. The orientation determinant is a dimensionally consistent early
 * rejection; final membership uses clamped point-to-segment distance so the
 * endpoint caps are circular rather than coordinate-wise expanded boxes.
 */
export function pointOnSegment(a: Point2, b: Point2, p: Point2, t: GeometryTolerance): boolean {
  assertTolerance(t);
  const segmentLength = distance2(a, b);
  const orientationTolerance = Math.max(t.area, t.linear * segmentLength);
  if (Math.abs(orient2d(a, b, p)) > orientationTolerance) return false;
  return distancePointToSegment(p, { a, b }) <= t.linear;
}

/** Classifies intersection without constructing an approximate intersection point. */
export function classifySegmentIntersection(
  first: Segment2,
  second: Segment2,
  tolerance: GeometryTolerance,
): SegmentRelation {
  assertTolerance(tolerance);
  const { a, b } = first;
  const { a: c, b: d } = second;
  [a, b, c, d].forEach((p, i) => finitePoint(p, `segment point ${i}`));

  const abLength = distance2(a, b);
  const cdLength = distance2(c, d);
  if (abLength <= tolerance.linear || cdLength <= tolerance.linear) {
    throw new Error("Cannot intersect a degenerate segment");
  }

  const o1 = orient2d(a, b, c);
  const o2 = orient2d(a, b, d);
  const o3 = orient2d(c, d, a);
  const o4 = orient2d(c, d, b);
  const firstOrientationTolerance = Math.max(tolerance.area, tolerance.linear * abLength);
  const secondOrientationTolerance = Math.max(tolerance.area, tolerance.linear * cdLength);

  if (((o1 > firstOrientationTolerance && o2 < -firstOrientationTolerance) ||
       (o1 < -firstOrientationTolerance && o2 > firstOrientationTolerance)) &&
      ((o3 > secondOrientationTolerance && o4 < -secondOrientationTolerance) ||
       (o3 < -secondOrientationTolerance && o4 > secondOrientationTolerance))) return "cross";

  const hits = [
    Math.abs(o1) <= firstOrientationTolerance && pointOnSegment(a, b, c, tolerance),
    Math.abs(o2) <= firstOrientationTolerance && pointOnSegment(a, b, d, tolerance),
    Math.abs(o3) <= secondOrientationTolerance && pointOnSegment(c, d, a, tolerance),
    Math.abs(o4) <= secondOrientationTolerance && pointOnSegment(c, d, b, tolerance),
  ];
  if (!hits.some(Boolean)) return "none";

  if (Math.abs(o1) <= firstOrientationTolerance && Math.abs(o2) <= firstOrientationTolerance &&
      Math.abs(o3) <= secondOrientationTolerance && Math.abs(o4) <= secondOrientationTolerance) {
    const useX = Math.abs(b.x - a.x) >= Math.abs(b.y - a.y);
    const firstMin = Math.min(useX ? a.x : a.y, useX ? b.x : b.y);
    const firstMax = Math.max(useX ? a.x : a.y, useX ? b.x : b.y);
    const secondMin = Math.min(useX ? c.x : c.y, useX ? d.x : d.y);
    const secondMax = Math.max(useX ? c.x : c.y, useX ? d.x : d.y);
    const overlap = Math.min(firstMax, secondMax) - Math.max(firstMin, secondMin);
    return overlap > tolerance.linear ? "overlap" : "touch";
  }
  return "touch";
}

/** Validates a single simple ring; holes must be validated as separate rings. */
export function validateSimpleRing(
  ring: Ring2,
  tolerance: GeometryTolerance,
): RingValidation {
  assertTolerance(tolerance);
  const errors: string[] = [];
  ring.forEach((p, i) => finitePoint(p, `ring[${i}]`));

  if (ring.length < 3) {
    return { valid: false, signedArea: 0, errors: ["A ring needs at least three vertices"] };
  }

  for (let i = 0; i < ring.length; i += 1) {
    if (distance2(ring[i], ring[(i + 1) % ring.length]) <= tolerance.linear) {
      errors.push(`Edge ${i} is degenerate or shorter than the linear tolerance`);
    }
  }

  const area = signedRingArea(ring);
  if (Math.abs(area) <= tolerance.area) errors.push("Ring area is zero or below the area tolerance");

  for (let i = 0; i < ring.length; i += 1) {
    const a = { a: ring[i], b: ring[(i + 1) % ring.length] };
    for (let j = i + 1; j < ring.length; j += 1) {
      const adjacent = j === i + 1 || (i === 0 && j === ring.length - 1);
      if (adjacent) continue;
      const b = { a: ring[j], b: ring[(j + 1) % ring.length] };
      const relation = classifySegmentIntersection(a, b, tolerance);
      if (relation !== "none") {
        errors.push(`Edges ${i} and ${j} intersect (${relation})`);
      }
    }
  }

  return { valid: errors.length === 0, signedArea: area, errors };
}

/** Returns boundary distinctly from inside/outside to avoid hidden boundary policy. */
export function pointInRing(
  point: Point2,
  ring: Ring2,
  tolerance: GeometryTolerance,
): "inside" | "outside" | "boundary" {
  assertTolerance(tolerance);
  finitePoint(point, "point");
  if (ring.length < 3) throw new Error("A ring needs at least three vertices");

  let inside = false;
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i, i += 1) {
    const a = ring[j];
    const b = ring[i];
    finitePoint(a, `ring[${j}]`);
    finitePoint(b, `ring[${i}]`);
    if (pointOnSegment(a, b, point, tolerance)) return "boundary";
    const straddles = (a.y > point.y) !== (b.y > point.y);
    if (straddles) {
      const crossingOffset = ((point.y - a.y) * (b.x - a.x)) / (b.y - a.y);
      if (point.x - a.x < crossingOffset) inside = !inside;
    }
  }
  return inside ? "inside" : "outside";
}
