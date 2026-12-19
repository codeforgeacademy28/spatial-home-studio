import { describe, expect, it } from "vitest";
import { validateRoomBoundaryCoverage, type RoomCoverageRegion } from "./room-coverage";

const tolerance = { linear: 1e-8, area: 1e-10 };
const signedArea = (ring: ReadonlyArray<Readonly<{ x: number; y: number }>>): number =>
  ring.reduce((sum, point, index) => {
    const next = ring[(index + 1) % ring.length];
    return sum + point.x * next.y - next.x * point.y;
  }, 0) / 2;
const translateRegion = (region: RoomCoverageRegion, offset: number): RoomCoverageRegion => ({
  outer: region.outer.map(point => ({ x: point.x + offset, y: point.y + offset })),
  holes: region.holes.map(ring => ring.map(point => ({ x: point.x + offset, y: point.y + offset }))),
});
const rect = (left: number, bottom: number, right: number, top: number): RoomCoverageRegion => ({
  outer: [
    { x: left, y: bottom }, { x: right, y: bottom },
    { x: right, y: top }, { x: left, y: top },
  ],
  holes: [],
});

// Independent exact-coordinate reference: decompose the rectangular annulus
// into four disjoint rectangles, then intersect each with the second room.
const intersectionArea = (
  a: { left: number; bottom: number; right: number; top: number },
  b: { left: number; bottom: number; right: number; top: number },
): number => Math.max(0, Math.min(a.right, b.right) - Math.max(a.left, b.left))
  * Math.max(0, Math.min(a.top, b.top) - Math.max(a.bottom, b.bottom));

describe("independent polygon-hole overlap oracle", () => {
  it("detects only the material portion of a room crossing a courtyard boundary", () => {
    const courtyard: RoomCoverageRegion = {
      outer: rect(0, 0, 10, 10).outer,
      holes: [[
        { x: 3, y: 3 }, { x: 3, y: 7 },
        { x: 7, y: 7 }, { x: 7, y: 3 },
      ]],
    };
    const crossingRoom = rect(2, 4, 4, 6);
    const clip = { left: 2, bottom: 4, right: 4, top: 6 };
    const annulusParts = [
      { left: 0, bottom: 0, right: 10, top: 3 },
      { left: 0, bottom: 7, right: 10, top: 10 },
      { left: 0, bottom: 3, right: 3, top: 7 },
      { left: 7, bottom: 3, right: 10, top: 7 },
    ];
    const expected = annulusParts.reduce((sum, part) => sum + intersectionArea(part, clip), 0);
    expect(expected).toBe(2);

    const result = validateRoomBoundaryCoverage(
      { regions: [rect(0, 0, 10, 10)] },
      [
        { id: "courtyard-ring", regions: [courtyard] },
        { id: "crossing-room", regions: [crossingRoom] },
      ],
      tolerance,
    );

    expect(result.valid).toBe(false);
    expect(result.overlapArea).toBeCloseTo(expected, 10);
    expect(result.issues.map(issue => issue.code)).toContain("ROOM_OVERLAP");
  });

  it("does not count material wholly inside a courtyard hole as overlap", () => {
    const courtyard: RoomCoverageRegion = {
      outer: rect(0, 0, 10, 10).outer,
      holes: [[
        { x: 3, y: 3 }, { x: 3, y: 7 },
        { x: 7, y: 7 }, { x: 7, y: 3 },
      ]],
    };
    const island = rect(4, 4, 6, 6);
    const result = validateRoomBoundaryCoverage(
      { regions: [courtyard, island] },
      [
        { id: "courtyard-ring", regions: [courtyard] },
        { id: "courtyard-island", regions: [island] },
      ],
      tolerance,
    );

    expect(result.valid).toBe(true);
    expect(result.targetArea).toBeCloseTo(88, 10);
    expect(result.assignedUnionArea).toBeCloseTo(88, 10);
    expect(result.overlapArea).toBeCloseTo(0, 10);
    expect(result.uncoveredArea).toBeCloseTo(0, 10);
    expect(result.outsideArea).toBeCloseTo(0, 10);
  });
  it("preserves a triangular courtyard void and a separately assigned island under cyclic ring-start rotation", () => {
    const triangularHole = [
      { x: 2, y: 2 }, { x: 2, y: 8 }, { x: 8, y: 2 },
    ];
    const courtyard: RoomCoverageRegion = {
      outer: rect(0, 0, 10, 10).outer,
      holes: [triangularHole],
    };
    const island: RoomCoverageRegion = {
      // Counter-clockwise material island, matching the validator input contract.
      outer: [
        { x: 3, y: 3 }, { x: 4, y: 3 }, { x: 3, y: 4 },
      ],
      holes: [],
    };
    const rotatedCourtyard: RoomCoverageRegion = {
      outer: [...courtyard.outer.slice(1), courtyard.outer[0]],
      holes: [[...triangularHole.slice(1), triangularHole[0]]],
    };
    const rotatedIsland: RoomCoverageRegion = {
      outer: [...island.outer.slice(1), island.outer[0]],
      holes: [],
    };
    expect(signedArea(courtyard.outer)).toBeGreaterThan(0);
    expect(signedArea(triangularHole)).toBeLessThan(0);
    expect(signedArea(island.outer)).toBeGreaterThan(0);

    // Triangle hole area = 18; the nested triangular island area = 0.5.
    // The explicit target therefore contains 100 - 18 + 0.5 = 82.5.
    for (const [targetCourtyard, targetIsland, roomCourtyard, roomIsland] of [
      [courtyard, island, courtyard, island],
      [rotatedCourtyard, rotatedIsland, rotatedCourtyard, rotatedIsland],
    ]) {
      const result = validateRoomBoundaryCoverage(
        { regions: [targetCourtyard, targetIsland] },
        [
          { id: "triangular-courtyard", regions: [roomCourtyard] },
          { id: "triangular-island", regions: [roomIsland] },
        ],
        tolerance,
      );

      expect(result.valid).toBe(true);
      expect(result.targetArea).toBeCloseTo(82.5, 10);
      expect(result.assignedUnionArea).toBeCloseTo(82.5, 10);
      expect(result.overlapArea).toBeCloseTo(0, 10);
      expect(result.uncoveredArea).toBeCloseTo(0, 10);
      expect(result.outsideArea).toBeCloseTo(0, 10);
    }

    // Translation must not change the 82.5-unit material set at large world coordinates.
    const offset = 1e9;
    const translatedCourtyard = translateRegion(courtyard, offset);
    const translatedIsland = translateRegion(island, offset);
    const translatedResult = validateRoomBoundaryCoverage(
      { regions: [translatedCourtyard, translatedIsland] },
      [
        { id: "triangular-courtyard", regions: [translatedCourtyard] },
        { id: "triangular-island", regions: [translatedIsland] },
      ],
      tolerance,
    );
    expect(translatedResult.valid).toBe(true);
    expect(translatedResult.targetArea).toBeCloseTo(82.5, 8);
    expect(translatedResult.assignedUnionArea).toBeCloseTo(82.5, 8);
    expect(translatedResult.overlapArea).toBeCloseTo(0, 8);
    expect(translatedResult.uncoveredArea).toBeCloseTo(0, 8);
    expect(translatedResult.outsideArea).toBeCloseTo(0, 8);
  });

});


