/**
 * Canonical parametric building schema v0.
 * All dimensional values are metres. Geometry remains renderer-independent.
 * This schema validates model consistency, not structural/code safety.
 */
export type ElementId = string;
export interface Storey {
  id: ElementId;
  name: string;
  elevation: number;
  floorToFloor: number;
}
export interface WallElement {
  id: ElementId;
  storeyId: ElementId;
  start: readonly [number, number];
  end: readonly [number, number];
  thickness: number;
  height: number;
  /** Absolute world elevation in metres; defaults to the associated storey's elevation. */
  baseElevation?: number;
}
export interface DoorLeafSpec {
  /** Hinge position along the host-wall baseline. */
  hingeSide: "start" | "end";
  /** Rotation sign around the host wall's local vertical axis. */
  swingDirection: "positive" | "negative";
  /** 0 is closed; 180 is fully reversed. */
  openAngleDegrees: number;
  /** Physical leaf thickness in metres. */
  thickness: number;
}
export interface WindowAssemblySpec {
  /** In-plane width of each frame member, in metres. */
  frameWidth: number;
  /** Total frame depth across the wall thickness, in metres. */
  frameDepth: number;
  /** Central fixed glazing panel thickness, in metres. */
  glazingThickness: number;
}
export interface HostedOpening {
  id: ElementId;
  kind: "door" | "window";
  hostWallId: ElementId;
  /** Distance along the host wall baseline from its start point. */
  offset: number;
  width: number;
  sillHeight: number;
  height: number;
  /** Optional physical door leaf. Legacy door openings without a leaf remain voids. */
  doorLeaf?: DoorLeafSpec;
  /** Optional fixed frame and glazing assembly; legacy windows remain unchanged. */
  windowAssembly?: WindowAssemblySpec;
}
export interface StairConnection {
  id: ElementId;
  fromStoreyId: ElementId;
  toStoreyId: ElementId;
  width: number;
  riserCount: number;
  treadDepth: number;
  riserHeight: number;
  /** Clear headroom supplied by the design model; not inferred. */
  headroom: number;
}
export interface BuildingDocument {
  schemaVersion: 1;
  id: ElementId;
  units: "m";
  storeys: readonly Storey[];
  walls: readonly WallElement[];
  openings: readonly HostedOpening[];
  stairs: readonly StairConnection[];
}
export interface ModelIssue {
  code: string;
  elementId: string;
  message: string;
}
export interface ModelValidationOptions {
  linearTolerance: number;
  maxRiserHeight: number;
  minTreadDepth: number;
  minHeadroom: number;
}

const DEFAULT_OPTIONS: ModelValidationOptions = {
  linearTolerance: 1e-8,
  maxRiserHeight: 0.20,
  minTreadDepth: 0.25,
  minHeadroom: 2.0,
};

function finite(value: number): boolean {
  return Number.isFinite(value);
}

function distance(a: readonly [number, number], b: readonly [number, number]): number {
  return Math.hypot(b[0] - a[0], b[1] - a[1]);
}

