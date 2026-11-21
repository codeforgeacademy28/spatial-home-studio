import { describe, expect, it } from "vitest";
import { demoBuilding } from "../domain/building";
import { splitLongestStairFlight, turnStairFlightAtLanding } from "./stair-authoring";

describe("intermediate stair landing authoring", () => {
  it("splits the longest flight at a riser boundary and preserves total risers and rise", () => {
    const stair = demoBuilding.stairs[0];
    const result = splitLongestStairFlight(stair, 0);
    expect(result.flights).toHaveLength(3);
    expect(result.flights?.reduce((sum, flight) => sum + flight.riserCount, 0)).toBe(stair.riserCount);
    expect(result.flights?.[0].end).toEqual(result.flights?.[1].start);
    expect(result.landings).toHaveLength((stair.landings?.length ?? 0) + 1);
    expect(result.landings?.find(landing => landing.riserIndex === 4)).toMatchObject({
      center: [5.8, 3.95], elevation: 0.8, width: 1.3, depth: 1.3,
    });
    expect(result.flights?.reduce((sum, flight) => sum + flight.riserCount * flight.riserHeight, 0)).toBeCloseTo(3.2);
  });

  it("turns the outgoing flight by a quarter turn without changing run, risers or rise", () => {
    const stair = demoBuilding.stairs[0];
    const split = splitLongestStairFlight(stair, 0);
    const withLanding = { ...stair, ...split };
    const original = withLanding.flights![1];
    const turned = turnStairFlightAtLanding(withLanding, 4, "left");
    const next = turned.flights![1];
    expect(next.start).toEqual(original.start);
    expect(next.end[0] - next.start[0]).toBeCloseTo(-(original.end[1] - original.start[1]));
    expect(next.end[1] - next.start[1]).toBeCloseTo(original.end[0] - original.start[0]);
    expect(Math.hypot(next.end[0] - next.start[0], next.end[1] - next.start[1])).toBeCloseTo(
      Math.hypot(original.end[0] - original.start[0], original.end[1] - original.start[1]),
    );
    expect(next.riserCount).toBe(original.riserCount);
    expect(turned.openingBounds[0]).toBeLessThanOrEqual(withLanding.openingBounds[0]);
    expect(turned.openingBounds[2]).toBeGreaterThanOrEqual(withLanding.openingBounds[2]);
    expect(withLanding.flights![1]).toEqual(original);
  });

  it("rejects missing or terminal landings when turning a flight", () => {
    const stair = { ...demoBuilding.stairs[0], ...splitLongestStairFlight(demoBuilding.stairs[0]) };
    expect(() => turnStairFlightAtLanding(stair, 99, "left")).toThrow(/No intermediate landing/);
    expect(() => turnStairFlightAtLanding({ ...stair, landings: [...stair.landings!, { ...stair.landings![0], riserIndex: stair.riserCount }] }, stair.riserCount, "right")).toThrow(/no outgoing flight/);
  });

  it("uses the supplied storey elevation as the landing datum", () => {
    const stair = demoBuilding.stairs[0];
    const result = splitLongestStairFlight(stair, 1.25);
    expect(result.landings?.find(landing => landing.riserIndex === 4)?.elevation).toBeCloseTo(2.05);
  });

  it("does not mutate the original stair and rejects flights with fewer than two risers", () => {
    const stair = demoBuilding.stairs[0];
    const before = JSON.stringify(stair);
    splitLongestStairFlight(stair);
    expect(JSON.stringify(stair)).toBe(before);
    expect(() => splitLongestStairFlight({ ...stair, flights: [{ ...stair.flights![0], riserCount: 1 }] }))
      .toThrow(/at least two risers/);
  });
});
