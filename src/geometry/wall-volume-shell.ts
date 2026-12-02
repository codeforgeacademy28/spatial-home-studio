import { difference, type Geom } from "polyclip-ts";
import {
  signedRingArea,
  type GeometryTolerance,
  type Point2,
} from "./primitives";
import type { WallPlanRegion } from "./wall-regions";
import type { WallOpeningVolumeResult } from "./wall-opening-volume";
import type { WallSolidPoint3 } from "./wall-solids";
import { assertNoWallShellFaceSelfIntersections } from "./wall-shell-intersections";

type Ring = [number, number][];
type Polygon = Ring[];
type MultiPolygon = Polygon[];

interface CapRegion {
  outer: readonly Point2[];
  holes: readonly (readonly Point2[])[];
}

export interface WallBoundarySideFace {
  id: string;
  kind: "side";
  layerIndex: number;
  regionId: string;
  ringIndex: number;
  edgeIndex: number;
  vertices: readonly [WallSolidPoint3, WallSolidPoint3, WallSolidPoint3, WallSolidPoint3];
}

export interface WallBoundaryCapFace {
  id: string;
  kind: "cap";
  surface: "bottom" | "top" | "interface";
  facing: "up" | "down";
  elevation: number;
  outer: readonly WallSolidPoint3[];
  holes: readonly (readonly WallSolidPoint3[])[];
}

export type WallBoundaryFace = WallBoundarySideFace | WallBoundaryCapFace;

export interface WallUnifiedBoundaryShell {
  faces: readonly WallBoundaryFace[];
  volume: number;
  edgeCount: number;
}

function geometryFromRegions(regions: readonly WallPlanRegion[]): Geom {
  return regions.map(region => [
    region.outer.map(point => [point.x, point.y] as [number, number]),
    ...region.holes.map(ring => ring.map(point => [point.x, point.y] as [number, number])),
  ]) as MultiPolygon;
}

function openRing(ring: Ring): Point2[] {
  const result = ring.map(([x, y]) => ({ x, y }));
  if (result.length > 1 &&
      result[0].x === result[result.length - 1].x &&
      result[0].y === result[result.length - 1].y) result.pop();
  return result;
}

function orient(ring: Point2[], counterClockwise: boolean): Point2[] {
  const area = signedRingArea(ring);
  return (counterClockwise ? area > 0 : area < 0) ? ring : [...ring].reverse();
}

function capRegions(geometry: Geom): CapRegion[] {
  return (geometry as MultiPolygon).map(polygon => ({
    outer: orient(openRing(polygon[0]), true),
    holes: polygon.slice(1).map(ring => orient(openRing(ring), false)),
  })).sort((a, b) => {
    const key = (ring: readonly Point2[]) => {
      let minIndex = 0;
      for (let index = 1; index < ring.length; index += 1) {
        if (ring[index].x < ring[minIndex].x ||
            (ring[index].x === ring[minIndex].x && ring[index].y < ring[minIndex].y)) minIndex = index;
      }
      const canonical = [...ring.slice(minIndex), ...ring.slice(0, minIndex)];
      return `${canonical[0].x},${canonical[0].y},${Math.abs(signedRingArea(ring))},${canonical.map(point => `${point.x}:${point.y}`).join(";")}`;
    };
    return key(a.outer).localeCompare(key(b.outer));
  });
}

function pointKey(point: Point2): string {
  const x = Object.is(point.x, -0) ? 0 : point.x;
  const y = Object.is(point.y, -0) ? 0 : point.y;
  return `${x},${y}`;
}

function uniquePoints(points: readonly Point2[]): Point2[] {
  const map = new Map<string, Point2>();
  for (const point of points) map.set(pointKey(point), point);
  return [...map.values()].sort((a, b) => a.x - b.x || a.y - b.y);
}

function edgeParameter(a: Point2, b: Point2, point: Point2): number {
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  return ((point.x - a.x) * dx + (point.y - a.y) * dy) / (dx * dx + dy * dy);
}

