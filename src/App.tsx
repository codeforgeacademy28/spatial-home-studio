import { useEffect, useMemo, useState } from "react";
import { BufferGeometry, DoubleSide, ExtrudeGeometry, Float32BufferAttribute, Path, Shape, ShapeUtils, Vector2 } from "three";
import { Canvas } from "@react-three/fiber";
import { Environment, Grid, OrbitControls, Text } from "@react-three/drei";
import { ArrowDownToLine, Box, Check, ChevronDown, Layers3, Lightbulb, MousePointer2, Plus, Ruler, Sofa, Sparkles, Sun, Undo2, Redo2, PanelsTopLeft } from "lucide-react";
import { demoBuilding, wallPrism, type BuildingModel, type CeilingOpening, type CeilingSurface, type Level, type LevelId, type RoofSurface, type Wall } from "./domain/building";
import { deriveDoorLeafPlanPose } from "./domain/door-leaf";
import { deriveWindowAssemblyParts } from "./domain/window-assembly";
import type { StructuralBeam, StructuralColumn, StructuralFoundation, StructuralModel } from "./domain/structural-model";
import type { MepComponent, RoofAssembly } from "./domain/building-systems";
import { MEP_DISCIPLINE_COLORS, buildMepPrimitives, buildSystemRoofTriangles } from "./geometry/system-assembly-geometry";
import { calculateStructuralQuantitySchedule } from "./domain/structural-model";
import { structuralQuantityScheduleToCsv } from "./domain/structural-quantities-csv";
import { diagnoseStructuralConnectivity } from "./domain/structural-connectivity";
import { solveLinearStaticFrame, type LinearFrameAnalysisResult } from "./domain/linear-static-frame-solver";
import { decodeLinearFrameAnalysisSelection, encodeLinearFrameAnalysisSelection } from "./domain/linear-frame-analysis-selection";
import { linearFrameAnalysisResultToCsv } from "./domain/linear-frame-analysis-result-csv";
import { BuildingEditHistory, type BuildingEditCommand } from "./domain/editor-commands";
import { encodeBuildingProject, loadBuildingProject, saveBuildingProject } from "./domain/project-storage";
import { validateBuildingSystems } from "./domain/building-systems";
import { PlanEditor } from "./editor/PlanEditor";
import { BuildingSystemsPanel } from "./editor/BuildingSystemsPanel";
import { buildDemoWallVolumeShells } from "./geometry/demo-wall-volume-shells";
import { roofSurfacePoint } from "./geometry/roof-plane";
import { buildFloorSlabCollisionModel } from "./geometry/floor-slab-collision";
import { buildCeilingPlanRegions } from "./geometry/ceiling-plan-regions";
import { buildStairFlightGuardSegments, buildStairLandingGuardSegments, type StairGuardSegment, STAIR_TREAD_THICKNESS, STAIR_TREAD_DEPTH_EXTRA, STAIR_RISER_DEPTH, STAIR_LANDING_THICKNESS, STAIR_END_LANDING_DEPTH, STAIR_END_LANDING_WIDTH_MARGIN } from "./geometry/stair-solid-collision";
import { calculateRoomAreaSchedule } from "./domain/room-quantities";
import { roomAreaScheduleToCsv } from "./domain/room-quantities-csv";
import { calculateOpeningSchedule, openingScheduleToCsv } from "./domain/opening-quantities";
import { buildingPlanToDxf } from "./domain/dxf-export";
import type { WallBoundaryFace, WallUnifiedBoundaryShell } from "./geometry/wall-volume-shell";
import { WalkthroughControls } from "./viewer/WalkthroughControls";

function StructuralNumberField({ label, value, step = 0.05, onCommit }: { label: string; value: number; step?: number; onCommit: (value: number) => boolean | void }) {
  const [draft, setDraft] = useState(String(value));
  useEffect(() => setDraft(String(value)), [value]);
  const commit = () => {
    const parsed = Number(draft);
    if (draft.trim() !== "" && Number.isFinite(parsed)) {
      const accepted = onCommit(parsed);
      setDraft(String(accepted === false ? value : parsed));
    } else setDraft(String(value));
  };
  return <label style={{ display: "flex", flexDirection: "column", gap: 3, minWidth: 0, fontSize: 11, color: "#69756b" }}>
    {label}
    <input type="number" step={step} value={draft} onChange={event => setDraft(event.currentTarget.value)} onBlur={commit} style={{ width: "100%", minWidth: 0, boxSizing: "border-box", padding: "5px 6px", border: "1px solid #d7ded5", borderRadius: 5, background: "#fff", color: "#29382f", fontSize: 12 }} />
  </label>;
}

function WallMesh({ wall, elevation, openings }: { wall: Wall; elevation: number; openings: readonly import("./domain/schema").HostedOpening[] }) {
  const p = wallPrism(wall);
  const geometry = useMemo(() => {
    const shape = new Shape();
    shape.moveTo(0, 0);
    shape.lineTo(p.length, 0);
    shape.lineTo(p.length, p.height);
    shape.lineTo(0, p.height);
    shape.closePath();
    for (const opening of openings) {
      const hole = new Path();
      hole.moveTo(opening.offset, opening.sillHeight);
      hole.lineTo(opening.offset, opening.sillHeight + opening.height);
      hole.lineTo(opening.offset + opening.width, opening.sillHeight + opening.height);
      hole.lineTo(opening.offset + opening.width, opening.sillHeight);
      hole.closePath();
      shape.holes.push(hole);
    }
    const result = new ExtrudeGeometry(shape, { depth: p.thickness, bevelEnabled: false, curveSegments: 1 });
    result.translate(0, 0, -p.thickness / 2);
    return result;
  }, [openings, p.height, p.length, p.thickness]);
  useEffect(() => () => geometry.dispose(), [geometry]);
  const external = wall.role === "external";
  return (
    <group position={[wall.start[0], elevation, wall.start[1]]} rotation={[0, p.angleY, 0]}>
      <mesh geometry={geometry} castShadow receiveShadow>
        <meshStandardMaterial color={external ? "#e5e0d4" : "#b8c2b6"} roughness={0.82} />
      </mesh>
      {openings.filter(opening => opening.kind === "window" && opening.windowAssembly).flatMap(opening =>
        deriveWindowAssemblyParts(opening, wall.thickness).map(part => (
          <mesh key={opening.id + ":" + part.id} position={[part.centerX, part.centerY, 0]} castShadow receiveShadow>
            <boxGeometry args={[part.width, part.height, part.depth]} />
            {part.role === "glazing"
              ? <meshPhysicalMaterial color="#a7cbd2" transparent opacity={0.38} roughness={0.08} metalness={0.04} side={DoubleSide} />
              : <meshStandardMaterial color="#718a83" roughness={0.42} />}
          </mesh>
        ))
      )}
      {openings.filter(opening => opening.kind === "door" && opening.doorLeaf).map(opening => {
        const leaf = opening.doorLeaf!;
        const pose = deriveDoorLeafPlanPose(wall, opening);
        return <group key={opening.id + ":leaf"} position={[pose.hingeOffset, opening.sillHeight, 0]}>
          <group rotation={[0, pose.angleRad, 0]}>
            <mesh position={[pose.directionSign * opening.width / 2, opening.height / 2, 0]} castShadow receiveShadow>
              <boxGeometry args={[opening.width, opening.height, leaf.thickness]} />
              <meshStandardMaterial color="#8b684c" roughness={0.72} />
            </mesh>
          </group>
        </group>;
      })}
    </group>
  );
}
function FloorSlab({ building, levelId, elevation }: { building: BuildingModel; levelId: LevelId; elevation: number }) {
  const slab = useMemo(() => {
    try {
      return { model: buildFloorSlabCollisionModel(building, levelId, { linear: 1e-8, area: 1e-10 }), error: false };
    } catch {
      // The same invalid topology fails closed in walkthrough collision; do not
      // render a permissive fallback slab that differs from the collision model.
      return { model: null, error: true };
    }
  }, [building, levelId]);
  const geometries = useMemo(() => (slab.model?.regions ?? []).map(region => {
    const shape = new Shape();
    region.outer.forEach((point, index) => index === 0 ? shape.moveTo(point.x, point.y) : shape.lineTo(point.x, point.y));
    shape.closePath();
    for (const ring of region.holes) {
      const hole = new Path();
      ring.forEach((point, index) => index === 0 ? hole.moveTo(point.x, point.y) : hole.lineTo(point.x, point.y));
      hole.closePath();
      shape.holes.push(hole);
    }
    return new ExtrudeGeometry(shape, {
      depth: slab.model!.thickness,
      bevelEnabled: false,
      curveSegments: 1,
    });
  }), [slab]);
  useEffect(() => () => geometries.forEach(geometry => geometry.dispose()), [geometries]);
  return <group>
    {geometries.map((geometry, index) => <mesh key={index} geometry={geometry} position={[0, elevation, 0]} rotation={[Math.PI / 2, 0, 0]} receiveShadow>
      <meshStandardMaterial color={levelId === demoBuilding.levels[0]?.id ? "#d7d0c2" : "#c7d2c7"} side={DoubleSide} roughness={1} />
    </mesh>)}
    {slab.error && <Text position={[0, elevation + 0.08, 0]} fontSize={0.18} color="#b91c1c" anchorX="center">Invalid floor slab geometry</Text>}
  </group>;
}

