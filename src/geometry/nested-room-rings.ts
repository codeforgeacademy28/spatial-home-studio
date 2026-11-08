import {
  classifySegmentIntersection,
  pointInRing,
  signedRingArea,
  validateSimpleRing,
  type GeometryTolerance,
  type Point2,
  type Ring2,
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

interface IndexedRing extends SourceBoundaryRing {
  area: number;
  parentId?: string;
  depth: number;
}

function normalized(ring: Ring2, counterClockwise: boolean): Point2[] {
  const isCounterClockwise = signedRingArea(ring) > 0;
  return isCounterClockwise === counterClockwise ? [...ring] : [...ring].reverse();
}

function ringsIntersect(first: Ring2, second: Ring2, tolerance: GeometryTolerance): boolean {
  for (let a = 0; a < first.length; a += 1) {
    for (let b = 0; b < second.length; b += 1) {
      if (classifySegmentIntersection({
        a: first[a], b: first[(a + 1) % first.length],
      }, {
        a: second[b], b: second[(b + 1) % second.length],
      }, tolerance) !== "none") return true;
    }
  }
  return false;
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
      if (ringsIntersect(rings[first].points, rings[second].points, tolerance)) {
        throw new Error(`Boundary rings ${rings[first].id} and ${rings[second].id} intersect or touch`);
      }
    }
  }

  for (const ring of rings) {
    const containers = rings.filter(candidate =>
      candidate.id !== ring.id &&
      candidate.area > ring.area + tolerance.area &&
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
    })
    .sort((a, b) => a.sourceOuterRingId.localeCompare(b.sourceOuterRingId));
}
