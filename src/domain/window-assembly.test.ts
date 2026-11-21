import { describe, expect, it } from "vitest";
import type { HostedOpening } from "./schema";
import type { Wall } from "./building";
import {
  createDefaultWindowAssemblySpec,
  deriveWindowAssemblyParts,
  deriveWindowAssemblyPlanOutline,
  isValidWindowAssemblySpec,
} from "./window-assembly";

const wall: Wall = {
  id: "wall-1", levelId: "ground", start: [0, 0], end: [4, 0],
  thickness: 0.2, height: 3, role: "external",
};
const opening: HostedOpening = {
  id: "window-1", kind: "window", hostWallId: wall.id,
  offset: 1, width: 1.2, sillHeight: 0.9, height: 1.1,
  windowAssembly: { frameWidth: 0.05, frameDepth: 0.06, glazingThickness: 0.006 },
};

describe("parametric window assembly geometry", () => {
  it("derives four frame members and a contained glazing panel", () => {
    const parts = deriveWindowAssemblyParts(opening, wall.thickness);
    expect(parts.map(part => part.id)).toEqual(["left-jamb", "right-jamb", "sill", "head", "glazing"]);
    expect(parts.filter(part => part.role === "frame")).toHaveLength(4);
    const glazing = parts.find(part => part.id === "glazing")!;
    expect(glazing.depth).toBe(0.006);
    expect(glazing.centerX).toBeCloseTo(1.6, 9);
    expect(glazing.centerY).toBeCloseTo(1.45, 9);
    expect(glazing.width).toBeCloseTo(1.1, 9);
    expect(glazing.height).toBeCloseTo(1, 9);
    const leftJamb = parts.find(part => part.id === "left-jamb")!;
    expect(leftJamb.centerX).toBeCloseTo(1.025, 9);
    expect(leftJamb.height).toBeCloseTo(1, 9);
    const rightJamb = parts.find(part => part.id === "right-jamb")!;
    expect(rightJamb.centerX).toBeCloseTo(2.175, 9);
    expect(rightJamb.height).toBeCloseTo(1, 9);
    expect(Object.isFrozen(parts)).toBe(true);
    expect(parts.every(Object.isFrozen)).toBe(true);
  });

  it("transforms the frame footprint with a rotated host wall", () => {
    const rotatedWall = { ...wall, start: [2, 3] as const, end: [2, 7] as const };
    expect(deriveWindowAssemblyPlanOutline(rotatedWall, opening)).toEqual([
      [1.97, 4], [1.97, 5.2], [2.03, 5.2], [2.03, 4],
    ]);
  });

  it("creates a valid conservative default for a narrow window", () => {
    const narrow: HostedOpening = { ...opening, width: 0.4, height: 0.3, windowAssembly: undefined };
    const spec = createDefaultWindowAssemblySpec(narrow, 0.12);
    expect(isValidWindowAssemblySpec(spec, narrow, 0.12)).toBe(true);
    expect(spec.frameWidth).toBeLessThan(0.06);
    expect(spec.frameDepth).toBe(0.06);
    expect(spec.glazingThickness).toBe(0.006);
  });

  it("rejects frames that consume the clear aperture or exceed the host wall", () => {
    expect(isValidWindowAssemblySpec({ ...opening.windowAssembly!, frameWidth: 0.6 }, opening, wall.thickness)).toBe(false);
    expect(isValidWindowAssemblySpec({ ...opening.windowAssembly!, frameDepth: 0.3 }, opening, wall.thickness)).toBe(false);
    expect(isValidWindowAssemblySpec({ ...opening.windowAssembly!, glazingThickness: 0.07 }, opening, wall.thickness)).toBe(false);
    expect(isValidWindowAssemblySpec(opening.windowAssembly, { ...opening, kind: "door" }, wall.thickness)).toBe(false);
    expect(() => deriveWindowAssemblyParts({
      ...opening, windowAssembly: { ...opening.windowAssembly!, frameWidth: 0.6 },
    }, wall.thickness)).toThrow(/invalid frame/i);
    expect(() => deriveWindowAssemblyParts({ ...opening, offset: Number.NaN }, wall.thickness)).toThrow(/hosted position/i);
    expect(() => deriveWindowAssemblyPlanOutline(wall, { ...opening, sillHeight: Number.NaN })).toThrow(/hosted position/i);
    expect(() => deriveWindowAssemblyPlanOutline(wall, { ...opening, offset: 3.5 })).toThrow(/exceeds its baseline/i);
  });
});