function RoofMesh({ roof, levelElevation, walkthrough = false }: { roof: RoofSurface; levelElevation: number; walkthrough?: boolean }) {
  const geometries = useMemo(() => roof.regions.map(region => {
    const shape = new Shape();
    region.outer.forEach(([x, z], index) => index === 0 ? shape.moveTo(x, z) : shape.lineTo(x, z));
    shape.closePath();
    for (const ring of region.holes) {
      const hole = new Path();
      ring.forEach(([x, z], index) => index === 0 ? hole.moveTo(x, z) : hole.lineTo(x, z));
      hole.closePath();
      shape.holes.push(hole);
    }
    const geometry = new ExtrudeGeometry(shape, { depth: roof.thickness, bevelEnabled: false, curveSegments: 1 });
    const position = geometry.attributes.position;
    for (let index = 0; index < position.count; index++) {
      const point = roofSurfacePoint(roof, levelElevation, [position.getX(index), position.getY(index)], position.getZ(index));
      position.setXYZ(index, point[0], point[1], point[2]);
    }
    position.needsUpdate = true;
    geometry.computeVertexNormals();
    geometry.computeBoundingBox();
    geometry.computeBoundingSphere();
    return geometry;
  }), [roof, levelElevation]);
  useEffect(() => () => geometries.forEach(geometry => geometry.dispose()), [geometries]);
  return <group>
    {geometries.map((geometry, index) => <mesh key={index} geometry={geometry} castShadow receiveShadow>
      <meshStandardMaterial color="#8b7560" side={DoubleSide} roughness={0.86} transparent={walkthrough} opacity={walkthrough ? 0.2 : 1} depthWrite={!walkthrough} />
    </mesh>)}
  </group>;
}

function CeilingMesh({ ceiling, levelElevation, walkthrough = false }: { ceiling: CeilingSurface; levelElevation: number; walkthrough?: boolean }) {
  const plan = useMemo(() => {
    try {
      return { regions: buildCeilingPlanRegions(ceiling, { linear: 1e-8, area: 1e-10 }), error: false };
    } catch {
      return { regions: [], error: true };
    }
  }, [ceiling]);
  const geometries = useMemo(() => plan.regions.map(region => {
    const shape = new Shape();
    region.outer.forEach((point, index) => index === 0 ? shape.moveTo(point.x, point.y) : shape.lineTo(point.x, point.y));
    shape.closePath();
    for (const ring of region.holes) {
      const hole = new Path();
      ring.forEach((point, index) => index === 0 ? hole.moveTo(point.x, point.y) : hole.lineTo(point.x, point.y));
      hole.closePath();
      shape.holes.push(hole);
    }
    const geometry = new ExtrudeGeometry(shape, { depth: ceiling.thickness, bevelEnabled: false, curveSegments: 1 });
    const position = geometry.attributes.position;
    for (let index = 0; index < position.count; index++) {
      const x = position.getX(index);
      const planZ = position.getY(index);
      const depth = position.getZ(index);
      position.setXYZ(index, x, levelElevation + ceiling.elevationOffset + depth, planZ);
    }
    position.needsUpdate = true;
    geometry.computeVertexNormals();
    geometry.computeBoundingBox();
    geometry.computeBoundingSphere();
    return geometry;
  }), [plan, ceiling.thickness, ceiling.elevationOffset, levelElevation]);
  useEffect(() => () => geometries.forEach(geometry => geometry.dispose()), [geometries]);
  return <group>
    {geometries.map((geometry, index) => <mesh key={index} geometry={geometry} castShadow receiveShadow>
      <meshStandardMaterial color="#d5d8d1" side={DoubleSide} roughness={0.92} transparent opacity={walkthrough ? 0.16 : 0.48} depthWrite={false} />
    </mesh>)}
    {plan.error && <Text position={[0, levelElevation + ceiling.elevationOffset, 0]} fontSize={0.16} color="#b91c1c" anchorX="center">Invalid ceiling geometry</Text>}
  </group>;
}

function StairGuardMesh({ guard }: { guard: StairGuardSegment }) {
  const [sx,sy,sz]=guard.start,[ex,ey,ez]=guard.end;
  const dx=ex-sx,dy=ey-sy,dz=ez-sz;
  const segmentLength=Math.hypot(dx,dy,dz);
  const rotation:[number,number,number]=[
    Math.atan2(dz,dy),0,-Math.atan2(dx,Math.hypot(dy,dz)),
  ];
  return <mesh key={guard.id} position={[(sx+ex)/2,(sy+ey)/2,(sz+ez)/2]} rotation={rotation} castShadow>
    <cylinderGeometry args={[guard.radius,guard.radius,segmentLength,guard.kind==="rail"?8:6]}/>
    <meshStandardMaterial color={guard.kind==="rail"?"#626b62":"#747a70"} metalness={guard.kind==="rail"?0.25:0} roughness={0.55}/>
  </mesh>;
}

function StairMesh({ building }: { building: BuildingModel }) {
  return <group>
    {building.stairs.flatMap(stair => {
      const from = building.levels.find(level => level.id === stair.fromLevelId)!;
      const to = building.levels.find(level => level.id === stair.toLevelId)!;
      const flights = stair.flights ?? [{ start: stair.start, end: stair.end, riserCount: stair.riserCount, treadDepth: stair.treadDepth, riserHeight: stair.riserHeight }];
      let accumulatedRise = 0;
      const flightMeshes = flights.flatMap((flight, flightIndex) => {
        const dx = flight.end[0] - flight.start[0], dz = flight.end[1] - flight.start[1];
        const length = Math.hypot(dx, dz);
        const ux = dx / length, uz = dz / length;
        const angle = Math.atan2(dx, dz);
        const baseY = from.elevation + accumulatedRise;
        accumulatedRise += flight.riserCount * flight.riserHeight;
        const rails = buildStairFlightGuardSegments(stair, flight, flightIndex, baseY).map(guard => <StairGuardMesh key={guard.id} guard={guard} />);
        const treads = Array.from({ length: flight.riserCount }, (_, index) => {
          const fraction = (index + 0.5) / flight.riserCount;
          const y = baseY + (index + 1) * flight.riserHeight;
          const x = flight.start[0] + dx * fraction, z = flight.start[1] + dz * fraction;
          return <group key={stair.id + "-flight-" + flightIndex + "-step-" + index}>
            <mesh position={[x, y - STAIR_TREAD_THICKNESS / 2, z]} rotation={[0, angle, 0]} castShadow receiveShadow><boxGeometry args={[stair.width, STAIR_TREAD_THICKNESS, flight.treadDepth + STAIR_TREAD_DEPTH_EXTRA]} /><meshStandardMaterial color="#b9aa91" roughness={0.82} /></mesh>
            <mesh position={[x - ux * flight.treadDepth / 2, y - flight.riserHeight / 2, z - uz * flight.treadDepth / 2]} rotation={[0, angle, 0]} castShadow><boxGeometry args={[stair.width, flight.riserHeight, STAIR_RISER_DEPTH]} /><meshStandardMaterial color="#a7957b" roughness={0.85} /></mesh>
          </group>;
        });
        return [...rails, ...treads];
      });
      const landings = (stair.landings ?? []).map((landing, index) => <mesh key={stair.id + "-landing-" + index} position={[landing.center[0], landing.elevation - STAIR_LANDING_THICKNESS / 2, landing.center[1]]} receiveShadow>
        <boxGeometry args={[landing.width, STAIR_LANDING_THICKNESS, landing.depth]} /><meshStandardMaterial color="#b9aa91" roughness={0.82} />
      </mesh>);
      const landingGuards = buildStairLandingGuardSegments(stair,from.elevation,to.elevation).map(guard=><StairGuardMesh key={guard.id} guard={guard}/>);
      return [
        <mesh key={stair.id + "-lower-landing"} position={[flights[0].start[0], from.elevation - STAIR_LANDING_THICKNESS / 2, flights[0].start[1]]} receiveShadow><boxGeometry args={[stair.width + STAIR_END_LANDING_WIDTH_MARGIN, STAIR_LANDING_THICKNESS, STAIR_END_LANDING_DEPTH]} /><meshStandardMaterial color="#b9aa91" roughness={0.82} /></mesh>,
        <mesh key={stair.id + "-upper-landing"} position={[flights[flights.length - 1].end[0], to.elevation - STAIR_LANDING_THICKNESS / 2, flights[flights.length - 1].end[1]]} receiveShadow><boxGeometry args={[stair.width + STAIR_END_LANDING_WIDTH_MARGIN, STAIR_LANDING_THICKNESS, STAIR_END_LANDING_DEPTH]} /><meshStandardMaterial color="#b9aa91" roughness={0.82} /></mesh>,
        ...landings, ...landingGuards, ...flightMeshes,
      ];
    })}
  </group>;
}

function StructuralMesh({ building, visibleLevelIds }: { building: BuildingModel; visibleLevelIds: readonly LevelId[] }) {
  const visible = new Set(visibleLevelIds);
  const structural = building.structural;
  if (!structural) return null;
  return <group>
    {structural.columns.filter(item => visible.has(item.levelId)).map(item => <mesh key={item.id} position={[item.center[0], item.baseElevation + item.height / 2, item.center[1]]} rotation={[0, -(item.rotationDegrees ?? 0) * Math.PI / 180, 0]} castShadow receiveShadow>
      <boxGeometry args={[item.width, item.height, item.depth]} />
      <meshStandardMaterial color="#778b83" metalness={0.12} roughness={0.68} />
    </mesh>)}
    {structural.beams.filter(item => visible.has(item.levelId)).map(item => {
      const dx = item.end[0] - item.start[0], dz = item.end[1] - item.start[1];
      const length = Math.hypot(dx, dz);
      return <mesh key={item.id} position={[(item.start[0] + item.end[0]) / 2, item.baseElevation + item.depth / 2, (item.start[1] + item.end[1]) / 2]} rotation={[0, -Math.atan2(dz, dx), 0]} castShadow receiveShadow>
        <boxGeometry args={[length, item.depth, item.width]} />
        <meshStandardMaterial color="#6f7f8b" metalness={0.16} roughness={0.65} />
      </mesh>;
    })}
    {structural.foundations.filter(item => visible.has(item.levelId)).map(item => <mesh key={item.id} position={[item.center[0], item.baseElevation + item.thickness / 2, item.center[1]]} rotation={[0, -(item.rotationDegrees ?? 0) * Math.PI / 180, 0]} castShadow receiveShadow>
      <boxGeometry args={[item.width, item.thickness, item.depth]} />
      <meshStandardMaterial color="#a18d78" roughness={0.9} />
    </mesh>)}
  </group>;
}

