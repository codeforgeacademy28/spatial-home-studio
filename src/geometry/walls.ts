/**
 * Renderer-independent 2D wall footprint construction.
 *
 * Coordinates and dimensions are metres. Baselines are wall centrelines.
 * Endpoint clusters are explicit topology: crossings in the interior of a
 * baseline are not silently welded and must be split by the caller.
 */
export type Point2 = readonly [number, number];

export interface WallSegment2 {
  id: string;
  start: Point2;
  end: Point2;
  thickness: number;
}

export type JunctionKind = "endpoint" | "L" | "T" | "cross" | "corner" | "straight" | "complex";

export interface WallFootprint {
  wallId: string;
  /** Counter-clockwise footprint: start-left, end-left, end-right, start-right. */
  outline: readonly [Point2, Point2, Point2, Point2];
}

export interface WallJunction {
  point: Point2;
  kind: JunctionKind;
  incidentWallIds: readonly string[];
  degree: number;
}

export interface WallNetworkGeometry {
  footprints: readonly WallFootprint[];
  junctions: readonly WallJunction[];
}

interface Ray {
  wall: WallSegment2;
  endpoint: "start" | "end";
  direction: Point2;
  halfThickness: number;
  angle: number;
}

interface Node {
  point: Point2;
  rays: Ray[];
}

const DEFAULT_NODE_TOLERANCE = 1e-7;
const DEFAULT_MITER_LIMIT = 8;
const ANGLE_EPSILON = 1e-10;

function add(a: Point2, b: Point2): Point2 {
  return [a[0] + b[0], a[1] + b[1]];
}

function subtract(a: Point2, b: Point2): Point2 {
  return [a[0] - b[0], a[1] - b[1]];
}

function scale(a: Point2, amount: number): Point2 {
  return [a[0] * amount, a[1] * amount];
}

function dot(a: Point2, b: Point2): number {
  return a[0] * b[0] + a[1] * b[1];
}

function cross(a: Point2, b: Point2): number {
  return a[0] * b[1] - a[1] * b[0];
}

function length(a: Point2): number {
  return Math.hypot(a[0], a[1]);
}

function leftNormal(direction: Point2): Point2 {
  return [-direction[1], direction[0]];
}

function finitePoint(point: Point2): boolean {
  return Number.isFinite(point[0]) && Number.isFinite(point[1]);
}

function lineIntersection(
  pointA: Point2,
  directionA: Point2,
  pointB: Point2,
  directionB: Point2,
): Point2 | null {
  const denominator = cross(directionA, directionB);
  if (Math.abs(denominator) <= ANGLE_EPSILON) return null;
  const t = cross(subtract(pointB, pointA), directionB) / denominator;
  return add(pointA, scale(directionA, t));
}

function endpointKey(wallId: string, endpoint: "start" | "end"): string {
  return `${wallId}:${endpoint}`;
}

function classifyJunction(rays: readonly Ray[]): JunctionKind {
  if (rays.length === 1) return "endpoint";
  if (rays.length === 3) return "T";
  if (rays.length === 4) return "cross";
  if (rays.length > 4) return "complex";
  if (rays.length !== 2) return "complex";

  const alignment = Math.abs(dot(rays[0].direction, rays[1].direction));
  const perpendicular = Math.abs(cross(rays[0].direction, rays[1].direction));
  if (perpendicular > 0.965925826 && alignment < 0.258819045) return "L";
  if (perpendicular < 0.017452406) return "straight";
  return "corner";
}

/**
 * Build deterministic wall footprints and endpoint junction mitres.
 *
 * Endpoint snapping is controlled only by nodeTolerance. Miter fallback is
 * controlled by miterLimit (relative to the larger incident wall thickness).
 * Input order does not affect output ordering or the calculated geometry.
 */
