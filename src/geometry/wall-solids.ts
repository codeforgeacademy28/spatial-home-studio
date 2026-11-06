import {
  classifySegmentIntersection,
  pointInRing,
  signedRingArea,
  validateSimpleRing,
  type GeometryTolerance,
  type Point2,
} from "./primitives";
import type { WallPlanRegion, WallRegionResult } from "./wall-regions";

export interface WallSolidPoint3 {
  x: number;
  y: number;
  z: number;
}

export interface WallSolidSideFace {
  id: string;
  regionId: string;
  kind: "side";
  ringIndex: number;
  edgeIndex: number;
  vertices: readonly [WallSolidPoint3, WallSolidPoint3, WallSolidPoint3, WallSolidPoint3];
}

export interface WallSolidCapFace {
  id: string;
  regionId: string;
  kind: "bottom" | "top";
  outer: readonly WallSolidPoint3[];
  holes: readonly (readonly WallSolidPoint3[])[];
}

export type WallSolidFace = WallSolidSideFace | WallSolidCapFace;

export interface WallSolid {
  id: string;
  baseElevation: number;
  topElevation: number;
  planArea: number;
  volume: number;
  faces: readonly WallSolidFace[];
}

export interface WallSolidResult {
  solids: readonly WallSolid[];
  faceCount: number;
}

function point3(point: Point2, elevation: number): WallSolidPoint3 {
  return { x: point.x, y: point.y, z: elevation };
}

function reverseIfNeeded<T>(values: readonly T[], reverse: boolean): T[] {
  return reverse ? [...values].reverse() : [...values];
}

function validateRegion(region: WallPlanRegion, tolerance: GeometryTolerance): void {
  if (!region.id) throw new Error("Wall plan region requires a stable ID");
  const outer = validateSimpleRing(region.outer, tolerance);
  if (!outer.valid || outer.signedArea <= 0) {
    throw new Error(`Region ${region.id} outer ring must be simple and counter-clockwise: ${outer.errors.join("; ")}`);
  }
  let area = outer.signedArea;
  for (let holeIndex = 0; holeIndex < region.holes.length; holeIndex += 1) {
    const hole = region.holes[holeIndex];
    const validation = validateSimpleRing(hole, tolerance);
    if (!validation.valid || validation.signedArea >= 0) {
      throw new Error(`Region ${region.id} hole ${holeIndex + 1} must be simple and clockwise: ${validation.errors.join("; ")}`);
    }
    if (hole.some(point => pointInRing(point, region.outer, tolerance) !== "inside")) {
      throw new Error(`Region ${region.id} hole ${holeIndex + 1} is not strictly inside its outer ring`);
    }
    for (let prior = 0; prior < holeIndex; prior += 1) {
      const other = region.holes[prior];
      if (hole.some(point => pointInRing(point, other, tolerance) !== "outside") ||
          other.some(point => pointInRing(point, hole, tolerance) !== "outside")) {
        throw new Error(`Region ${region.id} contains overlapping or nested holes`);
      }
      for (let a = 0; a < hole.length; a += 1) {
        for (let b = 0; b < other.length; b += 1) {
          const relation = classifySegmentIntersection(
            { a: hole[a], b: hole[(a + 1) % hole.length] },
            { a: other[b], b: other[(b + 1) % other.length] },
            tolerance,
          );
          if (relation !== "none") throw new Error(`Region ${region.id} contains intersecting holes`);
        }
      }
    }
    for (let a = 0; a < hole.length; a += 1) {
      for (let b = 0; b < region.outer.length; b += 1) {
        const relation = classifySegmentIntersection(
          { a: hole[a], b: hole[(a + 1) % hole.length] },
          { a: region.outer[b], b: region.outer[(b + 1) % region.outer.length] },
          tolerance,
        );
        if (relation !== "none") throw new Error(`Region ${region.id} hole touches or crosses its outer boundary`);
      }
    }
    area += validation.signedArea;
  }
  if (!Number.isFinite(region.area) || Math.abs(area - region.area) > Math.max(tolerance.area, Math.abs(region.area) * 1e-9)) {
    throw new Error(`Region ${region.id} area does not match its outer ring and holes`);
  }
}

function coordinateKey(value: number): string {
  return Object.is(value, -0) ? "0" : String(value);
}

function vertexKey(point: WallSolidPoint3): string {
  return `${coordinateKey(point.x)},${coordinateKey(point.y)},${coordinateKey(point.z)}`;
}

