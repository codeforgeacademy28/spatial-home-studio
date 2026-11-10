import { describe, expect, it } from "vitest";
import {
  axialBarClosedForm,
  cantileverTipPointLoadClosedForm,
  cantileverUniformLoadClosedForm,
  fixedFixedUniformLoadClosedForm,
  simplySupportedMidspanPointLoadClosedForm,
  simplySupportedUniformLoadClosedForm,
} from "./structural-closed-form-benchmarks";

describe("closed-form structural verification oracles", () => {
  it("calculates axial bar extension and support reaction", () => {
    expect(axialBarClosedForm({ forceN: 100_000, lengthM: 2, areaM2: 0.01, elasticModulusPa: 200e9 }))
      .toEqual({ caseId: "axial-bar-tension", displacementMagnitudeM: 0.0001, supportReactionMagnitudeN: 100_000 });
  });

  it("calculates cantilever point-load response", () => {
    const result = cantileverTipPointLoadClosedForm({ load: 1_000, lengthM: 3, elasticModulusPa: 200e9, inertiaM4: 8e-6 });
    expect(result.tipDeflectionMagnitudeM).toBeCloseTo(0.0005625, 12);
    expect(result.tipRotationMagnitudeRad).toBeCloseTo(0.00028125, 12);
    expect(result.supportShearMagnitudeN).toBe(1_000);
    expect(result.supportMomentMagnitudeNm).toBe(3_000);
  });

  it("calculates cantilever uniform-load response", () => {
    const result = cantileverUniformLoadClosedForm({ load: 2_000, lengthM: 4, elasticModulusPa: 200e9, inertiaM4: 1.6e-5 });
    expect(result.tipDeflectionMagnitudeM).toBeCloseTo(0.0006666666666667, 12);
    expect(result.tipRotationMagnitudeRad).toBeCloseTo(0.0003333333333333, 12);
    expect(result.supportShearMagnitudeN).toBe(8_000);
    expect(result.supportMomentMagnitudeNm).toBe(16_000);
  });

  it("calculates simply supported full-span uniform-load response", () => {
    const result = simplySupportedUniformLoadClosedForm({ load: 2_000, lengthM: 4, elasticModulusPa: 200e9, inertiaM4: 1.6e-5 });
    expect(result.eachSupportReactionMagnitudeN).toBe(4_000);
    expect(result.maximumMomentMagnitudeNm).toBe(4_000);
    expect(result.midspanDeflectionMagnitudeM).toBeCloseTo(0.0004166666666667, 12);
  });

  it("calculates simply supported midspan point-load response", () => {
    const result = simplySupportedMidspanPointLoadClosedForm({ load: 8_000, lengthM: 4, elasticModulusPa: 200e9, inertiaM4: 1.6e-5 });
    expect(result.eachSupportReactionMagnitudeN).toBe(4_000);
    expect(result.maximumMomentMagnitudeNm).toBe(8_000);
    expect(result.midspanDeflectionMagnitudeM).toBeCloseTo(0.0001666666666667, 12);
  });

  it("calculates fixed-fixed full-span uniform-load response", () => {
    const result = fixedFixedUniformLoadClosedForm({ load: 2_000, lengthM: 4, elasticModulusPa: 200e9, inertiaM4: 1.6e-5 });
    expect(result.eachSupportReactionMagnitudeN).toBe(4_000);
    expect(result.eachSupportMomentMagnitudeNm).toBeCloseTo(2_666.6666666667, 8);
    expect(result.midspanDeflectionMagnitudeM).toBeCloseTo(0.0000520833333333, 12);
  });

  it("rejects non-positive or non-finite benchmark inputs", () => {
    expect(() => axialBarClosedForm({ forceN: 0, lengthM: 2, areaM2: 0.01, elasticModulusPa: 200e9 })).toThrow(RangeError);
    expect(() => simplySupportedUniformLoadClosedForm({ load: 100, lengthM: Number.NaN, elasticModulusPa: 200e9, inertiaM4: 1e-5 })).toThrow(RangeError);
  });
});
