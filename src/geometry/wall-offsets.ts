import type { WallElement } from "../domain/schema";
import type { Point2 } from "./primitives";
import type { WallNetworkEdge, WallNetworkNode, WallNetworkResult } from "./wall-network";

export type WallJunctionKind = "endpoint" | "L" | "T" | "cross" | "corner" | "straight" | "complex";

export interface WallOffsetPanel {
  /** Unique graph edge ID; a source wall may produce multiple panels after noding. */
  edgeId: string;
  wallId: string;
  /** Ordered as start-left, end-left, end-right, start-right in baseline coordinates. */
  corners: readonly [Point2, Point2, Point2, Point2];
}

export interface WallOffsetJunction {
  nodeId: string;
  point: Point2;
  kind: WallJunctionKind;
  degree: number;
  incidentEdgeIds: readonly string[];
  incidentWallIds: readonly string[];
}

export interface WallOffsetResult {
  panels: readonly WallOffsetPanel[];
  junctions: readonly WallOffsetJunction[];
}

export interface WallOffsetOptions {
  /** Maximum permitted miter reach, relative to the larger incident half-thickness. */
  miterLimit?: number;
  /** Denominator guard for near-parallel offset lines. */
  angularTolerance?: number;
}

interface Ray {
  edge: WallNetworkEdge;
  endpoint: "start" | "end";
  direction: Point2;
  halfThickness: number;
  angle: number;
}

type SideJoin = { left?: Point2; right?: Point2 };

const CROSS_EPSILON = 1e-12;

function add(a: Point2, b: Point2): Point2 {
  return { x: a.x + b.x, y: a.y + b.y };
}

function subtract(a: Point2, b: Point2): Point2 {
  return { x: a.x - b.x, y: a.y - b.y };
}

function scale(a: Point2, amount: number): Point2 {
  return { x: a.x * amount, y: a.y * amount };
}

function cross(a: Point2, b: Point2): number {
  return a.x * b.y - a.y * b.x;
}

function length(a: Point2): number {
  return Math.hypot(a.x, a.y);
}

function leftNormal(direction: Point2): Point2 {
  return { x: -direction.y, y: direction.x };
}

function lineIntersection(
  pointA: Point2,
  directionA: Point2,
  pointB: Point2,
  directionB: Point2,
  angularTolerance: number,
): Point2 | null {
  const denominator = cross(directionA, directionB);
  if (Math.abs(denominator) <= angularTolerance) return null;
  const t = cross(subtract(pointB, pointA), directionB) / denominator;
  return add(pointA, scale(directionA, t));
}

function directionDot(a: Point2, b: Point2): number {
  return a.x * b.x + a.y * b.y;
}

function oppositeRays(a: Ray, b: Ray): boolean {
  return directionDot(a.direction, b.direction) <= -0.965925826 &&
    Math.abs(cross(a.direction, b.direction)) <= 0.258819045;
}

function classify(rays: readonly Ray[]): WallJunctionKind {
  if (rays.length === 1) return "endpoint";
  if (rays.length === 3) {
    return rays.some((ray, index) =>
      rays.slice(index + 1).some(other => oppositeRays(ray, other)),
    ) ? "T" : "complex";
  }
  if (rays.length === 4) {
    const pairings = [
      [[0, 1], [2, 3]],
      [[0, 2], [1, 3]],
      [[0, 3], [1, 2]],
    ] as const;
    return pairings.some(([[a, b], [c, d]]) =>
      oppositeRays(rays[a], rays[b]) && oppositeRays(rays[c], rays[d]),
    ) ? "cross" : "complex";
  }
  if (rays.length > 4) return "complex";
  if (rays.length !== 2) return "complex";
  const perpendicular = Math.abs(cross(rays[0].direction, rays[1].direction));
  const alignment = Math.abs(directionDot(rays[0].direction, rays[1].direction));
  if (perpendicular > 0.965925826 && alignment < 0.258819045) return "L";
  if (perpendicular < 0.017452406) return "straight";
  return "corner";
}

function endpointKey(edgeId: string, endpoint: "start" | "end"): string {
  return `${edgeId}:${endpoint}`;
}

function nodePoint(nodes: ReadonlyMap<string, WallNetworkNode>, nodeId: string): Point2 {
  const node = nodes.get(nodeId);
  if (!node) throw new Error(`Wall network references missing node ${nodeId}`);
  return node.point;
}

