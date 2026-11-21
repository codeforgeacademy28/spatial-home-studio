/**
 * Closed-form reference oracles for small linear-elastic frame verification fixtures.
 *
 * These functions calculate expected magnitudes only. They are not a frame solver,
 * do not assemble a stiffness matrix, and do not establish structural adequacy.
 * SI inputs: N, N/m, m, Pa, m² and m⁴. Positive load magnitudes are used.
 */

export interface AxialBarBenchmarkInput {
  forceN: number;
  lengthM: number;
  areaM2: number;
  elasticModulusPa: number;
}

export interface BeamBenchmarkInput {
  load: number;
  lengthM: number;
  elasticModulusPa: number;
  inertiaM4: number;
}

function positiveFinite(values: readonly number[], label: string): void {
  if (!values.every(value => Number.isFinite(value) && value > 0)) {
    throw new RangeError(`${label} values must all be finite and greater than zero`);
  }
}

export function axialBarClosedForm(input: AxialBarBenchmarkInput) {
  positiveFinite([input.forceN, input.lengthM, input.areaM2, input.elasticModulusPa], "Axial bar");
  return {
    caseId: "axial-bar-tension",
    displacementMagnitudeM: input.forceN * input.lengthM / (input.areaM2 * input.elasticModulusPa),
    supportReactionMagnitudeN: input.forceN,
  } as const;
}

/** Cantilever with a point load at its free end. */
export function cantileverTipPointLoadClosedForm(input: BeamBenchmarkInput) {
  positiveFinite([input.load, input.lengthM, input.elasticModulusPa, input.inertiaM4], "Cantilever point-load");
  const { load: P, lengthM: L, elasticModulusPa: E, inertiaM4: I } = input;
  return {
    caseId: "cantilever-tip-point-load",
    tipDeflectionMagnitudeM: P * L ** 3 / (3 * E * I),
    tipRotationMagnitudeRad: P * L ** 2 / (2 * E * I),
    supportShearMagnitudeN: P,
    supportMomentMagnitudeNm: P * L,
  } as const;
}

/** Cantilever with a uniform load over its full span. */

export interface CantileverMemberPointLoadBenchmarkInput extends BeamBenchmarkInput {
  /** Normalized distance from the fixed end, inclusive range [0, 1]. */
  positionRatio: number;
}

/** Cantilever with a transverse point load applied at an interior member position. */
export function cantileverMemberPointLoadClosedForm(input: CantileverMemberPointLoadBenchmarkInput) {
  positiveFinite([input.load, input.lengthM, input.elasticModulusPa, input.inertiaM4], "Cantilever member point-load");
  if (!Number.isFinite(input.positionRatio) || input.positionRatio < 0 || input.positionRatio > 1) {
    throw new RangeError("Cantilever point-load position ratio must be finite and within [0, 1]");
  }
  const { load: P, lengthM: L, elasticModulusPa: E, inertiaM4: I, positionRatio } = input;
  const a = L * positionRatio;
  return {
    caseId: "cantilever-member-point-load",
    loadPositionM: a,
    tipDeflectionMagnitudeM: P * a ** 2 * (3 * L - a) / (6 * E * I),
    tipRotationMagnitudeRad: P * a ** 2 / (2 * E * I),
    supportShearMagnitudeN: P,
    supportMomentMagnitudeNm: P * a,
  } as const;
}

export function cantileverUniformLoadClosedForm(input: BeamBenchmarkInput) {
  positiveFinite([input.load, input.lengthM, input.elasticModulusPa, input.inertiaM4], "Cantilever uniform-load");
  const { load: w, lengthM: L, elasticModulusPa: E, inertiaM4: I } = input;
  return {
    caseId: "cantilever-uniform-load",
    tipDeflectionMagnitudeM: w * L ** 4 / (8 * E * I),
    tipRotationMagnitudeRad: w * L ** 3 / (6 * E * I),
    supportShearMagnitudeN: w * L,
    supportMomentMagnitudeNm: w * L ** 2 / 2,
  } as const;
}

/** Simply supported beam with a uniform load over its full span. */
export function simplySupportedUniformLoadClosedForm(input: BeamBenchmarkInput) {
  positiveFinite([input.load, input.lengthM, input.elasticModulusPa, input.inertiaM4], "Simply-supported uniform-load");
  const { load: w, lengthM: L, elasticModulusPa: E, inertiaM4: I } = input;
  return {
    caseId: "simply-supported-uniform-load",
    eachSupportReactionMagnitudeN: w * L / 2,
    maximumMomentMagnitudeNm: w * L ** 2 / 8,
    midspanDeflectionMagnitudeM: 5 * w * L ** 4 / (384 * E * I),
  } as const;
}

/** Simply supported beam with a point load at midspan. */
export function simplySupportedMidspanPointLoadClosedForm(input: BeamBenchmarkInput) {
  positiveFinite([input.load, input.lengthM, input.elasticModulusPa, input.inertiaM4], "Simply-supported midspan point-load");
  const { load: P, lengthM: L, elasticModulusPa: E, inertiaM4: I } = input;
  return {
    caseId: "simply-supported-midspan-point-load",
    eachSupportReactionMagnitudeN: P / 2,
    maximumMomentMagnitudeNm: P * L / 4,
    midspanDeflectionMagnitudeM: P * L ** 3 / (48 * E * I),
  } as const;
}

/** Fixed-fixed beam with a uniform load over its full span. */
export function fixedFixedUniformLoadClosedForm(input: BeamBenchmarkInput) {
  positiveFinite([input.load, input.lengthM, input.elasticModulusPa, input.inertiaM4], "Fixed-fixed uniform-load");
  const { load: w, lengthM: L, elasticModulusPa: E, inertiaM4: I } = input;
  return {
    eachSupportReactionMagnitudeN: w * L / 2,
    eachSupportMomentMagnitudeNm: w * L ** 2 / 12,
    midspanDeflectionMagnitudeM: w * L ** 4 / (384 * E * I),
  } as const;
}
