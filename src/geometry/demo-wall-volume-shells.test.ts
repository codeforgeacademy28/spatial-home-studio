import { describe, expect, it } from "vitest";
import { buildDemoWallVolumeShells } from "./demo-wall-volume-shells";

describe("demo opening-aware wall shells", () => {
  it("builds a closed shell for each storey with the configured real openings", () => {
    const shells = buildDemoWallVolumeShells();
    expect(shells.ground.volume).toBeGreaterThan(0);
    expect(shells.first.volume).toBeGreaterThan(0);
    expect(shells.ground.edgeCount).toBeGreaterThan(0);
    expect(shells.first.edgeCount).toBeGreaterThan(0);
    expect(shells.ground.faces.filter(face => face.kind === "cap" && face.surface === "interface")).toHaveLength(3);
    expect(shells.first.faces.filter(face => face.kind === "cap" && face.surface === "interface")).toHaveLength(2);
  });

  it("keeps all preview vertices finite and within the storey elevations", () => {
    const shells = buildDemoWallVolumeShells();
    for (const [level, shell] of Object.entries(shells)) {
      for (const face of shell.faces) {
        if (face.kind === "side") {
          for (const vertex of face.vertices) {
            expect([vertex.x, vertex.y, vertex.z].every(Number.isFinite)).toBe(true);
            expect(vertex.z).toBeGreaterThanOrEqual(level === "ground" ? 0 : 3.2);
            expect(vertex.z).toBeLessThanOrEqual(level === "ground" ? 3 : 6);
          }
        }
      }
    }
  });
});
