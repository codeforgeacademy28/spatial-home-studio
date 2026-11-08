import { useEffect, useMemo, useState } from "react";
import { BufferGeometry, DoubleSide, ExtrudeGeometry, Float32BufferAttribute, Path, Shape, ShapeUtils, Vector2 } from "three";
import { Canvas } from "@react-three/fiber";
import { Environment, Grid, OrbitControls, Text } from "@react-three/drei";
import { ArrowDownToLine, Box, Check, ChevronDown, CircleHelp, Eye, FileText, Layers3, Lightbulb, Maximize2, MousePointer2, Plus, Ruler, Settings2, Share2, Sofa, Sparkles, Sun, Undo2, Redo2, PanelsTopLeft, ZoomIn } from "lucide-react";
import { demoBuilding, wallPrism, type LevelId, type Wall } from "./domain/building";
import { buildDemoWallVolumeShells } from "./geometry/demo-wall-volume-shells";
import type { WallBoundaryFace, WallUnifiedBoundaryShell } from "./geometry/wall-volume-shell";
import { WalkthroughControls } from "./viewer/WalkthroughControls";

function WallMesh({ wall, elevation }: { wall: Wall; elevation: number }) {
  const p = wallPrism(wall);
  const external = wall.role === "external";
  return (
    <mesh position={[p.centerX, elevation + p.height / 2, p.centerZ]} rotation={[0, p.angleY, 0]} castShadow receiveShadow>
      <boxGeometry args={[p.length, p.height, p.thickness]} />
      <meshStandardMaterial color={external ? "#e5e0d4" : "#b8c2b6"} roughness={0.82} />
    </mesh>
  );
}

function FloorSlab({ levelId, elevation }: { levelId: LevelId; elevation: number }) {
  const geometry = useMemo(() => {
    const levelWalls = demoBuilding.walls.filter(wall => wall.levelId === levelId);
    const openings = demoBuilding.stairs.filter(stair => stair.toLevelId === levelId).map(stair => stair.openingBounds);
    if (!levelWalls.length) return new ExtrudeGeometry(new Shape(), { depth: 0.18, bevelEnabled: false });
    const xs = levelWalls.flatMap(wall => [wall.start[0], wall.end[0]]);
    const zs = levelWalls.flatMap(wall => [wall.start[1], wall.end[1]]);
    const minX = Math.min(...xs), maxX = Math.max(...xs), minZ = Math.min(...zs), maxZ = Math.max(...zs);
    const shape = new Shape();
    shape.moveTo(minX, minZ); shape.lineTo(maxX, minZ); shape.lineTo(maxX, maxZ); shape.lineTo(minX, maxZ); shape.closePath();
    for (const opening of openings) {
      const hole = new Path();
      hole.moveTo(opening[0], opening[1]); hole.lineTo(opening[0], opening[3]); hole.lineTo(opening[2], opening[3]); hole.lineTo(opening[2], opening[1]); hole.closePath();
      shape.holes.push(hole);
    }
    return new ExtrudeGeometry(shape, { depth: 0.18, bevelEnabled: false, curveSegments: 1 });
  }, [levelId]);
  useEffect(() => () => geometry.dispose(), [geometry]);
  return <mesh geometry={geometry} position={[0, elevation, 0]} rotation={[Math.PI / 2, 0, 0]} receiveShadow>
    <meshStandardMaterial color={levelId === demoBuilding.levels[0]?.id ? "#d7d0c2" : "#c7d2c7"} side={DoubleSide} roughness={1} />
  </mesh>;
}

