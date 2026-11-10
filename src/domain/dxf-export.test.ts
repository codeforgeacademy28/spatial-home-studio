import { describe, expect, it } from "vitest";
import { demoBuilding } from "./building";
import { buildingPlanToDxf } from "./dxf-export";

describe("deterministic metric DXF plan export", () => {
  it("exports metre units, storey wall layers, room boundaries and hosted opening markers", () => {
    const dxf = buildingPlanToDxf(demoBuilding);
    expect(dxf).toContain("$INSUNITS");
    expect(dxf).toContain("70\n6");
    expect(dxf).toContain("A-WALL-GROUND");
    expect(dxf).toContain("A-DOOR-GROUND");
    expect(dxf).toContain("A-WINDOW-FIRST");
    expect(dxf).toContain("LWPOLYLINE");
    expect(dxf).toContain("Walls exported as centrelines");
    expect(dxf.endsWith("0\nEOF\n")).toBe(true);
  });

  it("is deterministic and records the chosen coordinate precision and provenance", () => {
    const first = buildingPlanToDxf(demoBuilding, { precisionDigits: 5, roundingTolerance: 1e-5 });
    const second = buildingPlanToDxf(demoBuilding, { precisionDigits: 5, roundingTolerance: 1e-5 });
    expect(first).toBe(second);
    expect(first).toContain("Source building ID: studio-house-01");
    expect(first).toContain("Coordinate precision: 5 decimal places");
  });

  it("rejects precision loss beyond the declared metric tolerance", () => {
    expect(() => buildingPlanToDxf(demoBuilding, { precisionDigits: 0, roundingTolerance: 1e-4 }))
      .toThrow(/rounding tolerance/);
  });

  it("rejects malformed hosted openings rather than exporting detached geometry", () => {
    const invalid = {
      ...demoBuilding,
      openings: [{ ...demoBuilding.openings[0], hostWallId: "missing-wall" }],
    };
    expect(() => buildingPlanToDxf(invalid)).toThrow(/missing host wall/);
  });

  it("rejects invalid precision and tolerance options", () => {
    expect(() => buildingPlanToDxf(demoBuilding, { precisionDigits: 10 })).toThrow(/integer from 0 through 9/);
    expect(() => buildingPlanToDxf(demoBuilding, { roundingTolerance: 0 })).toThrow(/positive and finite/);
  });
});
