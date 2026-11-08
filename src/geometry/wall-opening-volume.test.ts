import { describe, expect, it } from "vitest";
import type { HostedOpening, WallElement } from "../domain/schema";
import { buildWallNetwork, type WallBaseline } from "./wall-network";
import { buildWallOffsetPanels } from "./wall-offsets";
import { unionWallOffsetPanels } from "./wall-regions";
import { buildWallOpeningVolume } from "./wall-opening-volume";
import { stitchWallOpeningVolume } from "./wall-volume-shell";

const tolerance = { linear: 1e-8, area: 1e-10 };
const wall: WallElement = {
  id: "wall-a", storeyId: "ground", start: [0, 0], end: [4, 0],
  thickness: 0.2, height: 3,
};
const baseline: WallBaseline = { id: wall.id, a: { x: 0, y: 0 }, b: { x: 4, y: 0 } };
const opening = (overrides: Partial<HostedOpening> = {}): HostedOpening => ({
  id: "door-a", kind: "door", hostWallId: wall.id,
  offset: 1, width: 1, sillHeight: 0, height: 2.1,
  ...overrides,
});
function sourceRegions(walls = [wall], baselines = [baseline]) {
  const network = buildWallNetwork(baselines, tolerance);
  const offsets = buildWallOffsetPanels(network, walls);
  return unionWallOffsetPanels(offsets.panels, tolerance);
}

