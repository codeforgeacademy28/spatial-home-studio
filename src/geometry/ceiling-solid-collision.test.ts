import { describe, expect, it } from "vitest";
import type { CeilingSurface } from "../domain/building";
import {
  buildCeilingSolidCollisionModel,
  queryCeilingSolidCylinderCollision,
} from "./ceiling-solid-collision";

const tolerance = { linear: 1e-8, area: 1e-10 };
const ceiling: CeilingSurface = {
  id: "ceiling-flat",
  levelId: "ground",
  name: "Flat ceiling",
  regions: [{ outer: [[0, 0], [4, 0], [4, 4], [0, 4]], holes: [] }],
  elevationOffset: 2.5,
  thickness: 0.15,
};

function sweep(
  start: readonly [number, number],
  end: readonly [number, number] = start,
  footElevation = 0.9,
  endFootElevation = footElevation,
  height = 1.6,
  radius = 0.2,
) {
  return {
    start: { plan: { x: start[0], y: start[1] }, footElevation },
    end: { plan: { x: end[0], y: end[1] }, footElevation: endFootElevation },
    radius,
    height,
  };
}

describe("parametric horizontal ceiling solid collision", () => {
  it("treats elevationOffset as the soffit and extends thickness upward", () => {
    const model = buildCeilingSolidCollisionModel(ceiling, 0, tolerance);
    expect(model.ceilingId).toBe(ceiling.id);
    expect(model.topology.planAreaM2).toBeCloseTo(16, 8);
    expect(model.topology.triangleCount).toBe(2);
    // Body top exactly touches the 2.5 m soffit.
    expect(queryCeilingSolidCylinderCollision(sweep([2, 2]), model, tolerance).collides).toBe(false);
    // A 0.1 m penetration above the soffit is blocked.
    expect(queryCeilingSolidCylinderCollision(sweep([2, 2], [2, 2], 1.0), model, tolerance).collides).toBe(true);
  });

  it("preserves courtyard voids and disconnected ceiling regions", () => {
    const model = buildCeilingSolidCollisionModel({
      ...ceiling,
      regions: [
        {
          outer: [[0, 0], [6, 0], [6, 6], [0, 6]],
          holes: [[[2, 2], [2, 4], [4, 4], [4, 2]]],
        },
        { outer: [[8, 0], [10, 0], [10, 2], [8, 2]], holes: [] },
      ],
    }, 0, tolerance);
    expect(model.topology.planAreaM2).toBeCloseTo(36, 8);
    expect(queryCeilingSolidCylinderCollision(sweep([3, 3]), model, tolerance).collides).toBe(false);
    expect(queryCeilingSolidCylinderCollision(sweep([1, 3], [1, 3], 1.0), model, tolerance).collides).toBe(true);
    // Penetrate the soffit by 0.1 m; exact contact is intentionally non-colliding.
    expect(queryCeilingSolidCylinderCollision(sweep([9, 1], [9, 1], 1.0), model, tolerance).collides).toBe(true);
    expect(queryCeilingSolidCylinderCollision(sweep([7, 1]), model, tolerance).collides).toBe(false);
  });

  it("subtracts rotated rectangular service openings from both collision and material area", () => {
    const opening = {
      id: "ceiling-opening-1",
      name: "Duct penetration",
      center: [2, 2] as const,
      width: 0.8,
      depth: 0.8,
      rotationRad: Math.PI / 4,
    };
    const model = buildCeilingSolidCollisionModel({ ...ceiling, openings: [opening] }, 0, tolerance);
    expect(model.topology.planAreaM2).toBeCloseTo(16 - 0.64, 7);
    expect(queryCeilingSolidCylinderCollision(sweep([2, 2], [2, 2], 1.0), model, tolerance).collides).toBe(false);
    expect(queryCeilingSolidCylinderCollision(sweep([1, 1], [1, 1], 1.0), model, tolerance).collides).toBe(true);
  });

  it("rejects openings outside material, overlapping openings and invalid dimensions", () => {
    const opening = {
      id: "opening-a", name: "A", center: [1, 1] as const,
      width: 0.6, depth: 0.6, rotationRad: 0,
    };
    expect(() => buildCeilingSolidCollisionModel({
      ...ceiling,
      openings: [{ ...opening, center: [5, 5] }],
    }, 0, tolerance)).toThrow(/contained/i);
    expect(() => buildCeilingSolidCollisionModel({
      ...ceiling,
      openings: [opening, { ...opening, id: "opening-b", center: [1.1, 1.1] }],
    }, 0, tolerance)).toThrow(/overlap/i);
    expect(() => buildCeilingSolidCollisionModel({
      ...ceiling,
      openings: [{ ...opening, width: 0 }],
    }, 0, tolerance)).toThrow(/invalid/i);
  });

  it("blocks continuous vertical movement through a ceiling even when the lower pose is clear", () => {
    const model = buildCeilingSolidCollisionModel(ceiling, 0, tolerance);
    const result = queryCeilingSolidCylinderCollision(
      sweep([2, 2], [2, 2], 0.2, 1.2),
      model,
      tolerance,
    );
    expect(result.collides).toBe(true);
  });

  it("blocks a continuous horizontal sweep under the ceiling", () => {
    const model = buildCeilingSolidCollisionModel(ceiling, 0, tolerance);
    const result = queryCeilingSolidCylinderCollision(
      sweep([-1, 2], [5, 2], 1.0),
      model,
      tolerance,
    );
    expect(result.collides).toBe(true);
  });

  it("rejects malformed parameters and overlapping regions", () => {
    expect(() => buildCeilingSolidCollisionModel({ ...ceiling, thickness: 0 }, 0, tolerance)).toThrow(/invalid/i);
    expect(() => buildCeilingSolidCollisionModel({ ...ceiling, elevationOffset: Number.NaN }, 0, tolerance)).toThrow(/invalid/i);
    expect(() => buildCeilingSolidCollisionModel({
      ...ceiling,
      regions: [
        { outer: [[0, 0], [3, 0], [3, 3], [0, 3]], holes: [] },
        { outer: [[2, 2], [4, 2], [4, 4], [2, 4]], holes: [] },
      ],
    }, 0, tolerance)).toThrow(/overlap/i);
  });
});
