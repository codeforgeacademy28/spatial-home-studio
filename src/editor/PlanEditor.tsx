import { useEffect, useMemo, useState, type ChangeEvent, type MouseEvent, type PointerEvent } from "react";
import type { BuildingModel, Level, LevelId, RoomBoundaryRegion, RoomSpace, RoomTopologyAssignment, StairConnection, Wall, WallConstraint } from "../domain/building";
import type { HostedOpening } from "../domain/schema";
import { deriveDoorLeafPlanPose } from "../domain/door-leaf";
import { createDefaultWindowAssemblySpec, deriveWindowAssemblyPlanOutline } from "../domain/window-assembly";
import type { StructuralModel } from "../domain/structural-model";
import { StructuralDataPanel } from "./StructuralDataPanel";
import { clientPointToPlan, planWallLength, planWallAngleDegrees, projectPointToSegmentOffset, normalizePlanPolygon, resizePlanSegment, rotatePlanSegment, snapPlanPointToSegments, type PlanBounds, type PlanPoint } from "./plan-editor-geometry";
import { blueprintPixelToPlan, blueprintSvgMatrix, calibrateBlueprintScale, type BlueprintCalibration, type BlueprintPixel } from "./blueprint-calibration";
import { splitLongestStairFlight, turnStairFlightAtLanding } from "./stair-authoring";
import { appendFloorRegion, appendFloorRegionHole, removeFloorRegion, removeFloorRegionHole } from "./floor-region-editing";
import type { RoomCoverageReport } from "../geometry/room-coverage";
import { extractRoomsFromWallTopology, validateLevelRoomCoverage, type RoomTopologyCandidate } from "../domain/room-extraction";

type ToolMode = "select" | "wall" | "calibrate" | "floor-boundary" | "floor-region" | "floor-hole" | "room" | "stair" | "structural-column" | "structural-beam" | "structural-foundation";

interface PlanEditorProps {
  building: BuildingModel;
  activeLevelId: LevelId;
  selectedWallId: string | null;
  selectedOpeningId: string | null;
  onSelectWall: (wallId: string | null) => void;
  onSelectOpening: (openingId: string | null) => void;
  onWallAdd: (wall: Wall) => void;
  onWallUpdate: (wallId: string, patch: Partial<Omit<Wall, "id">>) => void;
  onWallRemove: (wallId: string) => void;
  onWallConstraintAdd: (constraint: WallConstraint) => boolean;
  onWallConstraintRemove: (constraintId: string) => boolean;
  onOpeningAdd: (opening: HostedOpening) => void;
  onOpeningUpdate: (openingId: string, patch: Partial<Omit<HostedOpening, "id">>) => void;
  onOpeningRemove: (openingId: string) => void;
  onFloorBoundaryUpdate: (levelId: LevelId, regions: readonly RoomBoundaryRegion[]) => boolean;
  onLevelUpdate: (levelId: LevelId, patch: Partial<Omit<Level, "id">>) => boolean;
  onRoomAdd: (room: RoomSpace) => boolean;
  onRoomUpdate: (roomId: string, patch: Partial<Omit<RoomSpace, "id">>) => boolean;
  onRoomRemove: (roomId: string) => boolean;
  onStairAdd: (stair: StairConnection) => boolean;
  onStairUpdate: (stairId: string, patch: Partial<Omit<StairConnection, "id">>) => boolean;
  onStairRemove: (stairId: string) => boolean;
  onStructuralUpdate: (model: StructuralModel) => boolean;
}

function formatMetres(value: number): string {
  return `${value.toFixed(2)} m`;
}

