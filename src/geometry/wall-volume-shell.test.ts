import { describe, expect, it } from "vitest";
import type { HostedOpening, WallElement } from "../domain/schema";
import { buildWallNetwork, type WallBaseline } from "./wall-network";
import { buildWallOffsetPanels } from "./wall-offsets";
import { unionWallOffsetPanels } from "./wall-regions";
import { buildWallOpeningVolume } from "./wall-opening-volume";
import { stitchWallOpeningVolume, validateWallBoundaryShell, type WallBoundaryFace } from "./wall-volume-shell";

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
function volumeFor(openings: HostedOpening[] = []) {
  const network = buildWallNetwork([baseline], tolerance);
  const offsets = buildWallOffsetPanels(network, [wall]);
  const regions = unionWallOffsetPanels(offsets.panels, tolerance);
  return buildWallOpeningVolume(regions, [wall], openings, 0, 3, tolerance);
}

describe("stitchWallOpeningVolume", () => {
  it("stitches a door opening into a closed boundary shell with a head reveal", () => {
    const shell = stitchWallOpeningVolume(volumeFor([opening()]), tolerance);
    expect(shell.volume).toBeCloseTo(1.98, 6);
    expect(shell.faces.filter(face => face.kind === "cap" && face.surface === "interface")).toHaveLength(1);
    expect(shell.faces.some(face => face.kind === "cap" && face.surface === "interface" &&
      face.facing === "down" && Math.abs(face.elevation - 2.1) < 1e-8)).toBe(true);
    expect(shell.edgeCount).toBeGreaterThan(0);
  });

  it("stitches a window with distinct sill and head reveal caps", () => {
    const window = opening({ id: "window-a", kind: "window", sillHeight: 0.9, height: 1.2 });
    const shell = stitchWallOpeningVolume(volumeFor([window]), tolerance);
    const interfaces = shell.faces.filter(face => face.kind === "cap" && face.surface === "interface");
    expect(interfaces).toHaveLength(2);
    expect(interfaces.map(face => face.kind === "cap" ? [face.elevation, face.facing] : null))
      .toEqual([[0.9, "up"], [2.1, "down"]]);
    expect(shell.volume).toBeCloseTo(2.16, 6);
  });

  it("produces a closed shell without internal caps when there are no openings", () => {
    const shell = stitchWallOpeningVolume(volumeFor(), tolerance);
    expect(shell.faces.filter(face => face.kind === "cap").map(face => face.surface).sort())
      .toEqual(["bottom", "top"]);
    expect(shell.faces.filter(face => face.kind === "side")).toHaveLength(4);
    expect(shell.volume).toBeCloseTo(2.4, 6);
  });


  it("stitches a shorter wall top while a taller wall continues above it", () => {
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
    const volume = buildWallOpeningVolume(regions, walls, [window], 0, 3, tolerance, offsets.panels);
    const shell = stitchWallOpeningVolume(volume, tolerance);
    expect(shell.volume).toBeCloseTo(2.05, 6);
    const interfaceCaps = shell.faces.filter(face => face.kind === "cap" && face.surface === "interface");
    expect(interfaceCaps.map(face => face.kind === "cap" ? face.elevation : null).sort((a, b) => (a ?? 0) - (b ?? 0)))
      .toEqual([0.5, 2, 2.5]);
    expect(validateWallBoundaryShell(shell.faces).edgeCount).toBe(shell.edgeCount);
  });

  it("stitches a raised wall base and host-relative opening into a closed shell", () => {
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
    const window: HostedOpening = {
      id: "raised-window", kind: "window", hostWallId: "raised",
      offset: 0.5, width: 0.5, sillHeight: 0.5, height: 0.5,
    };
    const volume = buildWallOpeningVolume(regions, walls, [window], 0, 2.5, tolerance, offsets.panels);
    const shell = stitchWallOpeningVolume(volume, tolerance);
    expect(shell.volume).toBeCloseTo(0.75, 6);
    const interfaces = shell.faces.filter(face => face.kind === "cap" && face.surface === "interface");
    expect(interfaces.map(face => face.kind === "cap" ? [face.elevation, face.facing] : null))
      .toEqual([[0.5, "up"], [1, "down"], [1.5, "up"], [2, "down"]]);
    expect(validateWallBoundaryShell(shell.faces).edgeCount).toBe(shell.edgeCount);
  });

  it("returns an empty shell for an empty volume and rejects non-contiguous layers", () => {
    expect(stitchWallOpeningVolume({
      layers: [], baseVolume: 0, removedVolume: 0, remainingVolume: 0,
    }, tolerance)).toEqual({ faces: [], volume: 0, edgeCount: 0 });
    const volume = volumeFor([opening()]);
    const malformed = {
      ...volume,
      layers: volume.layers.map((layer, index) => ({
        ...layer,
        baseElevation: layer.baseElevation + (index === 1 ? 0.1 : 0),
      })),
    };
    expect(() => stitchWallOpeningVolume(malformed, tolerance)).toThrow(/contiguous/);
  });
});


