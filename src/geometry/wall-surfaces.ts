import type { HostedOpening, Storey, WallElement } from "../domain/schema";
import type { Point2 } from "./primitives";
import type { WallNetworkEdge, WallNetworkResult } from "./wall-network";
import type { WallOffsetResult } from "./wall-offsets";

export type WallSurfaceKind = "side" | "jamb" | "head" | "sill";

export interface Point3 {
  x: number;
  y: number;
  z: number;
}

export interface WallSurfaceFace {
  id: string;
  wallId: string;
  edgeId: string;
  kind: WallSurfaceKind;
  openingId?: string;
  /** Four ordered vertices. Faces are planar quads; triangulation is renderer-owned. */
  vertices: readonly [Point3, Point3, Point3, Point3];
}

export interface WallSurfaceResult {
  faces: readonly WallSurfaceFace[];
  /** Openings are real omissions from side faces, not transparent overlays. */
  openingIds: readonly string[];
}

interface OpeningSpan {
  opening: HostedOpening;
  start: number;
  end: number;
  bottom: number;
  top: number;
}

const EPSILON = 1e-9;

function finitePoint(point: Point2): boolean {
  return Number.isFinite(point.x) && Number.isFinite(point.y);
}

function distance(a: Point2, b: Point2): number {
  return Math.hypot(b.x - a.x, b.y - a.y);
}

function interpolate(a: Point2, b: Point2, t: number): Point2 {
  return { x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t };
}

function point3(point: Point2, z: number): Point3 {
  return { x: point.x, y: point.y, z };
}

function quad(
  a: Point2, b: Point2, z0: number, z1: number,
): readonly [Point3, Point3, Point3, Point3] {
  return [point3(a, z0), point3(b, z0), point3(b, z1), point3(a, z1)];
}

function projectDistance(point: Point2, start: Point2, direction: Point2): number {
  return (point.x - start.x) * direction.x + (point.y - start.y) * direction.y;
}

function addFace(
  faces: WallSurfaceFace[],
  face: WallSurfaceFace,
): void {
  if (face.vertices.some(vertex =>
    ![vertex.x, vertex.y, vertex.z].every(Number.isFinite),
  )) {
    throw new Error(`Generated non-finite wall face: ${face.id}`);
  }
  faces.push(face);
}

/**
 * Builds vertical wall-side surfaces from joined plan panels and cuts hosted
 * rectangular openings into those sides. Jamb/head/sill reveal quads span the
 * wall thickness. The result is a surface set, not yet a watertight solid:
 * junction union, end caps, top/bottom caps and manifold validation remain
 * separate engineering gates.
 */