/** Checks identity, host relationships, level connectivity and supplied stair geometry. */
export function validateBuildingDocument(
  document: BuildingDocument,
  options: ModelValidationOptions = DEFAULT_OPTIONS,
): ModelIssue[] {
  const issues: ModelIssue[] = [];
  if (!finite(options.linearTolerance) || options.linearTolerance < 0) {
    throw new Error("linearTolerance must be finite and non-negative");
  }

  const ids = new Set<string>();
  const register = (id: string, kind: string) => {
    if (!id.trim()) issues.push({ code: "EMPTY_ID", elementId: id, message: `${kind} ID cannot be empty` });
    else if (ids.has(id)) issues.push({ code: "DUPLICATE_ID", elementId: id, message: `Duplicate element ID: ${id}` });
    else ids.add(id);
  };

  document.storeys.forEach(s => register(s.id, "Storey"));
  document.walls.forEach(w => register(w.id, "Wall"));
  document.openings.forEach(o => register(o.id, "Opening"));
  document.stairs.forEach(s => register(s.id, "Stair"));

  const storeys = new Map(document.storeys.map(s => [s.id, s]));
  const walls = new Map(document.walls.map(w => [w.id, w]));

  for (const storey of document.storeys) {
    if (![storey.elevation, storey.floorToFloor].every(finite) || storey.floorToFloor <= 0) {
      issues.push({ code: "INVALID_STOREY_DIMENSIONS", elementId: storey.id, message: "Storey elevation must be finite and floor-to-floor height must be positive" });
    }
  }
  const ordered = [...document.storeys].sort((a, b) => a.elevation - b.elevation);
  for (let i = 1; i < ordered.length; i += 1) {
    if (ordered[i].elevation - ordered[i - 1].elevation <= options.linearTolerance) {
      issues.push({ code: "STOREY_ELEVATION_ORDER", elementId: ordered[i].id, message: "Storey elevations must be distinct and strictly increasing" });
    }
  }

  for (const wall of document.walls) {
    if (!storeys.has(wall.storeyId)) {
      issues.push({ code: "UNKNOWN_WALL_STOREY", elementId: wall.id, message: `Unknown storey: ${wall.storeyId}` });
    }
    const length = distance(wall.start, wall.end);
    if (wall.baseElevation !== undefined && !finite(wall.baseElevation)) {
      issues.push({ code: "INVALID_WALL_BASE_ELEVATION", elementId: wall.id, message: "Wall base elevation must be a finite absolute metre elevation when supplied" });
    }
    if (![...wall.start, ...wall.end, wall.thickness, wall.height].every(finite) ||
        length <= options.linearTolerance || wall.thickness <= 0 || wall.height <= 0) {
      issues.push({ code: "INVALID_WALL_GEOMETRY", elementId: wall.id, message: "Wall coordinates must be finite, baseline non-degenerate, and thickness/height positive" });
    }
  }

  for (const opening of document.openings) {
    const host = walls.get(opening.hostWallId);
    if (!host) {
      issues.push({ code: "MISSING_OPENING_HOST", elementId: opening.id, message: `Host wall not found: ${opening.hostWallId}` });
      continue;
    }
    const wallLength = distance(host.start, host.end);
    const values = [opening.offset, opening.width, opening.sillHeight, opening.height];
    if (!values.every(finite) || opening.offset < 0 || opening.width <= 0 ||
        opening.sillHeight < 0 || opening.height <= 0) {
      issues.push({ code: "INVALID_OPENING_DIMENSIONS", elementId: opening.id, message: "Opening offset/sill must be non-negative and width/height must be positive finite values" });
      continue;
    }
    if (opening.offset + opening.width > wallLength + options.linearTolerance ||
        opening.sillHeight + opening.height > host.height + options.linearTolerance) {
      issues.push({ code: "OPENING_OUTSIDE_HOST", elementId: opening.id, message: "Opening exceeds the host wall length or height" });
    }
    if (opening.doorLeaf !== undefined) {
      const leaf = opening.doorLeaf;
      if (opening.kind !== "door" || !leaf ||
          !["start", "end"].includes(leaf.hingeSide) ||
          !["positive", "negative"].includes(leaf.swingDirection) ||
          !finite(leaf.openAngleDegrees) || leaf.openAngleDegrees < 0 || leaf.openAngleDegrees > 180 ||
          !finite(leaf.thickness) || leaf.thickness <= 0 || leaf.thickness > host.thickness + options.linearTolerance) {
        issues.push({ code: "INVALID_DOOR_LEAF", elementId: opening.id, message: "Door leaf requires a door opening, valid hinge/swing settings, an angle from 0 to 180 degrees and positive thickness no greater than the host wall thickness" });
      }
    }
    if (opening.windowAssembly !== undefined) {
      const frame = opening.windowAssembly;
      if (opening.kind !== "window" || opening.doorLeaf !== undefined || !frame ||
          ![frame.frameWidth, frame.frameDepth, frame.glazingThickness].every(finite) ||
          frame.frameWidth <= 0 || frame.frameDepth <= 0 || frame.glazingThickness <= 0 ||
          frame.frameWidth * 2 >= opening.width - options.linearTolerance ||
          frame.frameWidth * 2 >= opening.height - options.linearTolerance ||
          frame.frameDepth > host.thickness + options.linearTolerance ||
          frame.glazingThickness > frame.frameDepth + options.linearTolerance) {
        issues.push({ code: "INVALID_WINDOW_ASSEMBLY", elementId: opening.id, message: "Window assembly requires a window opening, positive frame/glazing dimensions, a clear inner opening, frame depth within host-wall thickness and glazing no thicker than the frame depth; door-leaf metadata is mutually exclusive" });
      }
    }
  }

  for (const stair of document.stairs) {
    const from = storeys.get(stair.fromStoreyId);
    const to = storeys.get(stair.toStoreyId);
    if (!from || !to) {
      issues.push({ code: "UNKNOWN_STAIR_STOREY", elementId: stair.id, message: "Stair must connect two existing storeys" });
      continue;
    }
    if (to.elevation <= from.elevation) {
      issues.push({ code: "STAIR_DIRECTION", elementId: stair.id, message: "Stair destination must be above its origin" });
      continue;
    }
    const rise = to.elevation - from.elevation;
    const calculatedRiser = rise / stair.riserCount;
    if (!finite(stair.width) || stair.width <= 0 || !Number.isInteger(stair.riserCount) || stair.riserCount < 1 ||
        !finite(stair.treadDepth) || stair.treadDepth <= 0 || !finite(stair.riserHeight) || stair.riserHeight <= 0) {
      issues.push({ code: "INVALID_STAIR_DIMENSIONS", elementId: stair.id, message: "Stair width, riser count, tread depth and riser height must be valid positive values" });
      continue;
    }
    if (Math.abs(calculatedRiser - stair.riserHeight) > options.linearTolerance) {
      issues.push({ code: "STAIR_RISE_MISMATCH", elementId: stair.id, message: `Supplied riser height does not match storey rise; expected ${calculatedRiser.toFixed(6)} m` });
    }
    if (stair.riserHeight > options.maxRiserHeight) {
      issues.push({ code: "STAIR_RISER_LIMIT", elementId: stair.id, message: "Riser height exceeds the configured project validation limit" });
    }
    if (stair.treadDepth < options.minTreadDepth) {
      issues.push({ code: "STAIR_TREAD_LIMIT", elementId: stair.id, message: "Tread depth is below the configured project validation limit" });
    }
    if (!finite(stair.headroom) || stair.headroom < options.minHeadroom) {
      issues.push({ code: "STAIR_HEADROOM_LIMIT", elementId: stair.id, message: "Headroom is below the configured project validation limit or is not finite" });
    }
  }

  return issues;
}
