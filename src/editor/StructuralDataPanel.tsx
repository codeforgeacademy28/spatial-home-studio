import { useRef, useState } from "react";
import type { BuildingModel } from "../domain/building";
import type { StructuralElementKind, StructuralMemberEnd, StructuralLoadCaseCategory, StructuralLoadKind, StructuralMaterialCategory, StructuralModel } from "../domain/structural-model";
import { diagnoseStructuralAnalysisReadiness } from "../domain/structural-analysis-readiness";
import { calculateStructuralLocalAxes } from "../domain/structural-frame-input";
import { generateStructuralSelfWeightLoadCase } from "../domain/structural-self-weight";
import { calculateStructuralQuantitySchedule } from "../domain/structural-model";
import { structuralQuantityScheduleToCsv } from "../domain/structural-quantities-csv";
import { removeStructuralLoadCase, removeStructuralLoadCombination, removeStructuralMaterial, removeStructuralSection } from "../domain/structural-library";
import { ENGINEERING_DISCLAIMER, ENGINEERING_STATUS_LABEL } from "../domain/engineering-status";

type MemberSelection = { kind: StructuralElementKind; id: string } | null;

interface StructuralDataPanelProps {
  building: BuildingModel;
  selectedMember: MemberSelection;
  selectedNodeId: string | null;
  onUpdate: (model: StructuralModel) => boolean;
}

const emptyModel = (): StructuralModel => ({ columns: [], beams: [], foundations: [] });

