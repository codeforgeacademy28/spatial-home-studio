import { describe, expect, it } from "vitest";
import { demoBuilding } from "./building";
import { calculateStructuralQuantitySchedule, type StructuralModel } from "./structural-model";
import { structuralQuantityScheduleToCsv } from "./structural-quantities-csv";

describe("structural quantity CSV", () => {
  const model: StructuralModel = {
    columns: [{ id: 'column,"A"', levelId: "ground", center: [1, 1], width: 0.3, depth: 0.3, height: 3, baseElevation: 0, materialId: "concrete" }],
    beams: [{ id: "beam-1", levelId: "ground", start: [0, 0], end: [4, 0], width: 0.25, depth: 0.5, baseElevation: 2.5 }],
    foundations: [],
    materials: [{ id: "concrete", name: "Concrete", category: "concrete", densityKgPerM3: 2400, elasticModulusPa: 25e9, poissonRatio: 0.2 }],
  };

  it("exports stable sorted metric rows and a total", () => {
    const schedule = calculateStructuralQuantitySchedule(model, demoBuilding.levels);
    const csv = structuralQuantityScheduleToCsv(schedule);
    expect(csv).toContain('"column,""A""",column,ground,0.270,concrete,2400.000,648.000');
    expect(csv).toContain("beam-1,beam,ground,0.500,,,");
    expect(csv).toContain("TOTAL,all,,0.770,,,648.000");
    expect(csv).toContain("UNASSIGNED_MATERIAL,,,,,,1");
    expect(csv).toContain("PRELIMINARY_NOT_VALIDATED");
    expect(csv).toContain("PRELIMINARY_NOT_FOR_CONSTRUCTION");
    expect(csv).toContain("not construction-certified");
    expect(csv).toContain("geometry_disclaimer");
    expect(schedule.totals.knownMassKg).toBeCloseTo(648);
    expect(schedule.totals.elementsWithoutMaterial).toBe(1);
    expect(csv.endsWith("\r\n")).toBe(true);
  });

  it("rejects overflowed geometric volumes instead of exporting Infinity", () => {
    const extreme: StructuralModel = {
      columns: [{ id: "huge-column", levelId: "ground", center: [0, 0], width: 1e200, depth: 1e200, height: 1, baseElevation: 0 }],
      beams: [], foundations: [],
    };
    expect(() => calculateStructuralQuantitySchedule(extreme, demoBuilding.levels))
      .toThrow("non-finite or non-positive geometric volume");
  });

  it("rejects overflowed aggregate geometric volume", () => {
    const extreme: StructuralModel = {
      columns: [
        { id: "large-column-a", levelId: "ground", center: [0, 0], width: 1e154, depth: 1e154, height: 1, baseElevation: 0 },
        { id: "large-column-b", levelId: "ground", center: [2, 0], width: 1e154, depth: 1e154, height: 1, baseElevation: 0 },
      ],
      beams: [], foundations: [],
    };
    expect(() => calculateStructuralQuantitySchedule(extreme, demoBuilding.levels))
      .toThrow("volume totals exceed the finite numeric range");
  });

  it("exports an empty schedule with a zero total", () => {
    const schedule = calculateStructuralQuantitySchedule({ columns: [], beams: [], foundations: [] }, demoBuilding.levels);
    expect(structuralQuantityScheduleToCsv(schedule)).toBe(
      "element_id,element_kind,level_id,geometric_volume_m3,material_id,density_kg_m3,estimated_mass_kg\r\nTOTAL,all,,0.000,,,0.000\r\nUNASSIGNED_MATERIAL,,,,,,0\r\n",
    );
  });
});
