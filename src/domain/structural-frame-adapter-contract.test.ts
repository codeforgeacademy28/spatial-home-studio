import { describe, expect, it } from "vitest";
import type { StructuralModel } from "./structural-model";
import {
  createStructuralFrameAdapterInput,
  findStructuralFrameAdapterIncompatibilities,
  mapStructuralFrameAdapterResult,
  runStructuralFrameSolverAdapter,
  STRUCTURAL_FRAME_DOF_ORDER,
  type StructuralFrameAdapterRawResult,
  type StructuralFrameAdapterProvenance,
  type StructuralFrameSolverAdapter,
} from "./structural-frame-adapter-contract";

const LEVELS = [{ id: "L0" }];
const MODEL: StructuralModel = {
  columns: [],
  beams: [{
    id: "beam-1", levelId: "L0", start: [0, 0], end: [2, 0],
    width: 0.1, depth: 0.2, baseElevation: 0,
    localAxisRollRadians: 0.2, materialId: "steel", sectionId: "sec",
  }],
  foundations: [],
  // Deliberately reverse node order: the adapter contract sorts by stable ID.
  nodes: [
    { id: "n1", levelId: "L0", position: [2, 0], elevation: 0 },
    { id: "n0", levelId: "L0", position: [0, 0], elevation: 0 },
  ],
  connections: [
    {
      id: "c-end", nodeId: "n1", memberKind: "beam", memberId: "beam-1",
      memberEnd: "end", type: "pinned", endReleases: { rx: false, ry: true, rz: false },
    },
    {
      id: "c-start", nodeId: "n0", memberKind: "beam", memberId: "beam-1",
      memberEnd: "start", type: "rigid", endReleases: { rx: true, ry: false, rz: true },
    },
  ],
  supports: [{
    id: "support-1", nodeId: "n0", kind: "custom",
    restraints: { ux: true, uy: true, uz: true, rx: true, ry: true, rz: true },
  }],
  materials: [{
    id: "steel", name: "Benchmark steel", category: "steel",
    densityKgPerM3: 7850, elasticModulusPa: 200e9, poissonRatio: 0.3,
    yieldStrengthPa: 250e6,
  }],
  sections: [{
    id: "sec", name: "Section", areaM2: 0.01,
    inertiaYM4: 8e-6, inertiaZM4: 1.2e-5, torsionalConstantM4: 2e-5,
  }],
  loadCases: [
    {
      id: "LC-B", name: "Variable member actions", category: "other",
      loads: [
        { id: "z-node-force", targetKind: "node", targetId: "n1", kind: "point-force", components: [10, 0, 0] },
        {
          id: "d-member-distributed", targetKind: "member", targetId: "beam-1",
          kind: "distributed-force", components: [0, -2, 0],
          startRatio: 0.25, endRatio: 0.75, endComponents: [0, -4, 0],
        },
      ],
    },
    {
      id: "LC-A", name: "Nodal and point actions", category: "other",
      loads: [
        { id: "a-node-moment", targetKind: "node", targetId: "n1", kind: "moment", components: [0, 0, 8] },
        { id: "b-member-point", targetKind: "member", targetId: "beam-1", kind: "point-force", components: [0, -20, 0], positionRatio: 0.4 },
      ],
    },
  ],
  loadCombinations: [{
    id: "ULS", name: "Authored combination",
    factors: [{ loadCaseId: "LC-B", factor: 1.5 }, { loadCaseId: "LC-A", factor: -0.5 }],
  }],
};

const PROVENANCE: StructuralFrameAdapterProvenance = {
  id: "test-engine", version: "1.0.0", sourceRevision: "b".repeat(40),
  licenseExpression: "MIT", artifactSha256: "a".repeat(64),
};


function expectSyncErrorCode(action: () => unknown, code: string): void {
  let caught: unknown;
  try { action(); } catch (error) { caught = error; }
  expect(caught).toMatchObject({ code });
}

async function expectAsyncErrorCode(action: () => Promise<unknown>, code: string): Promise<void> {
  let caught: unknown;
  try { await action(); } catch (error) { caught = error; }
  expect(caught).toMatchObject({ code });
}

function input() {
  return createStructuralFrameAdapterInput(MODEL, LEVELS, { kind: "load-combination", id: "ULS" });
}

