import { useMemo, useRef, useState } from "react";
import type { BuildingModel } from "../domain/building";
import { buildBoq, calculateBuildingQuantities, type BoqRate, type MepComponentKind, type MepDiscipline, type RoofKind, type FinishSurface, type ConstructionTakeoff } from "../domain/building-systems";
import { buildingBoqToCsv } from "../domain/building-boq-csv";
import { exportBuildingToIfc4 } from "../domain/ifc4";
import { importGenericIfc4 } from "../domain/ifc4-generic-import";
import { ENGINEERING_DISCLAIMER, ENGINEERING_STATUS_LABEL, GEOMETRY_DISCLAIMER } from "../domain/engineering-status";

const disciplines: Record<MepDiscipline, readonly MepComponentKind[]> = {
  electrical: ["distribution-board", "light", "socket", "switch", "cable"],
  "water-supply": ["pump", "tank", "valve", "pipe", "fixture"],
  drainage: ["pipe", "drain", "fixture"],
  hvac: ["air-handler", "duct", "diffuser", "exhaust-fan"],
  fire: ["detector", "alarm", "sprinkler", "fire-hose", "extinguisher"],
};
const styles = {
  card: { border: "1px solid #dce3da", borderRadius: 7, padding: 10, marginTop: 10, background: "#fff" } as const,
  label: { display: "flex", flexDirection: "column", gap: 4, fontSize: 11, color: "#69756b" } as const,
  input: { width: "100%", boxSizing: "border-box" as const, padding: "6px 7px", border: "1px solid #d7ded5", borderRadius: 5, background: "#fff", color: "#29382f", fontSize: 12 } as const,
  button: { width: "100%", padding: "7px 9px", border: "1px solid #cbd6ca", borderRadius: 5, background: "#f4f7f2", color: "#29382f", fontSize: 11, cursor: "pointer" } as const,
};

