import { describe, expect, it } from "vitest";
import { buildingPlanToDxf } from "./dxf-export";
import { compareDxfGeometry, parseMetricDxf } from "./dxf-import";
import { demoBuilding } from "./building";

describe("metric DXF import and round-trip validation", () => {
  it("imports the supported geometry emitted by the deterministic exporter", () => {
    const imported = parseMetricDxf(buildingPlanToDxf(demoBuilding));
    expect(imported.version).toBe("AC1015");
    expect(imported.units).toBe("m");
    expect(imported.sourceBuildingId).toBe(demoBuilding.id);
    expect(imported.entities.length).toBeGreaterThan(0);
    expect(imported.warnings).toHaveLength(2);
  });
  it("compares repeated export/import geometry within tolerance", () => {
    const a = parseMetricDxf(buildingPlanToDxf(demoBuilding));
    const b = parseMetricDxf(buildingPlanToDxf(demoBuilding));
    expect(compareDxfGeometry(a.entities, b.entities)).toEqual({ equal: true, maximumCoordinateErrorM: 0, issues: [] });
  });
  it("rejects drawings without explicit metric units", () => {
    const source = buildingPlanToDxf(demoBuilding).replace("$INSUNITS\n70\n6", "$INSUNITS\n70\n4");
    expect(() => parseMetricDxf(source)).toThrow(/must explicitly declare metres/);
  });
  it("rejects unsupported entities instead of silently dropping them", () => {
    const source = buildingPlanToDxf(demoBuilding).replace("0\nLINE\n", "0\nCIRCLE\n");
    expect(() => parseMetricDxf(source)).toThrow(/Unsupported DXF entity type/);
  });
  it("rejects malformed group-code streams and zero-length lines", () => {
    expect(() => parseMetricDxf("0\nSECTION\n2")).toThrow(/pairs/);
    const source = buildingPlanToDxf(demoBuilding).replace(/(10\n)([-0-9.]+)(\n20\n)([-0-9.]+)(\n30\n0\n11\n)[-0-9.]+(\n21\n)[-0-9.]+/, "$1$2$3$4$5$2$6$4");
    expect(() => parseMetricDxf(source)).toThrow();
  });
  it("reports coordinate drift beyond tolerance", () => {
    const original = parseMetricDxf(buildingPlanToDxf(demoBuilding));
    const changed = original.entities.map((entity, index) => index === 0 && entity.kind === "line"
      ? { ...entity, end: [entity.end[0] + 0.01, entity.end[1]] as const } : entity);
    expect(compareDxfGeometry(original.entities, changed, 1e-4).equal).toBe(false);
  });
  it("round-trips non-planar MEP route LINE elevations without flattening", () => {
    const building = { ...demoBuilding, systems: {
      mepComponents: [{ id:"route-3d", discipline:"water-supply" as const, kind:"pipe" as const, levelId:"ground", name:"Riser route", route:[{ start:[1,2,3] as const, end:[4,5,6] as const }] }],
    } };
    const imported = parseMetricDxf(buildingPlanToDxf(building));
    const route = imported.entities.find(entity => entity.kind === "line3d");
    expect(route).toMatchObject({ kind:"line3d", layer:"MEP-WATER-SUPPLY-GROUND", start:[1,3,2], end:[4,6,5] });
    expect(compareDxfGeometry(imported.entities, parseMetricDxf(buildingPlanToDxf(building)).entities)).toMatchObject({ equal:true, maximumCoordinateErrorM:0 });
  });

});
