import { describe, expect, it } from "vitest";
import { buildStructuralFrameInput, calculateStructuralLocalAxes } from "./structural-frame-input";
import type { StructuralModel } from "./structural-model";

const levels = [{ id: "ground" }];
function frame(): StructuralModel {
  return {
    columns: [{ id: "c1", levelId: "ground", center: [0, 0], width: 0.3, depth: 0.3, height: 3, baseElevation: 0, materialId: "steel", sectionId: "s1" }],
    beams: [],
    foundations: [],
    nodes: [
      { id: "n1", levelId: "ground", position: [0, 0], elevation: 0 },
      { id: "n2", levelId: "ground", position: [0, 0], elevation: 3 },
    ],
    connections: [
      { id: "cn1", nodeId: "n1", memberKind: "column", memberId: "c1", memberEnd: "base", type: "rigid" },
      { id: "cn2", nodeId: "n2", memberKind: "column", memberId: "c1", memberEnd: "top", type: "rigid" },
    ],
    supports: [{ id: "sp1", nodeId: "n1", kind: "fixed", restraints: { ux: true, uy: true, uz: true, rx: true, ry: true, rz: true } }],
    materials: [{ id: "steel", name: "User material", category: "steel", densityKgPerM3: 7850, elasticModulusPa: 200e9, poissonRatio: 0.3 }],
    sections: [{ id: "s1", name: "User section", areaM2: 0.01, inertiaYM4: 8e-6, inertiaZM4: 8e-6, torsionalConstantM4: 1e-5 }],
    loadCases: [{ id: "dead", name: "Dead", category: "dead", loads: [{ id: "p1", targetKind: "node", targetId: "n2", kind: "point-force", components: [0, -1000, 0] }] }],
    loadCombinations: [{ id: "lc1", name: "Service", factors: [{ loadCaseId: "dead", factor: 1 }] }],
  };
}

