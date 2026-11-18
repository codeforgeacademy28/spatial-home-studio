import type { BuildingModel } from "../domain/building";
import type { HostedOpening } from "../domain/schema";
import {
  createOrientedBoxSupportShape,
  querySweptVerticalCylinderAgainstConvexSolid,
  type ConvexSupportShape,
  type VerticalCylinderSweep,
} from "./convex-solid-collision";

export interface DoorLeafCollisionModel {
  openingId: string;
  hostWallId: string;
  solid: ConvexSupportShape;
}

export interface DoorLeafCollisionResult {
  collides: boolean;
  collidingOpeningIds: readonly string[];
  testedLeafCount: number;
}

function hasValidDoorLeaf(opening: HostedOpening): boolean {
  const leaf = opening.doorLeaf;
  return opening.kind === "door" && Boolean(leaf) &&
    (leaf!.hingeSide === "start" || leaf!.hingeSide === "end") &&
    (leaf!.swingDirection === "positive" || leaf!.swingDirection === "negative") &&
    Number.isFinite(leaf!.openAngleDegrees) && leaf!.openAngleDegrees >= 0 && leaf!.openAngleDegrees <= 180 &&
    Number.isFinite(leaf!.thickness) && leaf!.thickness > 0;
}

/** Build immutable world-space oriented boxes for every explicitly authored door leaf. */
export function buildDoorLeafCollisionModels(building: BuildingModel): readonly DoorLeafCollisionModel[] {
  const models: DoorLeafCollisionModel[] = [];
  for (const opening of building.openings) {
    if (opening.doorLeaf === undefined) continue;
    if (!hasValidDoorLeaf(opening)) throw new Error("Door opening " + opening.id + " has invalid leaf parameters");
    const wall = building.walls.find(candidate => candidate.id === opening.hostWallId);
    if (!wall) throw new Error("Door opening " + opening.id + " references a missing host wall");
    const level = building.levels.find(candidate => candidate.id === wall.levelId);
    const dx = wall.end[0] - wall.start[0];
    const dz = wall.end[1] - wall.start[1];
    const length = Math.hypot(dx, dz);
    if (!level || ![...wall.start, ...wall.end, wall.thickness, wall.height, level.elevation,
      opening.offset, opening.width, opening.sillHeight, opening.height, opening.doorLeaf.thickness].every(Number.isFinite) ||
      length <= 1e-9 || opening.width <= 0 || opening.height <= 0 || opening.sillHeight < 0 ||
      opening.offset < 0 || opening.offset + opening.width > length + 1e-9 ||
      opening.sillHeight + opening.height > wall.height + 1e-9 ||
      opening.doorLeaf.thickness > wall.thickness + 1e-9) {
      throw new Error("Door opening " + opening.id + " has invalid host geometry or exceeds its wall");
    }

    const ux = dx / length;
    const uz = dz / length;
    const hingeOffset = opening.doorLeaf.hingeSide === "start"
      ? opening.offset
      : opening.offset + opening.width;
    const directionSign = opening.doorLeaf.hingeSide === "start" ? 1 : -1;
    const pivotX = wall.start[0] + ux * hingeOffset;
    const pivotZ = wall.start[1] + uz * hingeOffset;
    const angle = (opening.doorLeaf.swingDirection === "positive" ? 1 : -1) *
      opening.doorLeaf.openAngleDegrees * Math.PI / 180;
    const cosine = Math.cos(angle);
    const sine = Math.sin(angle);
    const directionX = directionSign * (ux * cosine + uz * sine);
    const directionZ = directionSign * (uz * cosine - ux * sine);
    const normalX = ux * sine - uz * cosine;
    const normalZ = uz * sine + ux * cosine;
    const center: readonly [number, number, number] = [
      pivotX + directionX * opening.width / 2,
      level.elevation + opening.sillHeight + opening.height / 2,
      pivotZ + directionZ * opening.width / 2,
    ];
    const halfAxes: readonly [readonly [number, number, number], readonly [number, number, number], readonly [number, number, number]] = [
      [directionX * opening.width / 2, 0, directionZ * opening.width / 2],
      [0, opening.height / 2, 0],
      [normalX * opening.doorLeaf.thickness / 2, 0, normalZ * opening.doorLeaf.thickness / 2],
    ];
    models.push(Object.freeze({
      openingId: opening.id,
      hostWallId: wall.id,
      solid: createOrientedBoxSupportShape(opening.id + ":door-leaf", center, halfAxes),
    }));
  }
  return Object.freeze(models.sort((a, b) => a.openingId.localeCompare(b.openingId)));
}

/** Continuous swept-cylinder collision against the actual authored leaf pose. */
export function queryDoorLeafCylinderCollision(
  sweep: VerticalCylinderSweep,
  models: readonly DoorLeafCollisionModel[],
  linearTolerance: number,
): DoorLeafCollisionResult {
  if (![sweep.start.plan.x, sweep.start.plan.y, sweep.start.footElevation,
    sweep.end.plan.x, sweep.end.plan.y, sweep.end.footElevation,
    sweep.radius, sweep.height, linearTolerance].every(Number.isFinite) ||
      sweep.radius < 0 || sweep.height <= 0 || linearTolerance < 0) {
    throw new Error("Door-leaf sweep and geometry tolerance must be finite and valid");
  }
  const collidingOpeningIds: string[] = [];
  let testedLeafCount = 0;
  for (const model of models) {
    testedLeafCount += 1;
    if (querySweptVerticalCylinderAgainstConvexSolid(sweep, model.solid, linearTolerance)) {
      collidingOpeningIds.push(model.openingId);
    }
  }
  return {
    collides: collidingOpeningIds.length > 0,
    collidingOpeningIds: Object.freeze(collidingOpeningIds.sort()),
    testedLeafCount,
  };
}
