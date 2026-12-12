import { describe, expect, it } from "vitest";
import { demoBuilding } from "../domain/building";
import { roofSurfaceArea, type MepComponent, type RoofAssembly } from "../domain/building-systems";
import { buildMepPrimitives, buildSystemRoofTriangles } from "./system-assembly-geometry";

function triangleAreaSum(positions: number[]): number {
  let total = 0;
  for (let index = 0; index < positions.length; index += 9) {
    const [ax, ay, az] = [positions[index], positions[index + 1], positions[index + 2]];
    const [bx, by, bz] = [positions[index + 3], positions[index + 4], positions[index + 5]];
    const [cx, cy, cz] = [positions[index + 6], positions[index + 7], positions[index + 8]];
    const ux = bx - ax, uy = by - ay, uz = bz - az;
    const vx = cx - ax, vy = cy - ay, vz = cz - az;
    total += Math.hypot(uy * vz - uz * vy, uz * vx - ux * vz, ux * vy - uy * vx) / 2;
  }
  return total;
}

const ground = demoBuilding.levels[0];

describe("system roof render geometry", () => {
  const base = { id: "roof", levelId: "ground", bounds: [0, 0, 10, 8] as const, overhangM: 0.3 };

  it("matches the measured roof surface area for every kind and ridge direction", () => {
    const roofs: RoofAssembly[] = [
      { ...base, kind: "flat", riseM: 0 },
      { ...base, kind: "mono-pitch", riseM: 3 },
      { ...base, kind: "gable", riseM: 3, ridgeDirection: "x" },
      { ...base, kind: "gable", riseM: 3, ridgeDirection: "z" },
      // The quantity layer reads a missing ridge direction as a ridge along Z.
      { ...base, kind: "gable", riseM: 3 },
    ];
    for (const roof of roofs) {
      expect(triangleAreaSum(buildSystemRoofTriangles(roof, ground))).toBeCloseTo(roofSurfaceArea(roof), 9);
    }
  });

  it("uses the authored eaves elevation and rejects unusable footprints", () => {
    const flat: RoofAssembly = { ...base, kind: "flat", riseM: 0 };
    expect(buildSystemRoofTriangles(flat, ground)[1]).toBeCloseTo(ground.elevation + ground.floorToFloor, 9);
    expect(buildSystemRoofTriangles({ ...flat, baseElevationM: 7.5 }, ground)[1]).toBeCloseTo(7.5, 9);
    expect(() => buildSystemRoofTriangles({ ...flat, overhangM: 0, bounds: [0, 0, 0, 8] }, ground)).toThrow(/invalid footprint/);
    expect(() => buildSystemRoofTriangles({ ...flat, riseM: Number.NaN }, ground)).toThrow(/invalid footprint or rise/);
    expect(buildSystemRoofTriangles(flat, ground)).toHaveLength(2 * 3 * 3);
    expect(buildSystemRoofTriangles({ ...base, kind: "gable", riseM: 2, ridgeDirection: "x" }, ground)).toHaveLength(4 * 3 * 3);
  });
});

describe("MEP drawable pieces", () => {
  const light: MepComponent = { id: "mep-1", discipline: "electrical", kind: "light", levelId: "ground", name: "Light" };

  it("draws one cylinder per non-zero route segment", () => {
    const cable: MepComponent = {
      ...light, kind: "cable",
      route: [{ start: [0, 0, 0], end: [3, 0, 4] }, { start: [3, 0, 4], end: [3, 0, 4] }],
    };
    const primitives = buildMepPrimitives(cable, demoBuilding);
    expect(primitives).toHaveLength(1);
    expect(primitives[0]).toEqual({ shape: "segment", start: [0, 0, 0], end: [3, 0, 4], radius: 0.02 });
  });

  it("draws a fixed device at its authored position or the largest room centre", () => {
    expect(buildMepPrimitives({ ...light, position: [1, 2, 3] }, demoBuilding)).toEqual([
      { shape: "box", center: [1, 2, 3], size: [0.25, 0.08, 0.25] },
    ]);
    const [fallback] = buildMepPrimitives(light, demoBuilding);
    expect(fallback.shape).toBe("box");
    if (fallback.shape !== "box") throw new Error("expected a box");
    expect(fallback.center[0]).toBeCloseTo(2.5);
    expect(fallback.center[2]).toBeCloseTo(4);
    expect(fallback.center[1]).toBeGreaterThan(ground.elevation);
    expect(fallback.center[1]).toBeLessThan(ground.elevation + ground.floorToFloor);
  });

  it("draws nothing for unusable data instead of failing in the viewer", () => {
    expect(buildMepPrimitives({ ...light, position: [0, Number.NaN, 0] }, demoBuilding)).toEqual([]);
    expect(buildMepPrimitives({ ...light, levelId: "unknown" }, demoBuilding)).toEqual([]);
  });
});
