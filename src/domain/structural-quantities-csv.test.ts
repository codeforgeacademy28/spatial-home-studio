import { describe, expect, it } from "vitest";
import { demoBuilding } from "./building";
import { calculateStructuralQuantitySchedule, type StructuralModel } from "./structural-model";
import { structuralQuantityScheduleToCsv } from "./structural-quantities-csv";

describe("structural quantity CSV", () => {
  const model: StructuralModel = {
    columns: [{ id: 'column,"A"', levelId: "ground", center: [1, 1], width: 0.3, depth: 0.3, height: 3, baseElevation: 0 }],
    beams: [{ id: "beam-1", levelId: "ground", start: [0, 0], end: [4, 0], width: 0.25, depth: 0.5, baseElevation: 2.5 }],
    foundations: [],
  };

  it("exports stable sorted metric rows and a total", () => {
    const schedule = calculateStructuralQuantitySchedule(model, demoBuilding.levels);
    const csv = structuralQuantityScheduleToCsv(schedule);
    expect(csv).toContain('"column,""A""",column,ground,0.270');
    expect(csv).toContain("beam-1,beam,ground,0.500");
    expect(csv).toContain("TOTAL,all,,0.770");
    expect(csv.endsWith("\r\n")).toBe(true);
  });

  it("exports an empty schedule with a zero total", () => {
    const schedule = calculateStructuralQuantitySchedule({ columns: [], beams: [], foundations: [] }, demoBuilding.levels);
    expect(structuralQuantityScheduleToCsv(schedule)).toBe(
      "element_id,element_kind,level_id,geometric_volume_m3\r\nTOTAL,all,,0.000\r\n",
    );
  });
});