export function BuildingSystemsPanel({ building, activeLevelId, onUpdate, onImport }: {
  building: BuildingModel;
  activeLevelId: string;
  onUpdate: (next: BuildingModel) => boolean | void;
  onImport: (next: BuildingModel) => boolean | void;
}) {
  const importInput = useRef<HTMLInputElement>(null);
  const systems = building.systems ?? {};
  const [roofKind, setRoofKind] = useState<RoofKind>("gable");
  const [roofRise, setRoofRise] = useState("2");
  const [overhang, setOverhang] = useState("0.3");
  const [discipline, setDiscipline] = useState<MepDiscipline>("electrical");
  const [componentKind, setComponentKind] = useState<MepComponentKind>("light");
  const [componentName, setComponentName] = useState("Lighting point");
  const [routeStart, setRouteStart] = useState<[string, string, string]>(["0", "0", "0"]);
  const [routeEnd, setRouteEnd] = useState<[string, string, string]>(["3", "0", "0"]);
  const [finishName, setFinishName] = useState("Floor finish");
  const [finishSurface, setFinishSurface] = useState<FinishSurface>("floor");
  const [finishRoomId, setFinishRoomId] = useState("");
  const [finishArea, setFinishArea] = useState("20");
  const [finishCoverage, setFinishCoverage] = useState("1");
  const [finishUnit, setFinishUnit] = useState<"m2" | "each" | "m">("m2");
  const [takeoffCategory, setTakeoffCategory] = useState<ConstructionTakeoff["category"]>("reinforcement");
  const [takeoffItem, setTakeoffItem] = useState("Reinforcement steel");
  const [takeoffQuantity, setTakeoffQuantity] = useState("100");
  const [takeoffUnit, setTakeoffUnit] = useState<ConstructionTakeoff["unit"]>("kg");
  const [takeoffBasis, setTakeoffBasis] = useState("Measured from approved bar bending schedule");
  const [takeoffSource, setTakeoffSource] = useState("BBS / measurement sheet reference");
  const [takeoffElementId, setTakeoffElementId] = useState(building.structural?.foundations[0]?.id ?? building.walls[0]?.id ?? "");
  const [message, setMessage] = useState("");
  const [boqRates, setBoqRates] = useState<BoqRate[]>([]);
  const [rateItemId, setRateItemId] = useState("");
  const [ratePerUnit, setRatePerUnit] = useState("1000");
  const [rateSourceName, setRateSourceName] = useState("");
  const [rateSourceReference, setRateSourceReference] = useState("");
  const [rateObservedOn, setRateObservedOn] = useState(new Date().toISOString().slice(0, 10));
  const quantities = useMemo(() => {
    try { return calculateBuildingQuantities(building, systems); }
    catch (error) { return { error: error instanceof Error ? error.message : "Quantity calculation failed." }; }
  }, [building, systems]);
  const pricedBoq = useMemo(() => {
    if ("error" in quantities) return null;
    try { return buildBoq(quantities, boqRates); }
    catch { return null; }
  }, [quantities, boqRates]);

  function update(patch: Partial<NonNullable<BuildingModel["systems"]>>) {
    const accepted = onUpdate({ ...building, systems: { ...systems, ...patch } });
    setMessage(accepted === false ? "Edit rejected; review the editor validation message." : "Saved to this project");
  }
  function addRoof() {
    const walls = building.walls.filter(wall => wall.levelId === activeLevelId);
    if (!walls.length) { setMessage("Add walls to this level before defining a roof footprint."); return; }
    const xs = walls.flatMap(wall => [wall.start[0], wall.end[0]]);
    const zs = walls.flatMap(wall => [wall.start[1], wall.end[1]]);
    const rise = Number(roofRise), edge = Number(overhang);
    if (!Number.isFinite(rise) || rise < 0 || !Number.isFinite(edge) || edge < 0) { setMessage("Enter non-negative roof rise and overhang in metres."); return; }
    update({ roofs: [...(systems.roofs ?? []), {
      id: `roof-${crypto.randomUUID()}`, levelId: activeLevelId, kind: roofKind,
      bounds: [Math.min(...xs), Math.min(...zs), Math.max(...xs), Math.max(...zs)],
      riseM: rise, overhangM: edge, ...(roofKind === "gable" ? { ridgeDirection: "x" as const } : {}),
    }] });
  }
  function addCeiling() {
    const rooms = building.rooms.filter(room => room.levelId === activeLevelId);
    const regions = rooms.flatMap(room => room.regions?.length ? room.regions : room.boundary?.length ? [{ outer: room.boundary, holes: [] }] : room.bounds ? [{ outer: [[room.bounds[0],room.bounds[1]],[room.bounds[2],room.bounds[1]],[room.bounds[2],room.bounds[3]],[room.bounds[0],room.bounds[3]]] as const, holes: [] }] : []);
    if (!regions.length) { setMessage("Define room boundaries before creating a ceiling."); return; }
    const level = building.levels.find(item => item.id === activeLevelId);
    update({ ceilings: [...(systems.ceilings ?? []), { id: `ceiling-${crypto.randomUUID()}`, levelId: activeLevelId, elevationM: (level?.elevation ?? 0) + (level?.floorToFloor ?? 3) - 0.2, regions }] });
  }
  function addFinish() {
    const area = Number(finishArea), coverage = Number(finishCoverage);
    const needsMeasuredArea = finishSurface === "wall" || !finishRoomId;
    if (!finishName.trim() || (needsMeasuredArea && (!Number.isFinite(area) || area <= 0)) || !Number.isFinite(coverage) || coverage <= 0) { setMessage("Enter a finish name, required measured area and positive coverage."); return; }
    const selectedRoom = finishRoomId ? building.rooms.find(room => room.id === finishRoomId && room.levelId === activeLevelId) : undefined;
    if (finishRoomId && !selectedRoom) { setMessage("Choose a room on the active storey."); return; }
    const materialId = `finish-material-${crypto.randomUUID()}`;
    const finishMaterial = { id: materialId, name: finishName.trim(), unit: finishUnit, coveragePerUnit: coverage, source: "User-authored project input" };
    const finish = {
      id: `finish-${crypto.randomUUID()}`, levelId: activeLevelId, surface: finishSurface, materialId,
      ...((finishSurface !== "wall" && selectedRoom) ? { roomId: selectedRoom.id } : { areaM2: area }),
    };
    update({ finishMaterials: [...(systems.finishMaterials ?? []), finishMaterial], finishes: [...(systems.finishes ?? []), finish] });
  }
  function addConstructionTakeoff() {
    const quantity = Number(takeoffQuantity);
    if (!takeoffItem.trim() || !takeoffBasis.trim() || !takeoffSource.trim() ||
        !Number.isFinite(quantity) || quantity < 0 || !takeoffElementId) {
      setMessage("Construction takeoff requires an item, non-negative measured quantity, basis, source reference and source element.");
      return;
    }
    const takeoff: ConstructionTakeoff = {
      id: `takeoff-${crypto.randomUUID()}`, category: takeoffCategory, item: takeoffItem.trim(),
      unit: takeoffUnit, quantity, basis: takeoffBasis.trim(),
      sourceElementIds: [takeoffElementId], sourceReference: takeoffSource.trim(),
    };
    update({ constructionTakeoffs: [...(systems.constructionTakeoffs ?? []), takeoff] });
  }
  function addMep() {
    if (!componentName.trim()) { setMessage("Enter a component name."); return; }
    const routed = ["cable", "pipe", "duct", "drain"].includes(componentKind);
    const start: [number, number, number] = [Number(routeStart[0]), Number(routeStart[1]), Number(routeStart[2])];
    const end: [number, number, number] = [Number(routeEnd[0]), Number(routeEnd[1]), Number(routeEnd[2])];
    if (routed && (![...start, ...end].every(Number.isFinite) || Math.hypot(end[0] - start[0], end[1] - start[1], end[2] - start[2]) <= 1e-9)) {
      setMessage("Route components require distinct finite start/end XYZ coordinates in metres."); return;
    }
    update({ mepComponents: [...(systems.mepComponents ?? []), {
      id: `mep-${crypto.randomUUID()}`, discipline, kind: componentKind, levelId: activeLevelId,
      name: componentName.trim(),
      ...(routed ? { route: [{ start, end }], unit: "m" as const }
        : { quantity: 1, unit: "each" as const }),
    }] });
  }
  function removeRoof(id: string) { update({ roofs: (systems.roofs ?? []).filter(item => item.id !== id) }); }
  function removeCeiling(id: string) { update({ ceilings: (systems.ceilings ?? []).filter(item => item.id !== id) }); }
  function removeMep(id: string) { update({ mepComponents: (systems.mepComponents ?? []).filter(item => item.id !== id) }); }
  function removeTakeoff(id: string) { update({ constructionTakeoffs: (systems.constructionTakeoffs ?? []).filter(item => item.id !== id) }); }
  function removeFinish(id: string) {
    const finish = (systems.finishes ?? []).find(item => item.id === id);
    if (!finish) return;
    const finishes = (systems.finishes ?? []).filter(item => item.id !== id);
    const materialStillUsed = finishes.some(item => item.materialId === finish.materialId);
    update({
      finishes,
      finishMaterials: materialStillUsed ? systems.finishMaterials : (systems.finishMaterials ?? []).filter(item => item.id !== finish.materialId),
    });
  }
  function addRate() {
    if ("error" in quantities) { setMessage(quantities.error); return; }
    const row = quantities.find(item => item.id === rateItemId);
    const rate = Number(ratePerUnit);
    if (!row) { setMessage("Choose a quantity row before adding a rate."); return; }
    if (!Number.isFinite(rate) || rate < 0) { setMessage("Enter a non-negative rate per unit."); return; }
    if (!rateSourceName.trim() || !rateSourceReference.trim()) { setMessage("Enter the rate source name and reference."); return; }
    if (!/^\d{4}-\d{2}-\d{2}$/.test(rateObservedOn) || Number.isNaN(Date.parse(rateObservedOn))) { setMessage("Enter the rate observation date as YYYY-MM-DD."); return; }
    const next: BoqRate[] = [...boqRates, { itemId: row.id, currency: "INR", ratePerUnit: rate, sourceName: rateSourceName.trim(), sourceReference: rateSourceReference.trim(), observedOn: rateObservedOn }];
    try { buildBoq(quantities, next); }
    catch (error) { setMessage(error instanceof Error ? error.message : "Rate rejected."); return; }
    setBoqRates(next);
    setMessage(`Rate added for ${row.item}. Priced lines keep the entered source only.`);
  }
  function removeRate(itemId: string) { setBoqRates(boqRates.filter(item => item.itemId !== itemId)); }
  function downloadText(filename: string, text: string, type: string) {
    const url = URL.createObjectURL(new Blob([text], { type }));
    const anchor = document.createElement("a");
    anchor.href = url;
    anchor.download = filename;
    anchor.click();
    URL.revokeObjectURL(url);
  }
  function exportQuantities() {
    if ("error" in quantities) { setMessage(quantities.error); return; }
    try {
      const boq = buildBoq(quantities, boqRates);
      downloadText("spatial-home-studio-preliminary-boq.csv", buildingBoqToCsv(boq), "text/csv;charset=utf-8");
      setMessage(boqRates.length
        ? `Preliminary BOQ CSV exported with ${boq.lines.length - boq.unpricedLineCount} of ${boq.lines.length} lines priced and ${boq.unpricedLineCount} left blank.`
        : "Preliminary BOQ CSV exported with measurement basis and source IDs. No rates are entered, so every line is unpriced.");
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "BOQ export failed.");
    }
  }
  function importIfcFile(file: File | undefined) {
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      try {
        const imported = importGenericIfc4(String(reader.result ?? ""));
        const accepted = onImport(imported.building);
        if (accepted === false) { setMessage("IFC import was rejected by the project editor."); return; }
        setMessage(`Imported ${imported.imported.storeys} storeys and ${imported.imported.walls} rectangular walls. ${imported.warnings.join(" ")}`);
      } catch (error) {
        setMessage(error instanceof Error ? error.message : "Generic IFC4 import failed.");
      }
    };
    reader.onerror = () => setMessage("Could not read the selected IFC file.");
    reader.readAsText(file);
  }
  function exportIfc() {
    try {
      const exported = exportBuildingToIfc4(building);
      downloadText("spatial-home-studio.ifc", exported.text, "application/step");
      setMessage("IFC4 semantic preview exported. Product Body geometry and generic third-party IFC import are not yet supported.");
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "IFC4 export failed.");
    }
  }
  const count = (systems.roofs?.length ?? 0) + (systems.ceilings?.length ?? 0) + (systems.finishes?.length ?? 0) + (systems.mepComponents?.length ?? 0);
  const authoredRows: Array<{ id: string; label: string; remove: () => void }> = [
    ...(systems.roofs ?? []).map(roof => ({ id: roof.id, label: `Roof · ${roof.kind} · rise ${roof.riseM} m`, remove: () => removeRoof(roof.id) })),
    ...(systems.ceilings ?? []).map(ceiling => ({ id: ceiling.id, label: `Ceiling · ${ceiling.regions.length} region(s) · ${ceiling.elevationM.toFixed(2)} m`, remove: () => removeCeiling(ceiling.id) })),
    ...(systems.finishes ?? []).map(finish => ({ id: finish.id, label: `Finish · ${finish.surface} · ${systems.finishMaterials?.find(material => material.id === finish.materialId)?.name ?? finish.materialId}`, remove: () => removeFinish(finish.id) })),
    ...(systems.mepComponents ?? []).map(component => ({ id: component.id, label: `MEP · ${component.discipline} · ${component.name}`, remove: () => removeMep(component.id) })),
    ...(systems.constructionTakeoffs ?? []).map(takeoff => ({ id: takeoff.id, label: `Takeoff · ${takeoff.item} · ${takeoff.quantity} ${takeoff.unit}`, remove: () => removeTakeoff(takeoff.id) })),
  ];
  return <section style={styles.card} aria-label="Architectural systems, MEP and quantity takeoff">
    <div style={{ fontSize: 11, fontWeight: 700, letterSpacing: ".06em", color: "#536258" }}>ARCHITECTURAL SYSTEMS & MEP</div>
    <div style={{ fontSize: 11, color: "#69756b", marginTop: 4 }}>{count} authored system elements · level: {building.levels.find(level => level.id === activeLevelId)?.name ?? activeLevelId}</div>
    <div style={{ display: "grid", gap: 7, marginTop: 9 }}>
      <label style={styles.label}>Roof type<select style={styles.input} value={roofKind} onChange={event => setRoofKind(event.target.value as RoofKind)}><option value="gable">Gable</option><option value="mono-pitch">Mono-pitch</option><option value="flat">Flat</option></select></label>
      <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 6 }}>
        <label style={styles.label}>Rise (m)<input style={styles.input} type="number" min="0" step="0.1" value={roofRise} onChange={event => setRoofRise(event.target.value)} /></label>
        <label style={styles.label}>Overhang (m)<input style={styles.input} type="number" min="0" step="0.05" value={overhang} onChange={event => setOverhang(event.target.value)} /></label>
      </div>
      <button type="button" style={styles.button} onClick={addRoof}>Add parametric roof footprint</button>
      <button type="button" style={styles.button} onClick={addCeiling}>Generate ceiling from room regions</button>
    </div>
    <div style={{ borderTop: "1px solid #edf0eb", marginTop: 10, paddingTop: 9, display: "grid", gap: 7 }}>
      <div style={{ fontSize: 11, fontWeight: 650, color: "#536258" }}>FINISH ASSEMBLIES · SIMPLE TAKEOFF</div>
      <label style={styles.label}>Finish name<input style={styles.input} value={finishName} onChange={event => setFinishName(event.target.value)} /></label>
      <label style={styles.label}>Surface<select style={styles.input} value={finishSurface} onChange={event => setFinishSurface(event.target.value as FinishSurface)}><option value="floor">Floor</option><option value="wall">Wall</option><option value="ceiling">Ceiling</option></select></label>
      {finishSurface !== "wall" && <label style={styles.label}>Derive area from room (optional)<select style={styles.input} value={finishRoomId} onChange={event => setFinishRoomId(event.target.value)}><option value="">Use explicit measured area</option>{building.rooms.filter(room => room.levelId === activeLevelId).map(room => <option key={room.id} value={room.id}>{room.name}</option>)}</select></label>}
      <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 6 }}>
        {(!finishRoomId || finishSurface === "wall") && <label style={styles.label}>Measured area (m²)<input style={styles.input} type="number" min="0.01" value={finishArea} onChange={event => setFinishArea(event.target.value)} /></label>}
        <label style={styles.label}>Coverage per unit<input style={styles.input} type="number" min="0.01" value={finishCoverage} onChange={event => setFinishCoverage(event.target.value)} /></label>
      </div>
      <label style={styles.label}>Procurement unit<select style={styles.input} value={finishUnit} onChange={event => setFinishUnit(event.target.value as typeof finishUnit)}><option value="m2">m²</option><option value="each">each</option><option value="m">m</option></select></label>
      <button type="button" style={styles.button} onClick={addFinish}>Add measured finish</button>
    </div>
    <div style={{ borderTop: "1px solid #edf0eb", marginTop: 10, paddingTop: 9, display: "grid", gap: 7 }}>
      <div style={{ fontSize: 11, fontWeight: 650, color: "#536258" }}>MEASURED CONSTRUCTION TAKEOFFS · PRELIMINARY</div>
      <label style={styles.label}>Category<select style={styles.input} value={takeoffCategory} onChange={event => setTakeoffCategory(event.target.value as ConstructionTakeoff["category"])}><option value="reinforcement">Reinforcement</option><option value="formwork">Formwork</option><option value="earthwork">Earthwork</option></select></label>
      <label style={styles.label}>Item<input style={styles.input} value={takeoffItem} onChange={event => setTakeoffItem(event.target.value)} /></label>
      <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 6 }}>
        <label style={styles.label}>Measured quantity<input style={styles.input} type="number" min="0" value={takeoffQuantity} onChange={event => setTakeoffQuantity(event.target.value)} /></label>
        <label style={styles.label}>Unit<select style={styles.input} value={takeoffUnit} onChange={event => setTakeoffUnit(event.target.value as ConstructionTakeoff["unit"])}><option value="kg">kg</option><option value="m">m</option><option value="m2">m²</option><option value="m3">m³</option><option value="each">each</option></select></label>
      </div>
      <label style={styles.label}>Source model element<select style={styles.input} value={takeoffElementId} onChange={event => setTakeoffElementId(event.target.value)}>{[...building.walls.map(item => ({id:item.id,label:"Wall · "+item.id})),...building.openings.map(item => ({id:item.id,label:"Opening · "+item.id})),...building.stairs.map(item => ({id:item.id,label:"Stair · "+item.id})),...(building.structural?[...building.structural.columns,...building.structural.beams,...building.structural.foundations].map(item => ({id:item.id,label:"Structural · "+item.id})):[]),...(systems.slabs??[]).map(item => ({id:item.id,label:"Slab · "+item.id}))].map(item => <option key={item.id} value={item.id}>{item.label}</option>)}</select></label>
      <label style={styles.label}>Measurement basis<input style={styles.input} value={takeoffBasis} onChange={event => setTakeoffBasis(event.target.value)} /></label>
      <label style={styles.label}>Source document / revision<input style={styles.input} value={takeoffSource} onChange={event => setTakeoffSource(event.target.value)} /></label>
      <button type="button" style={styles.button} onClick={addConstructionTakeoff}>Add sourced measured takeoff</button>
      <div style={{ fontSize: 10, color: "#9a6427" }}>No reinforcement, formwork or excavation quantity is inferred from incomplete geometry. Enter measured values and identify their source.</div>
    </div>
    <div style={{ borderTop: "1px solid #edf0eb", marginTop: 10, paddingTop: 9, display: "grid", gap: 7 }}>
      <div style={{ fontSize: 11, fontWeight: 650, color: "#536258" }}>MEP COMPONENT REGISTER</div>
      <label style={styles.label}>Discipline<select style={styles.input} value={discipline} onChange={event => { const next = event.target.value as MepDiscipline; setDiscipline(next); setComponentKind(disciplines[next][0]); }}><option value="electrical">Electrical</option><option value="water-supply">Water supply</option><option value="drainage">Drainage</option><option value="hvac">HVAC</option><option value="fire">Fire systems</option></select></label>
      <label style={styles.label}>Component type<select style={styles.input} value={componentKind} onChange={event => setComponentKind(event.target.value as MepComponentKind)}>{disciplines[discipline].map(kind => <option key={kind} value={kind}>{kind}</option>)}</select></label>
      <label style={styles.label}>Component name<input style={styles.input} value={componentName} onChange={event => setComponentName(event.target.value)} /></label>
      {["cable", "pipe", "duct", "drain"].includes(componentKind) && <div style={{ display: "grid", gap: 6 }}>
        <div style={{ fontSize: 10, color: "#69756b" }}>Route coordinates · model metres (geometric length only)</div>
        <div style={{ display: "grid", gridTemplateColumns: "repeat(3,minmax(0,1fr))", gap: 5 }}>{routeStart.map((value,index) => <label key={"start-"+index} style={styles.label}>Start {"XYZ"[index]}<input style={styles.input} type="number" value={value} onChange={event => setRouteStart(current => current.map((item,i) => i === index ? event.target.value : item) as [string,string,string])} /></label>)}</div>
        <div style={{ display: "grid", gridTemplateColumns: "repeat(3,minmax(0,1fr))", gap: 5 }}>{routeEnd.map((value,index) => <label key={"end-"+index} style={styles.label}>End {"XYZ"[index]}<input style={styles.input} type="number" value={value} onChange={event => setRouteEnd(current => current.map((item,i) => i === index ? event.target.value : item) as [string,string,string])} /></label>)}</div>
      </div>}
      <button type="button" style={styles.button} onClick={addMep}>Add MEP component</button>
    </div>
    <div style={{ borderTop: "1px solid #edf0eb", marginTop: 10, paddingTop: 9, display: "grid", gap: 6 }}>
      <div style={{ fontSize: 11, fontWeight: 650, color: "#536258" }}>AUTHORED SYSTEM ELEMENTS</div>
      <div style={{ fontSize: 10, color: "#69756b" }}>Remove elements from this storey or building. Removal goes through the same validated edit and undo history.</div>
      {authoredRows.length === 0 && <div style={{ fontSize: 10, color: "#8a958c" }}>No authored roofs, ceilings, finishes, MEP components or takeoffs.</div>}
      {authoredRows.map(row => <div key={row.id} style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 8, fontSize: 10, color: "#29382f" }}>
        <span style={{ overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{row.label}</span>
        <button type="button" onClick={row.remove} aria-label={`Remove ${row.label}`} style={{ ...styles.button, width: "auto", padding: "3px 7px" }}>Remove</button>
      </div>)}
    </div>
    <div style={{ borderTop: "1px solid #edf0eb", marginTop: 10, paddingTop: 9 }}>
      <div style={{ fontSize: 11, fontWeight: 650, color: "#536258" }}>PRELIMINARY QUANTITY SCHEDULE</div>
      {"error" in quantities ? <div role="alert" style={{ color: "#9a3d32", fontSize: 11, marginTop: 5 }}>{quantities.error}</div> : <>
        <div style={{ fontSize: 11, color: "#69756b", margin: "5px 0" }}>{quantities.length} measurable rows · {boqRates.length} sourced rate(s) · unpriced lines stay blank</div>
        <div style={{ display: "grid", gap: 7, padding: 8, border: "1px solid #e6ece3", borderRadius: 6, background: "#fbfcfa" }}>
          <div style={{ fontSize: 10, fontWeight: 650, color: "#536258" }}>SOURCED RATES (OPTIONAL · THIS SESSION ONLY)</div>
          <label style={styles.label}>Quantity row<select style={styles.input} value={rateItemId} onChange={event => setRateItemId(event.target.value)}><option value="">Choose a measured row</option>{quantities.map(row => <option key={row.id} value={row.id}>{row.item} · {row.quantity.toFixed(3)} {row.unit}</option>)}</select></label>
          <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 6 }}>
            <label style={styles.label}>Rate per unit (INR)<input style={styles.input} type="number" min="0" step="0.01" value={ratePerUnit} onChange={event => setRatePerUnit(event.target.value)} /></label>
            <label style={styles.label}>Observed on<input style={styles.input} type="date" value={rateObservedOn} onChange={event => setRateObservedOn(event.target.value)} /></label>
          </div>
          <label style={styles.label}>Rate source name<input style={styles.input} value={rateSourceName} onChange={event => setRateSourceName(event.target.value)} placeholder="e.g. Regional schedule of rates" /></label>
          <label style={styles.label}>Source reference<input style={styles.input} value={rateSourceReference} onChange={event => setRateSourceReference(event.target.value)} placeholder="e.g. Item 4.12, 2025 edition" /></label>
          <button type="button" style={styles.button} onClick={addRate}>Add source-referenced rate</button>
          {boqRates.length > 0 && <div style={{ fontSize: 10, color: "#536258" }}>Priced subtotal: <strong>{pricedBoq ? pricedBoq.pricedSubtotal.toFixed(2) : "unavailable"} INR</strong> · {pricedBoq ? pricedBoq.unpricedLineCount : "?"} line(s) unpriced</div>}
          {boqRates.map(rate => <div key={rate.itemId} style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 8, fontSize: 10, color: "#29382f" }}>
            <span style={{ overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{rate.ratePerUnit} INR · {rate.sourceName} ({rate.observedOn})</span>
            <button type="button" onClick={() => removeRate(rate.itemId)} aria-label={`Remove rate for ${rate.itemId}`} style={{ ...styles.button, width: "auto", padding: "3px 7px" }}>Remove</button>
          </div>)}
          <div style={{ fontSize: 10, color: "#9a6427" }}>Rates are typed by you for this session and are not saved with the project. A priced line is not a certified estimate, quotation or code-compliant rate.</div>
        </div>
        <button type="button" style={styles.button} onClick={exportQuantities}>Export quantity / BOQ CSV</button>
        <button type="button" style={styles.button} onClick={exportIfc}>Export IFC4 semantic preview</button>
        <button type="button" style={styles.button} onClick={() => importInput.current?.click()}>Import generic IFC4 (storeys + walls)</button>
        <input ref={importInput} type="file" accept=".ifc,application/step" style={{ display: "none" }} onChange={event => { importIfcFile(event.currentTarget.files?.[0]); event.currentTarget.value = ""; }} />
      </>}
      <div role="note" aria-label="Preliminary engineering and geometry disclaimer" style={{ fontSize: 10, lineHeight: 1.5, color: "#8a5427", marginTop: 7, padding: 8, border: "1px solid #e8d7b8", borderRadius: 5, background: "#fffaf1" }}><strong>{ENGINEERING_STATUS_LABEL}</strong><div>{ENGINEERING_DISCLAIMER}</div><div style={{ marginTop: 4 }}>{GEOMETRY_DISCLAIMER}</div><div style={{ marginTop: 4 }}>Quantities are measurement aids, not certified BOQ or cost estimates. No statutory measurement rules, MEP sizing, fire strategy, labor, reinforcement design or professional approval is implied.</div></div>
    </div>
    {message && <div role="status" style={{ fontSize: 10, color: "#536258", marginTop: 8 }}>{message}</div>}
  </section>;
}
