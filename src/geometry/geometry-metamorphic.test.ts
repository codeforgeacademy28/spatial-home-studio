import { describe, expect, it } from "vitest";
import { validateRoomBoundaryCoverage, type RoomCoverageRegion } from "./room-coverage";
import { queryWallRegionCollision, validateWallRegionCollection } from "./wall-region-collision";
import { buildWallNetwork, type WallBaseline } from "./wall-network";
import { buildWallOffsetPanels } from "./wall-offsets";
import { unionWallOffsetPanels } from "./wall-regions";

const localTolerance = { linear: 1e-8, area: 1e-10 };
const projectedTolerance = { linear: 1e-6, area: 1e-6 };
const offset = { x: 1_000_000_000, y: -1_000_000_000 };

function baseline(id: string, ax: number, ay: number, bx: number, by: number): WallBaseline {
  return { id, a: { x: ax, y: ay }, b: { x: bx, y: by } };
}

function translateWalls(walls: readonly WallBaseline[], dx: number, dy: number): WallBaseline[] {
  return walls.map(wall => ({
    id: wall.id,
    a: { x: wall.a.x + dx, y: wall.a.y + dy },
    b: { x: wall.b.x + dx, y: wall.b.y + dy },
  }));
}

function buildRegions(walls: readonly WallBaseline[], tolerance = localTolerance) {
  const network = buildWallNetwork(walls, tolerance);
  const thicknesses = walls.map(wall => ({ id: wall.id, thickness: 0.2 }));
  const panels = buildWallOffsetPanels(network, thicknesses).panels;
  const result = unionWallOffsetPanels(panels, tolerance);
  validateWallRegionCollection(result.regions, tolerance);
  return result;
}

function pointSignature(points: readonly { x: number; y: number }[], dx = 0, dy = 0): string[] {
  return points.map(point =>
    (point.x - dx).toFixed(5) + "," + (point.y - dy).toFixed(5),
  ).sort();
}

function rectangle(left: number, bottom: number, right: number, top: number): RoomCoverageRegion {
  return {
    outer: [
      { x: left, y: bottom }, { x: right, y: bottom },
      { x: right, y: top }, { x: left, y: top },
    ],
    holes: [],
  };
}

function translateRegion(region: RoomCoverageRegion, dx: number, dy: number): RoomCoverageRegion {
  const translateRing = (ring: readonly { x: number; y: number }[]) =>
    ring.map(point => ({ x: point.x + dx, y: point.y + dy }));
  return { outer: translateRing(region.outer), holes: region.holes.map(translateRing) };
}

function rotateRing<T>(ring: readonly T[], amount: number): T[] {
  const index = amount % ring.length;
  return [...ring.slice(index), ...ring.slice(0, index)];
}

function rotateRegion(region: RoomCoverageRegion, amount: number): RoomCoverageRegion {
  return {
    outer: rotateRing(region.outer, amount),
    holes: region.holes.map((hole, index) => rotateRing(hole, amount + index + 1)),
  };
}

function seeded(seed: number): () => number {
  let state = seed >>> 0;
  return () => {
    state = (Math.imul(state, 1_664_525) + 1_013_904_223) >>> 0;
    return state / 0x1_0000_0000;
  };
}

