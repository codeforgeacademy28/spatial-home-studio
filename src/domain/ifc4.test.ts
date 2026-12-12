import { describe, expect, it } from "vitest";
import { demoBuilding } from "./building";
import { exportBuildingToIfc4, importBuildingFromIfc4 } from "./ifc4";
import { importGenericIfc4 } from "./ifc4-generic-import";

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
    expect(exported.text).toContain("EngineeringStatus");
    expect(exported.text).toContain("PRELIMINARY_NOT_VALIDATED");
    expect(exported.text).toContain("PRELIMINARY_NOT_FOR_CONSTRUCTION");
    expect(exported.text).toContain("GeometryDisclaimer");
    expect(exported.warnings.some(item => item.includes("Body representations"))).toBe(true);
    expect(exported.warnings.some(item => item.includes("Generic IFC4 import is now available"))).toBe(true);
  });
  it("keeps storey, wall and total wall length through generic IFC4 re-import", () => {
    const exported = exportBuildingToIfc4(demoBuilding);
    const restored = importGenericIfc4(exported.text);
    const totalLength = (walls: readonly { start: readonly [number, number]; end: readonly [number, number] }[]) =>
      walls.reduce((sum, wall) => sum + Math.hypot(wall.end[0] - wall.start[0], wall.end[1] - wall.start[1]), 0);
    expect(restored.imported.storeys).toBe(demoBuilding.levels.length);
    expect(restored.imported.walls).toBe(demoBuilding.walls.length);
    expect(restored.building.walls.length).toBe(demoBuilding.walls.length);
    expect(totalLength(restored.building.walls)).toBeCloseTo(totalLength(demoBuilding.walls), 3);
    expect(restored.warnings.some(warning => warning.includes("Generic IFC import supports"))).toBe(true);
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
        materials: [
          { id:"C30 concrete", name:"C30 concrete", category:"concrete" as const, densityKgPerM3:2400, elasticModulusPa:30e9, poissonRatio:0.2 },
          { id:"RCC", name:"Reinforced concrete", category:"concrete" as const, densityKgPerM3:2500, elasticModulusPa:30e9, poissonRatio:0.2 },
          { id:"Roof tile", name:"Roof tile", category:"other" as const, densityKgPerM3:1900, elasticModulusPa:5e9, poissonRatio:0.2 },
        ],
        columns: [{ id:"c-1", levelId:"ground", center:[1,1] as const, width:0.3, depth:0.4, height:3, baseElevation:0, materialId:"C30 concrete" }],
        beams: [{ id:"b-1", levelId:"ground", start:[1,1] as const, end:[5,1] as const, width:0.25, depth:0.45, baseElevation:2.8, localAxisRollRadians:0.2 }],
        foundations: [{ id:"f-1", levelId:"ground", kind:"isolated" as const, center:[1,1] as const, width:1.5, depth:1.5, thickness:0.45, baseElevation:-0.45 }],
      },
      systems: {
        slabs: [{id:"slab-1",levelId:"ground",bounds:[0,0,8,6] as const,elevationM:-0.2,thicknessM:0.2,materialId:"RCC" }],
        roofs: [{ id:"r-1", levelId:"first", kind:"gable" as const, ridgeDirection:"x" as const, bounds:[0,0,8,6] as const, riseM:2, overhangM:0.3, materialId:"Roof tile" }],
        mepComponents: [{ id:"cable-1", discipline:"electrical" as const, kind:"cable" as const, levelId:"ground", name:"Lighting circuit", route:[{start:[0,1,2] as const,end:[2,3,4] as const}] }],
      },
    };
    const exported = exportBuildingToIfc4(building);
    for (const entity of ["IFCCOLUMN","IFCBEAM","IFCFOOTING","IFCSLAB","IFCSTAIR","IFCSTAIRFLIGHT","IFCROOF","IFCCABLESEGMENT","IFCPOLYLINE","IFCTRIANGULATEDFACESET"]) {
      expect(exported.text).toContain("=" + entity + "(");
    }
    expect(exported.warnings.some(warning => warning.includes("Stair flights emit"))).toBe(true);
    expect(exported.text).toContain("=IFCMATERIAL(");
    expect(exported.text).toContain("=IFCRELASSOCIATESMATERIAL(");
    const imported = importGenericIfc4(exported.text);
    expect(imported.imported).toMatchObject({columns:1,beams:1,foundations:1,slabs:1,stairs:1,roofs:1,mepComponents:1});
    expect(imported.building.structural?.columns[0]).toMatchObject({center:[1,1],width:0.3,depth:0.4,height:3});
    expect(imported.building.structural?.columns[0].materialId).toBe("ifc-material:C30 concrete");
    expect(imported.building.structural?.beams[0]).toMatchObject({start:[1,1],end:[5,1],width:0.25,depth:0.45,baseElevation:2.8,localAxisRollRadians:0.2});
    expect(imported.building.structural?.foundations[0]).toMatchObject({center:[1,1],width:1.5,depth:1.5,thickness:0.45});
    expect(imported.building.systems?.slabs?.[0]).toMatchObject({bounds:[0,0,8,6],elevationM:-0.2,thicknessM:0.2});
    expect(imported.building.systems?.slabs?.[0].materialId).toBe("ifc-material:RCC");
    expect(imported.building.systems?.roofs?.[0]).toMatchObject({kind:"gable",ridgeDirection:"x",baseElevationM:6.2});
    expect(imported.building.systems?.roofs?.[0].riseM).toBeCloseTo(2, 9);
    expect(imported.building.systems?.roofs?.[0].materialId).toBe("ifc-material:Roof tile");
    expect(imported.building.stairs[0].flights).toHaveLength(2);
    expect(imported.building.stairs[0].landings).toHaveLength(1);
    expect(imported.building.systems?.mepComponents?.[0]).toMatchObject({discipline:"electrical",kind:"cable",route:[{start:[0,1,2],end:[2,3,4]}]});
  });
  it("maps MEP device kinds to discipline-specific IFC entities and retains source properties", () => {
    const building = {
      ...demoBuilding,
      systems: { mepComponents: [
        { id:"pump-1", discipline:"water-supply" as const, kind:"pump" as const, levelId:"ground", name:"Booster pump", position:[1.2,1.8,2.4] as const },
        { id:"valve-1", discipline:"water-supply" as const, kind:"valve" as const, levelId:"ground", name:"Isolation valve" },
        { id:"diffuser-1", discipline:"hvac" as const, kind:"diffuser" as const, levelId:"ground", name:"Supply diffuser" },
        { id:"sensor-1", discipline:"fire" as const, kind:"detector" as const, levelId:"ground", name:"Smoke detector" },
        { id:"alarm-1", discipline:"fire" as const, kind:"alarm" as const, levelId:"ground", name:"Fire alarm" },
        { id:"sprinkler-1", discipline:"fire" as const, kind:"sprinkler" as const, levelId:"ground", name:"Sprinkler head" },
      ] },
    };
    const exported = exportBuildingToIfc4(building);
    for (const entity of ["IFCPUMP","IFCVALVE","IFCAIRTERMINAL","IFCSENSOR","IFCALARM","IFCFIRESUPPRESSIONTERMINAL"]) {
      expect(exported.text).toContain("=" + entity + "(");
    }
    expect(exported.text).toContain("ComponentKind");
    expect(exported.text).toContain("Discipline");
    const imported = importGenericIfc4(exported.text);
    expect(imported.building.systems?.mepComponents?.find(component => component.id === "ifc-mep-pump-1")?.position).toEqual([1.2,1.8,2.4]);
  });
  it("imports generic IFC4 storeys and rectangular wall swept solids without the SHS payload", () => {
    const fixture = [
      "ISO-10303-21;", "HEADER;", "FILE_DESCRIPTION(('ViewDefinition [CoordinationView]'),'2;1');",
      "FILE_SCHEMA(('IFC4'));", "ENDSEC;", "DATA;",
      "#1=IFCPROJECT('0123456789012345678901',$,'External IFC project',$,$,$,$,(#2),#3);",
      "#2=IFCGEOMETRICREPRESENTATIONCONTEXT($,'Model',3,1.E-5,#17,#18);",
      "#3=IFCUNITASSIGNMENT((#4));", "#4=IFCSIUNIT(*,.LENGTHUNIT.,$,.METRE.);",
      "#5=IFCBUILDINGSTOREY('1123456789012345678901',$,'Ground',$,$,$,$,$,.ELEMENT.,0.);",
      "#6=IFCRELCONTAINEDINSPATIALSTRUCTURE('2123456789012345678901',$,$,$,(#7,#22,#32,#37),#5);",
      "#7=IFCWALL('3123456789012345678901',$,'External wall',$,'EXTERNAL',$,#8,$,.NOTDEFINED.);",
      "#8=IFCPRODUCTDEFINITIONSHAPE($,$,(#9));",
      "#9=IFCSHAPEREPRESENTATION(#2,'Body','SweptSolid',(#10));",
      "#10=IFCEXTRUDEDAREASOLID(#11,#14,#15,3.);",
      "#11=IFCRECTANGLEPROFILEDEF(.AREA.,$,#12,4.,0.2);",
      "#12=IFCAXIS2PLACEMENT2D(#13,$);", "#13=IFCCARTESIANPOINT((0.,0.));",
      "#14=IFCAXIS2PLACEMENT3D(#16,$,$);", "#15=IFCDIRECTION((0.,0.,1.));",
      "#16=IFCCARTESIANPOINT((2.,3.,0.));", "#17=IFCAXIS2PLACEMENT3D(#19,#20,#21);",
      "#18=IFCDIRECTION((0.,1.,0.));", "#19=IFCCARTESIANPOINT((0.,0.,0.));",
      "#20=IFCDIRECTION((0.,0.,1.));", "#21=IFCDIRECTION((1.,0.,0.));",
      "#22=IFCCOLUMN('4123456789012345678901',$,'External column',$,$,$,#23,$,.COLUMN.);",
      "#23=IFCPRODUCTDEFINITIONSHAPE($,$,(#24));",
      "#24=IFCSHAPEREPRESENTATION(#2,'Body','SweptSolid',(#25));",
      "#25=IFCEXTRUDEDAREASOLID(#26,#29,#30,3.);",
      "#26=IFCRECTANGLEPROFILEDEF(.AREA.,$,#27,0.3,0.4);",
      "#27=IFCAXIS2PLACEMENT2D(#28,$);",
      "#28=IFCCARTESIANPOINT((0.,0.));",
      "#29=IFCAXIS2PLACEMENT3D(#31,$,$);",
      "#30=IFCDIRECTION((0.,0.,1.));",
      "#31=IFCCARTESIANPOINT((1.,1.,0.));",
      "#32=IFCROOF('5123456789012345678901',$,'External flat roof',$,$,$,#33,$,.NOTDEFINED.);",
      "#33=IFCPRODUCTDEFINITIONSHAPE($,$,(#34));",
      "#34=IFCSHAPEREPRESENTATION(#2,'Body','Tessellation',(#35));",
      "#35=IFCPOLYGONALFACESET(#36,$,(#57),$);",
      "#57=IFCINDEXEDPOLYGONALFACE((1,2,3,4));",
      "#36=IFCCARTESIANPOINTLIST3D(((0.,0.,3.),(4.,0.,3.),(4.,4.,3.),(0.,4.,3.)));",
      "#37=IFCPUMP('6123456789012345678901',$,'External pump',$,$,$,$,$,.NOTDEFINED.);",
      "#42=IFCOPENINGELEMENT('7123456789012345678901',$,'Door void',$,$,$,#43,$,.OPENING.);",
      "#43=IFCPRODUCTDEFINITIONSHAPE($,$,(#44));",
      "#44=IFCSHAPEREPRESENTATION(#2,'Body','SweptSolid',(#45));",
      "#45=IFCEXTRUDEDAREASOLID(#46,#50,#15,2.1);",
      "#46=IFCRECTANGLEPROFILEDEF(.AREA.,$,#47,1.,0.2);",
      "#47=IFCAXIS2PLACEMENT2D(#48,$);",
      "#48=IFCCARTESIANPOINT((0.,0.));",
      "#50=IFCAXIS2PLACEMENT3D(#51,$,$);",
      "#51=IFCCARTESIANPOINT((2.,3.,0.));",
      "#52=IFCRELVOIDSELEMENT('8123456789012345678901',$,$,$,#7,#42);",
      "#53=IFCRELFILLSELEMENT('9123456789012345678901',$,$,$,#42,#54);",
      "#54=IFCDOOR('A123456789012345678901',$,'External door',$,$,$,$,$,$,.DOOR.);",
      "#55=IFCRELASSOCIATESMATERIAL('B123456789012345678901',$,$,$,(#22),#56);",
      "#56=IFCMATERIAL('C30 concrete',$,$);",
      "ENDSEC;", "END-ISO-10303-21;",
    ].join("\n");
    const imported = importGenericIfc4(fixture);
    expect(imported.imported).toMatchObject({ storeys: 1, walls: 1, openings:1, columns:1, beams:0, foundations:0, slabs:0, stairs:0, roofs:1, mepComponents:1 });
    expect(imported.building.structural?.columns[0]).toMatchObject({center:[1,1],width:0.3,depth:0.4,height:3});
    expect(imported.building.systems?.roofs?.[0]).toMatchObject({kind:"flat",bounds:[0,0,4,4],baseElevationM:3});
    expect(imported.building.systems?.mepComponents?.[0]).toMatchObject({discipline:"water-supply",kind:"pump",name:"External pump"});
    expect(imported.building.openings).toEqual([expect.objectContaining({kind:"door",hostWallId:imported.building.walls[0].id,offset:2,width:1,sillHeight:0,height:2.1})]);
    expect(imported.warnings.some(warning => warning.includes("PRELIMINARY_NOT_VALIDATED"))).toBe(true);
    expect(imported.building.structural?.columns[0].materialId).toBe("ifc-material:C30 concrete");
    expect(imported.building.name).toBe("External IFC project");
    expect(imported.building.levels[0].name).toBe("Ground");
    expect(imported.building.walls[0]).toMatchObject({
      start: [0, 3], end: [4, 3], thickness: 0.2, height: 3, role: "external",
    });
    expect(imported.warnings.some(warning => warning.includes("supports hosted rectangular void openings"))).toBe(true);
    const invalidOpening = importGenericIfc4(fixture.replace("#51=IFCCARTESIANPOINT((2.,3.,0.));", "#51=IFCCARTESIANPOINT((5.,3.,0.));"));
    expect(invalidOpening.building.openings).toHaveLength(0);
    expect(invalidOpening.warnings.some(warning => warning.includes("does not fit the host wall"))).toBe(true);
  });
  it("rejects generic IFC files with non-metre units rather than silently mis-scaling geometry", () => {
    const exported = exportBuildingToIfc4(demoBuilding).text.replace(".METRE.", ".MILLI.,$");
    expect(() => importGenericIfc4(exported)).toThrow(/requires SI metre/);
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

  it("rejects duplicate GlobalIds on discipline-specific MEP product entities in generic IFC input", () => {
    const building = {
      ...demoBuilding,
      systems: { mepComponents: [{
        id:"ifc-pump-duplicate-check", discipline:"water-supply" as const, kind:"pump" as const,
        levelId:"ground", name:"Booster pump",
      }] },
    };
    const exported = exportBuildingToIfc4(building).text;
    const projectGuid = /#\d+=IFCPROJECT\('([^']+)'/.exec(exported)?.[1];
    expect(projectGuid).toBeTruthy();
    const malformed = exported.replace(/(#\d+=IFCPUMP\()'[^']+'/, "$1'" + projectGuid + "'");
    expect(() => importGenericIfc4(malformed)).toThrow(/invalid or duplicate GlobalId/);
  });
});
