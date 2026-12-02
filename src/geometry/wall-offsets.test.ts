import { describe, expect, it } from "vitest";
import type { WallElement } from "../domain/schema";
import { buildWallNetwork, type WallBaseline } from "./wall-network";
import { buildWallOffsetPanels } from "./wall-offsets";
import { validateSimpleRing } from "./primitives";

const tolerance = { linear: 1e-8, area: 1e-10 };
const baseline = (id: string, ax: number, ay: number, bx: number, by: number): WallBaseline => ({
  id, a: { x: ax, y: ay }, b: { x: bx, y: by },
});
const wall = (id: string, thickness = 0.2): Pick<WallElement, "id" | "thickness"> => ({ id, thickness });

function build(input: WallBaseline[], thickness = 0.2) {
  const graph = buildWallNetwork(input, tolerance);
  const widths = [...new Set(input.map(item => item.id))].map(id => wall(id, thickness));
  return buildWallOffsetPanels(graph, widths);
}

describe("buildWallOffsetPanels", () => {
  it("offsets an isolated wall centreline equally on both sides", () => {
    const result = build([baseline("horizontal", 0, 0, 4, 0)]);
    expect(result.panels).toHaveLength(1);
    expect(result.panels[0].corners).toEqual([
      { x: 0, y: 0.1 }, { x: 4, y: 0.1 },
      { x: 4, y: -0.1 }, { x: 0, y: -0.1 },
    ]);
    expect(result.junctions.every(item => item.kind === "endpoint")).toBe(true);
  });

  it("mitres a shared L corner on both connected wall panels", () => {
    const result = build([
      baseline("east", 0, 0, 4, 0),
      baseline("north", 4, 0, 4, 3),
    ]);
    const east = result.panels.find(item => item.wallId === "east")!;
    const north = result.panels.find(item => item.wallId === "north")!;
    const eastCorner = east.corners[1];
    expect(eastCorner).toEqual({ x: 3.9, y: 0.1 });
    expect(north.corners[0]).toEqual(eastCorner);
    expect(result.junctions.find(item => item.kind === "L")?.degree).toBe(2);
  });

  it("resolves a T-junction after the wall graph splits the host baseline", () => {
    const result = build([
      baseline("top", -2, 0, 2, 0),
      baseline("stem", 0, -2, 0, 0),
    ]);
    const junction = result.junctions.find(item => item.kind === "T");
    expect(junction?.degree).toBe(3);
    expect(junction?.incidentWallIds).toEqual(["stem", "top"]);
    expect(result.panels.filter(item => item.wallId === "top")).toHaveLength(2);
    const stem = result.panels.find(item => item.wallId === "stem")!;
    expect([stem.corners[1], stem.corners[2]]).toEqual([
      { x: -0.1, y: -0.1 }, { x: 0.1, y: -0.1 },
    ]);
  });

  it("resolves a four-way crossing using the noded graph", () => {
    const result = build([
      baseline("horizontal", -2, 0, 2, 0),
      baseline("vertical", 0, -2, 0, 2),
    ]);
    const junction = result.junctions.find(item => item.kind === "cross");
    expect(junction?.degree).toBe(4);
    expect(junction?.incidentWallIds).toEqual(["horizontal", "vertical"]);
    expect(result.panels).toHaveLength(4);
  });

  it("does not mislabel a three-way Y node as a T-junction", () => {
    const result = build([
      baseline("north-east", 0, 0, 2, 2),
      baseline("north-west", 0, 0, -2, 2),
      baseline("south", 0, 0, 0, -2),
    ]);
    expect(result.junctions.find(item => item.degree === 3)?.kind).toBe("complex");
  });

  it("is deterministic when source wall order changes", () => {
    const input = [
      baseline("a", 0, 0, 3, 0),
      baseline("b", 3, 0, 3, 2),
      baseline("c", 3, 2, 0, 2),
    ];
    expect(build(input)).toEqual(build([...input].reverse()));
  });

  it("rejects missing/invalid thickness and invalid graph input", () => {
    const graph = buildWallNetwork([baseline("a", 0, 0, 1, 0)], tolerance);
    expect(() => buildWallOffsetPanels(graph, [])).toThrow(/Missing thickness/);
    expect(() => buildWallOffsetPanels(graph, [wall("a", 0)])).toThrow(/thickness/);
    const invalid = buildWallNetwork([baseline("bad", 0, 0, 0, 0)], tolerance);
    expect(() => buildWallOffsetPanels(invalid, [wall("bad")])).toThrow(/invalid wall network/);
  });

  it("bounds acute miter fallback and keeps an obtuse miter within the configured reach", () => {
    const buildCorner = (angle: number, reverse = false) => {
      const input = [
        baseline("a", 0, 0, 4, 0),
        baseline("b", 0, 0, 4 * Math.cos(angle), 4 * Math.sin(angle)),
      ];
      const ordered = reverse ? [...input].reverse() : input;
      const graph = buildWallNetwork(ordered, tolerance);
      const result = buildWallOffsetPanels(
        graph,
        reverse ? [wall("b"), wall("a")] : [wall("a"), wall("b")],
        { miterLimit: 3 },
      );
      const junction = result.junctions.find(item =>
        item.degree === 2 && item.point.x === 0 && item.point.y === 0,
      );
      const startCorners = result.panels.flatMap(panel => [panel.corners[0], panel.corners[3]]);
      return { result, junction, startCorners };
    };

    const acute = buildCorner(Math.PI / 18);
    expect(acute.junction?.kind).toBe("corner");
    expect(acute.startCorners.every(point => Number.isFinite(point.x) && Number.isFinite(point.y))).toBe(true);
    expect(Math.max(...acute.startCorners.map(point => Math.hypot(point.x, point.y))))
      .toBeLessThanOrEqual(0.3 + tolerance.linear);

    const obtuse = buildCorner(2 * Math.PI / 3);
    expect(obtuse.junction?.kind).toBe("corner");
    expect(Math.max(...obtuse.startCorners.map(point => Math.hypot(point.x, point.y))))
      .toBeCloseTo(0.1154700538, 6);
    expect(buildCorner(2 * Math.PI / 3, true).result).toEqual(obtuse.result);
  });

  it("keeps acute and near-parallel junction fallback bounded under large translations and input permutations", () => {
    const angles = [Math.PI / 90, Math.PI / 36, Math.PI / 18, Math.PI / 6,
      (5 * Math.PI) / 6, Math.PI - Math.PI / 36, Math.PI - Math.PI / 90];
    const buildAt = (angle: number, offset: number, reverse = false) => {
      const input = [
        baseline("a", offset, -offset, offset + 4, -offset),
        baseline("b", offset, -offset, offset + 4 * Math.cos(angle), -offset + 4 * Math.sin(angle)),
      ];
      const ordered = reverse ? [...input].reverse() : input;
      const graph = buildWallNetwork(ordered, tolerance);
      return buildWallOffsetPanels(graph, reverse ? [wall("b"), wall("a")] : [wall("a"), wall("b")], {
        miterLimit: 3,
      });
    };

    for (const angle of angles) {
      const local = buildAt(angle, 0);
      const translated = buildAt(angle, 1_000_000_000);
      const permuted = buildAt(angle, 1_000_000_000, true);
      expect(translated).toEqual(permuted);
      expect(translated.junctions.find(item => item.degree === 2)?.kind).toBe("corner");

      const normalize = (result: ReturnType<typeof buildAt>) => result.panels.map(panel => ({
        wallId: panel.wallId,
        corners: panel.corners.map(point => ({
          x: point.x - (result === local ? 0 : 1_000_000_000),
          y: point.y + (result === local ? 0 : 1_000_000_000),
        })),
      }));
      const localPanels = normalize(local);
      const translatedPanels = normalize(translated);
      for (let panelIndex = 0; panelIndex < localPanels.length; panelIndex += 1) {
        for (let cornerIndex = 0; cornerIndex < 4; cornerIndex += 1) {
          expect(translatedPanels[panelIndex].corners[cornerIndex].x)
            .toBeCloseTo(localPanels[panelIndex].corners[cornerIndex].x, 5);
          expect(translatedPanels[panelIndex].corners[cornerIndex].y)
            .toBeCloseTo(localPanels[panelIndex].corners[cornerIndex].y, 5);
          expect(Number.isFinite(translatedPanels[panelIndex].corners[cornerIndex].x)).toBe(true);
          expect(Number.isFinite(translatedPanels[panelIndex].corners[cornerIndex].y)).toBe(true);
        }
      }
      const junctionCorners = translated.panels.flatMap(panel => [panel.corners[0], panel.corners[3]]);
      expect(Math.max(...junctionCorners.map(point =>
        Math.hypot(point.x - 1_000_000_000, point.y + 1_000_000_000),
      ))).toBeLessThanOrEqual(0.3 + tolerance.linear);
    }
  });

  it("uses the actual per-wall thickness at mixed-width junctions", () => {
    const graph = buildWallNetwork([
      baseline("thin", 0, 0, 2, 0),
      baseline("thick", 2, 0, 2, 2),
    ], tolerance);
    const result = buildWallOffsetPanels(graph, [wall("thin", 0.1), wall("thick", 0.3)]);
    expect(result.panels).toHaveLength(2);
    expect(result.panels[0].corners.every(point => Number.isFinite(point.x) && Number.isFinite(point.y))).toBe(true);
  });
});


describe("T-junction branch panel orientation", () => {
  it("keeps branch panels simple for both endpoint directions and host orientations", () => {
    const variants = [
      [baseline("host", -2, 0, 2, 0), baseline("stem", 0, -2, 0, 0)],
      [baseline("host", 2, 0, -2, 0), baseline("stem", 0, -2, 0, 0)],
      [baseline("host", -2, 0, 2, 0), baseline("stem", 0, 0, 0, -2)],
      [baseline("host", 2, 0, -2, 0), baseline("stem", 0, 0, 0, -2)],
    ];
    for (const input of variants) {
      const result = build(input);
      expect(result.panels).toHaveLength(3);
      for (const panel of result.panels) {
        expect(validateSimpleRing(panel.corners, tolerance).valid).toBe(true);
      }
    }
  });
});
