import { describe, expect, it } from "vitest";
import { buildWallNetwork, type WallBaseline } from "./wall-network";
import {
  validateRoomBoundaryCoverage,
  validateWallNetworkRoomCoverage,
  type RoomCoverageRegion,
} from "./room-coverage";

const tolerance = { linear: 1e-8, area: 1e-10 };
const rect = (left: number, bottom: number, right: number, top: number): RoomCoverageRegion => ({
  outer: [
    { x: left, y: bottom }, { x: right, y: bottom },
    { x: right, y: top }, { x: left, y: top },
  ],
  holes: [],
});
const target = { regions: [rect(0, 0, 10, 5)] };

describe("validateRoomBoundaryCoverage", () => {
  it("accepts an exact non-overlapping partition of the target floor", () => {
    const result = validateRoomBoundaryCoverage(target, [
      { id: "west", regions: [rect(0, 0, 5, 5)] },
      { id: "east", regions: [rect(5, 0, 10, 5)] },
    ], tolerance);
    expect(result.valid).toBe(true);
    expect(result.targetArea).toBeCloseTo(50);
    expect(result.assignedUnionArea).toBeCloseTo(50);
    expect(result.uncoveredArea).toBeCloseTo(0);
    expect(result.outsideArea).toBeCloseTo(0);
    expect(result.overlapArea).toBeCloseTo(0);
  });

  it("reports uncovered area independently from overlaps and outside area", () => {
    const result = validateRoomBoundaryCoverage(target, [
      { id: "west", regions: [rect(0, 0, 4.8, 5)] },
      { id: "east", regions: [rect(5.2, 0, 10, 5)] },
    ], tolerance);
    expect(result.valid).toBe(false);
    expect(result.uncoveredArea).toBeCloseTo(2);
    expect(result.outsideArea).toBeCloseTo(0);
    expect(result.overlapArea).toBeCloseTo(0);
    expect(result.issues.map(issue => issue.code)).toEqual(["UNCOVERED_AREA"]);
  });

  it("detects room overlap even when the union still covers the target", () => {
    const result = validateRoomBoundaryCoverage(target, [
      { id: "west", regions: [rect(0, 0, 5.2, 5)] },
      { id: "east", regions: [rect(4.8, 0, 10, 5)] },
    ], tolerance);
    expect(result.uncoveredArea).toBeCloseTo(0);
    expect(result.overlapArea).toBeCloseTo(2);
    expect(result.issues.map(issue => issue.code)).toEqual(["ROOM_OVERLAP"]);
  });

  it("reports room area that lies beyond the target boundary", () => {
    const result = validateRoomBoundaryCoverage(target, [
      { id: "west", regions: [rect(0, 0, 5, 5)] },
      { id: "east", regions: [rect(5, 0, 11, 5)] },
    ], tolerance);
    expect(result.outsideArea).toBeCloseTo(5);
    expect(result.issues.map(issue => issue.code)).toEqual(["OUTSIDE_TARGET"]);
  });

  it("supports room holes, disjoint regions and a nested island in a target void", () => {
    const donut: RoomCoverageRegion = {
      outer: rect(0, 0, 10, 10).outer,
      holes: [[
        { x: 3, y: 3 }, { x: 3, y: 7 }, { x: 7, y: 7 }, { x: 7, y: 3 },
      ]],
    };
    const island = rect(4, 4, 6, 6);
    const result = validateRoomBoundaryCoverage({
      regions: [donut, island],
    }, [
      { id: "main", regions: [donut] },
      { id: "annex", regions: [island, rect(12, 0, 13, 1)] },
    ], tolerance);
    expect(result.valid).toBe(false);
    expect(result.outsideArea).toBeCloseTo(1);
    expect(result.uncoveredArea).toBeCloseTo(0);
  });

  it("rejects overlapping regions in the target boundary instead of double-counting floor area", () => {
    const overlappingTarget = {
      regions: [rect(0, 0, 6, 5), rect(4, 0, 10, 5)],
    };
    expect(() => validateRoomBoundaryCoverage(overlappingTarget, [], tolerance))
      .toThrow(/Target boundary contains overlapping polygon regions/);
  });

  it("rejects overlapping regions within one room but permits an island inside a parent hole", () => {
    const overlappingRoom = {
      id: "overlap",
      regions: [rect(0, 0, 6, 5), rect(4, 0, 10, 5)],
    };
    expect(() => validateRoomBoundaryCoverage(target, [overlappingRoom], tolerance))
      .toThrow(/Room overlap contains overlapping polygon regions/);

    const donut: RoomCoverageRegion = {
      outer: rect(0, 0, 10, 10).outer,
      holes: [[
        { x: 3, y: 3 }, { x: 3, y: 7 }, { x: 7, y: 7 }, { x: 7, y: 3 },
      ]],
    };
    const island = rect(4, 4, 6, 6);
    const nestedTarget = { regions: [donut, island] };
    const result = validateRoomBoundaryCoverage(nestedTarget, [
      { id: "courtyard-building", regions: [donut, island] },
    ], tolerance);
    expect(result.valid).toBe(true);
    expect(result.targetArea).toBeCloseTo(88);
    expect(result.assignedUnionArea).toBeCloseTo(88);
  });

  it("accepts adjacent target regions that share a boundary without overlapping in area", () => {
    const splitTarget = { regions: [rect(0, 0, 5, 5), rect(5, 0, 10, 5)] };
    const result = validateRoomBoundaryCoverage(splitTarget, [
      { id: "whole", regions: [rect(0, 0, 10, 5)] },
    ], tolerance);
    expect(result.valid).toBe(true);
    expect(result.targetArea).toBeCloseTo(50);
  });

  it("rejects malformed rings, duplicate IDs and empty room geometry", () => {
    const clockwise = { outer: [...rect(0, 0, 1, 1).outer].reverse(), holes: [] };
    expect(() => validateRoomBoundaryCoverage({ regions: [clockwise] }, [], tolerance)).toThrow(/counter-clockwise/);
    expect(() => validateRoomBoundaryCoverage(target, [
      { id: "same", regions: [rect(0, 0, 5, 5)] },
      { id: "same", regions: [rect(5, 0, 10, 5)] },
    ], tolerance)).toThrow(/duplicate room ID/);
    expect(() => validateRoomBoundaryCoverage(target, [
      { id: "empty", regions: [] },
    ], tolerance)).toThrow(/at least one polygon region/);
  });

  it("preserves exact room coverage in a large translated coordinate frame", () => {
    const offset = 1_000_000_000;
    const translatedTarget = { regions: [rect(offset, -offset, offset + 10, -offset + 5)] };
    const result = validateRoomBoundaryCoverage(translatedTarget, [
      { id: "west", regions: [rect(offset, -offset, offset + 5, -offset + 5)] },
      { id: "east", regions: [rect(offset + 5, -offset, offset + 10, -offset + 5)] },
    ], tolerance);
    expect(result.valid).toBe(true);
    expect(result.targetArea).toBeCloseTo(50, 8);
    expect(result.assignedUnionArea).toBeCloseTo(50, 8);
    expect(result.uncoveredArea).toBeCloseTo(0, 8);
    expect(result.outsideArea).toBeCloseTo(0, 8);
    expect(result.overlapArea).toBeCloseTo(0, 8);
  });

  it("still detects overlapping room material after large coordinate translation", () => {
    const offset = 1_000_000_000;
    const translatedTarget = { regions: [rect(offset, -offset, offset + 10, -offset + 5)] };
    const result = validateRoomBoundaryCoverage(translatedTarget, [
      { id: "west", regions: [rect(offset, -offset, offset + 5.2, -offset + 5)] },
      { id: "east", regions: [rect(offset + 4.8, -offset, offset + 10, -offset + 5)] },
    ], tolerance);
    expect(result.valid).toBe(false);
    expect(result.overlapArea).toBeCloseTo(2, 5);
    expect(result.issues.map(issue => issue.code)).toEqual(["ROOM_OVERLAP"]);
  });
});


  it("supports two nested island depths as explicit disjoint material regions", () => {
    const outerCourtyard: RoomCoverageRegion = {
      outer: rect(0, 0, 20, 20).outer,
      holes: [[
        { x: 4, y: 4 }, { x: 4, y: 16 }, { x: 16, y: 16 }, { x: 16, y: 4 },
      ]],
    };
    const middleCourtyard: RoomCoverageRegion = {
      outer: rect(6, 6, 14, 14).outer,
      holes: [[
        { x: 8, y: 8 }, { x: 8, y: 12 }, { x: 12, y: 12 }, { x: 12, y: 8 },
      ]],
    };
    const innermostIsland = rect(9, 9, 11, 11);
    const regions = [outerCourtyard, middleCourtyard, innermostIsland];
    const result = validateRoomBoundaryCoverage({ regions }, [
      { id: "outer-ring", regions: [outerCourtyard] },
      { id: "middle-ring", regions: [middleCourtyard] },
      { id: "inner-island", regions: [innermostIsland] },
    ], tolerance);

    expect(result.valid).toBe(true);
    expect(result.targetArea).toBeCloseTo(308, 10);
    expect(result.assignedUnionArea).toBeCloseTo(308, 10);
    expect(result.uncoveredArea).toBeCloseTo(0, 10);
    expect(result.outsideArea).toBeCloseTo(0, 10);
    expect(result.overlapArea).toBeCloseTo(0, 10);
  });

