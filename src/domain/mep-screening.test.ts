import { describe, expect, it } from "vitest";
import { calculateCircularPipeVelocityScreening, calculateElectricalCurrentScreening } from "./mep-screening";

describe("MEP first-pass screening calculations", () => {
  it("calculates single-phase and balanced three-phase current with explicit PF and efficiency", () => {
    expect(calculateElectricalCurrentScreening({
      realPowerW: 2300, voltageV: 230, phases: 1, powerFactor: 1,
    }).currentA).toBeCloseTo(10);
    expect(calculateElectricalCurrentScreening({
      realPowerW: 11000, voltageV: 400, phases: 3, powerFactor: 1, efficiency: 1,
    }).currentA).toBeCloseTo(11000 / (Math.sqrt(3) * 400));
  });
  it("rejects invalid electrical assumptions and numeric overflow", () => {
    expect(() => calculateElectricalCurrentScreening({ realPowerW:100, voltageV:230, phases:1, powerFactor:0 })).toThrow(/Power factor/);
    expect(() => calculateElectricalCurrentScreening({ realPowerW:100, voltageV:230, phases:2 as 1|3, powerFactor:1 })).toThrow(/Phase count/);
    expect(() => calculateElectricalCurrentScreening({ realPowerW:1e308, voltageV:1e-308, phases:1, powerFactor:1 })).toThrow(/numeric range/);
  });
  it("calculates mean velocity for a circular pipe and rejects invalid dimensions", () => {
    const result = calculateCircularPipeVelocityScreening(0.001, 25);
    expect(result.crossSectionAreaM2).toBeCloseTo(Math.PI * 0.025 ** 2 / 4);
    expect(result.meanVelocityMPerS).toBeCloseTo(0.001 / result.crossSectionAreaM2);
    expect(() => calculateCircularPipeVelocityScreening(0.1, 0)).toThrow(/diameter/);
    expect(() => calculateCircularPipeVelocityScreening(-1, 25)).toThrow(/Flow/);
  });
});
