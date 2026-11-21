import { describe, expect, it } from "vitest";
import { diagnoseStructuralConnectivity } from "./structural-connectivity";
import type { StructuralModel } from "./structural-model";

const connected: StructuralModel = {
  columns: [
    { id: "c-left", levelId: "ground", center: [0, 0], width: 0.4, depth: 0.4, height: 3, baseElevation: 0 },
    { id: "c-right", levelId: "ground", center: [4, 0], width: 0.4, depth: 0.4, height: 3, baseElevation: 0 },
  ],
  beams: [{ id: "b1", levelId: "ground", start: [0, 0], end: [4, 0], width: 0.25, depth: 0.5, baseElevation: 2.5 }],
  foundations: [
    { id: "f-left", levelId: "ground", kind: "isolated", center: [0, 0], width: 1, depth: 1, thickness: 0.5, baseElevation: -0.5 },
    { id: "f-right", levelId: "ground", kind: "isolated", center: [4, 0], width: 1, depth: 1, thickness: 0.5, baseElevation: -0.5 },
  ],
};

describe("structural connectivity diagnostics", () => {
  it("accepts beam endpoints contacting columns and columns contacting foundations", () => {
    expect(diagnoseStructuralConnectivity(connected)).toEqual([]);
  });

  it("reports unsupported beam endpoints and missing column foundation envelopes", () => {
    const model: StructuralModel = {
      ...connected,
      columns: connected.columns.map((column, index) => index === 1 ? { ...column, center: [8, 0] as const } : column),
      foundations: connected.foundations.slice(0, 1),
    };
    expect(diagnoseStructuralConnectivity(model).map(issue => [issue.code, issue.elementId])).toEqual([
      ["UNSUPPORTED_BEAM_END", "b1"],
      ["COLUMN_WITHOUT_FOUNDATION", "c-right"],
    ]);
  });

  it("uses rotated rectangular footprints for support contact", () => {
    const model: StructuralModel = {
      ...connected,
      columns: [{ ...connected.columns[0], center: [0.3, 0.3], width: 0.5, depth: 0.2, rotationDegrees: 45 }],
      beams: [{ ...connected.beams[0], start: [0, 0], end: [0, 0.3] }],
      foundations: [{ ...connected.foundations[0], center: [0.3, 0.3], rotationDegrees: 45 }],
    };
    expect(diagnoseStructuralConnectivity(model)).toEqual([
      expect.objectContaining({ code: "UNSUPPORTED_BEAM_START" }),
      expect.objectContaining({ code: "UNSUPPORTED_BEAM_END" }),
    ]);
  });

  it("rejects invalid tolerances and is deterministic without mutating input", () => {
    const before = JSON.stringify(connected);
    expect(() => diagnoseStructuralConnectivity(connected, { tolerance: -1 })).toThrow(/tolerance/);
    expect(diagnoseStructuralConnectivity(connected)).toEqual(diagnoseStructuralConnectivity(connected));
    expect(JSON.stringify(connected)).toBe(before);
  });

  it("does not treat vertically separated elements as connected", () => {
    const model = { ...connected, beams: [{ ...connected.beams[0], baseElevation: 4 }] };
    expect(diagnoseStructuralConnectivity(model).map(issue => issue.code)).toEqual(["UNSUPPORTED_BEAM_START", "UNSUPPORTED_BEAM_END"]);
  });
});