function splitEdge(
  a: Point2,
  b: Point2,
  candidates: readonly Point2[],
  tolerance: GeometryTolerance,
): Point2[] {
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  const lengthSquared = dx * dx + dy * dy;
  const length = Math.sqrt(lengthSquared);
  const parameterTolerance = tolerance.linear / Math.max(length, tolerance.linear || 1);
  const interior = candidates
    .map(point => ({ point, t: edgeParameter(a, b, point) }))
    .filter(({ point, t }) => {
      if (t <= parameterTolerance || t >= 1 - parameterTolerance) return false;
      const projectedX = a.x + dx * t;
      const projectedY = a.y + dy * t;
      return Math.hypot(point.x - projectedX, point.y - projectedY) <= tolerance.linear;
    })
    .sort((first, second) => first.t - second.t)
    .map(item => item.point);
  const result = [a, ...interior, b];
  return result.filter((point, index) => index === 0 || pointKey(point) !== pointKey(result[index - 1]));
}

function splitRing(
  ring: readonly Point2[],
  candidates: readonly Point2[],
  tolerance: GeometryTolerance,
): Point2[] {
  const result: Point2[] = [];
  for (let index = 0; index < ring.length; index += 1) {
    const points = splitEdge(ring[index], ring[(index + 1) % ring.length], candidates, tolerance);
    result.push(...points.slice(0, -1));
  }
  return result;
}

function point3(point: Point2, elevation: number): WallSolidPoint3 {
  return { x: point.x, y: point.y, z: elevation };
}

function edgeVertexKey(point: WallSolidPoint3): string {
  const x = Object.is(point.x, -0) ? 0 : point.x;
  const y = Object.is(point.y, -0) ? 0 : point.y;
  const z = Object.is(point.z, -0) ? 0 : point.z;
  return `${x},${y},${z}`;
}


function addRingPoints(target: Point2[], region: WallPlanRegion): void {
  target.push(...region.outer);
  for (const hole of region.holes) target.push(...hole);
}

function capFace(
  id: string,
  surface: WallBoundaryCapFace["surface"],
  facing: WallBoundaryCapFace["facing"],
  elevation: number,
  region: CapRegion,
  candidates: readonly Point2[],
  tolerance: GeometryTolerance,
): WallBoundaryCapFace {
  const counterClockwise = facing === "up";
  const outer = orient([...region.outer], counterClockwise);
  const holes = region.holes.map(hole => orient([...hole], !counterClockwise));
  const splitOuter = splitRing(outer, candidates, tolerance).map(point => point3(point, elevation));
  const splitHoles = holes.map(hole =>
    splitRing(hole, candidates, tolerance).map(point => point3(point, elevation)),
  );
  return { id, kind: "cap", surface, facing, elevation, outer: splitOuter, holes: splitHoles };
}

export interface WallBoundaryValidation {
  edgeCount: number;
  vertexCount: number;
}

function faceRings(face: WallBoundaryFace): readonly (readonly WallSolidPoint3[])[] {
  return face.kind === "side" ? [face.vertices] : [face.outer, ...face.holes];
}

/**
 * Computes the oriented volume of one edge-connected boundary component.
 * Cap holes are separate, oppositely wound boundary loops of the same face,
 * so their signed fan contributions subtract their enclosed void area.
 */
