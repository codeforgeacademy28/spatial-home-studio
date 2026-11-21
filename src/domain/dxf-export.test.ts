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
    expect(dxf).toContain("Engineering status: PRELIMINARY_NOT_VALIDATED; not for construction");
    expect(dxf).toContain("not construction-certified");
    expect(dxf).toContain("Imported, generated and exported geometry");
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
  it("exports authored roof and ceiling outlines plus 3D MEP route lines on discipline layers", () => {
    const building = { ...demoBuilding, systems: {
      roofs: [{ id: "roof-cad", levelId: "first", kind: "gable" as const, ridgeDirection: "x" as const, bounds: [0,0,8,6] as const, riseM: 2, overhangM: 0.3 }],
      ceilings: [{ id: "ceiling-cad", levelId: "ground", elevationM: 2.8, regions: [{ outer: [[0,0],[5,0],[5,8],[0,8]] as const, holes: [] }] }],
      mepComponents: [{ id: "cable-cad", discipline: "electrical" as const, kind: "cable" as const, levelId: "ground", name: "Circuit route", route: [{ start: [0,2.5,0] as const, end: [4,2.5,3] as const }] }],
    } };
    const dxf = buildingPlanToDxf(building);
    expect(dxf).toContain("A-ROOF-RIDGE");
    expect(dxf).toContain("A-CEILING");
    expect(dxf).toContain("MEP-ELECTRICAL-GROUND");
    expect(dxf).toContain("11\n4.000000");
  });

});