function StairMesh() {
  return <group>
    {demoBuilding.stairs.flatMap(stair => {
      const from = demoBuilding.levels.find(level => level.id === stair.fromLevelId)!;
      const to = demoBuilding.levels.find(level => level.id === stair.toLevelId)!;
      const flights = stair.flights ?? [{ start: stair.start, end: stair.end, riserCount: stair.riserCount, treadDepth: stair.treadDepth, riserHeight: stair.riserHeight }];
      let accumulatedRise = 0;
      const flightMeshes = flights.flatMap((flight, flightIndex) => {
        const dx = flight.end[0] - flight.start[0], dz = flight.end[1] - flight.start[1];
        const length = Math.hypot(dx, dz);
        const ux = dx / length, uz = dz / length;
        const angle = Math.atan2(dx, dz);
        const baseY = from.elevation + accumulatedRise;
        const topY = baseY + flight.riserCount * flight.riserHeight;
        accumulatedRise += flight.riserCount * flight.riserHeight;
        const rails = [-1, 1].flatMap(side => {
          const ox = -uz * side * (stair.width / 2 + 0.04), oz = ux * side * (stair.width / 2 + 0.04);
          const sx = flight.start[0] + ox, sz = flight.start[1] + oz;
          const ex = flight.end[0] + ox, ez = flight.end[1] + oz;
          const railLength = Math.hypot(length, topY - baseY);
          const rotation: [number, number, number] = [Math.atan2(ez - sz, topY - baseY), 0, -Math.atan2(ex - sx, Math.hypot(topY - baseY, ez - sz))];
          return [
            <mesh key={stair.id + "-handrail-" + flightIndex + "-" + side} position={[(sx + ex) / 2, (baseY + topY) / 2 + 0.82, (sz + ez) / 2]} rotation={rotation}>
              <cylinderGeometry args={[0.035, 0.035, railLength, 8]} /><meshStandardMaterial color="#626b62" metalness={0.25} roughness={0.55} />
            </mesh>,
            ...Array.from({ length: flight.riserCount + 1 }, (_, index) => {
              const f = index / flight.riserCount;
              return <mesh key={stair.id + "-rail-post-" + flightIndex + "-" + side + "-" + index} position={[sx + (ex - sx) * f, baseY + (topY - baseY) * f + 0.47, sz + (ez - sz) * f]} castShadow>
                <cylinderGeometry args={[0.025, 0.025, 0.96, 6]} /><meshStandardMaterial color="#747a70" />
              </mesh>;
            }),
          ];
        });
        const treads = Array.from({ length: flight.riserCount }, (_, index) => {
          const fraction = (index + 0.5) / flight.riserCount;
          const y = baseY + (index + 1) * flight.riserHeight;
          const x = flight.start[0] + dx * fraction, z = flight.start[1] + dz * fraction;
          return <group key={stair.id + "-flight-" + flightIndex + "-step-" + index}>
            <mesh position={[x, y - 0.035, z]} rotation={[0, angle, 0]} castShadow receiveShadow><boxGeometry args={[stair.width, 0.07, flight.treadDepth + 0.015]} /><meshStandardMaterial color="#b9aa91" roughness={0.82} /></mesh>
            <mesh position={[x, y - flight.riserHeight / 2, z - uz * flight.treadDepth / 2]} rotation={[0, angle, 0]} castShadow><boxGeometry args={[stair.width, flight.riserHeight, 0.045]} /><meshStandardMaterial color="#a7957b" roughness={0.85} /></mesh>
          </group>;
        });
        return [...rails, ...treads];
      });
      const landings = (stair.landings ?? []).map((landing, index) => <mesh key={stair.id + "-landing-" + index} position={[landing.center[0], landing.elevation - 0.04, landing.center[1]]} receiveShadow>
        <boxGeometry args={[landing.width, 0.08, landing.depth]} /><meshStandardMaterial color="#b9aa91" roughness={0.82} />
      </mesh>);
      return [
        <mesh key={stair.id + "-lower-landing"} position={[flights[0].start[0], from.elevation - 0.04, flights[0].start[1]]} receiveShadow><boxGeometry args={[stair.width + 0.1, 0.08, 0.6]} /><meshStandardMaterial color="#b9aa91" roughness={0.82} /></mesh>,
        <mesh key={stair.id + "-upper-landing"} position={[flights[flights.length - 1].end[0], to.elevation - 0.04, flights[flights.length - 1].end[1]]} receiveShadow><boxGeometry args={[stair.width + 0.1, 0.08, 0.6]} /><meshStandardMaterial color="#b9aa91" roughness={0.82} /></mesh>,
        ...landings, ...flightMeshes,
      ];
    })}
  </group>;
}