describe("joined-wall polygon union metamorphic regressions", () => {
  const fixtures = [
    { name: "L junction", walls: [baseline("east", 0, 0, 4, 0), baseline("north", 4, 0, 4, 3)] },
    { name: "T junction", walls: [baseline("top", -2, 0, 2, 0), baseline("stem", 0, -2, 0, 0)] },
    { name: "four-way cross", walls: [baseline("horizontal", -2, 0, 2, 0), baseline("vertical", 0, -2, 0, 2)] },
    { name: "courtyard loop", walls: [
      baseline("south", 0, 0, 10, 0), baseline("east", 10, 0, 10, 8),
      baseline("north", 10, 8, 0, 8), baseline("west", 0, 8, 0, 0),
    ] },
    { name: "disconnected wall runs", walls: [
      baseline("west-run", 0, 0, 2, 0), baseline("east-run", 5, 0, 7, 0),
    ] },
  ];

  it.each(fixtures)("preserves $name regions after a large world-coordinate translation", fixture => {
    const before = JSON.stringify(fixture.walls);
    const local = buildRegions(fixture.walls);
    const translated = buildRegions(translateWalls(fixture.walls, offset.x, offset.y), projectedTolerance);
    expect(JSON.stringify(fixture.walls)).toBe(before);
    expect(translated.regions).toHaveLength(local.regions.length);
    expect(translated.sourcePanelCount).toBe(local.sourcePanelCount);
    for (let index = 0; index < local.regions.length; index += 1) {
      const expected = local.regions[index];
      const actual = translated.regions[index];
      expect(actual.id).toBe(expected.id);
      expect(actual.sourceEdgeIds).toEqual(expected.sourceEdgeIds);
      expect(actual.sourceWallIds).toEqual(expected.sourceWallIds);
      expect(actual.holes).toHaveLength(expected.holes.length);
      expect(actual.area).toBeCloseTo(expected.area, 4);
      expect(pointSignature(actual.outer, offset.x, offset.y)).toEqual(pointSignature(expected.outer));
      for (let hole = 0; hole < expected.holes.length; hole += 1) {
        expect(pointSignature(actual.holes[hole], offset.x, offset.y)).toEqual(pointSignature(expected.holes[hole]));
      }
    }
  });

  it.each(fixtures)("preserves $name region geometry when wall order and endpoint direction are reversed", fixture => {
    const expected = buildRegions(fixture.walls);
    const reversedWalls = [...fixture.walls].reverse().map(wall => ({
      id: wall.id, a: wall.b, b: wall.a,
    }));
    const actual = buildRegions(reversedWalls);
    expect(actual.regions).toHaveLength(expected.regions.length);
    for (let index = 0; index < expected.regions.length; index += 1) {
      expect(actual.regions[index].id).toBe(expected.regions[index].id);
      expect(actual.regions[index].sourceWallIds).toEqual(expected.regions[index].sourceWallIds);
      expect(actual.regions[index].area).toBeCloseTo(expected.regions[index].area, 8);
      expect(pointSignature(actual.regions[index].outer)).toEqual(pointSignature(expected.regions[index].outer));
      expect(actual.regions[index].holes).toHaveLength(expected.regions[index].holes.length);
    }
  });
  it("preserves joined-wall collision classification and clearance after translation", () => {
    const walls = fixtures[2].walls;
    const local = buildRegions(walls).regions;
    const translated = buildRegions(translateWalls(walls, offset.x, offset.y), projectedTolerance).regions;
    const localHit = queryWallRegionCollision({
      start: { x: -1, y: 0.05 }, end: { x: 1, y: 0.05 }, radius: 0.02,
    }, local, localTolerance);
    const translatedHit = queryWallRegionCollision({
      start: { x: offset.x - 1, y: offset.y + 0.05 },
      end: { x: offset.x + 1, y: offset.y + 0.05 }, radius: 0.02,
    }, translated, projectedTolerance);
    expect(translatedHit.collides).toBe(localHit.collides);
    expect(translatedHit.collidingRegionIds).toEqual(localHit.collidingRegionIds);
    expect(translatedHit.minimumBoundaryDistance).toBeCloseTo(localHit.minimumBoundaryDistance, 4);

    const localClear = queryWallRegionCollision({
      start: { x: 1, y: 1 }, end: { x: 1, y: 2 }, radius: 0.05,
    }, local, localTolerance);
    const translatedClear = queryWallRegionCollision({
      start: { x: offset.x + 1, y: offset.y + 1 },
      end: { x: offset.x + 1, y: offset.y + 2 }, radius: 0.05,
    }, translated, projectedTolerance);
    expect(translatedClear.collides).toBe(localClear.collides);
    expect(translatedClear.collidingRegionIds).toEqual(localClear.collidingRegionIds);
    expect(translatedClear.minimumBoundaryDistance).toBeCloseTo(localClear.minimumBoundaryDistance, 4);
  });
});

