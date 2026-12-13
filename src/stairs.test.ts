import { describe, expect, it } from "vitest";
import type { Stair } from "./model";
import { effectiveShape, flightWidth, splitRisers, stairEnds, stairSteps, type StairStep } from "./stairs";

const base: Stair = { id: "s", from: "a", to: "b", x0: 1, x1: 3.4, z0: 2, z1: 6.2, risers: 17 };
const LOWER = 0.45;
const UPPER = 3.75;

const area = (s: StairStep) => (s.x1 - s.x0) * (s.z1 - s.z0);
const overlap = (a: StairStep, b: StairStep) => {
  const w = Math.min(a.x1, b.x1) - Math.max(a.x0, b.x0);
  const d = Math.min(a.z1, b.z1) - Math.max(a.z0, b.z0);
  return w > 1e-6 && d > 1e-6 ? w * d : 0;
};
/** Two rectangles share an edge of positive length without overlapping. */
const touch = (a: StairStep, b: StairStep) => {
  const eps = 1e-6;
  const w = Math.min(a.x1, b.x1) - Math.max(a.x0, b.x0);
  const d = Math.min(a.z1, b.z1) - Math.max(a.z0, b.z0);
  return (Math.abs(w) < eps && d > eps) || (Math.abs(d) < eps && w > eps) || (w > eps && d > eps);
};

function check(stair: Stair) {
  const steps = stairSteps(stair, LOWER, UPPER);
  const rise = (UPPER - LOWER) / stair.risers;

  expect(steps).toHaveLength(stair.risers);
  expect(steps[steps.length - 1].top).toBeCloseTo(UPPER, 9);
  steps.forEach((step, i) => {
    expect(step.top).toBeCloseTo(LOWER + (i + 1) * rise, 9);
    expect(step.x0).toBeGreaterThanOrEqual(stair.x0 - 1e-9);
    expect(step.x1).toBeLessThanOrEqual(stair.x1 + 1e-9);
    expect(step.z0).toBeGreaterThanOrEqual(stair.z0 - 1e-9);
    expect(step.z1).toBeLessThanOrEqual(stair.z1 + 1e-9);
    expect(area(step)).toBeGreaterThan(0.05);
    if (i > 0) expect(touch(steps[i - 1], step)).toBe(true);
  });
  for (let a = 0; a < steps.length; a++) for (let b = a + 1; b < steps.length; b++) expect(overlap(steps[a], steps[b])).toBeLessThan(1e-9);
  return steps;
}

describe("stairs", () => {
  it("keeps the straight stair exactly as the first version drew it", () => {
    const steps = check(base);
    const tread = (base.z1 - base.z0) / base.risers;
    expect(steps[0].z1).toBeCloseTo(base.z1, 9);
    expect(steps[0].z0).toBeCloseTo(base.z1 - tread, 9);
    expect(steps[16].z0).toBeCloseTo(base.z0, 9);
    expect(steps.every((s) => s.x0 === base.x0 && s.x1 === base.x1)).toBe(true);
  });

  it("climbs the other way when flipped", () => {
    const steps = check({ ...base, flip: true });
    expect(steps[0].z0).toBeCloseTo(base.z0, 9);
    expect(steps[16].z1).toBeCloseTo(base.z1, 9);
  });

  it("builds an L stair with one landing and two flights", () => {
    for (const turn of ["left", "right"] as const) {
      for (const flip of [false, true]) {
        const steps = check({ ...base, shape: "L", turn, flip });
        const landings = steps.filter((s) => s.landing);
        expect(landings).toHaveLength(1);
        const index = landings[0].index;
        expect(index).toBeGreaterThan(0);
        expect(index).toBeLessThan(steps.length - 1);
        // The two flights run at right angles.
        const before = steps[index - 1];
        const after = steps[index + 1];
        const dx = Math.abs((after.x0 + after.x1) / 2 - (landings[0].x0 + landings[0].x1) / 2);
        const dz = Math.abs((after.z0 + after.z1) / 2 - (landings[0].z0 + landings[0].z1) / 2);
        const bx = Math.abs((before.x0 + before.x1) / 2 - (landings[0].x0 + landings[0].x1) / 2);
        const bz = Math.abs((before.z0 + before.z1) / 2 - (landings[0].z0 + landings[0].z1) / 2);
        expect(dx > dz).not.toBe(bx > bz);
      }
    }
  });

  it("builds a U stair that returns beside the first flight", () => {
    for (const flip of [false, true]) {
      const steps = check({ ...base, shape: "U", flip });
      const landings = steps.filter((s) => s.landing);
      expect(landings).toHaveLength(1);
      const landing = landings[0];
      expect(landing.x1 - landing.x0).toBeCloseTo(base.x1 - base.x0, 9);
      const first = steps[0];
      const last = steps[steps.length - 1];
      // Foot and top sit at the same end of the footprint, on opposite sides.
      expect(Math.abs((first.z0 + first.z1) / 2 - (last.z0 + last.z1) / 2)).toBeLessThan(0.5);
      expect(Math.abs((first.x0 + first.x1) / 2 - (last.x0 + last.x1) / 2)).toBeGreaterThan(1);
    }
  });

  it("falls back to a straight stair when the footprint is too small to bend", () => {
    expect(effectiveShape({ ...base, shape: "U", x1: 1.9 })).toBe("straight");
    expect(effectiveShape({ ...base, shape: "L", risers: 3 })).toBe("straight");
    expect(effectiveShape({ ...base, shape: "L" })).toBe("L");
    check({ ...base, shape: "U", x1: 1.9 });
  });

  it("splits risers so every flight has at least one and the landing is one riser", () => {
    for (let risers = 4; risers <= 24; risers++) {
      const [a, b] = splitRisers(risers, 2, 1);
      expect(a).toBeGreaterThanOrEqual(1);
      expect(b).toBeGreaterThanOrEqual(1);
      expect(a + b + 1).toBe(risers);
    }
    expect(flightWidth(2.4, 4, "U")).toBeCloseTo(1.15, 9);
  });

  it("reports where a walker enters and leaves the stair", () => {
    const ends = stairEnds(base, LOWER, UPPER);
    expect(ends.bottom.z).toBeGreaterThan(ends.top.z);
    const flipped = stairEnds({ ...base, flip: true }, LOWER, UPPER);
    expect(flipped.bottom.z).toBeLessThan(flipped.top.z);
  });
});
