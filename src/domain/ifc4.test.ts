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
  it("exports structural, stair, roof and routed MEP semantics with explicit geometry", () => {
    const building = {
      ...demoBuilding,
      structural: {
        columns: [{ id:"c-1", levelId:"ground", center:[1,1] as const, width:0.3, depth:0.4, height:3, baseElevation:0 }],
        beams: [{ id:"b-1", levelId:"ground", start:[1,1] as const, end:[5,1] as const, width:0.25, depth:0.45, baseElevation:2.8 }],
        foundations: [{ id:"f-1", levelId:"ground", kind:"isolated" as const, center:[1,1] as const, width:1.5, depth:1.5, thickness:0.45, baseElevation:-0.45 }],
      },
      systems: {
        slabs: [{id:"slab-1",levelId:"ground",bounds:[0,0,8,6] as const,elevationM:-0.2,thicknessM:0.2}],
        roofs: [{ id:"r-1", levelId:"first", kind:"gable" as const, ridgeDirection:"x" as const, bounds:[0,0,8,6] as const, riseM:2, overhangM:0.3 }],
        mepComponents: [{ id:"cable-1", discipline:"electrical" as const, kind:"cable" as const, levelId:"ground", name:"Lighting circuit", route:[{start:[0,0,2] as const,end:[2,0,2] as const}] }],
      },
    };
    const exported = exportBuildingToIfc4(building);
    for (const entity of ["IFCCOLUMN","IFCBEAM","IFCFOOTING","IFCSLAB","IFCSTAIR","IFCSTAIRFLIGHT","IFCROOF","IFCCABLESEGMENT","IFCPOLYLINE","IFCTRIANGULATEDFACESET"]) {
      expect(exported.text).toContain("=" + entity + "(");
    }
    expect(exported.warnings.some(warning => warning.includes("Stair flights emit"))).toBe(true);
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