describe("room coverage multi-region metamorphic regressions", () => {
  it("preserves a disjoint room, courtyard hole and nested island under translation and ring rotation", () => {
    const donut: RoomCoverageRegion = {
      outer: [
        { x: 0, y: 0 }, { x: 12, y: 0 },
        { x: 12, y: 9 }, { x: 0, y: 9 },
      ],
      holes: [[{ x: 4, y: 3 }, { x: 4, y: 6 }, { x: 8, y: 6 }, { x: 8, y: 3 }]],
    };
    const island = rectangle(5, 4, 7, 5);
    const target = { regions: [donut, island] };
    const spaces = [
      { id: "east-west", regions: [rectangle(0, 0, 4, 9), rectangle(8, 0, 12, 9)] },
      { id: "south", regions: [rectangle(4, 0, 8, 3)] },
      { id: "north", regions: [rectangle(4, 6, 8, 9)] },
      { id: "island", regions: [island] },
    ];
    const local = validateRoomBoundaryCoverage(target, spaces, localTolerance);
    const shiftedTarget = { regions: [
      translateRegion(rotateRegion(island, 2), offset.x, offset.y),
      translateRegion(rotateRegion(donut, 1), offset.x, offset.y),
    ] };
    const shiftedSpaces = [...spaces].reverse().map(space => ({
      ...space,
      regions: [...space.regions].reverse().map(region =>
        translateRegion(rotateRegion(region, 2), offset.x, offset.y)),
    }));
    const translated = validateRoomBoundaryCoverage(shiftedTarget, shiftedSpaces, projectedTolerance);
    expect(local.valid).toBe(true);
    expect(translated.valid).toBe(true);
    expect(local.targetArea).toBeCloseTo(98, 8);
    expect(translated.targetArea).toBeCloseTo(local.targetArea, 6);
    expect(translated.assignedUnionArea).toBeCloseTo(local.assignedUnionArea, 6);
    expect(translated.uncoveredArea).toBeCloseTo(0, 6);
    expect(translated.outsideArea).toBeCloseTo(0, 6);
    expect(translated.overlapArea).toBeCloseTo(0, 6);
  });

  it("keeps seeded rectangular floor partitions covered after translation and room-order reversal", () => {
    for (let seed = 1; seed <= 12; seed += 1) {
      const random = seeded(0x51a7c0de ^ seed);
      const xCuts = [0, 4 + random() * 3, 12 + random() * 3, 20];
      const yCuts = [0, 4 + random() * 3, 12 + random() * 3, 20];
      const spaces: { id: string; regions: RoomCoverageRegion[] }[] = [];
      for (let row = 0; row < 3; row += 1) {
        for (let column = 0; column < 3; column += 1) {
          spaces.push({
            id: "room-" + row + "-" + column,
            regions: [rectangle(xCuts[column], yCuts[row], xCuts[column + 1], yCuts[row + 1])],
          });
        }
      }
      const target = { regions: [rectangle(0, 0, 20, 20)] };
      const local = validateRoomBoundaryCoverage(target, spaces, localTolerance);
      const translated = validateRoomBoundaryCoverage(
        { regions: target.regions.map(region => translateRegion(region, offset.x, offset.y)) },
        [...spaces].reverse().map(space => ({
          ...space,
          regions: space.regions.map(region => translateRegion(region, offset.x, offset.y)),
        })),
        projectedTolerance,
      );
      expect(local.valid, "seed " + seed + " local").toBe(true);
      expect(translated.valid, "seed " + seed + " translated").toBe(true);
      expect(translated.targetArea).toBeCloseTo(400, 5);
      expect(translated.uncoveredArea).toBeCloseTo(0, 5);
      expect(translated.outsideArea).toBeCloseTo(0, 5);
      expect(translated.overlapArea).toBeCloseTo(0, 5);
    }
  });
});
