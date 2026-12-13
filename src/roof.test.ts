import { describe, expect, it } from "vitest";
import type { Roof } from "./model";
import { resolveRoof, roofPeak, roofSolid } from "./roof";

const RECT = [0, 12, 0, 8];
const BASE = 6.75;

function solid(roof: Roof, rect = RECT) {
  return roofSolid(resolveRoof(roof, rect), rect, BASE);
}

function triangles(positions: number[]): number[][][] {
  const out: number[][][] = [];
  for (let i = 0; i < positions.length; i += 9) {
    out.push([positions.slice(i, i + 3), positions.slice(i + 3, i + 6), positions.slice(i + 6, i + 9)]);
  }
  return out;
}

function normal([a, b, c]: number[][]): number[] {
  const u = [b[0] - a[0], b[1] - a[1], b[2] - a[2]];
  const v = [c[0] - a[0], c[1] - a[1], c[2] - a[2]];
  const n = [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]];
  const length = Math.hypot(...n);
  return length < 1e-9 ? [0, 0, 0] : n.map((x) => x / length);
}

describe("roof geometry", () => {
  it("resolves sensible defaults", () => {
    expect(resolveRoof({ type: "gable" }, RECT)).toMatchObject({ overhang: 0.4, pitch: 25, ridge: "x", parapet: 0 });
    expect(resolveRoof({ type: "gable" }, [0, 4, 0, 9]).ridge).toBe("z");
    expect(resolveRoof({ type: "shed" }, RECT).pitch).toBe(12);
    expect(resolveRoof({ type: "flat" }, RECT).material).toBe("concrete");
  });

  it("puts the ridge of a gable at half the span times tan(pitch)", () => {
    const roof = solid({ type: "gable", pitch: 30 });
    expect(roof.ridgeY).toBeCloseTo(BASE + 4 * Math.tan(Math.PI / 6), 9);
    expect(roof.eaveY).toBeCloseTo(BASE - 0.4 * Math.tan(Math.PI / 6), 9);
    expect(roofPeak(roof)).toBeCloseTo(roof.ridgeY, 9);
  });

  it("slopes every roof face at the requested pitch", () => {
    const cases: Roof[] = [
      { type: "gable", pitch: 35 },
      { type: "gable", pitch: 35, ridge: "z" },
      { type: "hip", pitch: 35 },
      { type: "hip", pitch: 35, ridge: "z" },
      { type: "shed", pitch: 35, high: "z1" },
      { type: "shed", pitch: 35, high: "z0" },
      { type: "shed", pitch: 35, high: "x1" },
      { type: "shed", pitch: 35, high: "x0" },
    ];
    for (const roof of cases) {
      const faces = triangles(solid(roof).positions);
      expect(faces.length).toBeGreaterThanOrEqual(6);
      let sloped = 0;
      for (const face of faces) {
        const n = normal(face);
        if (Math.hypot(...n) === 0) continue;
        if (Math.abs(n[1]) < 0.01) continue; // vertical end faces
        sloped++;
        const angle = (Math.acos(Math.abs(n[1])) * 180) / Math.PI;
        expect(angle).toBeCloseTo(35, 4);
      }
      expect(sloped).toBeGreaterThanOrEqual(2);
    }
  });

  it("reaches past the walls by the overhang and never dips below the eaves", () => {
    for (const type of ["gable", "hip", "shed"] as const) {
      const roof = solid({ type, pitch: 25, overhang: 0.6 });
      const xs: number[] = [];
      const zs: number[] = [];
      for (let i = 0; i < roof.positions.length; i += 3) {
        xs.push(roof.positions[i]);
        zs.push(roof.positions[i + 2]);
        expect(roof.positions[i + 1]).toBeGreaterThanOrEqual(roof.eaveY - 1e-9);
      }
      expect(Math.min(...zs)).toBeCloseTo(-0.6, 9);
      expect(Math.max(...zs)).toBeCloseTo(8.6, 9);
      if (type !== "hip") {
        expect(Math.min(...xs)).toBeCloseTo(-0.6, 9);
        expect(Math.max(...xs)).toBeCloseTo(12.6, 9);
      }
    }
  });

  it("keeps a hip ridge inside the footprint, shorter than a gable ridge", () => {
    const roof = solid({ type: "hip", pitch: 25 });
    const ridgePoints: number[][] = [];
    for (const face of triangles(roof.positions)) for (const p of face) if (Math.abs(p[1] - roof.ridgeY) < 1e-9) ridgePoints.push(p);
    const xs = ridgePoints.map((p) => p[0]);
    expect(Math.min(...xs)).toBeCloseTo(4, 9);
    expect(Math.max(...xs)).toBeCloseTo(8, 9);
    expect(ridgePoints.every((p) => Math.abs(p[2] - 4) < 1e-9)).toBe(true);
  });

  it("turns a hip roof so its ridge follows the longer side", () => {
    const tall = solid({ type: "hip", pitch: 25, ridge: "x" }, [0, 6, 0, 12]);
    const ridge = triangles(tall.positions).flatMap((f) => f).filter((p) => Math.abs(p[1] - tall.ridgeY) < 1e-9);
    expect(Math.max(...ridge.map((p) => p[2])) - Math.min(...ridge.map((p) => p[2]))).toBeCloseTo(6, 9);
  });

  it("makes a shed roof rise toward the chosen side", () => {
    const high = solid({ type: "shed", pitch: 20, high: "x1" });
    const near = triangles(high.positions).flatMap((f) => f).filter((p) => p[0] > 11);
    const far = triangles(high.positions).flatMap((f) => f).filter((p) => p[0] < 1);
    expect(Math.max(...near.map((p) => p[1]))).toBeGreaterThan(Math.max(...far.map((p) => p[1])) + 3);
    expect(high.ridgeY).toBeCloseTo(BASE + 12 * Math.tan((20 * Math.PI) / 180), 9);
  });
});
