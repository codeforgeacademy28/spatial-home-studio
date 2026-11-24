import { union, type Geom } from "polyclip-ts";
import {
  minimumCoordinateOrigin,
  pointInRing,
  signedRingArea,
  validateSimpleRing,
  type GeometryTolerance,
  type Point2,
} from "./primitives";
import type { WallOffsetPanel } from "./wall-offsets";

export interface WallPlanRegion {
  id: string;
  /** Counter-clockwise outer boundary. */
  outer: readonly Point2[];
  /** Clockwise interior boundaries; these represent real holes. */
  holes: readonly (readonly Point2[])[];
  area: number;
  sourceEdgeIds: readonly string[];
  sourceWallIds: readonly string[];
}

export interface WallRegionResult {
  regions: readonly WallPlanRegion[];
  sourcePanelCount: number;
}

/** Convert an offset panel into a validated polygon-clipping ring. */
function panelPolygon(panel: WallOffsetPanel, tolerance: GeometryTolerance): Geom {
  const ring = panel.corners.map(point => [point.x, point.y] as [number, number]);
  const validation = validateSimpleRing(panel.corners, tolerance);
  if (!validation.valid) {
    throw new Error(`Wall panel ${panel.edgeId} is not a simple polygon: ${validation.errors.join("; ")}`);
  }
  return [ring];
}

function openRing(input: readonly [number, number][]): Point2[] {
  const points = input.map(([x, y]) => ({ x, y }));
  if (points.length > 1 &&
      points[0].x === points[points.length - 1].x &&
      points[0].y === points[points.length - 1].y) {
    points.pop();
  }
  return points;
}

function oriented(ring: Point2[], counterClockwise: boolean): Point2[] {
  const area = signedRingArea(ring);
  return (counterClockwise ? area > 0 : area < 0) ? ring : [...ring].reverse();
}

function ringKey(ring: readonly Point2[]): string {
  const minimum = ring.reduce((best, point) =>
    point.x < best.x || (point.x === best.x && point.y < best.y) ? point : best,
  ring[0]);
  return `${minimum.x},${minimum.y},${Math.abs(signedRingArea(ring))}`;
}

function centroid(ring: readonly Point2[]): Point2 {
  const anchor = ring[0];
  return {
    x: anchor.x + ring.reduce((sum, point) => sum + (point.x - anchor.x), 0) / ring.length,
    y: anchor.y + ring.reduce((sum, point) => sum + (point.y - anchor.y), 0) / ring.length,
  };
}

/**
 * Boolean-union overlapping offset panels into non-overlapping plan regions.
 * The clipping engine is used only for polygon topology; all source dimensions,
 * wall identity, tolerances and validation remain owned by this geometry core.
 */
export function unionWallOffsetPanels(
  panels: readonly WallOffsetPanel[],
  tolerance: GeometryTolerance,
): WallRegionResult {
  if (!Number.isFinite(tolerance.linear) || tolerance.linear < 0 ||
      !Number.isFinite(tolerance.area) || tolerance.area < 0) {
    throw new Error("Geometry tolerances must be finite and non-negative");
  }
  if (panels.length === 0) return { regions: [], sourcePanelCount: 0 };

  const ids = new Set<string>();
  const sortedPanels = [...panels].sort((a, b) => a.edgeId.localeCompare(b.edgeId));
  for (const panel of sortedPanels) {
    if (!panel.edgeId || ids.has(panel.edgeId)) {
      throw new Error(`Missing or duplicate wall panel edge ID: ${panel.edgeId}`);
    }
    ids.add(panel.edgeId);
  }

  // Boolean operations run in one shared local frame. Offset panels are first
  // translated before clipping and their canonical world coordinates are
  // restored only after region normalization and source-panel attribution.
  const origin = minimumCoordinateOrigin(sortedPanels.map(panel => panel.corners));
  const localPoint = (point: Point2): Point2 => ({
    x: point.x - origin.x,
    y: point.y - origin.y,
  });
  const localPanels: WallOffsetPanel[] = sortedPanels.map((panel): WallOffsetPanel => {
    const [a, b, c, d] = panel.corners;
    return { ...panel, corners: [localPoint(a), localPoint(b), localPoint(c), localPoint(d)] };
  });
  const polygons = localPanels.map(panel => panelPolygon(panel, tolerance));
  // polyclip-ts returns a MultiPolygon for non-empty boolean results. It uses
  // BigNumber-backed sweep predicates and exposes built-in TypeScript types.
  const clipped = union(polygons[0], ...polygons.slice(1)) as [number, number][][][];
  const normalized = clipped.map((polygon, index) => {
    if (!polygon.length) throw new Error("Polygon union returned a polygon without an outer ring");
    const outerRaw = openRing(polygon[0] as [number, number][]);
    const outer = oriented(outerRaw, true);
    const outerValidation = validateSimpleRing(outer, tolerance);
    if (!outerValidation.valid) {
      throw new Error(`Union region ${index + 1} has an invalid outer ring: ${outerValidation.errors.join("; ")}`);
    }
    const holes = polygon.slice(1).map(ring => {
      const normalizedRing = oriented(openRing(ring as [number, number][]), false);
      const validation = validateSimpleRing(normalizedRing, tolerance);
      if (!validation.valid) {
        throw new Error(`Union region ${index + 1} has an invalid hole: ${validation.errors.join("; ")}`);
      }
      return normalizedRing;
    }).sort((a, b) => ringKey(a).localeCompare(ringKey(b)));
    const area = signedRingArea(outer) - holes.reduce((sum, hole) => sum + Math.abs(signedRingArea(hole)), 0);
    if (!Number.isFinite(area) || area <= tolerance.area) {
      throw new Error(`Union region ${index + 1} has non-positive or non-finite area`);
    }
    return { outer, holes, area, key: ringKey(outer) };
  }).sort((a, b) => a.key.localeCompare(b.key) || a.area - b.area);

  const assigned = normalized.map(() => ({ edgeIds: [] as string[], wallIds: new Set<string>() }));
  for (const panel of localPanels) {
    const center = centroid(panel.corners);
    const regionIndex = normalized.findIndex(region =>
      pointInRing(center, region.outer, tolerance) !== "outside" &&
      region.holes.every(hole => pointInRing(center, hole, tolerance) === "outside"),
    );
    if (regionIndex < 0) {
      throw new Error(`Union result does not contain source panel ${panel.edgeId}`);
    }
    assigned[regionIndex].edgeIds.push(panel.edgeId);
    assigned[regionIndex].wallIds.add(panel.wallId);
  }

  const regions = normalized.map((region, index): WallPlanRegion => ({
    id: `wall-region:${index + 1}`,
    outer: region.outer.map(point => ({ x: point.x + origin.x, y: point.y + origin.y })),
    holes: region.holes.map(hole => hole.map(point => ({
      x: point.x + origin.x,
      y: point.y + origin.y,
    }))),
    area: region.area,
    sourceEdgeIds: assigned[index].edgeIds.sort(),
    sourceWallIds: [...assigned[index].wallIds].sort(),
  }));
  return { regions, sourcePanelCount: panels.length };
}
