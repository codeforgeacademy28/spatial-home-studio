import { describe, expect, it } from "vitest";
import { planToWorld, worldToPlan } from "./coordinates";

describe("plan/world coordinate contract", () => {
  it("maps plan X/Y to world X/Z without rotation", () => {
    expect(planToWorld({ x: 4, y: 7 }, [10, 2.5, 20])).toEqual({ x: 14, y: 2.5, z: 27 });
  });

  it("uses Three.js positive yaw convention", () => {
    const result = planToWorld({ x: 1, y: 0 }, [0, 0, 0], Math.PI / 2);
    expect(result.x).toBeCloseTo(0);
    expect(result.z).toBeCloseTo(-1);
  });

  it("round-trips points through translated and rotated coordinates", () => {
    const plan = { x: 3.25, y: -1.75 };
    const origin = [12, 4, -8] as const;
    const yaw = 0.73;
    const world = planToWorld(plan, origin, yaw);
    const restored = worldToPlan(world, origin, yaw);
    expect(restored.x).toBeCloseTo(plan.x, 12);
    expect(restored.y).toBeCloseTo(plan.y, 12);
  });

  it("rejects non-finite coordinates", () => {
    expect(() => planToWorld({ x: Number.NaN, y: 0 })).toThrow(/finite/);
  });
});