import type { Wall } from "./building";
import type { HostedOpening, WindowAssemblySpec } from "./schema";

export interface WindowAssemblyPart {
  id: "left-jamb" | "right-jamb" | "sill" | "head" | "glazing";
  role: "frame" | "glazing";
  centerX: number;
  centerY: number;
  width: number;
  height: number;
  depth: number;
}

export type WindowPlanPoint = readonly [number, number];

/** Runtime guard shared by edit commands and project restoration. */
export function isValidWindowAssemblySpec(
  value: unknown,
  opening: Pick<HostedOpening, "kind" | "width" | "height">,
  hostWallThickness: number,
  tolerance = 1e-9,
): value is WindowAssemblySpec {
  if (typeof value !== "object" || value === null || Array.isArray(value) ||
      opening.kind !== "window" ||
      ![opening.width, opening.height, hostWallThickness, tolerance].every(Number.isFinite) ||
      opening.width <= 0 || opening.height <= 0 || hostWallThickness <= 0 || tolerance < 0) return false;
  const spec = value as Partial<WindowAssemblySpec>;
  return [spec.frameWidth, spec.frameDepth, spec.glazingThickness].every(
    item => typeof item === "number" && Number.isFinite(item) && item > 0,
  ) &&
    spec.frameWidth! * 2 < opening.width - tolerance &&
    spec.frameWidth! * 2 < opening.height - tolerance &&
    spec.frameDepth! <= hostWallThickness + tolerance &&
    spec.glazingThickness! <= spec.frameDepth! + tolerance;
}

/** A conservative fixed-frame default for a newly authored window. */
export function createDefaultWindowAssemblySpec(
  opening: Pick<HostedOpening, "kind" | "width" | "height">,
  hostWallThickness: number,
): WindowAssemblySpec {
  if (!Number.isFinite(hostWallThickness) || hostWallThickness <= 0) {
    throw new Error("Window host-wall thickness must be positive and finite");
  }
  const frameDepth = Math.min(0.06, hostWallThickness);
  const spec: WindowAssemblySpec = {
    frameWidth: Math.min(0.05, Math.min(opening.width, opening.height) * 0.2),
    frameDepth,
    glazingThickness: Math.min(0.006, frameDepth),
  };
  if (!isValidWindowAssemblySpec(spec, opening, hostWallThickness)) {
    throw new Error("Window opening is too small for the default frame and glazing assembly");
  }
  return Object.freeze(spec);
}

/** Derive the four frame members and central glazing panel in host-wall local coordinates. */
export function deriveWindowAssemblyParts(
  opening: HostedOpening,
  hostWallThickness: number,
): readonly WindowAssemblyPart[] {
  const spec = opening.windowAssembly;
  if (!spec || !isValidWindowAssemblySpec(spec, opening, hostWallThickness) ||
      ![opening.offset, opening.sillHeight].every(Number.isFinite) ||
      opening.offset < 0 || opening.sillHeight < 0) {
    throw new Error("Window opening " + opening.id + " has invalid frame, glazing or hosted position parameters");
  }
  const innerWidth = opening.width - 2 * spec.frameWidth;
  const innerHeight = opening.height - 2 * spec.frameWidth;
  const centerY = opening.sillHeight + opening.height / 2;
  const parts: WindowAssemblyPart[] = [
    { id: "left-jamb", role: "frame", centerX: opening.offset + spec.frameWidth / 2, centerY,
      width: spec.frameWidth, height: innerHeight, depth: spec.frameDepth },
    { id: "right-jamb", role: "frame", centerX: opening.offset + opening.width - spec.frameWidth / 2, centerY,
      width: spec.frameWidth, height: innerHeight, depth: spec.frameDepth },
    { id: "sill", role: "frame", centerX: opening.offset + opening.width / 2,
      centerY: opening.sillHeight + spec.frameWidth / 2,
      width: opening.width, height: spec.frameWidth, depth: spec.frameDepth },
    { id: "head", role: "frame", centerX: opening.offset + opening.width / 2,
      centerY: opening.sillHeight + opening.height - spec.frameWidth / 2,
      width: opening.width, height: spec.frameWidth, depth: spec.frameDepth },
    { id: "glazing", role: "glazing", centerX: opening.offset + opening.width / 2, centerY,
      width: innerWidth, height: innerHeight, depth: spec.glazingThickness },
  ];
  return Object.freeze(parts.map(part => Object.freeze(part)));
}

/** Plan footprint of the frame, transformed by the host wall's oriented baseline. */
export function deriveWindowAssemblyPlanOutline(
  wall: Wall,
  opening: HostedOpening,
): readonly WindowPlanPoint[] {
  const spec = opening.windowAssembly;
  if (!spec || !isValidWindowAssemblySpec(spec, opening, wall.thickness) ||
      ![opening.offset, opening.sillHeight].every(Number.isFinite) ||
      opening.offset < 0 || opening.sillHeight < 0) {
    throw new Error("Window opening " + opening.id + " has invalid frame, glazing or hosted position parameters");
  }
  const dx = wall.end[0] - wall.start[0];
  const dz = wall.end[1] - wall.start[1];
  const length = Math.hypot(dx, dz);
  if (![...wall.start, ...wall.end, wall.thickness].every(Number.isFinite) || length <= 1e-9 ||
      opening.offset + opening.width > length + 1e-9) {
    throw new Error("Window host wall " + wall.id + " has invalid plan geometry or the opening exceeds its baseline");
  }
  const ux = dx / length, uz = dz / length;
  const nx = -uz, nz = ux;
  const halfDepth = spec.frameDepth / 2;
  const startX = wall.start[0] + ux * opening.offset;
  const startZ = wall.start[1] + uz * opening.offset;
  const endX = startX + ux * opening.width;
  const endZ = startZ + uz * opening.width;
  return Object.freeze([
    Object.freeze([startX + nx * halfDepth, startZ + nz * halfDepth]) as WindowPlanPoint,
    Object.freeze([endX + nx * halfDepth, endZ + nz * halfDepth]) as WindowPlanPoint,
    Object.freeze([endX - nx * halfDepth, endZ - nz * halfDepth]) as WindowPlanPoint,
    Object.freeze([startX - nx * halfDepth, startZ - nz * halfDepth]) as WindowPlanPoint,
  ]);
}
