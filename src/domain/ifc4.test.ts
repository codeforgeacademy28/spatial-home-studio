import { describe, expect, it } from "vitest";
import { demoBuilding } from "./building";
import { exportBuildingToIfc4, importBuildingFromIfc4 } from "./ifc4";

describe("IFC4 exchange", () => {
  it("writes IFC4 spatial hierarchy, semantic products and a loss-aware canonical property", () => {
    const exported = exportBuildingToIfc4(demoBuilding);
    expect(exported.schema).toBe("IFC4");
    expect(exported.text).toContain("FILE_SCHEMA(('IFC4'));");
    expect(exported.text).toContain("=IFCPROJECT(");
    expect(exported.text).toContain("=IFCBUILDINGSTOREY(");
    expect(exported.text).toContain("=IFCWALL(");
    expect(exported.text).toContain("=IFCEXTRUDEDAREASOLID(");
    expect(exported.text).toContain("=IFCPRODUCTDEFINITIONSHAPE(");
    expect(exported.text).toContain("=IFCRECTANGLEPROFILEDEF(");
    expect(exported.text).toContain("=IFCDOOR(");
    expect(exported.text).toContain("=IFCWINDOW(");
    expect(exported.text).toContain("Pset_SpatialHomeStudio_CanonicalModel");
    expect(exported.warnings.some(item => item.includes("Body representations"))).toBe(true);
  });
  it("round-trips the canonical model without dropping supported SHS data", () => {
    const building = { ...demoBuilding, systems: { mepComponents: [{
      id:"mep-1", discipline:"electrical" as const, kind:"cable" as const, levelId:"ground", name:"Lighting cable",
      route:[{ start:[0,0,0] as const, end:[2,0,0] as const }],
    }] } };
    const restored = importBuildingFromIfc4(exportBuildingToIfc4(building).text);
    expect(restored).toEqual(building);
  });
  it("round-trips Unicode and STEP-delimiter-like text safely", () => {
    const building = { ...demoBuilding, name:"Maison 🏡 ); #777=IFCWALL(" };
    const restored = importBuildingFromIfc4(exportBuildingToIfc4(building).text);
    expect(restored.name).toBe(building.name);
  });
  it("rejects generic IFC files rather than silently inventing canonical geometry", () => {
    expect(() => importBuildingFromIfc4("ISO-10303-21;HEADER;FILE_SCHEMA(('IFC4'));ENDSEC;DATA;ENDSEC;END-ISO-10303-21;")).toThrow(/IfcProject|canonical-model property/);
  });
  it("rejects dangling IFC references and invalid GlobalIds", () => {
    const dangling = exportBuildingToIfc4(demoBuilding).text.replace("#1=IFCPROJECT(", "#999=IFCPROJECT(");
    expect(() => importBuildingFromIfc4(dangling)).toThrow(/dangling reference|exactly one IfcProject/);
    const validExport = exportBuildingToIfc4(demoBuilding).text;
    const projectStart = validExport.indexOf("IFCPROJECT(");
    const projectGuid = validExport.slice(projectStart + 12, projectStart + 34);
    const invalidGuid = validExport.replace("'" + projectGuid + "'", "'bad-guid'");
    expect(() => importBuildingFromIfc4(invalidGuid)).toThrow(/GlobalId/);
  });
  it("rejects malformed or duplicate STEP entities", () => {
    const text = exportBuildingToIfc4(demoBuilding).text.replace("ENDSEC;\nEND-ISO", "#1=IFCPROJECT($);\nENDSEC;\nEND-ISO");
    expect(() => importBuildingFromIfc4(text)).toThrow(/duplicate entity ID/);
  });
});
