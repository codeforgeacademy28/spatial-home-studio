import { useEffect, useMemo, useState, type ChangeEvent, type MouseEvent, type PointerEvent } from "react";
import type { BuildingModel, LevelId, RoomBoundaryRegion, RoomSpace, Wall } from "../domain/building";
import type { HostedOpening } from "../domain/schema";
import { clientPointToPlan, planWallLength, projectPointToSegmentOffset, normalizePlanPolygon, resizePlanSegment, snapPlanPointToSegments, type PlanBounds, type PlanPoint } from "./plan-editor-geometry";
import { blueprintPixelToPlan, blueprintSvgMatrix, calibrateBlueprintScale, type BlueprintCalibration, type BlueprintPixel } from "./blueprint-calibration";
import { appendFloorRegion, appendFloorRegionHole, removeFloorRegion, removeFloorRegionHole } from "./floor-region-editing";
import { validateRoomBoundaryCoverage, type RoomCoverageReport, type RoomCoverageRegion, type RoomCoverageSpace } from "../geometry/room-coverage";

type ToolMode = "select" | "wall" | "calibrate" | "floor-boundary" | "floor-region" | "floor-hole" | "room";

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
  onOpeningAdd: (opening: HostedOpening) => void;
  onOpeningUpdate: (openingId: string, patch: Partial<Omit<HostedOpening, "id">>) => void;
  onOpeningRemove: (openingId: string) => void;
  onFloorBoundaryUpdate: (levelId: LevelId, regions: readonly RoomBoundaryRegion[]) => boolean;
  onRoomAdd: (room: RoomSpace) => boolean;
  onRoomUpdate: (roomId: string, patch: Partial<Omit<RoomSpace, "id">>) => boolean;
  onRoomRemove: (roomId: string) => boolean;
}

function formatMetres(value: number): string {
  return `${value.toFixed(2)} m`;
}

