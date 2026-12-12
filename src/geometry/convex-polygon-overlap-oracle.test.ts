import { describe, expect, it } from "vitest";
import {
  validateRoomBoundaryCoverage,
  type RoomCoverageRegion,
} from "./room-coverage";
import type { Point2 } from "./primitives";

const tolerance = { linear: 1e-8, area: 1e-10 };
const ringArea = (ring: readonly Point2[]): number => {
  const origin = ring[0];
  let twiceArea = 0;
  for (let index = 0; index < ring.length; index += 1) {
    const current = ring[index];
    const next = ring[(index + 1) % ring.length];
    twiceArea +=
      (current.x - origin.x) * (next.y - origin.y) -
      (next.x - origin.x) * (current.y - origin.y);
  }
  return twiceArea / 2;
};

// Independent Sutherland-Hodgman oracle for convex CCW polygons only.
// It deliberately does not call polyclip-ts or production geometry helpers.
const convexIntersectionArea = (
  subject: readonly Point2[],
  clip: readonly Point2[],
): number => {
  let output = [...subject];
  for (let edge = 0; edge < clip.length; edge += 1) {
    const a = clip[edge];
    const b = clip[(edge + 1) % clip.length];
    const input = output;
    output = [];
    if (input.length === 0) break;
    const side = (point: Point2) =>
      (b.x - a.x) * (point.y - a.y) - (b.y - a.y) * (point.x - a.x);
    const intersection = (start: Point2, end: Point2): Point2 => {
      const dx = end.x - start.x;
      const dy = end.y - start.y;
      const ex = b.x - a.x;
      const ey = b.y - a.y;
      const denominator = dx * ey - dy * ex;
      const t = ((a.x - start.x) * ey - (a.y - start.y) * ex) / denominator;
      return { x: start.x + t * dx, y: start.y + t * dy };
    };
    let previous = input[input.length - 1];
    let previousInside = side(previous) >= 0;
    for (const current of input) {
      const currentInside = side(current) >= 0;
      if (currentInside !== previousInside) output.push(intersection(previous, current));
      if (currentInside) output.push(current);
      previous = current;
      previousInside = currentInside;
    }
  }
  return output.length < 3 ? 0 : Math.abs(ringArea(output));
};

const region = (outer: readonly Point2[]): RoomCoverageRegion => ({
  outer,
  holes: [],
});

describe("independent convex polygon overlap oracle", () => {
  const first = [
    { x: 0, y: 0 }, { x: 4, y: 0 }, { x: 0, y: 4 },
  ];
  const second = [
    { x: 1, y: 0 }, { x: 5, y: 0 }, { x: 1, y: 4 },
  ];
  const target = { regions: [{
    outer: [
      { x: 0, y: 0 }, { x: 5, y: 0 },
      { x: 5, y: 4 }, { x: 0, y: 4 },
    ],
    holes: [],
  }] };

  it("matches an independently clipped triangular overlap area", () => {
    expect(ringArea(first)).toBe(8);
    expect(ringArea(second)).toBe(8);
    expect(convexIntersectionArea(first, second)).toBeCloseTo(4.5, 12);

    const result = validateRoomBoundaryCoverage(target, [
      { id: "west-triangle", regions: [region(first)] },
      { id: "east-triangle", regions: [region(second)] },
    ], tolerance);

    expect(result.valid).toBe(false);
    expect(result.overlapArea).toBeCloseTo(convexIntersectionArea(first, second), 10);
    expect(result.issues.map(issue => issue.code)).toContain("ROOM_OVERLAP");
  });

  it("preserves the independent overlap result when room ordering is reversed", () => {
    const expected = convexIntersectionArea(first, second);
    const forward = validateRoomBoundaryCoverage(target, [
      { id: "west-triangle", regions: [region(first)] },
      { id: "east-triangle", regions: [region(second)] },
    ], tolerance);
    const reversed = validateRoomBoundaryCoverage(target, [
      { id: "east-triangle", regions: [region(second)] },
      { id: "west-triangle", regions: [region(first)] },
    ], tolerance);

    expect(forward.overlapArea).toBeCloseTo(expected, 10);
    expect(reversed.overlapArea).toBeCloseTo(expected, 10);
    expect(reversed.overlapArea).toBeCloseTo(forward.overlapArea, 10);
  });

  it("detects containment even when polygon boundaries do not cross", () => {
    const container = [
      { x: 0, y: 0 }, { x: 8, y: 0 },
      { x: 8, y: 8 }, { x: 0, y: 8 },
    ];
    const contained = [
      { x: 2, y: 2 }, { x: 4, y: 2 }, { x: 2, y: 4 },
    ];
    const independentArea = convexIntersectionArea(container, contained);
    expect(independentArea).toBeCloseTo(2, 12);

    const result = validateRoomBoundaryCoverage(
      { regions: [region(container)] },
      [
        { id: "container-room", regions: [region(container)] },
        { id: "contained-room", regions: [region(contained)] },
      ],
      tolerance,
    );
    expect(result.valid).toBe(false);
    expect(result.overlapArea).toBeCloseTo(independentArea, 10);
    expect(result.issues.map(issue => issue.code)).toContain("ROOM_OVERLAP");
  });

  it("reports zero positive-area overlap for polygons sharing only an edge", () => {
    const left = [
      { x: 0, y: 0 }, { x: 2, y: 0 },
      { x: 2, y: 2 }, { x: 0, y: 2 },
    ];
    const right = [
      { x: 2, y: 0 }, { x: 4, y: 0 },
      { x: 4, y: 2 }, { x: 2, y: 2 },
    ];
    expect(convexIntersectionArea(left, right)).toBe(0);

    const result = validateRoomBoundaryCoverage(
      { regions: [region([
        { x: 0, y: 0 }, { x: 4, y: 0 },
        { x: 4, y: 2 }, { x: 0, y: 2 },
      ])] },
      [
        { id: "left-room", regions: [region(left)] },
        { id: "right-room", regions: [region(right)] },
      ],
      tolerance,
    );
    expect(result.valid).toBe(true);
    expect(result.overlapArea).toBeCloseTo(0, 12);
    expect(result.uncoveredArea).toBeCloseTo(0, 12);
    expect(result.outsideArea).toBeCloseTo(0, 12);
  });

});
