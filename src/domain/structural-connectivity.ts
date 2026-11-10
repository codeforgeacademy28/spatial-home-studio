import type { StructuralModel, StructuralBeam, StructuralColumn, StructuralFoundation } from "./structural-model";

export interface StructuralConnectivityOptions {
  /** Linear plan/elevation tolerance in metres. Defaults to 0.02 m. */
  tolerance?: number;
}

export interface StructuralConnectivityIssue {
  code: "UNSUPPORTED_BEAM_START" | "UNSUPPORTED_BEAM_END" | "UNSUPPORTED_COLUMN_BASE";
  elementId: string;
  relatedElementIds: readonly string[];
  message: string;
}

interface OrientedRect {
  center: readonly [number, number];
  halfWidth: number;
  halfDepth: number;
  rotation: number;
}

function rectAxes(rect: OrientedRect): readonly (readonly [number, number])[] {
  const c = Math.cos(rect.rotation), s = Math.sin(rect.rotation);
  return [[c, s], [-s, c]];
}

function projectRadius(rect: OrientedRect, axis: readonly [number, number]): number {
  const axes = rectAxes(rect);
  return rect.halfWidth * Math.abs(axes[0][0] * axis[0] + axes[0][1] * axis[1]) +
    rect.halfDepth * Math.abs(axes[1][0] * axis[0] + axes[1][1] * axis[1]);
}

function rectanglesOverlap(a: OrientedRect, b: OrientedRect, tolerance: number): boolean {
  const delta: readonly [number, number] = [b.center[0] - a.center[0], b.center[1] - a.center[1]];
  for (const axis of [...rectAxes(a), ...rectAxes(b)]) {
    const separation = Math.abs(delta[0] * axis[0] + delta[1] * axis[1]);
    if (separation > projectRadius(a, axis) + projectRadius(b, axis) + tolerance) return false;
  }
  return true;
}

function containsPoint(rect: OrientedRect, point: readonly [number, number], tolerance: number): boolean {
  const dx = point[0] - rect.center[0], dz = point[1] - rect.center[1];
  const axes = rectAxes(rect);
  const localX = Math.abs(dx * axes[0][0] + dz * axes[0][1]);
  const localZ = Math.abs(dx * axes[1][0] + dz * axes[1][1]);
  return localX <= rect.halfWidth + tolerance && localZ <= rect.halfDepth + tolerance;
}

function columnRect(column: StructuralColumn): OrientedRect {
  return { center: column.center, halfWidth: column.width / 2, halfDepth: column.depth / 2, rotation: (column.rotationDegrees ?? 0) * Math.PI / 180 };
}

function foundationRect(foundation: StructuralFoundation): OrientedRect {
  return { center: foundation.center, halfWidth: foundation.width / 2, halfDepth: foundation.depth / 2, rotation: (foundation.rotationDegrees ?? 0) * Math.PI / 180 };
}

function beamEndpointSupported(beam: StructuralBeam, point: readonly [number, number], columns: readonly StructuralColumn[], tolerance: number): string[] {
  const beamBottom = beam.baseElevation;
  const beamTop = beam.baseElevation + beam.depth;
  return columns.filter(column => {
    const columnBottom = column.baseElevation;
    const columnTop = column.baseElevation + column.height;
    const verticalContact = beamBottom <= columnTop + tolerance && beamTop >= columnBottom - tolerance;
    return verticalContact && containsPoint(columnRect(column), point, tolerance);
  }).map(column => column.id).sort();
}

/**
 * Reports simple geometric support/connectivity candidates only. It does not infer
 * structural adequacy, load paths, fixity, reinforcement, soil capacity or code compliance.
 * Beam support is tested at plan endpoints against column footprints and vertical overlap;
 * column/foundation support is tested for plan overlap and elevation contact.
 */
export function diagnoseStructuralConnectivity(
  model: StructuralModel,
  options: StructuralConnectivityOptions = {},
): StructuralConnectivityIssue[] {
  const tolerance = options.tolerance ?? 0.02;
  if (!Number.isFinite(tolerance) || tolerance < 0) throw new Error("Connectivity tolerance must be finite and non-negative");
  const issues: StructuralConnectivityIssue[] = [];

  for (const beam of [...model.beams].sort((a, b) => a.id.localeCompare(b.id))) {
    const startSupports = beamEndpointSupported(beam, beam.start, model.columns, tolerance);
    const endSupports = beamEndpointSupported(beam, beam.end, model.columns, tolerance);
    if (startSupports.length === 0) {
      issues.push({ code: "UNSUPPORTED_BEAM_START", elementId: beam.id, relatedElementIds: [], message: `Beam ${beam.id} start has no column footprint contact at a compatible elevation` });
    }
    if (endSupports.length === 0) {
      issues.push({ code: "UNSUPPORTED_BEAM_END", elementId: beam.id, relatedElementIds: [], message: `Beam ${beam.id} end has no column footprint contact at a compatible elevation` });
    }
  }

  for (const column of [...model.columns].sort((a, b) => a.id.localeCompare(b.id))) {
    const columnRectValue = columnRect(column);
    const foundationSupports = model.foundations.filter(foundation => {
      const foundationTop = foundation.baseElevation + foundation.thickness;
      return Math.abs(foundationTop - column.baseElevation) <= tolerance &&
        rectanglesOverlap(columnRectValue, foundationRect(foundation), tolerance);
    });
    const lowerColumnSupports = model.columns.filter(candidate => {
      if (candidate.id === column.id || candidate.baseElevation >= column.baseElevation - tolerance) return false;
      const candidateTop = candidate.baseElevation + candidate.height;
      return Math.abs(candidateTop - column.baseElevation) <= tolerance &&
        rectanglesOverlap(columnRectValue, columnRect(candidate), tolerance);
    });
    if (foundationSupports.length === 0 && lowerColumnSupports.length === 0) {
      issues.push({
        code: "UNSUPPORTED_COLUMN_BASE",
        elementId: column.id,
        relatedElementIds: [],
        message: `Column ${column.id} base has no contacting foundation envelope or lower column footprint`,
      });
    }
  }
  return issues;
}