describe("buildWallOpeningVolume", () => {
  it("cuts a real full-thickness door void through the lower wall volume", () => {
    const result = buildWallOpeningVolume(sourceRegions(), [wall], [opening()], 0, 3, tolerance);
    expect(result.layers).toHaveLength(2);
    expect(result.layers[0].activeOpeningIds).toEqual(["door-a"]);
    expect(result.layers[0].regions.regions.reduce((sum, region) => sum + region.area, 0)).toBeCloseTo(0.6, 6);
    expect(result.layers[1].activeOpeningIds).toEqual([]);
    expect(result.layers[1].regions.regions[0].area).toBeCloseTo(0.8, 6);
    expect(result.baseVolume).toBeCloseTo(2.4, 6);
    expect(result.removedVolume).toBeCloseTo(0.42, 6);
    expect(result.remainingVolume).toBeCloseTo(1.98, 6);
  });

  it("cuts a window only between sill and head and preserves the wall below and above", () => {
    const window = opening({ id: "window-a", kind: "window", sillHeight: 0.9, height: 1.2 });
    const result = buildWallOpeningVolume(sourceRegions(), [wall], [window], 0, 3, tolerance);
    expect(result.layers.map(layer => [layer.baseElevation, layer.topElevation])).toEqual([
      [0, 0.9], [0.9, 2.1], [2.1, 3],
    ]);
    expect(result.layers.map(layer => layer.activeOpeningIds)).toEqual([[], ["window-a"], []]);
    expect(result.layers[1].regions.regions.reduce((sum, region) => sum + region.area, 0)).toBeCloseTo(0.6, 6);
    expect(result.removedVolume).toBeCloseTo(0.24, 6);
    expect(result.remainingVolume).toBeCloseTo(2.16, 6);
  });

  it("rejects overlapping openings, missing hosts and openings too close to a junction", () => {
    const second = opening({ id: "door-b", offset: 1.5 });
    expect(() => buildWallOpeningVolume(sourceRegions(), [wall], [opening(), second], 0, 3, tolerance)).toThrow(/overlap/);
    expect(() => buildWallOpeningVolume(sourceRegions(), [wall], [opening({ hostWallId: "missing" })], 0, 3, tolerance)).toThrow(/missing host/);
    expect(() => buildWallOpeningVolume(sourceRegions(), [wall], [opening({ offset: 0.05 })], 0, 3, tolerance)).toThrow(/too close/);
  });

  it("requires original offset panels when wall top elevations differ", () => {
    const shortWall: WallElement = {
      id: "wall-b", storeyId: "ground", start: [5, 0], end: [7, 0],
      thickness: 0.2, height: 2.8,
    };
    const secondBaseline: WallBaseline = { id: shortWall.id, a: { x: 5, y: 0 }, b: { x: 7, y: 0 } };
    const regions = sourceRegions([wall, shortWall], [baseline, secondBaseline]);
    expect(() => buildWallOpeningVolume(regions, [wall, shortWall], [], 0, 3, tolerance)).toThrow(/requires original offset panels/);
    const network = buildWallNetwork([baseline, secondBaseline], tolerance);
    const offsets = buildWallOffsetPanels(network, [wall, shortWall]);
    const mixed = buildWallOpeningVolume(regions, [wall, shortWall], [], 0, 3, tolerance, offsets.panels);
    expect(mixed.layers.map(layer => [layer.baseElevation, layer.topElevation])).toEqual([[0, 2.8], [2.8, 3]]);
    expect(mixed.baseVolume).toBeCloseTo(3.52, 6);
    expect(mixed.remainingVolume).toBeCloseTo(3.52, 6);
  });


  it("supports different absolute wall base elevations and host-relative opening heights", () => {
    const lowerWall: WallElement = {
      id: "lower", storeyId: "ground", start: [0, 0], end: [2, 0],
      thickness: 0.2, height: 0.5,
    };
    const raisedWall: WallElement = {
      id: "raised", storeyId: "ground", start: [5, 0], end: [7, 0],
      thickness: 0.2, height: 1.5, baseElevation: 1,
    };
    const walls = [lowerWall, raisedWall];
    const baselines: WallBaseline[] = [
      { id: "lower", a: { x: 0, y: 0 }, b: { x: 2, y: 0 } },
      { id: "raised", a: { x: 5, y: 0 }, b: { x: 7, y: 0 } },
    ];
    const network = buildWallNetwork(baselines, tolerance);
    const offsets = buildWallOffsetPanels(network, walls);
    const regions = unionWallOffsetPanels(offsets.panels, tolerance);
    const raisedWindow: HostedOpening = {
      id: "raised-window", kind: "window", hostWallId: "raised",
      offset: 0.5, width: 0.5, sillHeight: 0.5, height: 0.5,
    };

    expect(() => buildWallOpeningVolume(regions, walls, [raisedWindow], 0, 2.5, tolerance))
      .toThrow(/requires original offset panels/);
    const result = buildWallOpeningVolume(regions, walls, [raisedWindow], 0, 2.5, tolerance, offsets.panels);
    expect(result.layers.map(layer => [layer.baseElevation, layer.topElevation])).toEqual([
      [0, 0.5], [0.5, 1], [1, 1.5], [1.5, 2], [2, 2.5],
    ]);
    expect(result.layers.map(layer => layer.activeOpeningIds)).toEqual([
      [], [], [], ["raised-window"], [],
    ]);
    expect(result.layers[3].regions.regions.reduce((sum, region) => sum + region.area, 0)).toBeCloseTo(0.3, 6);
    expect(result.baseVolume).toBeCloseTo(0.8, 6);
    expect(result.removedVolume).toBeCloseTo(0.05, 6);
    expect(result.remainingVolume).toBeCloseTo(0.75, 6);
  });

  it("keeps the L-mitre branch intact when an opening stays inside the host miter footprint", () => {
    const host: WallElement = {
      id: "host", storeyId: "ground", start: [0, 0], end: [4, 0], thickness: 0.2, height: 3,
    };
    const branch: WallElement = {
      id: "branch", storeyId: "ground", start: [4, 0], end: [4, 3], thickness: 0.2, height: 3,
    };
    const baselines: WallBaseline[] = [
      { id: "host", a: { x: 0, y: 0 }, b: { x: 4, y: 0 } },
      { id: "branch", a: { x: 4, y: 0 }, b: { x: 4, y: 3 } },
    ];
    const walls = [host, branch];
    const network = buildWallNetwork(baselines, tolerance);
    const offsets = buildWallOffsetPanels(network, walls);
    const regions = unionWallOffsetPanels(offsets.panels, tolerance);
    const door: HostedOpening = {
      id: "l-mitre-door", kind: "door", hostWallId: "host",
      offset: 3.0, width: 0.8, sillHeight: 0, height: 2.1,
    };

    const result = buildWallOpeningVolume(regions, walls, [door], 0, 3, tolerance, offsets.panels);
    expect(result.removedVolume).toBeCloseTo(0.336, 6);
    expect(result.layers[0].regions.regions.some(region => region.sourceWallIds.includes("branch"))).toBe(true);
    const shell = stitchWallOpeningVolume(result, tolerance);
    expect(shell.volume).toBeCloseTo(result.remainingVolume, 8);
  });

  it("rejects an opening tangent to the L-mitre boundary with a specific diagnostic", () => {
    const host: WallElement = {
      id: "host", storeyId: "ground", start: [0, 0], end: [4, 0], thickness: 0.2, height: 3,
    };
    const branch: WallElement = {
      id: "branch", storeyId: "ground", start: [4, 0], end: [4, 3], thickness: 0.2, height: 3,
    };
    const baselines: WallBaseline[] = [
      { id: "host", a: { x: 0, y: 0 }, b: { x: 4, y: 0 } },
      { id: "branch", a: { x: 4, y: 0 }, b: { x: 4, y: 3 } },
    ];
    const walls = [host, branch];
    const network = buildWallNetwork(baselines, tolerance);
    const offsets = buildWallOffsetPanels(network, walls);
    const regions = unionWallOffsetPanels(offsets.panels, tolerance);
    const tangentDoor: HostedOpening = {
      id: "l-mitre-tangent", kind: "door", hostWallId: "host",
      offset: 3.1, width: 0.8, sillHeight: 0, height: 2.1,
    };

    expect(() => buildWallOpeningVolume(
      regions, walls, [tangentDoor], 0, 3, tolerance, offsets.panels,
    )).toThrow(/touching a host-wall or junction boundary is unsupported/);
  });

  it("rejects a rectangular opening that extends beyond the host side of an L miter", () => {
    const host: WallElement = {
      id: "host", storeyId: "ground", start: [0, 0], end: [4, 0], thickness: 0.2, height: 3,
    };
    const branch: WallElement = {
      id: "branch", storeyId: "ground", start: [4, 0], end: [4, 3], thickness: 0.2, height: 3,
    };
    const baselines: WallBaseline[] = [
      { id: "host", a: { x: 0, y: 0 }, b: { x: 4, y: 0 } },
      { id: "branch", a: { x: 4, y: 0 }, b: { x: 4, y: 3 } },
    ];
    const walls = [host, branch];
    const network = buildWallNetwork(baselines, tolerance);
    const offsets = buildWallOffsetPanels(network, walls);
    const regions = unionWallOffsetPanels(offsets.panels, tolerance);
    const door: HostedOpening = {
      id: "l-mitre-overrun", kind: "door", hostWallId: "host",
      offset: 3.1, width: 0.9, sillHeight: 0, height: 2.1,
    };

    expect(() => buildWallOpeningVolume(
      regions, walls, [door], 0, 3, tolerance, offsets.panels,
    )).toThrow(/not fully contained in its host wall geometry/);
  });

  it("supports a host-wall opening ending at a T junction without cutting the branch wall", () => {
    const host: WallElement = {
      id: "host", storeyId: "ground", start: [-2, 0], end: [2, 0], thickness: 0.2, height: 3,
    };
    const branch: WallElement = {
      id: "branch", storeyId: "ground", start: [0, -2], end: [0, 0], thickness: 0.2, height: 3,
    };
    const baselines: WallBaseline[] = [
      { id: "host", a: { x: -2, y: 0 }, b: { x: 2, y: 0 } },
      { id: "branch", a: { x: 0, y: -2 }, b: { x: 0, y: 0 } },
    ];
    const walls = [host, branch];
    const network = buildWallNetwork(baselines, tolerance);
    const offsets = buildWallOffsetPanels(network, walls);
    const regions = unionWallOffsetPanels(offsets.panels, tolerance);
    const nearJunctionDoor: HostedOpening = {
      id: "junction-door", kind: "door", hostWallId: "host",
      offset: 1.5, width: 0.5, sillHeight: 0, height: 2.1,
    };

    const result = buildWallOpeningVolume(
      regions, walls, [nearJunctionDoor], 0, 3, tolerance, offsets.panels,
    );
    expect(result.removedVolume).toBeCloseTo(0.21, 6);
    expect(result.remainingVolume).toBeCloseTo(3.33, 6);
    expect(result.layers[0].regions.regions.reduce((sum, region) => sum + region.area, 0))
      .toBeCloseTo(1.08, 6);
    expect(result.layers[0].regions.regions.some(region => region.sourceWallIds.includes("branch"))).toBe(true);
  });


  it("preserves a crossing wall where a host-only opening footprint overlaps the junction", () => {
    const host: WallElement = {
      id: "host", storeyId: "ground", start: [-2, 0], end: [2, 0], thickness: 0.2, height: 3,
    };
    const crossing: WallElement = {
      id: "crossing", storeyId: "ground", start: [0, -2], end: [0, 2], thickness: 0.2, height: 3,
    };
    const baselines: WallBaseline[] = [
      { id: "host", a: { x: -2, y: 0 }, b: { x: 2, y: 0 } },
      { id: "crossing", a: { x: 0, y: -2 }, b: { x: 0, y: 2 } },
    ];
    const walls = [host, crossing];
    const network = buildWallNetwork(baselines, tolerance);
    const offsets = buildWallOffsetPanels(network, walls);
    const regions = unionWallOffsetPanels(offsets.panels, tolerance);
    const door: HostedOpening = {
      id: "cross-door", kind: "door", hostWallId: "host",
      offset: 1.5, width: 0.5, sillHeight: 0, height: 2.1,
    };
    const result = buildWallOpeningVolume(
      regions, walls, [door], 0, 3, tolerance, offsets.panels,
    );
    // The 0.1 m² door footprint overlaps the crossing wall by 0.02 m².
    // Only the host wall is cut, so the crossing-wall material remains.
    expect(result.removedVolume).toBeCloseTo(0.168, 6);
    expect(result.remainingVolume).toBeCloseTo(4.512, 6);
    expect(result.layers[0].regions.regions.some(region => region.sourceWallIds.includes("crossing"))).toBe(true);
  });


  it("clips an opening across two graph-split host panels while retaining the crossing wall", () => {
    const host: WallElement = {
      id: "host", storeyId: "ground", start: [-2, 0], end: [2, 0], thickness: 0.2, height: 3,
    };
    const crossing: WallElement = {
      id: "crossing", storeyId: "ground", start: [0, -2], end: [0, 2], thickness: 0.2, height: 3,
    };
    const baselines: WallBaseline[] = [
      { id: "host", a: { x: -2, y: 0 }, b: { x: 2, y: 0 } },
      { id: "crossing", a: { x: 0, y: -2 }, b: { x: 0, y: 2 } },
    ];
    const walls = [host, crossing];
    const network = buildWallNetwork(baselines, tolerance);
    const offsets = buildWallOffsetPanels(network, walls);
    const regions = unionWallOffsetPanels(offsets.panels, tolerance);
    const openingAcrossSplit: HostedOpening = {
      id: "split-door", kind: "door", hostWallId: "host",
      offset: 1.25, width: 1.5, sillHeight: 0, height: 2.1,
    };
    const hostPanels = offsets.panels.filter(panel => panel.wallId === "host");
    expect(hostPanels).toHaveLength(2);
    const result = buildWallOpeningVolume(
      regions, walls, [openingAcrossSplit], 0, 3, tolerance, offsets.panels,
    );
    // The 0.30 m² opening overlaps the crossing wall by 0.04 m².
    expect(result.removedVolume).toBeCloseTo(0.546, 6);
    expect(result.remainingVolume).toBeCloseTo(4.134, 6);
    expect(result.layers[0].regions.regions.reduce((sum, region) => sum + region.area, 0))
      .toBeCloseTo(1.3, 6);
    expect(result.layers[0].regions.regions.some(region => region.sourceWallIds.includes("crossing"))).toBe(true);
  });


  it("produces byte-stable volume shells when wall, panel and opening input order changes", () => {
    const host: WallElement = {
      id: "host", storeyId: "ground", start: [-2, 0], end: [2, 0], thickness: 0.2, height: 3,
    };
    const crossing: WallElement = {
      id: "crossing", storeyId: "ground", start: [0, -2], end: [0, 2], thickness: 0.2, height: 3,
    };
    const walls = [host, crossing];
    const baselines: WallBaseline[] = [
      { id: "host", a: { x: -2, y: 0 }, b: { x: 2, y: 0 } },
      { id: "crossing", a: { x: 0, y: -2 }, b: { x: 0, y: 2 } },
    ];
    const network = buildWallNetwork(baselines, tolerance);
    const offsets = buildWallOffsetPanels(network, walls);
    const regions = unionWallOffsetPanels(offsets.panels, tolerance);
    const openings: HostedOpening[] = [
      { id: "door-host", kind: "door", hostWallId: "host", offset: 0.5, width: 0.6, sillHeight: 0, height: 2.1 },
      { id: "window-cross", kind: "window", hostWallId: "crossing", offset: 2.5, width: 0.6, sillHeight: 0.9, height: 1.2 },
    ];
    const first = buildWallOpeningVolume(regions, walls, openings, 0, 3, tolerance, offsets.panels);
    const permuted = buildWallOpeningVolume(
      { ...regions, regions: [...regions.regions].reverse() },
      [...walls].reverse(),
      [...openings].reverse(),
      0, 3, tolerance,
      [...offsets.panels].reverse(),
    );
    expect(JSON.stringify(stitchWallOpeningVolume(permuted, tolerance)))
      .toBe(JSON.stringify(stitchWallOpeningVolume(first, tolerance)));
  });


  it("supports a window on a shorter wall while taller walls continue above it", () => {
    const shortWall: WallElement = {
      id: "short", storeyId: "ground", start: [0, 0], end: [2, 0], thickness: 0.2, height: 2.5,
    };
    const tallWall: WallElement = {
      id: "tall", storeyId: "ground", start: [5, 0], end: [7, 0], thickness: 0.2, height: 3,
    };
    const baselines: WallBaseline[] = [
      { id: "short", a: { x: 0, y: 0 }, b: { x: 2, y: 0 } },
      { id: "tall", a: { x: 5, y: 0 }, b: { x: 7, y: 0 } },
    ];
    const walls = [shortWall, tallWall];
    const network = buildWallNetwork(baselines, tolerance);
    const offsets = buildWallOffsetPanels(network, walls);
    const regions = unionWallOffsetPanels(offsets.panels, tolerance);
    const window: HostedOpening = {
      id: "short-window", kind: "window", hostWallId: "short",
      offset: 0.5, width: 0.5, sillHeight: 0.5, height: 1.5,
    };
    const result = buildWallOpeningVolume(regions, walls, [window], 0, 3, tolerance, offsets.panels);
    expect(result.layers.map(layer => [layer.baseElevation, layer.topElevation])).toEqual([
      [0, 0.5], [0.5, 2], [2, 2.5], [2.5, 3],
    ]);
    expect(result.layers.map(layer => layer.activeOpeningIds)).toEqual([
      [], ["short-window"], [], [],
    ]);
    expect(result.baseVolume).toBeCloseTo(2.2, 6);
    expect(result.removedVolume).toBeCloseTo(0.15, 6);
    expect(result.remainingVolume).toBeCloseTo(2.05, 6);
  });

  it("returns an empty volume result for an empty region set with no openings", () => {
    expect(buildWallOpeningVolume({ regions: [], sourcePanelCount: 0 }, [], [], 0, 3, tolerance))
      .toEqual({ layers: [], baseVolume: 0, removedVolume: 0, remainingVolume: 0 });
  });
});
