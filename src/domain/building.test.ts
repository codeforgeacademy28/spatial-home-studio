import { describe, expect, it } from "vitest";
import { demoBuilding, wallPrism } from "./building";

describe("wallPrism", () => {
  it("preserves the physical length of a horizontal wall", () => {
    const wall = demoBuilding.walls[0];
    expect(wallPrism(wall).length).toBe(10);
  });

  it("computes the midpoint of a diagonal baseline", () => {
    const result = wallPrism({
      id: "diagonal",
      levelId: "ground",
      start: [1, 2],
      end: [4, 6],
      thickness: 0.2,
      height: 3,
      role: "internal",
    });
    expect(result.length).toBe(5);
    expect(result.centerX).toBe(2.5);
    expect(result.centerZ).toBe(4);
  });

  it("rejects a degenerate wall baseline", () => {
    expect(() => wallPrism({
      id: "zero",
      levelId: "ground",
      start: [2, 2],
      end: [2, 2],
      thickness: 0.2,
      height: 3,
      role: "internal",
    })).toThrow(/degenerate baseline/);
  });
});