describe("validateWallNetworkRoomCoverage", () => {
  const wall = (id: string, ax: number, ay: number, bx: number, by: number): WallBaseline => ({
    id, a: { x: ax, y: ay }, b: { x: bx, y: by },
  });

  it("checks extracted bounded faces against the supplied floor domain", () => {
    const network = buildWallNetwork([
      wall("south", 0, 0, 10, 0),
      wall("east", 10, 0, 10, 5),
      wall("north", 10, 5, 0, 5),
      wall("west", 0, 5, 0, 0),
    ], tolerance);
    const result = validateWallNetworkRoomCoverage(network, target, tolerance);
    expect(network.rooms).toHaveLength(1);
    expect(result.valid).toBe(true);
    expect(result.networkValid).toBe(true);
    expect(result.uncoveredArea).toBeCloseTo(0);
  });

  it("reports uncovered floor area when an open wall network extracts no room face", () => {
    const network = buildWallNetwork([
      wall("south", 0, 0, 10, 0),
      wall("east", 10, 0, 10, 5),
      wall("west", 0, 5, 0, 0),
    ], tolerance);
    const result = validateWallNetworkRoomCoverage(network, target, tolerance);
    expect(network.rooms).toHaveLength(0);
    expect(result.valid).toBe(false);
    expect(result.networkValid).toBe(true);
    expect(result.uncoveredArea).toBeCloseTo(50);
    expect(result.issues[0].code).toBe("UNCOVERED_AREA");
  });
});


