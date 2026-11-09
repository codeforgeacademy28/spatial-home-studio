import { useMemo, useState, type MouseEvent } from "react";
import type { BuildingModel, LevelId, Wall } from "../domain/building";
import { clientPointToPlan, planWallLength, type PlanBounds, type PlanPoint } from "./plan-editor-geometry";

type ToolMode = "select" | "wall";

interface PlanEditorProps {
  building: BuildingModel;
  activeLevelId: LevelId;
  selectedWallId: string | null;
  onSelectWall: (wallId: string | null) => void;
  onWallAdd: (wall: Wall) => void;
  onWallUpdate: (wallId: string, patch: Partial<Omit<Wall, "id">>) => void;
  onWallRemove: (wallId: string) => void;
}

function formatMetres(value: number): string {
  return `${value.toFixed(2)} m`;
}

export function PlanEditor({
  building, activeLevelId, selectedWallId, onSelectWall, onWallAdd, onWallUpdate, onWallRemove,
}: PlanEditorProps) {
  const [mode, setMode] = useState<ToolMode>("select");
  const [firstPoint, setFirstPoint] = useState<PlanPoint | null>(null);
  const [error, setError] = useState<string | null>(null);
  const bounds = building.siteBounds;
  const [minX, minZ, maxX, maxZ] = bounds;
  const viewBounds = useMemo<PlanBounds>(() => bounds, [bounds]);
  const walls = building.walls.filter(wall => wall.levelId === activeLevelId);
  const selectedWall = building.walls.find(wall => wall.id === selectedWallId && wall.levelId === activeLevelId) ?? null;
  const width = maxX - minX;
  const depth = maxZ - minZ;

  function chooseMode(next: ToolMode) {
    setMode(next);
    setFirstPoint(null);
    setError(null);
  }

  function handlePlanClick(event: MouseEvent<SVGSVGElement>) {
    if (mode !== "wall") {
      onSelectWall(null);
      return;
    }
    try {
      const point = clientPointToPlan(
        event.clientX, event.clientY, event.currentTarget.getBoundingClientRect(), viewBounds, 0.25,
      );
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
        </div>
        <span className="plan-instructions">
          {mode === "wall" ? firstPoint ? "Choose the wall end point" : "Choose the wall start point" : "Select a wall or choose Draw wall"}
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
          <rect x={minX} y={minZ} width={width} height={depth} fill="url(#plan-grid-minor)" />
          <rect x={minX} y={minZ} width={width} height={depth} fill="url(#plan-grid-major)" />
          {building.rooms.filter(room => room.levelId === activeLevelId && room.boundary).map(room => (
            <polygon key={room.id} points={room.boundary!.map(point => point.join(",")).join(" ")} fill="#eaf1e8" fillOpacity="0.45" stroke="#b8c9b7" strokeDasharray="0.08 0.08" strokeWidth="0.025" />
          ))}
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
          {building.openings.filter(opening => building.walls.find(wall => wall.id === opening.hostWallId)?.levelId === activeLevelId).map(opening => {
            const host = building.walls.find(wall => wall.id === opening.hostWallId)!;
            const length = planWallLength(host.start, host.end);
            const ux = (host.end[0] - host.start[0]) / length, uz = (host.end[1] - host.start[1]) / length;
            const start: PlanPoint = [host.start[0] + ux * opening.offset, host.start[1] + uz * opening.offset];
            const end: PlanPoint = [start[0] + ux * opening.width, start[1] + uz * opening.width];
            return <line key={opening.id} x1={start[0]} y1={start[1]} x2={end[0]} y2={end[1]} stroke={opening.kind === "door" ? "#f7fbf5" : "#8eb8c5"} strokeWidth={Math.max(0.16, host.thickness * 1.3)} />;
          })}
          {firstPoint && <g pointerEvents="none"><circle cx={firstPoint[0]} cy={firstPoint[1]} r="0.09" fill="#2f7650" /><circle cx={firstPoint[0]} cy={firstPoint[1]} r="0.17" fill="none" stroke="#2f7650" strokeWidth="0.025" /></g>}
        </svg>
        <div className="plan-north">N ↑</div>
        <div className="plan-scale">All dimensions in metres · schematic plan only</div>
      </div>
      <aside className="plan-inspector">
        {selectedWall ? (
          <>
            <div className="plan-inspector-heading"><strong>Wall properties</strong><span>{selectedWall.role}</span></div>
            <label>Thickness (m)<input aria-label="Wall thickness in metres" type="number" min="0.05" max="1" step="0.01" value={selectedWall.thickness} onChange={event => handleWallUpdate({ thickness: Number(event.target.value) })} /></label>
            <label>Height (m)<input aria-label="Wall height in metres" type="number" min="0.5" max="10" step="0.05" value={selectedWall.height} onChange={event => handleWallUpdate({ height: Number(event.target.value) })} /></label>
            <div className="plan-wall-measure">Length <strong>{formatMetres(planWallLength(selectedWall.start, selectedWall.end))}</strong></div>
            <div className="plan-coordinate-grid" key={selectedWall.id} aria-label="Wall endpoint coordinates">
              <label>Start X<input aria-label="Wall start X in metres" type="number" step="0.25" defaultValue={selectedWall.start[0]} onBlur={event => handleWallUpdate({ start: [Number(event.currentTarget.value), selectedWall.start[1]] })} /></label>
              <label>Start Z<input aria-label="Wall start Z in metres" type="number" step="0.25" defaultValue={selectedWall.start[1]} onBlur={event => handleWallUpdate({ start: [selectedWall.start[0], Number(event.currentTarget.value)] })} /></label>
              <label>End X<input aria-label="Wall end X in metres" type="number" step="0.25" defaultValue={selectedWall.end[0]} onBlur={event => handleWallUpdate({ end: [Number(event.currentTarget.value), selectedWall.end[1]] })} /></label>
              <label>End Z<input aria-label="Wall end Z in metres" type="number" step="0.25" defaultValue={selectedWall.end[1]} onBlur={event => handleWallUpdate({ end: [selectedWall.end[0], Number(event.currentTarget.value)] })} /></label>
            </div>
            <button className="plan-delete" onClick={() => onWallRemove(selectedWall.id)}>Delete wall</button>
          </>
        ) : (
          <div className="plan-empty-selection"><strong>No wall selected</strong><span>Draw a wall using two snapped points, or select an existing wall to edit its dimensions.</span></div>
        )}
        {error && <p className="plan-error" role="alert">{error}</p>}
      </aside>
    </section>
  );
}
