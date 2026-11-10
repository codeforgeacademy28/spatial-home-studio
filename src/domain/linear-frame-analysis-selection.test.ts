import { describe, expect, it } from "vitest";
import {
  decodeLinearFrameAnalysisSelection,
  encodeLinearFrameAnalysisSelection,
} from "./linear-frame-analysis-selection";

describe("linear frame analysis selection UI mapping", () => {
  it("round-trips load-case IDs including punctuation", () => {
    const selection = { kind: "load-case" as const, id: "DEAD:SELF-WEIGHT" };
    expect(decodeLinearFrameAnalysisSelection(encodeLinearFrameAnalysisSelection(selection))).toEqual(selection);
  });

  it("round-trips load-combination IDs without confusing them with load cases", () => {
    const selection = { kind: "load-combination" as const, id: "ULS:1.2D+1.5L" };
    expect(decodeLinearFrameAnalysisSelection(encodeLinearFrameAnalysisSelection(selection))).toEqual(selection);
  });

  it("rejects empty and unknown UI keys", () => {
    expect(decodeLinearFrameAnalysisSelection("")).toBeNull();
    expect(decodeLinearFrameAnalysisSelection("case:")).toBeNull();
    expect(decodeLinearFrameAnalysisSelection("combination:")).toBeNull();
    expect(decodeLinearFrameAnalysisSelection("load:DEAD")).toBeNull();
  });
});