function rawResult(): StructuralFrameAdapterRawResult {
  const model = input();
  return {
    units: "SI",
    nodeResults: model.nodes.map(node => ({
      nodeId: node.id,
      displacementM: [0, 0, 0],
      rotationRad: [0, 0, 0],
      reactionNAndNm: { forceN: [0, 0, 0], momentNm: [0, 0, 0] },
    })),
    memberResults: model.members.map(member => ({
      memberId: member.id,
      localStartAction: [0, 0, 0, 0, 0, 0],
      localEndAction: [0, 0, 0, 0, 0, 0],
      localAxes: {
        x: [1, 0, 0],
        y: [0, Math.cos(0.2), Math.sin(0.2)],
        z: [0, -Math.sin(0.2), Math.cos(0.2)],
      },
      equilibrium: {
        localForceResidualN: [0, 0, 0],
        localMomentResidualNm: [0, 0, 0],
        forceResidualMagnitudeN: 0,
        momentResidualMagnitudeNm: 0,
      },
    })),
    equilibrium: {
      freeDofForceResidualMaxN: 0,
      freeDofMomentResidualMaxNm: 0,
      globalForceResidualN: [0, 0, 0],
      globalMomentResidualNm: [0, 0, 0],
      globalForceResidualMagnitudeN: 0,
      globalMomentResidualMagnitudeNm: 0,
      forceToleranceN: 1e-4,
      momentToleranceNm: 1e-4,
    },
    numericalDiagnostics: {
      freeDofCount: 6,
      minimumScaledPivot: 0.5,
      estimatedEquilibratedConditionNumber1: 12,
      conditionEstimateMethod: "independent adapter estimate",
      conditioningWarning: null,
    },
  };
}

const COMPLETE_CAPABILITIES = {
  supportedMemberKinds: ["beam", "column"] as const,
  supportedNodeDofs: STRUCTURAL_FRAME_DOF_ORDER,
  supportedSupportDofs: STRUCTURAL_FRAME_DOF_ORDER,
  supportedEndReleases: ["rx", "ry", "rz"] as const,
  supportsLocalAxisRoll: true,
  supportsNodalForces: true,
  supportsNodalMoments: true,
  supportsPinnedEndConnections: true,
  supportsMemberPointForces: true,
  supportsMemberDistributedForces: true,
  supportsPartialSpanLoads: true,
  supportsLinearlyVaryingLoads: true,
  returnsSupportReactions: true,
  returnsMemberEndActions: true,
  returnsCanonicalLocalAxes: true,
};