function WallBoundaryMesh({ face }: { face: WallBoundaryFace }) {
  const geometry = useMemo(() => {
    const result = new BufferGeometry();
    const positions: number[] = [];
    const indices: number[] = [];
    if (face.kind === "side") {
      for (const vertex of face.vertices) positions.push(vertex.x, vertex.z, vertex.y);
      indices.push(0, 1, 2, 0, 2, 3);
    } else {
      const contour = face.outer.map(point => new Vector2(point.x, point.y));
      const holes = face.holes.map(ring => ring.map(point => new Vector2(point.x, point.y)));
      const allPoints = [...face.outer, ...face.holes.flat()];
      for (const point of allPoints) positions.push(point.x, face.elevation, point.y);
      const triangles = ShapeUtils.triangulateShape(contour, holes);
      for (const triangle of triangles) indices.push(...triangle);
    }
    result.setAttribute("position", new Float32BufferAttribute(positions, 3));
    result.setIndex(indices);
    result.computeVertexNormals();
    return result;
  }, [face]);
  useEffect(() => () => geometry.dispose(), [geometry]);
  const color = face.kind === "side" ? "#ded8cb" : face.surface === "interface" ? "#b8a992" : "#d5d0c5";
  return (
    <mesh geometry={geometry} castShadow receiveShadow>
      <meshStandardMaterial color={color} roughness={0.82} side={DoubleSide} />
    </mesh>
  );
}

function HouseScene({
  activeLevel, onLevelChange, onRoomChange, showBoth, showGeometryPreview, walkthrough, shellsByLevel,
}: {
  activeLevel: LevelId;
  onLevelChange: (level: LevelId) => void;
  onRoomChange: (roomId: string) => void;
  showBoth: boolean;
  showGeometryPreview: boolean;
  walkthrough: boolean;
  shellsByLevel: Record<LevelId, WallUnifiedBoundaryShell>;
}) {
  const levels = showBoth || walkthrough ? demoBuilding.levels : demoBuilding.levels.filter((l) => l.id === activeLevel);
  return (
    <>
      <color attach="background" args={["#e8e9e2"]} />
      <ambientLight intensity={1.1} />
      <directionalLight position={[8, 14, 7]} intensity={2.1} castShadow shadow-mapSize={[2048, 2048]} />
      <group>
        {levels.map((level) => (
          <group key={level.id} position={[0, 0, 0]}>
            <FloorSlab levelId={level.id} elevation={level.elevation} />
            {showGeometryPreview || walkthrough
              ? shellsByLevel[level.id].faces.filter(face => !(face.kind === "cap" && face.surface === "bottom")).map(face => <WallBoundaryMesh key={face.id} face={face} />)
              : demoBuilding.walls.filter((w) => w.levelId === level.id).map((wall) => (
                <WallMesh key={wall.id} wall={wall} elevation={level.elevation} />
              ))}
            {level.id === "ground" && (
              <>
                <mesh position={[2.2, 0.42, 2.1]} castShadow>
                  <boxGeometry args={[2.4, 0.8, 1.1]} />
                  <meshStandardMaterial color="#b4a18a" />
                </mesh>
                <mesh position={[7.3, 0.45, 5.7]} castShadow>
                  <boxGeometry args={[2.3, 0.9, 1.2]} />
                  <meshStandardMaterial color="#829887" />
                </mesh>
              </>
            )}
            <Text position={[0.25, level.elevation + 0.12, 0.25]} rotation={[-Math.PI / 2, 0, 0]} fontSize={0.22} color="#536258" anchorX="left">
              {level.name.toUpperCase()}
            </Text>
          </group>
        ))}
      </group>
      <StairMesh />
      <Grid position={[5, -0.12, 4]} args={[30, 30]} cellSize={1} cellThickness={0.5} cellColor="#c5c9c0" sectionSize={5} sectionThickness={1} sectionColor="#aeb8ac" fadeDistance={30} infiniteGrid />
      <Environment preset="city" />
      {walkthrough ? <WalkthroughControls levelId={activeLevel} onLevelChange={onLevelChange} onRoomChange={onRoomChange} /> : <OrbitControls makeDefault target={[5, 1.7, 4]} minDistance={5} maxDistance={28} maxPolarAngle={Math.PI / 2.05} />}
    </>
  );
}