function signedComponentVolume(
  faces: readonly WallBoundaryFace[],
  componentIndices: readonly number[],
): number {
  const points: WallSolidPoint3[] = [];
  for (const faceIndex of componentIndices) {
    for (const ring of faceRings(faces[faceIndex])) {
      for (const point of ring) {
        if (![point.x, point.y, point.z].every(Number.isFinite)) {
          throw new Error("Unified wall shell contains a non-finite vertex");
        }
        points.push(point);
      }
    }
  }
  if (points.length === 0) throw new Error("Unified wall shell contains an empty component");

  // A component-local origin avoids multiplying large absolute project
  // coordinates in the tetrahedral volume sum.
  const origin = [...points].sort((a, b) => {
    if (a.x !== b.x) return a.x < b.x ? -1 : 1;
    if (a.y !== b.y) return a.y < b.y ? -1 : 1;
    if (a.z !== b.z) return a.z < b.z ? -1 : 1;
    return 0;
  })[0];

  let sum = 0;
  let compensation = 0;
  const addTriangle = (a: WallSolidPoint3, b: WallSolidPoint3, c: WallSolidPoint3) => {
    const ax = a.x - origin.x;
    const ay = a.y - origin.y;
    const az = a.z - origin.z;
    const bx = b.x - origin.x;
    const by = b.y - origin.y;
    const bz = b.z - origin.z;
    const cx = c.x - origin.x;
    const cy = c.y - origin.y;
    const cz = c.z - origin.z;
    const crossX = by * cz - bz * cy;
    const crossY = bz * cx - bx * cz;
    const crossZ = bx * cy - by * cx;
    const contribution = (ax * crossX + ay * crossY + az * crossZ) / 6;
    if (![ax, ay, az, bx, by, bz, cx, cy, cz, crossX, crossY, crossZ, contribution]
      .every(Number.isFinite)) {
      throw new Error("Unified wall shell signed-volume arithmetic is non-finite");
    }
    const adjusted = contribution - compensation;
    const next = sum + adjusted;
    compensation = (next - sum) - adjusted;
    sum = next;
    if (!Number.isFinite(sum) || !Number.isFinite(compensation)) {
      throw new Error("Unified wall shell signed-volume accumulation is non-finite");
    }
  };
  const addRing = (ring: readonly WallSolidPoint3[]) => {
    if (ring.length < 3) throw new Error("Unified wall shell contains a face ring with fewer than three vertices");
    for (let index = 1; index < ring.length - 1; index += 1) {
      addTriangle(ring[0], ring[index], ring[index + 1]);
    }
  };

  for (const faceIndex of componentIndices) {
    const face = faces[faceIndex];
    if (face.kind === "side") {
      const [a, b, c, d] = face.vertices;
      addTriangle(a, b, c);
      addTriangle(a, c, d);
    } else {
      addRing(face.outer);
      for (const hole of face.holes) addRing(hole);
    }
  }
  return sum;
}

