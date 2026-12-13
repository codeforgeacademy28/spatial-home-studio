import { describe, expect, it } from "vitest";
import { validateRoomBoundaryCoverage, type RoomCoverageRegion } from "./room-coverage";
import type { Point2 } from "./primitives";

const tolerance = { linear: 1e-8, area: 1e-10 };
const region = (outer: readonly Point2[]): RoomCoverageRegion => ({ outer, holes: [] });

// Independent exact-coordinate oracle: the L is partitioned into two
// non-overlapping axis-aligned rectangles. Their intersections with the
// clipping rectangle are calculated by interval arithmetic, not polygon booleans.
const rectangleIntersectionArea = (
  a: { minX: number; minY: number; maxX: number; maxY: number },
  b: { minX: number; minY: number; maxX: number; maxY: number },
): number => Math.max(0, Math.min(a.maxX, b.maxX) - Math.max(a.minX, b.minX))
  * Math.max(0, Math.min(a.maxY, b.maxY) - Math.max(a.minY, b.minY));

describe("independent concave polygon overlap oracle", () => {
  it("matches a concave L-room intersection without relying on production booleans", () => {
    const concaveL: Point2[] = [
      { x: 0, y: 0 }, { x: 4, y: 0 }, { x: 4, y: 1 },
      { x: 1, y: 1 }, { x: 1, y: 4 }, { x: 0, y: 4 },
    ];
    const rectangle: Point2[] = [
      { x: 0.5, y: 0.5 }, { x: 2, y: 0.5 },
      { x: 2, y: 2 }, { x: 0.5, y: 2 },
    ];

    const expected =
      rectangleIntersectionArea(
        { minX: 0, minY: 0, maxX: 4, maxY: 1 },
        { minX: 0.5, minY: 0.5, maxX: 2, maxY: 2 },
      ) +
      rectangleIntersectionArea(
        { minX: 0, minY: 1, maxX: 1, maxY: 4 },
        { minX: 0.5, minY: 0.5, maxX: 2, maxY: 2 },
      );

    expect(expected).toBeCloseTo(1.25, 12);
    const result = validateRoomBoundaryCoverage(
      { regions: [region([
        { x: 0, y: 0 }, { x: 4, y: 0 },
        { x: 4, y: 4 }, { x: 0, y: 4 },
      ])] },
      [
        { id: "concave-l-room", regions: [region(concaveL)] },
        { id: "clipping-room", regions: [region(rectangle)] },
      ],
      tolerance,
    );

    expect(result.valid).toBe(false);
    expect(result.overlapArea).toBeCloseTo(expected, 10);
    expect(result.issues.map(issue => issue.code)).toContain("ROOM_OVERLAP");
  });

  it("preserves the overlap oracle under room ordering and ring-start rotation", () => {
    const l: Point2[] = [
      { x: 0, y: 0 }, { x: 4, y: 0 }, { x: 4, y: 1 },
      { x: 1, y: 1 }, { x: 1, y: 4 }, { x: 0, y: 4 },
    ];
    const clip: Point2[] = [
      { x: 0.5, y: 0.5 }, { x: 2, y: 0.5 },
      { x: 2, y: 2 }, { x: 0.5, y: 2 },
    ];
    const target = { regions: [region([
      { x: 0, y: 0 }, { x: 4, y: 0 },
      { x: 4, y: 4 }, { x: 0, y: 4 },
    ])] };
    const forward = validateRoomBoundaryCoverage(target, [
      { id: "l", regions: [region(l)] },
      { id: "clip", regions: [region(clip)] },
    ], tolerance);
    const rotated = validateRoomBoundaryCoverage(target, [
      { id: "clip", regions: [region([...clip.slice(2), ...clip.slice(0, 2)])] },
      { id: "l", regions: [region([...l.slice(3), ...l.slice(0, 3)])] },
    ], tolerance);

    expect(forward.overlapArea).toBeCloseTo(1.25, 10);
    expect(rotated.overlapArea).toBeCloseTo(forward.overlapArea, 10);
  });
});
