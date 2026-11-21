import { describe, expect, it } from "vitest";
import { demoBuilding } from "./building";
import { buildBoq, calculateBuildingQuantities, polygonRegionArea, roofSurfaceArea, validateBuildingSystems } from "./building-systems";
import type { BuildingSystemsModel } from "./building-systems";

describe("building systems domain", () => {
  it("calculates room area from polygon regions with holes", () => {
    expect(polygonRegionArea({ outer: [[0,0],[5,0],[5,4],[0,4]], holes: [[[1,1],[2,1],[2,2],[1,2]]] })).toBe(19);
  });
  it("calculates parametric roof surface areas deterministically", () => {
    expect(roofSurfaceArea({ id:"flat", levelId:"ground", kind:"flat", bounds:[0,0,10,8], riseM:0, overhangM:0 })).toBe(80);
    expect(roofSurfaceArea({ id:"mono", levelId:"ground", kind:"mono-pitch", bounds:[0,0,10,8], riseM:3, overhangM:0 })).toBe(10 * Math.hypot(8,3));
    expect(roofSurfaceArea({ id:"gable", levelId:"ground", kind:"gable", ridgeDirection:"x", bounds:[0,0,10,8], riseM:3, overhangM:0 })).toBe(20 * Math.hypot(4,3));
  });
  it("creates traceable architectural, finish and MEP quantities without hidden rates", () => {
    const systems: BuildingSystemsModel = {
      roofs: [{ id:"roof-1", levelId:"first", kind:"gable", ridgeDirection:"x", bounds:[0,0,8,6], riseM:2, overhangM:0.3, materialId:"tile" }],
      ceilings: [{ id:"ceiling-1", levelId:"ground", elevationM:2.8, regions:[{ outer:[[0,0],[5,0],[5,8],[0,8]], holes:[] }] }],
      finishMaterials: [{ id:"paint", name:"Primer", unit:"m2", coveragePerUnit:10 }],
      finishes: [{ id:"finish-1", levelId:"ground", surface:"wall", areaM2:100, materialId:"paint", coats:2, wasteFactor:0.1 }],
      mepComponents: [{ id:"cable-1", discipline:"electrical", kind:"cable", levelId:"ground", name:"Lighting circuit cable", route:[{start:[0,0,0],end:[3,0,4]}] }],
    };
    expect(validateBuildingSystems(demoBuilding, systems)).toEqual([]);
    const rows = calculateBuildingQuantities(demoBuilding, systems);
    expect(rows.find(row => row.id === "finish:finish-1")?.quantity).toBeCloseTo(22);
    expect(rows.find(row => row.id === "mep:cable-1")?.quantity).toBe(5);
    expect(rows.some(row => row.id === "roof:roof-1")).toBe(true);
  });
  it("deducts hosted opening areas from wall finish areas, but retains gross wall volume", () => {
    const rows = calculateBuildingQuantities(demoBuilding);
    const wall = rows.find(row => row.id === "wall-area:g-ext-1")!;
    expect(wall.quantity).toBeCloseTo(10 * 3 - 0.9 * 2.1);
    expect(rows.find(row => row.id === "wall-volume:g-ext-1")?.quantity).toBeCloseTo(10 * 3 * 0.2);
    expect(rows.find(row => row.id === "formwork-wall-faces:g-ext-1")?.quantity).toBeCloseTo(2 * (10 * 3 - 0.9 * 2.1));
    expect(rows.find(row => row.id === "formwork-wall-opening-reveal:g-door-main")?.quantity).toBeCloseTo((2 * 2.1 + 0.9) * 0.2);
  });
  it("does not infer three-face formwork for rolled beam sections", () => {
    const building = { ...demoBuilding, structural: {
      columns:[],
      beams:[{id:"rolled-beam",levelId:"ground",start:[1,1] as const,end:[5,1] as const,width:0.25,depth:0.45,baseElevation:2.8,localAxisRollRadians:0.2}],
      foundations:[],
    } };
    const rows = calculateBuildingQuantities(building);
    expect(rows.some(row=>row.id==="formwork-beam:rolled-beam")).toBe(false);
  });
  it("adds slab, foundation and explicitly measured reinforcement/formwork/earthwork rows", () => {
    const building = { ...demoBuilding, structural: {
      columns:[{id:"column-a",levelId:"ground",center:[1,1] as const,width:0.3,depth:0.4,height:3,baseElevation:0}],
      beams:[{id:"beam-a",levelId:"ground",start:[1,1] as const,end:[5,1] as const,width:0.25,depth:0.45,baseElevation:2.8}],
      foundations:[{id:"foundation-a",levelId:"ground",kind:"isolated" as const,center:[2,2] as const,width:1.5,depth:1.5,thickness:0.4,baseElevation:-0.4}],
    } };
    const systems: BuildingSystemsModel = {
      slabs:[{id:"slab-a",levelId:"ground",bounds:[0,0,5,4],elevationM:0,thicknessM:0.15,materialId:"concrete"}],
      excavations:[{id:"excavation-a",levelId:"ground",bounds:[0,0,3,3],topElevationM:0,bottomElevationM:-1.5,sourceElementIds:["foundation-a"]}],
      constructionTakeoffs:[
        {id:"rebar-a",category:"reinforcement",item:"Slab reinforcement",unit:"kg",quantity:240,basis:"Approved bar bending schedule quantity",sourceElementIds:["slab-a"],sourceReference:"BBS-01 rev B"},
        {id:"formwork-a",category:"formwork",item:"Slab edge formwork",unit:"m2",quantity:2.7,basis:"Measured shutter contact area",sourceElementIds:["slab-a"],sourceReference:"Takeoff sheet T-04"},
        {id:"earth-a",category:"earthwork",item:"Foundation excavation",unit:"m3",quantity:12.5,basis:"Surveyed excavation volume",sourceElementIds:["g-ext-1"],sourceReference:"Survey S-02"},
      ],
    };
    expect(validateBuildingSystems(building,systems)).toEqual([]);
    const rows=calculateBuildingQuantities(building,systems);
    expect(rows.find(row=>row.id==="slab-area:slab-a")?.quantity).toBe(20);
    expect(rows.find(row=>row.id==="slab-volume:slab-a")?.quantity).toBeCloseTo(3);
    expect(rows.find(row=>row.id==="foundation-footprint:foundation-a")?.quantity).toBe(2.25);
    expect(rows.find(row=>row.id==="foundation-volume:foundation-a")?.quantity).toBeCloseTo(0.9);
    expect(rows.find(row=>row.id==="formwork-slab-soffit:slab-a")?.quantity).toBe(20);
    expect(rows.find(row=>row.id==="formwork-slab-edge:slab-a")?.quantity).toBeCloseTo(2.7);
    expect(rows.find(row=>row.id==="formwork-foundation-sides:foundation-a")?.quantity).toBeCloseTo(2.4);
    expect(rows.find(row=>row.id==="formwork-column:column-a")?.quantity).toBeCloseTo(4.2);
    expect(rows.find(row=>row.id==="formwork-beam:beam-a")?.quantity).toBeCloseTo(4.6);
    expect(rows.find(row=>row.id==="earthwork-excavation:excavation-a")?.quantity).toBeCloseTo(13.5);
    expect(rows.find(row=>row.id==="foundation-perimeter:foundation-a")?.quantity).toBe(6);
    expect(rows.find(row=>row.id==="construction:rebar-a")?.quantity).toBe(240);
    expect(rows.find(row=>row.id==="construction:formwork-a")?.unit).toBe("m2");
    expect(rows.find(row=>row.id==="construction:earth-a")?.basis).toContain("Survey S-02");
  });
  it("derives reinforcement quantities only from explicit BBS dimensions, bends, count and mass", () => {
    const systems: BuildingSystemsModel = {
      reinforcementBarSchedules: [{
        id:"bbs-main-bottom", sourceElementId:"g-ext-1", barMark:"B1",
        diameterMm:12, straightLengthM:5.4, bendCount:2, bendAllowanceM:0.18,
        quantity:20, massPerMkg:0.888, sourceReference:"BBS-S01 Rev C",
      }],
    };
    expect(validateBuildingSystems(demoBuilding, systems)).toEqual([]);
    const rows=calculateBuildingQuantities(demoBuilding,systems);
    expect(rows.find(row=>row.id==="rebar-length:bbs-main-bottom")?.quantity).toBeCloseTo(111.6);
    expect(rows.find(row=>row.id==="rebar-count:bbs-main-bottom")?.quantity).toBe(20);
    expect(rows.find(row=>row.id==="rebar-weight:bbs-main-bottom")?.quantity).toBeCloseTo(99.1008);
    expect(rows.find(row=>row.id==="rebar-weight:bbs-main-bottom")?.basis).toContain("BBS-S01 Rev C");
  });
  it("rejects incomplete or unsupported reinforcement bar schedules", () => {
    const invalid: BuildingSystemsModel = { reinforcementBarSchedules: [{
      id:"bbs-invalid", sourceElementId:"missing", barMark:"", diameterMm:0,
      straightLengthM:0, bendCount:1.5, bendAllowanceM:-0.1, quantity:0,
      massPerMkg:0, sourceReference:"",
    }] };
    expect(validateBuildingSystems(demoBuilding,invalid).map(issue=>issue.code)).toContain("INVALID_REINFORCEMENT_BAR_SCHEDULE");
  });
  it("measures excavation with explicitly authored working space and side batter", () => {
    const systems: BuildingSystemsModel = {
      excavations:[{
        id:"battered-cut", levelId:"ground", bounds:[0,0,2,3],
        topElevationM:0, bottomElevationM:-2, sourceElementIds:["foundation-a"],
        workingSpaceM:0.2, sideSlopeHorizontalToVertical:0.5,
      }],
    };
    const building={...demoBuilding,structural:{
      columns:[],beams:[],foundations:[{
        id:"foundation-a",levelId:"ground",kind:"isolated" as const,
        center:[1,1] as const,width:0.6,depth:0.6,thickness:0.3,baseElevation:-0.3,
      }],
    }};
    expect(validateBuildingSystems(building,systems)).toEqual([]);
    const row=calculateBuildingQuantities(building,systems).find(item=>item.id==="earthwork-excavation:battered-cut")!;
    expect(row.quantity).toBeCloseTo(30.5866666667);
    expect(row.basis).toContain("working space 0.2 m per side");
    expect(row.basis).toContain("side slope 0.5H:1V");
  });
  it("rejects construction takeoffs without source traceability", () => {
    const takeoff = {id:"earth-invalid",category:"earthwork" as const,item:"Excavation",unit:"m3" as const,quantity:4,basis:"Measured",sourceElementIds:["missing"],sourceReference:"Survey"};
    expect(validateBuildingSystems(demoBuilding,{constructionTakeoffs:[takeoff]}).map(issue=>issue.code)).toContain("INVALID_CONSTRUCTION_TAKEOFF");
  });
  it("only prices BOQ lines with dated, sourced INR rates", () => {
    const rows = calculateBuildingQuantities(demoBuilding);
    const boq = buildBoq(rows, [{ itemId:rows[0].id, currency:"INR", ratePerUnit:500, sourceName:"User supplied schedule", sourceReference:"Rate sheet rev A", observedOn:"2026-11-21" }]);
    expect(boq.lines[0].amount).toBe(rows[0].quantity * 500);
    expect(boq.lines[1].amount).toBeNull();
    expect(boq.unpricedLineCount).toBe(rows.length - 1);
    expect(() => buildBoq(rows, [{ itemId:rows[0].id, currency:"INR", ratePerUnit:500, sourceName:"Bad date", sourceReference:"Rate sheet", observedOn:"2026-02-30" }])).toThrow(/Invalid sourced BOQ rate/);
  });
  it("rejects invalid discipline/kind combinations and unresolved material references", () => {
    const systems: BuildingSystemsModel = { finishMaterials:[], mepComponents:[{ id:"bad", discipline:"electrical", kind:"sprinkler", levelId:"ground", name:"Wrong" }] };
    expect(validateBuildingSystems(demoBuilding, systems).map(issue => issue.code)).toContain("INVALID_MEP_COMPONENT");
  });
  it("requires explicit measured wall finish area rather than treating floor area as wall area", () => {
    const systems: BuildingSystemsModel = {
      finishMaterials: [{ id:"wall-paint", name:"Wall paint", unit:"m2", coveragePerUnit:1 }],
      finishes: [{ id:"wall-finish", levelId:"ground", surface:"wall", roomId:"g-room-east", materialId:"wall-paint" }],
    };
    expect(validateBuildingSystems(demoBuilding, systems).map(issue => issue.code)).toContain("MISSING_FINISH_AREA");
    systems.finishes = [{ id:"wall-finish", levelId:"ground", surface:"wall", roomId:"g-room-east", areaM2:42, materialId:"wall-paint" }];
    expect(validateBuildingSystems(demoBuilding, systems)).toEqual([]);
    expect(calculateBuildingQuantities(demoBuilding, systems).find(row => row.id === "finish:wall-finish")?.quantity).toBe(42);
  });
  it("rejects finish assignments that point across storeys", () => {
    const systems: BuildingSystemsModel = {
      finishMaterials: [{ id:"floor-material", name:"Tile", unit:"m2", coveragePerUnit:1 }],
      finishes: [{ id:"cross-level-finish", levelId:"ground", surface:"floor", roomId:"u-room-west", materialId:"floor-material" }],
    };
    expect(validateBuildingSystems(demoBuilding, systems).map(issue => issue.code)).toContain("FINISH_LEVEL_MISMATCH");
  });
  it("includes hosted openings and stair connection takeoff with explicit bases", () => {
    const rows = calculateBuildingQuantities(demoBuilding);
    expect(rows.find(row => row.id === "opening-count:g-door-main")?.quantity).toBe(1);
    expect(rows.find(row => row.id === "opening-area:g-door-main")?.quantity).toBeCloseTo(0.9 * 2.1);
    expect(rows.find(row => row.id === "stair-count:g-stair-main")?.quantity).toBe(1);
    expect(rows.find(row => row.id === "stair-opening:g-stair-main")?.quantity).toBeCloseTo(2.3 * 3.5);
  });
  it("adds deterministic structural prism quantities to the building takeoff", () => {
    const building = { ...demoBuilding, structural: {
      columns: [{ id:"takeoff-column", levelId:"ground", center:[1,1] as const, width:0.3, depth:0.3, height:3, baseElevation:0 }],
      beams: [{ id:"takeoff-beam", levelId:"ground", start:[1,1] as const, end:[5,1] as const, width:0.2, depth:0.4, baseElevation:3 }],
      foundations: [],
    } };
    const rows = calculateBuildingQuantities(building);
    expect(rows.find(row => row.id === "structural-volume:takeoff-column")?.quantity).toBeCloseTo(0.27);
    expect(rows.find(row => row.id === "structural-volume:takeoff-beam")?.quantity).toBeCloseTo(0.32);
    expect(rows.find(row => row.id === "structural-volume:takeoff-column")?.discipline).toBe("structural");
  });
  it("rejects disconnected, degenerate and non-routed MEP route geometry", () => {
    const component = { id:"route-check", discipline:"electrical" as const, kind:"cable" as const, levelId:"ground", name:"Test route" };
    const disconnected = validateBuildingSystems(demoBuilding, { mepComponents:[{ ...component, route:[
      { start:[0,0,0], end:[1,0,0] }, { start:[2,0,0], end:[3,0,0] },
    ] }] });
    expect(disconnected.map(issue => issue.code)).toContain("DISCONNECTED_MEP_ROUTE");
    const degenerate = validateBuildingSystems(demoBuilding, { mepComponents:[{ ...component, route:[{ start:[0,0,0], end:[0,0,0] }] }] });
    expect(degenerate.map(issue => issue.code)).toContain("DEGENERATE_MEP_ROUTE_SEGMENT");
    const wrongKind = validateBuildingSystems(demoBuilding, { mepComponents:[{ ...component, kind:"light", route:[{ start:[0,0,0], end:[1,0,0] }] }] });
    expect(wrongKind.map(issue => issue.code)).toContain("INVALID_MEP_ROUTE_KIND");
  });
  it("rejects unsupported persisted roof, finish-material and MEP unit values", () => {
    const systems = {
      roofs:[{ id:"roof-invalid-kind", levelId:"ground", kind:"hip" as "gable", bounds:[0,0,4,4] as [number,number,number,number], riseM:1, overhangM:0 }],
      finishMaterials:[{ id:"bad-material-unit", name:"Unknown unit", unit:"litre" as "m2", coveragePerUnit:10 }],
      mepComponents:[{ id:"bad-mep-unit", discipline:"electrical" as const, kind:"cable" as const, levelId:"ground", name:"Cable", unit:"litre" as "m" }],
    };
    const codes = validateBuildingSystems(demoBuilding, systems).map(issue => issue.code);
    expect(codes).toContain("INVALID_ROOF_KIND");
    expect(codes).toContain("INVALID_FINISH_MATERIAL");
    expect(codes).toContain("INVALID_MEP_UNIT");
  });
  it("validates MEP metadata discipline, physical values, phases and explicit quantity units", () => {
    const base = { id:"metadata-check", levelId:"ground", name:"Metadata component" };
    const wrongDiscipline = validateBuildingSystems(demoBuilding, { mepComponents:[{
      ...base, discipline:"electrical", kind:"light", fluid:{ nominalDiameterMm:20 },
    }] });
    expect(wrongDiscipline.map(issue => issue.code)).toContain("MEP_METADATA_DISCIPLINE_MISMATCH");

    const invalidValues = validateBuildingSystems(demoBuilding, { mepComponents:[{
      ...base, discipline:"electrical", kind:"socket",
      electrical:{ voltageV:0, phases:2 as 1 | 3 },
      quantity:4,
    }] });
    expect(invalidValues.map(issue => issue.code)).toContain("INVALID_MEP_PHYSICAL_VALUE");
    expect(invalidValues.map(issue => issue.code)).toContain("INVALID_MEP_PHASE_COUNT");
    expect(invalidValues.map(issue => issue.code)).toContain("MISSING_MEP_QUANTITY_UNIT");
  });
  it("requires traceable BOQ source elements and rejects orphaned rates", () => {
    const row = calculateBuildingQuantities(demoBuilding)[0];
    expect(() => buildBoq([{ ...row, sourceElementIds:[] }], [])).toThrow(/Invalid or duplicate BOQ quantity row/);
    expect(() => buildBoq([{ ...row, sourceElementIds:[row.sourceElementIds[0], row.sourceElementIds[0]] }], [])).toThrow(/Invalid or duplicate BOQ quantity row/);
    expect(() => buildBoq([row], [{
      itemId:"not-a-quantity-row", currency:"INR", ratePerUnit:10,
      sourceName:"User supplied schedule", sourceReference:"Rate sheet rev A", observedOn:"2026-11-21",
    }])).toThrow(/unknown quantity row/);
  });
  it("adds auditable net wall, linear, opening perimeter, stair and roof projected takeoff rows", () => {
    const systems: BuildingSystemsModel = {
      roofs:[{ id:"takeoff-roof", levelId:"ground", kind:"flat", bounds:[0,0,10,8], riseM:0, overhangM:0.5 }],
    };
    const rows = calculateBuildingQuantities(demoBuilding, systems);
    expect(rows.find(row => row.id === "wall-length:g-ext-1")?.quantity).toBeCloseTo(10);
    expect(rows.find(row => row.id === "wall-net-volume:g-ext-1")?.quantity).toBeCloseTo((10 * 3 - 0.9 * 2.1) * 0.2);
    expect(rows.find(row => row.id === "opening-perimeter:g-door-main")?.quantity).toBeCloseTo(6);
    expect(rows.find(row => row.id === "stair-risers:g-stair-main")?.quantity).toBe(16);
    expect(rows.find(row => row.id === "stair-flights:g-stair-main")?.quantity).toBe(2);
    expect(rows.find(row => row.id === "roof-plan:takeoff-roof")?.quantity).toBe(99);
    expect(rows.find(row => row.id === "roof-perimeter:takeoff-roof")?.quantity).toBe(40);
  });
  it("rejects duplicate or invalid BOQ quantity rows and overflowing priced totals", () => {
    const row = calculateBuildingQuantities(demoBuilding)[0];
    expect(() => buildBoq([row, row], [])).toThrow(/duplicate BOQ quantity row/);
    expect(() => buildBoq([{ ...row, quantity:-1 }], [])).toThrow(/Invalid or duplicate BOQ quantity row/);
    expect(() => buildBoq([{ ...row, quantity:1e308 }], [{
      itemId:row.id, currency:"INR", ratePerUnit:1e308, sourceName:"Test source", sourceReference:"Test ref", observedOn:"2026-11-21",
    }])).toThrow(/overflows/);
    const first = { ...row, quantity:1e308 };
    const second = { ...row, id:row.id + "-second", quantity:1e308 };
    expect(() => buildBoq([first, second], [first, second].map(item => ({
      itemId:item.id, currency:"INR" as const, ratePerUnit:1, sourceName:"Test source", sourceReference:"Test ref", observedOn:"2026-11-21",
    })))).toThrow(/subtotal overflows/);
  });
  it("requires routed MEP components to use metre quantities and finish coats to be positive integers", () => {
    const component = { id:"bad-route-unit", discipline:"electrical" as const, kind:"cable" as const, levelId:"ground", name:"Cable", unit:"each" as const, route:[{ start:[0,0,0] as const, end:[1,0,0] as const }] };
    expect(validateBuildingSystems(demoBuilding, { mepComponents:[component] }).map(issue => issue.code)).toContain("MEP_ROUTE_UNIT_MISMATCH");
    const systems: BuildingSystemsModel = {
      finishMaterials:[{ id:"paint", name:"Paint", unit:"m2", coveragePerUnit:10 }],
      finishes:[{ id:"finish", levelId:"ground", surface:"wall", areaM2:10, materialId:"paint", coats:0 }],
    };
    expect(validateBuildingSystems(demoBuilding, systems).map(issue => issue.code)).toContain("INVALID_FINISH_COATS");
  });


  it("keeps slab, foundation, reinforcement, formwork and earthwork quantities explicit and auditable", () => {
    const building = {
      ...demoBuilding,
      structural: {
        columns: [],
        beams: [],
        foundations: [{
          id:"boq-foundation", levelId:"ground", kind:"isolated" as const,
          center:[2,2] as const, width:1.5, depth:1.2, thickness:0.45, baseElevation:-0.45,
        }],
      },
      systems: {
        slabs: [{ id:"boq-slab", levelId:"ground", bounds:[0,0,4,3] as const, elevationM:0, thicknessM:0.15 }],
        constructionTakeoffs: [
          { id:"boq-rebar", category:"reinforcement" as const, item:"Measured reinforcement", unit:"kg" as const, quantity:185, basis:"Approved bar bending schedule total", sourceElementIds:["boq-slab"], sourceReference:"BBS-R01" },
          { id:"boq-formwork", category:"formwork" as const, item:"Measured slab soffit formwork", unit:"m2" as const, quantity:12, basis:"Measured contact area from formwork layout", sourceElementIds:["boq-slab"], sourceReference:"FW-R01" },
          { id:"boq-earthwork", category:"earthwork" as const, item:"Measured foundation excavation", unit:"m3" as const, quantity:2.4, basis:"Surveyed excavation dimensions; working space excluded", sourceElementIds:["boq-foundation"], sourceReference:"EX-R01" },
        ],
      },
    };
    const rows = calculateBuildingQuantities(building);
    expect(rows.find(row => row.id === "slab-area:boq-slab")?.quantity).toBe(12);
    expect(rows.find(row => row.id === "slab-volume:boq-slab")?.quantity).toBeCloseTo(1.8);
    expect(rows.find(row => row.id === "foundation-volume:boq-foundation")?.quantity).toBeCloseTo(0.81);
    expect(rows.find(row => row.id === "construction:boq-rebar")?.quantity).toBe(185);
    expect(rows.find(row => row.id === "construction:boq-formwork")?.quantity).toBe(12);
    expect(rows.find(row => row.id === "construction:boq-earthwork")?.quantity).toBe(2.4);
    expect(rows.find(row => row.id === "construction:boq-rebar")?.basis).toContain("BBS-R01");
  });
});
