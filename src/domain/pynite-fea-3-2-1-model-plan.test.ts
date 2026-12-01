import { describe, expect, it } from "vitest";
import {
  STRUCTURAL_FRAME_ADAPTER_UNITS,
  STRUCTURAL_FRAME_DOF_ORDER,
  STRUCTURAL_FRAME_LOCAL_AXIS_CONVENTION,
  type StructuralFrameAdapterInput,
  type StructuralFrameVec3,
} from "./structural-frame-adapter-contract";
import {
  createPyNiteFEA321ModelPlan,
  getPyNiteFEA321MemberRotationDegrees,
  PYNITE_FEA_ANALYSIS_COMBINATION,
  PYNITE_FEA_SOURCE_REVISION,
  PYNITE_SI_STANDARD_GRAVITY_M_PER_S2,
} from "./pynite-fea-3-2-1-model-plan";

function expectErrorCode(action: () => unknown, code: string): void {
  let caught: unknown;
  try { action(); } catch (error) { caught = error; }
  expect(caught).toMatchObject({ code });
}

function makeInput(overrides: Partial<StructuralFrameAdapterInput> = {}): StructuralFrameAdapterInput {
  const member: StructuralFrameAdapterInput["members"][number] = {
    id: "beam-1",
    kind: "beam",
    startNodeId: "n0",
    endNodeId: "n1",
    startConnectionId: "c0",
    endConnectionId: "c1",
    startConnectionType: "rigid",
    endConnectionType: "pinned",
    localAxisRollRad: 0.2,
    startReleases: { rx: true, ry: false, rz: true },
    endReleases: { rx: false, ry: true, rz: false },
    material: {
      id: "steel",
      elasticModulusPa: 200e9,
      poissonRatio: 0.3,
      densityKgPerM3: 7850,
      source: "test fixture",
      compressiveStrengthPa: null,
      tensileStrengthPa: null,
      yieldStrengthPa: 250e6,
    },
    section: {
      id: "section-1",
      areaM2: 0.01,
      inertiaYM4: 8e-6,
      inertiaZM4: 1.2e-5,
      torsionalConstantM4: 2e-5,
      source: "test fixture",
    },
  };
  return {
    contractVersion: 1,
    units: STRUCTURAL_FRAME_ADAPTER_UNITS,
    coordinateConvention: {
      globalX: "plan-x",
      globalY: "elevation",
      globalZ: "plan-z",
      localAxes: STRUCTURAL_FRAME_LOCAL_AXIS_CONVENTION,
      nodeDofOrder: STRUCTURAL_FRAME_DOF_ORDER,
    },
    analysis: {
      kind: "load-combination",
      id: "ULS",
      loadFactors: [
        { loadCaseId: "LC-B", factor: 1.5 },
        { loadCaseId: "LC-A", factor: -0.5 },
      ],
    },
    // Reverse order to verify deterministic sorting.
    nodes: [
      { id: "n1", positionM: [2, 0, 0] },
      { id: "n0", positionM: [0, 0, 0] },
    ],
    members: [member],
    supports: [{
      id: "support-1",
      nodeId: "n0",
      kind: "custom",
      restraintMask: [true, true, true, true, false, true],
      restrainedDofs: ["ux", "uy", "uz", "rx", "rz"],
    }],
    loads: [
      {
        kind: "node-force",
        sourceLoadCaseId: "LC-B",
        sourceLoadId: "load-node-force",
        factorApplied: 1.5,
        targetNodeId: "n1",
        sourceComponents: [10, -20, 0],
        appliedForceN: [15, -30, 0],
      },
      {
        kind: "node-moment",
        sourceLoadCaseId: "LC-A",
        sourceLoadId: "load-node-moment",
        factorApplied: -0.5,
        targetNodeId: "n1",
        sourceComponents: [0, 0, 8],
        appliedMomentNm: [0, 0, -4],
      },
      {
        kind: "member-point-force",
        sourceLoadCaseId: "LC-A",
        sourceLoadId: "load-member-point",
        factorApplied: -0.5,
        targetMemberId: "beam-1",
        positionRatio: 0.25,
        sourceComponents: [0, -100, 20],
        appliedForceN: [0, 50, -10],
      },
      {
        kind: "member-distributed-force",
        sourceLoadCaseId: "LC-B",
        sourceLoadId: "load-member-dist",
        factorApplied: 1.5,
        targetMemberId: "beam-1",
        startRatio: 0.25,
        endRatio: 0.75,
        sourceStartIntensityNPerM: [0, -10, 0],
        sourceEndIntensityNPerM: [0, -20, 5],
        appliedStartIntensityNPerM: [0, -15, 0],
        appliedEndIntensityNPerM: [0, -30, 7.5],
      },
    ],
    ...overrides,
  };
}