export function StructuralDataPanel({ building, selectedMember, selectedNodeId, onUpdate }: StructuralDataPanelProps) {
  const model = building.structural ?? emptyModel();
  const readinessIssues = diagnoseStructuralAnalysisReadiness(model, building.levels);
  const readinessBlockers = readinessIssues.filter(issue => issue.severity === "blocker");
  const readinessWarnings = readinessIssues.filter(issue => issue.severity === "warning");
  let quantitySchedule: ReturnType<typeof calculateStructuralQuantitySchedule> | null = null;
  let quantityScheduleError: string | null = null;
  try {
    quantitySchedule = calculateStructuralQuantitySchedule(model, building.levels);
  } catch (quantityError) {
    quantityScheduleError = quantityError instanceof Error ? quantityError.message : "Structural quantities could not be calculated.";
  }
  const [materialName, setMaterialName] = useState("");
  const [editingMaterialId, setEditingMaterialId] = useState<string | null>(null);
  const [materialCategory, setMaterialCategory] = useState<StructuralMaterialCategory>("concrete");
  const [density, setDensity] = useState("");
  const [elasticModulus, setElasticModulus] = useState("");
  const [poissonRatio, setPoissonRatio] = useState("");
  const [compressiveStrength, setCompressiveStrength] = useState("");
  const [tensileStrength, setTensileStrength] = useState("");
  const [yieldStrength, setYieldStrength] = useState("");
  const [materialSource, setMaterialSource] = useState("");
  const [sectionName, setSectionName] = useState("");
  const [editingSectionId, setEditingSectionId] = useState<string | null>(null);
  const [sectionArea, setSectionArea] = useState("");
  const [sectionIy, setSectionIy] = useState("");
  const [sectionIz, setSectionIz] = useState("");
  const [sectionJ, setSectionJ] = useState("");
  const [sectionSource, setSectionSource] = useState("");
  const [gravity, setGravity] = useState("9.80665");
  const [caseName, setCaseName] = useState("");
  const [editingLoadCaseId, setEditingLoadCaseId] = useState<string | null>(null);
  const [caseCategory, setCaseCategory] = useState<StructuralLoadCaseCategory>("dead");
  const [selectedCaseId, setSelectedCaseId] = useState("");
  const [loadKind, setLoadKind] = useState<StructuralLoadKind>("point-force");
  const [loadComponents, setLoadComponents] = useState<[string, string, string]>(["0", "0", "0"]);
  const [memberLoadPosition, setMemberLoadPosition] = useState("0.5");
  const [varyingDistributedLoad, setVaryingDistributedLoad] = useState(false);
  const [loadEndComponents, setLoadEndComponents] = useState<[string, string, string]>(["0", "0", "0"]);
  const [combinationName, setCombinationName] = useState("");
  const [combinationCaseId, setCombinationCaseId] = useState("");
  const [combinationFactor, setCombinationFactor] = useState("1");
  const [combinationFactors, setCombinationFactors] = useState<Array<{ loadCaseId: string; factor: number }>>([]);
  const [error, setError] = useState<string | null>(null);
  const materialDetailsRef = useRef<HTMLDetailsElement>(null);
  const sectionDetailsRef = useRef<HTMLDetailsElement>(null);
  const loadCaseDetailsRef = useRef<HTMLDetailsElement>(null);

  function commit(next: StructuralModel, message: string): boolean {
    if (!onUpdate(next)) { setError(message); return false; }
    setError(null);
    return true;
  }

  function addMaterial() {
    const numeric = [density, elasticModulus, poissonRatio].map(Number);
    const optional = [compressiveStrength, tensileStrength, yieldStrength].map(value => value.trim() ? Number(value) : undefined);
    if (!materialName.trim() || !numeric.every(Number.isFinite) || ![...optional.filter((value): value is number => value !== undefined)].every(Number.isFinite)) {
      setError("Enter a material name and finite SI material properties.");
      return;
    }
    const [densityKgPerM3, elasticModulusPa, nu] = numeric;
    const [fc, ft, fy] = optional;
    const material = {
      id: editingMaterialId ?? `material-${crypto.randomUUID()}`,
      name: materialName.trim(),
      category: materialCategory,
      densityKgPerM3,
      elasticModulusPa,
      poissonRatio: nu,
      ...(fc === undefined ? {} : { compressiveStrengthPa: fc }),
      ...(ft === undefined ? {} : { tensileStrengthPa: ft }),
      ...(fy === undefined ? {} : { yieldStrengthPa: fy }),
      ...(materialSource.trim() ? { source: materialSource.trim() } : {}),
    };
    const materials = model.materials ?? [];
    const nextMaterials = editingMaterialId
      ? materials.map(item => item.id === editingMaterialId ? material : item)
      : [...materials, material];
    if (commit({ ...model, materials: nextMaterials }, "Material rejected. Check positive density/modulus, Poisson ratio and optional strengths.")) {
      setMaterialName("");
      setEditingMaterialId(null);
    }
  }

  function assignMaterial(materialId: string) {
    if (!selectedMember) return;
    const collection = selectedMember.kind === "column" ? "columns" : selectedMember.kind === "beam" ? "beams" : "foundations";
    const next = {
      ...model,
      [collection]: model[collection].map(item => item.id === selectedMember.id
        ? { ...item, ...(materialId ? { materialId } : { materialId: undefined }) }
        : item),
    };
    commit(next, "Material assignment rejected. Check the selected member and material reference.");
  }

  function addSection() {
    const values = [sectionArea, sectionIy, sectionIz, sectionJ].map(Number);
    if (!sectionName.trim() || !values.every(value => Number.isFinite(value) && value > 0)) {
      setError("Enter a section name and positive finite SI section properties.");
      return;
    }
    const [areaM2, inertiaYM4, inertiaZM4, torsionalConstantM4] = values;
    const section = {
      id: editingSectionId ?? `section-${crypto.randomUUID()}`,
      name: sectionName.trim(),
      areaM2,
      inertiaYM4,
      inertiaZM4,
      torsionalConstantM4,
      ...(sectionSource.trim() ? { source: sectionSource.trim() } : {}),
    };
    const sections = model.sections ?? [];
    const nextSections = editingSectionId
      ? sections.map(item => item.id === editingSectionId ? section : item)
      : [...sections, section];
    if (commit({ ...model, sections: nextSections }, "Section rejected. Check positive finite area, inertias and torsional constant.")) {
      setSectionName("");
      setEditingSectionId(null);
    }
  }

  function assignSection(sectionId: string) {
    if (!selectedMember || selectedMember.kind === "foundation") return;
    const collection = selectedMember.kind === "column" ? "columns" : "beams";
    const next = {
      ...model,
      [collection]: model[collection].map(item => item.id === selectedMember.id
        ? { ...item, ...(sectionId ? { sectionId } : { sectionId: undefined }) }
        : item),
    };
    commit(next, "Section assignment rejected. Check the selected member and section reference.");
  }

  function updateSelectedLocalAxisRoll(degreesText: string) {
    if (!selectedMember || selectedMember.kind === "foundation") return;
    const degrees = Number(degreesText);
    if (!Number.isFinite(degrees)) { setError("Local-axis roll must be a finite angle in degrees."); return; }
    const collection = selectedMember.kind === "column" ? "columns" : "beams";
    const radians = degrees * Math.PI / 180;
    const next = {
      ...model,
      [collection]: model[collection].map(item => item.id === selectedMember.id
        ? { ...item, localAxisRollRadians: radians }
        : item),
    };
    commit(next, "Local-axis orientation could not be saved.");
  }

  function updateMemberEndRelease(memberEnd: StructuralMemberEnd, axis: "rx" | "ry" | "rz", released: boolean) {
    if (!selectedMember || selectedMember.kind === "foundation") return;
    const connection = (model.connections ?? []).find(item =>
      item.memberId === selectedMember.id && item.memberEnd === memberEnd,
    );
    if (!connection) { setError("Create and attach a structural node at this member end before editing its release."); return; }
    const connections = (model.connections ?? []).map(item => item.id === connection.id
      ? { ...item, endReleases: { rx: false, ry: false, rz: false, ...item.endReleases, [axis]: released } }
      : item);
    commit({ ...model, connections }, "Member-end release rejected by structural model validation.");
  }

  function exportStructuralQuantities() {
    if (!quantitySchedule) return;
    const blob = new Blob([structuralQuantityScheduleToCsv(quantitySchedule)], { type: "text/csv;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = `spatial-home-studio-structural-quantities-${building.id}.csv`;
    document.body.appendChild(link);
    link.click();
    link.remove();
    window.setTimeout(() => URL.revokeObjectURL(url), 0);
  }

  function generateSelfWeight() {
    const gravityValue = Number(gravity);
    const result = generateStructuralSelfWeightLoadCase(model, building.levels, {
      gravityMPerS2: gravityValue,
    });
    if (!result.ok) {
      setError(result.issues.map(issue => issue.message).join(" "));
      return;
    }
    if (commit(result.model, "Generated self-weight case could not be saved.")) {
      setSelectedCaseId(result.loadCase.id);
    }
  }

  function addLoadCase() {
    if (!caseName.trim()) { setError("Enter a load case name."); return; }
    const existing = model.loadCases ?? [];
    const loadCase = editingLoadCaseId
      ? existing.find(item => item.id === editingLoadCaseId)
      : undefined;
    if (editingLoadCaseId && !loadCase) { setError("The load case being edited no longer exists."); return; }
    const nextCase = {
      id: editingLoadCaseId ?? `load-case-${crypto.randomUUID()}`,
      name: caseName.trim(),
      category: caseCategory,
      loads: loadCase?.loads ?? [],
    };
    const loadCases = editingLoadCaseId
      ? existing.map(item => item.id === editingLoadCaseId ? nextCase : item)
      : [...existing, nextCase];
    if (commit({ ...model, loadCases }, "Load case could not be saved.")) {
      setSelectedCaseId(nextCase.id);
      setCaseName("");
      setEditingLoadCaseId(null);
    }
  }

  function editMaterial(id: string) {
    if (materialDetailsRef.current) materialDetailsRef.current.open = true;
    const item = model.materials?.find(value => value.id === id);
    if (!item) return;
    setEditingMaterialId(item.id);
    setMaterialName(item.name);
    setMaterialCategory(item.category);
    setDensity(String(item.densityKgPerM3));
    setElasticModulus(String(item.elasticModulusPa));
    setPoissonRatio(String(item.poissonRatio));
    setCompressiveStrength(item.compressiveStrengthPa === undefined ? "" : String(item.compressiveStrengthPa));
    setTensileStrength(item.tensileStrengthPa === undefined ? "" : String(item.tensileStrengthPa));
    setYieldStrength(item.yieldStrengthPa === undefined ? "" : String(item.yieldStrengthPa));
    setMaterialSource(item.source ?? "");
  }

  function deleteMaterial(id: string) {
    const result = removeStructuralMaterial(model, id);
    if (!result.ok) { setError(result.issues[0].message); return; }
    if (commit(result.model, "Material could not be deleted.")) {
      if (editingMaterialId === id) setEditingMaterialId(null);
    }
  }

  function editSection(id: string) {
    if (sectionDetailsRef.current) sectionDetailsRef.current.open = true;
    const item = model.sections?.find(value => value.id === id);
    if (!item) return;
    setEditingSectionId(item.id);
    setSectionName(item.name);
    setSectionArea(String(item.areaM2));
    setSectionIy(String(item.inertiaYM4));
    setSectionIz(String(item.inertiaZM4));
    setSectionJ(String(item.torsionalConstantM4));
    setSectionSource(item.source ?? "");
  }

  function deleteSection(id: string) {
    const result = removeStructuralSection(model, id);
    if (!result.ok) { setError(result.issues[0].message); return; }
    if (commit(result.model, "Section could not be deleted.")) {
      if (editingSectionId === id) setEditingSectionId(null);
    }
  }

  function editLoadCase(id: string) {
    if (loadCaseDetailsRef.current) loadCaseDetailsRef.current.open = true;
    const item = model.loadCases?.find(value => value.id === id);
    if (!item) return;
    setEditingLoadCaseId(item.id);
    setCaseName(item.name);
    setCaseCategory(item.category);
    setSelectedCaseId(item.id);
  }

  function deleteLoadCase(id: string) {
    const result = removeStructuralLoadCase(model, id);
    if (!result.ok) { setError(result.issues[0].message); return; }
    if (commit(result.model, "Load case could not be deleted.")) {
      if (selectedCaseId === id) setSelectedCaseId("");
      if (editingLoadCaseId === id) setEditingLoadCaseId(null);
    }
  }

  function deleteCombination(id: string) {
    const result = removeStructuralLoadCombination(model, id);
    if (!result.ok) { setError(result.issues[0].message); return; }
    commit(result.model, "Load combination could not be deleted.");
  }

  function addLoad() {
    const targetKind: "node" | "member" | null = selectedNodeId ? "node" : selectedMember ? "member" : null;
    const targetId = selectedNodeId ?? selectedMember?.id;
    const loadCase = model.loadCases?.find(item => item.id === selectedCaseId);
    const values = loadComponents.map(Number);
    const endValues = loadEndComponents.map(Number);
    if (!targetKind || !targetId) { setError("Select a structural node or member before adding a load."); return; }
    if (!loadCase) { setError("Create or select a load case first."); return; }
    const kind: StructuralLoadKind = targetKind === "node"
      ? loadKind === "distributed-force" ? "point-force" : loadKind
      : loadKind === "moment" ? "distributed-force" : loadKind;
    const variableIntensity = targetKind === "member" && kind === "distributed-force" && varyingDistributedLoad;
    const hasNonZeroStart = values.some(value => Math.abs(value) >= 1e-12);
    const hasNonZeroEnd = variableIntensity && endValues.some(value => Math.abs(value) >= 1e-12);
    if (!values.every(Number.isFinite) || (variableIntensity && !endValues.every(Number.isFinite)) ||
        (!hasNonZeroStart && !hasNonZeroEnd)) {
      setError("Enter finite global X/Y/Z components and at least one non-zero start/end line-load vector.");
      return;
    }
    const positionRatio = Number(memberLoadPosition);
    if (targetKind === "member" && kind === "point-force" &&
        (!memberLoadPosition.trim() || !Number.isFinite(positionRatio) || positionRatio < 0 || positionRatio > 1)) {
      setError("Member point-force position must be a finite ratio from 0 to 1 measured from the member start.");
      return;
    }
    const load = {
      id: `load-${crypto.randomUUID()}`, targetKind, targetId, kind,
      components: values as [number, number, number],
      ...(targetKind === "member" && kind === "point-force" ? { positionRatio } : {}),
      ...(variableIntensity ? { endComponents: endValues as [number, number, number] } : {}),
    };
    const next = { ...model, loadCases: (model.loadCases ?? []).map(item => item.id === loadCase.id ? { ...item, loads: [...item.loads, load] } : item) };
    if (commit(next, "Load rejected. Check target type, load kind and vector components.")) setLoadComponents(["0", "0", "0"]);
  }

  function queueCombinationFactor() {
    const factor = Number(combinationFactor);
    if (!combinationCaseId || !Number.isFinite(factor) || factor === 0 || combinationFactors.some(item => item.loadCaseId === combinationCaseId)) {
      setError("Choose a load case and enter a finite, non-zero factor only once.");
      return;
    }
    setCombinationFactors(items => [...items, { loadCaseId: combinationCaseId, factor }]);
    setError(null);
  }

  function addCombination() {
    if (!combinationName.trim() || combinationFactors.length === 0) { setError("Enter a combination name and add at least one factor."); return; }
    const combination = { id: `load-combination-${crypto.randomUUID()}`, name: combinationName.trim(), factors: combinationFactors };
    if (commit({ ...model, loadCombinations: [...(model.loadCombinations ?? []), combination] }, "Load combination rejected by model validation.")) { setCombinationName(""); setCombinationFactors([]); }
  }

  const selectedSectionId = selectedMember && selectedMember.kind !== "foundation"
    ? (selectedMember.kind === "column" ? model.columns.find(item => item.id === selectedMember.id) : model.beams.find(item => item.id === selectedMember.id))?.sectionId ?? ""
    : "";
  const selectedMaterialId = selectedMember
    ? (selectedMember.kind === "column" ? model.columns.find(item => item.id === selectedMember.id)
      : selectedMember.kind === "beam" ? model.beams.find(item => item.id === selectedMember.id)
      : model.foundations.find(item => item.id === selectedMember.id))?.materialId ?? ""
    : "";

  return <section className="plan-structural-data" aria-label="Structural materials and loading">
    <div className="plan-inspector-heading"><strong>Analysis readiness</strong><span>Preflight only</span></div>
    <div role="status" aria-live="polite" style={{ display: "flex", flexDirection: "column", gap: 4, padding: 9, border: "1px solid #e0e7de", borderRadius: 6, background: "#f8faf7", color: "#607064", fontSize: 9 }}>
      <strong style={{ color: readinessBlockers.length === 0 ? "#45634b" : "#8a5427" }}>{readinessBlockers.length === 0 ? "No input blockers detected" : `${readinessBlockers.length} input blocker(s)`}</strong>
      <span>{readinessWarnings.length} warning(s). Passing this check does not prove structural stability, adequacy or code compliance.</span>
    </div>
    {readinessIssues.length > 0 && <ul aria-label="Structural analysis readiness diagnostics" style={{ display: "flex", flexDirection: "column", gap: 7, margin: "7px 0 10px", paddingLeft: 18, color: "#66766a", fontSize: 9, lineHeight: 1.45 }}>
      {readinessIssues.map((issue, index) => <li key={issue.code + issue.elementId + index}>
        <strong style={{ display: "block", color: issue.severity === "blocker" ? "#8a5427" : "#536b79" }}>{issue.severity === "blocker" ? "Blocked" : "Review"} · {issue.code.replaceAll("_", " ").toLowerCase()}</strong>
        <span>{issue.message}</span>
      </li>)}
    </ul>}
    <div className="plan-help">Preflight is not a solver. Independent benchmarks, mechanism detection and qualified engineer review are required before analysis results can be trusted.</div>
    <div role="note" aria-label="Structural engineering status" style={{ margin: "8px 0", padding: 9, border: "1px solid #e8d7b8", borderRadius: 6, background: "#fffaf1", color: "#805326", fontSize: 10, lineHeight: 1.5 }}><strong>{ENGINEERING_STATUS_LABEL}</strong><div>{ENGINEERING_DISCLAIMER}</div></div><div className="plan-inspector-heading"><strong>Structural quantities</strong><span>Preliminary</span></div>
    {quantitySchedule ? <>
      <div role="status" aria-label="Structural quantity summary" style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 7, padding: 9, border: "1px solid #e0e7de", borderRadius: 6, background: "#f8faf7", color: "#536b79", fontSize: 10 }}>
        <span>Columns: <strong>{quantitySchedule.totals.columnCount}</strong></span>
        <span>Beams: <strong>{quantitySchedule.totals.beamCount}</strong></span>
        <span>Foundations: <strong>{quantitySchedule.totals.foundationCount}</strong></span>
        <span>Prism volume: <strong>{quantitySchedule.totals.volume.toFixed(3)} m³</strong></span>
        <span>Known material mass: <strong>{quantitySchedule.totals.knownMassKg.toFixed(1)} kg</strong></span>
        <span>Unassigned material: <strong>{quantitySchedule.totals.elementsWithoutMaterial}</strong></span>
      </div>
      <button type="button" onClick={exportStructuralQuantities}>Export structural quantity CSV</button>
      <p className="plan-help">Mass is volume × explicitly assigned material density only. Missing materials are excluded and counted; no material is inferred. This preliminary prism schedule excludes junction overlap, openings, reinforcement, waste, slabs, walls, finishes and excavation. It is not a complete BOQ or construction estimate.</p>
    </> : <p className="plan-error" role="status">Structural quantity schedule unavailable: {quantityScheduleError}</p>}
    <div className="plan-inspector-heading"><strong>Materials & loading</strong><span>SI units</span></div>
    {selectedMember && <label>Assigned material
      <select aria-label="Assigned structural material" value={selectedMaterialId} onChange={event => assignMaterial(event.target.value)}>
        <option value="">Unassigned</option>
        {(model.materials ?? []).map(item => <option key={item.id} value={item.id}>{item.name} · {item.category}</option>)}
      </select>
    </label>}
    {selectedMember && selectedMember.kind !== "foundation" && <label>Assigned analytical section
      <select aria-label="Assigned analytical section" value={selectedSectionId} onChange={event => assignSection(event.target.value)}>
        <option value="">Unassigned</option>
        {(model.sections ?? []).map(item => <option key={item.id} value={item.id}>{item.name}</option>)}
      </select>
    </label>}
    {selectedMember && selectedMember.kind !== "foundation" && (() => {
      const member = selectedMember.kind === "column"
        ? model.columns.find(item => item.id === selectedMember.id)
        : model.beams.find(item => item.id === selectedMember.id);
      if (!member) return null;
      const ends: StructuralMemberEnd[] = selectedMember.kind === "column" ? ["base", "top"] : ["start", "end"];
      const endpointNode = (end: StructuralMemberEnd) => {
        const connection = (model.connections ?? []).find(item => item.memberId === selectedMember.id && item.memberEnd === end);
        return (model.nodes ?? []).find(node => node.id === connection?.nodeId);
      };
      const startNode = endpointNode(ends[0]);
      const endNode = endpointNode(ends[1]);
      let localAxes: ReturnType<typeof calculateStructuralLocalAxes> | null = null;
      if (startNode && endNode) {
        try {
          localAxes = calculateStructuralLocalAxes(
            [startNode.position[0], startNode.elevation, startNode.position[1]],
            [endNode.position[0], endNode.elevation, endNode.position[1]],
            member.localAxisRollRadians ?? 0,
          );
        } catch {
          // Invalid or coincident endpoints must not crash the inspector render.
          localAxes = null;
        }
      }
      const rollDegrees = (member.localAxisRollRadians ?? 0) * 180 / Math.PI;
      const vectorText = (vector: readonly number[]) => vector.map(value => value.toFixed(3)).join(", ");
      return <div className="plan-structural-member-orientation">
        <label>Local-axis roll (degrees)
          <input aria-label="Structural local-axis roll in degrees" type="number" step="0.1" value={String(Number(rollDegrees.toFixed(6)))} onChange={event => updateSelectedLocalAxisRoll(event.target.value)} />
        </label>
        <p className="plan-help">Roll is measured about the member's local +X axis. The canonical model stores radians; the editor displays degrees.</p>
        <div className="plan-help" aria-label="Calculated structural member local-axis triad" data-testid="structural-local-axis-triad">
          <strong>Calculated local axes (global X, Y, Z)</strong>
          {localAxes
            ? <><span>+X: [{vectorText(localAxes.x)}]</span><span>+Y: [{vectorText(localAxes.y)}]</span><span>+Z: [{vectorText(localAxes.z)}]</span></>
            : <span>Attach valid, non-coincident explicit nodes to both member ends to calculate the triad.</span>}
        </div>
        <strong>Member-end rotational releases</strong>
        {ends.map(end => {
          const connection = (model.connections ?? []).find(item => item.memberId === selectedMember.id && item.memberEnd === end);
          return <fieldset key={end} disabled={!connection}>
            <legend>{end === "base" ? "Base end" : end === "top" ? "Top end" : end === "start" ? "Start end" : "End end"}</legend>
            {(["rx", "ry", "rz"] as const).map(axis => <label key={axis}>
              <input type="checkbox" checked={connection?.endReleases?.[axis] ?? false} disabled={!connection}
                onChange={event => updateMemberEndRelease(end, axis, event.target.checked)} />
              {axis.toUpperCase()} {axis === "rx" ? "(torsion)" : "(bending)"}
            </label>)}
            {!connection && <span className="plan-help">Attach a node to this end to author releases.</span>}
          </fieldset>;
        })}
        <p className="plan-help">These are idealized local rotational DOFs only. Translational releases and semi-rigid spring stiffness are not modelled; this is not connection detailing.</p>
      </div>;
    })()}
    <details ref={sectionDetailsRef}>
      <summary>Add section properties</summary>
      <label>Name<input value={sectionName} onChange={event => setSectionName(event.target.value)} placeholder="Section designation" /></label>
      <label>Area (m²)<input type="number" min="0" value={sectionArea} onChange={event => setSectionArea(event.target.value)} /></label>
      <label>Second moment Iy (m⁴)<input type="number" min="0" value={sectionIy} onChange={event => setSectionIy(event.target.value)} /></label>
      <label>Second moment Iz (m⁴)<input type="number" min="0" value={sectionIz} onChange={event => setSectionIz(event.target.value)} /></label>
      <label>Torsional constant J (m⁴)<input type="number" min="0" value={sectionJ} onChange={event => setSectionJ(event.target.value)} /></label>
      <label>Source / section standard<input value={sectionSource} onChange={event => setSectionSource(event.target.value)} placeholder="Manufacturer table / standard and edition" /></label>
      <button onClick={addSection}>{editingSectionId ? "Update section" : "Save section"}</button>
      {editingSectionId && <button onClick={() => { setEditingSectionId(null); setSectionName(""); }}>Cancel section edit</button>}
    </details>
    {(model.sections ?? []).length > 0 && <ul>{model.sections!.map(item => <li key={item.id}><span>{item.name} · A {item.areaM2.toExponential(2)} m² · Iy {item.inertiaYM4.toExponential(2)} m⁴ · Iz {item.inertiaZM4.toExponential(2)} m⁴ · J {item.torsionalConstantM4.toExponential(2)} m⁴</span> <button onClick={() => editSection(item.id)}>Edit</button> <button onClick={() => deleteSection(item.id)}>Delete</button></li>)}</ul>}
    <details ref={materialDetailsRef}>
      <summary>Add material definition</summary>
      <label>Name<input value={materialName} onChange={event => setMaterialName(event.target.value)} placeholder="Material name / grade" /></label>
      <label>Category<select value={materialCategory} onChange={event => setMaterialCategory(event.target.value as StructuralMaterialCategory)}><option value="concrete">Concrete</option><option value="steel">Steel</option><option value="timber">Timber</option><option value="masonry">Masonry</option><option value="other">Other</option></select></label>
      <label>Density (kg/m³)<input type="number" min="0" value={density} onChange={event => setDensity(event.target.value)} /></label>
      <label>Elastic modulus (Pa)<input type="number" min="0" value={elasticModulus} onChange={event => setElasticModulus(event.target.value)} /></label>
      <label>Poisson ratio<input type="number" step="0.01" min="-0.99" max="0.49" value={poissonRatio} onChange={event => setPoissonRatio(event.target.value)} /></label>
      <label>Compressive strength (Pa, optional)<input type="number" min="0" value={compressiveStrength} onChange={event => setCompressiveStrength(event.target.value)} /></label>
      <label>Tensile strength (Pa, optional)<input type="number" min="0" value={tensileStrength} onChange={event => setTensileStrength(event.target.value)} /></label>
      <label>Yield strength (Pa, optional)<input type="number" min="0" value={yieldStrength} onChange={event => setYieldStrength(event.target.value)} /></label>
      <label>Source / standard / provenance<input value={materialSource} onChange={event => setMaterialSource(event.target.value)} placeholder="Specify source and edition" /></label>
      <button onClick={addMaterial}>{editingMaterialId ? "Update material" : "Save material"}</button>
      {editingMaterialId && <button onClick={() => { setEditingMaterialId(null); setMaterialName(""); }}>Cancel material edit</button>}
    </details>
    {(model.materials ?? []).length > 0 && <ul>{model.materials!.map(item => <li key={item.id}><span>{item.name} · E {item.elasticModulusPa.toExponential(2)} Pa · ρ {item.densityKgPerM3} kg/m³</span> <button onClick={() => editMaterial(item.id)}>Edit</button> <button onClick={() => deleteMaterial(item.id)}>Delete</button></li>)}</ul>}
    <details>
      <summary>Generate member self-weight</summary>
      <label>Gravity (m/s²)<input type="number" min="0" step="0.00001" value={gravity} onChange={event => setGravity(event.target.value)} /></label>
      <button onClick={generateSelfWeight}>Generate / refresh dead-load case</button>
      <p className="plan-help">Uses each beam/column's assigned material density × analytical section area × gravity, directed along global −Y. Refreshes generated member self-weight loads while preserving other authored loads in that dead-load case. Foundation envelopes, slabs, walls, finishes and imposed loads are excluded; review the model and load basis with a qualified engineer.</p>
    </details>
    <details ref={loadCaseDetailsRef}>
      <summary>Create load case</summary>
      <label>Name<input value={caseName} onChange={event => setCaseName(event.target.value)} placeholder="e.g. Floor live load" /></label>
      <label>Category<select value={caseCategory} onChange={event => setCaseCategory(event.target.value as StructuralLoadCaseCategory)}><option value="dead">Dead</option><option value="live">Live</option><option value="wind">Wind</option><option value="seismic">Seismic</option><option value="snow">Snow</option><option value="other">Other</option></select></label>
      <button onClick={addLoadCase}>{editingLoadCaseId ? "Update load case" : "Add load case"}</button>
      {editingLoadCaseId && <button onClick={() => { setEditingLoadCaseId(null); setCaseName(""); }}>Cancel load-case edit</button>}
    </details>
    {(model.loadCases ?? []).length > 0 && <label>Active load case<select value={selectedCaseId} onChange={event => setSelectedCaseId(event.target.value)}><option value="">Select case</option>{model.loadCases!.map(item => <option key={item.id} value={item.id}>{item.name} · {item.category}</option>)}</select></label>}
    <label>Load type<select value={selectedNodeId ? (loadKind === "distributed-force" ? "point-force" : loadKind) : (loadKind === "moment" ? "distributed-force" : loadKind)} onChange={event => setLoadKind(event.target.value as StructuralLoadKind)}>{selectedNodeId ? <><option value="point-force">Point force (node, N)</option><option value="moment">Moment (node, N·m)</option></> : <><option value="point-force">Point force (member, N)</option><option value="distributed-force">Uniform distributed force (member, N/m)</option></>}</select></label>
    {selectedMember && !selectedNodeId && loadKind === "point-force" && <label>Member point-force position (0–1 from start)<input type="number" min="0" max="1" step="0.01" value={memberLoadPosition} onChange={event => setMemberLoadPosition(event.target.value)} /></label>}
    {selectedMember && !selectedNodeId && loadKind === "distributed-force" && <label><input type="checkbox" checked={varyingDistributedLoad} onChange={event => setVaryingDistributedLoad(event.target.checked)} /> Linearly vary intensity from member start to end</label>}
    <div className="plan-coordinate-grid">
      {(["X", "Y", "Z"] as const).map((axis, index) => <label key={axis}>{axis} component<input type="number" value={loadComponents[index]} onChange={event => setLoadComponents(current => current.map((value, i) => i === index ? event.target.value : value) as [string, string, string])} /></label>)}
    </div>
    {selectedMember && !selectedNodeId && loadKind === "distributed-force" && varyingDistributedLoad && <div className="plan-coordinate-grid">
      {(["X", "Y", "Z"] as const).map((axis, index) => <label key={axis}>End {axis} intensity (N/m)<input type="number" value={loadEndComponents[index]} onChange={event => setLoadEndComponents(current => current.map((value, i) => i === index ? event.target.value : value) as [string, string, string])} /></label>)}
    </div>}
    <button disabled={!selectedNodeId && !selectedMember} onClick={addLoad}>Apply load to selected {selectedNodeId ? "node" : "member"}</button>
    <p className="plan-help">{selectedNodeId ? "Target: selected node · point force / moment" : selectedMember ? "Target: selected member · positioned point force or uniform distributed force" : "Select a structural node or member in the plan to assign loads."} Global axes are X/Y/Z; values must use the displayed SI units.</p>
    <details>
      <summary>Create load combination</summary>
      <label>Name<input value={combinationName} onChange={event => setCombinationName(event.target.value)} placeholder="e.g. User-defined ULS" /></label>
      <label>Load case<select value={combinationCaseId} onChange={event => setCombinationCaseId(event.target.value)}><option value="">Select case</option>{(model.loadCases ?? []).map(item => <option key={item.id} value={item.id}>{item.name}</option>)}</select></label>
      <label>Factor<input type="number" step="0.05" value={combinationFactor} onChange={event => setCombinationFactor(event.target.value)} /></label>
      <button onClick={queueCombinationFactor}>Add factor</button>
      {combinationFactors.map(item => <span key={item.loadCaseId}>{model.loadCases?.find(loadCase => loadCase.id === item.loadCaseId)?.name}: {item.factor}</span>)}
      <button onClick={addCombination}>Save combination</button>
    </details>
    {(model.loadCases ?? []).map(item => <div key={item.id} className="plan-wall-measure"><span>{item.name} · {item.category}</span><strong>{item.loads.length} loads</strong><button onClick={() => editLoadCase(item.id)}>Edit</button><button onClick={() => deleteLoadCase(item.id)}>Delete</button></div>)}
    {(model.loadCombinations ?? []).map(item => <div key={item.id} className="plan-wall-measure"><span>{item.name}</span><strong>{item.factors.length} factors</strong><button onClick={() => deleteCombination(item.id)}>Delete</button></div>)}
    {error && <p className="plan-error" role="alert">{error}</p>}
    <p className="plan-help">User-entered material and load data are not code-prescribed values. Verify source, units, load factors and applicable local standards with a qualified structural engineer. No analysis is performed here.</p>
  </section>;
}
