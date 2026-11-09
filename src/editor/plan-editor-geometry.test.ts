import { describe, expect, it } from "vitest";
import { clientPointToPlan, planWallLength, snapPlanCoordinate } from "./plan-editor-geometry";

describe("plan editor geometry", () => {
  it("snaps plan coordinates to a configurable metric grid", () => {
    expect(snapPlanCoordinate(1.13)).toBe(1.25);
    expect(snapPlanCoordinate(-0.13)).toBe(-0.25);
    expect(snapPlanCoordinate(1.13, 0.1)).toBe(1.1);
  });

  it("maps pointer coordinates into model-space metres", () => {
    expect(clientPointToPlan(150, 100, { left: 100, top: 50, width: 200, height: 100 }, [0, 0, 10, 5]))
      .toEqual([2.5, 2.5]);
  });

  it("rejects invalid viewports and grid sizes", () => {
    expect(() => clientPointToPlan(0, 0, { left: 0, top: 0, width: 0, height: 10 }, [0, 0, 10, 10])).toThrow();
    expect(() => snapPlanCoordinate(1, 0)).toThrow();
    expect(() => snapPlanCoordinate(Number.NaN)).toThrow();
  });

  it("measures physical wall length in metres", () => {
    expect(planWallLength([0, 0], [3, 4])).toBe(5);
    expect(() => planWallLength([0, 0], [Number.NaN, 1])).toThrow();
  });
});