describe("versioned structural frame solver adapter contract", () => {
  it("normalizes stable node/member order, global XYZ coordinates and canonical SI metadata", () => {
    const result = input();
    expect(result.contractVersion).toBe(1);
    expect(result.units).toEqual({
      coordinates: "m", translations: "m", rotations: "rad", force: "N",
      moment: "N*m", distributedForce: "N/m", elasticModulus: "Pa",
      density: "kg/m^3", area: "m^2", secondMomentOfArea: "m^4", torsionalConstant: "m^4",
    });
    expect(result.coordinateConvention.nodeDofOrder).toEqual(["ux", "uy", "uz", "rx", "ry", "rz"]);
    expect(result.nodes.map(node => node.id)).toEqual(["n0", "n1"]);
    expect(result.nodes[1].positionM).toEqual([2, 0, 0]);
    expect(result.members.map(member => member.id)).toEqual(["beam-1"]);
    expect(result.members[0].localAxisRollRad).toBe(0.2);
    expect(result.members[0].material.elasticModulusPa).toBe(200e9);
    expect(result.members[0].section.inertiaZM4).toBe(1.2e-5);
  });

  it("preserves all six support restraints and both ends' torsion/flexure releases", () => {
    const result = input();
    expect(result.supports[0].restraintMask).toEqual([true, true, true, true, true, true]);
    expect(result.supports[0].restrainedDofs).toEqual([...STRUCTURAL_FRAME_DOF_ORDER]);
    expect(result.members[0].startConnectionType).toBe("rigid");
    expect(result.members[0].endConnectionType).toBe("pinned");
    expect(result.members[0].startReleases).toEqual({ rx: true, ry: false, rz: true });
    expect(result.members[0].endReleases).toEqual({ rx: false, ry: true, rz: false });
    expect(result.members[0].startConnectionId).toBe("c-start");
    expect(result.members[0].endConnectionId).toBe("c-end");
  });

  it("scales every nodal/member load component and preserves source case, interval and position", () => {
    const result = input();
    expect(result.analysis.loadFactors).toEqual([
      { loadCaseId: "LC-A", factor: -0.5 },
      { loadCaseId: "LC-B", factor: 1.5 },
    ]);
    expect(result.loads.map(load => load.sourceLoadId)).toEqual([
      "a-node-moment", "b-member-point", "d-member-distributed", "z-node-force",
    ]);
    const moment = result.loads[0];
    expect(moment.kind).toBe("node-moment");
    if (moment.kind === "node-moment") expect(moment.appliedMomentNm).toEqual([0, 0, -4]);
    const point = result.loads[1];
    expect(point.kind).toBe("member-point-force");
    if (point.kind === "member-point-force") {
      expect(point.positionRatio).toBe(0.4);
      expect(point.appliedForceN).toEqual([0, 10, 0]);
    }
    const distributed = result.loads[2];
    expect(distributed.kind).toBe("member-distributed-force");
    if (distributed.kind === "member-distributed-force") {
      expect(distributed.startRatio).toBe(0.25);
      expect(distributed.endRatio).toBe(0.75);
      expect(distributed.appliedStartIntensityNPerM).toEqual([0, -3, 0]);
      expect(distributed.appliedEndIntensityNPerM).toEqual([0, -6, 0]);
    }
    const nodalForce = result.loads[3];
    if (nodalForce.kind === "node-force") expect(nodalForce.appliedForceN).toEqual([15, 0, 0]);
  });

  it("is deterministic for repeated input snapshots", () => {
    expect(input()).toEqual(input());
  });

  it("reports every unsupported candidate capability rather than dropping model features", () => {
    const candidate = {
      ...COMPLETE_CAPABILITIES,
      supportedEndReleases: ["ry", "rz"] as const,
      supportsLocalAxisRoll: false,
      supportsNodalForces: false,
      supportsNodalMoments: false,
      supportsPinnedEndConnections: false,
      supportsMemberPointForces: false,
      supportsMemberDistributedForces: false,
      supportsPartialSpanLoads: false,
      supportsLinearlyVaryingLoads: false,
    };
    const issues = findStructuralFrameAdapterIncompatibilities(input(), candidate);
    expect(issues).toContain("pinned-end-connections-required");
    expect(issues).toContain("nodal-force:z-node-force");
    expect(issues).toContain("member-end-release:rx:beam-1");
    expect(issues).toContain("local-axis-roll:beam-1");
    expect(issues).toContain("nodal-moment:a-node-moment");
    expect(issues).toContain("member-point-force:b-member-point");
    expect(issues).toContain("member-distributed-force:d-member-distributed");
    expect(issues).toContain("partial-span-load:d-member-distributed");
    expect(issues).toContain("linearly-varying-load:d-member-distributed");
  });

  it("rejects foundation elements instead of silently omitting them from a frame request", () => {
    const changed: StructuralModel = {
      ...MODEL,
      foundations: [{
        id: "foundation-1", levelId: "L0", kind: "isolated", center: [0, 0],
        width: 1, depth: 1, thickness: 0.4, baseElevation: -0.4,
      }],
    };
    expectSyncErrorCode(() => createStructuralFrameAdapterInput(changed, LEVELS, "LC-A"), "FOUNDATION_ELEMENTS_UNSUPPORTED");
  });

  it("rejects semi-rigid connections instead of approximating their stiffness", () => {
    const changed: StructuralModel = {
      ...MODEL,
      connections: MODEL.connections!.map(connection =>
        connection.id === "c-start" ? { ...connection, type: "semi-rigid" as const } : connection,
      ),
    };
    expectSyncErrorCode(() => createStructuralFrameAdapterInput(changed, LEVELS, "LC-A"), "SEMI_RIGID_UNSUPPORTED");
  });

  it("runs only a capability-compatible adapter and maps its SI result", async () => {
    const adapter: StructuralFrameSolverAdapter = {
      provenance: PROVENANCE,
      capabilities: COMPLETE_CAPABILITIES,
      solve: async () => rawResult(),
    };
    const mapped = await runStructuralFrameSolverAdapter(adapter, input());
    expect(mapped.solver.id).toBe("test-engine");
    expect(mapped.status).toBe("experimental-unverified");
    expect(mapped.equilibrium.withinTolerance).toBe(true);
  });

  it("rejects unsupported candidate capabilities before invoking the solver", async () => {
    let invoked = false;
    const adapter: StructuralFrameSolverAdapter = {
      provenance: PROVENANCE,
      capabilities: { ...COMPLETE_CAPABILITIES, supportsLocalAxisRoll: false },
      solve: async () => { invoked = true; return rawResult(); },
    };
    await expectAsyncErrorCode(() => runStructuralFrameSolverAdapter(adapter, input()), "ADAPTER_CAPABILITY_MISMATCH");
    expect(invoked).toBe(false);
  });

  it("converts thrown candidate errors into a stable adapter failure without fabricated results", async () => {
    const adapter: StructuralFrameSolverAdapter = {
      provenance: PROVENANCE,
      capabilities: COMPLETE_CAPABILITIES,
      solve: async () => { throw new Error("candidate-specific unstable stack trace"); },
    };
    await expectAsyncErrorCode(() => runStructuralFrameSolverAdapter(adapter, input()), "ADAPTER_EXECUTION_FAILED");
  });

  it("maps engine arrays back to stable IDs and recomputes equilibrium pass/fail", () => {
    const mapped = mapStructuralFrameAdapterResult(input(), PROVENANCE, rawResult());
    expect(mapped.status).toBe("experimental-unverified");
    expect(mapped.stability).toBe("not-certified");
    expect(mapped.nodeResults.map(node => node.nodeId)).toEqual(["n0", "n1"]);
    expect(mapped.memberResults.map(member => member.memberId)).toEqual(["beam-1"]);
    expect(mapped.equilibrium.memberActionsWithinTolerance).toBe(true);
    expect(mapped.equilibrium.withinTolerance).toBe(true);
    expect(mapped.numericalDiagnostics.estimatedEquilibratedConditionNumber1).toBe(12);
  });

  it("rejects a candidate free-DOF count that disagrees with the six-DOF support masks", () => {
    const raw = rawResult();
    const changed: StructuralFrameAdapterRawResult = {
      ...raw,
      numericalDiagnostics: { ...raw.numericalDiagnostics, freeDofCount: 5 },
    };
    expectSyncErrorCode(() => mapStructuralFrameAdapterResult(input(), PROVENANCE, changed), "ADAPTER_FREE_DOF_COUNT_MISMATCH");
  });

  it("fails the mapped equilibrium gate when any member residual exceeds its SI tolerance", () => {
    const raw = rawResult();
    const member = raw.memberResults[0];
    const changed: StructuralFrameAdapterRawResult = {
      ...raw,
      memberResults: [{
        ...member,
        equilibrium: {
          localForceResidualN: [0.2, 0, 0],
          localMomentResidualNm: [0, 0, 0],
          forceResidualMagnitudeN: 0.2,
          momentResidualMagnitudeNm: 0,
        },
      }],
    };
    const mapped = mapStructuralFrameAdapterResult(input(), PROVENANCE, changed);
    expect(mapped.memberResults[0].equilibrium.withinTolerance).toBe(false);
    expect(mapped.equilibrium.memberActionsWithinTolerance).toBe(false);
    expect(mapped.equilibrium.withinTolerance).toBe(false);
  });

  it("rejects reordered engine result IDs rather than attaching values to the wrong project node", () => {
    const raw = rawResult();
    const changed: StructuralFrameAdapterRawResult = {
      ...raw,
      nodeResults: [raw.nodeResults[1], raw.nodeResults[0]],
    };
    expectSyncErrorCode(() => mapStructuralFrameAdapterResult(input(), PROVENANCE, changed), "ADAPTER_NODE_ORDER_MISMATCH");
  });

  it("rejects non-finite output and non-canonical local axes", () => {
    const raw = rawResult();
    const badNode: StructuralFrameAdapterRawResult = {
      ...raw,
      nodeResults: [{ ...raw.nodeResults[0], displacementM: [Number.NaN, 0, 0] }, raw.nodeResults[1]],
    };
    expectSyncErrorCode(() => mapStructuralFrameAdapterResult(input(), PROVENANCE, badNode), "INVALID_ADAPTER_RESULT_VECTOR");

    const badAxes: StructuralFrameAdapterRawResult = {
      ...raw,
      memberResults: [{ ...raw.memberResults[0], localAxes: { x: [1, 0, 0], y: [1, 0, 0], z: [0, 0, 1] } }],
    };
    expectSyncErrorCode(() => mapStructuralFrameAdapterResult(input(), PROVENANCE, badAxes), "INVALID_ADAPTER_LOCAL_AXES");

    const wrongRoll: StructuralFrameAdapterRawResult = {
      ...raw,
      memberResults: [{
        ...raw.memberResults[0],
        localAxes: { x: [1, 0, 0], y: [0, 1, 0], z: [0, 0, 1] },
      }],
    };
    expectSyncErrorCode(() => mapStructuralFrameAdapterResult(input(), PROVENANCE, wrongRoll), "ADAPTER_LOCAL_AXIS_CONVENTION_MISMATCH");
  });

  it("rejects non-zero actions at released member-end rotations", () => {
    const raw = rawResult();
    const badRelease: StructuralFrameAdapterRawResult = {
      ...raw,
      memberResults: [{
        ...raw.memberResults[0],
        localStartAction: [0, 0, 0, 1, 0, 0],
      }],
    };
    expectSyncErrorCode(() => mapStructuralFrameAdapterResult(input(), PROVENANCE, badRelease), "RELEASED_END_ACTION_NONZERO");
  });

  it("requires immutable solver provenance and exact SI result units", () => {
    const raw = rawResult();
    expectSyncErrorCode(() => mapStructuralFrameAdapterResult(input(), { ...PROVENANCE, artifactSha256: "unknown" }, raw), "INCOMPLETE_SOLVER_PROVENANCE");
    expectSyncErrorCode(() => mapStructuralFrameAdapterResult(input(), PROVENANCE, { ...raw, units: "imperial" as "SI" }), "ADAPTER_RESULT_UNITS_MISMATCH");
  });
});
