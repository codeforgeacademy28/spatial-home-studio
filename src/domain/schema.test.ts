import { describe, expect, it } from "vitest";
import { validateBuildingDocument, type BuildingDocument } from "./schema";

const valid: BuildingDocument = {
  schemaVersion: 1,
  id: "house",
  units: "m",
  storeys: [
    { id: "g", name: "Ground", elevation: 0, floorToFloor: 3 },
    { id: "f", name: "First", elevation: 3, floorToFloor: 3 },
  ],
  walls: [
    { id: "w1", storeyId: "g", start: [0, 0], end: [5, 0], thickness: 0.2, height: 3 },
  ],
  openings: [
    { id: "door1", kind: "door", hostWallId: "w1", offset: 1, width: 0.9, sillHeight: 0, height: 2.1 },
  ],
  stairs: [
    { id: "stair1", fromStoreyId: "g", toStoreyId: "f", width: 1, riserCount: 18, treadDepth: 0.28, riserHeight: 1 / 6, headroom: 2.1 },
  ],
};

describe("canonical building document validation", () => {
  it("accepts a consistent multi-storey model with hosted door and stair", () => {
    expect(validateBuildingDocument(valid)).toEqual([]);
  });

  it("rejects duplicate IDs and missing storey references", () => {
    const model = {
      ...valid,
      walls: [...valid.walls, { ...valid.walls[0], storeyId: "missing" }],
    };
    const issues = validateBuildingDocument(model);
    expect(issues.some(issue => issue.code === "DUPLICATE_ID")).toBe(true);
    expect(issues.some(issue => issue.code === "UNKNOWN_WALL_STOREY")).toBe(true);
  });

  it("rejects a non-finite absolute wall base elevation", () => {
    const model = {
      ...valid,
      walls: [{ ...valid.walls[0], baseElevation: Number.NaN }],
    };
    expect(validateBuildingDocument(model).some(issue => issue.code === "INVALID_WALL_BASE_ELEVATION")).toBe(true);
  });

  it("rejects an opening that exceeds its host wall", () => {
    const model = {
      ...valid,
      openings: [{ ...valid.openings[0], offset: 4.5, width: 1 }],
    };
    expect(validateBuildingDocument(model).some(issue => issue.code === "OPENING_OUTSIDE_HOST")).toBe(true);
  });

  it("rejects a stair whose riser geometry does not reach the destination level", () => {
    const model = {
      ...valid,
      stairs: [{ ...valid.stairs[0], riserHeight: 0.18 }],
    };
    expect(validateBuildingDocument(model).some(issue => issue.code === "STAIR_RISE_MISMATCH")).toBe(true);
  });

  it("rejects a stair with inadequate headroom", () => {
    const model = {
      ...valid,
      stairs: [{ ...valid.stairs[0], headroom: 1.5 }],
    };
    expect(validateBuildingDocument(model).some(issue => issue.code === "STAIR_HEADROOM_LIMIT")).toBe(true);
  });
});

describe("canonical window assembly validation", () => {
  const windowAssembly = { frameWidth: 0.05, frameDepth: 0.06, glazingThickness: 0.006 };

  it("accepts a fixed frame and glazing assembly within the hosted opening", () => {
    const model: BuildingDocument = {
      ...valid,
      openings: [{
        id: "window1", kind: "window", hostWallId: "w1",
        offset: 1, width: 1.2, sillHeight: 0.9, height: 1.1, windowAssembly,
      }],
    };
    expect(validateBuildingDocument(model)).toEqual([]);
  });

  it("rejects invalid clear opening, frame depth, glazing thickness and mixed door/window metadata", () => {
    const invalidSpecs = [
      { ...windowAssembly, frameWidth: 0.6 },
      { ...windowAssembly, frameDepth: 0.3 },
      { ...windowAssembly, glazingThickness: 0.07 },
    ];
    for (const spec of invalidSpecs) {
      const model = {
        ...valid,
        openings: [{
          id: "window1", kind: "window" as const, hostWallId: "w1",
          offset: 1, width: 1.2, sillHeight: 0.9, height: 1.1, windowAssembly: spec,
        }],
      };
      expect(validateBuildingDocument(model).some(issue => issue.code === "INVALID_WINDOW_ASSEMBLY")).toBe(true);
    }
    const mixed = {
      ...valid,
      openings: [{
        id: "window1", kind: "window" as const, hostWallId: "w1",
        offset: 1, width: 1.2, sillHeight: 0.9, height: 1.1,
        windowAssembly, doorLeaf: { hingeSide: "start" as const, swingDirection: "positive" as const, openAngleDegrees: 0, thickness: 0.04 },
      }],
    };
    expect(validateBuildingDocument(mixed).some(issue => issue.code === "INVALID_WINDOW_ASSEMBLY")).toBe(true);
  });
});
