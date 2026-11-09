import { describe, expect, it } from "vitest";
import {
  blueprintPixelToPlan,
  blueprintSvgMatrix,
  calibrateBlueprintScale,
  planToBlueprintPixel,
  type BlueprintCalibration,
} from "./blueprint-calibration";

describe("blueprint calibration", () => {
  it("derives metres per pixel from a known physical distance", () => {
    expect(calibrateBlueprintScale([10, 20], [210, 20], 4)).toBe(0.02);
  });

  it("rejects zero-length pixel baselines and invalid physical distances", () => {
    expect(() => calibrateBlueprintScale([1, 1], [1, 1], 2)).toThrow();
    expect(() => calibrateBlueprintScale([0, 0], [10, 0], 0)).toThrow();
    expect(() => calibrateBlueprintScale([0, 0], [10, 0], Number.NaN)).toThrow();
  });

  it("maps image coordinates into plan metres with image-down Y semantics", () => {
    const calibration: BlueprintCalibration = {
      pixelOrigin: [100, 50],
      planOrigin: [5, 8],
      metresPerPixel: 0.02,
      rotationRadians: 0,
    };
    expect(blueprintPixelToPlan([200, 150], calibration)).toEqual([7, 10]);
  });

  it("applies a plan rotation deterministically", () => {
    const calibration: BlueprintCalibration = {
      pixelOrigin: [0, 0],
      planOrigin: [0, 0],
      metresPerPixel: 1,
      rotationRadians: Math.PI / 2,
    };
    const [x, z] = blueprintPixelToPlan([2, 0], calibration);
    expect(x).toBeCloseTo(0);
    expect(z).toBeCloseTo(2);
  });

  it("round-trips pixel and plan coordinates", () => {
    const calibration: BlueprintCalibration = {
      pixelOrigin: [345, 210],
      planOrigin: [-2.5, 4.25],
      metresPerPixel: 0.013,
      rotationRadians: 0.37,
    };
    const source = [900, 720] as const;
    const restored = planToBlueprintPixel(blueprintPixelToPlan(source, calibration), calibration);
    expect(restored[0]).toBeCloseTo(source[0], 9);
    expect(restored[1]).toBeCloseTo(source[1], 9);
  });

  it("returns an SVG affine transform consistent with pixel mapping", () => {
    const calibration: BlueprintCalibration = {
      pixelOrigin: [50, 80],
      planOrigin: [3, -1],
      metresPerPixel: 0.01,
      rotationRadians: 0.2,
    };
    const [a, b, c, d, e, f] = blueprintSvgMatrix(calibration);
    const pixel: readonly [number, number] = [120, 300];
    const mapped: readonly [number, number] = [a * pixel[0] + c * pixel[1] + e, b * pixel[0] + d * pixel[1] + f];
    const expected = blueprintPixelToPlan(pixel, calibration);
    expect(mapped[0]).toBeCloseTo(expected[0], 10);
    expect(mapped[1]).toBeCloseTo(expected[1], 10);
  });

  it("rejects non-finite points and non-positive scale", () => {
    expect(() => blueprintPixelToPlan([Number.NaN, 0], {
      pixelOrigin: [0, 0], planOrigin: [0, 0], metresPerPixel: 1, rotationRadians: 0,
    })).toThrow();
    expect(() => blueprintPixelToPlan([0, 0], {
      pixelOrigin: [0, 0], planOrigin: [0, 0], metresPerPixel: 0, rotationRadians: 0,
    })).toThrow();
  });
});
