import type { Wall } from "./building";
import type { HostedOpening } from "./schema";

export interface DoorLeafPlanPose {
  hingeOffset: number;
  directionSign: 1 | -1;
  angleRad: number;
  hinge: readonly [number, number];
  direction: readonly [number, number];
  normal: readonly [number, number];
  end: readonly [number, number];
}

/** Canonical wall-local hinge/swing transform shared by plan, 3D and collision. */
export function deriveDoorLeafPlanPose(wall: Wall, opening: HostedOpening): DoorLeafPlanPose {
  const leaf = opening.doorLeaf;
  const dx = wall.end[0] - wall.start[0];
  const dz = wall.end[1] - wall.start[1];
  const length = Math.hypot(dx, dz);
  if (opening.kind !== "door" || !leaf ||
      ![...wall.start, ...wall.end, opening.offset, opening.width, leaf.openAngleDegrees].every(Number.isFinite) ||
      length <= 1e-9 || opening.offset < 0 || opening.width <= 0 ||
      opening.offset + opening.width > length + 1e-9 ||
      (leaf.hingeSide !== "start" && leaf.hingeSide !== "end") ||
      (leaf.swingDirection !== "positive" && leaf.swingDirection !== "negative") ||
      leaf.openAngleDegrees < 0 || leaf.openAngleDegrees > 180) {
    throw new Error("Door opening " + opening.id + " has invalid plan hinge or swing geometry");
  }
  const ux = dx / length;
  const uz = dz / length;
  const hingeOffset = leaf.hingeSide === "start" ? opening.offset : opening.offset + opening.width;
  const directionSign: 1 | -1 = leaf.hingeSide === "start" ? 1 : -1;
  const angleRad = (leaf.swingDirection === "positive" ? 1 : -1) * leaf.openAngleDegrees * Math.PI / 180;
  const cosine = Math.cos(angleRad);
  const sine = Math.sin(angleRad);
  const hinge: readonly [number, number] = [
    wall.start[0] + ux * hingeOffset,
    wall.start[1] + uz * hingeOffset,
  ];
  const direction: readonly [number, number] = [
    directionSign * (ux * cosine + uz * sine),
    directionSign * (uz * cosine - ux * sine),
  ];
  const normal: readonly [number, number] = [
    ux * sine - uz * cosine,
    uz * sine + ux * cosine,
  ];
  const end: readonly [number, number] = [
    hinge[0] + direction[0] * opening.width,
    hinge[1] + direction[1] * opening.width,
  ];
  return Object.freeze({
    hingeOffset,
    directionSign,
    angleRad,
    hinge: Object.freeze(hinge),
    direction: Object.freeze(direction),
    normal: Object.freeze(normal),
    end: Object.freeze(end),
  });
}