function reverseBoundaryFace(face: WallBoundaryFace): WallBoundaryFace {
  if (face.kind === "side") {
    const [a, b, c, d] = face.vertices;
    return { ...face, vertices: [d, c, b, a] as const };
  }
  return {
    ...face,
    outer: [...face.outer].reverse(),
    holes: face.holes.map(hole => [...hole].reverse()),
  };
}

function cubeFaces(id: string, x0: number, y0: number, x1: number, y1: number, z0: number, z1: number): WallBoundaryFace[] {
  const ring = [
    { x: x0, y: y0 }, { x: x1, y: y0 }, { x: x1, y: y1 }, { x: x0, y: y1 },
  ];
  const point = (p: { x: number; y: number }, z: number) => ({ x: p.x, y: p.y, z });
  const faces: WallBoundaryFace[] = [];
  for (let index = 0; index < ring.length; index += 1) {
    const a = ring[index];
    const b = ring[(index + 1) % ring.length];
    faces.push({
      id: `${id}:side:${index}`, kind: "side", layerIndex: 0,
      regionId: id, ringIndex: 0, edgeIndex: index,
      vertices: [point(a, z0), point(b, z0), point(b, z1), point(a, z1)],
    });
  }
  faces.push({
    id: `${id}:bottom`, kind: "cap", surface: "bottom", facing: "down", elevation: z0,
    outer: [...ring].reverse().map(p => point(p, z0)), holes: [],
  });
  faces.push({
    id: `${id}:top`, kind: "cap", surface: "top", facing: "up", elevation: z1,
    outer: ring.map(p => point(p, z1)), holes: [],
  });
  return faces;
}

describe("validateWallBoundaryShell vertex links", () => {
  it("accepts a single closed cube shell", () => {
    const result = validateWallBoundaryShell(cubeFaces("cube", 0, 0, 1, 1, 0, 1));
    expect(result).toEqual({ edgeCount: 12, vertexCount: 8 });
  });

  it("rejects two individually closed shells that touch only at one vertex", () => {
    const touching = [
      ...cubeFaces("lower", 0, 0, 1, 1, 0, 1),
      ...cubeFaces("upper", 1, 1, 2, 2, 1, 2),
    ];
    expect(() => validateWallBoundaryShell(touching)).toThrow(/disconnected vertex link/);
  });

  it("rejects a closed edge-incidence shell with one face wound in the same direction as its neighbour", () => {
    const faces = cubeFaces("cube", 0, 0, 1, 1, 0, 1);
    const reversedOneFace = faces.map(face => {
      if (face.kind !== "side" || face.id !== "cube:side:0") return face;
      const [a, b, c, d] = face.vertices;
      return { ...face, vertices: [d, c, b, a] as const };
    });

    // Undirected edge counts remain two, so this specifically exercises the
    // oriented-edge invariant rather than the existing closure-count check.
    expect(() => validateWallBoundaryShell(reversedOneFace))
      .toThrow(/inconsistent face winding/);
  });

  it("rejects a consistently inward-wound closed component", () => {
    const faces = cubeFaces("inward", 0, 0, 1, 1, 0, 1).map(reverseBoundaryFace);
    expect(() => validateWallBoundaryShell(faces)).toThrow(/not globally outward-oriented/);
  });

  it("validates each disconnected solid component independently", () => {
    const first = cubeFaces("first", 0, 0, 1, 1, 0, 1);
    const second = cubeFaces("second", 3, 0, 4, 1, 0, 1);
    const expected = { edgeCount: 24, vertexCount: 16 };
    expect(validateWallBoundaryShell([...second, ...first])).toEqual(expected);
    expect(validateWallBoundaryShell([...first, ...second])).toEqual(expected);
    expect(() => validateWallBoundaryShell([
      ...first,
      ...second.map(reverseBoundaryFace),
    ])).toThrow(/not globally outward-oriented/);
  });

  it("accepts a translated closed component using component-local volume coordinates", () => {
    const translated = cubeFaces("translated", 1e12, -1e12, 1e12 + 1, -1e12 + 1, 1e12, 1e12 + 1);
    expect(validateWallBoundaryShell(translated)).toEqual({ edgeCount: 12, vertexCount: 8 });
  });

  it("counts a courtyard hole as part of the same outward-oriented solid component", () => {
    const outer = [
      { x: 0, y: 0 }, { x: 4, y: 0 }, { x: 4, y: 4 }, { x: 0, y: 4 },
    ];
    const hole = [
      { x: 1, y: 1 }, { x: 1, y: 3 }, { x: 3, y: 3 }, { x: 3, y: 1 },
    ];
    const point = (p: { x: number; y: number }, z: number) => ({ x: p.x, y: p.y, z });
    const sideFaces = (ring: readonly { x: number; y: number }[], id: string): WallBoundaryFace[] =>
      ring.map((a, index) => {
        const b = ring[(index + 1) % ring.length];
        return {
          id: id + ":side:" + index,
          kind: "side" as const,
          layerIndex: 0,
          regionId: "courtyard",
          ringIndex: id === "outer" ? 0 : 1,
          edgeIndex: index,
          vertices: [point(a, 0), point(b, 0), point(b, 2), point(a, 2)] as const,
        };
      });
    const faces: WallBoundaryFace[] = [
      ...sideFaces(outer, "outer"),
      ...sideFaces(hole, "hole"),
      {
        id: "courtyard:bottom",
        kind: "cap",
        surface: "bottom",
        facing: "down",
        elevation: 0,
        outer: [...outer].reverse().map(p => point(p, 0)),
        holes: [[...hole].reverse().map(p => point(p, 0))],
      },
      {
        id: "courtyard:top",
        kind: "cap",
        surface: "top",
        facing: "up",
        elevation: 2,
        outer: outer.map(p => point(p, 2)),
        holes: [hole.map(p => point(p, 2))],
      },
    ];
    expect(validateWallBoundaryShell(faces)).toEqual({ edgeCount: 24, vertexCount: 16 });
  });
});