describe("strict room-hole clearance uses physical linear tolerance", () => {
  const donutWithLeftInset = (left: number): RoomCoverageRegion => ({
    outer: rect(0, 0, 10, 10).outer,
    holes: [[
      { x: left, y: 2 }, { x: left, y: 8 },
      { x: 2, y: 8 }, { x: 2, y: 2 },
    ]],
  });

  it("rejects a hole within linear tolerance of the outer boundary but accepts clear separation", () => {
    const tooClose = donutWithLeftInset(5e-9);
    expect(() => validateRoomBoundaryCoverage(
      { regions: [tooClose] },
      [{ id: "room", regions: [tooClose] }],
      tolerance,
    )).toThrow(/strictly inside/);

    const clear = donutWithLeftInset(2e-8);
    const result = validateRoomBoundaryCoverage(
      { regions: [clear] },
      [{ id: "room", regions: [clear] }],
      tolerance,
    );
    expect(result.valid).toBe(true);
    expect(result.uncoveredArea).toBeCloseTo(0);
  });
});


describe("nested room coverage permutation invariance", () => {
  const rotateRing = (ring: readonly { x: number; y: number }[], shift: number) =>
    [...ring.slice(shift % ring.length), ...ring.slice(0, shift % ring.length)];

  const translateAndRotate = (
    region: RoomCoverageRegion,
    offset: number,
    shift: number,
  ): RoomCoverageRegion => ({
    outer: rotateRing(region.outer.map(point => ({
      x: point.x + offset,
      y: point.y - offset,
    })), shift),
    holes: region.holes.map((hole, index) => rotateRing(hole.map(point => ({
      x: point.x + offset,
      y: point.y - offset,
    })), shift + index + 1)),
  });

  it("preserves depth-two coverage across region, room, ring-start and coordinate permutations", () => {
    const outer: RoomCoverageRegion = {
      outer: rect(0, 0, 20, 20).outer,
      holes: [[
        { x: 4, y: 4 }, { x: 4, y: 16 }, { x: 16, y: 16 }, { x: 16, y: 4 },
      ]],
    };
    const middle: RoomCoverageRegion = {
      outer: rect(6, 6, 14, 14).outer,
      holes: [[
        { x: 8, y: 8 }, { x: 8, y: 12 }, { x: 12, y: 12 }, { x: 12, y: 8 },
      ]],
    };
    const inner = rect(9, 9, 11, 11);

    for (const offset of [0, 1_000_000_000]) {
      for (const shift of [0, 1, 2, 3]) {
        const outerVariant = translateAndRotate(outer, offset, shift);
        const middleVariant = translateAndRotate(middle, offset, shift + 1);
        const innerVariant = translateAndRotate(inner, offset, shift + 2);
        const regions = [outerVariant, middleVariant, innerVariant];
        const result = validateRoomBoundaryCoverage(
          { regions: [...regions].reverse() },
          [
            { id: "inner-island", regions: [innerVariant] },
            { id: "middle-ring", regions: [middleVariant] },
            { id: "outer-ring", regions: [outerVariant] },
          ],
          tolerance,
        );

        expect(result.valid, `offset=${offset}, ringShift=${shift}`).toBe(true);
        expect(result.targetArea).toBeCloseTo(308, 8);
        expect(result.assignedUnionArea).toBeCloseTo(308, 8);
        expect(result.uncoveredArea).toBeCloseTo(0, 8);
        expect(result.outsideArea).toBeCloseTo(0, 8);
        expect(result.overlapArea).toBeCloseTo(0, 8);
      }
    }
  });
});


