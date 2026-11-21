import { describe, expect, it } from "vitest";
import type { HostedOpening, Storey, WallElement } from "../domain/schema";
import { buildWallNetwork, type WallBaseline } from "./wall-network";
import { buildWallOffsetPanels } from "./wall-offsets";
import { buildWallSurfaces } from "./wall-surfaces";

const tolerance = { linear: 1e-8, area: 1e-10 };
const storey: Storey = { id: "ground", name: "Ground", elevation: 1.25, floorToFloor: 3.2 };
const wall: WallElement = {
  id: "wall-a", storeyId: "ground", start: [0, 0], end: [4, 0], thickness: 0.2, height: 3,
};
const baseline: WallBaseline = { id: wall.id, a: { x: 0, y: 0 }, b: { x: 4, y: 0 } };

function build(openings: HostedOpening[], walls = [wall], baselines = [baseline]) {
  const network = buildWallNetwork(baselines, tolerance);
  const offsets = buildWallOffsetPanels(network, walls);
  return buildWallSurfaces(network, offsets, walls, [storey], openings);
}

describe("buildWallSurfaces", () => {
  it("creates two vertical side faces for a wall without openings", () => {
    const result = build([]);
    expect(result.faces).toHaveLength(2);
    expect(result.faces.every(face => face.kind === "side")).toBe(true);
    expect(result.faces[0].vertices.every(vertex => vertex.z >= storey.elevation && vertex.z <= storey.elevation + wall.height)).toBe(true);
  });

  it("cuts a door void and creates jamb and head reveal faces", () => {
    const door: HostedOpening = {
      id: "door-1", kind: "door", hostWallId: wall.id,
      offset: 1, width: 1, sillHeight: 0, height: 2.1,
    };
    const result = build([door]);
    const sideFaces = result.faces.filter(face => face.kind === "side");
    expect(sideFaces).toHaveLength(6);
    expect(sideFaces.some(face =>
      face.vertices.every(vertex => vertex.x > 0.9 && vertex.x < 2.1) &&
      face.vertices.every(vertex => vertex.z > storey.elevation + 2.1 - 1e-8),
    )).toBe(true);
    expect(result.faces.filter(face => face.openingId === door.id).map(face => face.kind).sort())
      .toEqual(["head", "jamb", "jamb"]);
    expect(result.openingIds).toEqual([door.id]);
  });

  it("creates sill, head and jambs for a window while retaining lower and upper wall bands", () => {
    const window: HostedOpening = {
      id: "window-1", kind: "window", hostWallId: wall.id,
      offset: 1, width: 1.2, sillHeight: 0.9, height: 1.2,
    };
    const result = build([window]);
    expect(result.faces.filter(face => face.kind === "sill")).toHaveLength(1);
    expect(result.faces.filter(face => face.kind === "head")).toHaveLength(1);
    expect(result.faces.filter(face => face.kind === "jamb")).toHaveLength(2);
    expect(result.faces.filter(face => face.kind === "side")).toHaveLength(8);
  });

  it("splits an opening across noded graph edges without inventing jambs at the split", () => {
    const crossing: WallBaseline = {
      id: "crossing", a: { x: 2, y: -1 }, b: { x: 2, y: 1 },
    };
    const door: HostedOpening = {
      id: "door-spanning", kind: "door", hostWallId: wall.id,
      offset: 1.5, width: 1, sillHeight: 0, height: 2,
    };
    const result = build([door], [wall, {
      id: "crossing", storeyId: "ground", start: [2, -1], end: [2, 1], thickness: 0.1, height: 3,
    }], [baseline, crossing]);
    expect(result.faces.filter(face => face.openingId === door.id && face.kind === "jamb")).toHaveLength(2);
    expect(result.faces.filter(face => face.openingId === door.id && face.kind === "head")).toHaveLength(2);
  });

  it("uses an explicit absolute base elevation for wall sides and hosted opening reveals", () => {
    const raisedWall: WallElement = { ...wall, baseElevation: 2 };
    const door: HostedOpening = {
      id: "raised-door", kind: "door", hostWallId: raisedWall.id,
      offset: 1, width: 1, sillHeight: 0, height: 2.1,
    };
    const result = build([door], [raisedWall], [baseline]);
    const vertices = result.faces.flatMap(face => face.vertices);
    expect(Math.min(...vertices.map(vertex => vertex.z))).toBeCloseTo(2, 8);
    expect(Math.max(...vertices.map(vertex => vertex.z))).toBeCloseTo(5, 8);
    const head = result.faces.find(face => face.kind === "head" && face.openingId === door.id);
    expect(head?.vertices.every(vertex => Math.abs(vertex.z - 4.1) < 1e-8)).toBe(true);
  });

  it("rejects overlapping openings and openings outside the host wall", () => {
    const opening = (id: string, offset: number): HostedOpening => ({
      id, kind: "window", hostWallId: wall.id, offset, width: 1,
      sillHeight: 0.8, height: 1,
    });
    expect(() => build([opening("a", 1), opening("b", 1.5)])).toThrow(/overlap/);
    expect(() => build([opening("outside", 3.5)])).toThrow(/invalid dimensions/);
  });
});