const tools = [
  { icon: MousePointer2, label: "Select", active: true },
  { icon: PanelsTopLeft, label: "Walls" },
  { icon: Layers3, label: "Levels" },
  { icon: Sofa, label: "Furniture" },
  { icon: Lightbulb, label: "Lighting" },
  { icon: Ruler, label: "Measure" },
];

export default function App() {
  const [activeLevel, setActiveLevel] = useState<LevelId>("ground");
  const [activeRoomId, setActiveRoomId] = useState("g-room-east");
  const [showBoth, setShowBoth] = useState(true);
  const [viewMode, setViewMode] = useState<"model" | "walkthrough">("model");
  const [selected, setSelected] = useState("Exterior wall");
  const [showGeometryPreview, setShowGeometryPreview] = useState(false);
  const shellsByLevel = useMemo(() => buildDemoWallVolumeShells(), []);
  const active = useMemo(() => demoBuilding.levels.find((l) => l.id === activeLevel)!, [activeLevel]);
  const activeRoomName = demoBuilding.rooms.find(room => room.id === activeRoomId)?.name ?? "Outside";

  return (
    <main className="studio-shell">
      <header className="topbar">
        <div className="brand"><div className="brand-mark"><Box size={19} /></div><span>spatial<span className="brand-light">studio</span></span><span className="beta">EARLY ACCESS</span></div>
        <div className="project-title"><span className="crumb">Projects</span><span className="slash">/</span><strong>Courtyard House</strong><ChevronDown size={14} /></div>
        <div className="top-actions"><span className="save-state"><span className="save-dot" /> All changes saved</span><button className="icon-button" title="Undo"><Undo2 size={17}/></button><button className="icon-button" title="Redo"><Redo2 size={17}/></button><button className="share-button"><Share2 size={15}/> Share</button><button className="export-button"><ArrowDownToLine size={15}/> Export</button><div className="avatar">M</div></div>
      </header>

      <section className="workspace">
        <aside className="left-rail">
          <div className="rail-heading">DESIGN</div>
          {tools.map(({ icon: Icon, label, active: isActive }) => <button key={label} className={`tool-item ${isActive ? "tool-active" : ""}`} onClick={() => setSelected(label)}><Icon size={18}/><span>{label}</span></button>)}
          <div className="rail-divider" />
          <div className="rail-heading">PROJECT</div>
          <button className="tool-item"><FileText size={18}/><span>Drawings</span></button>
          <button className="tool-item"><Settings2 size={18}/><span>Settings</span></button>
          <div className="rail-bottom"><button className="tool-item"><CircleHelp size={18}/><span>Help centre</span></button></div>
        </aside>

        <section className="viewport-column">
          <div className="canvas-toolbar">
            <div className="view-tabs"><button className="view-tab">2D Plan</button><button className={`view-tab ${viewMode === "model" ? "active-tab" : ""}`} onClick={() => setViewMode("model")}><Box size={14}/> 3D Model</button><button className={`view-tab ${viewMode === "walkthrough" ? "active-tab" : ""}`} onClick={() => { setViewMode("walkthrough"); setShowBoth(false); }}>Walkthrough</button></div>
            <div className="canvas-actions"><button className={`soft-button preview-toggle ${showGeometryPreview ? "preview-active" : ""}`} onClick={() => setShowGeometryPreview(value => !value)}><Layers3 size={14}/> {showGeometryPreview ? "Standard model" : "Solid preview"}</button><button className="soft-button"><Eye size={15}/> View options <ChevronDown size={13}/></button><button className="square-button"><Maximize2 size={15}/></button></div>
          </div>
          <div className="viewport">
            <div className="viewport-caption"><span className="live-dot"/> LIVE MODEL <span className="caption-separator">/</span> {showBoth ? "ALL LEVELS" : active.name.toUpperCase()}</div>
            <Canvas shadows camera={{ position: [13, 11, 14], fov: 38 }} dpr={[1, 1.7]}>
              <HouseScene activeLevel={activeLevel} onLevelChange={setActiveLevel} onRoomChange={setActiveRoomId} showBoth={showBoth && viewMode === "model"} showGeometryPreview={showGeometryPreview} walkthrough={viewMode === "walkthrough"} shellsByLevel={shellsByLevel} />
            </Canvas>
            {showGeometryPreview && <div className="geometry-warning">EXPERIMENTAL CLOSED WALL SHELL · NOT CONSTRUCTION CERTIFIED</div>}
            {viewMode === "walkthrough" && <div className="walkthrough-hud"><strong>WALKTHROUGH PREVIEW · {activeRoomName.toUpperCase()}</strong><span>Click the model to look around · WASD / arrows or touch pad to move · drag the right pad to look · Esc releases mouse</span><small>All storeys and real door openings shown · walls block movement · use the switchback stair to change floors · mobile touch controls enabled</small></div>}
            <div className="view-compass"><span>N</span><div className="compass-ring"><div className="compass-needle"/></div></div>
            <div className="canvas-zoom"><button><Plus size={15}/></button><button><ZoomIn size={15}/></button></div>
            <div className="model-status"><span className="status-check"><Check size={12}/></span> Concept model <span className="status-divider"/> Dimensions in metres</div>
          </div>
          <div className="bottom-strip"><div><span className="strip-label">MODEL</span><strong>Courtyard House</strong></div><div className="strip-metrics"><span><b>2</b> levels</span><span><b>10</b> walls</span><span><b>80 m²</b> footprint</span></div><button className="strip-expand"><Maximize2 size={14}/></button></div>
        </section>

        <aside className="right-panel">
          <div className="panel-head"><div><span className="eyebrow">BUILDING MODEL</span><h2>Project explorer</h2></div><button className="icon-button"><Plus size={17}/></button></div>
          <div className="level-switch"><button className={showBoth ? "level-choice selected" : "level-choice"} onClick={() => setShowBoth(true)}>All levels</button><button className={!showBoth && activeLevel === "ground" ? "level-choice selected" : "level-choice"} onClick={() => {setShowBoth(false);setActiveLevel("ground");}}>Ground</button><button className={!showBoth && activeLevel === "first" ? "level-choice selected" : "level-choice"} onClick={() => {setShowBoth(false);setActiveLevel("first");}}>First</button></div>
          <div className="tree-list">
            <div className="tree-row tree-root"><ChevronDown size={14}/><Layers3 size={16}/><strong>Courtyard House</strong><span className="tree-count">2</span></div>
            {demoBuilding.levels.map((level, i) => <div key={level.id} className="level-group"><button className={`tree-row level-row ${activeLevel === level.id ? "tree-selected" : ""}`} onClick={() => {setActiveLevel(level.id);setShowBoth(false);}}><ChevronDown size={13}/><Layers3 size={15}/><span>{level.name}</span><span className="tree-count">{i === 0 ? "12" : "6"}</span></button><div className="tree-children"><button className="tree-row child-row" onClick={() => setSelected("Walls")}><span className="tree-bullet wall-bullet"/>Walls <span className="tree-count">{i === 0 ? "5" : "5"}</span></button><button className="tree-row child-row" onClick={() => setSelected("Doors & windows")}><span className="tree-bullet opening-bullet"/>Doors & windows <span className="tree-count">{i === 0 ? "2" : "1"}</span></button><button className="tree-row child-row" onClick={() => setSelected("Furniture")}><span className="tree-bullet furniture-bullet"/>Furniture <span className="tree-count">{i === 0 ? "2" : "0"}</span></button></div></div>)}
            <button className="add-level"><Plus size={14}/> Add a level</button>
          </div>
          <div className="panel-divider"/>
          <div className="properties-head"><div><span className="eyebrow">SELECTION</span><h2>{selected}</h2></div><span className="selection-icon"><Box size={15}/></span></div>
          <div className="property-card"><div className="property-label">ELEMENT TYPE</div><div className="property-value">Architectural element <ChevronDown size={14}/></div><div className="property-grid"><div><span>LEVEL</span><strong>{active.name}</strong></div><div><span>STATUS</span><strong className="verified"><Check size={12}/> Concept</strong></div></div><div className="property-note"><Sparkles size={14}/> Select any element in the model to inspect its properties.</div></div>
          <div className="inspector-footer"><Sun size={15}/><span>Design clarity, built on precision.</span></div>
        </aside>
      </section>
      <footer className="statusbar"><span><span className="online-dot"/> Workspace ready</span><span>METRIC · METRES</span><span>SPATIAL HOME STUDIO <b>0.1.0</b></span></footer>
    </main>
  );
}