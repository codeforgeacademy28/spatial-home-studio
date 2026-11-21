import { describe, expect, it } from "vitest";
import { deriveDoorLeafPlanPose } from "./door-leaf";

const wall = {
  id: "wall",
  levelId: "ground",
  start: [0, 0] as const,
  end: [4, 0] as const,
  thickness: 0.2,
  height: 3,
  role: "internal" as const,
};
const opening = {
  id: "door",
  kind: "door" as const,
  hostWallId: "wall",
  offset: 1,
  width: 1,
  sillHeight: 0,
  height: 2.1,
  doorLeaf: {
    hingeSide: "start" as const,
    swingDirection: "positive" as const,
    openAngleDegrees: 0,
    thickness: 0.04,
  },
};

describe("canonical door leaf plan pose", () => {
  it("keeps a closed start-hinged leaf on the opening baseline", () => {
    const pose = deriveDoorLeafPlanPose(wall, opening);
    expect(pose.hinge).toEqual([1, 0]);
    expect(pose.end).toEqual([2, 0]);
    expect(pose.angleRad).toBe(0);
  });

  it("rotates a start-hinged positive swing toward negative local Z", () => {
    const pose = deriveDoorLeafPlanPose(wall, { ...opening, doorLeaf: { ...opening.doorLeaf, openAngleDegrees: 90 } });
    expect(pose.hinge[0]).toBeCloseTo(1, 10);
    expect(pose.end[0]).toBeCloseTo(1, 10);
    expect(pose.end[1]).toBeCloseTo(-1, 10);
  });

  it("uses the opening end as an end hinge and preserves explicit swing sign", () => {
    const pose = deriveDoorLeafPlanPose(wall, {
      ...opening,
      doorLeaf: { ...opening.doorLeaf, hingeSide: "end", swingDirection: "negative", openAngleDegrees: 90 },
    });
    expect(pose.hinge).toEqual([2, 0]);
    expect(pose.end[0]).toBeCloseTo(2, 10);
    expect(pose.end[1]).toBeCloseTo(-1, 10);
  });


  it("uses the same wall-local swing convention for a rotated host baseline", () => {
    const verticalWall = { ...wall, start: [10, 5] as const, end: [10, 9] as const };
    const pose = deriveDoorLeafPlanPose(verticalWall, {
      ...opening, doorLeaf: { ...opening.doorLeaf, openAngleDegrees: 90 },
    });
    expect(pose.hinge[0]).toBeCloseTo(10, 10);
    expect(pose.hinge[1]).toBeCloseTo(6, 10);
    expect(pose.end[0]).toBeCloseTo(11, 10);
    expect(pose.end[1]).toBeCloseTo(6, 10);
  });

  it("rejects malformed host or leaf pose", () => {
    expect(() => deriveDoorLeafPlanPose({ ...wall, end: [0, 0] as const }, opening)).toThrow(/invalid plan/i);
    expect(() => deriveDoorLeafPlanPose(wall, { ...opening, doorLeaf: { ...opening.doorLeaf, openAngleDegrees: 181 } })).toThrow(/invalid plan/i);
  });
});
