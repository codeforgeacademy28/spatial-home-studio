import type { BuildingModel, Level } from "../domain/building";
import type {
  MepComponent,
  MepComponentKind,
  MepDiscipline,
  RoofAssembly,
} from "../domain/building-systems";

export type Vec3 = readonly [number, number, number];

/** Plan overhang, eaves elevation and rise follow the measured roof quantity. */
function roofFootprint(roof: RoofAssembly, level: Level): {
  X0: number; X1: number; Z0: number; Z1: number; base: number; rise: number;
} {
  const [x0, z0, x1, z1] = roof.bounds;
  const overhang = roof.overhangM;
  const X0 = x0 - overhang, X1 = x1 + overhang, Z0 = z0 - overhang, Z1 = z1 + overhang;
  if (![...roof.bounds, overhang, roof.riseM].every(Number.isFinite) ||
      X1 - X0 <= 1e-9 || Z1 - Z0 <= 1e-9 || overhang < 0 || roof.riseM < 0) {
    throw new Error(`System roof ${roof.id} has an invalid footprint or rise`);
  }
  const base = roof.baseElevationM ?? level.elevation + level.floorToFloor;
  if (!Number.isFinite(base)) throw new Error(`System roof ${roof.id} has an invalid eaves elevation`);
  return { X0, X1, Z0, Z1, base, rise: roof.riseM };
}

function quad(a: Vec3, b: Vec3, c: Vec3, d: Vec3): number[] {
  return [...a, ...b, ...c, ...a, ...c, ...d];
}

/**
 * Render triangles for an authored system roof as flat XYZ positions.
 * Every case follows `roofSurfaceArea`, so the drawn surface and the measured
 * area cannot drift apart. A gable without a ridge direction takes the ridge
 * along Z, which is how the quantity layer and the IFC export read it.
 */
export function buildSystemRoofTriangles(roof: RoofAssembly, level: Level): number[] {
  const { X0, X1, Z0, Z1, base, rise } = roofFootprint(roof, level);
  if (roof.kind === "flat") {
    return quad([X0, base, Z0], [X1, base, Z0], [X1, base, Z1], [X0, base, Z1]);
  }
  if (roof.kind === "mono-pitch") {
    // High edge on the Z0 side; the low edge sits on the eaves elevation.
    return quad([X0, base + rise, Z0], [X1, base + rise, Z0], [X1, base, Z1], [X0, base, Z1]);
  }
  const ridgeY = base + rise;
  if (roof.ridgeDirection === "x") {
    const Zm = (Z0 + Z1) / 2;
    return [
      ...quad([X0, base, Z0], [X1, base, Z0], [X1, ridgeY, Zm], [X0, ridgeY, Zm]),
      ...quad([X0, ridgeY, Zm], [X1, ridgeY, Zm], [X1, base, Z1], [X0, base, Z1]),
    ];
  }
  const Xm = (X0 + X1) / 2;
  return [
    ...quad([X0, base, Z0], [Xm, ridgeY, Z0], [Xm, ridgeY, Z1], [X0, base, Z1]),
    ...quad([Xm, ridgeY, Z0], [X1, base, Z0], [X1, base, Z1], [Xm, ridgeY, Z1]),
  ];
}

/** Radius of a routed cable, pipe, drain or duct in metres. */
const ROUTE_RADIUS: Partial<Record<MepComponentKind, number>> = {
  cable: 0.02,
  pipe: 0.05,
  drain: 0.06,
  duct: 0.15,
};

/** Display box of a fixed device, metres (width, height, depth). */
const EQUIPMENT_SIZE: Partial<Record<MepComponentKind, Vec3>> = {
  "distribution-board": [0.6, 0.8, 0.2],
  light: [0.25, 0.08, 0.25],
  socket: [0.1, 0.1, 0.03],
  switch: [0.1, 0.1, 0.03],
  pump: [0.5, 0.4, 0.4],
  tank: [0.7, 0.9, 0.7],
  valve: [0.15, 0.15, 0.15],
  fixture: [0.5, 0.25, 0.4],
  "air-handler": [0.9, 0.8, 0.6],
  diffuser: [0.45, 0.08, 0.45],
  "exhaust-fan": [0.35, 0.35, 0.25],
  detector: [0.14, 0.06, 0.14],
  alarm: [0.12, 0.12, 0.06],
  sprinkler: [0.1, 0.12, 0.1],
  "fire-hose": [0.6, 0.7, 0.2],
  extinguisher: [0.16, 0.5, 0.16],
};

export type MepPrimitive =
  | { shape: "segment"; start: Vec3; end: Vec3; radius: number }
  | { shape: "box"; center: Vec3; size: Vec3 };

/**
 * Fixed device placement. An authored position wins. Otherwise the device
 * sits at the middle of the largest authored room, below the ceiling line; the
 * wall envelope centre can fall inside an internal wall.
 */
function resolveMepPosition(component: MepComponent, building: BuildingModel): Vec3 | null {
  if (component.position) {
    return [...component.position].every(Number.isFinite) ? component.position : null;
  }
  const level = building.levels.find(item => item.id === component.levelId);
  if (!level) return null;
  const rooms = building.rooms.filter(room => room.levelId === level.id && room.bounds);
  const largest = rooms.reduce<(typeof rooms)[number] | undefined>((best, room) => {
    const area = (item: typeof room) => Math.abs((item.bounds![2] - item.bounds![0]) * (item.bounds![3] - item.bounds![1]));
    return !best || area(room) > area(best) ? room : best;
  }, undefined);
  let x = 0, z = 0;
  if (largest?.bounds) {
    x = (largest.bounds[0] + largest.bounds[2]) / 2;
    z = (largest.bounds[1] + largest.bounds[3]) / 2;
  } else {
    const points = building.walls.filter(wall => wall.levelId === level.id)
      .flatMap(wall => [[wall.start[0], wall.start[1]], [wall.end[0], wall.end[1]]] as const)
      .filter(point => point.every(Number.isFinite));
    if (points.length) {
      x = (Math.min(...points.map(point => point[0])) + Math.max(...points.map(point => point[0]))) / 2;
      z = (Math.min(...points.map(point => point[1])) + Math.max(...points.map(point => point[1]))) / 2;
    }
  }
  return [x, level.elevation + Math.max(0.2, level.floorToFloor - 0.4), z];
}

/**
 * Drawable pieces for one MEP component: a cylinder per non-zero route
 * segment, or one box for a fixed device. Unusable data draws nothing.
 */
export function buildMepPrimitives(component: MepComponent, building: BuildingModel): MepPrimitive[] {
  if (component.route?.length) {
    const radius = ROUTE_RADIUS[component.kind] ?? 0.03;
    return component.route
      .filter(segment => Math.hypot(
        segment.end[0] - segment.start[0],
        segment.end[1] - segment.start[1],
        segment.end[2] - segment.start[2],
      ) > 1e-6)
      .map(segment => ({ shape: "segment", start: segment.start, end: segment.end, radius }));
  }
  const center = resolveMepPosition(component, building);
  return center ? [{ shape: "box", center, size: EQUIPMENT_SIZE[component.kind] ?? [0.4, 0.4, 0.4] }] : [];
}

export const MEP_DISCIPLINE_COLORS: Record<MepDiscipline, string> = {
  electrical: "#c79a35",
  "water-supply": "#3f7fbf",
  drainage: "#6b7a8c",
  hvac: "#3f9a8a",
  fire: "#bb4a3d",
};
