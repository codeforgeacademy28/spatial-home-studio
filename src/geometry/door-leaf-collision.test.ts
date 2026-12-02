import { describe, expect, it } from "vitest";
import { demoBuilding } from "../domain/building";
import type { HostedOpening } from "../domain/schema";
import { buildDoorLeafCollisionModels, queryDoorLeafCylinderCollision } from "./door-leaf-collision";
import type { VerticalCylinderSweep } from "./convex-solid-collision";

const wall = {
  id: "door-host",
  levelId: "ground" as const,
  start: [0, 0] as const,
  end: [4, 0] as const,
  thickness: 0.2,
  height: 3,
  role: "internal" as const,
};
const door = {
  id: "swing-door",
  kind: "door" as const,
  hostWallId: wall.id,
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
} satisfies HostedOpening;
const building = (opening: HostedOpening) => ({
  ...demoBuilding,
  levels: [demoBuilding.levels[0]],
  walls: [wall],
  openings: [opening],
  stairs: [],
  rooms: [],
  roofs: [],
  ceilings: [],
});
const sweep: VerticalCylinderSweep = {
  start: { plan: { x: 1.5, y: -1 }, footElevation: 0 },
  end: { plan: { x: 1.5, y: 1 }, footElevation: 0 },
  radius: 0.18,
  height: 1.8,
};

describe("parametric door-leaf collision solids", () => {
  it("blocks a continuous sweep through a closed leaf", () => {
    const models = buildDoorLeafCollisionModels(building(door));
    expect(models).toHaveLength(1);
    expect(queryDoorLeafCylinderCollision(sweep, models, 1e-8).collides).toBe(true);
  });

  it("rotates around the authored hinge and clears the doorway when open", () => {
    const opened = { ...door, doorLeaf: { ...door.doorLeaf, openAngleDegrees: 90 } };
    const models = buildDoorLeafCollisionModels(building(opened));
    expect(queryDoorLeafCylinderCollision(sweep, models, 1e-8).collides).toBe(false);
    const alongLeaf: VerticalCylinderSweep = {
      ...sweep,
      start: { ...sweep.start, plan: { x: 1, y: -0.8 } },
      end: { ...sweep.end, plan: { x: 1, y: -0.2 } },
    };
    expect(queryDoorLeafCylinderCollision(alongLeaf, models, 1e-8).collides).toBe(true);
  });

  it("supports an end hinge and negative swing direction deterministically", () => {
    const opened = {
      ...door,
      doorLeaf: { hingeSide: "end" as const, swingDirection: "negative" as const, openAngleDegrees: 90, thickness: 0.04 },
    };
    const models = buildDoorLeafCollisionModels(building(opened));
    expect(models).toHaveLength(1);
    expect(queryDoorLeafCylinderCollision(sweep, models, 1e-8).collides).toBe(false);
  });

  it("ignores legacy openings without a physical leaf and rejects malformed authored leaves", () => {
    const legacy = { ...door, doorLeaf: undefined };
    expect(buildDoorLeafCollisionModels(building(legacy))).toHaveLength(0);
    const invalid = { ...door, doorLeaf: { ...door.doorLeaf, thickness: 0.3 } };
    expect(() => buildDoorLeafCollisionModels(building(invalid))).toThrow(/invalid host geometry/i);
  });
});
