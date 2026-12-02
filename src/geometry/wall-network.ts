import {
  classifySegmentIntersection,
  distance2,
  pointOnSegment,
  signedRingArea,
  validateSimpleRing,
  type GeometryTolerance,
  type Point2,
  type Segment2,
} from "./primitives";

export interface WallBaseline extends Segment2 {
  id: string;
}

export interface WallNetworkNode {
  id: string;
  point: Point2;
  incidentWallIds: string[];
}

export interface WallNetworkEdge {
  id: string;
  wallId: string;
  startNodeId: string;
  endNodeId: string;
  start: Point2;
  end: Point2;
}

export interface RoomBoundary {
  id: string;
  /** Counter-clockwise outer boundary, without a repeated closing vertex. */
  boundary: readonly Point2[];
  area: number;
  wallIds: readonly string[];
}

export interface WallNetworkIssue {
  code: "EMPTY_ID" | "DUPLICATE_ID" | "DEGENERATE_WALL" |
    "OVERLAPPING_WALLS" | "DANGLING_ENDPOINT" | "INVALID_FACE";
  wallIds: string[];
  message: string;
}

export interface WallNetworkResult {
  nodes: WallNetworkNode[];
  edges: WallNetworkEdge[];
  rooms: RoomBoundary[];
  issues: WallNetworkIssue[];
  valid: boolean;
}

interface SplitPoint {
  point: Point2;
  t: number;
}

interface WorkingWall {
  id: string;
  /** Mutable derived endpoints; authored WallBaseline coordinates are never changed. */
  a: Point2;
  b: Point2;
  splits: SplitPoint[];
}

function assertTolerance(tolerance: GeometryTolerance): void {
  if (!Number.isFinite(tolerance.linear) || tolerance.linear < 0 ||
      !Number.isFinite(tolerance.area) || tolerance.area < 0) {
    throw new Error("Geometry tolerances must be finite and non-negative");
  }
}

function finitePoint(point: Point2): boolean {
  return Number.isFinite(point.x) && Number.isFinite(point.y);
}

function parameterOnSegment(point: Point2, segment: Segment2): number {
  const dx = segment.b.x - segment.a.x;
  const dy = segment.b.y - segment.a.y;
  return Math.abs(dx) >= Math.abs(dy)
    ? (point.x - segment.a.x) / dx
    : (point.y - segment.a.y) / dy;
}

/** Project a near endpoint onto a host segment's interior without mutating authored coordinates. */
function projectEndpointToInteriorSegment(
  point: Point2,
  segment: Segment2,
  tolerance: GeometryTolerance,
): { point: Point2; distance: number } | null {
  const t = parameterOnSegment(point, segment);
  if (!Number.isFinite(t) || t <= 0 || t >= 1) return null;
  const projected = {
    x: segment.a.x + (segment.b.x - segment.a.x) * t,
    y: segment.a.y + (segment.b.y - segment.a.y) * t,
  };
  const distance = distance2(point, projected);
  return distance <= tolerance.linear ? { point: projected, distance } : null;
}

function liesOnSegment(point: Point2, segment: Segment2, tolerance: GeometryTolerance): boolean {
  return pointOnSegment(segment.a, segment.b, point, tolerance);
}

function lineIntersection(first: Segment2, second: Segment2): Point2 {
  const rx = first.b.x - first.a.x;
  const ry = first.b.y - first.a.y;
  const sx = second.b.x - second.a.x;
  const sy = second.b.y - second.a.y;
  const denominator = rx * sy - ry * sx;
  const qpx = second.a.x - first.a.x;
  const qpy = second.a.y - first.a.y;
  const t = (qpx * sy - qpy * sx) / denominator;
  return { x: first.a.x + t * rx, y: first.a.y + t * ry };
}

/**
 * Add a split in the derived graph. Interior endpoint-to-segment touches are
 * projected onto the host line; endpoint-cap touches use the touching endpoint
 * as graph representative. Only working-copy endpoints move. Source baselines
 * remain immutable. Do not collapse a short wall when the representative is
 * also within tolerance of its opposite endpoint.
 */
function addSplit(wall: WorkingWall, point: Point2, tolerance: GeometryTolerance): void {
  const t = parameterOnSegment(point, wall);
  if (t > 0 && t < 1) {
    wall.splits.push({ point, t });
    return;
  }

  const atStart = t <= 0;
  const endpoint = atStart ? wall.a : wall.b;
  const opposite = atStart ? wall.b : wall.a;
  if (distance2(point, endpoint) > tolerance.linear ||
      distance2(point, opposite) <= tolerance.linear) return;

  const endpointT = atStart ? 0 : 1;
  if (atStart) wall.a = point;
  else wall.b = point;
  const existing = wall.splits.find(split => split.t === endpointT);
  if (existing) existing.point = point;
  else wall.splits.push({ point, t: endpointT });
}

