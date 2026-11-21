import {
  classifySegmentIntersection,
  orient2d,
  pointInRing,
  signedRingArea,
  validateSimpleRing,
  type GeometryTolerance,
  type Point2,
  type Ring2,
  type Segment2,
} from "./primitives";

export interface SourceBoundaryRing {
  id: string;
  points: Ring2;
}

export interface NestedBoundaryRegion {
  /** Counter-clockwise outer ring, without a repeated closing vertex. */
  outer: readonly Point2[];
  /** Clockwise direct child rings. Deeper islands are separate regions. */
  holes: readonly (readonly Point2[])[];
  sourceOuterRingId: string;
  sourceHoleRingIds: readonly string[];
}

export interface NestedRingOptions {
  /**
   * Permit adjacent faces to share a collinear edge when their interiors lie
   * on opposite sides. Point-only touches, crossings and nested touching rings
   * remain invalid. Disabled by default for backwards-compatible strict input.
   */
  allowSharedBoundaries?: boolean;
}

interface IndexedRing extends SourceBoundaryRing {
  area: number;
  parentId?: string;
  depth: number;
}

function normalized(ring: Ring2, counterClockwise: boolean): Point2[] {
  const isCounterClockwise = signedRingArea(ring) > 0;
  return isCounterClockwise === counterClockwise ? [...ring] : [...ring].reverse();
}

function pointOnSegment(point: Point2, segment: Segment2, tolerance: GeometryTolerance): boolean {
  return Math.abs(orient2d(segment.a, segment.b, point)) <= tolerance.area &&
    point.x >= Math.min(segment.a.x, segment.b.x) - tolerance.linear &&
    point.x <= Math.max(segment.a.x, segment.b.x) + tolerance.linear &&
    point.y >= Math.min(segment.a.y, segment.b.y) - tolerance.linear &&
    point.y <= Math.max(segment.a.y, segment.b.y) + tolerance.linear;
}

function pairError(first: SourceBoundaryRing, second: SourceBoundaryRing): Error {
  return new Error(`Boundary rings ${first.id} and ${second.id} intersect or touch`);
}

/**
 * Validates pairwise ring relationships. Shared edges are valid only for
 * adjacent faces with opposite interior sides; a nested ring that touches its
 * parent cannot be represented as a strict polygon hole and is rejected.
 */
function validateRingPair(
  first: SourceBoundaryRing,
  second: SourceBoundaryRing,
  tolerance: GeometryTolerance,
  allowSharedBoundaries: boolean,
): void {
  const overlaps: Array<{ first: Segment2; second: Segment2 }> = [];
  const touches: Array<{ first: Segment2; second: Segment2 }> = [];
  for (let a = 0; a < first.points.length; a += 1) {
    const firstEdge = { a: first.points[a], b: first.points[(a + 1) % first.points.length] };
    for (let b = 0; b < second.points.length; b += 1) {
      const secondEdge = { a: second.points[b], b: second.points[(b + 1) % second.points.length] };
      const relation = classifySegmentIntersection(firstEdge, secondEdge, tolerance);
      if (relation === "cross") throw pairError(first, second);
      if (relation === "overlap") overlaps.push({ first: firstEdge, second: secondEdge });
      if (relation === "touch") touches.push({ first: firstEdge, second: secondEdge });
    }
  }
  if (overlaps.length === 0 && touches.length === 0) return;
  if (!allowSharedBoundaries || overlaps.length === 0) throw pairError(first, second);

  // Normalize edge direction to CCW. Adjacent polygon interiors must be on
  // opposite sides of every shared edge; same-side overlap is not adjacency.
  const firstSign = signedRingArea(first.points) > 0 ? 1 : -1;
  const secondSign = signedRingArea(second.points) > 0 ? 1 : -1;
  for (const overlap of overlaps) {
    const ax = (overlap.first.b.x - overlap.first.a.x) * firstSign;
    const ay = (overlap.first.b.y - overlap.first.a.y) * firstSign;
    const bx = (overlap.second.b.x - overlap.second.a.x) * secondSign;
    const by = (overlap.second.b.y - overlap.second.a.y) * secondSign;
    if (ax * bx + ay * by >= 0) throw pairError(first, second);
  }

  // Endpoint touches are acceptable only when they are endpoints of a shared
  // edge; isolated point contacts create a non-manifold room boundary.
  for (const touch of touches) {
    const candidates = [touch.first.a, touch.first.b, touch.second.a, touch.second.b]
      .filter(point =>
        pointOnSegment(point, touch.first, tolerance) &&
        pointOnSegment(point, touch.second, tolerance));
    const belongsToSharedEdge = candidates.some(point =>
      overlaps.some(overlap => pointOnSegment(point, overlap.first, tolerance)));
    if (!belongsToSharedEdge) throw pairError(first, second);
  }

  const firstInSecond = first.points.map(point => pointInRing(point, second.points, tolerance));
  const secondInFirst = second.points.map(point => pointInRing(point, first.points, tolerance));
  const firstTouchesContainingRing = firstInSecond.every(value => value !== "outside") &&
    firstInSecond.some(value => value === "inside");
  const secondTouchesContainingRing = secondInFirst.every(value => value !== "outside") &&
    secondInFirst.some(value => value === "inside");
  if (firstTouchesContainingRing || secondTouchesContainingRing) throw pairError(first, second);
}

