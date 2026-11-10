import { describe, expect, it } from "vitest";
import type { HostedOpening, WallElement } from "../domain/schema";
import { buildWallNetwork, type WallBaseline } from "./wall-network";
import { buildWallOffsetPanels } from "./wall-offsets";
import { unionWallOffsetPanels } from "./wall-regions";
import { buildWallOpeningVolume } from "./wall-opening-volume";
import { stitchWallOpeningVolume, validateWallBoundaryShell } from "./wall-volume-shell";

const tolerance = { linear: 1e-8, area: 1e-10 };

interface Fixture {
  walls: WallElement[];
  baselines: WallBaseline[];
  openings: HostedOpening[];
  baseElevation: number;
  topElevation: number;
  expectedBaseVolume: number;
  expectedRemovedVolume: number;
}

function seededRandom(seed: number): () => number {
  let state = seed >>> 0;
  return () => {
    state = (Math.imul(state, 1664525) + 1013904223) >>> 0;
    return state / 0x1_0000_0000;
  };
}

/** Disjoint wall runs make the exact analytic volume independently calculable. */
function makeFixture(seed: number, translateX = 0, translateY = 0): Fixture {
  const random = seededRandom(seed);
  const walls: WallElement[] = [];
  const baselines: WallBaseline[] = [];
  const openings: HostedOpening[] = [];

  for (let index = 0; index < 3; index += 1) {
    const id = `wall-${index + 1}`;
    const length = 3.5 + random() * 2.5;
    const thickness = 0.12 + random() * 0.06;
    const height = 2.7 + random() * 0.6;
    const startX = random() * 5;
    const y = index * 2.5;
    const start: [number, number] = [startX + translateX, y + translateY];
    const end: [number, number] = [startX + length + translateX, y + translateY];
    const baseElevation = index === 0 ? undefined
      : index === 1 ? 0.25 + random() * 0.25
        : 0.7 + random() * 0.3;

    const wall: WallElement = {
      id,
      storeyId: "ground",
      start,
      end,
      thickness,
      height,
      ...(baseElevation === undefined ? {} : { baseElevation }),
    };
    walls.push(wall);
    baselines.push({
      id,
      a: { x: start[0], y: start[1] },
      b: { x: end[0], y: end[1] },
    });

    const width = 0.35 + random() * 0.45;
    const sillHeight = index === 0 ? 0 : 0.35 + random() * 0.35;
    const openingHeight = index === 0 ? 2.1 : 0.85 + random() * 0.25;
    openings.push({
      id: `opening-${index + 1}`,
      kind: index === 0 ? "door" : "window",
      hostWallId: id,
      offset: (length - width) / 2,
      width,
      sillHeight,
      height: openingHeight,
    });
  }

  const baseElevation = Math.min(...walls.map(wall => wall.baseElevation ?? 0));
  const topElevation = Math.max(...walls.map(wall =>
    (wall.baseElevation ?? 0) + wall.height,
  ));
  const expectedBaseVolume = walls.reduce((sum, wall) => {
    const length = Math.hypot(wall.end[0] - wall.start[0], wall.end[1] - wall.start[1]);
    return sum + length * wall.thickness * wall.height;
  }, 0);
  const expectedRemovedVolume = openings.reduce((sum, opening) => {
    const wall = walls.find(candidate => candidate.id === opening.hostWallId)!;
    return sum + opening.width * wall.thickness * opening.height;
  }, 0);

  return {
    walls,
    baselines,
    openings,
    baseElevation,
    topElevation,
    expectedBaseVolume,
    expectedRemovedVolume,
  };
}

function calculate(fixture: Fixture, reverseInputs = false) {
  const walls = reverseInputs ? [...fixture.walls].reverse() : fixture.walls;
  const baselines = reverseInputs ? [...fixture.baselines].reverse() : fixture.baselines;
  const openings = reverseInputs ? [...fixture.openings].reverse() : fixture.openings;
  const network = buildWallNetwork(baselines, tolerance);
  const offsets = buildWallOffsetPanels(network, walls);
  const regions = unionWallOffsetPanels(offsets.panels, tolerance);
  const volume = buildWallOpeningVolume(
    reverseInputs ? { ...regions, regions: [...regions.regions].reverse() } : regions,
    walls,
    openings,
    fixture.baseElevation,
    fixture.topElevation,
    tolerance,
    reverseInputs ? [...offsets.panels].reverse() : offsets.panels,
  );
  const shell = stitchWallOpeningVolume(volume, tolerance);
  const validation = validateWallBoundaryShell(shell.faces);
  return { volume, shell, validation };
}

describe("wall volume seeded metamorphic invariants", () => {
  it("preserves analytic volume, closed-shell topology and input-order determinism across seeded layouts", () => {
    // Fixed seeds make every failure reproducible without adding a property-test dependency.
    for (let seed = 1; seed <= 12; seed += 1) {
      const fixture = makeFixture(seed);
      const normal = calculate(fixture);
      const reversed = calculate(fixture, true);
      const translated = calculate(makeFixture(seed, 16, -8));

      expect(normal.volume.baseVolume, `seed ${seed}: base volume`)
        .toBeCloseTo(fixture.expectedBaseVolume, 6);
      expect(normal.volume.removedVolume, `seed ${seed}: removed volume`)
        .toBeCloseTo(fixture.expectedRemovedVolume, 6);
      expect(normal.volume.remainingVolume, `seed ${seed}: remaining volume`)
        .toBeCloseTo(fixture.expectedBaseVolume - fixture.expectedRemovedVolume, 6);
      expect(normal.shell.volume, `seed ${seed}: stitched shell volume`)
        .toBeCloseTo(normal.volume.remainingVolume, 8);
      expect(normal.validation.edgeCount, `seed ${seed}: edge count`)
        .toBe(normal.shell.edgeCount);
      expect(normal.validation.vertexCount, `seed ${seed}: vertex count`)
        .toBeGreaterThan(0);

      for (let index = 0; index < normal.volume.layers.length; index += 1) {
        const layer = normal.volume.layers[index];
        expect(layer.topElevation, `seed ${seed}: positive layer height`)
          .toBeGreaterThan(layer.baseElevation);
        if (index > 0) {
          expect(layer.baseElevation, `seed ${seed}: contiguous layer ${index}`)
            .toBeCloseTo(normal.volume.layers[index - 1].topElevation, 8);
        }
      }

      expect(JSON.stringify(reversed.shell), `seed ${seed}: input permutation`)
        .toBe(JSON.stringify(normal.shell));
      expect(translated.volume.baseVolume, `seed ${seed}: translated base volume`)
        .toBeCloseTo(normal.volume.baseVolume, 6);
      expect(translated.volume.removedVolume, `seed ${seed}: translated removed volume`)
        .toBeCloseTo(normal.volume.removedVolume, 6);
      expect(translated.volume.remainingVolume, `seed ${seed}: translated remaining volume`)
        .toBeCloseTo(normal.volume.remainingVolume, 6);
      expect(translated.shell.edgeCount, `seed ${seed}: translated edge count`)
        .toBe(normal.shell.edgeCount);
      expect(translated.validation.vertexCount, `seed ${seed}: translated vertex count`)
        .toBe(normal.validation.vertexCount);
    }
  });
});
