import { useEffect, useRef } from "react";
import { useFrame, useThree } from "@react-three/fiber";
import { PointerLockControls } from "@react-three/drei";
import { Vector3 } from "three";
import type { LevelId } from "../domain/building";
import { clampWalkPosition } from "./walkthrough-bounds";

const WALK_SPEED = 2.2;

/**
 * Experimental free-look walkthrough for the current rectangular demo floors.
 * It deliberately does not claim wall collision or stair traversal.
 */
export function WalkthroughControls({ levelId }: { levelId: LevelId }) {
  const { camera } = useThree();
  const pressed = useRef(new Set<string>());
  const forward = useRef(new Vector3());
  const right = useRef(new Vector3());
  const up = useRef(new Vector3(0, 1, 0));

  useEffect(() => {
    const initial = clampWalkPosition(levelId === "ground" ? 2.5 : 2, levelId === "ground" ? 6.8 : 4.8, levelId);
    camera.position.set(initial.x, initial.y, initial.z);
    camera.rotation.set(0, 0, 0);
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
    if (longitudinal === 0 && lateral === 0) return;

    camera.getWorldDirection(forward.current);
    forward.current.y = 0;
    forward.current.normalize();
    right.current.crossVectors(forward.current, up.current).normalize();

    const distance = Math.min(delta, 0.05) * WALK_SPEED;
    const scale = distance / Math.hypot(longitudinal, lateral);
    camera.position.addScaledVector(forward.current, longitudinal * scale);
    camera.position.addScaledVector(right.current, lateral * scale);
    const clamped = clampWalkPosition(camera.position.x, camera.position.z, levelId);
    camera.position.set(clamped.x, clamped.y, clamped.z);
  });

  return <PointerLockControls />;
}
