import type { WallBoundaryFace } from "./wall-volume-shell";
import type { WallSolidPoint3 } from "./wall-solids";

type Vector3 = readonly [number, number, number];

interface Triangle {
  faceId: string;
  faceIndex: number;
  triangleIndex: number;
  vertices: readonly [WallSolidPoint3, WallSolidPoint3, WallSolidPoint3];
  minX: number;
  minY: number;
  minZ: number;
  maxX: number;
  maxY: number;
  maxZ: number;
  epsilon: number;
  maximumEdgeLength: number;
}

function subtract(a: WallSolidPoint3, b: WallSolidPoint3): Vector3 {
  return [a.x - b.x, a.y - b.y, a.z - b.z];
}

function cross(a: Vector3, b: Vector3): Vector3 {
  return [
    a[1] * b[2] - a[2] * b[1],
    a[2] * b[0] - a[0] * b[2],
    a[0] * b[1] - a[1] * b[0],
  ];
}

function dot(a: Vector3, b: Vector3): number {
  return a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
}

function magnitude(vector: Vector3): number {
  return Math.hypot(vector[0], vector[1], vector[2]);
}

function samePoint(a: WallSolidPoint3, b: WallSolidPoint3): boolean {
  return a.x === b.x && a.y === b.y && a.z === b.z;
}

function shareVertex(a: Triangle, b: Triangle): boolean {
  return a.vertices.some(first => b.vertices.some(second => samePoint(first, second)));
}

function makeTriangle(
  face: Extract<WallBoundaryFace, { kind: "side" }>,
  faceIndex: number,
  triangleIndex: number,
  vertices: readonly [WallSolidPoint3, WallSolidPoint3, WallSolidPoint3],
): Triangle {
  const coordinates = vertices.flatMap(point => [point.x, point.y, point.z]);
  if (!coordinates.every(Number.isFinite)) {
    throw new Error("Unified wall shell side face contains a non-finite vertex");
  }

  const edges = [
    subtract(vertices[1], vertices[0]),
    subtract(vertices[2], vertices[1]),
    subtract(vertices[0], vertices[2]),
  ];
  const maximumEdgeLength = Math.max(...edges.map(magnitude));
  if (!Number.isFinite(maximumEdgeLength) || maximumEdgeLength === 0) {
    throw new Error("Unified wall shell contains a degenerate side-face triangle");
  }

  return {
    faceId: face.id,
    faceIndex,
    triangleIndex,
    vertices,
    minX: Math.min(...vertices.map(point => point.x)),
    minY: Math.min(...vertices.map(point => point.y)),
    minZ: Math.min(...vertices.map(point => point.z)),
    maxX: Math.max(...vertices.map(point => point.x)),
    maxY: Math.max(...vertices.map(point => point.y)),
    maxZ: Math.max(...vertices.map(point => point.z)),
    maximumEdgeLength,
    epsilon: 64 * Number.EPSILON * maximumEdgeLength,
  };
}

function overlapsBounds(a: Triangle, b: Triangle): boolean {
  const epsilon = Math.max(a.epsilon, b.epsilon);
  return a.minY <= b.maxY + epsilon && b.minY <= a.maxY + epsilon &&
    a.minZ <= b.maxZ + epsilon && b.minZ <= a.maxZ + epsilon;
}

/**
 * Triangle SAT with face normals, edge cross-products and in-plane edge
 * normals. The latter are necessary for coplanar triangles. Coordinates are
 * translated to the first triangle's local origin before projection.
 */
