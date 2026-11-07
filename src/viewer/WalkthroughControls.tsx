import { useEffect, useRef } from "react";
import { useFrame, useThree } from "@react-three/fiber";
import { PointerLockControls } from "@react-three/drei";
import { Vector3 } from "three";
import type { LevelId } from "../domain/building";

const LEVEL_BOUNDS: Record<LevelId, { width: number; depth: number; elevation: number }> = {
  ground: { width: 10, depth: 8, elevation: 0 },
  first: { width: 8, depth: 6, elevation: 3.2 },
};

const EYE_HEIGHT = 1.6;
const EDGE_MARGIN = 0.35;
const WALK_SPEED = 2.2;

export function clampWalkPosition(x: number, z: number, levelId: LevelId) {
  const bounds = LEVEL_BOUNDS[levelId];
  return {
    x: Math.max(EDGE_MARGIN, Math.min(bounds.width - EDGE_MARGIN, x)),
    z: Math.max(EDGE_MARGIN, Math.min(bounds.depth - EDGE_MARGIN, z)),
    y: bounds.elevation + EYE_HEIGHT,
  };
}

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
    const bounds = LEVEL_BOUNDS[levelId];
    camera.position.set(bounds.width / 2, bounds.elevation + EYE_HEIGHT, bounds.depth - 1.2);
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
    const bounds = LEVEL_BOUNDS[levelId];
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