describe("nested room coverage analytic area oracle", () => {
  // Independent shoelace calculation in a ring-local frame. This deliberately
  // does not call the production polygon boolean or area helpers.
  const oracleSignedArea = (ring: readonly { x: number; y: number }[]): number => {
    const origin = ring[0];
    let twiceArea = 0;
    for (let index = 0; index < ring.length; index += 1) {
      const current = ring[index];
      const next = ring[(index + 1) % ring.length];
      const ax = current.x - origin.x;
      const ay = current.y - origin.y;
      const bx = next.x - origin.x;
      const by = next.y - origin.y;
      twiceArea += ax * by - bx * ay;
    }
    return twiceArea / 2;
  };

  const oracleMaterialArea = (region: RoomCoverageRegion): number =>
    oracleSignedArea(region.outer) +
    region.holes.reduce((sum, hole) => sum + oracleSignedArea(hole), 0);

  it("matches independently derived material areas for depth-two nested regions", () => {
    const outer: RoomCoverageRegion = {
      outer: rect(0, 0, 20, 20).outer,
      holes: [[
        { x: 4, y: 4 }, { x: 4, y: 16 }, { x: 16, y: 16 }, { x: 16, y: 4 },
      ]],
    };
    const middle: RoomCoverageRegion = {
      outer: rect(6, 6, 14, 14).outer,
      holes: [[
        { x: 8, y: 8 }, { x: 8, y: 12 }, { x: 12, y: 12 }, { x: 12, y: 8 },
      ]],
    };
    const inner = rect(9, 9, 11, 11);

    expect(oracleMaterialArea(outer)).toBe(256);
    expect(oracleMaterialArea(middle)).toBe(48);
    expect(oracleMaterialArea(inner)).toBe(4);
    const independentlyDerivedTotal =
      oracleMaterialArea(outer) + oracleMaterialArea(middle) + oracleMaterialArea(inner);
    expect(independentlyDerivedTotal).toBe(308);

    const result = validateRoomBoundaryCoverage(
      { regions: [outer, middle, inner] },
      [
        { id: "outer-ring", regions: [outer] },
        { id: "middle-ring", regions: [middle] },
        { id: "inner-island", regions: [inner] },
      ],
      tolerance,
    );

    expect(result.valid).toBe(true);
    expect(result.targetArea).toBeCloseTo(independentlyDerivedTotal, 10);
    expect(result.assignedUnionArea).toBeCloseTo(independentlyDerivedTotal, 10);
    expect(result.uncoveredArea).toBeCloseTo(0, 10);
    expect(result.outsideArea).toBeCloseTo(0, 10);
    expect(result.overlapArea).toBeCloseTo(0, 10);
  });

  it("keeps the analytic material-area oracle stable after large translation", () => {
    const offset = 1_000_000_000;
    const region: RoomCoverageRegion = {
      outer: rect(offset, -offset, offset + 20, -offset + 20).outer,
      holes: [[
        { x: offset + 4, y: -offset + 4 },
        { x: offset + 4, y: -offset + 16 },
        { x: offset + 16, y: -offset + 16 },
        { x: offset + 16, y: -offset + 4 },
      ]],
    };
    expect(oracleMaterialArea(region)).toBe(256);
    const result = validateRoomBoundaryCoverage(
      { regions: [region] },
      [{ id: "translated-courtyard", regions: [region] }],
      tolerance,
    );
    expect(result.valid).toBe(true);
    expect(result.targetArea).toBeCloseTo(256, 8);
    expect(result.assignedUnionArea).toBeCloseTo(256, 8);
  });
});