export function buildWallNetwork(
  input: readonly WallSegment2[],
  options: { nodeTolerance?: number; miterLimit?: number } = {},
): WallNetworkGeometry {
  const nodeTolerance = options.nodeTolerance ?? DEFAULT_NODE_TOLERANCE;
  const miterLimit = options.miterLimit ?? DEFAULT_MITER_LIMIT;
  if (!Number.isFinite(nodeTolerance) || nodeTolerance <= 0) {
    throw new Error("nodeTolerance must be a finite positive number");
  }
  if (!Number.isFinite(miterLimit) || miterLimit < 1) {
    throw new Error("miterLimit must be finite and at least 1");
  }

  const walls = [...input].sort((a, b) => a.id.localeCompare(b.id));
  const ids = new Set<string>();
  for (const wall of walls) {
    if (!wall.id || ids.has(wall.id)) throw new Error(`Wall id is missing or duplicated: ${wall.id}`);
    ids.add(wall.id);
    if (!finitePoint(wall.start) || !finitePoint(wall.end)) {
      throw new Error(`Wall ${wall.id} has non-finite coordinates`);
    }
    if (!Number.isFinite(wall.thickness) || wall.thickness <= 0) {
      throw new Error(`Wall ${wall.id} thickness must be finite and positive`);
    }
    if (length(subtract(wall.end, wall.start)) <= nodeTolerance) {
      throw new Error(`Wall ${wall.id} has a degenerate baseline`);
    }
  }

  // Deterministic endpoint clustering. Each endpoint joins the first sorted
  // cluster whose anchor is within tolerance; no transitive fuzzy welding.
  const nodes: Node[] = [];
  const endpointNode = new Map<string, Node>();
  const endpoints = walls.flatMap((wall) => [
    { wall, endpoint: "start" as const, point: wall.start },
    { wall, endpoint: "end" as const, point: wall.end },
  ]).sort((a, b) => endpointKey(a.wall.id, a.endpoint).localeCompare(endpointKey(b.wall.id, b.endpoint)));

  for (const item of endpoints) {
    let node = nodes.find((candidate) => length(subtract(item.point, candidate.point)) <= nodeTolerance);
    if (!node) {
      node = { point: item.point, rays: [] };
      nodes.push(node);
    }
    endpointNode.set(endpointKey(item.wall.id, item.endpoint), node);
  }

  const sideJoins = new Map<string, { left?: Point2; right?: Point2 }>();
  for (const node of nodes) {
    const incident = endpoints.filter((item) => endpointNode.get(endpointKey(item.wall.id, item.endpoint)) === node);
    for (const item of incident) {
      const other = item.endpoint === "start" ? item.wall.end : item.wall.start;
      const delta = subtract(other, node.point);
      const rayLength = length(delta);
      const direction = scale(delta, 1 / rayLength);
      node.rays.push({
        wall: item.wall,
        endpoint: item.endpoint,
        direction,
        halfThickness: item.wall.thickness / 2,
        angle: Math.atan2(direction[1], direction[0]),
      });
    }
    node.rays.sort((a, b) =>
      a.angle - b.angle || a.wall.id.localeCompare(b.wall.id) || a.endpoint.localeCompare(b.endpoint),
    );

    if (node.rays.length < 2) continue;
    for (let i = 0; i < node.rays.length; i += 1) {
      const current = node.rays[i];
      const next = node.rays[(i + 1) % node.rays.length];
      const currentLeft = add(node.point, scale(leftNormal(current.direction), current.halfThickness));
      const nextRight = subtract(node.point, scale(leftNormal(next.direction), next.halfThickness));
      const intersection = lineIntersection(currentLeft, current.direction, nextRight, next.direction);
      const maxReach = miterLimit * Math.max(current.halfThickness, next.halfThickness);
      const useMiter = intersection !== null && length(subtract(intersection, node.point)) <= maxReach;
      const joinPoint = useMiter
        ? intersection
        : scale(add(currentLeft, nextRight), 0.5);

      const currentKey = endpointKey(current.wall.id, current.endpoint);
      const nextKey = endpointKey(next.wall.id, next.endpoint);
      const currentSides = sideJoins.get(currentKey) ?? {};
      const nextSides = sideJoins.get(nextKey) ?? {};
      currentSides.left = joinPoint;
      nextSides.right = joinPoint;
      sideJoins.set(currentKey, currentSides);
      sideJoins.set(nextKey, nextSides);
    }
  }

  const footprints = walls.map((wall): WallFootprint => {
    const baseline = subtract(wall.end, wall.start);
    const direction = scale(baseline, 1 / length(baseline));
    const normal = leftNormal(direction);
    const half = wall.thickness / 2;
    const startSides = sideJoins.get(endpointKey(wall.id, "start"));
    const endSides = sideJoins.get(endpointKey(wall.id, "end"));

    const startLeft = startSides?.left ?? add(wall.start, scale(normal, half));
    const startRight = startSides?.right ?? subtract(wall.start, scale(normal, half));
    // At the end the outward ray is reversed, so its left/right sides swap
    // relative to the wall's start-to-end baseline convention.
    const endLeft = endSides?.right ?? add(wall.end, scale(normal, half));
    const endRight = endSides?.left ?? subtract(wall.end, scale(normal, half));

    return { wallId: wall.id, outline: [startLeft, endLeft, endRight, startRight] };
  });

  const junctions = nodes.map((node): WallJunction => ({
    point: node.point,
    kind: classifyJunction(node.rays),
    incidentWallIds: [...new Set(node.rays.map((ray) => ray.wall.id))].sort(),
    degree: node.rays.length,
  })).sort((a, b) => a.point[0] - b.point[0] || a.point[1] - b.point[1]);

  return { footprints, junctions };
}