function SystemRoofMesh({ roof, level }: { roof: RoofAssembly; level: Level }) {
  const geometry = useMemo(() => {
    try {
      const result = new BufferGeometry();
      result.setAttribute("position", new Float32BufferAttribute(buildSystemRoofTriangles(roof, level), 3));
      result.computeVertexNormals();
      return result;
    } catch {
      // A corrupt saved roof must not break the whole 3D view.
      return null;
    }
  }, [roof, level]);
  useEffect(() => () => { geometry?.dispose(); }, [geometry]);
  if (!geometry) return null;
  return <mesh geometry={geometry} castShadow receiveShadow>
    <meshStandardMaterial color="#9c8570" side={DoubleSide} roughness={0.86} />
  </mesh>;
}

function MepMesh({ component, building }: { component: MepComponent; building: BuildingModel }) {
  const primitives = useMemo(() => buildMepPrimitives(component, building), [component, building]);
  const color = MEP_DISCIPLINE_COLORS[component.discipline];
  return <group>
    {primitives.map((primitive, index) => {
      if (primitive.shape === "box") return <mesh key={index} position={primitive.center} castShadow receiveShadow>
        <boxGeometry args={primitive.size} />
        <meshStandardMaterial color={color} metalness={0.2} roughness={0.55} />
      </mesh>;
      const [sx, sy, sz] = primitive.start, [ex, ey, ez] = primitive.end;
      const dx = ex - sx, dy = ey - sy, dz = ez - sz;
      const rotation: [number, number, number] = [Math.atan2(dz, dy), 0, -Math.atan2(dx, Math.hypot(dy, dz))];
      return <mesh key={index} position={[(sx + ex) / 2, (sy + ey) / 2, (sz + ez) / 2]} rotation={rotation} castShadow>
        <cylinderGeometry args={[primitive.radius, primitive.radius, Math.hypot(dx, dy, dz), 10]} />
        <meshStandardMaterial color={color} metalness={0.3} roughness={0.45} />
      </mesh>;
    })}
  </group>;
}