export function PlanEditor({
  building, activeLevelId, selectedWallId, selectedOpeningId, onSelectWall, onSelectOpening, onWallAdd, onWallUpdate, onWallRemove, onWallConstraintAdd, onWallConstraintRemove, onOpeningAdd, onOpeningUpdate, onOpeningRemove, onFloorBoundaryUpdate, onLevelUpdate, onRoomAdd, onRoomUpdate, onRoomRemove, onStairAdd, onStairUpdate, onStairRemove, onStructuralUpdate,
}: PlanEditorProps) {
  const [mode, setMode] = useState<ToolMode>("select");
  const [firstPoint, setFirstPoint] = useState<PlanPoint | null>(null);
  const [drawPoints, setDrawPoints] = useState<PlanPoint[]>([]);
  const [roomName, setRoomName] = useState("New room");
  const [topologyTargets, setTopologyTargets] = useState<Record<string, string>>({});
  const [topologyNames, setTopologyNames] = useState<Record<string, string>>({});
  const [selectedRoomId, setSelectedRoomId] = useState<string | null>(null);
  const [selectedFloorRegionIndex, setSelectedFloorRegionIndex] = useState(0);
  const [selectedStairId, setSelectedStairId] = useState<string | null>(null);
  const [selectedStructural, setSelectedStructural] = useState<{ kind: "column" | "beam" | "foundation"; id: string } | null>(null);
  const [selectedStructuralNodeId, setSelectedStructuralNodeId] = useState<string | null>(null);
  const [newConnectionType, setNewConnectionType] = useState<"rigid" | "pinned" | "semi-rigid">("pinned");
  const [draggingStructural, setDraggingStructural] = useState<{ kind: "column" | "beam" | "foundation"; id: string; start: PlanPoint } | null>(null);
  const [structuralDragPoint, setStructuralDragPoint] = useState<PlanPoint | null>(null);
  const [stairToLevelId, setStairToLevelId] = useState("");
  const [stairWidth, setStairWidth] = useState("1.0");
  const [stairTreadDepth, setStairTreadDepth] = useState("0.28");
  const [stairHeadroom, setStairHeadroom] = useState("2.1");
  const [error, setError] = useState<string | null>(null);
  const [draggingEndpoint, setDraggingEndpoint] = useState<{ wallId: string; endpoint: "start" | "end" } | null>(null);
  const [dragPoint, setDragPoint] = useState<PlanPoint | null>(null);
  const [draggingOpening, setDraggingOpening] = useState<{ openingId: string; offset: number } | null>(null);
  const [blueprintUrl, setBlueprintUrl] = useState<string | null>(null);
  const [blueprintSize, setBlueprintSize] = useState<{ width: number; height: number } | null>(null);
  const [blueprintName, setBlueprintName] = useState<string | null>(null);
  const [blueprintOpacity, setBlueprintOpacity] = useState(0.45);
  const [calibration, setCalibration] = useState<BlueprintCalibration | null>(null);
  const [calibrationPoints, setCalibrationPoints] = useState<BlueprintPixel[]>([]);
  const [knownDistance, setKnownDistance] = useState("5");
  const [anchorX, setAnchorX] = useState(String(building.siteBounds[0]));
  const [anchorZ, setAnchorZ] = useState(String(building.siteBounds[1]));
  const [rotationDegrees, setRotationDegrees] = useState("0");
  const bounds = building.siteBounds;
  const [minX, minZ, maxX, maxZ] = bounds;
  const viewBounds = useMemo<PlanBounds>(() => bounds, [bounds]);
  const walls = building.walls.filter(wall => wall.levelId === activeLevelId);
  const selectedWall = building.walls.find(wall => wall.id === selectedWallId && wall.levelId === activeLevelId) ?? null;
  const selectedOpening = building.openings.find(opening => opening.id === selectedOpeningId && building.walls.find(wall => wall.id === opening.hostWallId)?.levelId === activeLevelId) ?? null;
  const selectedRoom = building.rooms.find(room => room.id === selectedRoomId && room.levelId === activeLevelId) ?? null;
  const activeLevel = building.levels.find(level => level.id === activeLevelId);
  const roomTopology = useMemo(() => {
    if (!activeLevel) return null;
    try {
      return extractRoomsFromWallTopology(building, activeLevelId, { linear: 1e-7, area: 1e-8 });
    } catch (cause) {
      return { error: cause instanceof Error ? cause.message : "Room topology extraction failed." } as const;
    }
  }, [building, activeLevelId]);
  const authoredLevelRooms = building.rooms.filter(room => room.levelId === activeLevelId);
  const displayedRooms = authoredLevelRooms.length > 0
    ? authoredLevelRooms
    : roomTopology && !("error" in roomTopology) ? roomTopology.rooms : [];
  const topologyRoomOptions = roomTopology && !("error" in roomTopology) ? roomTopology.rooms : [];
  const selectedStair = building.stairs.find(stair => stair.id === selectedStairId && (stair.fromLevelId === activeLevelId || stair.toLevelId === activeLevelId)) ?? null;
  const higherLevels = building.levels.filter(level => level.elevation > (activeLevel?.elevation ?? 0));
  const stairTargetLevel = higherLevels.find(level => level.id === stairToLevelId) ?? higherLevels[0];
  const floorRegions = activeLevel?.floorRegions ?? [];
  const floorCoverage = useMemo<{
    report: RoomCoverageReport;
    source: "authored" | "topology";
    valid: boolean;
    topologyIssues: readonly string[];
    semanticAssignmentsRequired: readonly string[];
    staleAssignmentRingIds: readonly string[];
  } | { error: string } | null>(() => {
    if (floorRegions.length === 0) return null;
    try {
      const result = validateLevelRoomCoverage(building, activeLevelId, { linear: 1e-7, area: 1e-8 });
      if (!result.coverage) return null;
      return {
        report: result.coverage,
        source: result.source,
        valid: result.valid ?? result.coverage.valid,
        topologyIssues: result.topologyIssues.map(issue => issue.message),
        semanticAssignmentsRequired: result.semanticAssignmentsRequired,
        staleAssignmentRingIds: result.staleAssignmentRingIds,
      };
    } catch (cause) {
      return { error: cause instanceof Error ? cause.message : "Coverage validation failed." };
    }
  }, [building, floorRegions, activeLevelId]);
  const width = maxX - minX;
  const depth = maxZ - minZ;

  function assignTopologyCandidate(candidate: RoomTopologyCandidate) {
    if (!activeLevel) return;
    try {
      const selectedTargetId = topologyTargets[candidate.sourceOuterRingId] ?? "__new__";
      const existingRoom = topologyRoomOptions.find(room => room.id === selectedTargetId);
      const reusePrevious = candidate.assignment?.roomId === selectedTargetId;
      const roomId = selectedTargetId === "__new__"
        ? "topology:" + activeLevelId + ":" + crypto.randomUUID()
        : selectedTargetId;
      const name = selectedTargetId === "__new__"
        ? (topologyNames[candidate.sourceOuterRingId]?.trim() || "Room " + (topologyRoomOptions.length + 1))
        : existingRoom?.name ?? (reusePrevious ? candidate.assignment!.name : "");
      if (!name.trim()) throw new Error("A semantic room name is required.");
      const assignment: RoomTopologyAssignment = {
        sourceRingId: candidate.sourceOuterRingId,
        sourceFingerprint: candidate.sourceFingerprint,
        roomId,
        name,
      };
      const next = [
        ...(activeLevel.roomTopologyAssignments ?? []).filter(item => item.sourceRingId !== candidate.sourceOuterRingId),
        assignment,
      ];
      if (!onLevelUpdate(activeLevelId, { roomTopologyAssignments: next })) {
        throw new Error("Room-topology assignment was rejected by the building model.");
      }
      setError(null);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Unable to assign nested room boundary.");
    }
  }

  function clearStaleTopologyAssignments() {
    if (!activeLevel || !roomTopology || "error" in roomTopology) return;
    const stale = new Set(roomTopology.staleAssignmentRingIds);
    const next = (activeLevel.roomTopologyAssignments ?? []).filter(item => !stale.has(item.sourceRingId));
    if (!onLevelUpdate(activeLevelId, { roomTopologyAssignments: next })) {
      setError("Stale room-topology assignments could not be cleared.");
    } else setError(null);
  }

  useEffect(() => () => { if (blueprintUrl) URL.revokeObjectURL(blueprintUrl); }, [blueprintUrl]);

  function handleBlueprintFile(event: ChangeEvent<HTMLInputElement>) {
    const file = event.currentTarget.files?.[0];
    event.currentTarget.value = "";
    if (!file) return;
    if (!["image/png", "image/jpeg", "image/webp"].includes(file.type)) { setError("Choose a PNG, JPEG or WebP blueprint image."); return; }
    if (file.size > 20 * 1024 * 1024) { setError("Blueprint images must be 20 MB or smaller."); return; }
    const url = URL.createObjectURL(file);
    const image = new Image();
    image.onload = () => {
      if (blueprintUrl) URL.revokeObjectURL(blueprintUrl);
      setBlueprintUrl(url); setBlueprintSize({ width: image.naturalWidth, height: image.naturalHeight });
      setBlueprintName(file.name); setCalibration(null); setCalibrationPoints([]); setMode("select"); setError(null);
    };
    image.onerror = () => { URL.revokeObjectURL(url); setError("The selected file could not be decoded as an image."); };
    image.src = url;
  }

  function beginStructuralDrag(kind: "column" | "beam" | "foundation", id: string, event: PointerEvent<SVGElement>) {
    if (mode !== "select") return;
    event.stopPropagation();
    const svg = event.currentTarget.ownerSVGElement;
    if (!svg) return;
    svg.setPointerCapture(event.pointerId);
    const start = snapPoint(clientPointToPlan(event.clientX, event.clientY, svg.getBoundingClientRect(), viewBounds, 0.25));
    setSelectedStructural({ kind, id }); setSelectedStructuralNodeId(null); setSelectedRoomId(null); setSelectedStairId(null);
    onSelectWall(null); onSelectOpening(null);
    setDraggingStructural({ kind, id, start }); setStructuralDragPoint(start);
  }

  function createNodesForSelectedStructural() {
    const model = building.structural;
    if (!model || !selectedStructural) return;
    const attachments: Array<{ memberEnd: "start" | "end" | "base" | "top" | "center"; position: PlanPoint; elevation: number }> = [];
    if (selectedStructural.kind === "beam") {
      const beam = model.beams.find(item => item.id === selectedStructural.id);
      if (!beam) return;
      attachments.push({ memberEnd: "start", position: beam.start, elevation: beam.baseElevation + beam.depth / 2 });
      attachments.push({ memberEnd: "end", position: beam.end, elevation: beam.baseElevation + beam.depth / 2 });
    } else if (selectedStructural.kind === "column") {
      const column = model.columns.find(item => item.id === selectedStructural.id);
      if (!column) return;
      attachments.push({ memberEnd: "base", position: column.center, elevation: column.baseElevation });
      attachments.push({ memberEnd: "top", position: column.center, elevation: column.baseElevation + column.height });
    } else {
      const foundation = model.foundations.find(item => item.id === selectedStructural.id);
      if (!foundation) return;
      attachments.push({ memberEnd: "center", position: foundation.center, elevation: foundation.baseElevation + foundation.thickness });
    }
    const existing = model.connections ?? [];
    const missing = attachments.filter(item => !existing.some(connection => connection.memberId === selectedStructural.id && connection.memberEnd === item.memberEnd));
    if (!missing.length) { setError("All valid member ends already have structural nodes."); return; }
    const nodes = [...(model.nodes ?? [])];
    const connections = [...existing];
    for (const attachment of missing) {
      const nodeId = `node-${crypto.randomUUID()}`;
      nodes.push({ id: nodeId, levelId: activeLevelId, position: attachment.position, elevation: attachment.elevation });
      connections.push({ id: `connection-${crypto.randomUUID()}`, nodeId, memberKind: selectedStructural.kind, memberId: selectedStructural.id, memberEnd: attachment.memberEnd, type: newConnectionType });
    }
    if (onStructuralUpdate({ ...model, nodes, connections })) setError(null);
    else setError("Node/connection authoring was rejected by structural validation.");
  }

  function setNodeSupport(kind: "fixed" | "pinned" | "roller") {
    const model = building.structural;
    if (!model || !selectedStructuralNodeId) return;
    const restraints = kind === "fixed"
      ? { ux: true, uy: true, uz: true, rx: true, ry: true, rz: true }
      : kind === "pinned"
        ? { ux: true, uy: true, uz: true, rx: false, ry: false, rz: false }
        : { ux: false, uy: true, uz: false, rx: false, ry: false, rz: false };
    const support = { id: `support-${crypto.randomUUID()}`, nodeId: selectedStructuralNodeId, kind, restraints };
    const supports = [...(model.supports ?? []).filter(item => item.nodeId !== selectedStructuralNodeId), support];
    if (onStructuralUpdate({ ...model, supports })) setError(null);
    else setError("Support condition was rejected by structural validation.");
  }

  function handleCalibrationClick(event: MouseEvent<SVGSVGElement>) {
    if (!blueprintSize) return;
    const rect = event.currentTarget.getBoundingClientRect();
    const planX = minX + ((event.clientX - rect.left) / rect.width) * width;
    const planZ = minZ + ((event.clientY - rect.top) / rect.height) * depth;
    const pixel: BlueprintPixel = [((planX - minX) / width) * blueprintSize.width, ((planZ - minZ) / depth) * blueprintSize.height];
    setCalibrationPoints(points => points.length >= 2 ? [pixel] : [...points, pixel]);
    setError(null);
  }

  function applyBlueprintCalibration() {
    if (calibrationPoints.length !== 2) { setError("Choose two points on the blueprint first."); return; }
    try {
      const scale = calibrateBlueprintScale(calibrationPoints[0], calibrationPoints[1], Number(knownDistance));
      const x = Number(anchorX), z = Number(anchorZ), degrees = Number(rotationDegrees);
      if (![x, z, degrees].every(Number.isFinite)) throw new Error("Plan anchor and rotation must be finite numbers.");
      setCalibration({ pixelOrigin: calibrationPoints[0], planOrigin: [x, z], metresPerPixel: scale, rotationRadians: degrees * Math.PI / 180 });
      setMode("select"); setError(null);
    } catch (cause) { setError(cause instanceof Error ? cause.message : "Unable to calibrate blueprint."); }
  }

  function snapPoint(point: PlanPoint, excludeWallId?: string): PlanPoint {
    return snapPlanPointToSegments(point, walls.filter(wall => wall.id !== excludeWallId).map(wall => ({ start: wall.start, end: wall.end })), 0.15);
  }

  function pointerPlanPoint(event: PointerEvent<SVGSVGElement>): PlanPoint {
    const point = clientPointToPlan(event.clientX, event.clientY, event.currentTarget.getBoundingClientRect(), viewBounds, 0.25);
    return snapPoint(point, draggingEndpoint?.wallId);
  }

  function handlePointerMove(event: PointerEvent<SVGSVGElement>) {
    if (draggingOpening) {
      const opening = building.openings.find(item => item.id === draggingOpening.openingId);
      const host = opening && building.walls.find(wall => wall.id === opening.hostWallId);
      if (!opening || !host) return;
      const rect = event.currentTarget.getBoundingClientRect();
      const point: PlanPoint = [minX + ((event.clientX - rect.left) / rect.width) * width, minZ + ((event.clientY - rect.top) / rect.height) * depth];
      try { setDraggingOpening({ openingId: opening.id, offset: projectPointToSegmentOffset(point, host.start, host.end, opening.width) }); } catch { /* keep last valid preview */ }
      return;
    }
    if (draggingStructural) {
      try { setStructuralDragPoint(pointerPlanPoint(event)); } catch { setStructuralDragPoint(null); }
      return;
    }
    if (!draggingEndpoint) return;
    try { setDragPoint(pointerPlanPoint(event)); } catch { setDragPoint(null); }
  }

  function handlePointerUp(event: PointerEvent<SVGSVGElement>) {
    if (draggingStructural) {
      try {
        const point = pointerPlanPoint(event);
        const dx = point[0] - draggingStructural.start[0], dz = point[1] - draggingStructural.start[1];
        if (Math.hypot(dx, dz) > 1e-6) {
          const current = building.structural ?? { columns: [], beams: [], foundations: [] };
          if ((current.connections ?? []).some(connection => connection.memberId === draggingStructural.id)) throw new Error("Disconnect this member from its structural nodes before moving it; connected-member propagation is not yet available.");
          const moved = {
            columns: current.columns.map(item => item.id === draggingStructural.id ? { ...item, center: [item.center[0] + dx, item.center[1] + dz] as const } : item),
            beams: current.beams.map(item => item.id === draggingStructural.id ? { ...item, start: [item.start[0] + dx, item.start[1] + dz] as const, end: [item.end[0] + dx, item.end[1] + dz] as const } : item),
            foundations: current.foundations.map(item => item.id === draggingStructural.id ? { ...item, center: [item.center[0] + dx, item.center[1] + dz] as const } : item),
          };
          if (!onStructuralUpdate(moved)) throw new Error("Structural member move was rejected by model validation.");
        }
        setError(null);
      } catch (cause) { setError(cause instanceof Error ? cause.message : "Unable to move structural member."); }
      finally { setDraggingStructural(null); setStructuralDragPoint(null); }
      return;
    }
    if (draggingOpening) {
      try {
        onOpeningUpdate(draggingOpening.openingId, { offset: draggingOpening.offset });
        setError(null);
      } catch (cause) {
        setError(cause instanceof Error ? cause.message : "Unable to move opening.");
      } finally {
        setDraggingOpening(null);
      }
      return;
    }
    if (!draggingEndpoint) return;
    try {
      const point = pointerPlanPoint(event);
      const wall = building.walls.find(item => item.id === draggingEndpoint.wallId);
      if (!wall) throw new Error("Selected wall no longer exists.");
      const start = draggingEndpoint.endpoint === "start" ? point : wall.start;
      const end = draggingEndpoint.endpoint === "end" ? point : wall.end;
      if (planWallLength(start, end) < 0.25) throw new Error("Wall must be at least 0.25 m long.");
      onWallUpdate(wall.id, draggingEndpoint.endpoint === "start" ? { start: point } : { end: point });
      setError(null);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Unable to move wall endpoint.");
    } finally {
      setDraggingEndpoint(null);
      setDragPoint(null);
    }
  }

  function chooseMode(next: ToolMode) {
    setMode(next);
    setFirstPoint(null);
    setDrawPoints([]);
    setSelectedRoomId(null);
    setSelectedStairId(null);
    if (next !== "select") { setSelectedStructural(null); setSelectedStructuralNodeId(null); }
    if (next === "floor-boundary" || next === "floor-region" || next === "floor-hole" || next === "room" || next === "stair") { onSelectWall(null); onSelectOpening(null); }
    if (next === "floor-region") setSelectedFloorRegionIndex(floorRegions.length);
    if (next === "floor-hole" && floorRegions.length > 0) setSelectedFloorRegionIndex(Math.min(selectedFloorRegionIndex, floorRegions.length - 1));
    setError(null);
  }

  function finishPolygon() {
    try {
      const boundary = normalizePlanPolygon(drawPoints);
      if (mode === "floor-boundary") {
        if (!onFloorBoundaryUpdate(activeLevelId, [{ outer: boundary, holes: [] }])) throw new Error("Floor boundary was rejected by the building model.");
      } else if (mode === "floor-region") {
        const nextRegions = appendFloorRegion(floorRegions, boundary);
        if (!onFloorBoundaryUpdate(activeLevelId, nextRegions)) throw new Error("Floor region was rejected by the building model.");
        setSelectedFloorRegionIndex(nextRegions.length - 1);
      } else if (mode === "floor-hole") {
        if (!floorRegions[selectedFloorRegionIndex]) throw new Error("Select an existing floor region before adding a courtyard.");
        const clockwiseHole = [...boundary].reverse();
        const nextRegions = appendFloorRegionHole(floorRegions, selectedFloorRegionIndex, clockwiseHole);
        if (!onFloorBoundaryUpdate(activeLevelId, nextRegions)) throw new Error("Courtyard boundary was rejected by the building model.");
      } else if (mode === "room") {
        const id = `room-${crypto.randomUUID()}`;
        const name = roomName.trim() || `Room ${building.rooms.filter(room => room.levelId === activeLevelId).length + 1}`;
        if (!onRoomAdd({ id, levelId: activeLevelId, name, boundary, regions: [{ outer: boundary, holes: [] }] })) throw new Error("Room was rejected by the building model.");
        setSelectedRoomId(id);
      }
      setDrawPoints([]);
      setMode("select");
      setError(null);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Invalid polygon boundary.");
    }
  }

  function handlePlanClick(event: MouseEvent<SVGSVGElement>) {
    if (mode === "calibrate") {
      handleCalibrationClick(event);
      return;
    }
    if (mode === "structural-column" || mode === "structural-foundation" || mode === "structural-beam") {
      try {
        const point = snapPoint(clientPointToPlan(event.clientX, event.clientY, event.currentTarget.getBoundingClientRect(), viewBounds, 0.25));
        const current = building.structural ?? { columns: [], beams: [], foundations: [] };
        const level = building.levels.find(item => item.id === activeLevelId);
        if (mode === "structural-column") {
          const id = `column-${crypto.randomUUID()}`;
          if (!onStructuralUpdate({ ...current, columns: [...current.columns, { id, levelId: activeLevelId, center: point, width: 0.3, depth: 0.3, height: level?.floorToFloor ?? 3, baseElevation: level?.elevation ?? 0 }] })) throw new Error("Column placement rejected by model validation.");
          setSelectedStructural({ kind: "column", id }); setMode("select");
        } else if (mode === "structural-foundation") {
          const id = `foundation-${crypto.randomUUID()}`;
          const elevation = level?.elevation ?? 0;
          if (!onStructuralUpdate({ ...current, foundations: [...current.foundations, { id, levelId: activeLevelId, kind: "isolated", center: point, width: 1.2, depth: 1.2, thickness: 0.4, baseElevation: elevation - 0.4 }] })) throw new Error("Foundation placement rejected by model validation.");
          setSelectedStructural({ kind: "foundation", id }); setMode("select");
        } else if (!firstPoint) { setFirstPoint(point); setError(null); return; }
        else {
          if (planWallLength(firstPoint, point) < 0.25) throw new Error("Beam must be at least 0.25 m long.");
          const id = `beam-${crypto.randomUUID()}`;
          const elevation = level?.elevation ?? 0, floorToFloor = level?.floorToFloor ?? 3;
          if (!onStructuralUpdate({ ...current, beams: [...current.beams, { id, levelId: activeLevelId, start: firstPoint, end: point, width: 0.25, depth: 0.45, baseElevation: elevation + floorToFloor - 0.45 }] })) throw new Error("Beam placement rejected by model validation.");
          setSelectedStructural({ kind: "beam", id }); setFirstPoint(null); setMode("select");
        }
        setError(null);
      } catch (cause) { setError(cause instanceof Error ? cause.message : "Unable to place structural member."); }
      return;
    }
    if (mode === "stair") {
      try {
        const point = clientPointToPlan(event.clientX, event.clientY, event.currentTarget.getBoundingClientRect(), viewBounds, 0.25);
        const snapped = snapPoint(point);
        if (!firstPoint) { setFirstPoint(snapped); setError(null); return; }
        if (!stairTargetLevel || !activeLevel) throw new Error("Choose a higher target storey before drawing a stair.");
        const rise = stairTargetLevel.elevation - activeLevel.elevation;
        const riserCount = Math.max(1, Math.round(rise / 0.18));
        const treadDepth = Number(stairTreadDepth), width = Number(stairWidth), headroom = Number(stairHeadroom);
        const run = planWallLength(firstPoint, snapped);
        if (![treadDepth, width, headroom].every(Number.isFinite) || treadDepth <= 0 || width <= 0 || headroom <= 0) throw new Error("Stair width, tread depth and headroom must be positive finite dimensions.");
        if (run + 1e-7 < riserCount * treadDepth) throw new Error(`Stair run must be at least ${(riserCount * treadDepth).toFixed(2)} m for ${riserCount} risers at this tread depth.`);
        const ux = (snapped[0] - firstPoint[0]) / run, uz = (snapped[1] - firstPoint[1]) / run;
        const halfWidth = width / 2 + 0.05, px = -uz * halfWidth, pz = ux * halfWidth, extension = 0.3;
        const corners = [
          [firstPoint[0] - ux * extension + px, firstPoint[1] - uz * extension + pz],
          [firstPoint[0] - ux * extension - px, firstPoint[1] - uz * extension - pz],
          [snapped[0] + ux * extension + px, snapped[1] + uz * extension + pz],
          [snapped[0] + ux * extension - px, snapped[1] + uz * extension - pz],
        ];
        const xs = corners.map(point => point[0]), zs = corners.map(point => point[1]);
        const riserHeight = rise / riserCount;
        const stair: StairConnection = {
          id: `stair-${crypto.randomUUID()}`, fromLevelId: activeLevelId, toLevelId: stairTargetLevel.id,
          start: firstPoint, end: snapped, width, riserCount, treadDepth, riserHeight, headroom,
          openingBounds: [Math.min(...xs), Math.min(...zs), Math.max(...xs), Math.max(...zs)],
          flights: [{ start: firstPoint, end: snapped, riserCount, treadDepth, riserHeight }], landings: [],
        };
        if (!onStairAdd(stair)) throw new Error("Stair was rejected by the building model.");
        setSelectedStairId(stair.id); setFirstPoint(null); setMode("select"); setError(null);
      } catch (cause) { setError(cause instanceof Error ? cause.message : "Unable to create stair."); }
      return;
    }
    if (mode === "floor-boundary" || mode === "floor-region" || mode === "floor-hole" || mode === "room") {
      try {
        const point = clientPointToPlan(event.clientX, event.clientY, event.currentTarget.getBoundingClientRect(), viewBounds, 0.25);
        setDrawPoints(points => points.length && Math.hypot(points[points.length - 1][0] - point[0], points[points.length - 1][1] - point[1]) < 0.25 ? points : [...points, point]);
        setError(null);
      } catch (cause) { setError(cause instanceof Error ? cause.message : "Unable to place polygon vertex."); }
      return;
    }
    if (mode !== "wall") {
      onSelectWall(null);
      onSelectOpening(null);
      setSelectedRoomId(null);
      setSelectedStairId(null);
      setSelectedStructural(null);
      return;
    }
    try {
      const rawPoint = clientPointToPlan(
        event.clientX, event.clientY, event.currentTarget.getBoundingClientRect(), viewBounds, 0.25,
      );
      const point = snapPoint(rawPoint);
      if (!firstPoint) {
        setFirstPoint(point);
        setError(null);
        return;
      }
      if (planWallLength(firstPoint, point) < 0.25) {
        setError("Wall must be at least 0.25 m long.");
        return;
      }
      onWallAdd({
        id: `wall-${crypto.randomUUID()}`,
        levelId: activeLevelId,
        start: firstPoint,
        end: point,
        thickness: 0.12,
        height: building.levels.find(level => level.id === activeLevelId)?.floorToFloor ?? 3,
        role: "internal",
      });
      setFirstPoint(null);
      setError(null);
      setMode("select");
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Unable to create wall.");
    }
  }

  function handleWallUpdate(patch: Partial<Omit<Wall, "id">>) {
    if (!selectedWall) return;
    try {
      onWallUpdate(selectedWall.id, patch);
      setError(null);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Invalid wall dimensions.");
    }
  }

  function toggleWallConstraint(kind: WallConstraint["kind"]) {
    if (!selectedWall) return;
    const existing = building.wallConstraints?.find(item => item.wallId === selectedWall.id && item.kind === kind);
    if (existing) {
      if (!onWallConstraintRemove(existing.id)) setError("Unable to remove this wall constraint.");
      else setError(null);
      return;
    }
    const value = kind === "angle" ? planWallAngleDegrees(selectedWall.start, selectedWall.end)
      : kind === "length" ? planWallLength(selectedWall.start, selectedWall.end) : undefined;
    const constraint: WallConstraint = { id: `constraint-${crypto.randomUUID()}`, wallId: selectedWall.id, kind, ...(value === undefined ? {} : { value }) };
    if (!onWallConstraintAdd(constraint)) setError("Constraint was rejected. Check for conflicting constraints or invalid dimensions.");
    else setError(null);
  }

  return (
    <section className="plan-editor" aria-label="2D floor plan editor">
      <div className="plan-editor-toolbar">
        <div className="plan-tool-group" role="group" aria-label="Plan tools">
          <button className={mode === "select" ? "plan-tool active" : "plan-tool"} onClick={() => chooseMode("select")}>Select</button>
          <button className={mode === "wall" ? "plan-tool active" : "plan-tool"} onClick={() => chooseMode("wall")}>Draw wall</button>
          <button className={mode === "floor-boundary" ? "plan-tool active" : "plan-tool"} onClick={() => chooseMode("floor-boundary")}>{floorRegions.length ? "Replace floor" : "Draw floor"}</button>
          <button className={mode === "floor-region" ? "plan-tool active" : "plan-tool"} onClick={() => chooseMode("floor-region")}>+ Floor region</button>
          <button className={mode === "floor-hole" ? "plan-tool active" : "plan-tool"} disabled={floorRegions.length === 0} onClick={() => chooseMode("floor-hole")}>+ Courtyard</button>
          <button className={mode === "room" ? "plan-tool active" : "plan-tool"} onClick={() => chooseMode("room")}>Draw room</button>
          <button className={mode === "stair" ? "plan-tool active" : "plan-tool"} disabled={higherLevels.length === 0} onClick={() => chooseMode("stair")}>Draw stair</button>\n          <button className={mode === "structural-column" ? "plan-tool active" : "plan-tool"} onClick={() => chooseMode("structural-column")}>Place column</button>\n          <button className={mode === "structural-beam" ? "plan-tool active" : "plan-tool"} onClick={() => chooseMode("structural-beam")}>Draw beam</button>\n          <button className={mode === "structural-foundation" ? "plan-tool active" : "plan-tool"} onClick={() => chooseMode("structural-foundation")}>Place foundation</button>
          {(mode === "floor-boundary" || mode === "floor-region" || mode === "floor-hole" || mode === "room") && <><button className="plan-tool active" disabled={drawPoints.length < 3} onClick={finishPolygon}>Finish ({drawPoints.length})</button><button className="plan-tool" onClick={() => { setDrawPoints([]); setMode("select"); setError(null); }}>Cancel</button></>}
          <label className="plan-tool plan-upload">Blueprint<input aria-label="Upload blueprint image" type="file" accept="image/png,image/jpeg,image/webp" onChange={handleBlueprintFile} /></label>
          {blueprintUrl && <button className={mode === "calibrate" ? "plan-tool active" : "plan-tool"} onClick={() => { setCalibration(null); setMode("calibrate"); setCalibrationPoints([]); setError(null); }}>Calibrate image</button>}
        </div>
        <span className="plan-instructions">
          {mode === "wall" ? firstPoint ? "Choose the wall end point" : "Choose the wall start point" : mode === "stair" ? firstPoint ? "Choose the stair run end point" : "Choose the stair run start point" : mode === "structural-column" ? "Click to place a snapped column" : mode === "structural-foundation" ? "Click to place a snapped foundation" : mode === "structural-beam" ? firstPoint ? "Choose beam end point" : "Choose beam start point" : mode === "calibrate" ? `Choose calibration point ${calibrationPoints.length + 1} of 2` : mode === "floor-boundary" ? "Draw a replacement floor perimeter" : mode === "floor-region" ? "Draw another disconnected floor island" : mode === "floor-hole" ? `Draw a courtyard inside floor region ${selectedFloorRegionIndex + 1}` : mode === "room" ? "Click room perimeter vertices, then finish and name the room" : "Select walls, openings, stairs or rooms; author floor regions and courtyards"}
        </span>
        <span className="plan-grid-label">SNAP 0.25 m</span>
      </div>
      <div className="plan-canvas-wrap">
        <svg
          className="plan-canvas"
          viewBox={`${minX} ${minZ} ${width} ${depth}`}
          preserveAspectRatio="none"
          role="img"
          aria-label={`Floor plan for ${building.levels.find(level => level.id === activeLevelId)?.name ?? activeLevelId}`}
          onClick={handlePlanClick}
          onPointerMove={handlePointerMove}
          onPointerUp={handlePointerUp}
          onPointerCancel={() => { setDraggingEndpoint(null); setDragPoint(null); setDraggingOpening(null); setDraggingStructural(null); setStructuralDragPoint(null); }}
        >
          <defs>
            <pattern id="plan-grid-minor" width="0.25" height="0.25" patternUnits="userSpaceOnUse" patternTransform={`translate(${minX} ${minZ})`}>
              <path d="M 0.25 0 L 0 0 0 0.25" fill="none" stroke="#e7ece5" strokeWidth="0.012" />
            </pattern>
            <pattern id="plan-grid-major" width="1" height="1" patternUnits="userSpaceOnUse" patternTransform={`translate(${minX} ${minZ})`}>
              <path d="M 1 0 L 0 0 0 1" fill="none" stroke="#d5ded4" strokeWidth="0.018" />
            </pattern>
          </defs>
          <rect x={minX} y={minZ} width={width} height={depth} fill="#fbfcf9" />
          {blueprintUrl && blueprintSize && <image href={blueprintUrl} x={0} y={0} width={blueprintSize.width} height={blueprintSize.height} opacity={blueprintOpacity} preserveAspectRatio="none" transform={calibration ? `matrix(${blueprintSvgMatrix(calibration).join(" ")})` : `translate(${minX} ${minZ}) scale(${width / blueprintSize.width} ${depth / blueprintSize.height})`} pointerEvents="none" /> }
          {calibrationPoints.map((point, index) => <circle key={`calibration-${index}`} cx={calibration ? blueprintPixelToPlan(point, calibration)[0] : minX + point[0] / (blueprintSize?.width ?? 1) * width} cy={calibration ? blueprintPixelToPlan(point, calibration)[1] : minZ + point[1] / (blueprintSize?.height ?? 1) * depth} r="0.12" fill="#d97736" stroke="#fff" strokeWidth="0.04" pointerEvents="none" />)}
          <rect x={minX} y={minZ} width={width} height={depth} fill="url(#plan-grid-minor)" />
          <rect x={minX} y={minZ} width={width} height={depth} fill="url(#plan-grid-major)" />
          {floorRegions.map((region, index) => {
            const rings = [region.outer, ...region.holes];
            const path = rings.map(ring => ring.map((point, pointIndex) => `${pointIndex === 0 ? "M" : "L"} ${point[0]} ${point[1]}`).join(" ") + " Z").join(" ");
            return <path key={`floor-boundary-${index}`} d={path} fill={index === selectedFloorRegionIndex ? "#dce9ef" : "none"} fillOpacity="0.18" fillRule="evenodd" stroke={index === selectedFloorRegionIndex ? "#477b9b" : "#7d9db5"} strokeWidth={index === selectedFloorRegionIndex ? "0.065" : "0.045"} strokeDasharray="0.18 0.1" onClick={event => { if (mode === "select") { event.stopPropagation(); setSelectedFloorRegionIndex(index); setSelectedRoomId(null); onSelectWall(null); onSelectOpening(null); } }} style={{ cursor: "pointer" }} />
          })}
          {displayedRooms.map(room => {
            const regions = room.regions ?? (room.boundary ? [{ outer: room.boundary, holes: [] }] : []);
            const selected = room.id === selectedRoomId;
            const paths = regions.map(region => [region.outer, ...region.holes].map(ring => ring.map((point, i) => `${i === 0 ? "M" : "L"} ${point[0]} ${point[1]}`).join(" ") + " Z").join(" ")).join(" ");
            const firstRegion = regions[0];
            const center = firstRegion?.outer.reduce((sum, point) => [sum[0] + point[0] / firstRegion.outer.length, sum[1] + point[1] / firstRegion.outer.length], [0, 0] as [number, number]) ?? [0, 0];
            return <g key={room.id}>
              <path d={paths} fill="#eaf1e8" fillOpacity={selected ? 0.72 : 0.42} fillRule="evenodd" stroke={selected ? "#2f7650" : "#b8c9b7"} strokeDasharray="0.08 0.08" strokeWidth={selected ? "0.045" : "0.025"} onClick={event => { if (mode === "select") { event.stopPropagation(); if (building.rooms.some(item => item.id === room.id)) { setSelectedRoomId(room.id); onSelectWall(null); onSelectOpening(null); } } }} style={{ cursor: mode === "select" && building.rooms.some(item => item.id === room.id) ? "pointer" : "default" }} />
              <text x={center[0]} y={center[1]} textAnchor="middle" fontSize="0.2" fill="#526456" pointerEvents="none">{room.name}</text>
            </g>;
          })}
          {(mode === "floor-boundary" || mode === "floor-region" || mode === "floor-hole" || mode === "room") && drawPoints.length > 0 && <g pointerEvents="none">
            <polyline points={drawPoints.map(point => point.join(",")).join(" ")} fill="none" stroke={mode === "room" ? "#2f7650" : mode === "floor-hole" ? "#c17a45" : "#668ca8"} strokeWidth="0.06" strokeDasharray="0.14 0.08" />
            {drawPoints.map((point, index) => <circle key={index} cx={point[0]} cy={point[1]} r="0.11" fill="#fff" stroke={mode === "room" ? "#2f7650" : mode === "floor-hole" ? "#c17a45" : "#668ca8"} strokeWidth="0.05" />)}
          </g>}
          {(building.structural?.foundations ?? []).filter(item => item.levelId === activeLevelId).map(item => {
            const dx = draggingStructural?.kind === "foundation" && draggingStructural.id === item.id && structuralDragPoint ? structuralDragPoint[0] - draggingStructural.start[0] : 0;
            const dz = draggingStructural?.kind === "foundation" && draggingStructural.id === item.id && structuralDragPoint ? structuralDragPoint[1] - draggingStructural.start[1] : 0;
            const center: PlanPoint = [item.center[0] + dx, item.center[1] + dz];
            const selected = selectedStructural?.kind === "foundation" && selectedStructural.id === item.id;
            return <rect key={item.id} x={center[0] - item.width / 2} y={center[1] - item.depth / 2} width={item.width} height={item.depth} transform={`rotate(${item.rotationDegrees ?? 0} ${center[0]} ${center[1]})`} fill="#b99b7d" fillOpacity="0.28" stroke={selected ? "#2f7650" : "#96795e"} strokeWidth={selected ? "0.09" : "0.055"} strokeDasharray="0.12 0.06" pointerEvents="all" style={{ cursor: mode === "select" ? "move" : "default" }} onPointerDown={event => beginStructuralDrag("foundation", item.id, event)} />;
          })}
          {(building.structural?.beams ?? []).filter(item => item.levelId === activeLevelId).map(item => {
            const dx = draggingStructural?.kind === "beam" && draggingStructural.id === item.id && structuralDragPoint ? structuralDragPoint[0] - draggingStructural.start[0] : 0;
            const dz = draggingStructural?.kind === "beam" && draggingStructural.id === item.id && structuralDragPoint ? structuralDragPoint[1] - draggingStructural.start[1] : 0;
            const selected = selectedStructural?.kind === "beam" && selectedStructural.id === item.id;
            return <g key={item.id}><line x1={item.start[0] + dx} y1={item.start[1] + dz} x2={item.end[0] + dx} y2={item.end[1] + dz} stroke="#617b8a" strokeWidth={item.width} strokeLinecap="square" pointerEvents="none" /><line x1={item.start[0] + dx} y1={item.start[1] + dz} x2={item.end[0] + dx} y2={item.end[1] + dz} stroke={selected ? "#2f7650" : "transparent"} strokeOpacity={selected ? 0.35 : 0} strokeWidth={Math.max(0.3, item.width)} pointerEvents="stroke" style={{ cursor: mode === "select" ? "move" : "default" }} onPointerDown={event => beginStructuralDrag("beam", item.id, event)} /></g>;
          })}
          {(building.structural?.columns ?? []).filter(item => item.levelId === activeLevelId).map(item => {
            const dx = draggingStructural?.kind === "column" && draggingStructural.id === item.id && structuralDragPoint ? structuralDragPoint[0] - draggingStructural.start[0] : 0;
            const dz = draggingStructural?.kind === "column" && draggingStructural.id === item.id && structuralDragPoint ? structuralDragPoint[1] - draggingStructural.start[1] : 0;
            const center: PlanPoint = [item.center[0] + dx, item.center[1] + dz];
            const selected = selectedStructural?.kind === "column" && selectedStructural.id === item.id;
            return <rect key={item.id} x={center[0] - item.width / 2} y={center[1] - item.depth / 2} width={item.width} height={item.depth} transform={`rotate(${-(item.rotationDegrees ?? 0)} ${center[0]} ${center[1]})`} fill="#6f8b7f" stroke={selected ? "#2f7650" : "#3e6255"} strokeWidth={selected ? "0.1" : "0.06"} pointerEvents="all" style={{ cursor: mode === "select" ? "move" : "default" }} onPointerDown={event => beginStructuralDrag("column", item.id, event)} />;
          })}
          {(building.structural?.nodes ?? []).filter(node => node.levelId === activeLevelId).map(node => {
            const selected = selectedStructuralNodeId === node.id;
            return <g key={node.id}><circle cx={node.position[0]} cy={node.position[1]} r={selected ? "0.16" : "0.11"} fill={selected ? "#f2a93b" : "#fff"} stroke="#8a5d24" strokeWidth="0.055" pointerEvents="all" style={{ cursor: "pointer" }} onClick={event => { if (mode === "select") { event.stopPropagation(); setSelectedStructuralNodeId(node.id); setSelectedStructural(null); setSelectedRoomId(null); setSelectedStairId(null); onSelectWall(null); onSelectOpening(null); } }} /><text x={node.position[0] + 0.14} y={node.position[1] - 0.14} fontSize="0.12" fill="#795323" pointerEvents="none">{node.id.slice(0, 8)}</text></g>;
          })}
          {walls.map(wall => {
            const selected = wall.id === selectedWallId;
            const length = planWallLength(wall.start, wall.end);
            return (
              <g key={wall.id}>
                <line x1={wall.start[0]} y1={wall.start[1]} x2={wall.end[0]} y2={wall.end[1]}
                  stroke={selected ? "#2f7650" : wall.role === "external" ? "#626f63" : "#9aab9a"}
                  strokeWidth={wall.thickness} strokeLinecap="square" />
                <line x1={wall.start[0]} y1={wall.start[1]} x2={wall.end[0]} y2={wall.end[1]}
                  stroke="transparent" strokeWidth={Math.max(0.24, wall.thickness * 2)} className="plan-wall-hit"
                  onClick={event => { event.stopPropagation(); if (mode === "select") onSelectWall(wall.id); }} />
                <text x={(wall.start[0] + wall.end[0]) / 2} y={(wall.start[1] + wall.end[1]) / 2 - 0.16}
                  fontSize="0.16" textAnchor="middle" fill="#526456" pointerEvents="none">{formatMetres(length)}</text>
              </g>
            );
          })}
          {selectedWall && (() => {
            const previewStart = draggingEndpoint?.wallId === selectedWall.id && draggingEndpoint.endpoint === "start" && dragPoint ? dragPoint : selectedWall.start;
            const previewEnd = draggingEndpoint?.wallId === selectedWall.id && draggingEndpoint.endpoint === "end" && dragPoint ? dragPoint : selectedWall.end;
            return <g>
              {draggingEndpoint?.wallId === selectedWall.id && <line x1={previewStart[0]} y1={previewStart[1]} x2={previewEnd[0]} y2={previewEnd[1]} stroke="#2f7650" strokeWidth="0.08" strokeDasharray="0.12 0.08" pointerEvents="none" />}
              {(["start", "end"] as const).map(endpoint => {
                const point = endpoint === "start" ? previewStart : previewEnd;
                return <circle key={endpoint} cx={point[0]} cy={point[1]} r="0.13" fill="#ffffff" stroke="#2f7650" strokeWidth="0.06" style={{ cursor: "grab" }} onPointerDown={event => {
                  if (mode !== "select") return;
                  event.stopPropagation();
                  event.currentTarget.ownerSVGElement?.setPointerCapture(event.pointerId);
                  setDraggingEndpoint({ wallId: selectedWall.id, endpoint });
                  setDragPoint(point);
                }} />;
              })}
            </g>;
          })()}
          {building.openings.filter(opening => building.walls.find(wall => wall.id === opening.hostWallId)?.levelId === activeLevelId).map(opening => {
            const host = building.walls.find(wall => wall.id === opening.hostWallId)!;
            const length = planWallLength(host.start, host.end);
            const ux = (host.end[0] - host.start[0]) / length, uz = (host.end[1] - host.start[1]) / length;
            const offset = draggingOpening?.openingId === opening.id ? draggingOpening.offset : opening.offset;
            const start: PlanPoint = [host.start[0] + ux * offset, host.start[1] + uz * offset];
            const end: PlanPoint = [start[0] + ux * opening.width, start[1] + uz * opening.width];
            const selected = opening.id === selectedOpeningId;
            return <g key={opening.id}>
              <line x1={start[0]} y1={start[1]} x2={end[0]} y2={end[1]} stroke={selected ? "#2f7650" : opening.kind === "door" ? "#f7fbf5" : "#8eb8c5"} strokeWidth={Math.max(0.16, host.thickness * 1.3)} />
              <line x1={start[0]} y1={start[1]} x2={end[0]} y2={end[1]} stroke="transparent" strokeWidth="0.3" className="plan-opening-hit" style={{ cursor: mode === "select" ? "grab" : "default" }} onPointerDown={event => {
                if (mode !== "select") return;
                event.stopPropagation();
                event.currentTarget.ownerSVGElement?.setPointerCapture(event.pointerId);
                onSelectOpening(opening.id); onSelectWall(null);
                setDraggingOpening({ openingId: opening.id, offset: opening.offset });
              }} onClick={event => { if (mode === "select") { event.stopPropagation(); onSelectOpening(opening.id); onSelectWall(null); } }} />
              {opening.kind === "window" && opening.windowAssembly && (() => {
                const outline = deriveWindowAssemblyPlanOutline(host, opening);
                return <polygon
                  points={outline.map(point => point.join(",")).join(" ")}
                  fill="#9ccbd3" fillOpacity={0.22} stroke="#4f8994" strokeWidth="0.025"
                  pointerEvents="none"
                />;
              })()}
              {opening.kind === "door" && opening.doorLeaf && (() => {
                const leaf = opening.doorLeaf;
                const pose = deriveDoorLeafPlanPose(host, opening);
                return <line x1={pose.hinge[0]} y1={pose.hinge[1]} x2={pose.end[0]} y2={pose.end[1]} stroke="#8b684c" strokeWidth={Math.max(0.05, leaf.thickness)} pointerEvents="none" />;
              })()}
            </g>;
          })}
          {building.stairs.filter(stair => stair.fromLevelId === activeLevelId || stair.toLevelId === activeLevelId).map(stair => {
            const flights = stair.flights ?? [{ start: stair.start, end: stair.end, riserCount: stair.riserCount, treadDepth: stair.treadDepth, riserHeight: stair.riserHeight }];
            const selected = stair.id === selectedStairId;
            return <g key={stair.id}>
              {flights.map((flight, index) => <line key={index} x1={flight.start[0]} y1={flight.start[1]} x2={flight.end[0]} y2={flight.end[1]} stroke={selected ? "#9a6b37" : "#b18d61"} strokeWidth={Math.max(0.16, stair.width)} strokeOpacity="0.28" />)}
              {flights.map((flight, index) => <line key={`hit-${index}`} x1={flight.start[0]} y1={flight.start[1]} x2={flight.end[0]} y2={flight.end[1]} stroke="transparent" strokeWidth={Math.max(0.3, stair.width)} onClick={event => { if (mode === "select") { event.stopPropagation(); setSelectedStairId(stair.id); setSelectedRoomId(null); onSelectWall(null); onSelectOpening(null); } }} />)}
              <text x={stair.start[0]} y={stair.start[1] - 0.22} fontSize="0.17" fill="#87683f" pointerEvents="none">STAIR ↑</text>
            </g>;
          })}
          {firstPoint && <g pointerEvents="none"><circle cx={firstPoint[0]} cy={firstPoint[1]} r="0.09" fill="#2f7650" /><circle cx={firstPoint[0]} cy={firstPoint[1]} r="0.17" fill="none" stroke="#2f7650" strokeWidth="0.025" /></g>}
        </svg>
        {blueprintUrl && <div className="plan-blueprint-controls"><strong>{blueprintName}</strong><label>Opacity <input aria-label="Blueprint opacity" type="range" min="0.05" max="1" step="0.05" value={blueprintOpacity} onChange={event => setBlueprintOpacity(Number(event.target.value))} /></label><button onClick={() => { if (blueprintUrl) URL.revokeObjectURL(blueprintUrl); setBlueprintUrl(null); setBlueprintSize(null); setBlueprintName(null); setCalibration(null); setCalibrationPoints([]); setMode("select"); }}>Remove</button></div>}
        <div className="plan-north">N ↑</div>
        <div className="plan-scale">All dimensions in metres · schematic plan only</div>
      </div>
      <aside className="plan-inspector">
        {blueprintUrl && (
          <div className="plan-blueprint-calibration">
            <strong>Blueprint alignment</strong>
            <span>{calibration ? `Calibrated · ${calibration.metresPerPixel.toFixed(5)} m/px` : `Image ${blueprintSize?.width} × ${blueprintSize?.height} px`}</span>
            {!calibration && <>
              <p>Choose two points on a dimension line with a known real-world distance.</p>
              <label>Known distance (m)<input aria-label="Known blueprint distance in metres" type="number" min="0.001" step="0.01" value={knownDistance} onChange={event => setKnownDistance(event.target.value)} /></label>
              <label>Anchor plan X (m)<input aria-label="Blueprint anchor X in metres" type="number" step="0.1" value={anchorX} onChange={event => setAnchorX(event.target.value)} /></label>
              <label>Anchor plan Z (m)<input aria-label="Blueprint anchor Z in metres" type="number" step="0.1" value={anchorZ} onChange={event => setAnchorZ(event.target.value)} /></label>
              <label>Rotation (degrees)<input aria-label="Blueprint rotation in degrees" type="number" step="0.1" value={rotationDegrees} onChange={event => setRotationDegrees(event.target.value)} /></label>
              <span>{calibrationPoints.length}/2 points selected</span>
              <button disabled={calibrationPoints.length !== 2} onClick={applyBlueprintCalibration}>Apply calibration</button>
              <button onClick={() => setCalibrationPoints([])}>Reset points</button>
            </>}
            {calibration && <button onClick={() => { setCalibration(null); setCalibrationPoints([]); setMode("calibrate"); }}>Recalibrate</button>}
          </div>
        )}
        {selectedStructuralNodeId && (() => {
          const model = building.structural;
          const node = model?.nodes?.find(item => item.id === selectedStructuralNodeId);
          if (!model || !node) return null;
          const connections = (model.connections ?? []).filter(item => item.nodeId === node.id);
          const support = (model.supports ?? []).find(item => item.nodeId === node.id);
          return <><div className="plan-inspector-heading"><strong>Structural node</strong><span>{node.id}</span></div>
            <div className="plan-wall-measure"><span>Plan position</span><strong>{node.position[0].toFixed(3)}, {node.position[1].toFixed(3)} m</strong></div>
            <div className="plan-wall-measure"><span>Elevation</span><strong>{node.elevation.toFixed(3)} m</strong></div>
            <strong>Member connections</strong>
            {connections.map(connection => <label key={connection.id}>{connection.memberKind} · {connection.memberEnd}
              <select aria-label={`Connection type for ${connection.memberId} ${connection.memberEnd}`} value={connection.type} onChange={event => {
                const next = { ...model, connections: (model.connections ?? []).map(item => item.id === connection.id ? { ...item, type: event.target.value as "rigid" | "pinned" | "semi-rigid" } : item) };
                if (!onStructuralUpdate(next)) setError("Connection edit rejected by validation.");
              }}><option value="rigid">Rigid</option><option value="pinned">Pinned</option><option value="semi-rigid">Semi-rigid</option></select>
            </label>)}
            <strong>Support condition</strong>
            {support ? <><span>{support.kind} · restrained: {Object.entries(support.restraints).filter(([, value]) => value).map(([key]) => key.toUpperCase()).join(", ")}</span><button className="plan-delete" onClick={() => onStructuralUpdate({ ...model, supports: (model.supports ?? []).filter(item => item.id !== support.id) })}>Remove support</button></> : <div className="plan-opening-actions"><button onClick={() => setNodeSupport("fixed")}>Fixed</button><button onClick={() => setNodeSupport("pinned")}>Pinned</button><button onClick={() => setNodeSupport("roller")}>Roller</button></div>}
            <button className="plan-delete" onClick={() => {
              const remainingConnections = (model.connections ?? []).filter(item => item.nodeId !== node.id);
              const remainingSupports = (model.supports ?? []).filter(item => item.nodeId !== node.id);
              if (onStructuralUpdate({ ...model, nodes: (model.nodes ?? []).filter(item => item.id !== node.id), connections: remainingConnections, supports: remainingSupports })) setSelectedStructuralNodeId(null);
              else setError("Unable to remove node and dependent topology records.");
            }}>Delete node and attached links</button>
            <p className="plan-help">Support restraints and connection types are modelling assumptions, not verified physical connection designs.</p></>;
        })()}
        {selectedStructural && (() => {
          const model = building.structural;
          const beamElement = selectedStructural.kind === "beam" ? model?.beams.find(item => item.id === selectedStructural.id) : undefined;
          const planarElement = selectedStructural.kind === "column" ? model?.columns.find(item => item.id === selectedStructural.id) : selectedStructural.kind === "foundation" ? model?.foundations.find(item => item.id === selectedStructural.id) : undefined;
          const element = beamElement ?? planarElement;
          if (!element || !model) return null;
          const collection = selectedStructural.kind === "column" ? "columns" : selectedStructural.kind === "beam" ? "beams" : "foundations";
          const commit = (patch: Record<string, unknown>) => {
            const next = { ...model, [collection]: model[collection].map(item => item.id === element.id ? { ...item, ...patch } : item) };
            if (!onStructuralUpdate(next)) setError("Structural edit rejected by model validation."); else setError(null);
          };
          return <><div className="plan-inspector-heading"><strong>{selectedStructural.kind[0].toUpperCase() + selectedStructural.kind.slice(1)} properties</strong><span>{element.id}</span></div>
            {selectedStructural.kind === "beam" ? <><label>Start X (m)<input type="number" step="0.05" defaultValue={beamElement!.start[0]} key={element.id + "sx"} onBlur={event => commit({ start: [Number(event.currentTarget.value), beamElement!.start[1]] })} /></label><label>Start Z (m)<input type="number" step="0.05" defaultValue={beamElement!.start[1]} key={element.id + "sz"} onBlur={event => commit({ start: [beamElement!.start[0], Number(event.currentTarget.value)] })} /></label><label>End X (m)<input type="number" step="0.05" defaultValue={beamElement!.end[0]} key={element.id + "ex"} onBlur={event => commit({ end: [Number(event.currentTarget.value), beamElement!.end[1]] })} /></label><label>End Z (m)<input type="number" step="0.05" defaultValue={beamElement!.end[1]} key={element.id + "ez"} onBlur={event => commit({ end: [beamElement!.end[0], Number(event.currentTarget.value)] })} /></label></> : <><label>Center X (m)<input type="number" step="0.05" defaultValue={planarElement!.center[0]} key={element.id + "cx"} onBlur={event => commit({ center: [Number(event.currentTarget.value), planarElement!.center[1]] })} /></label><label>Center Z (m)<input type="number" step="0.05" defaultValue={planarElement!.center[1]} key={element.id + "cz"} onBlur={event => commit({ center: [planarElement!.center[0], Number(event.currentTarget.value)] })} /></label></>}
            <label>Width (m)<input type="number" min="0.05" step="0.05" defaultValue={element.width} key={element.id + "w"} onBlur={event => commit({ width: Number(event.currentTarget.value) })} /></label>
            <label>Depth (m)<input type="number" min="0.05" step="0.05" defaultValue={element.depth} key={element.id + "d"} onBlur={event => commit({ depth: Number(event.currentTarget.value) })} /></label>
            <label>New connection idealization<select value={newConnectionType} onChange={event => setNewConnectionType(event.target.value as "rigid" | "pinned" | "semi-rigid")}><option value="rigid">Rigid</option><option value="pinned">Pinned</option><option value="semi-rigid">Semi-rigid</option></select></label>
            <button onClick={createNodesForSelectedStructural}>Create member nodes and connections</button>
            <button className="plan-delete" onClick={() => { const remainingConnections = (model.connections ?? []).filter(item => item.memberId !== element.id); const usedNodeIds = new Set(remainingConnections.map(item => item.nodeId)); const next = { ...model, [collection]: model[collection].filter(item => item.id !== element.id), connections: remainingConnections, nodes: (model.nodes ?? []).filter(item => usedNodeIds.has(item.id)), supports: (model.supports ?? []).filter(item => usedNodeIds.has(item.nodeId)) }; if (onStructuralUpdate(next)) setSelectedStructural(null); else setError("Unable to delete structural member."); }}>Delete {selectedStructural.kind}</button>
            <p className="plan-help">Conceptual geometric member only; dimensions are not verified structural design values.</p></>;
        })()}
        {selectedStair ? (
          <>
            <div className="plan-inspector-heading"><strong>Stair properties</strong><span>{selectedStair.fromLevelId} → {selectedStair.toLevelId}</span></div>
            <label>Width (m)<input aria-label="Stair width in metres" type="number" min="0.7" max="3" step="0.05" defaultValue={selectedStair.width} key={`${selectedStair.id}-width`} onBlur={event => { const width = Number(event.currentTarget.value); if (!Number.isFinite(width) || width < 0.7 || width > 3 || !onStairUpdate(selectedStair.id, { width })) { event.currentTarget.value = String(selectedStair.width); setError("Stair width must be between 0.70 m and 3.00 m."); } else setError(null); }} /></label>
            <label>Headroom (m)<input aria-label="Stair headroom in metres" type="number" min="1.8" max="3" step="0.05" defaultValue={selectedStair.headroom} key={`${selectedStair.id}-headroom`} onBlur={event => { const headroom = Number(event.currentTarget.value); if (!Number.isFinite(headroom) || headroom < 1.8 || headroom > 3 || !onStairUpdate(selectedStair.id, { headroom })) { event.currentTarget.value = String(selectedStair.headroom); setError("Stair headroom must be between 1.80 m and 3.00 m."); } else setError(null); }} /></label>
            <div className="plan-wall-measure"><span>Risers / rise</span><strong>{selectedStair.riserCount} · {(selectedStair.riserCount * selectedStair.riserHeight).toFixed(2)} m</strong></div>
            <div className="plan-wall-measure"><span>Flights / landings</span><strong>{selectedStair.flights?.length ?? 1} / {selectedStair.landings?.length ?? 0}</strong></div>
            {(selectedStair.landings ?? []).map(landing => (
              <div className="plan-opening-actions" key={landing.riserIndex} aria-label={`Turn stair after riser ${landing.riserIndex}`}>
                <span className="plan-help">Landing at riser {landing.riserIndex}</span>
                <button type="button" onClick={() => {
                  try {
                    const geometry = turnStairFlightAtLanding(selectedStair, landing.riserIndex, "left");
                    if (!onStairUpdate(selectedStair.id, geometry)) throw new Error("The left turn was rejected by stair validation.");
                    setError(null);
                  } catch (cause) { setError(cause instanceof Error ? cause.message : "Unable to turn stair flight left."); }
                }}>Turn left 90°</button>
                <button type="button" onClick={() => {
                  try {
                    const geometry = turnStairFlightAtLanding(selectedStair, landing.riserIndex, "right");
                    if (!onStairUpdate(selectedStair.id, geometry)) throw new Error("The right turn was rejected by stair validation.");
                    setError(null);
                  } catch (cause) { setError(cause instanceof Error ? cause.message : "Unable to turn stair flight right."); }
                }}>Turn right 90°</button>
              </div>
            ))}
            <button type="button" disabled={selectedStair.riserCount < 2} onClick={() => {
              try {
                const fromLevel = building.levels.find(level => level.id === selectedStair.fromLevelId);
                if (!fromLevel) throw new Error("The lower storey for this stair no longer exists.");
                const split = splitLongestStairFlight(selectedStair, fromLevel.elevation);
                if (!onStairUpdate(selectedStair.id, split)) throw new Error("The intermediate landing was rejected by stair validation.");
                setError(null);
              } catch (cause) {
                setError(cause instanceof Error ? cause.message : "Unable to add an intermediate landing.");
              }
            }}>+ Add intermediate landing</button>
            <p className="plan-help">Splits the longest eligible flight into two collinear runs and inserts a landing. Turned or switchback routing is not yet supported.</p>
            <div className="plan-wall-measure"><span>Target floor opening</span><strong>{(selectedStair.openingBounds[2] - selectedStair.openingBounds[0]).toFixed(2)} × {(selectedStair.openingBounds[3] - selectedStair.openingBounds[1]).toFixed(2)} m</strong></div>
            <button className="plan-delete" onClick={() => { if (onStairRemove(selectedStair.id)) setSelectedStairId(null); }}>Delete stair</button>
          </>
        ) : selectedRoom ? (
          <>
            <div className="plan-inspector-heading"><strong>Room properties</strong><span>semantic space</span></div>
            <label>Room name<input aria-label="Room name" defaultValue={selectedRoom.name} key={selectedRoom.id} onBlur={event => { try { if (!onRoomUpdate(selectedRoom.id, { name: event.currentTarget.value.trim() })) throw new Error("Room name was rejected."); setError(null); } catch (cause) { setError(cause instanceof Error ? cause.message : "Invalid room name."); } }} /></label>
            <div className="plan-wall-measure"><span>Regions</span><strong>{selectedRoom.regions?.length ?? (selectedRoom.boundary ? 1 : 0)}</strong></div>
            <button className="plan-delete" onClick={() => { if (onRoomRemove(selectedRoom.id)) setSelectedRoomId(null); }}>Delete room</button>
          </>
        ) : selectedOpening ? (
          <>
            <div className="plan-inspector-heading"><strong>{selectedOpening.kind === "door" ? "Door opening" : "Window opening"}</strong><span>hosted opening</span></div>
            <label>Offset (m)<input aria-label="Opening offset in metres" type="number" min="0" step="0.05" defaultValue={selectedOpening.offset} onBlur={event => onOpeningUpdate(selectedOpening.id, { offset: Number(event.currentTarget.value) })} /></label>
            <label>Width (m)<input aria-label="Opening width in metres" type="number" min="0.1" step="0.05" defaultValue={selectedOpening.width} onBlur={event => onOpeningUpdate(selectedOpening.id, { width: Number(event.currentTarget.value) })} /></label>
            <label>Sill (m)<input aria-label="Opening sill height in metres" type="number" min="0" step="0.05" defaultValue={selectedOpening.sillHeight} onBlur={event => onOpeningUpdate(selectedOpening.id, { sillHeight: Number(event.currentTarget.value) })} /></label>
            <label>Height (m)<input aria-label="Opening height in metres" type="number" min="0.1" step="0.05" defaultValue={selectedOpening.height} onBlur={event => onOpeningUpdate(selectedOpening.id, { height: Number(event.currentTarget.value) })} /></label>
            {selectedOpening.kind === "door" && (selectedOpening.doorLeaf ? <>
              <label>Hinge side<select aria-label="Door hinge side" value={selectedOpening.doorLeaf.hingeSide} onChange={event => onOpeningUpdate(selectedOpening.id, { doorLeaf: { ...selectedOpening.doorLeaf!, hingeSide: event.currentTarget.value as "start" | "end" } })}>
                <option value="start">Opening start</option><option value="end">Opening end</option>
              </select></label>
              <label>Swing direction<select aria-label="Door swing direction" value={selectedOpening.doorLeaf.swingDirection} onChange={event => onOpeningUpdate(selectedOpening.id, { doorLeaf: { ...selectedOpening.doorLeaf!, swingDirection: event.currentTarget.value as "positive" | "negative" } })}>
                <option value="positive">Positive</option><option value="negative">Negative</option>
              </select></label>
              <label>Open angle (degrees)<input aria-label="Door leaf open angle in degrees" type="number" min="0" max="180" step="5" value={selectedOpening.doorLeaf.openAngleDegrees} onChange={event => onOpeningUpdate(selectedOpening.id, { doorLeaf: { ...selectedOpening.doorLeaf!, openAngleDegrees: Number(event.currentTarget.value) } })} /></label>
              <label>Leaf thickness (m)<input aria-label="Door leaf thickness in metres" type="number" min="0.01" step="0.005" value={selectedOpening.doorLeaf.thickness} onChange={event => onOpeningUpdate(selectedOpening.id, { doorLeaf: { ...selectedOpening.doorLeaf!, thickness: Number(event.currentTarget.value) } })} /></label>
            </> : <button onClick={() => onOpeningUpdate(selectedOpening.id, { doorLeaf: { hingeSide: "start", swingDirection: "positive", openAngleDegrees: 0, thickness: Math.min(0.04, (building.walls.find(wall => wall.id === selectedOpening.hostWallId)?.thickness ?? 0.2)) } })}>Add physical door leaf</button>)}
            {selectedOpening.kind === "window" && (selectedOpening.windowAssembly ? <>
              <label>Frame width (m)<input aria-label="Window frame width in metres" type="number" min="0.001" step="0.005" value={selectedOpening.windowAssembly.frameWidth} onChange={event => onOpeningUpdate(selectedOpening.id, { windowAssembly: { ...selectedOpening.windowAssembly!, frameWidth: Number(event.currentTarget.value) } })} /></label>
              <label>Frame depth (m)<input aria-label="Window frame depth in metres" type="number" min="0.001" step="0.005" value={selectedOpening.windowAssembly.frameDepth} onChange={event => onOpeningUpdate(selectedOpening.id, { windowAssembly: { ...selectedOpening.windowAssembly!, frameDepth: Number(event.currentTarget.value) } })} /></label>
              <label>Glazing thickness (m)<input aria-label="Window glazing thickness in metres" type="number" min="0.001" step="0.001" value={selectedOpening.windowAssembly.glazingThickness} onChange={event => onOpeningUpdate(selectedOpening.id, { windowAssembly: { ...selectedOpening.windowAssembly!, glazingThickness: Number(event.currentTarget.value) } })} /></label>
              <button onClick={() => onOpeningUpdate(selectedOpening.id, { windowAssembly: undefined })}>Remove frame and glazing</button>
            </> : <button onClick={() => {
              const host = building.walls.find(wall => wall.id === selectedOpening.hostWallId);
              if (host) onOpeningUpdate(selectedOpening.id, { windowAssembly: createDefaultWindowAssemblySpec(selectedOpening, host.thickness) });
            }}>Add frame and glazing</button>)}
            <button className="plan-delete" onClick={() => { onOpeningRemove(selectedOpening.id); onSelectOpening(null); }}>Delete opening</button>
          </>
        ) : selectedWall ? (
          <>
            <div className="plan-inspector-heading"><strong>Wall properties</strong><span>{selectedWall.role}</span></div>
            <label>Thickness (m)<input aria-label="Wall thickness in metres" type="number" min="0.05" max="1" step="0.01" value={selectedWall.thickness} onChange={event => handleWallUpdate({ thickness: Number(event.target.value) })} /></label>
            <label>Height (m)<input aria-label="Wall height in metres" type="number" min="0.5" max="10" step="0.05" value={selectedWall.height} onChange={event => handleWallUpdate({ height: Number(event.target.value) })} /></label>
            <label>Wall length (m)<input aria-label="Wall length in metres" type="number" min="0.25" step="0.05" defaultValue={planWallLength(selectedWall.start, selectedWall.end).toFixed(2)} onBlur={event => { const requestedLength = Number(event.currentTarget.value); try { if (!Number.isFinite(requestedLength) || requestedLength < 0.25) throw new Error("Wall length must be at least 0.25 m."); handleWallUpdate({ end: resizePlanSegment(selectedWall.start, selectedWall.end, requestedLength) }); } catch (cause) { event.currentTarget.value = planWallLength(selectedWall.start, selectedWall.end).toFixed(2); setError(cause instanceof Error ? cause.message : "Invalid wall length."); } }} /></label><div className="plan-wall-measure">Measured length <strong>{formatMetres(planWallLength(selectedWall.start, selectedWall.end))}</strong></div>
            <label>Direction angle (degrees)<input aria-label="Wall direction angle in degrees" type="number" step="1" defaultValue={planWallAngleDegrees(selectedWall.start, selectedWall.end).toFixed(1)} onBlur={event => { const angle = Number(event.currentTarget.value); try { if (!Number.isFinite(angle)) throw new Error("Wall angle must be finite."); handleWallUpdate({ end: rotatePlanSegment(selectedWall.start, selectedWall.end, angle) }); } catch (cause) { event.currentTarget.value = planWallAngleDegrees(selectedWall.start, selectedWall.end).toFixed(1); setError(cause instanceof Error ? cause.message : "Invalid wall angle."); } }} /></label>
            <div className="plan-opening-actions" aria-label="Persistent wall constraints">
              <button type="button" aria-pressed={building.wallConstraints?.some(item => item.wallId === selectedWall.id && item.kind === "horizontal") ?? false} onClick={() => toggleWallConstraint("horizontal")}>{building.wallConstraints?.some(item => item.wallId === selectedWall.id && item.kind === "horizontal") ? "Remove horizontal lock" : "Lock horizontal"}</button>
              <button type="button" aria-pressed={building.wallConstraints?.some(item => item.wallId === selectedWall.id && item.kind === "vertical") ?? false} onClick={() => toggleWallConstraint("vertical")}>{building.wallConstraints?.some(item => item.wallId === selectedWall.id && item.kind === "vertical") ? "Remove vertical lock" : "Lock vertical"}</button>
              <button type="button" aria-pressed={building.wallConstraints?.some(item => item.wallId === selectedWall.id && item.kind === "angle") ?? false} onClick={() => toggleWallConstraint("angle")}>{building.wallConstraints?.some(item => item.wallId === selectedWall.id && item.kind === "angle") ? "Remove angle lock" : "Lock current angle"}</button>
              <button type="button" aria-pressed={building.wallConstraints?.some(item => item.wallId === selectedWall.id && item.kind === "length") ?? false} onClick={() => toggleWallConstraint("length")}>{building.wallConstraints?.some(item => item.wallId === selectedWall.id && item.kind === "length") ? "Remove length lock" : "Lock current length"}</button>
            </div>
            <p className="plan-edit-note">Constraint locks persist with this project and are included in undo/redo. A wall can have one direction lock and one length lock.</p>
            <div className="plan-coordinate-grid" key={selectedWall.id} aria-label="Wall endpoint coordinates">
              <label>Start X<input aria-label="Wall start X in metres" type="number" step="0.25" defaultValue={selectedWall.start[0]} onBlur={event => handleWallUpdate({ start: [Number(event.currentTarget.value), selectedWall.start[1]] })} /></label>
              <label>Start Z<input aria-label="Wall start Z in metres" type="number" step="0.25" defaultValue={selectedWall.start[1]} onBlur={event => handleWallUpdate({ start: [selectedWall.start[0], Number(event.currentTarget.value)] })} /></label>
              <label>End X<input aria-label="Wall end X in metres" type="number" step="0.25" defaultValue={selectedWall.end[0]} onBlur={event => handleWallUpdate({ end: [Number(event.currentTarget.value), selectedWall.end[1]] })} /></label>
              <label>End Z<input aria-label="Wall end Z in metres" type="number" step="0.25" defaultValue={selectedWall.end[1]} onBlur={event => handleWallUpdate({ end: [selectedWall.end[0], Number(event.currentTarget.value)] })} /></label>
            </div>
            <div className="plan-opening-actions">
              <button onClick={() => { const length = planWallLength(selectedWall.start, selectedWall.end); const width = Math.min(0.9, length); onOpeningAdd({ id: `opening-${crypto.randomUUID()}`, kind: "door", hostWallId: selectedWall.id, offset: (length - width) / 2, width, sillHeight: 0, height: Math.min(2.1, selectedWall.height), doorLeaf: { hingeSide: "start", swingDirection: "positive", openAngleDegrees: 0, thickness: Math.min(0.04, selectedWall.thickness) } }); }}>+ Door</button>
              <button onClick={() => {
                const length = planWallLength(selectedWall.start, selectedWall.end);
                const width = Math.min(1.2, length);
                const sillHeight = Math.min(0.9, selectedWall.height * 0.2);
                const opening = {
                  id: `opening-${crypto.randomUUID()}`, kind: "window" as const,
                  hostWallId: selectedWall.id, offset: (length - width) / 2, width,
                  sillHeight, height: Math.max(0.1, Math.min(1.2, selectedWall.height - sillHeight)),
                };
                onOpeningAdd({ ...opening, windowAssembly: createDefaultWindowAssemblySpec(opening, selectedWall.thickness) });
              }}>+ Window</button>
            </div>
            <button className="plan-delete" onClick={() => onWallRemove(selectedWall.id)}>Delete wall</button>
          </>
        ) : (
          <>
            <div className="plan-empty-selection"><strong>No element selected</strong><span>Draw walls, define an explicit floor boundary, create named room polygons, or select an existing element to edit it.</span></div>
            {mode === "room" && <label>New room name<input aria-label="New room name" value={roomName} onChange={event => setRoomName(event.target.value)} /></label>}
            {mode === "stair" && <>
              <label>Upper storey<select aria-label="Stair target storey" value={stairTargetLevel?.id ?? ""} onChange={event => setStairToLevelId(event.target.value)}>{higherLevels.map(level => <option key={level.id} value={level.id}>{level.name}</option>)}</select></label>
              <label>Stair width (m)<input aria-label="New stair width in metres" type="number" min="0.7" max="3" step="0.05" value={stairWidth} onChange={event => setStairWidth(event.target.value)} /></label>
              <label>Tread depth (m)<input aria-label="New stair tread depth in metres" type="number" min="0.2" max="0.4" step="0.01" value={stairTreadDepth} onChange={event => setStairTreadDepth(event.target.value)} /></label>
              <label>Headroom (m)<input aria-label="New stair headroom in metres" type="number" min="1.8" max="3" step="0.05" value={stairHeadroom} onChange={event => setStairHeadroom(event.target.value)} /></label>
            </>}
            {floorRegions.length > 0 && <>
              <div className="plan-inspector-heading"><strong>Floor regions</strong><span>{floorRegions.length} islands</span></div>
              {floorRegions.map((region, index) => <div className="plan-floor-region-row" key={index}>
                <button className={selectedFloorRegionIndex === index ? "plan-floor-region-selected" : ""} onClick={() => setSelectedFloorRegionIndex(index)}>Region {index + 1} · {region.holes.length} voids</button>
                <button aria-label={`Delete floor region ${index + 1}`} className="plan-delete" disabled={floorRegions.length === 1} title={floorRegions.length === 1 ? "A storey must retain at least one explicit floor region" : "Remove this floor region"} onClick={() => {
                  try {
                    const nextRegions = removeFloorRegion(floorRegions, index);
                    if (!onFloorBoundaryUpdate(activeLevelId, nextRegions)) throw new Error("Floor region removal was rejected.");
                    setSelectedFloorRegionIndex(Math.max(0, Math.min(selectedFloorRegionIndex, nextRegions.length - 1)));
                    setError(null);
                  } catch (cause) { setError(cause instanceof Error ? cause.message : "Unable to remove floor region."); }
                }}>Remove</button>
              </div>)}
              {floorRegions[selectedFloorRegionIndex]?.holes.map((_, holeIndex) => <div className="plan-floor-region-row" key={`hole-${holeIndex}`}>
                <span>Courtyard {holeIndex + 1}</span>
                <button className="plan-delete" aria-label={`Delete courtyard ${holeIndex + 1}`} onClick={() => {
                  try {
                    const nextRegions = removeFloorRegionHole(floorRegions, selectedFloorRegionIndex, holeIndex);
                    if (!onFloorBoundaryUpdate(activeLevelId, nextRegions)) throw new Error("Courtyard removal was rejected.");
                    setError(null);
                  } catch (cause) { setError(cause instanceof Error ? cause.message : "Unable to remove courtyard."); }
                }}>Remove</button>
              </div>)}
              {floorCoverage && ("error" in floorCoverage
                ? <p className="plan-error" role="status">Coverage check unavailable: {floorCoverage.error}</p>
                : <div className="plan-floor-coverage" role="status" aria-live="polite">
                    <strong>{floorCoverage.valid ? "Room coverage complete" : "Room coverage needs attention"}</strong>
                    <span>Source: {floorCoverage.source === "authored" ? "authored rooms" : "wall-topology fallback"}</span>
                    <span>Target {floorCoverage.report.targetArea.toFixed(2)} m² · Assigned {floorCoverage.report.assignedUnionArea.toFixed(2)} m²</span>
                    {floorCoverage.report.issues.map(issue => <span key={issue.code}>{issue.message}: {issue.area.toFixed(2)} m²</span>)}
                    {floorCoverage.topologyIssues.map((message, index) => <span key={`topology-${index}`}>{message}</span>)}
                    {floorCoverage.semanticAssignmentsRequired.map(ringId => <span key={`assignment-${ringId}`}>Semantic room assignment required: {ringId}</span>)}
                    {floorCoverage.staleAssignmentRingIds.map(ringId => <span key={`stale-${ringId}`}>Stale topology assignment: {ringId}</span>)}
                  </div>)}
            </>}
            {authoredLevelRooms.length === 0 && roomTopology && !("error" in roomTopology) &&
              (roomTopology.candidates.some(candidate => candidate.status !== "current") || roomTopology.staleAssignmentRingIds.length > 0) &&
              <div className="plan-floor-coverage" role="region" aria-label="Nested room semantic assignments">
                <strong>Nested room boundaries need semantic assignment</strong>
                <span>Ring nesting is geometric only. Assign each outer region to a room or group disjoint regions into one room; no courtyard-versus-room intent is guessed.</span>
                {roomTopology.candidates.filter(candidate => candidate.status !== "current").map(candidate => {
                  const targetId = topologyTargets[candidate.sourceOuterRingId] ?? "__new__";
                  const previousOptionMissing = candidate.assignment && !topologyRoomOptions.some(room => room.id === candidate.assignment!.roomId);
                  return <div className="plan-floor-region-row" key={candidate.sourceOuterRingId} style={{ display: "grid", gridTemplateColumns: "1fr", gap: 6 }}>
                    <strong>{candidate.sourceOuterRingId}</strong>
                    <span>{candidate.region.holes.length} nested void boundary/boundaries · {candidate.status === "stale" ? "Previous assignment is stale; review the changed ring." : "Unassigned boundary."}</span>
                    <label>Assign to
                      <select aria-label={`Semantic room for boundary ${candidate.sourceOuterRingId}`} value={targetId} onChange={event => setTopologyTargets(current => ({ ...current, [candidate.sourceOuterRingId]: event.currentTarget.value }))}>
                        <option value="__new__">Create a new semantic room</option>
                        {topologyRoomOptions.map(room => <option key={room.id} value={room.id}>{room.name}</option>)}
                        {previousOptionMissing && <option value={candidate.assignment!.roomId}>Reuse previous room · {candidate.assignment!.name}</option>}
                      </select>
                    </label>
                    {targetId === "__new__" && <label>New room name
                      <input aria-label={`New semantic room name for ${candidate.sourceOuterRingId}`} value={topologyNames[candidate.sourceOuterRingId] ?? "Room " + (topologyRoomOptions.length + 1)} onChange={event => setTopologyNames(current => ({ ...current, [candidate.sourceOuterRingId]: event.currentTarget.value }))} />
                    </label>}
                    <button type="button" onClick={() => assignTopologyCandidate(candidate)}>Assign boundary</button>
                  </div>;
                })}
                {roomTopology.staleAssignmentRingIds.length > 0 && <button type="button" className="plan-delete" onClick={clearStaleTopologyAssignments}>Clear stale assignments</button>}
              </div>}
            {roomTopology && "error" in roomTopology && <p className="plan-error" role="status">Room topology unavailable: {roomTopology.error}</p>}
          </>
        )}
        <StructuralDataPanel building={building} selectedMember={selectedStructural} selectedNodeId={selectedStructuralNodeId} onUpdate={onStructuralUpdate} />
        {error && <p className="plan-error" role="alert">{error}</p>}
      </aside>
    </section>
  );
}
