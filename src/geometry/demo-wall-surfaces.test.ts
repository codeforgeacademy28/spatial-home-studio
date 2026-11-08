import { describe, expect, it } from "vitest";
import { buildDemoWallSurfaceModels } from "./demo-wall-surfaces";

describe("demo wall surface fixture", () => {
  it("builds both storeys and includes real door/window reveal geometry", () => {
    const models = buildDemoWallSurfaceModels();
    expect(models.ground.openingIds).toEqual(["g-door-internal", "g-door-main", "g-window-north"]);
    expect(models.first.openingIds).toEqual(["u-door-internal", "u-window-north"]);
    expect(models.ground.faces.some(face => face.kind === "jamb" && face.openingId === "g-door-main")).toBe(true);
    expect(models.ground.faces.some(face => face.kind === "jamb" && face.openingId === "g-door-internal")).toBe(true);
    expect(models.ground.faces.some(face => face.kind === "sill" && face.openingId === "g-window-north")).toBe(true);
    expect(models.first.faces.some(face => face.kind === "head" && face.openingId === "u-window-north")).toBe(true);
  });

  it("produces finite metre-based coordinates for every preview face", () => {
    const models = buildDemoWallSurfaceModels();
    for (const model of Object.values(models)) {
      expect(model.faces.length).toBeGreaterThan(0);
      for (const face of model.faces) {
        for (const vertex of face.vertices) {
          expect([vertex.x, vertex.y, vertex.z].every(Number.isFinite)).toBe(true);
        }
      }
    }
  });
});