describe("wall shell face self-intersections", () => {
  it("rejects transverse intersections between disconnected wall-solid components", () => {
    const first = cubeFaces("first", 0, 0, 1, 1, 0, 1);
    const crossing = cubeFaces("crossing", 0.5, 0.25, 1.5, 1.25, 0.1, 1.1);

    // Both components are independently closed and outward-oriented. Their
    // vertical side surfaces cross without sharing a topological vertex.
    expect(() => validateWallBoundaryShell([...first, ...crossing]))
      .toThrow(/face self-intersection/);
  });

  it("rejects coplanar positive-area overlap between side faces", () => {
    const first = cubeFaces("first", 0, 0, 1, 1, 0, 1);
    const overlapping = cubeFaces("overlapping", 0.4, 0, 1.4, 1, 0, 1);

    expect(() => validateWallBoundaryShell([...overlapping, ...first]))
      .toThrow(/face self-intersection/);
  });

  it("detects transverse side-face intersections after large coordinate translation", () => {
    const origin = 1e12;
    const first = cubeFaces(
      "translated-first", origin, -origin, origin + 1, -origin + 1, origin, origin + 1,
    );
    const crossing = cubeFaces(
      "translated-crossing", origin + 0.5, -origin + 0.25,
      origin + 1.5, -origin + 1.25, origin + 0.1, origin + 1.1,
    );

    expect(() => validateWallBoundaryShell([...first, ...crossing]))
      .toThrow(/face self-intersection/);
  });
});


describe("wall shell cap/side and cap/cap self-intersections", () => {
  it("rejects a disconnected inner solid whose side crosses an outer component cap", () => {
    const outer = cubeFaces("outer", 0, 0, 2, 2, 0, 1);
    const crossingCap = cubeFaces("crossing-cap", 0.5, 0.5, 1.5, 1.5, 0.5, 1.5);

    // The inner component is wholly inside the outer plan footprint. Its
    // vertical faces cross the outer top cap, while no side/side pair crosses.
    expect(() => validateWallBoundaryShell([...outer, ...crossingCap]))
      .toThrow(/face self-intersection/);
  });

  it("rejects coplanar overlap between a lower top cap and an upper bottom cap", () => {
    const lower = cubeFaces("lower", 0, 0, 2, 2, 0, 1);
    const upper = cubeFaces("upper", 0.5, 0.5, 1.5, 1.5, 1, 2);

    // The footprints overlap at the shared elevation, but the vertical side
    // faces remain spatially separated; only the cap pair overlaps in area.
    expect(() => validateWallBoundaryShell([...lower, ...upper]))
      .toThrow(/face self-intersection/);
  });

  it("detects cap/side intersections after a large coordinate translation", () => {
    const origin = 1e12;
    const outer = cubeFaces(
      "translated-outer", origin, -origin, origin + 2, -origin + 2, origin, origin + 1,
    );
    const crossingCap = cubeFaces(
      "translated-inner", origin + 0.5, -origin + 0.5,
      origin + 1.5, -origin + 1.5, origin + 0.5, origin + 1.5,
    );

    expect(() => validateWallBoundaryShell([...outer, ...crossingCap]))
      .toThrow(/face self-intersection/);
  });
});
