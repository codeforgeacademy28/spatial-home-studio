import { describe, expect, it } from "vitest";
import { demoBuilding } from "./building";
import { buildBoq, calculateBuildingQuantities } from "./building-systems";
import { buildingBoqToCsv } from "./building-boq-csv";

describe("auditable preliminary BOQ CSV", () => {
  it("exports source IDs, measurement basis, price provenance and explicit preliminary status", () => {
    const quantities = calculateBuildingQuantities(demoBuilding);
    const boq = buildBoq(quantities, [{
      itemId: quantities[0].id, currency:"INR", ratePerUnit:120,
      sourceName:"User supplied schedule", sourceReference:"Rate sheet A", observedOn:"2026-11-21",
    }]);
    const csv = buildingBoqToCsv(boq);
    expect(csv).toContain("PRELIMINARY_NOT_FOR_CONSTRUCTION");
    expect(csv).toContain("PRELIMINARY_NOT_VALIDATED");
    expect(csv).toContain("not construction-certified");
    expect(csv).toContain("geometry_disclaimer");
    expect(csv).toContain("measurement_basis");
    expect(csv).toContain(quantities[0].sourceElementIds[0]);
    expect(csv).toContain("Rate sheet A");
    expect(csv).toContain("UNPRICED");
    expect(csv).toContain("No statutory measurement standard is assumed");
  });
  it("neutralizes spreadsheet formula-leading user-controlled text", () => {
    const quantities = calculateBuildingQuantities(demoBuilding);
    const boq = buildBoq([{ ...quantities[0], item:"=HYPERLINK(\"https://example.invalid\",\"open\")" }], []);
    expect(buildingBoqToCsv(boq)).toContain("'=HYPERLINK");
  });
});