describe("multi-region room coverage with courtyard islands", () => {
  it("counts disjoint regions once while preserving a separately assigned courtyard island", () => {
    const courtyard: RoomCoverageRegion = {
      outer: rect(0, 0, 10, 10).outer,
      holes: [[
        { x: 3, y: 3 }, { x: 3, y: 7 },
        { x: 7, y: 7 }, { x: 7, y: 3 },
      ]],
    };
    const island = rect(4, 4, 6, 6);
    const annex = rect(12, 0, 15, 2);
    const target = { regions: [courtyard, island, annex] };
    const rooms = [
      { id: "living", regions: [courtyard, annex] },
      { id: "courtyard-island", regions: [island] },
    ];

    for (const [orderedTarget, orderedRooms] of [
      [target, rooms],
      [{ regions: [annex, island, courtyard] }, [
        { id: "courtyard-island", regions: [island] },
        { id: "living", regions: [annex, courtyard] },
      ]],
    ] as const) {
      const result = validateRoomBoundaryCoverage(orderedTarget, orderedRooms, tolerance);
      // 100 outer - 16 courtyard + 4 island + 6 disjoint annex = 94.
      expect(result.valid).toBe(true);
      expect(result.targetArea).toBeCloseTo(94, 10);
      expect(result.assignedUnionArea).toBeCloseTo(94, 10);
      expect(result.overlapArea).toBeCloseTo(0, 10);
      expect(result.uncoveredArea).toBeCloseTo(0, 10);
      expect(result.outsideArea).toBeCloseTo(0, 10);
    }
  });

  it("measures a room portion inside a non-orthogonal triangular courtyard void", () => {
    const triangularCourtyard: RoomCoverageRegion = {
      outer: rect(0, 0, 10, 10).outer,
      // Clockwise right triangle: x >= 2, y >= 2, x + y <= 10.
      holes: [[
        { x: 2, y: 2 }, { x: 2, y: 8 }, { x: 8, y: 2 },
      ]],
    };
    const crossingRoom = rect(6, 1, 9, 4);

    // Independent analytic reference: the room/hole intersection is the
    // triangle under y = 10 - x for 6 <= x <= 8:
    // integral(6..8, 10 - x - 2) dx = 2 square units.
    const holeOverlap = ((8 - 6) * (8 - 2)) / 2;
    expect(holeOverlap).toBe(6);
    const expectedOutside = 2;

    const result = validateRoomBoundaryCoverage(
      { regions: [triangularCourtyard] },
      [{ id: "crossing-room", regions: [crossingRoom] }],
      tolerance,
    );

    // The triangular hole intersects the room in a 2-unit right triangle;
    // that portion is outside the usable floor material, not room overlap.
    expect(result.valid).toBe(false);
    expect(result.outsideArea).toBeCloseTo(expectedOutside, 10);
    expect(result.overlapArea).toBeCloseTo(0, 10);
    expect(result.targetArea).toBeCloseTo(82, 10);
    expect(result.assignedUnionArea).toBeCloseTo(9, 10);
  });

});
