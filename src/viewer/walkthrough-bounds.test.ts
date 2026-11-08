import { describe, expect, it } from "vitest";
import { clampWalkPosition } from "./walkthrough-bounds";

describe("walkthrough floor bounds", () => {
  it("keeps the ground-floor camera inside its demo footprint at eye height", () => {
    expect(clampWalkPosition(-2, 20, "ground")).toEqual({ x: 0.35, z: 7.65, y: 1.6 });
  });

  it("uses the first-floor footprint and its explicit level datum", () => {
    const position = clampWalkPosition(20, -1, "first");
    expect(position.x).toBe(7.65);
    expect(position.z).toBe(0.35);
    expect(position.y).toBeCloseTo(4.8, 10);
  });

  it("does not alter positions already inside the bounds", () => {
    expect(clampWalkPosition(4, 3, "ground")).toEqual({ x: 4, z: 3, y: 1.6 });
  });
});
