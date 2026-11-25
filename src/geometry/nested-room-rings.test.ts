import { describe, expect, it } from "vitest";
import { validateRoomBoundaryCoverage } from "./room-coverage";
import { buildRegionsFromNestedRings, fingerprintBoundaryRing, fingerprintNestedRegion, type SourceBoundaryRing } from "./nested-room-rings";

const tolerance = { linear: 1e-8, area: 1e-10 };
const ring = (id: string, left: number, bottom: number, right: number, top: number, clockwise = false): SourceBoundaryRing => {
  const points = [
    { x: left, y: bottom }, { x: right, y: bottom },
    { x: right, y: top }, { x: left, y: top },
  ];
  return { id, points: clockwise ? points.reverse() : points };
};

describe("buildRegionsFromNestedRings", () => {
  it("converts arbitrary ring winding into outer/hole regions by nesting depth", () => {
    const regions = buildRegionsFromNestedRings([
      ring("outer", 0, 0, 10, 10, true),
      ring("courtyard", 3, 3, 7, 7),
      ring("island", 4, 4, 6, 6, true),
      ring("inner-void", 4.5, 4.5, 5.5, 5.5),
    ], tolerance);
    expect(regions).toHaveLength(2);
    expect(regions[0].sourceOuterRingId).toBe("outer");
    expect(regions[0].sourceHoleRingIds).toEqual(["courtyard"]);
    expect(regions[1].sourceOuterRingId).toBe("island");
    expect(regions[1].sourceHoleRingIds).toEqual(["inner-void"]);
    const coverage = validateRoomBoundaryCoverage({ regions }, [
      { id: "nested", regions },
    ], tolerance);
    expect(coverage.valid).toBe(true);
    expect(coverage.targetArea).toBeCloseTo(87);
  });

  it("preserves disjoint outer regions and deterministic ordering", () => {
    const input = [ring("z", 10, 0, 12, 2), ring("a", 0, 0, 2, 2)];
    const first = buildRegionsFromNestedRings(input, tolerance);
    const second = buildRegionsFromNestedRings([...input].reverse(), tolerance);
    expect(first.map(region => region.sourceOuterRingId)).toEqual(["a", "z"]);
    expect(second).toEqual(first);
  });

  it("rejects intersecting, touching, duplicate and malformed rings", () => {
    expect(() => buildRegionsFromNestedRings([
      ring("outer", 0, 0, 4, 4),
      ring("crossing", 3, 1, 5, 3),
    ], tolerance)).toThrow(/intersect or touch/);
    expect(() => buildRegionsFromNestedRings([
      ring("same", 0, 0, 2, 2), ring("same", 3, 3, 5, 5),
    ], tolerance)).toThrow(/duplicate boundary ring ID/);
    expect(() => buildRegionsFromNestedRings([
      { id: "bad", points: [{ x: 0, y: 0 }, { x: 1, y: 1 }, { x: 0, y: 1 }, { x: 1, y: 0 }] },
    ], tolerance)).toThrow(/not simple/);
  });
});


describe("shared room-boundary validation", () => {
  it("allows adjacent faces sharing an edge only when their interiors are opposite", () => {
    const regions = buildRegionsFromNestedRings([
      ring("west", 0, 0, 5, 5),
      ring("east", 5, 0, 10, 5),
    ], tolerance, { allowSharedBoundaries: true });
    expect(regions).toHaveLength(2);
    expect(regions.map(region => region.sourceOuterRingId)).toEqual(["east", "west"]);
    expect(regions.every(region => region.holes.length === 0)).toBe(true);
  });

  it("rejects point-only contacts, same-side duplicates and nested rings touching their parent", () => {
    expect(() => buildRegionsFromNestedRings([
      ring("south-west", 0, 0, 2, 2),
      ring("north-east", 2, 2, 4, 4),
    ], tolerance, { allowSharedBoundaries: true })).toThrow(/intersect or touch/);

    expect(() => buildRegionsFromNestedRings([
      ring("first", 0, 0, 2, 2),
      ring("duplicate", 0, 0, 2, 2),
    ], tolerance, { allowSharedBoundaries: true })).toThrow(/intersect or touch/);

    expect(() => buildRegionsFromNestedRings([
      ring("outer", 0, 0, 10, 10),
      ring("nested-touching-hole", 0, 3, 4, 7),
    ], tolerance, { allowSharedBoundaries: true })).toThrow(/intersect or touch/);
  });
});

