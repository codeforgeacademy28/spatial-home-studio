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