describe("independent non-rectangular room area oracle", () => {
  const signedShoelaceArea = (ring: readonly { x: number; y: number }[]) => {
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

  it("matches an analytic L-shaped target partition without production area helpers", () => {
    const lShape: RoomCoverageRegion = {
      outer: [
        { x: 0, y: 0 }, { x: 3, y: 0 }, { x: 3, y: 1 },
        { x: 1, y: 1 }, { x: 1, y: 3 }, { x: 0, y: 3 },
      ],
      holes: [],
    };
    const lower = rect(0, 0, 3, 1);
    const upperLeft = rect(0, 1, 1, 3);
    const analyticTargetArea = signedShoelaceArea(lShape.outer);
    const analyticAssignedArea =
      signedShoelaceArea(lower.outer) + signedShoelaceArea(upperLeft.outer);

    expect(analyticTargetArea).toBe(5);
    expect(analyticAssignedArea).toBe(5);
    const result = validateRoomBoundaryCoverage(
      { regions: [lShape] },
      [
        { id: "lower", regions: [lower] },
        { id: "upper-left", regions: [upperLeft] },
      ],
      tolerance,
    );
    expect(result.valid).toBe(true);
    expect(result.targetArea).toBeCloseTo(analyticTargetArea, 10);
    expect(result.assignedUnionArea).toBeCloseTo(analyticAssignedArea, 10);
    expect(result.uncoveredArea).toBeCloseTo(0, 10);
    expect(result.outsideArea).toBeCloseTo(0, 10);
    expect(result.overlapArea).toBeCloseTo(0, 10);
  });
});


describe("independent concave room outside-area oracle", () => {
  const signedArea = (ring: readonly { x: number; y: number }[]): number => {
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

  it("distinguishes a concave-notch room assignment from uncovered and overlapping area", () => {
    const lShape: RoomCoverageRegion = {
      outer: [
        { x: 0, y: 0 }, { x: 3, y: 0 }, { x: 3, y: 1 },
        { x: 1, y: 1 }, { x: 1, y: 3 }, { x: 0, y: 3 },
      ],
      holes: [],
    };
    const lower = rect(0, 0, 3, 1);
    const upperLeft = rect(0, 1, 1, 3);
    // This region occupies the missing upper-right notch of the L-shaped target.
    const notch = rect(1, 1, 3, 2);

    const targetArea = signedArea(lShape.outer);
    const assignedArea =
      signedArea(lower.outer) +
      signedArea(upperLeft.outer) +
      signedArea(notch.outer);

    expect(targetArea).toBe(5);
    expect(assignedArea).toBe(7);

    const result = validateRoomBoundaryCoverage(
      { regions: [lShape] },
      [
        { id: "lower", regions: [lower] },
        { id: "upper-left", regions: [upperLeft] },
        { id: "outside-notch", regions: [notch] },
      ],
      tolerance,
    );

    expect(result.valid).toBe(false);
    expect(result.targetArea).toBeCloseTo(targetArea, 10);
    expect(result.assignedUnionArea).toBeCloseTo(assignedArea, 10);
    expect(result.uncoveredArea).toBeCloseTo(0, 10);
    expect(result.outsideArea).toBeCloseTo(2, 10);
    expect(result.overlapArea).toBeCloseTo(0, 10);
    expect(result.issues.map(issue => issue.code)).toContain("OUTSIDE_TARGET");
  });
});


describe("independent room boundary-contact oracle", () => {
  type Point = { x: number; y: number };
  const orient = (a: Point, b: Point, c: Point): number =>
    (b.x-a.x)*(c.y-a.y)-(b.y-a.y)*(c.x-a.x);
  const onSegment = (a: Point, b: Point, p: Point): boolean =>
    orient(a,b,p) === 0 &&
    p.x >= Math.min(a.x,b.x) && p.x <= Math.max(a.x,b.x) &&
    p.y >= Math.min(a.y,b.y) && p.y <= Math.max(a.y,b.y);
  const properCrossing = (a: Point,b: Point,c: Point,d: Point): boolean => {
    const abC=orient(a,b,c), abD=orient(a,b,d);
    const cdA=orient(c,d,a), cdB=orient(c,d,b);
    return ((abC>0 && abD<0)||(abC<0 && abD>0)) &&
      ((cdA>0 && cdB<0)||(cdA<0 && cdB>0));
  };

  it("distinguishes a shared positive-length partition edge from a crossing", () => {
    const lower = rect(0,0,3,1);
    const upperLeft = rect(0,1,1,3);
    const sharedA={x:0,y:1}, sharedB={x:1,y:1};
    expect(onSegment(sharedA,sharedB,{x:0.5,y:1})).toBe(true);
    // Collinear partial overlap is boundary contact, not a proper crossing.
    expect(properCrossing(
      {x:0,y:1},{x:1,y:1},{x:0.5,y:1},{x:1.5,y:1},
    )).toBe(false);

    const result=validateRoomBoundaryCoverage(
      {regions:[{
        outer:[{x:0,y:0},{x:3,y:0},{x:3,y:1},{x:1,y:1},{x:1,y:3},{x:0,y:3}],
        holes:[],
      }]},
      [
        {id:"lower",regions:[lower]},
        {id:"upper-left",regions:[upperLeft]},
      ],
      tolerance,
    );
    expect(result.valid).toBe(true);
    expect(result.overlapArea).toBeCloseTo(0,10);
    expect(result.uncoveredArea).toBeCloseTo(0,10);
    expect(result.outsideArea).toBeCloseTo(0,10);
  });

  it("classifies a true transverse edge crossing independently", () => {
    expect(properCrossing(
      {x:0,y:0},{x:2,y:2},{x:0,y:2},{x:2,y:0},
    )).toBe(true);
    expect(onSegment(
      {x:0,y:0},{x:2,y:0},{x:1,y:0},
    )).toBe(true);
  });
});