export function buildWallSurfaces(
  network: WallNetworkResult,
  offsets: WallOffsetResult,
  walls: readonly WallElement[],
  storeys: readonly Storey[],
  openings: readonly HostedOpening[],
): WallSurfaceResult {
  if (!network.valid) throw new Error("Cannot build wall surfaces from an invalid wall network");

  const wallById = new Map<string, WallElement>();
  for (const wall of walls) {
    if (!wall.id || wallById.has(wall.id)) throw new Error(`Missing or duplicate wall ID: ${wall.id}`);
    if (![...wall.start, ...wall.end, wall.height, wall.thickness].every(Number.isFinite) ||
        (wall.baseElevation !== undefined && !Number.isFinite(wall.baseElevation)) ||
        wall.height <= 0 || wall.thickness <= 0) {
      throw new Error(`Wall ${wall.id} has invalid dimensions`);
    }
    wallById.set(wall.id, wall);
  }
  const storeyById = new Map<string, Storey>();
  for (const storey of storeys) {
    if (!storey.id || storeyById.has(storey.id) || !Number.isFinite(storey.elevation)) {
      throw new Error(`Missing, duplicate or invalid storey: ${storey.id}`);
    }
    storeyById.set(storey.id, storey);
  }

  const openingsByWall = new Map<string, HostedOpening[]>();
  const openingIds = new Set<string>();
  for (const opening of openings) {
    if (!opening.id || openingIds.has(opening.id)) throw new Error(`Missing or duplicate opening ID: ${opening.id}`);
    openingIds.add(opening.id);
    const wall = wallById.get(opening.hostWallId);
    if (!wall) throw new Error(`Opening ${opening.id} references missing wall ${opening.hostWallId}`);
    const wallLength = Math.hypot(wall.end[0] - wall.start[0], wall.end[1] - wall.start[1]);
    if (![opening.offset, opening.width, opening.sillHeight, opening.height].every(Number.isFinite) ||
        opening.offset < 0 || opening.width <= 0 || opening.sillHeight < 0 || opening.height <= 0 ||
        opening.offset + opening.width > wallLength + EPSILON ||
        opening.sillHeight + opening.height > wall.height + EPSILON) {
      throw new Error(`Opening ${opening.id} has invalid dimensions or exceeds its host wall`);
    }
    const list = openingsByWall.get(wall.id) ?? [];
    list.push(opening);
    openingsByWall.set(wall.id, list);
  }
  for (const [wallId, list] of openingsByWall) {
    list.sort((a, b) => a.offset - b.offset || a.id.localeCompare(b.id));
    for (let index = 1; index < list.length; index += 1) {
      if (list[index].offset < list[index - 1].offset + list[index - 1].width - EPSILON) {
        throw new Error(`Openings ${list[index - 1].id} and ${list[index].id} overlap on wall ${wallId}`);
      }
    }
  }

  const edgeById = new Map<string, WallNetworkEdge>();
  for (const edge of network.edges) {
    if (edgeById.has(edge.id)) throw new Error(`Duplicate graph edge ID: ${edge.id}`);
    edgeById.set(edge.id, edge);
  }

  for (const opening of openings) {
    if (!network.edges.some(edge => edge.wallId === opening.hostWallId)) {
      throw new Error(`Opening ${opening.id} host wall is absent from the wall graph`);
    }
  }
  const faces: WallSurfaceFace[] = [];
  for (const panel of [...offsets.panels].sort((a, b) => a.edgeId.localeCompare(b.edgeId))) {
    const edge = edgeById.get(panel.edgeId);
    const wall = wallById.get(panel.wallId);
    if (!edge || !wall || edge.wallId !== wall.id) {
      throw new Error(`Offset panel ${panel.edgeId} does not match a graph edge and canonical wall`);
    }
    const storey = storeyById.get(wall.storeyId);
    if (!storey) throw new Error(`Wall ${wall.id} references missing storey ${wall.storeyId}`);
    if (panel.corners.some(corner => !finitePoint(corner))) {
      throw new Error(`Offset panel ${panel.edgeId} contains non-finite corners`);
    }

    const wallStart: Point2 = { x: wall.start[0], y: wall.start[1] };
    const wallEnd: Point2 = { x: wall.end[0], y: wall.end[1] };
    const wallLength = distance(wallStart, wallEnd);
    if (!Number.isFinite(wallLength) || wallLength <= EPSILON) {
      throw new Error(`Wall ${wall.id} has a degenerate baseline`);
    }
    const direction = { x: (wallEnd.x - wallStart.x) / wallLength, y: (wallEnd.y - wallStart.y) / wallLength };
    const edgeStart = projectDistance(edge.start, wallStart, direction);
    const edgeEnd = projectDistance(edge.end, wallStart, direction);
    const normal = { x: -direction.y, y: direction.x };
    const startOffset = Math.abs((edge.start.x - wallStart.x) * normal.x + (edge.start.y - wallStart.y) * normal.y);
    const endOffset = Math.abs((edge.end.x - wallStart.x) * normal.x + (edge.end.y - wallStart.y) * normal.y);
    if (startOffset > 1e-6 || endOffset > 1e-6 ||
        edgeStart < -1e-6 || edgeEnd > wallLength + 1e-6) {
      throw new Error(`Graph edge ${edge.id} is not aligned with canonical wall ${wall.id}`);
    }
    const edgeMin = Math.min(edgeStart, edgeEnd);
    const edgeMax = Math.max(edgeStart, edgeEnd);
    const edgeLength = edgeMax - edgeMin;
    if (edgeLength <= EPSILON) throw new Error(`Graph edge ${edge.id} has no measurable length on host wall`);

    const spans: OpeningSpan[] = (openingsByWall.get(wall.id) ?? [])
      .map(opening => ({
        opening,
        start: Math.max(0, (opening.offset - edgeMin) / edgeLength),
        end: Math.min(1, (opening.offset + opening.width - edgeMin) / edgeLength),
        bottom: opening.sillHeight,
        top: opening.sillHeight + opening.height,
      }))
      .filter(span => span.end - span.start > EPSILON);

    const [startLeft, endLeft, endRight, startRight] = panel.corners;
    const leftAt = (t: number) => interpolate(startLeft, endLeft, t);
    const rightAt = (t: number) => interpolate(startRight, endRight, t);
    const base = wall.baseElevation ?? storey.elevation;
    const breaks = [...new Set([0, 1, ...spans.flatMap(span => [span.start, span.end])])]
      .sort((a, b) => a - b);

    for (let index = 0; index < breaks.length - 1; index += 1) {
      const a = breaks[index];
      const b = breaks[index + 1];
      if (b - a <= EPSILON) continue;
      const middle = (a + b) / 2;
      const active = spans.find(span => middle > span.start - EPSILON && middle < span.end + EPSILON);
      const verticalRanges: Array<readonly [number, number]> = active
        ? [[0, active.bottom], [active.top, wall.height]]
        : [[0, wall.height]];
      for (const [z0, z1] of verticalRanges) {
        if (z1 - z0 <= EPSILON) continue;
        for (const [side, from, to] of [
          ["left", leftAt(a), leftAt(b)],
          ["right", rightAt(b), rightAt(a)],
        ] as const) {
          addFace(faces, {
            id: `${panel.edgeId}:side:${side}:${index}:${z0.toFixed(9)}`,
            wallId: wall.id,
            edgeId: panel.edgeId,
            kind: "side",
            vertices: quad(from, to, base + z0, base + z1),
          });
        }
      }
    }

    for (const span of spans) {
      const opening = span.opening;
      const openingStartAlong = opening.offset;
      const openingEndAlong = opening.offset + opening.width;
      const ownsStart = openingStartAlong >= edgeMin - EPSILON && openingStartAlong < edgeMax - EPSILON;
      const ownsEnd = openingEndAlong > edgeMin + EPSILON && openingEndAlong <= edgeMax + EPSILON;
      const acrossThickness = (t: number) => [leftAt(t), rightAt(t)] as const;
      const tStart = span.start;
      const tEnd = span.end;
      if (ownsStart) {
        const [left, right] = acrossThickness(tStart);
        addFace(faces, {
          id: `${opening.id}:jamb:start`, wallId: wall.id, edgeId: panel.edgeId,
          kind: "jamb", openingId: opening.id,
          vertices: [point3(left, base + span.bottom), point3(right, base + span.bottom),
            point3(right, base + span.top), point3(left, base + span.top)],
        });
      }
      if (ownsEnd) {
        const [left, right] = acrossThickness(tEnd);
        addFace(faces, {
          id: `${opening.id}:jamb:end`, wallId: wall.id, edgeId: panel.edgeId,
          kind: "jamb", openingId: opening.id,
          vertices: [point3(right, base + span.bottom), point3(left, base + span.bottom),
            point3(left, base + span.top), point3(right, base + span.top)],
        });
      }
      if (span.bottom > EPSILON) {
        const [startLeft, startRight] = acrossThickness(tStart);
        const [endLeft, endRight] = acrossThickness(tEnd);
        addFace(faces, {
          id: `${opening.id}:sill:${panel.edgeId}`, wallId: wall.id, edgeId: panel.edgeId,
          kind: "sill", openingId: opening.id,
          vertices: [point3(startLeft, base + span.bottom), point3(endLeft, base + span.bottom),
            point3(endRight, base + span.bottom), point3(startRight, base + span.bottom)],
        });
      }
      const [headStartLeft, headStartRight] = acrossThickness(tStart);
      const [headEndLeft, headEndRight] = acrossThickness(tEnd);
      addFace(faces, {
        id: `${opening.id}:head:${panel.edgeId}`, wallId: wall.id, edgeId: panel.edgeId,
        kind: "head", openingId: opening.id,
        vertices: [point3(headStartRight, base + span.top), point3(headEndRight, base + span.top),
          point3(headEndLeft, base + span.top), point3(headStartLeft, base + span.top)],
      });
    }
  }

  faces.sort((a, b) => a.id.localeCompare(b.id));
  return { faces, openingIds: [...openingIds].sort() };
}
