import type { BuildingModel, Wall, WallConstraint } from "./building";

const MIN_WALL_LENGTH = 0.25;
const ROUNDING_DIGITS = 10;

function rounded(value: number): number {
  const result = Number(value.toFixed(ROUNDING_DIGITS));
  return Object.is(result, -0) ? 0 : result;
}

/**
 * Solve the currently supported persistent per-wall constraints.
 * Each wall is anchored at its authored start point. Direction is applied
 * before length, so the result is independent of constraint-array order.
 * This is intentionally not a connected-wall or room-topology solver.
 */
export function solveWallConstraints(building: BuildingModel): BuildingModel {
  const ids = new Set<string>();
  const walls = new Map(building.walls.map(wall => [wall.id, wall]));
  const directionByWall = new Map<string, WallConstraint>();
  const lengthByWall = new Map<string, WallConstraint>();

  for (const constraint of building.wallConstraints ?? []) {
    if (!constraint.id.trim() || ids.has(constraint.id)) {
      throw new Error("Wall constraints require unique, non-empty IDs");
    }
    ids.add(constraint.id);
    if (!walls.has(constraint.wallId)) {
      throw new Error(`Wall constraint ${constraint.id} references missing wall ${constraint.wallId}`);
    }
    if (constraint.kind === "length") {
      if (typeof constraint.value !== "number" || !Number.isFinite(constraint.value) || constraint.value < MIN_WALL_LENGTH) {
        throw new Error(`Wall constraint ${constraint.id} requires a finite length of at least ${MIN_WALL_LENGTH} m`);
      }
      if (lengthByWall.has(constraint.wallId)) throw new Error(`Wall ${constraint.wallId} has conflicting length constraints`);
      lengthByWall.set(constraint.wallId, constraint);
    } else {
      if (constraint.kind === "angle" && (typeof constraint.value !== "number" || !Number.isFinite(constraint.value))) {
        throw new Error(`Wall constraint ${constraint.id} requires a finite angle`);
      }
      if (directionByWall.has(constraint.wallId)) throw new Error(`Wall ${constraint.wallId} has conflicting direction constraints`);
      directionByWall.set(constraint.wallId, constraint);
    }
  }

  const solvedWalls = building.walls.map(wall => {
    const direction = directionByWall.get(wall.id);
    const lengthConstraint = lengthByWall.get(wall.id);
    if (!direction && !lengthConstraint) return wall;

    const dx = wall.end[0] - wall.start[0];
    const dz = wall.end[1] - wall.start[1];
    const currentLength = Math.hypot(dx, dz);
    if (!Number.isFinite(currentLength) || currentLength <= 1e-9) {
      throw new Error(`Cannot solve constraints for degenerate wall ${wall.id}`);
    }

    let angle = Math.atan2(dz, dx);
    if (direction) {
      if (direction.kind === "horizontal") angle = 0;
      else if (direction.kind === "vertical") angle = Math.PI / 2;
      else angle = (direction.value as number) * Math.PI / 180;
    }
    const length = lengthConstraint?.value ?? currentLength;
    return {
      ...wall,
      end: [
        rounded(wall.start[0] + Math.cos(angle) * length),
        rounded(wall.start[1] + Math.sin(angle) * length),
      ] as const,
    };
  });

  return { ...building, walls: solvedWalls };
}

export function validateWallConstraints(building: BuildingModel): void {
  solveWallConstraints(building);
}

/** Apply a solved constraint set to one wall without mutating the source. */
export function solveWallConstraintSet(walls: readonly Wall[], constraints: readonly WallConstraint[]): readonly Wall[] {
  return solveWallConstraints({
    id: "constraint-validation",
    name: "Constraint validation",
    units: "m",
    levels: [],
    walls,
    openings: [],
    stairs: [],
    rooms: [],
    siteBounds: [0, 0, 1, 1],
    wallConstraints: constraints,
  }).walls;
}
