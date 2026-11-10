import { difference, intersection, union, type Geom } from "polyclip-ts";
import type { HostedOpening, WallElement } from "../domain/schema";
import {
  pointInRing,
  signedRingArea,
  type GeometryTolerance,
  type Point2,
} from "./primitives";
import type { WallPlanRegion, WallRegionResult } from "./wall-regions";
import { extrudeWallRegions, type WallSolidResult } from "./wall-solids";
import type { WallOffsetPanel } from "./wall-offsets";

type Ring = [number, number][];
type Polygon = Ring[];
type MultiPolygon = Polygon[];

interface OpeningFootprint {
  opening: HostedOpening;
  ring: readonly Point2[];
  geometry: Geom;
  sillElevation: number;
  headElevation: number;
  area: number;
}

export interface WallVolumeLayer {
  baseElevation: number;
  topElevation: number;
  activeOpeningIds: readonly string[];
  regions: WallRegionResult;
  /** Each layer is a set of individually closed cells; interfaces are not stitched yet. */
  solids: WallSolidResult;
}

export interface WallOpeningVolumeResult {
  layers: readonly WallVolumeLayer[];
  baseVolume: number;
  removedVolume: number;
  remainingVolume: number;
}

function asMultiPolygon(geometry: Geom): MultiPolygon {
  // The package returns MultiPolygon for non-empty boolean results.
  return geometry as MultiPolygon;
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

function unionGeometries(geometries: readonly Geom[]): Geom {
  if (geometries.length === 0) return [];
  return union(geometries[0], ...geometries.slice(1));
}

function geometryArea(geometry: Geom): number {
  return asMultiPolygon(geometry).reduce((sum, polygon) => {
    if (!polygon.length) return sum;
    const outer = openRing(polygon[0]);
    return sum + Math.abs(signedRingArea(outer)) -
      polygon.slice(1).reduce((holes, ring) => holes + Math.abs(signedRingArea(openRing(ring))), 0);
  }, 0);
}

function geometryFromRegions(regions: readonly WallPlanRegion[]): Geom {
  return [...regions].sort((a, b) => a.id.localeCompare(b.id)).map(region => [
    region.outer.map(point => [point.x, point.y] as [number, number]),
    ...region.holes.map(ring => ring.map(point => [point.x, point.y] as [number, number])),
  ]) as MultiPolygon;
}

function panelGeometry(panel: WallOffsetPanel): Geom {
  return [[panel.corners.map(point => [point.x, point.y] as [number, number])]];
}

function regionKey(ring: readonly Point2[]): string {
  let minIndex = 0;
  for (let index = 1; index < ring.length; index += 1) {
    if (ring[index].x < ring[minIndex].x ||
        (ring[index].x === ring[minIndex].x && ring[index].y < ring[minIndex].y)) minIndex = index;
  }
  const canonical = [...ring.slice(minIndex), ...ring.slice(0, minIndex)];
  const min = canonical[0];
  return `${min.x},${min.y},${Math.abs(signedRingArea(ring))},${canonical.map(point => `${point.x}:${point.y}`).join(";")}`;
}

function sourceRegionFor(
  point: Point2,
  regions: readonly WallPlanRegion[],
  tolerance: GeometryTolerance,
): WallPlanRegion | undefined {
  return [...regions].sort((a, b) => a.id.localeCompare(b.id)).find(region =>
    pointInRing(point, region.outer, tolerance) !== "outside" &&
    region.holes.every(hole => pointInRing(point, hole, tolerance) === "outside"),
  );
}

function toRegionResult(
  geometry: Geom,
  source: WallRegionResult,
  layerIndex: number,
  tolerance: GeometryTolerance,
  sourcePanels?: readonly WallOffsetPanel[],
): WallRegionResult {
  const polygons = asMultiPolygon(geometry).map((polygon, index) => {
    if (!polygon.length) throw new Error("Opening subtraction returned a polygon without an outer ring");
    const outer = orient(openRing(polygon[0]), true);
    const holes = polygon.slice(1).map(ring => orient(openRing(ring), false));
    const area = signedRingArea(outer) - holes.reduce((sum, hole) => sum + Math.abs(signedRingArea(hole)), 0);
    if (!Number.isFinite(area) || area <= tolerance.area) {
      throw new Error(`Opening subtraction generated a degenerate region at layer ${layerIndex + 1}`);
    }
    const regionGeometry: Geom = [[
      outer.map(point => [point.x, point.y] as [number, number]),
      ...holes.map(ring => ring.map(point => [point.x, point.y] as [number, number])),
    ]];
    const sourceRegion = sourceRegionFor(outer[0], source.regions, tolerance);
    const overlappingPanels = sourcePanels?.filter(panel =>
      geometryArea(intersection(regionGeometry, panelGeometry(panel))) > tolerance.area,
    ) ?? [];
    return {
      id: `wall-layer:${layerIndex + 1}:region:${index + 1}`,
      outer,
      holes,
      area,
      sourceEdgeIds: sourcePanels
        ? overlappingPanels.map(panel => panel.edgeId).sort()
        : sourceRegion?.sourceEdgeIds ?? [],
      sourceWallIds: sourcePanels
        ? [...new Set(overlappingPanels.map(panel => panel.wallId))].sort()
        : sourceRegion?.sourceWallIds ?? [],
      key: regionKey(outer),
    };
  }).sort((a, b) => a.key.localeCompare(b.key));
  return {
    sourcePanelCount: source.sourcePanelCount,
    regions: polygons.map(({ key: _key, ...region }, index) => ({
      ...region,
      id: `wall-layer:${layerIndex + 1}:region:${index + 1}`,
    })),
  };
}

function buildOpeningFootprint(
  opening: HostedOpening,
  wall: WallElement,
  baseElevation: number,
  tolerance: GeometryTolerance,
  allowJunctionAdjacent: boolean,
): OpeningFootprint {
  const start = { x: wall.start[0], y: wall.start[1] };
  const end = { x: wall.end[0], y: wall.end[1] };
  const dx = end.x - start.x;
  const dy = end.y - start.y;
  const length = Math.hypot(dx, dy);
  if (!Number.isFinite(length) || length <= tolerance.linear) {
    throw new Error(`Opening host wall ${wall.id} has a degenerate baseline`);
  }
  if (![opening.offset, opening.width, opening.sillHeight, opening.height].every(Number.isFinite) ||
      opening.offset < 0 || opening.width <= 0 || opening.sillHeight < 0 || opening.height <= 0 ||
      opening.offset + opening.width > length + tolerance.linear ||
      opening.sillHeight + opening.height > wall.height + tolerance.linear) {
    throw new Error(`Opening ${opening.id} has invalid dimensions or exceeds its host wall`);
  }
  // Without source panels, retain the conservative clearance rule. When the
  // caller supplies original offset panels, containment is checked against
  // the host wall's own union and the cut is applied only to that wall's panels.
  if (!allowJunctionAdjacent) {
    const endClearance = length - opening.offset - opening.width;
    const minimumClearance = wall.thickness / 2 + tolerance.linear;
    if (opening.offset < minimumClearance || endClearance < minimumClearance) {
      throw new Error(`Opening ${opening.id} is too close to a wall endpoint/junction`);
    }
  }

  const direction = { x: dx / length, y: dy / length };
  const normal = { x: -direction.y, y: direction.x };
  const a = { x: start.x + direction.x * opening.offset, y: start.y + direction.y * opening.offset };
  const b = { x: start.x + direction.x * (opening.offset + opening.width), y: start.y + direction.y * (opening.offset + opening.width) };
  const half = wall.thickness / 2;
  const ring = [
    { x: a.x + normal.x * half, y: a.y + normal.y * half },
    { x: b.x + normal.x * half, y: b.y + normal.y * half },
    { x: b.x - normal.x * half, y: b.y - normal.y * half },
    { x: a.x - normal.x * half, y: a.y - normal.y * half },
  ];
  return {
    opening,
    ring,
    geometry: [ring.map(point => [point.x, point.y] as [number, number])],
    sillElevation: baseElevation + opening.sillHeight,
    headElevation: baseElevation + opening.sillHeight + opening.height,
    area: opening.width * wall.thickness,
  };
}

/**
 * Subtracts hosted door/window footprints from wall plan regions in each
 * vertical interval. When source offset panels are supplied, cuts are applied
 * only to the host wall's panels, allowing openings close to junctions without
 * erasing an intersecting neighbouring wall. Each interval is extruded as
 * individually closed cells;
 * coincident interfaces between adjacent cells are retained and are not yet
 * stitched into a single manifold shell.
 */
export function buildWallOpeningVolume(
  sourceRegions: WallRegionResult,
  walls: readonly WallElement[],
  openings: readonly HostedOpening[],
  baseElevation: number,
  topElevation: number,
  tolerance: GeometryTolerance,
  sourcePanels?: readonly WallOffsetPanel[],
): WallOpeningVolumeResult {
  if (![baseElevation, topElevation, tolerance.linear, tolerance.area].every(Number.isFinite) ||
      tolerance.linear < 0 || tolerance.area < 0 || topElevation <= baseElevation) {
    throw new Error("Wall volume elevations and tolerances must be finite with positive height");
  }
  if (sourceRegions.regions.length === 0) {
    if (openings.length) throw new Error("Cannot host openings when the source wall region is empty");
    return { layers: [], baseVolume: 0, removedVolume: 0, remainingVolume: 0 };
  }
  const wallById = new Map<string, WallElement>();
  for (const wall of walls) {
    if (!wall.id || wallById.has(wall.id)) throw new Error(`Missing or duplicate wall ID: ${wall.id}`);
    if (wall.baseElevation !== undefined && !Number.isFinite(wall.baseElevation)) {
      throw new Error(`Wall ${wall.id} base elevation must be finite`);
    }
    if (!Number.isFinite(wall.height) || wall.height <= tolerance.linear) {
      throw new Error(`Wall ${wall.id} must have a finite positive height`);
    }
    wallById.set(wall.id, wall);
  }
  if (wallById.size === 0) throw new Error("At least one wall is required for a non-empty wall volume");
  const wallBaseById = new Map([...wallById.entries()].map(([id, wall]) => [
    id, wall.baseElevation ?? baseElevation,
  ]));
  const minimumWallBase = Math.min(...wallBaseById.values());
  if (Math.abs(minimumWallBase - baseElevation) > Math.max(tolerance.linear, 1e-8)) {
    throw new Error("Base elevation must match the lowest wall base elevation in the volume operation");
  }
  const wallTopById = new Map([...wallById.entries()].map(([id, wall]) => [
    id, (wallBaseById.get(id) ?? baseElevation) + wall.height,
  ]));
  const maximumWallTop = Math.max(...wallTopById.values());
  if (Math.abs(maximumWallTop - topElevation) > Math.max(tolerance.linear, 1e-8)) {
    throw new Error("Top elevation must match the highest wall top elevation in the volume operation");
  }
  const effectiveTopElevation = maximumWallTop;
  const wallBases = [...wallBaseById.values()];
  const wallTops = [...wallTopById.values()];
  const hasMixedBases = wallBases.some(value =>
    Math.abs(value - wallBases[0]) > Math.max(tolerance.linear, 1e-8),
  );
  const hasMixedTops = wallTops.some(value =>
    Math.abs(value - wallTops[0]) > Math.max(tolerance.linear, 1e-8),
  );
  if ((hasMixedBases || hasMixedTops) && !sourcePanels) {
    throw new Error("Per-wall base or top elevation variation requires original offset panels");
  }
  const openingIds = new Set<string>();
  const footprints: OpeningFootprint[] = [];
  const orderedPanels = sourcePanels
    ? [...sourcePanels].sort((a, b) => a.wallId.localeCompare(b.wallId) || a.edgeId.localeCompare(b.edgeId))
    : undefined;
  for (const opening of openings) {
    if (!opening.id || openingIds.has(opening.id)) throw new Error(`Missing or duplicate opening ID: ${opening.id}`);
    openingIds.add(opening.id);
    const wall = wallById.get(opening.hostWallId);
    if (!wall) throw new Error(`Opening ${opening.id} references missing host wall ${opening.hostWallId}`);
    footprints.push(buildOpeningFootprint(opening, wall, wallBaseById.get(wall.id)!, tolerance, Boolean(sourcePanels)));
  }

  footprints.sort((a, b) => a.opening.id.localeCompare(b.opening.id));
  const baseGeometry = geometryFromRegions(sourceRegions.regions);
  const hostGeometryByWall = new Map<string, Geom>();
  if (orderedPanels) {
    if (!orderedPanels.length) throw new Error("Source wall panels are required when junction-aware opening cuts are enabled");
    for (const panel of orderedPanels) {
      if (!wallById.has(panel.wallId)) throw new Error(`Offset panel ${panel.edgeId} references missing wall ${panel.wallId}`);
    }
    const allPanelGeometry = unionGeometries(orderedPanels.map(panelGeometry));
    const sourceArea = geometryArea(baseGeometry);
    const panelArea = geometryArea(allPanelGeometry);
    const mismatch = geometryArea(difference(baseGeometry, allPanelGeometry)) +
      geometryArea(difference(allPanelGeometry, baseGeometry));
    if (Math.abs(sourceArea - panelArea) > Math.max(tolerance.area, sourceArea * 1e-8) ||
        mismatch > Math.max(tolerance.area, sourceArea * 1e-8)) {
      throw new Error("Source offset panels do not match the supplied unioned wall regions");
    }
    for (const footprint of footprints) {
      const hostPanels = orderedPanels.filter(panel => panel.wallId === footprint.opening.hostWallId);
      if (!hostPanels.length) throw new Error(`Opening ${footprint.opening.id} has no offset panels for its host wall`);
      const hostGeometry = unionGeometries(hostPanels.map(panelGeometry));
      hostGeometryByWall.set(footprint.opening.hostWallId, hostGeometry);
    }
  }
  for (const footprint of footprints) {
    const containmentGeometry = orderedPanels
      ? hostGeometryByWall.get(footprint.opening.hostWallId)!
      : baseGeometry;
    const containedArea = geometryArea(intersection(containmentGeometry, footprint.geometry));
    if (Math.abs(containedArea - footprint.area) > Math.max(tolerance.area, footprint.area * 1e-8)) {
      throw new Error(`Opening ${footprint.opening.id} footprint is not fully contained in its host wall geometry`);
    }
  }
  for (let first = 0; first < footprints.length; first += 1) {
    for (let second = first + 1; second < footprints.length; second += 1) {
      const overlap = geometryArea(intersection(footprints[first].geometry, footprints[second].geometry));
      if (overlap > tolerance.area) {
        throw new Error(`Opening footprints ${footprints[first].opening.id} and ${footprints[second].opening.id} overlap`);
      }
    }
  }

  const levels = [...new Set([
    baseElevation,
    effectiveTopElevation,
    ...wallBaseById.values(),
    ...wallTopById.values(),
    ...footprints.flatMap(footprint => [footprint.sillElevation, footprint.headElevation]),
  ])].sort((a, b) => a - b);
  const layers: WallVolumeLayer[] = [];
  let baseVolume = 0;
  let remainingVolume = 0;

  for (let index = 0; index < levels.length - 1; index += 1) {
    const lower = levels[index];
    const upper = levels[index + 1];
    if (upper - lower <= tolerance.linear) continue;
    const middle = (lower + upper) / 2;
    const activePanels = orderedPanels?.filter(panel =>
      middle > (wallBaseById.get(panel.wallId) ?? baseElevation) &&
      middle < (wallTopById.get(panel.wallId) ?? baseElevation),
    );
    const active = footprints.filter(footprint => {
      const hostId = footprint.opening.hostWallId;
      return middle > footprint.sillElevation && middle < footprint.headElevation &&
        middle > (wallBaseById.get(hostId) ?? baseElevation) &&
        middle < (wallTopById.get(hostId) ?? baseElevation);
    }).sort((a, b) => a.opening.id.localeCompare(b.opening.id));

    let baseLayerGeometry: Geom = baseGeometry;
    if (activePanels) {
      baseLayerGeometry = activePanels.length
        ? unionGeometries(activePanels.map(panelGeometry))
        : [];
    }
    baseVolume += geometryArea(baseLayerGeometry) * (upper - lower);

    let layerGeometry: Geom = baseLayerGeometry;
    if (active.length && activePanels) {
      const clippedPolygons: Geom[] = [];
      for (const panel of activePanels) {
        const sourcePanelGeometry = panelGeometry(panel);
        const panelCuts = active.filter(footprint => footprint.opening.hostWallId === panel.wallId);
        const clipped = panelCuts.length
          ? difference(sourcePanelGeometry, ...panelCuts.map(footprint => footprint.geometry))
          : sourcePanelGeometry;
        clippedPolygons.push(...asMultiPolygon(clipped));
      }
      layerGeometry = clippedPolygons.length ? unionGeometries(clippedPolygons) : [];
    } else if (active.length) {
      layerGeometry = difference(baseLayerGeometry, ...active.map(footprint => footprint.geometry));
    }
    const layerSource = activePanels
      ? { ...sourceRegions, sourcePanelCount: activePanels.length }
      : sourceRegions;
    const regions = toRegionResult(layerGeometry, layerSource, index, tolerance, activePanels);
    let solids: WallSolidResult;
    try {
      solids = extrudeWallRegions(regions, lower, upper, tolerance);
    } catch (error) {
      if (active.length > 0 && error instanceof Error &&
          error.message.includes("Cannot intersect a degenerate segment")) {
        const openingIds = active.map(footprint => footprint.opening.id).sort().join(", ");
        throw new Error(
          `Opening(s) ${openingIds} create a degenerate wall boundary in vertical band [${lower}, ${upper}]; ` +
          "a footprint touching a host-wall or junction boundary is unsupported",
        );
      }
      throw error;
    }
    const layerVolume = solids.solids.reduce((sum, solid) => sum + solid.volume, 0);
    remainingVolume += layerVolume;
    layers.push({
      baseElevation: lower,
      topElevation: upper,
      activeOpeningIds: active.map(footprint => footprint.opening.id).sort(),
      regions,
      solids,
    });
  }
  return {
    layers,
    baseVolume,
    removedVolume: baseVolume - remainingVolume,
    remainingVolume,
  };
}
