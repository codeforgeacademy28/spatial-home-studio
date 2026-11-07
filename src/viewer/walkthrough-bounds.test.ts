import { describe, expect, it } from "vitest";

const bounds = {
  ground: { width: 10, depth: 8, elevation: 0 },
  first: { width: 8, depth: 6, elevation: 3.2 },
} as const;

function clampToLevel(x: number, z: number, level: keyof typeof bounds) {
  const floor = bounds[level];
  const margin = 0.35;
  return {
    x: Math.max(margin, Math.min(floor.width - margin, x)),
    z: Math.max(margin, Math.min(floor.depth - margin, z)),
    y: floor.elevation + 1.6,
  };
}

describe("walkthrough floor bounds", () => {
  it("keeps the ground-floor camera inside its demo footprint at eye height", () => {
    expect(clampToLevel(-2, 20, "ground")).toEqual({ x: 0.35, z: 7.65, y: 1.6 });
  });

  it("uses the first-floor footprint and its explicit level datum", () => {
    expect(clampToLevel(20, -1, "first")).toEqual({ x: 7.65, z: 0.35, y: 4.8 });
  });

  it("does not alter positions already inside the bounds", () => {
    expect(clampToLevel(4, 3, "ground")).toEqual({ x: 4, z: 3, y: 1.6 });
  });
});