function dot(a: StructuralFrameVec3, b: StructuralFrameVec3): number {
  return a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
}

function cross(a: StructuralFrameVec3, b: StructuralFrameVec3): StructuralFrameVec3 {
  return [
    a[1] * b[2] - a[2] * b[1],
    a[2] * b[0] - a[0] * b[2],
    a[0] * b[1] - a[1] * b[0],
  ];
}

function normalize(v: StructuralFrameVec3): StructuralFrameVec3 {
  const length = Math.hypot(...v);
  return [v[0] / length, v[1] / length, v[2] / length];
}

function expectedCanonicalY(start: StructuralFrameVec3, end: StructuralFrameVec3, roll: number): StructuralFrameVec3 {
  const x = normalize([end[0] - start[0], end[1] - start[1], end[2] - start[2]]);
  const reference: StructuralFrameVec3 = Math.abs(dot(x, [0, 1, 0])) > 0.99 ? [0, 0, 1] : [0, 1, 0];
  const projection = dot(reference, x);
  const y0 = normalize([
    reference[0] - projection * x[0],
    reference[1] - projection * x[1],
    reference[2] - projection * x[2],
  ]);
  const z0 = cross(x, y0);
  return normalize([
    Math.cos(roll) * y0[0] + Math.sin(roll) * z0[0],
    Math.cos(roll) * y0[1] + Math.sin(roll) * z0[1],
    Math.cos(roll) * y0[2] + Math.sin(roll) * z0[2],
  ]);
}

function pyNiteDefaultAxes(start: StructuralFrameVec3, end: StructuralFrameVec3): { x: StructuralFrameVec3; y: StructuralFrameVec3; z: StructuralFrameVec3 } {
  const delta: StructuralFrameVec3 = [end[0] - start[0], end[1] - start[1], end[2] - start[2]];
  const x = normalize(delta);
  const close = (a: number, b: number) => a === b || Math.abs(a - b) <= 1e-9 * Math.max(Math.abs(a), Math.abs(b));
  if (close(start[0], end[0]) && close(start[2], end[2])) {
    return { x, y: end[1] > start[1] ? [-1, 0, 0] : [1, 0, 0], z: [0, 0, 1] };
  }
  if (close(start[1], end[1])) {
    const y: StructuralFrameVec3 = [0, 1, 0];
    return { x, y, z: normalize(cross(x, y)) };
  }
  const projection: StructuralFrameVec3 = [delta[0], 0, delta[2]];
  const z = normalize(end[1] > start[1] ? cross(projection, x) : cross(x, projection));
  return { x, y: normalize(cross(z, x)), z };
}

function rotateAroundX(
  x: StructuralFrameVec3,
  vector: StructuralFrameVec3,
  angle: number,
): StructuralFrameVec3 {
  const c = Math.cos(angle);
  const s = Math.sin(angle);
  const xv = dot(x, vector);
  const uv = cross(x, vector);
  return normalize([
    vector[0] * c + uv[0] * s + x[0] * xv * (1 - c),
    vector[1] * c + uv[1] * s + x[1] * xv * (1 - c),
    vector[2] * c + uv[2] * s + x[2] * xv * (1 - c),
  ]);
}

