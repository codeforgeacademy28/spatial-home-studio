/**
 * Deterministic first-pass MEP screening calculations.
 *
 * These formulae expose basic electrical current and mean conduit velocity only.
 * They are not equipment selection, conductor/protection sizing, pressure-loss,
 * thermal, ventilation, fire, accessibility or jurisdictional compliance checks.
 */
export interface ElectricalCurrentScreeningInput {
  realPowerW: number;
  voltageV: number;
  phases: 1 | 3;
  powerFactor: number;
  efficiency?: number;
}
export interface ElectricalCurrentScreeningResult {
  currentA: number;
  formula: "P/(V·PF·η)" | "P/(√3·V·PF·η)";
  assumptions: readonly string[];
}
function positive(value: number, label: string): number {
  if (!Number.isFinite(value) || value <= 0) throw new Error(label + " must be positive and finite");
  return value;
}
export function calculateElectricalCurrentScreening(input: ElectricalCurrentScreeningInput): ElectricalCurrentScreeningResult {
  const power = positive(input.realPowerW, "Real power");
  const voltage = positive(input.voltageV, "Voltage");
  if (input.phases !== 1 && input.phases !== 3) throw new Error("Phase count must be 1 or 3");
  if (!Number.isFinite(input.powerFactor) || input.powerFactor <= 0 || input.powerFactor > 1) {
    throw new Error("Power factor must be greater than zero and at most one");
  }
  const efficiency = input.efficiency === undefined ? 1 : input.efficiency;
  if (!Number.isFinite(efficiency) || efficiency <= 0 || efficiency > 1) {
    throw new Error("Efficiency must be greater than zero and at most one");
  }
  const divisor = input.phases === 1 ? voltage : Math.sqrt(3) * voltage;
  const currentA = power / (divisor * input.powerFactor * efficiency);
  if (!Number.isFinite(currentA) || currentA <= 0) throw new Error("Calculated current is outside the supported numeric range");
  return {
    currentA,
    formula: input.phases === 1 ? "P/(V·PF·η)" : "P/(√3·V·PF·η)",
    assumptions: [
      "Balanced sinusoidal AC supply; three-phase voltage is line-to-line RMS",
      "Real input power is supplied by the user; power factor and efficiency are explicit assumptions",
      "No conductor ampacity, derating, voltage-drop, short-circuit, protective-device or code check is performed",
    ],
  };
}
export interface FluidVelocityScreeningResult {
  crossSectionAreaM2: number;
  meanVelocityMPerS: number;
  assumptions: readonly string[];
}
export function calculateCircularPipeVelocityScreening(flowM3PerS: number, internalDiameterMm: number): FluidVelocityScreeningResult {
  if (!Number.isFinite(flowM3PerS) || flowM3PerS < 0) throw new Error("Flow must be finite and non-negative");
  positive(internalDiameterMm, "Internal pipe diameter");
  const diameterM = internalDiameterMm / 1000;
  const crossSectionAreaM2 = Math.PI * diameterM * diameterM / 4;
  const meanVelocityMPerS = flowM3PerS / crossSectionAreaM2;
  if (!Number.isFinite(crossSectionAreaM2) || !Number.isFinite(meanVelocityMPerS)) throw new Error("Calculated pipe velocity is outside the supported numeric range");
  return {
    crossSectionAreaM2,
    meanVelocityMPerS,
    assumptions: [
      "Circular pipe with the supplied internal diameter and steady volumetric flow",
      "Mean bulk velocity only; no friction, fittings, elevation, pressure, cavitation, water-hammer or drainage-gradient calculation",
      "No material, fluid-property, service-specific or jurisdictional limit is applied",
    ],
  };
}
