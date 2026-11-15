import { describe, expect, it } from "vitest";
import type { RoofSurface } from "../domain/building";
import { buildRoofSolidCollisionModel, queryRoofSolidCylinderCollision } from "./roof-solid-collision";

const tolerance = { linear: 1e-8, area: 1e-10 };
const flatRoof: RoofSurface = {
  id: "roof-flat", levelId: "ground", name: "Flat test roof",
  regions: [{ outer: [[0, 0], [4, 0], [4, 4], [0, 4]], holes: [] }],
  origin: [0, 0], elevationOffset: 3, slopeX: 0, slopeZ: 0, thickness: 0.2,
};
function sweep(start: readonly [number, number], end: readonly [number, number] = start, footElevation = 2, height = 1.6, radius = 0.2) {
  return {
    start: { plan: { x: start[0], y: start[1] }, footElevation },
    end: { plan: { x: end[0], y: end[1] }, footElevation },
    radius, height,
  };
}

describe("deterministic sloped roof solid collision", () => {
  it("triangulates courtyard holes without filling the void", () => {
    const roof = { ...flatRoof, regions: [{
      outer: [[0, 0], [6, 0], [6, 6], [0, 6]] as const,
      holes: [[[2, 2], [2, 4], [4, 4], [4, 2]] as const],
    }] };
    const model = buildRoofSolidCollisionModel(roof, 0, tolerance);
    expect(model.topology.triangleCount).toBeGreaterThan(0);
    expect(model.topology.planAreaM2).toBeCloseTo(32, 8);
    expect(queryRoofSolidCylinderCollision(sweep([3, 3]), model, tolerance).collides).toBe(false);
    expect(queryRoofSolidCylinderCollision(sweep([1.9, 3]), model, tolerance).collides).toBe(true);
  });

  it("blocks a continuous horizontal sweep through a roof when both endpoint poses are clear", () => {
    const model = buildRoofSolidCollisionModel(flatRoof, 0, tolerance);
    const crossing = queryRoofSolidCylinderCollision({
      start: { plan: { x: -1, y: 2 }, footElevation: 2 },
      end: { plan: { x: 5, y: 2 }, footElevation: 2 },
      radius: 0.2, height: 1.6,
    }, model, tolerance);
    expect(queryRoofSolidCylinderCollision(sweep([-1, 2]), model, tolerance).collides).toBe(false);
    expect(queryRoofSolidCylinderCollision(sweep([5, 2]), model, tolerance).collides).toBe(false);
    expect(crossing.collides).toBe(true);
  });

  it("allows a body fully below the underside or above the top plane", () => {
    const model = buildRoofSolidCollisionModel(flatRoof, 0, tolerance);
    expect(queryRoofSolidCylinderCollision(sweep([2, 2], [2, 2], 1.0), model, tolerance).collides).toBe(false);
    expect(queryRoofSolidCylinderCollision(sweep([2, 2], [2, 2], 3.1), model, tolerance).collides).toBe(false);
    expect(queryRoofSolidCylinderCollision(sweep([2, 2], [2, 2], 1.2), model, tolerance).collides).toBe(false);
  });

  it("applies the contact margin once and blocks measurable roof penetration", () => {
    const model = buildRoofSolidCollisionModel(flatRoof, 0, tolerance);
    expect(queryRoofSolidCylinderCollision(sweep([2, 2], [2, 2], 1.1999), model, tolerance).collides).toBe(false);
    expect(queryRoofSolidCylinderCollision(sweep([2, 2], [2, 2], 1.2001), model, tolerance).collides).toBe(true);
  });

  it("keeps roof contact classification stable after a large plan translation", () => {
    const offset = 1_000_000;
    const shiftedRoof: RoofSurface = {
      ...flatRoof,
      origin: [offset, offset],
      regions: flatRoof.regions.map(region => ({
        outer: region.outer.map(([x, z]) => [x + offset, z + offset] as const),
        holes: region.holes.map(hole => hole.map(([x, z]) => [x + offset, z + offset] as const)),
      })),
    };
    const model = buildRoofSolidCollisionModel(shiftedRoof, 0, tolerance);
    expect(queryRoofSolidCylinderCollision(
      sweep([offset + 2, offset + 2], [offset + 2, offset + 2], 1.2),
      model,
      tolerance,
    ).collides).toBe(false);
  });

  it("blocks a continuous vertical sweep through a horizontal roof prism", () => {
    const model = buildRoofSolidCollisionModel(flatRoof, 0, tolerance);
    const result = queryRoofSolidCylinderCollision({
      start: { plan: { x: 2, y: 2 }, footElevation: 1 },
      end: { plan: { x: 2, y: 2 }, footElevation: 3.2 },
      radius: 0.2, height: 1.6,
    }, model, tolerance);
    expect(result.collides).toBe(true);
  });

  it("uses the actual sloped top and normal-offset underside geometry", () => {
    const roof: RoofSurface = { ...flatRoof, id: "roof-slope", slopeX: 0.5, slopeZ: -0.2, thickness: 0.25 };
    const model = buildRoofSolidCollisionModel(roof, 0, tolerance);
    expect(queryRoofSolidCylinderCollision(sweep([2, 2], [2, 2], 3), model, tolerance).collides).toBe(true);
    expect(model.topology.triangleCount).toBe(2);
  });

  it("keeps disjoint roof regions separate and rejects positive-area overlap", () => {
    const disjoint: RoofSurface = { ...flatRoof, regions: [
      { outer: [[0, 0], [2, 0], [2, 2], [0, 2]], holes: [] },
      { outer: [[4, 0], [6, 0], [6, 2], [4, 2]], holes: [] },
    ] };
    const model = buildRoofSolidCollisionModel(disjoint, 0, tolerance);
    expect(queryRoofSolidCylinderCollision(sweep([3, 1]), model, tolerance).collides).toBe(false);
    expect(queryRoofSolidCylinderCollision(sweep([1, 1]), model, tolerance).collides).toBe(true);
    const overlapping: RoofSurface = { ...disjoint, regions: [
      disjoint.regions[0],
      { outer: [[1, 0], [3, 0], [3, 2], [1, 2]] as const, holes: [] },
    ] };
    expect(() => buildRoofSolidCollisionModel(overlapping, 0, tolerance)).toThrow(/overlap/i);
  });

  it("rejects malformed or boundary-touching hole topology", () => {
    const invalid = { ...flatRoof, regions: [{
      outer: [[0, 0], [4, 0], [4, 4], [0, 4]],
      holes: [[[0, 1], [1, 1], [1, 2], [0, 2]]],
    }] } as RoofSurface;
    expect(() => buildRoofSolidCollisionModel(invalid, 0, tolerance)).toThrow();
  });
});
