import { describe, expect, it } from "vitest";
import {
  buildAwatifLinearStaticInput,
  solveWithAwatifLinearStatic,
  type AwatifLinearStaticEngine,
  type AwatifMemberEndForces,
} from "./structural-solver-adapter";
import type { StructuralFrameInput } from "./structural-frame-input";

function frame(): StructuralFrameInput {
  return {
    coordinateConvention: "global-X-planX-Y-elevation-Z-planZ",
    units: "SI",
    nodes: [
      {
        id: "n1",
        positionM: [0, 0, 0],
        restraints: { ux: true, uy: true, uz: true, rx: true, ry: true, rz: true },
      },
      { id: "n2", positionM: [2, 0, 0] },
    ],
    elements: [{
      id: "beam-1",
      startNodeId: "n1",
      endNodeId: "n2",
      material: { id: "steel", elasticModulusPa: 200e9, poissonRatio: 0.3, densityKgPerM3: 7850 },
      section: { id: "section-1", areaM2: 0.01, inertiaYM4: 8e-6, inertiaZM4: 12e-6, torsionalConstantM4: 1e-5 },
      localAxes: { x: [1, 0, 0], y: [0, 1, 0], z: [0, 0, 1] },
      startEndReleases: { rx: false, ry: false, rz: false },
      endEndReleases: { rx: false, ry: false, rz: false },
      lengthM: 2,
    }],
    loadCases: [{
      id: "dead",
      name: "Dead",
      category: "dead",
      nodalLoads: [
        { id: "point-1", targetKind: "node", targetId: "n2", kind: "point-force", components: [1000, -2000, 3000] },
        { id: "moment-1", targetKind: "node", targetId: "n2", kind: "moment", components: [4000, 5000, 6000] },
      ],
      memberLoads: [],
    }],
    loadCombinations: [{ id: "service", name: "Service", factors: [{ loadCaseId: "dead", factor: 1.5 }] }],
    warnings: [],
  };
}

