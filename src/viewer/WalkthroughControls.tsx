import { useEffect, useRef } from "react";
import { useFrame, useThree } from "@react-three/fiber";
import { PointerLockControls } from "@react-three/drei";
import { Vector3 } from "three";
import { demoBuilding, type LevelId } from "../domain/building";
import { clampWalkPosition, moveWalkPosition, stairProgressAt } from "./walkthrough-collision";

const WALK_SPEED = 2.2;

export function WalkthroughControls({ levelId, onLevelChange }: { levelId: LevelId; onLevelChange: (level: LevelId) => void }) {
  const { camera } = useThree();
  const pressed = useRef(new Set<string>());
  const currentLevel = useRef(levelId);
  const initialLevel = useRef(levelId);
  const forward = useRef(new Vector3());
  const right = useRef(new Vector3());
  const up = useRef(new Vector3(0, 1, 0));
  const bobTime = useRef(0);

  useEffect(() => {
    const initial = clampWalkPosition(6.2, initialLevel.current === "ground" ? 6.8 : 0.35, demoBuilding, initialLevel.current);
    camera.position.set(initial.x, initial.y, initial.z);
    bobTime.current = 0;
    camera.rotation.set(0, 0, 0);
    pressed.current.clear();
  }, [camera]);

  useEffect(() => {
    // A stair handoff updates the ref before notifying React, so it must not
    // reset the camera. A user-selected storey change starts at that storey's
    // explicit spawn instead of leaving the camera on the previous floor.
    if (currentLevel.current === levelId) return;
    currentLevel.current = levelId;
    const spawn = clampWalkPosition(6.2, levelId === "ground" ? 6.8 : 0.35, demoBuilding, levelId);
    camera.position.set(spawn.x, spawn.y, spawn.z);
    bobTime.current = 0;
    pressed.current.clear();
  }, [camera, levelId]);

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
    const keys = pressed.current;
    const longitudinal = Number(keys.has("KeyW") || keys.has("ArrowUp")) - Number(keys.has("KeyS") || keys.has("ArrowDown"));
    const lateral = Number(keys.has("KeyD") || keys.has("ArrowRight")) - Number(keys.has("KeyA") || keys.has("ArrowLeft"));
    if (longitudinal === 0 && lateral === 0) { bobTime.current = 0; return; }

    camera.getWorldDirection(forward.current);
    forward.current.y = 0;
    forward.current.normalize();
    right.current.crossVectors(forward.current, up.current).normalize();

    const distance = Math.min(delta, 0.05) * WALK_SPEED;
    const scale = distance / Math.hypot(longitudinal, lateral);
    const dx = (forward.current.x * longitudinal + right.current.x * lateral) * scale;
    const dz = (forward.current.z * longitudinal + right.current.z * lateral) * scale;
    const moved = moveWalkPosition(
      { x: camera.position.x, y: camera.position.y, z: camera.position.z },
      dx,
      dz,
      demoBuilding,
      currentLevel.current,
    );
    const stair = stairProgressAt(moved.x, moved.z, demoBuilding);
    bobTime.current += Math.min(delta, 0.05) * WALK_SPEED * 2 * Math.PI;
    const bob = Math.sin(bobTime.current * (stair ? 1.6 : 2)) * (stair ? 0.012 : 0.022);
    camera.position.set(moved.x, moved.y + bob, moved.z);
    if (stair && stair.progress >= 0.985 && currentLevel.current !== stair.toLevelId) {
      currentLevel.current = stair.toLevelId;
      onLevelChange(stair.toLevelId);
    } else if (stair && stair.progress <= 0.015 && currentLevel.current !== stair.fromLevelId) {
      currentLevel.current = stair.fromLevelId;
      onLevelChange(stair.fromLevelId);
    }
  });

  return <PointerLockControls />;
}
