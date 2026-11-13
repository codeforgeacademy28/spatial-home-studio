import { describe, expect, it } from "vitest";
import type { RoofSurface } from "../domain/building";
import { roofPlaneNormal, roofSurfacePoint } from "./roof-plane";

const roof: RoofSurface = {
  id: "roof-main",
  levelId: "ground",
  name: "Main roof",
  regions: [{ outer: [[0, 0], [8, 0], [8, 6], [0, 6]], holes: [] }],
  origin: [2, 3],
  elevationOffset: 2.8,
  slopeX: 0.1,
  slopeZ: -0.2,
  thickness: 0.18,
};

describe("deterministic parametric roof plane", () => {
  it("anchors the plane at its origin and evaluates both plan gradients", () => {
    expect(roofSurfacePoint(roof, 1.2, roof.origin)).toEqual([2, 4, 3]);
    const point = roofSurfacePoint(roof, 1.2, [7, 5]);
    expect(point[0]).toBe(7);
    expect(point[2]).toBe(5);
    expect(point[1]).toBeCloseTo(1.2 + 2.8 + 0.1 * 5 - 0.2 * 2);
  });

  it("returns a unit upward normal and offsets the underside by true normal thickness", () => {
    const normal = roofPlaneNormal(roof);
    expect(Math.hypot(...normal)).toBeCloseTo(1);
    expect(normal[1]).toBeGreaterThan(0);
    const top = roofSurfacePoint(roof, 0, [4, 2], 0);
    const underside = roofSurfacePoint(roof, 0, [4, 2], roof.thickness);
    const delta = [underside[0] - top[0], underside[1] - top[1], underside[2] - top[2]];
    const normalProjection = delta[0] * normal[0] + delta[1] * normal[1] + delta[2] * normal[2];
    expect(normalProjection).toBeCloseTo(-roof.thickness);
    expect(Math.hypot(...delta)).toBeCloseTo(roof.thickness);
  });

  it("keeps a flat roof horizontal and applies thickness vertically", () => {
    const flat = { ...roof, slopeX: 0, slopeZ: 0 };
    expect(roofPlaneNormal(flat)).toEqual([0, 1, 0]);
    expect(roofSurfacePoint(flat, 3, [5, 4])).toEqual([5, 5.8, 4]);
    expect(roofSurfacePoint(flat, 3, [5, 4], 0.18)).toEqual([5, 5.62, 4]);
  });

  it("rejects non-finite plane parameters and offsets outside the roof thickness", () => {
    expect(() => roofSurfacePoint({ ...roof, slopeX: Number.NaN }, 0, [0, 0])).toThrow(/finite/);
    expect(() => roofSurfacePoint(roof, 0, [0, Number.POSITIVE_INFINITY])).toThrow(/finite/);
    expect(() => roofSurfacePoint(roof, 0, [0, 0], roof.thickness + 0.01)).toThrow(/within its positive thickness/);
  });
});