/** Validate edge incidence, face winding, outward component volume and vertex links. */
export function validateWallBoundaryShell(
  faces: readonly WallBoundaryFace[],
): WallBoundaryValidation {
  const incidence = new Map<string, { forward: number; reverse: number; faces: number[] }>();
  const vertexLinks = new Map<string, Map<string, Set<string>>>();
  const addEdge = (a: WallSolidPoint3, b: WallSolidPoint3, faceIndex: number) => {
    const first = edgeVertexKey(a);
    const second = edgeVertexKey(b);
    if (first === second) throw new Error("Unified wall shell contains a degenerate edge");
    const forward = first < second;
    const key = forward ? first + "|" + second : second + "|" + first;
    const use = incidence.get(key) ?? { forward: 0, reverse: 0, faces: [] };
    if (forward) use.forward += 1;
    else use.reverse += 1;
    use.faces.push(faceIndex);
    incidence.set(key, use);
  };
  const addRing = (ring: readonly WallSolidPoint3[], faceIndex: number) => {
    if (ring.length < 3) throw new Error("Unified wall shell contains a face ring with fewer than three vertices");
    for (let index = 0; index < ring.length; index += 1) {
      const current = edgeVertexKey(ring[index]);
      const previous = edgeVertexKey(ring[(index + ring.length - 1) % ring.length]);
      const next = edgeVertexKey(ring[(index + 1) % ring.length]);
      if (previous === next) throw new Error("Unified wall shell contains a degenerate vertex link");
      let graph = vertexLinks.get(current);
      if (!graph) {
        graph = new Map<string, Set<string>>();
        vertexLinks.set(current, graph);
      }
      const previousNeighbors = graph.get(previous) ?? new Set<string>();
      const nextNeighbors = graph.get(next) ?? new Set<string>();
      previousNeighbors.add(next);
      nextNeighbors.add(previous);
      graph.set(previous, previousNeighbors);
      graph.set(next, nextNeighbors);
    }
    for (let index = 0; index < ring.length; index += 1) {
      addEdge(ring[index], ring[(index + 1) % ring.length], faceIndex);
    }
  };

  for (let faceIndex = 0; faceIndex < faces.length; faceIndex += 1) {
    const face = faces[faceIndex];
    for (const ring of faceRings(face)) addRing(ring, faceIndex);
  }
  const invalidEdges = [...incidence.entries()].filter(([, use]) =>
    use.forward + use.reverse !== 2,
  );
  if (invalidEdges.length) {
    throw new Error("Unified wall shell is not edge-closed: " + invalidEdges.length +
      " edges do not have incidence two");
  }
  const inconsistentlyOrientedEdges = [...incidence.entries()].filter(([, use]) =>
    use.forward !== 1 || use.reverse !== 1,
  );
  if (inconsistentlyOrientedEdges.length) {
    throw new Error(
      "Unified wall shell has inconsistent face winding: " +
      inconsistentlyOrientedEdges.length +
      " shared edges are not traversed in opposite directions",
    );
  }

  const faceNeighbors = faces.map(() => new Set<number>());
  for (const [edge, use] of incidence) {
    if (use.faces.length !== 2 || use.faces[0] === use.faces[1]) {
      throw new Error("Unified wall shell edge " + edge + " is not shared by two distinct faces");
    }
    faceNeighbors[use.faces[0]].add(use.faces[1]);
    faceNeighbors[use.faces[1]].add(use.faces[0]);
  }

  for (const [vertex, graph] of vertexLinks) {
    if (graph.size < 3 || [...graph.values()].some(neighbors => neighbors.size !== 2)) {
      throw new Error("Unified wall shell has a non-manifold vertex link at " + vertex);
    }
    const first = graph.keys().next().value as string | undefined;
    if (!first) throw new Error("Unified wall shell has an empty vertex link at " + vertex);
    const visited = new Set<string>([first]);
    const queue = [first];
    while (queue.length) {
      const current = queue.shift()!;
      for (const neighbor of graph.get(current) ?? []) {
        if (!visited.has(neighbor)) {
          visited.add(neighbor);
          queue.push(neighbor);
        }
      }
    }
    if (visited.size !== graph.size) {
      throw new Error("Unified wall shell has a disconnected vertex link at " + vertex);
    }
  }

  const faceOrder = faces.map((_, index) => index).sort((a, b) =>
    faces[a].id.localeCompare(faces[b].id) || a - b,
  );
  const visitedFaces = new Set<number>();
  for (const startIndex of faceOrder) {
    if (visitedFaces.has(startIndex)) continue;
    const component: number[] = [];
    const queue = [startIndex];
    visitedFaces.add(startIndex);
    while (queue.length) {
      const current = queue.shift()!;
      component.push(current);
      for (const neighbor of faceNeighbors[current]) {
        if (!visitedFaces.has(neighbor)) {
          visitedFaces.add(neighbor);
          queue.push(neighbor);
        }
      }
    }
    component.sort((a, b) => faces[a].id.localeCompare(faces[b].id) || a - b);
    const signedVolume = signedComponentVolume(faces, component);
    if (!Number.isFinite(signedVolume) || signedVolume <= 0) {
      const componentId = faces[component[0]]?.id ?? String(startIndex);
      throw new Error(
        "Unified wall shell component " + componentId +
        " is not globally outward-oriented: signed volume must be finite and positive",
      );
    }
  }
  assertNoWallShellFaceSelfIntersections(faces, faceNeighbors);
  return { edgeCount: incidence.size, vertexCount: vertexLinks.size };
}

function assertClosedBoundary(faces: readonly WallBoundaryFace[]): number {
  return validateWallBoundaryShell(faces).edgeCount;
}

/**
 * Removes coincident internal band caps by constructing only the external
 * bottom/top caps and the symmetric-difference faces at sill/head interfaces.
 * Side-face edges are subdivided at all vertices shared by adjacent bands so
 * that the final boundary has matching edge segmentation.
 */