/**
 * Fingerprint a simple ring after normalizing winding and start vertex.
 * Exact vertices are retained deliberately: topology/segmentation changes
 * invalidate semantic assignments and require review.
 */
export function fingerprintBoundaryRing(ring: Ring2, tolerance: GeometryTolerance): string {
  const validation = validateSimpleRing(ring, tolerance);
  if (!validation.valid) {
    throw new Error("Cannot fingerprint an invalid boundary ring: " + validation.errors.join("; "));
  }
  const normalized = validation.signedArea > 0 ? [...ring] : [...ring].reverse();
  let startIndex = 0;
  for (let index = 1; index < normalized.length; index += 1) {
    const candidate = normalized[index];
    const current = normalized[startIndex];
    if (candidate.x < current.x || (candidate.x === current.x && candidate.y < current.y)) {
      startIndex = index;
    }
  }
  const canonical = [...normalized.slice(startIndex), ...normalized.slice(0, startIndex)];
  return "ring-v1:" + JSON.stringify(canonical.map(point => [point.x, point.y]));
}

/**
 * Fingerprint a complete normalized region, including every direct hole.
 * Hole ordering, winding and cyclic start vertices are normalized so harmless
 * representation changes do not stale an assignment. Exact coordinates and
 * segmentation remain significant and require semantic review when changed.
 *
 * region-v2 intentionally supersedes outer-only ring-v1 for nested assignments.
 */
export function fingerprintNestedRegion(
  outer: Ring2,
  holes: readonly Ring2[],
  tolerance: GeometryTolerance,
): string {
  const outerFingerprint = fingerprintBoundaryRing(outer, tolerance);
  const holeFingerprints = holes.map(hole => fingerprintBoundaryRing(hole, tolerance)).sort();
  return "region-v2:" + JSON.stringify({ outer: outerFingerprint, holes: holeFingerprints });
}

/**
 * Builds a deterministic even-odd containment hierarchy from simple boundary
 * rings. Even-depth rings become polygon outers, direct odd-depth children
 * become holes, and depth-two islands become separate polygon regions.
 *
 * This is a geometric nesting rule only. It cannot decide whether a nested
 * bounded region is a courtyard void, a separately assigned room, or another
 * semantic space; callers must make that domain decision explicitly.
 */
export function buildRegionsFromNestedRings(
  input: readonly SourceBoundaryRing[],
  tolerance: GeometryTolerance,
  options: NestedRingOptions = {},
): NestedBoundaryRegion[] {
  if (![tolerance.linear, tolerance.area].every(Number.isFinite) ||
      tolerance.linear < 0 || tolerance.area < 0) {
    throw new Error("Geometry tolerances must be finite and non-negative");
  }
  const ids = new Set<string>();
  const rings: IndexedRing[] = [...input]
    .sort((a, b) => a.id.localeCompare(b.id))
    .map(ring => {
      if (!ring.id.trim() || ids.has(ring.id)) throw new Error(`Missing or duplicate boundary ring ID: ${ring.id}`);
      ids.add(ring.id);
      const validation = validateSimpleRing(ring.points, tolerance);
      if (!validation.valid) {
        throw new Error(`Boundary ring ${ring.id} is not simple: ${validation.errors.join("; ")}`);
      }
      return { ...ring, area: Math.abs(validation.signedArea), depth: 0 };
    });

  for (let first = 0; first < rings.length; first += 1) {
    for (let second = first + 1; second < rings.length; second += 1) {
      validateRingPair(rings[first], rings[second], tolerance, options.allowSharedBoundaries === true);
    }
  }

  for (const ring of rings) {
    const containers = rings.filter(candidate =>
      candidate.id !== ring.id &&
      candidate.area > ring.area &&
      pointInRing(ring.points[0], candidate.points, tolerance) === "inside",
    ).sort((a, b) => a.area - b.area || a.id.localeCompare(b.id));
    ring.parentId = containers[0]?.id;
  }

  const byId = new Map(rings.map(ring => [ring.id, ring]));
  for (const ring of rings) {
    let parentId = ring.parentId;
    const seen = new Set<string>([ring.id]);
    while (parentId) {
      if (seen.has(parentId)) throw new Error("Boundary ring containment hierarchy contains a cycle");
      seen.add(parentId);
      ring.depth += 1;
      parentId = byId.get(parentId)?.parentId;
    }
  }

  return rings
    .filter(ring => ring.depth % 2 === 0)
    .sort((a, b) => a.depth - b.depth || b.area - a.area || a.id.localeCompare(b.id))
    .map(outer => {
      const holes = rings
        .filter(ring => ring.parentId === outer.id && ring.depth === outer.depth + 1)
        .sort((a, b) => a.id.localeCompare(b.id));
      return {
        outer: normalized(outer.points, true),
        holes: holes.map(hole => normalized(hole.points, false)),
        sourceOuterRingId: outer.id,
        sourceHoleRingIds: holes.map(hole => hole.id),
      };
    });
}
