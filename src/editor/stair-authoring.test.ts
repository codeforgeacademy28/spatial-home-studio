import { describe, expect, it } from "vitest";
import { demoBuilding } from "../domain/building";
import { splitLongestStairFlight } from "./stair-authoring";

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