export function PlanEditor({
  building, activeLevelId, selectedWallId, selectedOpeningId, onSelectWall, onSelectOpening, onWallAdd, onWallUpdate, onWallRemove, onOpeningAdd, onOpeningUpdate, onOpeningRemove, onFloorBoundaryUpdate, onRoomAdd, onRoomUpdate, onRoomRemove,
}: PlanEditorProps) {
  const [mode, setMode] = useState<ToolMode>("select");
  const [firstPoint, setFirstPoint] = useState<PlanPoint | null>(null);
  const [drawPoints, setDrawPoints] = useState<PlanPoint[]>([]);
  const [roomName, setRoomName] = useState("New room");
  const [selectedRoomId, setSelectedRoomId] = useState<string | null>(null);
  const [selectedFloorRegionIndex, setSelectedFloorRegionIndex] = useState(0);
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
  const floorRegions = activeLevel?.floorRegions ?? [];
  const floorCoverage = useMemo<RoomCoverageReport | { error: string } | null>(() => {
    if (floorRegions.length === 0) return null;
    try {
      const toCoverageRegions = (regions: readonly RoomBoundaryRegion[]): RoomCoverageRegion[] =>
        regions.map(region => ({
          outer: region.outer.map(([x, y]) => ({ x, y })),
          holes: region.holes.map(ring => ring.map(([x, y]) => ({ x, y }))),
        }));
      const spaces: RoomCoverageSpace[] = building.rooms
        .filter(room => room.levelId === activeLevelId)
        .map(room => ({
          id: room.id,
          regions: toCoverageRegions(room.regions ?? (room.boundary ? [{ outer: room.boundary, holes: [] }] : [])),
        }))
        .filter(room => room.regions.length > 0);
      return validateRoomBoundaryCoverage(
        { regions: toCoverageRegions(floorRegions) },
        spaces,
        { linear: 1e-7, area: 1e-8 },
      );
    } catch (cause) {
      return { error: cause instanceof Error ? cause.message : "Coverage validation failed." };
    }
  }, [floorRegions, building.rooms, activeLevelId]);
  const width = maxX - minX;
  const depth = maxZ - minZ;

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
    if (!draggingEndpoint) return;
    try { setDragPoint(pointerPlanPoint(event)); } catch { setDragPoint(null); }
  }

  function handlePointerUp(event: PointerEvent<SVGSVGElement>) {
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
    if (next === "floor-boundary" || next === "floor-region" || next === "floor-hole" || next === "room") { onSelectWall(null); onSelectOpening(null); }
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
          {(mode === "floor-boundary" || mode === "floor-region" || mode === "floor-hole" || mode === "room") && <><button className="plan-tool active" disabled={drawPoints.length < 3} onClick={finishPolygon}>Finish ({drawPoints.length})</button><button className="plan-tool" onClick={() => { setDrawPoints([]); setMode("select"); setError(null); }}>Cancel</button></>}
          <label className="plan-tool plan-upload">Blueprint<input aria-label="Upload blueprint image" type="file" accept="image/png,image/jpeg,image/webp" onChange={handleBlueprintFile} /></label>
          {blueprintUrl && <button className={mode === "calibrate" ? "plan-tool active" : "plan-tool"} onClick={() => { setCalibration(null); setMode("calibrate"); setCalibrationPoints([]); setError(null); }}>Calibrate image</button>}
        </div>
        <span className="plan-instructions">
          {mode === "wall" ? firstPoint ? "Choose the wall end point" : "Choose the wall start point" : mode === "calibrate" ? `Choose calibration point ${calibrationPoints.length + 1} of 2` : mode === "floor-boundary" ? "Draw a replacement floor perimeter" : mode === "floor-region" ? "Draw another disconnected floor island" : mode === "floor-hole" ? `Draw a courtyard inside floor region ${selectedFloorRegionIndex + 1}` : mode === "room" ? "Click room perimeter vertices, then finish and name the room" : "Select walls, openings or rooms; author floor regions and courtyards"}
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
          onPointerCancel={() => { setDraggingEndpoint(null); setDragPoint(null); setDraggingOpening(null); }}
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
          {building.rooms.filter(room => room.levelId === activeLevelId).map(room => {
            const regions = room.regions ?? (room.boundary ? [{ outer: room.boundary, holes: [] }] : []);
            const selected = room.id === selectedRoomId;
            const paths = regions.map(region => [region.outer, ...region.holes].map(ring => ring.map((point, i) => `${i === 0 ? "M" : "L"} ${point[0]} ${point[1]}`).join(" ") + " Z").join(" ")).join(" ");
            const firstRegion = regions[0];
            const center = firstRegion?.outer.reduce((sum, point) => [sum[0] + point[0] / firstRegion.outer.length, sum[1] + point[1] / firstRegion.outer.length], [0, 0] as [number, number]) ?? [0, 0];
            return <g key={room.id}>
              <path d={paths} fill="#eaf1e8" fillOpacity={selected ? 0.72 : 0.42} fillRule="evenodd" stroke={selected ? "#2f7650" : "#b8c9b7"} strokeDasharray="0.08 0.08" strokeWidth={selected ? "0.045" : "0.025"} onClick={event => { if (mode === "select") { event.stopPropagation(); setSelectedRoomId(room.id); onSelectWall(null); onSelectOpening(null); } }} style={{ cursor: "pointer" }} />
              <text x={center[0]} y={center[1]} textAnchor="middle" fontSize="0.2" fill="#526456" pointerEvents="none">{room.name}</text>
            </g>;
          })}
          {(mode === "floor-boundary" || mode === "floor-region" || mode === "floor-hole" || mode === "room") && drawPoints.length > 0 && <g pointerEvents="none">
            <polyline points={drawPoints.map(point => point.join(",")).join(" ")} fill="none" stroke={mode === "room" ? "#2f7650" : mode === "floor-hole" ? "#c17a45" : "#668ca8"} strokeWidth="0.06" strokeDasharray="0.14 0.08" />
            {drawPoints.map((point, index) => <circle key={index} cx={point[0]} cy={point[1]} r="0.11" fill="#fff" stroke={mode === "room" ? "#2f7650" : mode === "floor-hole" ? "#c17a45" : "#668ca8"} strokeWidth="0.05" />)}
          </g>}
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
        {selectedRoom ? (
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
            <button className="plan-delete" onClick={() => { onOpeningRemove(selectedOpening.id); onSelectOpening(null); }}>Delete opening</button>
          </>
        ) : selectedWall ? (
          <>
            <div className="plan-inspector-heading"><strong>Wall properties</strong><span>{selectedWall.role}</span></div>
            <label>Thickness (m)<input aria-label="Wall thickness in metres" type="number" min="0.05" max="1" step="0.01" value={selectedWall.thickness} onChange={event => handleWallUpdate({ thickness: Number(event.target.value) })} /></label>
            <label>Height (m)<input aria-label="Wall height in metres" type="number" min="0.5" max="10" step="0.05" value={selectedWall.height} onChange={event => handleWallUpdate({ height: Number(event.target.value) })} /></label>
            <label>Wall length (m)<input aria-label="Wall length in metres" type="number" min="0.25" step="0.05" defaultValue={planWallLength(selectedWall.start, selectedWall.end).toFixed(2)} onBlur={event => { const requestedLength = Number(event.currentTarget.value); try { if (!Number.isFinite(requestedLength) || requestedLength < 0.25) throw new Error("Wall length must be at least 0.25 m."); handleWallUpdate({ end: resizePlanSegment(selectedWall.start, selectedWall.end, requestedLength) }); } catch (cause) { event.currentTarget.value = planWallLength(selectedWall.start, selectedWall.end).toFixed(2); setError(cause instanceof Error ? cause.message : "Invalid wall length."); } }} /></label><div className="plan-wall-measure">Measured length <strong>{formatMetres(planWallLength(selectedWall.start, selectedWall.end))}</strong></div>
            <div className="plan-coordinate-grid" key={selectedWall.id} aria-label="Wall endpoint coordinates">
              <label>Start X<input aria-label="Wall start X in metres" type="number" step="0.25" defaultValue={selectedWall.start[0]} onBlur={event => handleWallUpdate({ start: [Number(event.currentTarget.value), selectedWall.start[1]] })} /></label>
              <label>Start Z<input aria-label="Wall start Z in metres" type="number" step="0.25" defaultValue={selectedWall.start[1]} onBlur={event => handleWallUpdate({ start: [selectedWall.start[0], Number(event.currentTarget.value)] })} /></label>
              <label>End X<input aria-label="Wall end X in metres" type="number" step="0.25" defaultValue={selectedWall.end[0]} onBlur={event => handleWallUpdate({ end: [Number(event.currentTarget.value), selectedWall.end[1]] })} /></label>
              <label>End Z<input aria-label="Wall end Z in metres" type="number" step="0.25" defaultValue={selectedWall.end[1]} onBlur={event => handleWallUpdate({ end: [selectedWall.end[0], Number(event.currentTarget.value)] })} /></label>
            </div>
            <div className="plan-opening-actions">
              <button onClick={() => { const length = planWallLength(selectedWall.start, selectedWall.end); const width = Math.min(0.9, length); onOpeningAdd({ id: `opening-${crypto.randomUUID()}`, kind: "door", hostWallId: selectedWall.id, offset: (length - width) / 2, width, sillHeight: 0, height: Math.min(2.1, selectedWall.height) }); }}>+ Door</button>
              <button onClick={() => { const length = planWallLength(selectedWall.start, selectedWall.end); const width = Math.min(1.2, length); const sillHeight = Math.min(0.9, selectedWall.height * 0.2); onOpeningAdd({ id: `opening-${crypto.randomUUID()}`, kind: "window", hostWallId: selectedWall.id, offset: (length - width) / 2, width, sillHeight, height: Math.max(0.1, Math.min(1.2, selectedWall.height - sillHeight)) }); }}>+ Window</button>
            </div>
            <button className="plan-delete" onClick={() => onWallRemove(selectedWall.id)}>Delete wall</button>
          </>
        ) : (
          <>
            <div className="plan-empty-selection"><strong>No element selected</strong><span>Draw walls, define an explicit floor boundary, create named room polygons, or select an existing element to edit it.</span></div>
            {mode === "room" && <label>New room name<input aria-label="New room name" value={roomName} onChange={event => setRoomName(event.target.value)} /></label>}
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
                : <div className="plan-floor-coverage" role="status">
                    <strong>{floorCoverage.valid ? "Room coverage complete" : "Room coverage needs attention"}</strong>
                    <span>Target {floorCoverage.targetArea.toFixed(2)} m² · Assigned {floorCoverage.assignedUnionArea.toFixed(2)} m²</span>
                    {floorCoverage.issues.map(issue => <span key={issue.code}>{issue.message}: {issue.area.toFixed(2)} m²</span>)}
                  </div>)}
            </>}
          </>
        )}
        {error && <p className="plan-error" role="alert">{error}</p>}
      </aside>
    </section>
  );
}
