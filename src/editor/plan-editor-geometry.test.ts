import { describe, expect, it } from "vitest";
import { clientPointToPlan, constrainPlanSegment, normalizePlanPolygon, planWallAngleDegrees, planWallLength, projectPointToSegmentOffset, resizePlanSegment, rotatePlanSegment, snapPlanCoordinate, snapPlanPointToSegments } from "./plan-editor-geometry";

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

  it("snaps near points to existing wall segments without changing distant points", () => {
    const segments = [{ start: [0, 0] as const, end: [4, 0] as const }];
    expect(snapPlanPointToSegments([2, 0.1], segments)).toEqual([2, 0]);
    expect(snapPlanPointToSegments([2, 0.4], segments)).toEqual([2, 0.4]);
    expect(snapPlanPointToSegments([0.05, 0.05], segments)).toEqual([0.05, 0]);
  });

  it("resolves equidistant segment snaps independent of input order", () => {
    const horizontal = { start: [-1, 0] as const, end: [1, 0] as const };
    const vertical = { start: [0, -1] as const, end: [0, 1] as const };
    expect(snapPlanPointToSegments([0.1, 0.1], [horizontal, vertical]))
      .toEqual(snapPlanPointToSegments([0.1, 0.1], [vertical, horizontal]));
  });

  it("resizes a wall from its fixed start while preserving its direction", () => {
    expect(resizePlanSegment([1, 2], [4, 6], 10)).toEqual([7, 10]);
    expect(resizePlanSegment([1, 2], [5, 2], 2.5)).toEqual([3.5, 2]);
  });

  it("normalizes polygon winding and rejects self-intersections or degenerate rings", () => {
    expect(normalizePlanPolygon([[0, 0], [0, 4], [5, 4], [5, 0]])).toEqual([[5, 0], [5, 4], [0, 4], [0, 0]]);
    expect(normalizePlanPolygon([[0, 0], [5, 0], [5, 4], [0, 4]])).toEqual([[0, 0], [5, 0], [5, 4], [0, 4]]);
    expect(() => normalizePlanPolygon([[0, 0], [2, 2], [0, 2], [2, 0]])).toThrow(/simple closed boundary/);
    expect(() => normalizePlanPolygon([[0, 0], [1, 0], [2, 0]])).toThrow(/simple closed boundary/);
  });

  it("projects and clamps a dragged opening along its host wall", () => {
    expect(projectPointToSegmentOffset([5, 1], [0, 0], [10, 0], 2)).toBe(4);
    expect(projectPointToSegmentOffset([-4, 0], [0, 0], [10, 0], 2)).toBe(0);
    expect(projectPointToSegmentOffset([20, 0], [0, 0], [10, 0], 2)).toBe(8);
    expect(projectPointToSegmentOffset([0, 5], [0, 0], [0, 10], 2)).toBe(4);
  });

  it("rejects invalid opening drag geometry", () => {
    expect(() => projectPointToSegmentOffset([0, 0], [0, 0], [0, 0], 1)).toThrow();
    expect(() => projectPointToSegmentOffset([0, 0], [0, 0], [1, 0], 2)).toThrow();
    expect(() => projectPointToSegmentOffset([0, 0], [0, 0], [1, 0], Number.NaN)).toThrow();
  });

  it("rejects zero-length walls and invalid requested dimensions", () => {
    expect(() => resizePlanSegment([0, 0], [0, 0], 2)).toThrow();
    expect(() => resizePlanSegment([0, 0], [1, 0], 0.1)).toThrow();
    expect(() => resizePlanSegment([0, 0], [1, 0], Number.NaN)).toThrow();
  });

  it("rejects invalid segment snap tolerances", () => {
    expect(() => snapPlanPointToSegments([0, 0], [], -1)).toThrow();
  });

  it("measures physical wall length in metres", () => {
    expect(planWallLength([0, 0], [3, 4])).toBe(5);
    expect(() => planWallLength([0, 0], [Number.NaN, 1])).toThrow();
  });
});


describe("angular wall dimensions", () => {
  it("measures direction from plan +X toward plan +Z in degrees", () => {
    expect(planWallAngleDegrees([0, 0], [4, 0])).toBe(0);
    expect(planWallAngleDegrees([0, 0], [0, 4])).toBe(90);
    expect(planWallAngleDegrees([0, 0], [-4, 0])).toBe(180);
    expect(planWallAngleDegrees([0, 0], [0, -4])).toBe(-90);
  });

  it("rotates around a fixed start point while preserving segment length", () => {
    expect(rotatePlanSegment([1, 2], [5, 2], 90)).toEqual([1, 6]);
    const rotated = rotatePlanSegment([1, 2], [4, 6], -90);
    expect(rotated[0]).toBeCloseTo(1);
    expect(rotated[1]).toBeCloseTo(-3);
    expect(planWallLength([1, 2], rotated)).toBeCloseTo(5);
  });

  it("rejects zero-length segments and non-finite angles", () => {
    expect(() => planWallAngleDegrees([0, 0], [0, 0])).toThrow(/zero-length/);
    expect(() => rotatePlanSegment([0, 0], [0, 0], 90)).toThrow(/zero-length/);
    expect(() => rotatePlanSegment([0, 0], [1, 0], Number.NaN)).toThrow(/finite/);
  });
});


describe("orthogonal wall constraints", () => {
  it("constrains a wall horizontally while preserving its start and length", () => {
    const start = [2, 3] as const, end = [5, 7] as const;
    const constrained = constrainPlanSegment(start, end, "horizontal");
    expect(constrained[1]).toBe(3);
    expect(constrained[0]).toBeGreaterThan(start[0]);
    expect(planWallLength(start, constrained)).toBeCloseTo(5);
  });

  it("constrains a wall vertically while preserving its start and length", () => {
    const start = [2, 3] as const, end = [5, 7] as const;
    const constrained = constrainPlanSegment(start, end, "vertical");
    expect(constrained[0]).toBe(2);
    expect(constrained[1]).toBeGreaterThan(start[1]);
    expect(planWallLength(start, constrained)).toBeCloseTo(5);
  });

  it("rejects degenerate and non-finite constrained segments", () => {
    expect(() => constrainPlanSegment([0, 0], [0, 0], "horizontal")).toThrow(/zero-length/);
    expect(() => constrainPlanSegment([0, 0], [Number.NaN, 1], "vertical")).toThrow(/finite/);
  });
});
