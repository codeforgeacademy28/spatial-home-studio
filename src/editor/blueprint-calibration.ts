export type BlueprintPixel = readonly [x: number, y: number];
export type BlueprintPlanPoint = readonly [x: number, z: number];

export interface BlueprintCalibration {
  /** Pixel coordinate of the user-selected calibration origin. */
  pixelOrigin: BlueprintPixel;
  /** Canonical plan coordinate (metres) corresponding to pixelOrigin. */
  planOrigin: BlueprintPlanPoint;
  /** Physical metres represented by one source-image pixel. */
  metresPerPixel: number;
  /** Rotation from image axes into plan X/Z axes, in radians. */
  rotationRadians: number;
}

function assertPoint(point: readonly number[], label: string): void {
  if (point.length !== 2 || !point.every(Number.isFinite)) {
    throw new Error(`${label} must contain two finite coordinates`);
  }
}

/** Computes a uniform image scale from a user-confirmed real-world distance. */
export function calibrateBlueprintScale(
  pixelA: BlueprintPixel,
  pixelB: BlueprintPixel,
  knownDistanceMetres: number,
): number {
  assertPoint(pixelA, "First pixel point");
  assertPoint(pixelB, "Second pixel point");
  if (!Number.isFinite(knownDistanceMetres) || knownDistanceMetres <= 0) {
    throw new Error("Known distance must be finite and greater than zero");
  }
  const pixelDistance = Math.hypot(pixelB[0] - pixelA[0], pixelB[1] - pixelA[1]);
  if (!Number.isFinite(pixelDistance) || pixelDistance <= 1e-9) {
    throw new Error("Calibration points must be distinct");
  }
  return knownDistanceMetres / pixelDistance;
}

/** Maps source-image pixels to plan metres; image Y increases downward. */
export function blueprintPixelToPlan(
  pixel: BlueprintPixel,
  calibration: BlueprintCalibration,
): BlueprintPlanPoint {
  assertPoint(pixel, "Blueprint pixel");
  assertPoint(calibration.pixelOrigin, "Calibration pixel origin");
  assertPoint(calibration.planOrigin, "Calibration plan origin");
  const { metresPerPixel, rotationRadians } = calibration;
  if (!Number.isFinite(metresPerPixel) || metresPerPixel <= 0 ||
      !Number.isFinite(rotationRadians)) {
    throw new Error("Blueprint scale and rotation must be finite; scale must be positive");
  }
  const dx = (pixel[0] - calibration.pixelOrigin[0]) * metresPerPixel;
  const dy = (pixel[1] - calibration.pixelOrigin[1]) * metresPerPixel;
  const cos = Math.cos(rotationRadians);
  const sin = Math.sin(rotationRadians);
  return [
    calibration.planOrigin[0] + dx * cos - dy * sin,
    calibration.planOrigin[1] + dx * sin + dy * cos,
  ];
}

/** Inverse of blueprintPixelToPlan, useful for hit testing and image placement. */
export function planToBlueprintPixel(
  point: BlueprintPlanPoint,
  calibration: BlueprintCalibration,
): BlueprintPixel {
  assertPoint(point, "Plan point");
  assertPoint(calibration.pixelOrigin, "Calibration pixel origin");
  assertPoint(calibration.planOrigin, "Calibration plan origin");
  const { metresPerPixel, rotationRadians } = calibration;
  if (!Number.isFinite(metresPerPixel) || metresPerPixel <= 0 ||
      !Number.isFinite(rotationRadians)) {
    throw new Error("Blueprint scale and rotation must be finite; scale must be positive");
  }
  const dx = point[0] - calibration.planOrigin[0];
  const dz = point[1] - calibration.planOrigin[1];
  const cos = Math.cos(rotationRadians);
  const sin = Math.sin(rotationRadians);
  return [
    calibration.pixelOrigin[0] + (dx * cos + dz * sin) / metresPerPixel,
    calibration.pixelOrigin[1] + (-dx * sin + dz * cos) / metresPerPixel,
  ];
}

/** SVG matrix coefficients mapping image pixel coordinates directly into plan metres. */
export function blueprintSvgMatrix(calibration: BlueprintCalibration): readonly [number, number, number, number, number, number] {
  const origin = blueprintPixelToPlan([0, 0], calibration);
  const cos = Math.cos(calibration.rotationRadians);
  const sin = Math.sin(calibration.rotationRadians);
  const scale = calibration.metresPerPixel;
  return [scale * cos, scale * sin, -scale * sin, scale * cos, origin[0], origin[1]];
}