describe("structural frame input contract", () => {
  it("exposes deterministic orthonormal axes for horizontal and inclined members", () => {
    const cases: Array<[readonly [number, number, number], readonly [number, number, number]]> = [
      [[0, 0, 0], [4, 0, 0]],
      [[0, 0, 0], [2, 3, 6]],
      [[0, 0, 0], [0.01, 4, 0.01]],
    ];
    for (const [start, end] of cases) {
      const axes = calculateStructuralLocalAxes(start, end);
      const dot = (a: readonly number[], b: readonly number[]) => a.reduce((sum, value, index) => sum + value * b[index], 0);
      expect(dot(axes.x, axes.x)).toBeCloseTo(1);
      expect(dot(axes.y, axes.y)).toBeCloseTo(1);
      expect(dot(axes.z, axes.z)).toBeCloseTo(1);
      expect(dot(axes.x, axes.y)).toBeCloseTo(0);
      expect(dot(axes.x, axes.z)).toBeCloseTo(0);
      expect(dot(axes.y, axes.z)).toBeCloseTo(0);
    }
  });

  it("rejects a zero-length member axis instead of returning invalid triad vectors", () => {
    expect(() => calculateStructuralLocalAxes([1, 2, 3], [1, 2, 3])).toThrow("Cannot normalize a zero-length vector");
  });

  it("maps plan X/elevation/plan Z to solver X/Y/Z and retains SI values", () => {
    const result = buildStructuralFrameInput(frame(), levels);
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.input.nodes.find(node => node.id === "n2")?.positionM).toEqual([0, 3, 0]);
    expect(result.input.elements[0].lengthM).toBe(3);
    expect(result.input.elements[0].material.elasticModulusPa).toBe(200e9);
    expect(result.input.loadCases[0].nodalLoads[0].components).toEqual([0, -1000, 0]);
    expect(result.input.loadCombinations).toEqual([
      { id: "lc1", name: "Service", factors: [{ loadCaseId: "dead", factor: 1 }] },
    ]);
  });

  it("preserves member point-force position in the frame input DTO", () => {
    const source = frame();
    const model: StructuralModel = {
      ...source,
      loadCases: [{
        id: "dead", name: "Dead", category: "dead",
        loads: [{
          id: "member-point", targetKind: "member", targetId: "c1",
          kind: "point-force", components: [0, -500, 0], positionRatio: 0.35,
        }],
      }],
    };
    const result = buildStructuralFrameInput(model, levels);
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.input.loadCases[0].memberLoads[0]).toMatchObject({
      id: "member-point", kind: "point-force", positionRatio: 0.35,
    });
  });

  it("preserves variable member-load end intensity in the frame input DTO", () => {
    const source = frame();
    const model: StructuralModel = {
      ...source,
      loadCases: [{
        id: "dead", name: "Dead", category: "dead",
        loads: [{
          id: "variable-line", targetKind: "member", targetId: "c1",
          kind: "distributed-force", components: [0, -400, 0], endComponents: [0, -900, 0],
          startRatio: 0.2, endRatio: 0.8,
        }],
      }],
    };
    const result = buildStructuralFrameInput(model, levels);
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.input.loadCases[0].memberLoads[0]).toMatchObject({
      id: "variable-line", startRatio: 0.2, endRatio: 0.8,
      components: [0, -400, 0], endComponents: [0, -900, 0],
    });
  });

  it("produces a deterministic right-handed local frame for a vertical column", () => {
    const result = buildStructuralFrameInput(frame(), levels);
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    const { x, y, z } = result.input.elements[0].localAxes;
    const cross = [x[1] * y[2] - x[2] * y[1], x[2] * y[0] - x[0] * y[2], x[0] * y[1] - x[1] * y[0]];
    expect(cross[0]).toBeCloseTo(z[0]);
    expect(cross[1]).toBeCloseTo(z[1]);
    expect(cross[2]).toBeCloseTo(z[2]);
  });

  it("refuses pinned joints until axis-specific release semantics exist", () => {
    const base = frame();
    const model: StructuralModel = { ...base, connections: base.connections!.map(connection =>
      connection.memberEnd === "top" ? { ...connection, type: "pinned" as const } : connection,
    ) };
    const result = buildStructuralFrameInput(model, levels);
    expect(result.ok).toBe(false);
    if (result.ok) return;
    expect(result.issues.map(issue => issue.code)).toContain("PINNED_RELEASES_REQUIRED");
  });

  it("maps explicitly authored rotational releases independently at each member end", () => {
    const source = frame();
    const model: StructuralModel = {
      ...source,
      connections: source.connections!.map(connection => connection.memberEnd === "top"
        ? { ...connection, type: "pinned" as const, endReleases: { rx: false, ry: true, rz: true } }
        : { ...connection, endReleases: { rx: false, ry: false, rz: false } }),
    };
    const result = buildStructuralFrameInput(model, levels);
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.input.elements[0].startEndReleases).toEqual({ rx: false, ry: false, rz: false });
    expect(result.input.elements[0].endEndReleases).toEqual({ rx: false, ry: true, rz: true });
  });

  it("rotates the right-handed local Y/Z axes by the authored local-X roll", () => {
    const source = frame();
    const model: StructuralModel = {
      ...source,
      columns: source.columns.map(column => ({ ...column, localAxisRollRadians: Math.PI / 2 })),
    };
    const result = buildStructuralFrameInput(model, levels);
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    const { x, y, z } = result.input.elements[0].localAxes;
    expect(x).toEqual([0, 1, 0]);
    expect(y[0]).toBeCloseTo(0);
    expect(y[1]).toBeCloseTo(0);
    expect(y[2]).toBeCloseTo(-1);
    expect(z[0]).toBeCloseTo(-1);
    expect(z[1]).toBeCloseTo(0);
    expect(z[2]).toBeCloseTo(0);
    const cross = [x[1] * y[2] - x[2] * y[1], x[2] * y[0] - x[0] * y[2], x[0] * y[1] - x[1] * y[0]];
    expect(cross[0]).toBeCloseTo(z[0]);
    expect(cross[1]).toBeCloseTo(z[1]);
    expect(cross[2]).toBeCloseTo(z[2]);
  });

  it("rejects non-coincident endpoint geometry instead of silently snapping it", () => {
    const base = frame();
    const model: StructuralModel = { ...base, nodes: base.nodes!.map(node => node.id === "n2" ? { ...node, elevation: 3.2 } : node) };
    const result = buildStructuralFrameInput(model, levels);
    expect(result.ok).toBe(false);
    if (result.ok) return;
    expect(result.issues.map(issue => issue.code)).toContain("CONNECTION_ELEVATION_MISMATCH");
  });

  it("rejects nodal loads attached to disconnected nodes outside the frame submodel", () => {
    const base = frame();
    const model: StructuralModel = {
      ...base,
      nodes: [...base.nodes!, { id: "orphan", levelId: "ground", position: [5, 5], elevation: 0 }],
      loadCases: [{ id: "dead", name: "Dead", category: "dead", loads: [
        { id: "orphan-load", targetKind: "node", targetId: "orphan", kind: "point-force", components: [0, -500, 0] },
      ] }],
    };
    const result = buildStructuralFrameInput(model, levels);
    expect(result.ok).toBe(false);
    if (result.ok) return;
    expect(result.issues.map(issue => issue.code)).toContain("LOAD_NODE_NOT_IN_FRAME_MODEL");
  });

  it("sorts node and element records deterministically", () => {
    const model = frame();
    const result = buildStructuralFrameInput(model, levels);
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.input.nodes.map(node => node.id)).toEqual(["n1", "n2"]);
    expect(result.input.elements.map(element => element.id)).toEqual(["c1"]);
  });
  it("maps a generated column self-weight line load onto the column frame element", () => {
    const source = frame();
    const withColumnWeight: StructuralModel = {
      ...source,
      loadCases: [{
        id: "dead", name: "Generated member self-weight", category: "dead",
        loads: [{
          id: "self-weight:c1", targetKind: "member", targetId: "c1",
          kind: "distributed-force", components: [0, -769.8, 0],
        }],
      }],
    };
    const result = buildStructuralFrameInput(withColumnWeight, levels);
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.input.elements[0]).not.toHaveProperty("distributedLoads");
    expect(result.input.loadCases).toEqual([{
      id: "dead",
      name: "Generated member self-weight",
      category: "dead",
      nodalLoads: [],
      memberLoads: [{
        id: "self-weight:c1",
        targetKind: "member",
        targetId: "c1",
        kind: "distributed-force",
        components: [0, -769.8, 0],
      }],
    }]);
  });

  it("keeps each member load attached to its original case and preserves combination factors", () => {
    const source = frame();
    const model: StructuralModel = {
      ...source,
      loadCases: [
        { id: "wind", name: "Wind", category: "wind", loads: [{
          id: "wind-column", targetKind: "member", targetId: "c1", kind: "distributed-force", components: [25, 0, 0],
        }] },
        { id: "dead", name: "Dead", category: "dead", loads: [{
          id: "self-weight-column", targetKind: "member", targetId: "c1", kind: "distributed-force", components: [0, -769.8, 0],
        }] },
      ],
      loadCombinations: [{ id: "ultimate", name: "Ultimate", factors: [
        { loadCaseId: "wind", factor: 1.5 }, { loadCaseId: "dead", factor: 1.2 },
      ] }],
    };
    const result = buildStructuralFrameInput(model, levels);
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.input.loadCases.map(item => item.id)).toEqual(["dead", "wind"]);
    expect(result.input.loadCases.find(item => item.id === "wind")?.memberLoads[0].id).toBe("wind-column");
    expect(result.input.loadCases.find(item => item.id === "dead")?.memberLoads[0].id).toBe("self-weight-column");
    expect(result.input.loadCombinations[0]).toEqual({
      id: "ultimate", name: "Ultimate", factors: [
        { loadCaseId: "dead", factor: 1.2 }, { loadCaseId: "wind", factor: 1.5 },
      ],
    });
  });

});