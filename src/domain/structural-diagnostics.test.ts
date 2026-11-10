import { describe, expect, it } from "vitest";
import type { StructuralModel } from "./structural-model";
import { assessGlobalRigidBodyRestraints, calculateNodalActionResultant } from "./structural-diagnostics";

const fixed = { ux: true, uy: true, uz: true, rx: true, ry: true, rz: true } as const;
const free = { ux: false, uy: false, uz: false, rx: false, ry: false, rz: false } as const;

describe("structural global restraint and nodal equilibrium diagnostics", () => {
  it("recognizes a fully fixed node as restraining all six global rigid-body modes", () => {
    const model: StructuralModel = {
      columns: [], beams: [], foundations: [],
      nodes: [{ id: "n1", levelId: "ground", position: [0, 0], elevation: 0 }],
      supports: [{ id: "s1", nodeId: "n1", kind: "fixed", restraints: fixed }],
    };
    expect(assessGlobalRigidBodyRestraints(model)).toMatchObject({
      constraintRank: 6, rigidBodyModeCount: 0, status: "globally-restrained",
    });
  });

  it("detects unconstrained rigid-body modes and does not confuse restraint count with rank", () => {
    const model: StructuralModel = {
      columns: [], beams: [], foundations: [],
      nodes: [{ id: "n1", levelId: "ground", position: [0, 0], elevation: 0 }],
      supports: [{ id: "s1", nodeId: "n1", kind: "custom", restraints: { ...free, ux: true, uy: true } }],
    };
    expect(assessGlobalRigidBodyRestraints(model)).toMatchObject({
      constraintRank: 2, rigidBodyModeCount: 4, status: "global-rigid-body-motion",
    });
  });

  it("uses support positions to constrain rotational rigid-body modes", () => {
    const model: StructuralModel = {
      columns: [], beams: [], foundations: [],
      nodes: [
        { id: "a", levelId: "ground", position: [0, 0], elevation: 0 },
        { id: "b", levelId: "ground", position: [2, 0], elevation: 0 },
      ],
      supports: [
        { id: "sa", nodeId: "a", kind: "custom", restraints: { ...free, uy: true } },
        { id: "sb", nodeId: "b", kind: "custom", restraints: { ...free, uy: true } },
      ],
    };
    const result = assessGlobalRigidBodyRestraints(model);
    expect(result.constraintRank).toBe(2);
    expect(result.rigidBodyModeCount).toBe(4);
  });

  it("marks malformed or dangling support references indeterminate", () => {
    const model: StructuralModel = {
      columns: [], beams: [], foundations: [],
      nodes: [],
      supports: [{ id: "dangling", nodeId: "missing", kind: "fixed", restraints: fixed }],
    };
    expect(assessGlobalRigidBodyRestraints(model)).toMatchObject({
      status: "indeterminate", ignoredSupportIds: ["dangling"],
    });
  });

  it("computes force and moment resultants for a closed-form nodal load pair", () => {
    const model: StructuralModel = {
      columns: [], beams: [], foundations: [],
      nodes: [
        { id: "left", levelId: "ground", position: [0, 0], elevation: 0 },
        { id: "right", levelId: "ground", position: [2, 0], elevation: 0 },
      ],
    };
    const result = calculateNodalActionResultant(model, {
      id: "benchmark", name: "Equal and opposite forces", category: "other",
      loads: [
        { id: "p1", targetKind: "node", targetId: "left", kind: "point-force", components: [0, -10, 0] },
        { id: "p2", targetKind: "node", targetId: "right", kind: "point-force", components: [0, 10, 0] },
      ],
    });
    expect(result.resultantForceN).toEqual([0, 0, 0]);
    expect(result.resultantMomentNmAboutOrigin).toEqual([0, 0, 20]);
    expect(result.zeroResultantWithinTolerance).toBe(false);
    expect(result.forceResultantWithinTolerance).toBe(true);
    expect(result.momentResultantWithinTolerance).toBe(false);
  });

  it("includes applied nodal couples and detects a balanced six-component action set", () => {
    const model: StructuralModel = {
      columns: [], beams: [], foundations: [],
      nodes: [{ id: "n", levelId: "ground", position: [0, 0], elevation: 0 }],
    };
    const result = calculateNodalActionResultant(model, {
      id: "couples", name: "Balanced couples", category: "other",
      loads: [
        { id: "m1", targetKind: "node", targetId: "n", kind: "moment", components: [0, 0, 12] },
        { id: "m2", targetKind: "node", targetId: "n", kind: "moment", components: [0, 0, -12] },
      ],
    });
    expect(result.zeroResultantWithinTolerance).toBe(true);
  });

  it("fails closed when distributed member loads or unresolved nodes are present", () => {
    const model: StructuralModel = { columns: [], beams: [], foundations: [] };
    const result = calculateNodalActionResultant(model, {
      id: "partial", name: "Partial", category: "dead",
      loads: [
        { id: "udl", targetKind: "member", targetId: "beam", kind: "distributed-force", components: [0, -1000, 0] },
        { id: "missing", targetKind: "node", targetId: "absent", kind: "point-force", components: [0, -1, 0] },
      ],
    });
    expect(result.complete).toBe(false);
    expect(result.zeroResultantWithinTolerance).toBe(false);
    expect(result.unsupportedLoadIds).toEqual(["udl"]);
    expect(result.unresolvedNodeLoadIds).toEqual(["missing"]);
  });

  it("rejects invalid numerical tolerances", () => {
    expect(() => calculateNodalActionResultant(
      { columns: [], beams: [], foundations: [] },
      { id: "x", name: "x", category: "other", loads: [] },
      { forceN: Number.NaN },
    )).toThrow(/finite and non-negative/);
  });
});