/**
 * Convert the already-noded centreline graph into two-sided wall offset panels.
 *
 * The wall graph owns intersection splitting and exact node identity. This
 * operation only resolves offsets at those nodes; it never performs fuzzy
 * endpoint welding or silently repairs an invalid graph.
 */
export function buildWallOffsetPanels(
  network: WallNetworkResult,
  walls: readonly Pick<WallElement, "id" | "thickness">[],
  options: WallOffsetOptions = {},
): WallOffsetResult {
  const miterLimit = options.miterLimit ?? 8;
  const angularTolerance = options.angularTolerance ?? CROSS_EPSILON;
  if (!Number.isFinite(miterLimit) || miterLimit < 1) {
    throw new Error("miterLimit must be finite and at least 1");
  }
  if (!Number.isFinite(angularTolerance) || angularTolerance <= 0 || angularTolerance >= 1) {
    throw new Error("angularTolerance must be finite and between 0 and 1");
  }
  if (!network.valid) {
    throw new Error("Cannot offset an invalid wall network; resolve its blocking issues first");
  }

  const thicknessByWall = new Map<string, number>();
  for (const wall of walls) {
    if (!wall.id || thicknessByWall.has(wall.id)) {
      throw new Error(`Wall thickness input has a missing or duplicate ID: ${wall.id}`);
    }
    if (!Number.isFinite(wall.thickness) || wall.thickness <= 0) {
      throw new Error(`Wall ${wall.id} thickness must be finite and positive`);
    }
    thicknessByWall.set(wall.id, wall.thickness);
  }

  const nodes = new Map(network.nodes.map(node => [node.id, node]));
  const raysByNode = new Map<string, Ray[]>();
  const edgeById = new Map<string, WallNetworkEdge>();
  for (const edge of network.edges) {
    if (edgeById.has(edge.id)) throw new Error(`Duplicate wall graph edge ID: ${edge.id}`);
    edgeById.set(edge.id, edge);
    const thickness = thicknessByWall.get(edge.wallId);
    if (thickness === undefined) {
      throw new Error(`Missing thickness for wall ${edge.wallId}`);
    }
    const halfThickness = thickness / 2;
    for (const endpoint of ["start", "end"] as const) {
      const nodeId = endpoint === "start" ? edge.startNodeId : edge.endNodeId;
      const origin = nodePoint(nodes, nodeId);
      const target = endpoint === "start" ? edge.end : edge.start;
      const delta = subtract(target, origin);
      const rayLength = length(delta);
      if (!Number.isFinite(rayLength) || rayLength <= 0) {
        throw new Error(`Edge ${edge.id} has a degenerate graph segment`);
      }
      const direction = scale(delta, 1 / rayLength);
      const ray: Ray = {
        edge,
        endpoint,
        direction,
        halfThickness,
        angle: Math.atan2(direction.y, direction.x),
      };
      raysByNode.set(nodeId, [...(raysByNode.get(nodeId) ?? []), ray]);
    }
  }

  const joins = new Map<string, SideJoin>();
  const junctions: WallOffsetJunction[] = [];
  for (const [nodeId, unsortedRays] of raysByNode) {
    const point = nodePoint(nodes, nodeId);
    const rays = [...unsortedRays].sort((a, b) =>
      a.angle - b.angle ||
      a.edge.wallId.localeCompare(b.edge.wallId) ||
      a.edge.id.localeCompare(b.edge.id) ||
      a.endpoint.localeCompare(b.endpoint),
    );
    junctions.push({
      nodeId,
      point,
      kind: classify(rays),
      degree: rays.length,
      incidentEdgeIds: [...new Set(rays.map(ray => ray.edge.id))].sort(),
      incidentWallIds: [...new Set(rays.map(ray => ray.edge.wallId))].sort(),
    });

    if (rays.length < 2) continue;

    // A four-way crossing is the union of two continuous wall strips. Keep
    // their centreline cross-sections intact so the four half-panels overlap
    // in the shared junction footprint instead of meeting at a single point.
    if (rays.length === 4 && classify(rays) === "cross") continue;

    // At a T, preserve the opposing host-wall strip and terminate the branch
    // on the host face. Generic pairwise mitres leave three panels point-
    // touching, which is not a connected wall region.
    if (rays.length === 3 && classify(rays) === "T") {
      let hostPair: readonly [Ray, Ray] | undefined;
      for (let first = 0; first < rays.length && !hostPair; first += 1) {
        for (let second = first + 1; second < rays.length; second += 1) {
          if (oppositeRays(rays[first], rays[second])) {
            hostPair = [rays[first], rays[second]];
            break;
          }
        }
      }
      if (hostPair &&
          hostPair[0].edge.wallId === hostPair[1].edge.wallId &&
          Math.abs(hostPair[0].halfThickness - hostPair[1].halfThickness) <= CROSS_EPSILON) {
        const branch = rays.find(ray => ray !== hostPair![0] && ray !== hostPair![1])!;
        const hostDirection = hostPair[0].direction;
        const hostNormal = leftNormal(hostDirection);
        const branchSide = cross(hostDirection, branch.direction) >= 0 ? 1 : -1;
        const hostFace = add(point, scale(hostNormal, branchSide * hostPair[0].halfThickness));
        const branchNormal = leftNormal(branch.direction);
        const branchLeft = add(hostFace, scale(branchNormal, branch.halfThickness));
        const branchRight = subtract(hostFace, scale(branchNormal, branch.halfThickness));
        // SideJoin values are expressed relative to the outward endpoint ray;
        // panel assembly performs the start/end swap for the baseline direction.
        joins.set(endpointKey(branch.edge.id, branch.endpoint), {
          left: branchLeft,
          right: branchRight,
        });
        continue;
      }
    }

    for (let index = 0; index < rays.length; index += 1) {
      const current = rays[index];
      const next = rays[(index + 1) % rays.length];
      const currentLeft = add(point, scale(leftNormal(current.direction), current.halfThickness));
      const nextRight = subtract(point, scale(leftNormal(next.direction), next.halfThickness));
      const intersection = lineIntersection(
        currentLeft, current.direction, nextRight, next.direction, angularTolerance,
      );
      const maxReach = miterLimit * Math.max(current.halfThickness, next.halfThickness);
      const withinLimit = intersection !== null &&
        length(subtract(intersection, point)) <= maxReach;
      // A bevel/midpoint fallback avoids unbounded spikes at near-parallel or
      // extremely acute junctions. It is deterministic, not a structural rule.
      const joinPoint = withinLimit && intersection
        ? intersection
        : scale(add(currentLeft, nextRight), 0.5);

      const currentKey = endpointKey(current.edge.id, current.endpoint);
      const nextKey = endpointKey(next.edge.id, next.endpoint);
      const currentJoin = joins.get(currentKey) ?? {};
      const nextJoin = joins.get(nextKey) ?? {};
      currentJoin.left = joinPoint;
      nextJoin.right = joinPoint;
      joins.set(currentKey, currentJoin);
      joins.set(nextKey, nextJoin);
    }
  }

  const panels = [...network.edges].sort((a, b) => a.id.localeCompare(b.id)).map(edge => {
    const start = edge.start;
    const end = edge.end;
    const delta = subtract(end, start);
    const edgeLength = length(delta);
    if (!Number.isFinite(edgeLength) || edgeLength <= 0) {
      throw new Error(`Edge ${edge.id} has a degenerate baseline`);
    }
    const direction = scale(delta, 1 / edgeLength);
    const normal = leftNormal(direction);
    const half = thicknessByWall.get(edge.wallId)! / 2;
    const startJoin = joins.get(endpointKey(edge.id, "start"));
    const endJoin = joins.get(endpointKey(edge.id, "end"));

    const startLeft = startJoin?.left ?? add(start, scale(normal, half));
    const startRight = startJoin?.right ?? subtract(start, scale(normal, half));
    // Endpoint rays point outward, so left/right swap at a baseline end.
    const endLeft = endJoin?.right ?? add(end, scale(normal, half));
    const endRight = endJoin?.left ?? subtract(end, scale(normal, half));
    return {
      edgeId: edge.id,
      wallId: edge.wallId,
      corners: [startLeft, endLeft, endRight, startRight] as const,
    };
  });

  junctions.sort((a, b) =>
    a.point.x - b.point.x || a.point.y - b.point.y || a.nodeId.localeCompare(b.nodeId),
  );
  return { panels, junctions };
}