function trianglesIntersect(a: Triangle, b: Triangle): boolean {
  const origin = a.vertices[0];
  const first = a.vertices.map(point => subtract(point, origin)) as [Vector3, Vector3, Vector3];
  const second = b.vertices.map(point => subtract(point, origin)) as [Vector3, Vector3, Vector3];
  const edgesA = [
    subtract(a.vertices[1], a.vertices[0]),
    subtract(a.vertices[2], a.vertices[1]),
    subtract(a.vertices[0], a.vertices[2]),
  ];
  const edgesB = [
    subtract(b.vertices[1], b.vertices[0]),
    subtract(b.vertices[2], b.vertices[1]),
    subtract(b.vertices[0], b.vertices[2]),
  ];
  const normalA = cross(edgesA[0], edgesA[1]);
  const normalB = cross(edgesB[0], edgesB[1]);
  const scale = Math.max(a.maximumEdgeLength, b.maximumEdgeLength);
  const areaEpsilon = 64 * Number.EPSILON * scale * scale;
  if (magnitude(normalA) <= areaEpsilon || magnitude(normalB) <= areaEpsilon) {
    throw new Error("Unified wall shell contains a numerically degenerate side-face triangle");
  }

  const axes: Vector3[] = [];
  const addAxis = (axis: Vector3, threshold: number) => {
    const length = magnitude(axis);
    if (!Number.isFinite(length)) {
      throw new Error("Unified wall shell intersection axis is non-finite");
    }
    if (length > threshold) axes.push([axis[0] / length, axis[1] / length, axis[2] / length]);
  };

  addAxis(normalA, areaEpsilon);
  addAxis(normalB, areaEpsilon);
  for (const edgeA of edgesA) {
    for (const edgeB of edgesB) addAxis(cross(edgeA, edgeB), areaEpsilon);
    addAxis(cross(normalA, edgeA), areaEpsilon * scale);
  }
  for (const edgeB of edgesB) addAxis(cross(normalB, edgeB), areaEpsilon * scale);

  const linearEpsilon = Math.max(a.epsilon, b.epsilon);
  for (const axis of axes) {
    const projectionA = first.map(point => dot(point, axis));
    const projectionB = second.map(point => dot(point, axis));
    if (![...projectionA, ...projectionB].every(Number.isFinite)) {
      throw new Error("Unified wall shell intersection projection is non-finite");
    }
    const minA = Math.min(...projectionA);
    const maxA = Math.max(...projectionA);
    const minB = Math.min(...projectionB);
    const maxB = Math.max(...projectionB);
    if (maxA < minB - linearEpsilon || maxB < minA - linearEpsilon) return false;
  }
  return true;
}

/**
 * Rejects intersections between non-adjacent side-face triangles.
 *
 * A sweep-and-prune AABB broad phase avoids comparing spatially separated
 * triangles. Triangle SAT handles both transverse and coplanar overlap. Pairs
 * belonging to one quad or sharing an exact topological vertex are excluded:
 * their expected diagonal/edge/vertex contact is part of the shell boundary.
 *
 * Cap/side and cap/cap intersections, and non-local intersections between
 * triangles that share a vertex, are intentionally left to later increments.
 */
export function assertNoWallShellSideFaceSelfIntersections(
  faces: readonly WallBoundaryFace[],
): void {
  const triangles: Triangle[] = [];
  for (let faceIndex = 0; faceIndex < faces.length; faceIndex += 1) {
    const face = faces[faceIndex];
    if (face.kind !== "side") continue;
    const [a, b, c, d] = face.vertices;
    triangles.push(
      makeTriangle(face, faceIndex, 0, [a, b, c]),
      makeTriangle(face, faceIndex, 1, [a, c, d]),
    );
  }

  triangles.sort((a, b) =>
    a.minX - b.minX || a.minY - b.minY || a.minZ - b.minZ ||
    a.faceId.localeCompare(b.faceId) || a.triangleIndex - b.triangleIndex,
  );

  const active: Triangle[] = [];
  for (const current of triangles) {
    for (let index = active.length - 1; index >= 0; index -= 1) {
      const candidate = active[index];
      if (candidate.maxX + Math.max(candidate.epsilon, current.epsilon) < current.minX) {
        active.splice(index, 1);
      }
    }

    for (const candidate of active) {
      if (candidate.faceIndex === current.faceIndex || !overlapsBounds(candidate, current)) continue;
      if (shareVertex(candidate, current)) continue;
      if (trianglesIntersect(candidate, current)) {
        const ids = [candidate.faceId, current.faceId].sort((first, second) => first.localeCompare(second));
        throw new Error(
          "Unified wall shell has a side-face self-intersection between " + ids[0] + " and " + ids[1],
        );
      }
    }
    active.push(current);
  }
}
