import { useEffect, useMemo, useRef } from "react";
import { useFrame, useThree } from "@react-three/fiber";
import { Html, PointerLockControls } from "@react-three/drei";
import { Vector3 } from "three";
import type { BuildingModel, LevelId } from "../domain/building";
import { EXTERIOR_ROOM_ID, roomContainingPoint } from "../domain/room-graph";
import { resolveRoomSpaces } from "../domain/room-extraction";
import { findWalkSpawn, moveWalkPosition, stairProgressAt } from "./walkthrough-collision";

const WALK_SPEED = 2.2;

export function WalkthroughControls({ building, levelId, onLevelChange, onRoomChange }: { building: BuildingModel; levelId: LevelId; onLevelChange: (level: LevelId) => void; onRoomChange: (roomId: string) => void }) {
  const { camera } = useThree();
  const walkthroughRooms = useMemo(() => resolveRoomSpaces(building), [building]);
  const pressed = useRef(new Set<string>());
  const currentLevel = useRef(levelId);
  const forward = useRef(new Vector3());
  const right = useRef(new Vector3());
  const up = useRef(new Vector3(0, 1, 0));
  const bobTime = useRef(0);
  const velocity = useRef(new Vector3());
  const lastBob = useRef(0);
  const lookPointer = useRef<{ id: number; x: number; y: number } | null>(null);
  const currentRoomId = useRef<string | null>(null);

  useEffect(() => {
    const initial = findWalkSpawn(building, levelId);
    camera.position.set(initial.x, initial.y, initial.z);
    bobTime.current = 0;
    velocity.current.set(0, 0, 0);
    lastBob.current = 0;
    camera.rotation.set(0, 0, 0);
    pressed.current.clear();
    const room = roomContainingPoint(initial.x, initial.z, currentLevel.current, walkthroughRooms);
    currentRoomId.current = room?.id ?? EXTERIOR_ROOM_ID;
    onRoomChange(currentRoomId.current);
  }, [camera, onRoomChange, building, walkthroughRooms]);

  useEffect(() => {
    // A stair handoff updates the ref before notifying React, so it must not
    // reset the camera. A user-selected storey change starts at that storey's
    // explicit spawn instead of leaving the camera on the previous floor.
    if (currentLevel.current === levelId) return;
    currentLevel.current = levelId;
    const spawn = findWalkSpawn(building, levelId);
    camera.position.set(spawn.x, spawn.y, spawn.z);
    const room = roomContainingPoint(spawn.x, spawn.z, levelId, walkthroughRooms);
    currentRoomId.current = room?.id ?? EXTERIOR_ROOM_ID;
    onRoomChange(currentRoomId.current);
    bobTime.current = 0;
    velocity.current.set(0, 0, 0);
    lastBob.current = 0;
    pressed.current.clear();
  }, [camera, levelId, onRoomChange, building, walkthroughRooms]);

  useEffect(() => {
    const onDown = (event: KeyboardEvent) => {
      if (["KeyW", "KeyA", "KeyS", "KeyD", "ArrowUp", "ArrowDown", "ArrowLeft", "ArrowRight"].includes(event.code)) {
        event.preventDefault();
        pressed.current.add(event.code);
      }
    };
    const onUp = (event: KeyboardEvent) => pressed.current.delete(event.code);
    const onBlur = () => pressed.current.clear();
    window.addEventListener("keydown", onDown);
    window.addEventListener("keyup", onUp);
    window.addEventListener("blur", onBlur);
    return () => {
      window.removeEventListener("keydown", onDown);
      window.removeEventListener("keyup", onUp);
      window.removeEventListener("blur", onBlur);
    };
  }, []);

  useFrame((_, delta) => {
    const dt = Math.min(delta, 0.05);
    const keys = pressed.current;
    const longitudinal = Number(keys.has("KeyW") || keys.has("ArrowUp")) - Number(keys.has("KeyS") || keys.has("ArrowDown"));
    const lateral = Number(keys.has("KeyD") || keys.has("ArrowRight")) - Number(keys.has("KeyA") || keys.has("ArrowLeft"));
    const hasInput = longitudinal !== 0 || lateral !== 0;
    let targetX = 0, targetZ = 0;
    if (hasInput) {
      camera.getWorldDirection(forward.current);
      forward.current.y = 0;
      forward.current.normalize();
      right.current.crossVectors(forward.current, up.current).normalize();
      const scale = WALK_SPEED / Math.hypot(longitudinal, lateral);
      targetX = (forward.current.x * longitudinal + right.current.x * lateral) * scale;
      targetZ = (forward.current.z * longitudinal + right.current.z * lateral) * scale;
    }
    const response = hasInput ? 13 : 18;
    const blend = 1 - Math.exp(-response * dt);
    velocity.current.x += (targetX - velocity.current.x) * blend;
    velocity.current.z += (targetZ - velocity.current.z) * blend;
    const speed = Math.hypot(velocity.current.x, velocity.current.z);
    if (speed < 0.015) {
      velocity.current.set(0, 0, 0);
      camera.position.y -= lastBob.current;
      lastBob.current = 0;
      if (!hasInput) bobTime.current = 0;
      return;
    }
    const beforeX = camera.position.x, beforeZ = camera.position.z;
    const moved = moveWalkPosition(
      { x: beforeX, y: camera.position.y - lastBob.current, z: beforeZ },
      velocity.current.x * dt, velocity.current.z * dt, building, currentLevel.current,
    );
    if (Math.abs(moved.x - beforeX) < Math.abs(velocity.current.x * dt) * 0.12) velocity.current.x *= 0.25;
    if (Math.abs(moved.z - beforeZ) < Math.abs(velocity.current.z * dt) * 0.12) velocity.current.z *= 0.25;
    const stair = stairProgressAt(moved.x, moved.z, building, moved.y - 1.6);
    bobTime.current += dt * speed * 2.4;
    const amplitude = (stair ? 0.01 : 0.018) * Math.min(1, speed / WALK_SPEED);
    const bob = Math.sin(bobTime.current) * amplitude;
    camera.position.set(moved.x, moved.y + bob, moved.z);
    lastBob.current = bob;
    let navigationLevel = currentLevel.current;
    if (stair && stair.progress >= 0.985 && currentLevel.current !== stair.toLevelId) {
      navigationLevel = stair.toLevelId;
      currentLevel.current = stair.toLevelId;
      onLevelChange(stair.toLevelId);
    } else if (stair && stair.progress <= 0.015 && currentLevel.current !== stair.fromLevelId) {
      navigationLevel = stair.fromLevelId;
      currentLevel.current = stair.fromLevelId;
      onLevelChange(stair.fromLevelId);
    }
    const room = roomContainingPoint(moved.x, moved.z, navigationLevel, walkthroughRooms);
    const nextRoomId = room?.id ?? EXTERIOR_ROOM_ID;
    if (nextRoomId !== currentRoomId.current) {
      currentRoomId.current = nextRoomId;
      onRoomChange(nextRoomId);
    }
  });

  const moveKey = (code: string, pressedNow: boolean) => {
    if (pressedNow) pressed.current.add(code); else pressed.current.delete(code);
  };
  const padButton = (code: string, label: string) => (
    <button key={code} aria-label={label}
      onPointerDown={event => { event.preventDefault(); moveKey(code, true); }}
      onPointerUp={() => moveKey(code, false)} onPointerCancel={() => moveKey(code, false)} onPointerLeave={() => moveKey(code, false)}
      style={{ width: 42, height: 42, borderRadius: 10, border: "1px solid rgba(255,255,255,.35)", background: "rgba(25,35,31,.72)", color: "white", fontSize: 18, touchAction: "none" }}
    >{label}</button>
  );

  return <>
    <PointerLockControls />
    <Html fullscreen>
      <div style={{ position: "absolute", inset: 0, pointerEvents: "none", userSelect: "none" }}>
        <div style={{ position: "absolute", left: 18, bottom: 24, display: "grid", gridTemplateColumns: "42px 42px 42px", gridTemplateRows: "42px 42px", gap: 5, pointerEvents: "auto", touchAction: "none" }}>
          <span />{padButton("KeyW", "▲")}<span />
          {padButton("KeyA", "◀")}{padButton("KeyS", "▼")}{padButton("KeyD", "▶")}
        </div>
        <div aria-label="Touch look area"
          onPointerDown={event => { event.preventDefault(); lookPointer.current = { id: event.pointerId, x: event.clientX, y: event.clientY }; event.currentTarget.setPointerCapture(event.pointerId); }}
          onPointerMove={event => {
            const pointer = lookPointer.current;
            if (!pointer || pointer.id !== event.pointerId) return;
            const dx = event.clientX - pointer.x, dy = event.clientY - pointer.y;
            camera.rotation.y -= dx * 0.004;
            camera.rotation.x = Math.max(-1.25, Math.min(1.25, camera.rotation.x - dy * 0.004));
            pointer.x = event.clientX; pointer.y = event.clientY;
          }}
          onPointerUp={() => { lookPointer.current = null; }} onPointerCancel={() => { lookPointer.current = null; }}
          style={{ position: "absolute", right: 18, bottom: 24, width: 112, height: 112, borderRadius: "50%", border: "1px solid rgba(255,255,255,.35)", background: "rgba(25,35,31,.28)", color: "white", display: "grid", placeItems: "center", pointerEvents: "auto", touchAction: "none", fontSize: 11 }}
        >DRAG TO LOOK</div>
      </div>
    </Html>
  </>;
}