function edgeKey(a: WallSolidPoint3, b: WallSolidPoint3): string {
  const first = vertexKey(a);
  const second = vertexKey(b);
  return first < second ? `${first}|${second}` : `${second}|${first}`;
}

function assertClosedShell(faces: readonly WallSolidFace[], regionId: string): void {
  const incidence = new Map<string, number>();
  const addEdge = (a: WallSolidPoint3, b: WallSolidPoint3) => {
    if (vertexKey(a) === vertexKey(b)) throw new Error(`Region ${regionId} generated a degenerate solid edge`);
    const key = edgeKey(a, b);
    incidence.set(key, (incidence.get(key) ?? 0) + 1);
  };
  for (const face of faces) {
    if (face.kind === "side") {
      for (let index = 0; index < 4; index += 1) {
        addEdge(face.vertices[index], face.vertices[(index + 1) % 4]);
      }
    } else {
      for (const ring of [face.outer, ...face.holes]) {
        for (let index = 0; index < ring.length; index += 1) {
          addEdge(ring[index], ring[(index + 1) % ring.length]);
        }
      }
    }
  }
  const invalid = [...incidence.entries()].filter(([, count]) => count !== 2);
  if (invalid.length) {
    throw new Error(`Region ${regionId} is not a closed two-manifold shell: ${invalid.length} boundary edges do not have incidence two`);
  }
}

/**
 * Extrudes each validated plan region into a closed prismatic wall mass.
 * Outer and hole rings become vertical side faces; top/bottom caps retain the
 * polygon-with-holes representation for downstream triangulation.
 *
 * Hosted openings are intentionally not subtracted here yet. This is the
 * closed base-wall solid stage; opening-aware volumetric subtraction follows.
 */
export function extrudeWallRegions(
  regionResult: WallRegionResult,
  baseElevation: number,
  topElevation: number,
  tolerance: GeometryTolerance,
): WallSolidResult {
  if (![baseElevation, topElevation, tolerance.linear, tolerance.area].every(Number.isFinite) ||
      tolerance.linear < 0 || tolerance.area < 0 || topElevation <= baseElevation) {
    throw new Error("Wall solid elevations and tolerances must be finite with positive height");
  }
  const regionIds = new Set<string>();
  const solids: WallSolid[] = [];
  for (const region of [...regionResult.regions].sort((a, b) => a.id.localeCompare(b.id))) {
    if (regionIds.has(region.id)) throw new Error(`Duplicate wall region ID: ${region.id}`);
    regionIds.add(region.id);
    validateRegion(region, tolerance);
    const rings = [region.outer, ...region.holes];
    const faces: WallSolidFace[] = [];
    for (let ringIndex = 0; ringIndex < rings.length; ringIndex += 1) {
      const ring = rings[ringIndex];
      for (let edgeIndex = 0; edgeIndex < ring.length; edgeIndex += 1) {
        const a = ring[edgeIndex];
        const b = ring[(edgeIndex + 1) % ring.length];
        faces.push({
          id: `${region.id}:side:${ringIndex}:${edgeIndex}`,
          regionId: region.id,
          kind: "side",
          ringIndex,
          edgeIndex,
          vertices: [
            point3(a, baseElevation),
            point3(b, baseElevation),
            point3(b, topElevation),
            point3(a, topElevation),
          ],
        });
      }
    }
    const topOuter = region.outer.map(point => point3(point, topElevation));
    const topHoles = region.holes.map(ring => ring.map(point => point3(point, topElevation)));
    const bottomOuter = reverseIfNeeded(region.outer, true).map(point => point3(point, baseElevation));
    const bottomHoles = region.holes.map(ring => reverseIfNeeded(ring, true).map(point => point3(point, baseElevation)));
    faces.push({
      id: `${region.id}:bottom`, regionId: region.id, kind: "bottom",
      outer: bottomOuter, holes: bottomHoles,
    });
    faces.push({
      id: `${region.id}:top`, regionId: region.id, kind: "top",
      outer: topOuter, holes: topHoles,
    });
    assertClosedShell(faces, region.id);
    solids.push({
      id: `${region.id}:solid`,
      baseElevation,
      topElevation,
      planArea: region.area,
      volume: region.area * (topElevation - baseElevation),
      faces: faces.sort((a, b) => a.id.localeCompare(b.id)),
    });
  }
  return { solids, faceCount: solids.reduce((sum, solid) => sum + solid.faces.length, 0) };
}