describe("nested boundary source fingerprints", () => {
  const fingerprintTolerance = { linear: 1e-8, area: 1e-10 };
  const fingerprintRing = [
    { x: 0, y: 0 }, { x: 4, y: 0 }, { x: 4, y: 3 }, { x: 0, y: 3 },
  ];

  it("is invariant to cyclic start vertex and winding direction", () => {
    const rotated = [...fingerprintRing.slice(2), ...fingerprintRing.slice(0, 2)];
    expect(fingerprintBoundaryRing(rotated, fingerprintTolerance)).toBe(fingerprintBoundaryRing(fingerprintRing, fingerprintTolerance));
    expect(fingerprintBoundaryRing([...fingerprintRing].reverse(), fingerprintTolerance)).toBe(fingerprintBoundaryRing(fingerprintRing, fingerprintTolerance));
  });

  it("changes when a source boundary coordinate changes", () => {
    const changed = fingerprintRing.map((point, index) => index === 2 ? { ...point, x: 4.5 } : point);
    expect(fingerprintBoundaryRing(changed, fingerprintTolerance)).not.toBe(fingerprintBoundaryRing(fingerprintRing, fingerprintTolerance));
  });
});


describe("complete nested-region fingerprints", () => {
  const outer = [{ x: 0, y: 0 }, { x: 10, y: 0 }, { x: 10, y: 10 }, { x: 0, y: 10 }];
  const courtyard = [{ x: 2, y: 2 }, { x: 2, y: 4 }, { x: 4, y: 4 }, { x: 4, y: 2 }];
  const secondHole = [{ x: 6, y: 6 }, { x: 6, y: 8 }, { x: 8, y: 8 }, { x: 8, y: 6 }];

  it("is invariant to outer/hole winding, cyclic starts and hole ordering", () => {
    const expected = fingerprintNestedRegion(outer, [courtyard, secondHole], tolerance);
    const rotatedHole = [...courtyard.slice(2), ...courtyard.slice(0, 2)].reverse();
    expect(fingerprintNestedRegion([...outer].reverse(), [secondHole, rotatedHole], tolerance)).toBe(expected);
  });

  it("changes when a direct hole moves, is added or is removed", () => {
    const expected = fingerprintNestedRegion(outer, [courtyard], tolerance);
    const movedHole = courtyard.map((point, index) => index === 2 ? { ...point, x: point.x + 0.25 } : point);
    expect(fingerprintNestedRegion(outer, [movedHole], tolerance)).not.toBe(expected);
    expect(fingerprintNestedRegion(outer, [courtyard, secondHole], tolerance)).not.toBe(expected);
    expect(fingerprintNestedRegion(outer, [], tolerance)).not.toBe(expected);
  });
});


describe("shared-boundary Euclidean tolerance", () => {
  it("accepts adjacent diagonal faces whose shared edge differs only within radial tolerance", () => {
    const delta = 0.6e-8;
    const regions = buildRegionsFromNestedRings([
      {
        id: "upper",
        points: [
          { x: 0, y: 0 }, { x: 10, y: 10 }, { x: 0, y: 10 },
        ],
      },
      {
        id: "lower",
        points: [
          { x: 0, y: 0 }, { x: 10, y: 0 },
          { x: 10 + delta, y: 10 - delta },
        ],
      },
    ], tolerance, { allowSharedBoundaries: true });

    expect(regions).toHaveLength(2);
    expect(regions.map(region => region.sourceOuterRingId)).toEqual(["lower", "upper"]);
  });

  it("rejects a diagonal near-miss whose coordinate offsets fit tolerance but radial distance does not", () => {
    const delta = 0.8e-8;
    expect(() => buildRegionsFromNestedRings([
      {
        id: "upper",
        points: [
          { x: 0, y: 0 }, { x: 10, y: 10 }, { x: 0, y: 10 },
        ],
      },
      {
        id: "lower",
        points: [
          { x: 0, y: 0 }, { x: 10, y: 0 },
          { x: 10 + delta, y: 10 - delta },
        ],
      },
    ], tolerance, { allowSharedBoundaries: true })).toThrow(/intersect or touch/);
  });
});