export function stitchWallOpeningVolume(
  volume: WallOpeningVolumeResult,
  tolerance: GeometryTolerance,
): WallUnifiedBoundaryShell {
  if (!Number.isFinite(tolerance.linear) || tolerance.linear < 0 ||
      !Number.isFinite(tolerance.area) || tolerance.area < 0) {
    throw new Error("Geometry tolerances must be finite and non-negative");
  }
  if (volume.layers.length === 0) {
    return { faces: [], volume: 0, edgeCount: 0 };
  }
  for (let index = 0; index < volume.layers.length - 1; index += 1) {
    if (Math.abs(volume.layers[index].topElevation - volume.layers[index + 1].baseElevation) > tolerance.linear) {
      throw new Error("Wall volume layers must be contiguous and ordered");
    }
  }

  const capEntries: Array<{
    id: string;
    surface: WallBoundaryCapFace["surface"];
    facing: WallBoundaryCapFace["facing"];
    elevation: number;
    region: CapRegion;
  }> = [];
  const first = volume.layers[0];
  const last = volume.layers[volume.layers.length - 1];
  for (const [index, region] of capRegions(geometryFromRegions(first.regions.regions)).entries()) {
    capEntries.push({ id: `bottom:${index}`, surface: "bottom", facing: "down", elevation: first.baseElevation, region });
  }
  for (const [index, region] of capRegions(geometryFromRegions(last.regions.regions)).entries()) {
    capEntries.push({ id: `top:${index}`, surface: "top", facing: "up", elevation: last.topElevation, region });
  }

  for (let index = 0; index < volume.layers.length - 1; index += 1) {
    const below = volume.layers[index];
    const above = volume.layers[index + 1];
    const belowGeometry = geometryFromRegions(below.regions.regions);
    const aboveGeometry = geometryFromRegions(above.regions.regions);
    const elevation = below.topElevation;
    const upFacing = difference(belowGeometry, aboveGeometry);
    const downFacing = difference(aboveGeometry, belowGeometry);
    for (const [regionIndex, region] of capRegions(upFacing).entries()) {
      capEntries.push({
        id: `interface:${index}:up:${regionIndex}`,
        surface: "interface", facing: "up", elevation, region,
      });
    }
    for (const [regionIndex, region] of capRegions(downFacing).entries()) {
      capEntries.push({
        id: `interface:${index}:down:${regionIndex}`,
        surface: "interface", facing: "down", elevation, region,
      });
    }
  }

  const allPoints: Point2[] = [];
  for (const layer of volume.layers) {
    for (const region of layer.regions.regions) addRingPoints(allPoints, region);
  }
  for (const entry of capEntries) {
    allPoints.push(...entry.region.outer);
    for (const hole of entry.region.holes) allPoints.push(...hole);
  }
  const candidates = uniquePoints(allPoints);

  const faces: WallBoundaryFace[] = [];
  for (let layerIndex = 0; layerIndex < volume.layers.length; layerIndex += 1) {
    const layer = volume.layers[layerIndex];
    for (const region of layer.regions.regions) {
      const rings = [region.outer, ...region.holes];
      for (let ringIndex = 0; ringIndex < rings.length; ringIndex += 1) {
        const split = splitRing(rings[ringIndex], candidates, tolerance);
        for (let edgeIndex = 0; edgeIndex < split.length; edgeIndex += 1) {
          const a = split[edgeIndex];
          const b = split[(edgeIndex + 1) % split.length];
          faces.push({
            id: `side:${layerIndex}:${region.id}:${ringIndex}:${edgeIndex}`,
            kind: "side",
            layerIndex,
            regionId: region.id,
            ringIndex,
            edgeIndex,
            vertices: [
              point3(a, layer.baseElevation),
              point3(b, layer.baseElevation),
              point3(b, layer.topElevation),
              point3(a, layer.topElevation),
            ],
          });
        }
      }
    }
  }

  for (const entry of capEntries) {
    faces.push(capFace(
      entry.id,
      entry.surface,
      entry.facing,
      entry.elevation,
      entry.region,
      candidates,
      tolerance,
    ));
  }
  faces.sort((a, b) => a.id.localeCompare(b.id));
  const edgeCount = assertClosedBoundary(faces);
  return { faces, volume: volume.remainingVolume, edgeCount };
}