function coordinateKey(point: Point2): string {
  return `${point.x},${point.y}`;
}

/**
 * Builds a planar graph from wall centrelines and extracts bounded faces.
 * Exact intersection coordinates are inserted as split points for proper
 * crossings and T-junctions. Collinear overlaps are diagnosed and never
 * automatically unioned or repaired.
 *
 * The caller supplies tolerances in the same physical units as the points.
 */
export function buildWallNetwork(
  input: readonly WallBaseline[],
  tolerance: GeometryTolerance,
): WallNetworkResult {
  assertTolerance(tolerance);
  const issues: WallNetworkIssue[] = [];
  const ids = new Set<string>();
  const walls: WorkingWall[] = [...input]
    .sort((a, b) => a.id.localeCompare(b.id))
    .map(wall => ({
      id: wall.id,
      a: wall.a,
      b: wall.b,
      splits: [{ point: wall.a, t: 0 }, { point: wall.b, t: 1 }],
    }));

  for (const wall of walls) {
    if (!wall.id.trim()) issues.push({ code: "EMPTY_ID", wallIds: [wall.id], message: "Wall ID cannot be empty" });
    else if (ids.has(wall.id)) issues.push({ code: "DUPLICATE_ID", wallIds: [wall.id], message: `Duplicate wall ID: ${wall.id}` });
    else ids.add(wall.id);
    if (!finitePoint(wall.a) || !finitePoint(wall.b) ||
        distance2(wall.a, wall.b) <= tolerance.linear) {
      issues.push({ code: "DEGENERATE_WALL", wallIds: [wall.id], message: "Wall baseline must have finite coordinates and length greater than the linear tolerance" });
    }
  }

  const usable = walls.filter(wall =>
    finitePoint(wall.a) && finitePoint(wall.b) &&
    distance2(wall.a, wall.b) > tolerance.linear);
  for (let i = 0; i < usable.length; i += 1) {
    for (let j = i + 1; j < usable.length; j += 1) {
      const first = usable[i];
      const second = usable[j];
      const relation = classifySegmentIntersection(first, second, tolerance);
      if (relation === "none") continue;
      if (relation === "overlap") {
        issues.push({
          code: "OVERLAPPING_WALLS",
          wallIds: [first.id, second.id],
          message: "Collinear wall baselines overlap; resolve the duplicate/overlap explicitly before room extraction",
        });
        continue;
      }
      const endpointProjections: Array<{ sourceId: string; endpoint: Point2; projected: Point2; distance: number; targetId: string }> = [];
      for (const [source, target] of [[first, second], [second, first]] as const) {
        for (const endpoint of [source.a, source.b]) {
          const projection = projectEndpointToInteriorSegment(endpoint, target, tolerance);
          if (projection) endpointProjections.push({
            sourceId: source.id, endpoint, projected: projection.point,
            distance: projection.distance, targetId: target.id,
          });
        }
      }
      endpointProjections.sort((a, b) =>
        a.distance - b.distance || a.endpoint.x - b.endpoint.x || a.endpoint.y - b.endpoint.y ||
        a.sourceId.localeCompare(b.sourceId) || a.targetId.localeCompare(b.targetId),
      );
      const toleranceSnap = endpointProjections[0]?.projected;
      const intersection = relation === "cross"
        ? lineIntersection(first, second)
        : toleranceSnap ?? [first.a, first.b, second.a, second.b].find(point =>
            liesOnSegment(point, first, tolerance) && liesOnSegment(point, second, tolerance));
      if (!intersection) continue;
      addSplit(first, intersection, tolerance);
      addSplit(second, intersection, tolerance);
    }
  }

  const pointByKey = new Map<string, Point2>();
  for (const wall of usable) {
    for (const split of wall.splits) pointByKey.set(coordinateKey(split.point), split.point);
  }
  const points = [...pointByKey.values()].sort((a, b) => a.x - b.x || a.y - b.y);
  const nodeIdByKey = new Map(points.map((point, index) => [coordinateKey(point), `n${index + 1}`]));
  const incident = new Map<string, Set<string>>();
  const edges: WallNetworkEdge[] = [];

  for (const wall of usable) {
    const unique = new Map<string, SplitPoint>();
    for (const split of wall.splits.sort((a, b) => a.t - b.t)) {
      unique.set(coordinateKey(split.point), split);
    }
    const ordered = [...unique.values()].sort((a, b) => a.t - b.t);
    for (let index = 0; index < ordered.length - 1; index += 1) {
      const start = ordered[index].point;
      const end = ordered[index + 1].point;
      const startNodeId = nodeIdByKey.get(coordinateKey(start))!;
      const endNodeId = nodeIdByKey.get(coordinateKey(end))!;
      if (startNodeId === endNodeId) continue;
      edges.push({
        id: `${wall.id}:${index + 1}`,
        wallId: wall.id,
        startNodeId,
        endNodeId,
        start,
        end,
      });
      for (const nodeId of [startNodeId, endNodeId]) {
        const set = incident.get(nodeId) ?? new Set<string>();
        set.add(wall.id);
        incident.set(nodeId, set);
      }
    }
  }

  const nodes: WallNetworkNode[] = points.map(point => {
    const id = nodeIdByKey.get(coordinateKey(point))!;
    return { id, point, incidentWallIds: [...(incident.get(id) ?? [])].sort() };
  });
  const degree = new Map<string, number>();
  for (const edge of edges) {
    degree.set(edge.startNodeId, (degree.get(edge.startNodeId) ?? 0) + 1);
    degree.set(edge.endNodeId, (degree.get(edge.endNodeId) ?? 0) + 1);
  }
  for (const node of nodes) {
    if ((degree.get(node.id) ?? 0) === 1) {
      issues.push({
        code: "DANGLING_ENDPOINT",
        wallIds: node.incidentWallIds,
        message: `Wall network has an open endpoint at (${node.point.x}, ${node.point.y})`,
      });
    }
  }

  const adjacency = new Map<string, { edge: WallNetworkEdge; to: string; angle: number }[]>();
  for (const edge of edges) {
    const forward = {
      edge, to: edge.endNodeId,
      angle: Math.atan2(edge.end.y - edge.start.y, edge.end.x - edge.start.x),
    };
    const reverse = {
      edge, to: edge.startNodeId,
      angle: Math.atan2(edge.start.y - edge.end.y, edge.start.x - edge.end.x),
    };
    adjacency.set(edge.startNodeId, [...(adjacency.get(edge.startNodeId) ?? []), forward]);
    adjacency.set(edge.endNodeId, [...(adjacency.get(edge.endNodeId) ?? []), reverse]);
  }
  for (const list of adjacency.values()) list.sort((a, b) => a.angle - b.angle || a.to.localeCompare(b.to));

  const visited = new Set<string>();
  const rooms: RoomBoundary[] = [];
  const hasOverlappingWalls = issues.some(issue => issue.code === "OVERLAPPING_WALLS");
  for (const edge of hasOverlappingWalls ? [] : edges) {
    for (const direction of [0, 1] as const) {
      const startNode = direction === 0 ? edge.startNodeId : edge.endNodeId;
      const nextNode = direction === 0 ? edge.endNodeId : edge.startNodeId;
      const startKey = `${edge.id}|${startNode}|${nextNode}`;
      if (visited.has(startKey)) continue;

      const ring: Point2[] = [];
      const boundaryWallIds = new Set<string>();
      let currentEdge = edge;
      let from = startNode;
      let to = nextNode;
      let closed = false;
      for (let step = 0; step <= edges.length * 2 + 1; step += 1) {
        const key = `${currentEdge.id}|${from}|${to}`;
        if (visited.has(key)) {
          closed = key === startKey;
          break;
        }
        visited.add(key);
        const fromPoint = nodes.find(node => node.id === from)!.point;
        ring.push(fromPoint);
        boundaryWallIds.add(currentEdge.wallId);
        const options = adjacency.get(to) ?? [];
        const reverseIndex = options.findIndex(option =>
          option.edge.id === currentEdge.id && option.to === from);
        if (reverseIndex < 0 || options.length === 0) break;
        const next = options[(reverseIndex - 1 + options.length) % options.length];
        from = to;
        to = next.to;
        currentEdge = next.edge;
        if (from === startNode && to === nextNode && currentEdge.id === edge.id) {
          closed = true;
          break;
        }
      }
      if (!closed || ring.length < 3) continue;
      const area = signedRingArea(ring);
      if (area <= tolerance.area) continue;
      const validation = validateSimpleRing(ring, tolerance);
      if (!validation.valid) {
        issues.push({
          code: "INVALID_FACE",
          wallIds: [...boundaryWallIds].sort(),
          message: `Extracted face is not a simple ring: ${validation.errors.join("; ")}`,
        });
        continue;
      }
      const canonical = ring.map(coordinateKey).join("|");
      rooms.push({
        id: `room:${canonical}`,
        boundary: ring,
        area,
        wallIds: [...boundaryWallIds].sort(),
      });
    }
  }

  rooms.sort((a, b) => a.area - b.area || a.id.localeCompare(b.id));
  return {
    nodes,
    edges,
    rooms,
    issues,
    valid: !issues.some(issue =>
      issue.code === "EMPTY_ID" || issue.code === "DUPLICATE_ID" ||
      issue.code === "DEGENERATE_WALL" || issue.code === "OVERLAPPING_WALLS" ||
      issue.code === "INVALID_FACE"),
  };
}