describe("Awatif linear-static adapter boundary", () => {
  it("maps coordinates, global support DOFs, loads and SI material/section properties explicitly", () => {
    const result = buildAwatifLinearStaticInput(frame(), { kind: "load-case", id: "dead" });
    expect(result.ok).toBe(true);
    if (!result.ok) return;

    const { input } = result.prepared;
    expect(input.nodes).toEqual([[0, 0, 0], [2, 0, 0]]);
    expect(input.elements).toEqual([[0, 1]]);
    expect(input.supports.get(0)).toEqual([true, true, true, true, true, true]);
    expect(input.loads.get(1)).toEqual([1, -3, -2, 4, -6, 5]);
    const props = input.elementsProps.get(0);
    expect(props).toMatchObject({
      elasticity: 200e6,
      area: 0.01,
      momentInertiaY: 12e-6,
      momentInertiaZ: 8e-6,
      torsionalConstant: 1e-5,
    });
    // The adapter derives the shear modulus from E/(2(1+nu)); allow last-ulp differences.
    expect(props?.shearModulus).toBeCloseTo(200e9 / (2 * 1.3) / 1000, 6);
  });

  it("maps support restraint flags by their transformed global axes", () => {
    const source = frame();
    const inputFrame = {
      ...source,
      nodes: source.nodes.map(node => node.id === "n1"
        ? { ...node, restraints: { ux: true, uy: false, uz: true, rx: true, ry: false, rz: true } }
        : node),
    };
    const result = buildAwatifLinearStaticInput(inputFrame, { kind: "load-case", id: "dead" });
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.prepared.input.supports.get(0)).toEqual([true, true, false, true, true, false]);
  });

  it("maps project local-axis inertias and end releases to Awatif's My/Mz-only release tuple", () => {
    const source = frame();
    const inputFrame: StructuralFrameInput = {
      ...source,
      elements: source.elements.map(element => ({
        ...element,
        startEndReleases: { rx: false, ry: true, rz: false },
        endEndReleases: { rx: false, ry: false, rz: true },
      })),
    };
    const result = buildAwatifLinearStaticInput(inputFrame, { kind: "load-case", id: "dead" });
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.prepared.input.releases.get(0)).toEqual([false, true, true, false]);
  });

  it("expands only the explicitly selected load combination and preserves factors", () => {
    const source = frame();
    const inputFrame: StructuralFrameInput = {
      ...source,
      loadCases: [
        source.loadCases[0],
        {
          id: "live",
          name: "Live",
          category: "live",
          nodalLoads: [{ id: "live-1", targetKind: "node", targetId: "n2", kind: "point-force", components: [0, -1000, 0] }],
          memberLoads: [],
        },
      ],
      loadCombinations: [{ id: "combo", name: "Combo", factors: [{ loadCaseId: "dead", factor: 1.5 }, { loadCaseId: "live", factor: 0.5 }] }],
    };
    const result = buildAwatifLinearStaticInput(inputFrame, { kind: "load-combination", id: "combo" });
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.prepared.input.loads.get(1)).toEqual([1.5, -4.5, -3.5, 6, -9, 7.5]);
  });

  it("rejects torsional releases, distributed loads and arbitrary local-axis roll instead of approximating them", () => {
    const source = frame();
    const torsion: StructuralFrameInput = {
      ...source,
      elements: source.elements.map(element => ({
        ...element,
        startEndReleases: { ...element.startEndReleases, rx: true },
      })),
    };
    const torsionResult = buildAwatifLinearStaticInput(torsion, { kind: "load-case", id: "dead" });
    expect(torsionResult.ok).toBe(false);
    if (!torsionResult.ok) expect(torsionResult.issues.map(issue => issue.code)).toContain("UNSUPPORTED_TORSIONAL_RELEASE");

    const distributed: StructuralFrameInput = {
      ...source,
      loadCases: source.loadCases.map(loadCase => ({
        ...loadCase,
        memberLoads: [{ id: "udl-1", targetKind: "member", targetId: "beam-1", kind: "distributed-force", components: [0, -1000, 0] }],
      })),
    };
    const distributedResult = buildAwatifLinearStaticInput(distributed, { kind: "load-case", id: "dead" });
    expect(distributedResult.ok).toBe(false);
    if (!distributedResult.ok) expect(distributedResult.issues.map(issue => issue.code)).toContain("UNSUPPORTED_DISTRIBUTED_MEMBER_LOAD");

    const rolled: StructuralFrameInput = {
      ...source,
      elements: source.elements.map(element => ({
        ...element,
        localAxes: { x: [1, 0, 0], y: [0, Math.SQRT1_2, Math.SQRT1_2], z: [0, -Math.SQRT1_2, Math.SQRT1_2] },
      })),
    };
    const rolledResult = buildAwatifLinearStaticInput(rolled, { kind: "load-case", id: "dead" });
    expect(rolledResult.ok).toBe(false);
    if (!rolledResult.ok) expect(rolledResult.issues.map(issue => issue.code)).toContain("UNSUPPORTED_LOCAL_AXIS_ORIENTATION");
  });

  it("maps solver positions, reactions and local end actions back to SI and checks global equilibrium", () => {
    const source = frame();
    const inputFrame: StructuralFrameInput = {
      ...source,
      loadCases: [{
        ...source.loadCases[0],
        nodalLoads: [{ id: "down", targetKind: "node", targetId: "n2", kind: "point-force", components: [0, -1000, 0] }],
      }],
    };
    const rawForces: AwatifMemberEndForces = {
      N: [1, 2], Vy: [3, 4], Vz: [5, 6], Mx: [7, 8], My: [9, 10], Mz: [11, 12],
    };
    const engine: AwatifLinearStaticEngine = {
      getPositionsAndForces: nodes => ({
        positions: nodes.flat(),
        internalForces: new Map([[0, rawForces]]),
      }),
      getReactions: nodes => nodes.map((_, index) => index === 0
        ? [0, 0, 1, 0, -2, 0]
        : [0, 0, 0, 0, 0, 0]),
    };

    const result = solveWithAwatifLinearStatic(inputFrame, { kind: "load-case", id: "dead" }, engine);
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.result.status).toBe("computed-unverified");
    expect(result.result.safetyDetermination).toBe("not-performed");
    expect(result.result.nodes[0].displacementM).toEqual([0, 0, 0]);
    expect(result.result.nodes[0].reactionForceN).toEqual([0, 1000, 0]);
    expect(result.result.equilibrium.withinTolerance).toBe(true);
    expect(result.result.elements[0].start).toEqual({
      axialN: 1000,
      shearLocalYN: 5000,
      shearLocalZN: -3000,
      torsionNm: 7000,
      momentLocalYNm: 11000,
      momentLocalZNm: -9000,
    });
  });

  it("returns deterministic failures for unknown selections, malformed results and engine exceptions", () => {
    const source = frame();
    const unknown = buildAwatifLinearStaticInput(source, { kind: "load-case", id: "missing" });
    expect(unknown.ok).toBe(false);
    if (!unknown.ok) expect(unknown.issues[0].code).toBe("UNKNOWN_LOAD_CASE");

    const throwingEngine: AwatifLinearStaticEngine = {
      getPositionsAndForces: () => { throw new Error("unstable matrix"); },
      getReactions: () => [],
    };
    const thrown = solveWithAwatifLinearStatic(source, { kind: "load-case", id: "dead" }, throwingEngine);
    expect(thrown.ok).toBe(false);
    if (!thrown.ok) expect(thrown.issues[0]).toEqual({
      code: "SOLVER_EXECUTION_FAILED",
      elementId: "",
      message: "Awatif linear-static execution failed. No solver results were accepted or substituted.",
    });

    const malformedEngine: AwatifLinearStaticEngine = {
      getPositionsAndForces: nodes => ({ positions: nodes.flat().slice(1), internalForces: new Map() }),
      getReactions: nodes => nodes.map(() => [0, 0, 0, 0, 0, 0]),
    };
    const malformed = solveWithAwatifLinearStatic(source, { kind: "load-case", id: "dead" }, malformedEngine);
    expect(malformed.ok).toBe(false);
    if (!malformed.ok) expect(malformed.issues[0].code).toBe("INVALID_SOLVER_OUTPUT");
  });
});