function SystemAssembliesMesh({ building, visibleLevelIds }: { building: BuildingModel; visibleLevelIds: readonly LevelId[] }) {
  const visible = new Set(visibleLevelIds);
  const roofs = (building.systems?.roofs ?? []).filter(roof => visible.has(roof.levelId));
  const mep = (building.systems?.mepComponents ?? []).filter(component => visible.has(component.levelId));
  if (!roofs.length && !mep.length) return null;
  return <group>
    {roofs.map(roof => {
      const level = building.levels.find(item => item.id === roof.levelId);
      return level ? <SystemRoofMesh key={roof.id} roof={roof} level={level} /> : null;
    })}
    {mep.map(component => <MepMesh key={component.id} component={component} building={building} />)}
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
  building, activeLevel, onLevelChange, onRoomChange, showBoth, showGeometryPreview, walkthrough, shellsByLevel,
}: {
  building: BuildingModel;
  activeLevel: LevelId;
  onLevelChange: (level: LevelId) => void;
  onRoomChange: (roomId: string) => void;
  showBoth: boolean;
  showGeometryPreview: boolean;
  walkthrough: boolean;
  shellsByLevel: Record<LevelId, WallUnifiedBoundaryShell>;
}) {
  const levels = showBoth || walkthrough ? building.levels : building.levels.filter((l) => l.id === activeLevel);
  return (
    <>
      <color attach="background" args={["#e8e9e2"]} />
      <ambientLight intensity={1.1} />
      <directionalLight position={[8, 14, 7]} intensity={2.1} castShadow shadow-mapSize={[2048, 2048]} />
      <group>
        {levels.map((level) => (
          <group key={level.id} position={[0, 0, 0]}>
            <FloorSlab building={building} levelId={level.id} elevation={level.elevation} />
            {(building.roofs ?? []).filter(roof => roof.levelId === level.id).map(roof => <RoofMesh key={roof.id} roof={roof} levelElevation={level.elevation} walkthrough={walkthrough} />)}
            {(building.ceilings ?? []).filter(ceiling => ceiling.levelId === level.id).map(ceiling => <CeilingMesh key={ceiling.id} ceiling={ceiling} levelElevation={level.elevation} walkthrough={walkthrough} />)}
            {(showGeometryPreview || walkthrough) && shellsByLevel[level.id]
              ? shellsByLevel[level.id].faces.filter(face => !(face.kind === "cap" && face.surface === "bottom")).map(face => <WallBoundaryMesh key={face.id} face={face} />)
              : building.walls.filter((w) => w.levelId === level.id).map((wall) => (
                <WallMesh key={wall.id} wall={wall} elevation={level.elevation} openings={building.openings.filter(opening => opening.hostWallId === wall.id)} />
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
      <StairMesh building={building} />
      <StructuralMesh building={building} visibleLevelIds={levels.map(level => level.id)} />
      <SystemAssembliesMesh building={building} visibleLevelIds={levels.map(level => level.id)} />
      <Grid position={[5, -0.12, 4]} args={[30, 30]} cellSize={1} cellThickness={0.5} cellColor="#c5c9c0" sectionSize={5} sectionThickness={1} sectionColor="#aeb8ac" fadeDistance={30} infiniteGrid />
      <Environment preset="city" />
      {walkthrough ? <WalkthroughControls building={building} levelId={activeLevel} onLevelChange={onLevelChange} onRoomChange={onRoomChange} /> : <OrbitControls makeDefault target={[5, 1.7, 4]} minDistance={5} maxDistance={28} maxPolarAngle={Math.PI / 2.05} />}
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
  const [initialProject] = useState(() => loadBuildingProject());
  const initialBuilding = initialProject.building ?? demoBuilding;
  const [history] = useState(() => new BuildingEditHistory(initialBuilding));
  const [building, setBuilding] = useState<BuildingModel>(initialBuilding);
  const [activeLevel, setActiveLevel] = useState<LevelId>("ground");
  const [activeRoomId, setActiveRoomId] = useState("g-room-east");
  const [showBoth, setShowBoth] = useState(true);
  const [viewMode, setViewMode] = useState<"plan" | "model" | "walkthrough">("plan");
  const [selectedWallId, setSelectedWallId] = useState<string | null>(null);
  const [selectedOpeningId, setSelectedOpeningId] = useState<string | null>(null);
  const [editError, setEditError] = useState<string | null>(null);
  const [analysisSelectionKey, setAnalysisSelectionKey] = useState("");
  const [analysisResult, setAnalysisResult] = useState<LinearFrameAnalysisResult | null>(null);
  const [analysisError, setAnalysisError] = useState<string | null>(null);
  const [hasUnsavedChanges, setHasUnsavedChanges] = useState(false);
  const [selected, setSelected] = useState("Exterior wall");
  const [showGeometryPreview, setShowGeometryPreview] = useState(false);
  const [saveStatus, setSaveStatus] = useState(initialProject.status === "restored" ? "Restored saved project" : initialProject.status === "invalid" ? "Saved project could not be restored" : initialProject.status === "unavailable" ? "Local storage unavailable" : "Demo model");
  const autosaveAllowed = initialProject.status !== "invalid";
  // The closed-shell preview helper is intentionally a starter-model fixture.
  // Never reuse those demo faces for a restored or edited project in walkthrough.
  const shellsByLevel = useMemo(
    () => building === demoBuilding
      ? buildDemoWallVolumeShells()
      : {} as Record<LevelId, WallUnifiedBoundaryShell>,
    [building],
  );
  const active = useMemo(() => building.levels.find((l) => l.id === activeLevel) ?? building.levels[0]!, [building.levels, activeLevel]);
  const activeRoomName = building.rooms.find(room => room.id === activeRoomId)?.name ?? "Outside";
  const activeLevelHasStructuralGeometry = Boolean(building.structural && (
    [
      ...building.structural.columns,
      ...building.structural.beams,
      ...building.structural.foundations,
    ].some(element => element.levelId === active.id) ||
    (building.structural.nodes ?? []).some(node => node.levelId === active.id)
  ));
  const activeLevelHasElements =
    (active.floorRegions?.length ?? 0) > 0 ||
    building.walls.some(wall => wall.levelId === active.id) ||
    building.rooms.some(room => room.levelId === active.id) ||
    (building.roofs ?? []).some(roof => roof.levelId === active.id) ||
    (building.ceilings ?? []).some(ceiling => ceiling.levelId === active.id) ||
    building.stairs.some(stair => stair.fromLevelId === active.id || stair.toLevelId === active.id) ||
    activeLevelHasStructuralGeometry;
  const canRemoveActiveLevel = building.levels.length > 1 && !activeLevelHasElements;
  const roomAreaSchedule = useMemo(() => calculateRoomAreaSchedule(building), [building]);
  useEffect(() => {
    if (!autosaveAllowed) return;
    try {
      saveBuildingProject(building);
      setSaveStatus("Saved on this device");
      setHasUnsavedChanges(false);
    } catch (cause) {
      setSaveStatus("Local save unavailable");
      setEditError(cause instanceof Error ? cause.message : "Unable to save this project locally.");
    }
  }, [building, autosaveAllowed]);
  const applyEdit = (command: BuildingEditCommand) => {
    try {
      const next = history.execute(command);
      setBuilding(next);
      setHasUnsavedChanges(true);
      setShowGeometryPreview(false);
      setEditError(null);
      return true;
    } catch (cause) {
      setEditError(cause instanceof Error ? cause.message : "The edit was rejected.");
      return false;
    }
  };
  const replaceBuilding = (next: BuildingModel) => {
    const issues = validateBuildingSystems(next, next.systems ?? {});
    if (issues.length) {
      setEditError(`Systems edit rejected: ${issues.map(issue => issue.message).join(" ")}`);
      return false;
    }
    return applyEdit({ type: "building.replace", building: next });
  };
  // An imported model can drop the active storey and the selected elements.
  const importBuilding = (next: BuildingModel) => {
    if (!replaceBuilding(next)) return false;
    setActiveLevel(next.levels[0].id);
    setSelectedWallId(null);
    setSelectedOpeningId(null);
  };
  const commitActiveLevelField = (
    patch: Partial<Pick<Level, "name" | "elevation" | "floorToFloor" | "slabThickness">>,
    input: HTMLInputElement,
    fallback: string,
  ) => {
    if (!applyEdit({ type: "level.update", levelId: active.id, patch })) input.value = fallback;
  };
  const duplicateActiveLevel = () => {
    const elevation = Math.max(...building.levels.map(level => level.elevation + level.floorToFloor));
    const levelId = `level-${crypto.randomUUID()}`;
    const idPrefix = `copy-${crypto.randomUUID()}-`;
    if (applyEdit({
      type: "level.duplicate",
      sourceLevelId: active.id,
      duplicateLevel: {
        id: levelId,
        name: `${active.name} copy`,
        elevation,
        floorToFloor: active.floorToFloor,
        ...(active.slabThickness !== undefined ? { slabThickness: active.slabThickness } : {}),
        ...(active.floorRegions ? { floorRegions: active.floorRegions } : {}),
      },
      idPrefix,
    })) {
      setActiveLevel(levelId);
      setShowBoth(false);
      setViewMode("plan");
    }
  };
  const addRoof = () => {
    const levelWalls = building.walls.filter(wall => wall.levelId === active.id);
    let regions = active.floorRegions?.length ? active.floorRegions.map(region => ({
      outer: region.outer.map(point => [point[0], point[1]] as const),
      holes: region.holes.map(hole => hole.map(point => [point[0], point[1]] as const)),
    })) : [];
    if (regions.length === 0) {
      const boundaryWalls = levelWalls.filter(wall => wall.role === "external");
      const sourceWalls = boundaryWalls.length ? boundaryWalls : levelWalls;
      if (sourceWalls.length === 0) {
        setEditError("Add an explicit floor boundary or wall footprint before creating a roof.");
        return;
      }
      const xs = sourceWalls.flatMap(wall => [wall.start[0], wall.end[0]]);
      const zs = sourceWalls.flatMap(wall => [wall.start[1], wall.end[1]]);
      const halfThickness = Math.max(...sourceWalls.map(wall => wall.thickness)) / 2;
      const minX = Math.min(...xs) - halfThickness, maxX = Math.max(...xs) + halfThickness;
      const minZ = Math.min(...zs) - halfThickness, maxZ = Math.max(...zs) + halfThickness;
      if (!(maxX - minX > 1e-6) || !(maxZ - minZ > 1e-6)) {
        setEditError("The active storey does not have a usable roof footprint.");
        return;
      }
      regions = [{ outer: [[minX, minZ], [maxX, minZ], [maxX, maxZ], [minX, maxZ]], holes: [] }];
    }
    const points = regions.flatMap(region => region.outer);
    const minX = Math.min(...points.map(point => point[0])), maxX = Math.max(...points.map(point => point[0]));
    const minZ = Math.min(...points.map(point => point[1])), maxZ = Math.max(...points.map(point => point[1]));
    const roof: RoofSurface = {
      id: "roof-" + crypto.randomUUID(),
      levelId: active.id,
      name: active.name + " roof",
      regions,
      origin: [(minX + maxX) / 2, (minZ + maxZ) / 2],
      elevationOffset: levelWalls.length ? Math.max(...levelWalls.map(wall => wall.height)) : active.floorToFloor,
      slopeX: 0,
      slopeZ: 0.12,
      thickness: 0.15,
    };
    if (applyEdit({ type: "roof.add", roof })) setViewMode("model");
  };
  const addCeiling = () => {
    const levelWalls = building.walls.filter(wall => wall.levelId === active.id);
    let regions = active.floorRegions?.length ? active.floorRegions.map(region => ({
      outer: region.outer.map(point => [point[0], point[1]] as const),
      holes: region.holes.map(hole => hole.map(point => [point[0], point[1]] as const)),
    })) : [];
    if (regions.length === 0) {
      const boundaryWalls = levelWalls.filter(wall => wall.role === "external");
      const sourceWalls = boundaryWalls.length ? boundaryWalls : levelWalls;
      if (sourceWalls.length === 0) {
        setEditError("Add an explicit floor boundary or wall footprint before creating a ceiling.");
        return;
      }
      const xs = sourceWalls.flatMap(wall => [wall.start[0], wall.end[0]]);
      const zs = sourceWalls.flatMap(wall => [wall.start[1], wall.end[1]]);
      const halfThickness = Math.max(...sourceWalls.map(wall => wall.thickness)) / 2;
      const minX = Math.min(...xs) - halfThickness, maxX = Math.max(...xs) + halfThickness;
      const minZ = Math.min(...zs) - halfThickness, maxZ = Math.max(...zs) + halfThickness;
      if (!(maxX - minX > 1e-6) || !(maxZ - minZ > 1e-6)) {
        setEditError("The active storey does not have a usable ceiling footprint.");
        return;
      }
      regions = [{ outer: [[minX, minZ], [maxX, minZ], [maxX, maxZ], [minX, maxZ]], holes: [] }];
    }
    const ceiling: CeilingSurface = {
      id: "ceiling-" + crypto.randomUUID(),
      levelId: active.id,
      name: active.name + " ceiling",
      regions,
      // The visible soffit meets the top of the authored wall envelope when
      // available; otherwise leave a small service zone below floor-to-floor.
      elevationOffset: levelWalls.length
        ? Math.max(...levelWalls.map(wall => wall.height))
        : Math.max(0.1, active.floorToFloor - 0.25),
      thickness: 0.15,
    };
    if (applyEdit({ type: "ceiling.add", ceiling })) setViewMode("model");
  };
  const addCeilingOpening = (ceiling: CeilingSurface) => {
    const points = ceiling.regions.flatMap(region => region.outer);
    if (points.length < 3) {
      setEditError("The ceiling has no usable footprint for a service opening.");
      return;
    }
    const xs = points.map(point => point[0]), zs = points.map(point => point[1]);
    const minX = Math.min(...xs), maxX = Math.max(...xs);
    const minZ = Math.min(...zs), maxZ = Math.max(...zs);
    const id = "ceiling-opening-" + crypto.randomUUID();
    for (const fx of [0.2, 0.35, 0.5, 0.65, 0.8]) {
      for (const fz of [0.2, 0.35, 0.5, 0.65, 0.8]) {
        const opening: CeilingOpening = {
          id, name: "Service opening",
          center: [minX + (maxX - minX) * fx, minZ + (maxZ - minZ) * fz],
          width: 0.3, depth: 0.3, rotationRad: 0,
        };
        const openings = [...(ceiling.openings ?? []), opening];
        try {
          buildCeilingPlanRegions({ ...ceiling, openings }, { linear: 1e-8, area: 1e-10 });
          if (applyEdit({ type: "ceiling.update", ceilingId: ceiling.id, patch: { openings } })) return;
        } catch {
          // Try the next deterministic candidate point; no project state is changed.
        }
      }
    }
    setEditError("No clear 0.3 m × 0.3 m service-opening location fits inside this ceiling material.");
  };
  const updateCeilingOpening = (ceiling: CeilingSurface, openingId: string, patch: Partial<Omit<CeilingOpening, "id">>) => {
    const openings = (ceiling.openings ?? []).map(opening =>
      opening.id === openingId ? { ...opening, ...patch } : opening,
    );
    return applyEdit({ type: "ceiling.update", ceilingId: ceiling.id, patch: { openings } });
  };
  const removeCeilingOpening = (ceiling: CeilingSurface, openingId: string) => {
    const openings = (ceiling.openings ?? []).filter(opening => opening.id !== openingId);
    return applyEdit({ type: "ceiling.update", ceilingId: ceiling.id, patch: { openings } });
  };
  const removeActiveLevel = () => {
    const remaining = building.levels
      .filter(level => level.id !== active.id)
      .sort((a, b) => a.elevation - b.elevation);
    const nextLevel = remaining.filter(level => level.elevation < active.elevation).at(-1) ?? remaining[0];
    if (nextLevel && applyEdit({ type: "level.remove", levelId: active.id })) {
      setActiveLevel(nextLevel.id);
      setShowBoth(false);
      setSelectedWallId(null);
      setSelectedOpeningId(null);
    }
  };
  const undoEdit = () => { const next = history.undo(); setBuilding(next); setHasUnsavedChanges(true); setShowGeometryPreview(false); };
  const redoEdit = () => { const next = history.redo(); setBuilding(next); setHasUnsavedChanges(true); setShowGeometryPreview(false); };
  const structuralModel: StructuralModel = building.structural ?? { columns: [], beams: [], foundations: [] };
  const structuralConnectivityIssues = useMemo(() => diagnoseStructuralConnectivity(structuralModel), [structuralModel]);
  const analysisOptions = useMemo(() => [
    ...(structuralModel.loadCases ?? []).map(item => ({ key: encodeLinearFrameAnalysisSelection({ kind: "load-case", id: item.id }), label: `Load case · ${item.name} (${item.id})` })),
    ...(structuralModel.loadCombinations ?? []).map(item => ({ key: encodeLinearFrameAnalysisSelection({ kind: "load-combination", id: item.id }), label: `Load combination · ${item.name} (${item.id})` })),
  ].sort((a, b) => a.key < b.key ? -1 : a.key > b.key ? 1 : 0), [structuralModel.loadCases, structuralModel.loadCombinations]);
  useEffect(() => {
    if (analysisSelectionKey && !analysisOptions.some(option => option.key === analysisSelectionKey)) {
      setAnalysisSelectionKey("");
    }
  }, [analysisOptions, analysisSelectionKey]);
  useEffect(() => {
    setAnalysisResult(null);
    setAnalysisError(null);
  }, [building.structural, building.levels]);
  const updateStructural = (model: StructuralModel) => {
    setAnalysisResult(null);
    setAnalysisError(null);
    return applyEdit({ type: "structural.set", model });
  };
  const runStructuralAnalysis = () => {
    const selection = decodeLinearFrameAnalysisSelection(analysisSelectionKey);
    if (!selection) {
      setAnalysisError("Select an authored load case or load combination before running analysis.");
      setAnalysisResult(null);
      return;
    }
    try {
      const result = solveLinearStaticFrame(structuralModel, building.levels, selection);
      setAnalysisResult(result);
      setAnalysisError(null);
    } catch (cause) {
      setAnalysisResult(null);
      setAnalysisError(cause instanceof Error ? cause.message : "Structural analysis failed without producing results.");
    }
  };
  const activeLevelWalls = building.walls.filter(wall => wall.levelId === activeLevel);
  const structuralCenter = (() => {
    if (!activeLevelWalls.length) return [0, 0] as const;
    const xs = activeLevelWalls.flatMap(wall => [wall.start[0], wall.end[0]]);
    const zs = activeLevelWalls.flatMap(wall => [wall.start[1], wall.end[1]]);
    return [(Math.min(...xs) + Math.max(...xs)) / 2, (Math.min(...zs) + Math.max(...zs)) / 2] as const;
  })();
  const addStructuralColumn = () => updateStructural({ ...structuralModel, columns: [...structuralModel.columns, { id: "column-" + crypto.randomUUID(), levelId: activeLevel, center: structuralCenter, width: 0.3, depth: 0.3, height: active.floorToFloor, baseElevation: active.elevation }] });
  const addStructuralBeam = () => updateStructural({ ...structuralModel, beams: [...structuralModel.beams, { id: "beam-" + crypto.randomUUID(), levelId: activeLevel, start: [structuralCenter[0] - 1.5, structuralCenter[1]] as const, end: [structuralCenter[0] + 1.5, structuralCenter[1]] as const, width: 0.25, depth: 0.45, baseElevation: active.elevation + active.floorToFloor - 0.45 }] });
  const addStructuralFoundation = () => updateStructural({ ...structuralModel, foundations: [...structuralModel.foundations, { id: "foundation-" + crypto.randomUUID(), levelId: activeLevel, kind: "isolated", center: structuralCenter, width: 1.2, depth: 1.2, thickness: 0.4, baseElevation: active.elevation - 0.4 }] });
  const removeStructuralElement = (kind: "column" | "beam" | "foundation", id: string) => updateStructural({
    columns: structuralModel.columns.filter(item => kind !== "column" || item.id !== id),
    beams: structuralModel.beams.filter(item => kind !== "beam" || item.id !== id),
    foundations: structuralModel.foundations.filter(item => kind !== "foundation" || item.id !== id),
  });
  const updateStructuralColumn = (id: string, patch: Partial<Omit<StructuralColumn, "id">>) => updateStructural({ ...structuralModel, columns: structuralModel.columns.map(item => item.id === id ? { ...item, ...patch } : item) });
  const updateStructuralBeam = (id: string, patch: Partial<Omit<StructuralBeam, "id">>) => updateStructural({ ...structuralModel, beams: structuralModel.beams.map(item => item.id === id ? { ...item, ...patch } : item) });
  const updateStructuralFoundation = (id: string, patch: Partial<Omit<StructuralFoundation, "id">>) => updateStructural({ ...structuralModel, foundations: structuralModel.foundations.map(item => item.id === id ? { ...item, ...patch } : item) });
  const exportStructuralAnalysis = () => {
    if (!analysisResult) return;
    const csv = linearFrameAnalysisResultToCsv(analysisResult);
    const blob = new Blob([csv], { type: "text/csv;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const anchor = document.createElement("a");
    anchor.href = url;
    const base = building.name.trim().replace(/[^a-z0-9]+/gi, "-").replace(/^-|-$/g, "").toLowerCase() || "building";
    anchor.download = `${base}-structural-analysis-${analysisResult.analysisSelection.kind}-${analysisResult.analysisSelection.id.replace(/[^a-z0-9]+/gi, "-").replace(/^-|-$/g, "").toLowerCase() || "selection"}.csv`;
    anchor.click();
    URL.revokeObjectURL(url);
  };
  const exportStructuralSchedule = () => {
    const csv = structuralQuantityScheduleToCsv(calculateStructuralQuantitySchedule(structuralModel, building.levels));
    const blob = new Blob([csv], { type: "text/csv;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const anchor = document.createElement("a");
    anchor.href = url;
    anchor.download = (building.name.trim().replace(/[^a-z0-9]+/gi, "-").replace(/^-|-$/g, "").toLowerCase() || "building") + "-structural-quantities.csv";
    document.body.appendChild(anchor);
    anchor.click();
    anchor.remove();
    URL.revokeObjectURL(url);
  };
  const exportOpeningSchedule = () => {
    const csv = openingScheduleToCsv(calculateOpeningSchedule(building));
    const blob = new Blob([csv], { type: "text/csv;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const anchor = document.createElement("a");
    anchor.href = url;
    anchor.download = `${building.name.trim().replace(/[^a-z0-9]+/gi, "-").replace(/^-|-$/g, "").toLowerCase() || "building"}-opening-schedule.csv`;
    document.body.appendChild(anchor);
    anchor.click();
    anchor.remove();
    URL.revokeObjectURL(url);
  };
  const exportPlanDxf = () => {
    const dxf = buildingPlanToDxf(building, { precisionDigits: 6, roundingTolerance: 1e-6 });
    const blob = new Blob([dxf], { type: "application/dxf;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const anchor = document.createElement("a");
    anchor.href = url;
    anchor.download = `${building.name.trim().replace(/[^a-z0-9]+/gi, "-").replace(/^-|-$/g, "").toLowerCase() || "building"}-plan-metric.dxf`;
    document.body.appendChild(anchor);
    anchor.click();
    anchor.remove();
    URL.revokeObjectURL(url);
  };
  const exportProjectFile = () => {
    const blob = new Blob([encodeBuildingProject(building)], { type: "application/json;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const anchor = document.createElement("a");
    anchor.href = url;
    anchor.download = `${building.name.trim().replace(/[^a-z0-9]+/gi, "-").replace(/^-|-$/g, "").toLowerCase() || "building"}-project.json`;
    document.body.appendChild(anchor);
    anchor.click();
    anchor.remove();
    URL.revokeObjectURL(url);
  };
  const exportRoomSchedule = () => {
    const csv = roomAreaScheduleToCsv(roomAreaSchedule);
    const blob = new Blob([csv], { type: "text/csv;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const anchor = document.createElement("a");
    anchor.href = url;
    anchor.download = `${building.name.trim().replace(/[^a-z0-9]+/gi, "-").replace(/^-|-$/g, "").toLowerCase() || "building"}-room-area-schedule.csv`;
    document.body.appendChild(anchor);
    anchor.click();
    anchor.remove();
    URL.revokeObjectURL(url);
  };

  return (
    <main className="studio-shell">
      <header className="topbar">
        <div className="brand"><div className="brand-mark"><Box size={19} /></div><span>spatial<span className="brand-light">studio</span></span><span className="beta">EARLY ACCESS</span></div>
        <div className="project-title"><span className="crumb">Projects</span><span className="slash">/</span><strong>Courtyard House</strong><ChevronDown size={14} /></div>
        <div className="top-actions"><span className="save-state"><span className="save-dot" /> {hasUnsavedChanges ? "Saving locally…" : saveStatus}</span><button className="icon-button" title="Undo" disabled={!history.canUndo} onClick={undoEdit}><Undo2 size={17}/></button><button className="icon-button" title="Redo" disabled={!history.canRedo} onClick={redoEdit}><Redo2 size={17}/></button><button className="export-button" onClick={exportProjectFile} title="Download the full project model as a JSON file"><ArrowDownToLine size={15}/> Project file</button><button className="export-button" onClick={exportRoomSchedule} title="Export geometric room area schedule as CSV"><ArrowDownToLine size={15}/> Room schedule CSV</button><button className="export-button" onClick={exportOpeningSchedule} title="Export hosted door and window schedule as CSV"><ArrowDownToLine size={15}/> Opening schedule CSV</button><button className="export-button" onClick={exportPlanDxf} title="Export metric 2D plan geometry as DXF"><ArrowDownToLine size={15}/> Plan DXF</button><div className="avatar">M</div></div>
      </header>

      <section className="workspace">
        <aside className="left-rail">
          <div className="rail-heading">DESIGN</div>
          {tools.map(({ icon: Icon, label, active: isActive }) => <button key={label} className={`tool-item ${isActive ? "tool-active" : ""}`} onClick={() => setSelected(label)}><Icon size={18}/><span>{label}</span></button>)}
        </aside>

        <section className="viewport-column">
          <div className="canvas-toolbar">
            <div className="view-tabs"><button className={`view-tab ${viewMode === "plan" ? "active-tab" : ""}`} onClick={() => setViewMode("plan")}>2D Plan</button><button className={`view-tab ${viewMode === "model" ? "active-tab" : ""}`} onClick={() => setViewMode("model")}><Box size={14}/> 3D Model</button><button className={`view-tab ${viewMode === "walkthrough" ? "active-tab" : ""}`} onClick={() => { setViewMode("walkthrough"); setShowBoth(false); }}>Walkthrough</button></div>
            <div className="canvas-actions"><button className={`soft-button preview-toggle ${showGeometryPreview ? "preview-active" : ""}`} onClick={() => setShowGeometryPreview(value => !value)}><Layers3 size={14}/> {showGeometryPreview ? "Standard model" : "Solid preview"}</button></div>
          </div>
          <div className="viewport">
            <div className="viewport-caption"><span className="live-dot"/> {viewMode === "plan" ? "2D PLAN EDITOR" : "LIVE MODEL"} <span className="caption-separator">/</span> {showBoth && viewMode === "model" ? "ALL LEVELS" : active.name.toUpperCase()}</div>
            {viewMode === "plan" ? <PlanEditor building={building} activeLevelId={activeLevel} selectedWallId={selectedWallId} selectedOpeningId={selectedOpeningId} onSelectWall={wallId => { setSelectedWallId(wallId); setSelectedOpeningId(null); }} onSelectOpening={openingId => { setSelectedOpeningId(openingId); setSelectedWallId(null); }} onWallAdd={wall => applyEdit({ type: "wall.add", wall })} onWallUpdate={(wallId, patch) => applyEdit({ type: "wall.update", wallId, patch })} onWallRemove={wallId => { applyEdit({ type: "wall.remove", wallId }); setSelectedWallId(null); }} onWallConstraintAdd={constraint => applyEdit({ type: "wallConstraint.add", constraint })} onWallConstraintRemove={constraintId => applyEdit({ type: "wallConstraint.remove", constraintId })} onOpeningAdd={opening => applyEdit({ type: "opening.add", opening })} onOpeningUpdate={(openingId, patch) => applyEdit({ type: "opening.update", openingId, patch })} onOpeningRemove={openingId => applyEdit({ type: "opening.remove", openingId })} onFloorBoundaryUpdate={(levelId, regions) => applyEdit({ type: "level.update", levelId, patch: { floorRegions: regions } })} onRoomAdd={room => applyEdit({ type: "room.add", room })} onRoomUpdate={(roomId, patch) => applyEdit({ type: "room.update", roomId, patch })} onRoomRemove={roomId => applyEdit({ type: "room.remove", roomId })} onStairAdd={stair => applyEdit({ type: "stair.add", stair })} onStairUpdate={(stairId, patch) => applyEdit({ type: "stair.update", stairId, patch })} onStairRemove={stairId => applyEdit({ type: "stair.remove", stairId })} onStructuralUpdate={model => applyEdit({ type: "structural.set", model })} /> : <Canvas shadows camera={{ position: [13, 11, 14], fov: 38 }} dpr={[1, 1.7]}>
              <HouseScene building={building} activeLevel={activeLevel} onLevelChange={setActiveLevel} onRoomChange={setActiveRoomId} showBoth={showBoth && viewMode === "model"} showGeometryPreview={showGeometryPreview && building === demoBuilding} walkthrough={viewMode === "walkthrough"} shellsByLevel={shellsByLevel} />
            </Canvas>}
            {editError && <div className="editor-error" role="alert">{editError}</div>}
            {viewMode === "plan" && <div className="plan-edit-note">Edits are validated and autosaved to this browser on this device. Cloud sync and cross-device project history are not yet connected.</div>}
            {showGeometryPreview && <div className="geometry-warning">EXPERIMENTAL CLOSED WALL SHELL · NOT CONSTRUCTION CERTIFIED</div>}
            {viewMode === "walkthrough" && <div className="walkthrough-hud"><strong>WALKTHROUGH PREVIEW · {activeRoomName.toUpperCase()}</strong><span>Click the model to look around · WASD / arrows or touch pad to move · drag the right pad to look · Esc releases mouse</span><small>All storeys and real door openings shown · walls block movement · use the switchback stair to change floors · mobile touch controls enabled</small></div>}
            <div className="view-compass"><span>N</span><div className="compass-ring"><div className="compass-needle"/></div></div>
            <div className="model-status"><span className="status-check"><Check size={12}/></span> Concept model <span className="status-divider"/> Dimensions in metres</div>
          </div>
          <div className="bottom-strip"><div><span className="strip-label">MODEL</span><strong>{building.name}</strong></div><div className="strip-metrics"><span><b>{building.levels.length}</b> levels</span><span><b>{building.walls.length}</b> walls</span><span><b>{building.rooms.length}</b> rooms</span><span><b>{building.stairs.length}</b> stairs</span><span><b>{(building.roofs ?? []).length}</b> roofs</span><span><b>{structuralModel.columns.length + structuralModel.beams.length + structuralModel.foundations.length}</b> structural</span></div></div>
        </section>

        <aside className="right-panel">
          <div className="panel-head"><div><span className="eyebrow">BUILDING MODEL</span><h2>Project explorer</h2></div></div>
          <div className="level-switch"><button className={showBoth ? "level-choice selected" : "level-choice"} onClick={() => setShowBoth(true)}>All levels</button>{building.levels.map(level => <button key={level.id} className={!showBoth && activeLevel === level.id ? "level-choice selected" : "level-choice"} onClick={() => {setShowBoth(false);setActiveLevel(level.id);}}>{level.name.replace(/ floor$/i, "")}</button>)}</div>
          <div className="tree-list">
            <div className="tree-row tree-root"><ChevronDown size={14}/><Layers3 size={16}/><strong>{building.name}</strong><span className="tree-count">{building.levels.length}</span></div>
            {building.levels.map((level) => <div key={level.id} className="level-group"><button className={`tree-row level-row ${activeLevel === level.id ? "tree-selected" : ""}`} onClick={() => {setActiveLevel(level.id);setShowBoth(false);}}><ChevronDown size={13}/><Layers3 size={15}/><span>{level.name}</span><span className="tree-count">{building.walls.filter(wall => wall.levelId === level.id).length}</span></button><div className="tree-children"><button className="tree-row child-row" onClick={() => {setSelected("Walls");setViewMode("plan");}}><span className="tree-bullet wall-bullet"/>Walls <span className="tree-count">{building.walls.filter(wall => wall.levelId === level.id).length}</span></button><button className="tree-row child-row" onClick={() => setSelected("Doors & windows")}><span className="tree-bullet opening-bullet"/>Doors & windows <span className="tree-count">{building.openings.filter(opening => building.walls.find(wall => wall.id === opening.hostWallId)?.levelId === level.id).length}</span></button><button className="tree-row child-row" onClick={() => setSelected("Rooms")}><span className="tree-bullet furniture-bullet"/>Rooms <span className="tree-count">{building.rooms.filter(room => room.levelId === level.id).length}</span></button><button className="tree-row child-row" onClick={() => setSelected("Roofs")}><span className="tree-bullet furniture-bullet"/>Roofs <span className="tree-count">{(building.roofs ?? []).filter(roof => roof.levelId === level.id).length}</span></button><button className="tree-row child-row" onClick={() => setSelected("Ceilings")}><span className="tree-bullet furniture-bullet"/>Ceilings <span className="tree-count">{(building.ceilings ?? []).filter(ceiling => ceiling.levelId === level.id).length}</span></button></div></div>)}
            <button className="add-level" onClick={() => { const index = building.levels.length + 1; const elevation = Math.max(...building.levels.map(level => level.elevation + level.floorToFloor)); const levelId = `level-${crypto.randomUUID()}`; if (applyEdit({ type: "level.add", level: { id: levelId, name: `Level ${index}`, elevation, floorToFloor: 3 } })) { setActiveLevel(levelId); setShowBoth(false); setViewMode("plan"); } }}> <Plus size={14}/> Add a level</button>
          </div>
          <div className="panel-divider"/>
          <div className="properties-head"><div><span className="eyebrow">ACTIVE STOREY</span><h2>Storey properties</h2></div><span className="selection-icon"><Layers3 size={15}/></span></div>
          <div className="property-card storey-card">
            <button className="add-level" onClick={duplicateActiveLevel}><Layers3 size={14}/> Duplicate active storey</button>
            <label>Storey name<input aria-label="Storey name" key={`${active.id}-${active.name}`} defaultValue={active.name} onBlur={event => commitActiveLevelField({ name: event.currentTarget.value.trim() }, event.currentTarget, active.name)} /></label>
            <label>Base elevation (m)<input aria-label="Storey base elevation in metres" type="number" step="0.01" key={`${active.id}-${active.elevation}`} defaultValue={active.elevation} onBlur={event => { const raw = event.currentTarget.value; const value = Number(raw); if (!raw.trim() || !Number.isFinite(value)) event.currentTarget.value = String(active.elevation); else commitActiveLevelField({ elevation: value }, event.currentTarget, String(active.elevation)); }} /></label>
            <label>Floor-to-floor height (m)<input aria-label="Storey floor-to-floor height in metres" type="number" min="0.1" step="0.01" key={`${active.id}-${active.floorToFloor}`} defaultValue={active.floorToFloor} onBlur={event => { const raw = event.currentTarget.value; const value = Number(raw); if (!raw.trim() || !Number.isFinite(value) || value <= 0) event.currentTarget.value = String(active.floorToFloor); else commitActiveLevelField({ floorToFloor: value }, event.currentTarget, String(active.floorToFloor)); }} /></label>
            <label>Floor slab thickness (m)<input aria-label="Floor slab thickness in metres" type="number" min="0.01" step="0.01" key={`${active.id}-${active.slabThickness ?? 0.18}`} defaultValue={active.slabThickness ?? 0.18} onBlur={event => { const raw = event.currentTarget.value; const value = Number(raw); const fallback = active.slabThickness ?? 0.18; if (!raw.trim() || !Number.isFinite(value) || value <= 0) event.currentTarget.value = String(fallback); else commitActiveLevelField({ slabThickness: value }, event.currentTarget, String(fallback)); }} /></label>
            <div className="property-note">The slab top follows the storey elevation and its thickness extends downward. This is deterministic display geometry, not a structural slab design or reinforcement check.</div>
            <div className="property-note"><Layers3 size={14}/> "Changing this datum propagates connected structural nodes and member elevations atomically; columns adjust height when their far end remains anchored to another storey. The edit is rejected if a column inverts or a connected stair becomes invalid. Floor-to-floor height remains explicit metadata and does not move adjacent storeys."</div>
            <button className="plan-delete" type="button" disabled={!canRemoveActiveLevel} title={canRemoveActiveLevel ? "Remove this empty storey" : "Remove walls, rooms, floor boundaries, roofs, ceilings, structural elements and connected stairs before deleting this storey"} onClick={removeActiveLevel}>Remove empty storey</button>
          </div>
          <div className="panel-divider"/>
          <div className="properties-head"><div><span className="eyebrow">ARCHITECTURE</span><h2>Roof planes</h2></div><span className="selection-icon"><Layers3 size={15}/></span></div>
          <div className="property-card">
            <button className="add-level" onClick={addRoof}><Plus size={14}/> Add single-plane roof</button>
            <div className="property-note">A deterministic planar roof with disconnected footprint regions and courtyard holes. The footprint copies the explicit floor boundary; if none exists, a wall-envelope rectangle is used. Footprint pointer editing, ridges/valleys and roof openings remain future work.</div>
            {(building.roofs ?? []).filter(roof => roof.levelId === active.id).map(roof => <div className="property-card" key={roof.id}>
              <div className="plan-floor-region-row"><strong>{roof.name}</strong><button className="plan-delete" onClick={() => applyEdit({ type: "roof.remove", roofId: roof.id })}>Remove</button></div>
              <label>Roof name<input aria-label={"Roof name " + roof.id} key={roof.id + roof.name} defaultValue={roof.name} onBlur={event => { const name = event.currentTarget.value.trim(); if (!name || !applyEdit({ type: "roof.update", roofId: roof.id, patch: { name } })) event.currentTarget.value = roof.name; }} /></label>
              <div style={{ display: "grid", gridTemplateColumns: "repeat(2,minmax(0,1fr))", gap: 6 }}>
                <StructuralNumberField label="Height at origin (m)" value={roof.elevationOffset} onCommit={value => applyEdit({ type: "roof.update", roofId: roof.id, patch: { elevationOffset: value } })} />
                <StructuralNumberField label="Normal thickness (m)" value={roof.thickness} onCommit={value => applyEdit({ type: "roof.update", roofId: roof.id, patch: { thickness: value } })} />
                <StructuralNumberField label="Rise / X (m/m)" step={0.01} value={roof.slopeX} onCommit={value => applyEdit({ type: "roof.update", roofId: roof.id, patch: { slopeX: value } })} />
                <StructuralNumberField label="Rise / Z (m/m)" step={0.01} value={roof.slopeZ} onCommit={value => applyEdit({ type: "roof.update", roofId: roof.id, patch: { slopeZ: value } })} />
              </div>
              <div className="property-note">Top plane: Y = storey elevation + height at origin + rise/X × ΔX + rise/Z × ΔZ. Thickness is offset along the plane normal. This is architectural display geometry, not a roof-framing, drainage, waterproofing or code check.</div>
            </div>)}
          </div>
          <div className="panel-divider"/>
          <div className="properties-head"><div><span className="eyebrow">ARCHITECTURE</span><h2>Ceilings</h2></div><span className="selection-icon"><Layers3 size={15}/></span></div>
          <div className="property-card">
            <button className="add-level" onClick={addCeiling}><Plus size={14}/> Add horizontal ceiling</button>
            <div className="property-note">Ceiling soffit height is measured above the active storey datum; positive thickness extends upward. Footprints preserve disconnected regions and courtyard/service voids. This is architectural geometry, not a fire, acoustic, thermal or structural ceiling specification.</div>
            {(building.ceilings ?? []).filter(ceiling => ceiling.levelId === active.id).map(ceiling => <div className="property-card" key={ceiling.id}>
              <div className="plan-floor-region-row"><strong>{ceiling.name}</strong><button className="plan-delete" onClick={() => applyEdit({ type: "ceiling.remove", ceilingId: ceiling.id })}>Remove</button></div>
              <label>Ceiling name<input aria-label={"Ceiling name " + ceiling.id} key={ceiling.id + ceiling.name} defaultValue={ceiling.name} onBlur={event => { const name = event.currentTarget.value.trim(); if (!name || !applyEdit({ type: "ceiling.update", ceilingId: ceiling.id, patch: { name } })) event.currentTarget.value = ceiling.name; }} /></label>
              <div style={{ display: "grid", gridTemplateColumns: "repeat(2,minmax(0,1fr))", gap: 6 }}>
                <StructuralNumberField label="Soffit height (m)" value={ceiling.elevationOffset} onCommit={value => applyEdit({ type: "ceiling.update", ceilingId: ceiling.id, patch: { elevationOffset: value } })} />
                <StructuralNumberField label="Thickness (m)" value={ceiling.thickness} onCommit={value => applyEdit({ type: "ceiling.update", ceilingId: ceiling.id, patch: { thickness: value } })} />
              </div>
              <button className="add-level" onClick={() => addCeilingOpening(ceiling)}><Plus size={13}/> Add 0.3 m service opening</button>
              {(ceiling.openings ?? []).map(opening => <div className="property-card" key={opening.id}>
                <div className="plan-floor-region-row">
                  <strong>{opening.name}</strong>
                  <button className="plan-delete" onClick={() => removeCeilingOpening(ceiling, opening.id)}>Remove</button>
                </div>
                <label>Opening name<input aria-label={"Ceiling opening name " + opening.id} key={opening.id + opening.name} defaultValue={opening.name} onBlur={event => {
                  const name = event.currentTarget.value.trim();
                  if (!name || !updateCeilingOpening(ceiling, opening.id, { name })) event.currentTarget.value = opening.name;
                }} /></label>
                <div style={{ display: "grid", gridTemplateColumns: "repeat(2,minmax(0,1fr))", gap: 6 }}>
                  <StructuralNumberField label="Center X (m)" value={opening.center[0]} onCommit={value => updateCeilingOpening(ceiling, opening.id, { center: [value, opening.center[1]] })} />
                  <StructuralNumberField label="Center Z (m)" value={opening.center[1]} onCommit={value => updateCeilingOpening(ceiling, opening.id, { center: [opening.center[0], value] })} />
                  <StructuralNumberField label="Width (m)" value={opening.width} onCommit={value => updateCeilingOpening(ceiling, opening.id, { width: value })} />
                  <StructuralNumberField label="Depth (m)" value={opening.depth} onCommit={value => updateCeilingOpening(ceiling, opening.id, { depth: value })} />
                  <StructuralNumberField label="Rotation (deg)" step={1} value={opening.rotationRad * 180 / Math.PI} onCommit={value => updateCeilingOpening(ceiling, opening.id, { rotationRad: value * Math.PI / 180 })} />
                </div>
              </div>)}
              <div className="property-note">Rectangular service penetrations are subtracted from the same validated polygon material used by rendering and walkthrough collision. Openings must remain inside ceiling material and cannot overlap. Service routing, fire, acoustic, structural and code requirements are not validated.</div>
              <div className="property-note">Walkthrough collision uses the finite-height body against the actual horizontal ceiling solid. It does not certify statutory stair headroom or accessibility.</div>
            </div>)}
          </div>
          <div className="panel-divider"/>
          <div className="properties-head"><div><span className="eyebrow">STRUCTURE</span><h2>Structural members</h2></div><span className="selection-icon"><Layers3 size={15}/></span></div>
          <div className="property-card">
            <div className="property-label">ADD TO {active.name.toUpperCase()}</div>
            <div style={{ display: "flex", flexWrap: "wrap", gap: 6 }}>
              <button className="soft-button" onClick={addStructuralColumn}>+ Column</button>
              <button className="soft-button" onClick={addStructuralBeam}>+ Beam</button>
              <button className="soft-button" onClick={addStructuralFoundation}>+ Foundation</button>
            </div>
            <div className="property-note">Concept geometry only. Members are saved locally and participate in undo/redo.</div>
            <div className="property-note" role="status">
              Connectivity screen · {structuralConnectivityIssues.length === 0 ? "No geometric support gaps detected" : `${structuralConnectivityIssues.length} geometric support gap(s) detected`}
            </div>
            {structuralConnectivityIssues.length > 0 && <ul aria-label="Structural connectivity diagnostics" style={{ margin: "6px 0 10px", paddingLeft: 18, color: "#8a5427", fontSize: 11 }}>
              {structuralConnectivityIssues.map((issue, index) => <li key={issue.code + issue.elementId + index}>{issue.message}</li>)}
            </ul>}
            <div className="property-note">Screening only: geometric endpoint/footprint and elevation checks; not a load-path, structural adequacy or code-compliance assessment.</div>
            {structuralModel.columns.filter(item => item.levelId === activeLevel).map(item => <div className="property-card" key={item.id}>
              <div className="plan-floor-region-row"><strong>Column · {item.id.slice(0, 12)}</strong><button className="plan-delete" onClick={() => removeStructuralElement("column", item.id)}>Remove</button></div>
              <div style={{ display: "grid", gridTemplateColumns: "repeat(3,minmax(0,1fr))", gap: 6 }}>
                <StructuralNumberField label="X" value={item.center[0]} onCommit={value => updateStructuralColumn(item.id, { center: [value, item.center[1]] })} />
                <StructuralNumberField label="Z" value={item.center[1]} onCommit={value => updateStructuralColumn(item.id, { center: [item.center[0], value] })} />
                <StructuralNumberField label="Width" value={item.width} onCommit={value => updateStructuralColumn(item.id, { width: value })} />
                <StructuralNumberField label="Depth" value={item.depth} onCommit={value => updateStructuralColumn(item.id, { depth: value })} />
                <StructuralNumberField label="Height" value={item.height} onCommit={value => updateStructuralColumn(item.id, { height: value })} />
                <StructuralNumberField label="Base Y" value={item.baseElevation} onCommit={value => updateStructuralColumn(item.id, { baseElevation: value })} />
                <StructuralNumberField label="Rotation °" step={1} value={item.rotationDegrees ?? 0} onCommit={value => updateStructuralColumn(item.id, { rotationDegrees: value })} />
              </div>
            </div>)}
            {structuralModel.beams.filter(item => item.levelId === activeLevel).map(item => <div className="property-card" key={item.id}>
              <div className="plan-floor-region-row"><strong>Beam · {item.id.slice(0, 12)}</strong><button className="plan-delete" onClick={() => removeStructuralElement("beam", item.id)}>Remove</button></div>
              <div style={{ display: "grid", gridTemplateColumns: "repeat(3,minmax(0,1fr))", gap: 6 }}>
                <StructuralNumberField label="Start X" value={item.start[0]} onCommit={value => updateStructuralBeam(item.id, { start: [value, item.start[1]] })} />
                <StructuralNumberField label="Start Z" value={item.start[1]} onCommit={value => updateStructuralBeam(item.id, { start: [item.start[0], value] })} />
                <StructuralNumberField label="End X" value={item.end[0]} onCommit={value => updateStructuralBeam(item.id, { end: [value, item.end[1]] })} />
                <StructuralNumberField label="End Z" value={item.end[1]} onCommit={value => updateStructuralBeam(item.id, { end: [item.end[0], value] })} />
                <StructuralNumberField label="Width" value={item.width} onCommit={value => updateStructuralBeam(item.id, { width: value })} />
                <StructuralNumberField label="Depth" value={item.depth} onCommit={value => updateStructuralBeam(item.id, { depth: value })} />
                <StructuralNumberField label="Base Y" value={item.baseElevation} onCommit={value => updateStructuralBeam(item.id, { baseElevation: value })} />
              </div>
            </div>)}
            {structuralModel.foundations.filter(item => item.levelId === activeLevel).map(item => <div className="property-card" key={item.id}>
              <div className="plan-floor-region-row"><strong>Foundation · {item.id.slice(0, 12)}</strong><button className="plan-delete" onClick={() => removeStructuralElement("foundation", item.id)}>Remove</button></div>
              <div style={{ display: "grid", gridTemplateColumns: "repeat(3,minmax(0,1fr))", gap: 6 }}>
                <StructuralNumberField label="X" value={item.center[0]} onCommit={value => updateStructuralFoundation(item.id, { center: [value, item.center[1]] })} />
                <StructuralNumberField label="Z" value={item.center[1]} onCommit={value => updateStructuralFoundation(item.id, { center: [item.center[0], value] })} />
                <StructuralNumberField label="Width" value={item.width} onCommit={value => updateStructuralFoundation(item.id, { width: value })} />
                <StructuralNumberField label="Depth" value={item.depth} onCommit={value => updateStructuralFoundation(item.id, { depth: value })} />
                <StructuralNumberField label="Thickness" value={item.thickness} onCommit={value => updateStructuralFoundation(item.id, { thickness: value })} />
                <StructuralNumberField label="Base Y" value={item.baseElevation} onCommit={value => updateStructuralFoundation(item.id, { baseElevation: value })} />
                <StructuralNumberField label="Rotation °" step={1} value={item.rotationDegrees ?? 0} onCommit={value => updateStructuralFoundation(item.id, { rotationDegrees: value })} />
              </div>
            </div>)}
            <div className="property-card" aria-label="Experimental structural analysis">
              <div className="property-label">EXPERIMENTAL LINEAR STATIC ANALYSIS</div>
              <label style={{ display: "flex", flexDirection: "column", gap: 4, fontSize: 11, color: "#69756b" }}>
                Analysis load case / combination
                <select aria-label="Structural analysis load case or combination" value={analysisSelectionKey} onChange={event => { setAnalysisSelectionKey(event.currentTarget.value); setAnalysisResult(null); setAnalysisError(null); }} disabled={analysisOptions.length === 0} style={{ width: "100%", padding: "7px 8px", border: "1px solid #d7ded5", borderRadius: 5, background: "#fff", color: "#29382f", fontSize: 12 }}>
                  <option value="">Select authored analysis input</option>
                  {analysisOptions.map(option => <option key={option.key} value={option.key}>{option.label}</option>)}
                </select>
              </label>
              {analysisOptions.length === 0 && <div className="property-note">No load cases or combinations are authored in this project. Load authoring and combination-factor editing are not yet available in this panel.</div>}
              <button className="export-button" type="button" onClick={runStructuralAnalysis} disabled={!analysisSelectionKey || !analysisOptions.some(option => option.key === analysisSelectionKey)} style={{ width: "100%", justifyContent: "center", opacity: analysisSelectionKey && analysisOptions.some(option => option.key === analysisSelectionKey) ? 1 : 0.55 }}>Run experimental analysis</button>
              {analysisError && <div role="alert" className="property-note" style={{ color: "#9a3d32" }}>{analysisError}</div>}
              {analysisResult && <>
                <div role="status" className="property-note">Numerical solve completed · {analysisResult.nodeResults.length} nodes · {analysisResult.memberResults.length} members · SI units</div>
                <button className="export-button" type="button" onClick={exportStructuralAnalysis} style={{ width: "100%", justifyContent: "center" }}>Export analysis results CSV</button>
                <div className="property-grid">
                  <div><span>FREE DOFs</span><strong>{analysisResult.numericalDiagnostics.freeDofCount}</strong></div>
                  <div><span>CONDITION ESTIMATE</span><strong>{Number.isFinite(analysisResult.numericalDiagnostics.estimatedEquilibratedConditionNumber1) ? analysisResult.numericalDiagnostics.estimatedEquilibratedConditionNumber1.toPrecision(4) : "Unresolved"}</strong></div>
                </div>
                <div className="property-note">Global force residual: {analysisResult.equilibrium.globalForceResidualMagnitudeN.toExponential(3)} N · moment residual: {analysisResult.equilibrium.globalMomentResidualMagnitudeNm.toExponential(3)} N·m. Equilibrium tolerance: {analysisResult.equilibrium.withinTolerance ? "met" : "not met"}.</div>
                {analysisResult.numericalDiagnostics.conditioningWarning && <div className="property-note" style={{ color: "#9a6427" }}>{analysisResult.numericalDiagnostics.conditioningWarning}</div>}
                <div className="property-label">SUPPORT REACTIONS · N / N·m</div>
                {analysisResult.nodeResults.filter(node => [...node.reactionNAndNm.forceN, ...node.reactionNAndNm.momentNm].some(value => Math.abs(value) > 1e-9)).slice(0, 8).map(node => <div key={node.nodeId} className="property-note">{node.nodeId}: F [{node.reactionNAndNm.forceN.map(value => value.toPrecision(3)).join(", ")}] · M [{node.reactionNAndNm.momentNm.map(value => value.toPrecision(3)).join(", ")}]</div>)}
                <div className="property-label">MEMBER END ACTIONS · LOCAL N / N·m</div>
                {analysisResult.memberResults.slice(0, 8).map(member => <div key={member.memberId} className="property-note">{member.memberId}: start [{member.localStartAction.map(value => value.toPrecision(3)).join(", ")}] · end [{member.localEndAction.map(value => value.toPrecision(3)).join(", ")}]</div>)}
                {analysisResult.loadFactors.length > 0 && <div className="property-note">Applied factors: {analysisResult.loadFactors.map(item => `${item.loadCaseId} × ${item.factor}`).join("; ")}</div>}
                <div className="property-note" style={{ color: "#9a6427" }}>Experimental first-order linear-elastic results only. Stability is not certified. This output is not a design check, safety approval or code-compliance result; qualified structural-engineer review is mandatory.</div>
              </>}
            </div>
            <button className="export-button" onClick={exportStructuralSchedule} style={{ width: "100%", justifyContent: "center" }}>Export structural quantities CSV</button>
            <div className="property-label">TOTAL · {structuralModel.columns.length} COLUMNS · {structuralModel.beams.length} BEAMS · {structuralModel.foundations.length} FOUNDATIONS</div>
          </div>
          <div className="panel-divider"/>
          <div className="properties-head"><div><span className="eyebrow">SYSTEMS · QUANTITIES · IFC</span><h2>Systems and takeoff</h2></div><span className="selection-icon"><Layers3 size={15}/></span></div>
          <BuildingSystemsPanel
            building={building}
            activeLevelId={active.id}
            onUpdate={replaceBuilding}
            onImport={importBuilding}
          />
          <div className="panel-divider"/>
          <div className="properties-head"><div><span className="eyebrow">SELECTION</span><h2>{selectedWallId ? "Wall" : selected}</h2></div><span className="selection-icon"><Box size={15}/></span></div>
          <div className="property-card"><div className="property-label">ELEMENT TYPE</div><div className="property-value">{selectedWallId ? "Wall" : "Architectural element"} <ChevronDown size={14}/></div><div className="property-grid"><div><span>LEVEL</span><strong>{active.name}</strong></div><div><span>STATUS</span><strong className="verified"><Check size={12}/> Concept</strong></div></div><div className="property-note"><Sparkles size={14}/> {selectedWallId ? `Selected wall: ${selectedWallId}` : "Use the 2D Plan tab to create and edit wall geometry."}</div></div>
          <div className="inspector-footer"><Sun size={15}/><span>Design clarity, built on precision.</span></div>
        </aside>
      </section>
      <footer className="statusbar"><span><span className="online-dot"/> Workspace ready</span><span>METRIC · METRES</span><span>SPATIAL HOME STUDIO <b>0.1.0</b></span></footer>
    </main>
  );
}