describe("PyNiteFEA 3.2.1 deterministic model mapping", () => {
  it("pins the source revision, MIT licence and SI execution boundary without claiming execution", () => {
    const plan = createPyNiteFEA321ModelPlan(makeInput());
    expect(plan.solver).toMatchObject({
      id: "PyNiteFEA",
      version: "3.2.1",
      sourceRevision: PYNITE_FEA_SOURCE_REVISION,
      licenseExpression: "MIT",
      execution: "not-executed",
    });
    expect(plan.units).toBe("SI");
    expect(plan.sourceAnalysisSelection).toEqual({ kind: "load-combination", id: "ULS" });
    expect(plan.analysis).toEqual({
      method: "FEModel3D.analyze_linear",
      log: false,
      checkStability: true,
      checkStatics: true,
      sparse: true,
    });
  });

  it("preserves the exact source load-case selection identity and unit factor in the worker plan", () => {
    const base = makeInput();
    // makeInput() defaults to the ULS combination, where LC-A is factored by -0.5.
    // A direct load-case selection is a different analysis: its factor is exactly
    // 1, so its adapter rows must carry unscaled source components as well.
    const selectedLoads = base.loads
      .filter(load => load.sourceLoadCaseId === "LC-A")
      .map(load => {
        if (load.kind === "node-moment") {
          return { ...load, factorApplied: 1, appliedMomentNm: load.sourceComponents };
        }
        if (load.kind === "member-point-force") {
          return { ...load, factorApplied: 1, appliedForceN: load.sourceComponents };
        }
        throw new Error("Fixture expected only LC-A nodal-moment and member-point loads");
      });
    const plan = createPyNiteFEA321ModelPlan(makeInput({
      analysis: { kind: "load-case", id: "LC-A", loadFactors: [{ loadCaseId: "LC-A", factor: 1 }] },
      loads: selectedLoads,
    }));
    expect(plan.sourceAnalysisSelection).toEqual({ kind: "load-case", id: "LC-A" });
    expect(plan.loadCombination.factors).toEqual({ "LC-A": 1 });
    expect(plan.loads).toEqual([
      {
        kind: "member-point-load", sourceLoadId: "load-member-point", sourceLoadCaseId: "LC-A",
        memberName: "beam-1", direction: "FY", magnitudeN: -100,
        distanceFromStartM: 0.5, caseName: "LC-A",
      },
      {
        kind: "member-point-load", sourceLoadId: "load-member-point", sourceLoadCaseId: "LC-A",
        memberName: "beam-1", direction: "FZ", magnitudeN: 20,
        distanceFromStartM: 0.5, caseName: "LC-A",
      },
      {
        kind: "node-load", sourceLoadId: "load-node-moment", sourceLoadCaseId: "LC-A",
        nodeName: "n1", direction: "MZ", magnitude: 8, caseName: "LC-A",
      },
    ]);
  });

  it("sorts nodes and members deterministically and maps material shear modulus for isotropic elasticity", () => {
    const plan = createPyNiteFEA321ModelPlan(makeInput());
    expect(plan.nodes.map(node => node.name)).toEqual(["n0", "n1"]);
    expect(plan.members.map(member => member.name)).toEqual(["beam-1"]);
    expect(plan.materials).toEqual([{
      name: "steel",
      elasticModulusPa: 200e9,
      shearModulusPa: 200e9 / 2.6,
      poissonRatio: 0.3,
      densityKgPerM3: 7850,
      rhoNPerM3: 7850 * PYNITE_SI_STANDARD_GRAVITY_M_PER_S2,
      source: "test fixture",
      yieldStrengthPa: 250e6,
    }]);
    expect(plan.sections[0]).toEqual({
      name: "section-1",
      areaM2: 0.01,
      inertiaYM4: 8e-6,
      inertiaZM4: 1.2e-5,
      torsionalConstantM4: 2e-5,
      source: "test fixture",
    });
    expect(plan.members[0]).toMatchObject({
      sourceKind: "beam",
      sourceLocalAxisRollRad: 0.2,
      startConnection: {
        id: "c0",
        type: "rigid",
        explicitReleases: { rx: true, ry: false, rz: true },
      },
      endConnection: {
        id: "c1",
        type: "pinned",
        explicitReleases: { rx: false, ry: true, rz: false },
      },
    });
  });

  it("maps rigid and pinned member-end releases exactly from the authored rotational flags", () => {
    const plan = createPyNiteFEA321ModelPlan(makeInput());
    expect(plan.supports).toEqual([{
      supportId: "support-1",
      sourceKind: "custom",
      nodeName: "n0",
      restraintMask: [true, true, true, true, false, true],
    }]);
    expect(plan.releases).toEqual([{
      memberName: "beam-1",
      flags: [false, false, false, true, false, true, false, false, false, false, true, false],
    }]);
  });

  it("rejects a pinned member end without any explicitly authored rotational release", () => {
    const member = makeInput().members[0];
    const noReleases = { rx: false, ry: false, rz: false };
    expectErrorCode(() => createPyNiteFEA321ModelPlan(makeInput({
      members: [{ ...member, endReleases: noReleases }],
    })), "PYNITE_PINNED_RELEASES_REQUIRED");
    expectErrorCode(() => createPyNiteFEA321ModelPlan(makeInput({
      members: [{ ...member, startConnectionType: "pinned", startReleases: noReleases }],
    })), "PYNITE_PINNED_RELEASES_REQUIRED");
  });

  it("preserves support identities and material strength provenance independently of solver restraints", () => {
    const base = makeInput();
    const member = base.members[0];
    const plan = createPyNiteFEA321ModelPlan(makeInput({
      members: [{
        ...member,
        material: {
          ...member.material,
          compressiveStrengthPa: 30e6,
          tensileStrengthPa: 2e6,
        },
      }],
      supports: [
        ...base.supports,
        {
          id: "support-2",
          nodeId: "n1",
          kind: "roller",
          restraintMask: [false, true, false, false, false, false],
          restrainedDofs: ["uy"],
        },
      ],
    }));
    expect(plan.supports).toEqual([
      {
        supportId: "support-1",
        sourceKind: "custom",
        nodeName: "n0",
        restraintMask: [true, true, true, true, false, true],
      },
      {
        supportId: "support-2",
        sourceKind: "roller",
        nodeName: "n1",
        restraintMask: [false, true, false, false, false, false],
      },
    ]);
    expect(plan.materials[0]).toMatchObject({
      compressiveStrengthPa: 30e6,
      tensileStrengthPa: 2e6,
      yieldStrengthPa: 250e6,
    });
  });

  it("keeps support restraint masks independent of semantic labels and input ordering", () => {
    const base = makeInput();
    const secondSupport = {
      id: "support-2",
      nodeId: "n1",
      kind: "roller" as const,
      restraintMask: [false, true, false, false, false, false] as const,
      restrainedDofs: ["uy" as const],
    };
    const ordered = createPyNiteFEA321ModelPlan(makeInput({
      supports: [...base.supports, secondSupport],
    }));
    const reversed = createPyNiteFEA321ModelPlan(makeInput({
      supports: [secondSupport, ...base.supports],
    }));
    expect(reversed).toEqual(ordered);

    const relabelled = createPyNiteFEA321ModelPlan(makeInput({
      supports: [{
        ...base.supports[0],
        kind: "roller",
      }],
    }));
    expect(relabelled.supports[0].restraintMask).toEqual(ordered.supports[0].restraintMask);
    expect(relabelled.supports[0].sourceKind).toBe("roller");
    expect(relabelled.supports[0].restraintMask).not.toEqual([false, true, false, false, false, false]);
  });

  it("maps global nodal force and moment components without pre-applying combination factors", () => {
    const plan = createPyNiteFEA321ModelPlan(makeInput());
    expect(plan.loads.filter(load => load.kind === "node-load")).toEqual([
      {
        kind: "node-load", sourceLoadId: "load-node-force", sourceLoadCaseId: "LC-B",
        nodeName: "n1", direction: "FX", magnitude: 10, caseName: "LC-B",
      },
      {
        kind: "node-load", sourceLoadId: "load-node-force", sourceLoadCaseId: "LC-B",
        nodeName: "n1", direction: "FY", magnitude: -20, caseName: "LC-B",
      },
      {
        kind: "node-load", sourceLoadId: "load-node-moment", sourceLoadCaseId: "LC-A",
        nodeName: "n1", direction: "MZ", magnitude: 8, caseName: "LC-A",
      },
    ]);
    expect(plan.loadCombination).toEqual({
      name: PYNITE_FEA_ANALYSIS_COMBINATION,
      factors: { "LC-A": -0.5, "LC-B": 1.5 },
    });
  });

  it("converts normalized member point-load position to physical metres and uses global directions", () => {
    const plan = createPyNiteFEA321ModelPlan(makeInput());
    expect(plan.loads.filter(load => load.kind === "member-point-load")).toEqual([
      {
        kind: "member-point-load", sourceLoadId: "load-member-point", sourceLoadCaseId: "LC-A",
        memberName: "beam-1", direction: "FY", magnitudeN: -100,
        distanceFromStartM: 0.5, caseName: "LC-A",
      },
      {
        kind: "member-point-load", sourceLoadId: "load-member-point", sourceLoadCaseId: "LC-A",
        memberName: "beam-1", direction: "FZ", magnitudeN: 20,
        distanceFromStartM: 0.5, caseName: "LC-A",
      },
    ]);
  });

  it("converts partial linearly varying global distributed loads to physical distances and intensities", () => {
    const plan = createPyNiteFEA321ModelPlan(makeInput());
    expect(plan.loads.filter(load => load.kind === "member-distributed-load")).toEqual([
      {
        kind: "member-distributed-load", sourceLoadId: "load-member-dist", sourceLoadCaseId: "LC-B",
        memberName: "beam-1", direction: "FY", startIntensityNPerM: -10,
        endIntensityNPerM: -20, startDistanceM: 0.5, endDistanceM: 1.5, caseName: "LC-B",
      },
      {
        kind: "member-distributed-load", sourceLoadId: "load-member-dist", sourceLoadCaseId: "LC-B",
        memberName: "beam-1", direction: "FZ", startIntensityNPerM: 0,
        endIntensityNPerM: 5, startDistanceM: 0.5, endDistanceM: 1.5, caseName: "LC-B",
      },
    ]);
  });

  it("maps the standard horizontal-member roll from radians to PyNite degrees", () => {
    const rotation = getPyNiteFEA321MemberRotationDegrees([0, 0, 0], [2, 0, 0], 0.2);
    expect(rotation).toBeCloseTo(0.2 * 180 / Math.PI, 12);
  });

  it("corrects PyNite's different vertical-member fallback by an explicit 90-degree basis offset", () => {
    expect(getPyNiteFEA321MemberRotationDegrees([0, 0, 0], [0, 3, 0], 0)).toBeCloseTo(90, 12);
    expect(getPyNiteFEA321MemberRotationDegrees([0, 0, 0], [0, -3, 0], 0)).toBeCloseTo(90, 12);
  });

  it("reconstructs the canonical rolled local y-axis for horizontal, vertical and near-vertical members", () => {
    const cases: Array<{ start: StructuralFrameVec3; end: StructuralFrameVec3; roll: number }> = [
      { start: [0, 0, 0], end: [2, 0, 1], roll: 0.3 },
      { start: [0, 0, 0], end: [0, 3, 0], roll: -0.2 },
      { start: [0, 0, 0], end: [0, -3, 0], roll: 0.45 },
      { start: [0, 0, 0], end: [0.1, 3, 0.2], roll: 0.15 },
      { start: [4, 2, -1], end: [4.00000001, 5, -1], roll: -0.1 },
      { start: [4, 2, -1], end: [4.0000000001, 5, -1], roll: 0.25 },
    ];
    for (const item of cases) {
      const rotation = getPyNiteFEA321MemberRotationDegrees(item.start, item.end, item.roll) * Math.PI / 180;
      const x = normalize([
        item.end[0] - item.start[0],
        item.end[1] - item.start[1],
        item.end[2] - item.start[2],
      ]);
      const base = pyNiteDefaultAxes(item.start, item.end);
      const reconstructedY = rotateAroundX(x, base.y, rotation);
      const reconstructedZ = rotateAroundX(x, base.z, rotation);
      const expectedY = expectedCanonicalY(item.start, item.end, item.roll);
      const expectedZ = cross(x, expectedY);
      reconstructedY.forEach((component, index) => expect(component).toBeCloseTo(expectedY[index], 8));
      reconstructedZ.forEach((component, index) => expect(component).toBeCloseTo(expectedZ[index], 8));
    }
  });

  it("rejects a zero-length member instead of generating an invalid rotation", () => {
    const input = makeInput({
      nodes: [
        { id: "n0", positionM: [1, 2, 3] },
        { id: "n1", positionM: [1, 2, 3] },
      ],
    });
    expectErrorCode(() => createPyNiteFEA321ModelPlan(input), "PYNITE_ZERO_LENGTH_MEMBER");
  });

  it("rejects a non-SI contract rather than guessing conversion factors", () => {
    const input = makeInput({
      units: { ...STRUCTURAL_FRAME_ADAPTER_UNITS, force: "kN" } as unknown as typeof STRUCTURAL_FRAME_ADAPTER_UNITS,
    });
    expectErrorCode(() => createPyNiteFEA321ModelPlan(input), "PYNITE_INPUT_CONTRACT_UNSUPPORTED");
  });

  it("rejects a changed coordinate/DOF convention instead of silently reinterpreting axes", () => {
    const input = makeInput({
      coordinateConvention: {
        globalX: "plan-x",
        globalY: "elevation",
        globalZ: "plan-z",
        localAxes: "different-convention" as unknown as typeof STRUCTURAL_FRAME_LOCAL_AXIS_CONVENTION,
        nodeDofOrder: STRUCTURAL_FRAME_DOF_ORDER,
      },
    });
    expectErrorCode(() => createPyNiteFEA321ModelPlan(input), "PYNITE_INPUT_CONTRACT_UNSUPPORTED");
  });

  it("rejects duplicate load-case factors rather than overwriting an object key", () => {
    const input = makeInput({
      analysis: {
        kind: "load-combination",
        id: "ULS",
        loadFactors: [
          { loadCaseId: "LC-A", factor: 1 },
          { loadCaseId: "LC-A", factor: 2 },
        ],
      },
    });
    expectErrorCode(() => createPyNiteFEA321ModelPlan(input), "PYNITE_INVALID_LOAD_COMBINATION");
  });

  it("rejects non-finite node coordinates before producing a worker plan", () => {
    const base = makeInput();
    const input = makeInput({
      nodes: base.nodes.map(node => node.id === "n1" ? { ...node, positionM: [Number.POSITIVE_INFINITY, 0, 0] as const } : node),
    });
    expectErrorCode(() => createPyNiteFEA321ModelPlan(input), "PYNITE_INVALID_NODE_COORDINATE");
  });

  it("rejects duplicate node and member identities instead of allowing map overwrites", () => {
    const base = makeInput();
    expectErrorCode(() => createPyNiteFEA321ModelPlan(makeInput({
      nodes: [...base.nodes, { ...base.nodes[0] }],
    })), "PYNITE_DUPLICATE_NODE_ID");
    expectErrorCode(() => createPyNiteFEA321ModelPlan(makeInput({
      members: [base.members[0], { ...base.members[0] }],
    })), "PYNITE_DUPLICATE_MEMBER_ID");
  });

  it("preserves explicit null material and section provenance without inventing labels", () => {
    const member = makeInput().members[0];
    const plan = createPyNiteFEA321ModelPlan(makeInput({
      members: [{
        ...member,
        material: { ...member.material, source: null },
        section: { ...member.section, source: null },
      }],
    }));
    expect(plan.materials[0].source).toBeNull();
    expect(plan.sections[0].source).toBeNull();
  });

  it("rejects reused source connection IDs across member ends", () => {
    const member = makeInput().members[0];
    expectErrorCode(() => createPyNiteFEA321ModelPlan(makeInput({
      members: [{ ...member, endConnectionId: member.startConnectionId }],
    })), "PYNITE_DUPLICATE_CONNECTION_ID");
  });

  it("rejects non-finite or non-positive section properties at the public serializer boundary", () => {
    const member = makeInput().members[0];
    const input = makeInput({
      members: [{ ...member, section: { ...member.section, inertiaYM4: Number.NaN } }],
    });
    expectErrorCode(() => createPyNiteFEA321ModelPlan(input), "PYNITE_INVALID_SECTION");
  });

  it("rejects non-finite optional material strengths instead of serializing invalid values", () => {
    const member = makeInput().members[0];
    const input = makeInput({
      members: [{ ...member, material: { ...member.material, yieldStrengthPa: Number.POSITIVE_INFINITY } }],
    });
    expectErrorCode(() => createPyNiteFEA321ModelPlan(input), "PYNITE_INVALID_MATERIAL");
  });

  it("rejects supports that reference absent nodes or disagree with their canonical DOF list", () => {
    const support = makeInput().supports[0];
    expectErrorCode(() => createPyNiteFEA321ModelPlan(makeInput({
      supports: [{ ...support, nodeId: "missing-node" }],
    })), "PYNITE_SUPPORT_NODE_MISSING");
    expectErrorCode(() => createPyNiteFEA321ModelPlan(makeInput({
      supports: [{ ...support, restrainedDofs: ["ux"] as const }],
    })), "PYNITE_SUPPORT_DOF_MISMATCH");
  });

  it("rejects a second support definition on the same node before PyNite can overwrite it", () => {
    const support = makeInput().supports[0];
    expectErrorCode(() => createPyNiteFEA321ModelPlan(makeInput({
      supports: [support, { ...support, id: "support-2" }],
    })), "PYNITE_DUPLICATE_SUPPORT_NODE");
  });

  it("rejects nodal loads whose target node is absent from the model plan", () => {
    const input = makeInput({
      loads: makeInput().loads.map(load => load.kind === "node-force"
        ? { ...load, targetNodeId: "missing-node" }
        : load),
    });
    expectErrorCode(() => createPyNiteFEA321ModelPlan(input), "PYNITE_LOAD_TARGET_MISSING");
  });

  it("rejects loads outside the selected combination and stale factor provenance", () => {
    const base = makeInput();
    const outsideSelection = makeInput({
      loads: base.loads.map(load => load.sourceLoadId === "load-node-force"
        ? { ...load, sourceLoadCaseId: "LC-NOT-SELECTED" }
        : load),
    });
    expectErrorCode(() => createPyNiteFEA321ModelPlan(outsideSelection), "PYNITE_LOAD_CASE_NOT_SELECTED");

    const staleFactor = makeInput({
      loads: base.loads.map(load => load.kind === "node-force"
        ? { ...load, factorApplied: 2 }
        : load),
    });
    expectErrorCode(() => createPyNiteFEA321ModelPlan(staleFactor), "PYNITE_LOAD_FACTOR_MISMATCH");
  });

  it("rejects inconsistent applied nodal components rather than exporting source loads with a different factor", () => {
    const input = makeInput({
      loads: makeInput().loads.map(load => load.kind === "node-force"
        ? { ...load, appliedForceN: [999, -30, 0] as const }
        : load),
    });
    expectErrorCode(() => createPyNiteFEA321ModelPlan(input), "PYNITE_LOAD_FACTOR_MISMATCH");
  });

  it("rejects member point-load positions and distributed intervals outside the supported physical span", () => {
    const base = makeInput();
    const pointOutside = makeInput({
      loads: base.loads.map(load => load.kind === "member-point-force"
        ? { ...load, positionRatio: 1.01 }
        : load),
    });
    expectErrorCode(() => createPyNiteFEA321ModelPlan(pointOutside), "PYNITE_INVALID_MEMBER_LOAD_POSITION");

    const invalidInterval = makeInput({
      loads: base.loads.map(load => load.kind === "member-distributed-force"
        ? { ...load, startRatio: 0.75, endRatio: 0.75 }
        : load),
    });
    expectErrorCode(() => createPyNiteFEA321ModelPlan(invalidInterval), "PYNITE_INVALID_MEMBER_LOAD_INTERVAL");
  });

  it("rejects orphan nodes instead of emitting an unconnected external degree of freedom", () => {
    const base = makeInput();
    expectErrorCode(() => createPyNiteFEA321ModelPlan(makeInput({
      nodes: [...base.nodes, { id: "orphan", positionM: [10, 0, 0] as const }],
    })), "PYNITE_ISOLATED_NODE");
  });


  it("requires a load-case selection to contain exactly its own case at factor one", () => {
    const input = makeInput({
      analysis: {
        kind: "load-case",
        id: "LC-A",
        loadFactors: [{ loadCaseId: "LC-B", factor: 1.5 }],
      },
    });
    expectErrorCode(() => createPyNiteFEA321ModelPlan(input), "PYNITE_INVALID_LOAD_CASE_SELECTION");
  });


  it("converts canonical mass density to PyNite's SI weight-density rho", () => {
    const material = createPyNiteFEA321ModelPlan(makeInput()).materials[0];
    expect(material.densityKgPerM3).toBe(7850);
    expect(material.rhoNPerM3).toBeCloseTo(7850 * 9.80665, 10);
    expect(PYNITE_SI_STANDARD_GRAVITY_M_PER_S2).toBe(9.80665);
  });

  it("rejects malformed root containers with a stable adapter error instead of leaking TypeError", () => {
    const base = makeInput();
    expectErrorCode(() => createPyNiteFEA321ModelPlan({
      ...base, units: undefined,
    } as unknown as StructuralFrameAdapterInput), "PYNITE_INPUT_SHAPE_INVALID");
    expectErrorCode(() => createPyNiteFEA321ModelPlan({
      ...base, coordinateConvention: undefined,
    } as unknown as StructuralFrameAdapterInput), "PYNITE_INPUT_SHAPE_INVALID");
    expectErrorCode(() => createPyNiteFEA321ModelPlan({
      ...base, nodes: undefined,
    } as unknown as StructuralFrameAdapterInput), "PYNITE_INPUT_SHAPE_INVALID");
    expectErrorCode(() => createPyNiteFEA321ModelPlan({
      ...base, analysis: undefined,
    } as unknown as StructuralFrameAdapterInput), "PYNITE_INPUT_SHAPE_INVALID");
  });

  it("requires all three explicit rotational release flags at both member ends", () => {
    const member = makeInput().members[0];
    expectErrorCode(() => createPyNiteFEA321ModelPlan(makeInput({
      members: [{
        ...member,
        startReleases: { rx: true, ry: false } as unknown as typeof member.startReleases,
      }],
    })), "PYNITE_INVALID_MEMBER_RELEASE");
  });

  it("rejects semi-rigid or unknown connection types before serializing a pinned end", () => {
    const member = makeInput().members[0];
    expectErrorCode(() => createPyNiteFEA321ModelPlan(makeInput({
      members: [{
        ...member,
        startConnectionType: "semi-rigid" as unknown as typeof member.startConnectionType,
      }],
    })), "PYNITE_INVALID_CONNECTION_TYPE");
  });

  it("rejects missing material and section objects with stable adapter errors", () => {
    const member = makeInput().members[0];
    expectErrorCode(() => createPyNiteFEA321ModelPlan(makeInput({
      members: [{ ...member, material: null as unknown as typeof member.material }],
    })), "PYNITE_INVALID_MATERIAL");
    expectErrorCode(() => createPyNiteFEA321ModelPlan(makeInput({
      members: [{ ...member, section: null as unknown as typeof member.section }],
    })), "PYNITE_INVALID_SECTION");
  });

  it("rejects malformed support, load and node records before property access", () => {
    expectErrorCode(() => createPyNiteFEA321ModelPlan(makeInput({
      supports: [{
        ...makeInput().supports[0],
        restraintMask: null as unknown as StructuralFrameAdapterInput["supports"][number]["restraintMask"],
      }],
    })), "PYNITE_INVALID_SUPPORT_MASK");
    expectErrorCode(() => createPyNiteFEA321ModelPlan(makeInput({
      loads: [null as unknown as StructuralFrameAdapterInput["loads"][number]],
    })), "PYNITE_INVALID_LOAD");
    expectErrorCode(() => createPyNiteFEA321ModelPlan(makeInput({
      nodes: [null as unknown as StructuralFrameAdapterInput["nodes"][number]],
    })), "PYNITE_INVALID_NODE");
  });

  it("requires the exact six-entry canonical DOF order and rejects an empty array", () => {
    const base = makeInput();
    expectErrorCode(() => createPyNiteFEA321ModelPlan({
      ...base,
      coordinateConvention: {
        ...base.coordinateConvention,
        nodeDofOrder: [] as unknown as typeof base.coordinateConvention.nodeDofOrder,
      },
    }), "PYNITE_INPUT_CONTRACT_UNSUPPORTED");
  });

});
