# Structural frame solver adapter contract v1

**Status (2026-11-15):** engine-neutral adapter boundary implemented and covered by contract tests. No external solver implementation is approved or wired into the product. The in-repository TypeScript frame solver remains experimental.

## Purpose and boundary

`src/domain/structural-frame-adapter-contract.ts` defines a versioned boundary between the canonical Spatial Home Studio structural model and a future independently selected 3D linear-frame engine. It is not a solver and does not generate structural results. Its purpose is to make unsupported model features visible before an engine is called and to reject malformed or untraceable engine responses.

The adapter is asynchronous so a future implementation can run a browser worker/WASM engine or an isolated CI process without changing the canonical model contract. Candidate selection remains explicit at the call site; no default engine is silently selected.

## Canonical input mapping

Contract version: `1`.

### Coordinates, DOFs and units

- Global X = plan X; global Y = elevation; global Z = plan Z.
- Node position is serialized as `[x, elevation, z]`, all in metres.
- Six global node DOFs, in exact order: `ux, uy, uz, rx, ry, rz`.
- Translations are metres; rotations are radians.
- Force = N; moment = N·m; member line-load intensity = N/m.
- Elastic modulus and optional material strengths = Pa; density = kg/m³.
- Section area = m²; both second moments and torsional constant = m⁴.
- The canonical model is already SI. The boundary declares these units explicitly; any engine-specific conversion must occur inside the candidate adapter and its response must be converted back to SI before result mapping.

### Nodes, members, material and section properties

- Nodes and frame members are sorted by stable lexical ID before serialization.
- The adapter includes beams and columns only, with explicit start/end node IDs and both connection IDs/types.
- Member local +X runs from the start node to the end node.
- The right-handed local y-axis is the projection of global +Y onto the plane normal to local +X; global +Z is the deterministic reference fallback when the member is nearly vertical (`abs(dot(x, globalY)) > 0.99)).
- User local-axis roll is retained in radians about local +X. The candidate must return axes normalized to this exact convention.
- Material E, Poisson ratio, density, optional strengths and source are preserved. Section A, Iy, Iz, J and source are preserved. No geometric width/depth is substituted for engineering properties.

### Connections and releases

- Start/base and end/top connection records remain distinct; the adapter does not collapse different end conditions into one member-wide connection type.
- All three local rotational release flags are preserved independently at both ends: `rx` (torsion), `ry` and `rz` (flexure).
- An absent release object is normalized to all three flags false, matching the canonical model's fully restrained default.
- Semi-rigid joints are rejected because no rotational spring stiffness is present in the current model contract. They are not approximated as rigid or pinned.
- Foundations and foundation connections are rejected by this frame-only contract. They are not silently omitted from an external frame request.

### Supports and loads

- Every support carries the six-boolean restraint mask in canonical DOF order, plus its explicit restrained-DOF names and support kind.
- Nodal point forces (N), nodal moments (N·m), member point forces (N) with normalized position, and member distributed-force intensities (N/m) with normalized start/end intervals are represented as distinct discriminated load records.
- Distributed loads preserve both start and end intensities. Omitted end intensity is normalized to the start intensity. Partial-span ratios are retained.
- Load cases and authored load combinations are resolved deterministically. Factors and loads are sorted by stable IDs. Both source components and factor-scaled applied components are retained, with source load-case ID, source load ID and applied factor.
- Combination factors are applied by linear superposition exactly as authored. No jurisdictional load factors, combinations or envelopes are generated.

## Capability gate

`findStructuralFrameAdapterIncompatibilities` compares the complete input against a candidate's declared capabilities before execution. It checks:

- all six node DOFs and all six support restraint DOFs;
- beam/column member kinds and pinned end connections;
- each torsion/flexure release independently;
- local-axis roll;
- nodal forces/moments;
- member point forces, distributed forces, partial intervals and linearly varying intensities;
- support reactions, member-end actions and canonical local-axis result availability.

A mismatch throws `ADAPTER_CAPABILITY_MISMATCH` before the candidate's `solve` method is called. The adapter must not silently drop an unsupported field or approximate a release/load.

## Result mapping and fail-closed checks

A candidate response must provide stable node/member IDs in the exact canonical input order, SI values, and a complete provenance record:

- solver ID and version;
- immutable 40- or 64-hex Git source revision;
- SPDX license expression;
- SHA-256 of the exact executable artifact used.

The mapper rejects missing/reordered result IDs, wrong units, wrong result counts, non-finite vectors, non-orthonormal or left-handed axes, axes that do not match the member start-to-end direction and user roll, non-zero actions at explicitly released rotational DOFs, and residual magnitudes inconsistent with their component vectors.

The mapper also verifies the reported free-DOF count against the canonical six-DOF support masks. It recomputes per-member, aggregate member-action and overall equilibrium pass/fail flags from the returned residuals and explicitly returned SI tolerances; it does not trust candidate-supplied boolean pass flags.

A mapped result is always labelled `experimental-unverified` and `not-certified`. A valid mapping or passing equilibrium threshold is not a stability, strength, serviceability or safety certificate. Qualified structural-engineer review and jurisdiction-specific design checks remain mandatory.

## Deterministic failure surface

The boundary uses stable error codes including:

- `INVALID_STRUCTURAL_MODEL`, `NO_STRUCTURAL_NODES`, `NO_FRAME_MEMBERS`, `ISOLATED_NODES`;
- `FOUNDATION_ELEMENTS_UNSUPPORTED`, `FOUNDATION_CONNECTION_UNSUPPORTED`, `SEMI_RIGID_UNSUPPORTED`;
- `INCOMPLETE_MEMBER_TOPOLOGY`, `MATERIAL_AND_SECTION_REQUIRED`, `MATERIAL_OR_SECTION_MISSING`;
- `LOAD_CASE_NOT_FOUND`, `LOAD_COMBINATION_NOT_FOUND`, `LOAD_FACTOR_OVERFLOW`;
- `ADAPTER_CAPABILITY_MISMATCH`, `ADAPTER_EXECUTION_FAILED`;
- `INCOMPLETE_SOLVER_PROVENANCE`, `ADAPTER_RESULT_UNITS_MISMATCH`, `ADAPTER_RESULT_COUNT_MISMATCH`, `ADAPTER_NODE_ORDER_MISMATCH`, `ADAPTER_MEMBER_ORDER_MISMATCH`;
- `INVALID_ADAPTER_RESULT_VECTOR`, `INVALID_ADAPTER_LOCAL_AXES`, `ADAPTER_LOCAL_AXIS_CONVENTION_MISMATCH`, `RELEASED_END_ACTION_NONZERO`;
- `INVALID_ADAPTER_EQUILIBRIUM`, `ADAPTER_FREE_DOF_COUNT_MISMATCH`, `INVALID_ADAPTER_NUMERICAL_DIAGNOSTICS`.

Candidate execution failures are wrapped in `ADAPTER_EXECUTION_FAILED`; no zero-valued or fabricated response is returned.

## Candidate disposition at this revision

### Awatif

The current upstream root and `components/package.json` manifests both declare 3.4.0, MIT and Node >=22. The components workspace exports TypeScript source and explicitly has no standalone package build; the root WASM build command still embeds a developer-specific absolute Eigen include path. Current source uses MathJS sparse LU for its TypeScript path and an Eigen/Emscripten WASM path. The reviewed API accepts nodal load vectors, returns positions/internal-force maps, and requires separate reaction recovery. Its release mapping exposes four flexural rotations (My/Mz at both ends), not the complete six rx/ry/rz release flags in this model. It does not directly accept this project's member point/distributed load records or user roll.

The product currently uses Vite 7 and Three.js 0.179.x, while Awatif main declares Vite 8 and Three.js 0.183.x. Its components package is not independently built/published from the reviewed workspace, and its dependency ranges include wildcards. The candidate therefore fails the current capability/provenance gate. No package, Git dependency, vendored source or WASM binary was added.

Primary source files:
- https://github.com/madil4/awatif/blob/main/package.json
- https://github.com/madil4/awatif/blob/main/components/package.json
- https://github.com/madil4/awatif/blob/main/components/analysis/l-solver/getPositionsAndForces.ts
- https://github.com/madil4/awatif/blob/main/components/analysis/l-solver/helpers/getLocalStiffnessMatrix.ts

### PyNiteFEA

PyNiteFEA 3.2.1 is MIT-licensed and requires Python >=3.11. Its source manifest declares NumPy >=2.4.0 and SciPy, so it is suitable for an isolated CI reference process, not the browser bundle. PyPI reports wheel SHA-256 `4b00443e29ca7bcc747676fc3fcc680888a610c809c29828154b20dd1b7d180f`, but explicitly reports no provenance attestation for the wheel or source distribution. A digest pins bytes; it does not prove the publisher/source-build relationship. The source/artifact provenance and parity of axes, signs, releases, load conversion and member-action recovery remain unresolved. It is not integrated.

Primary sources:
- https://github.com/JWock82/Pynite/blob/main/pyproject.toml
- https://github.com/JWock82/Pynite/blob/main/LICENSE
- https://pypi.org/project/PyNiteFEA/3.2.1/

### Dependency reproducibility blocker

The inspected application branch has no `package-lock.json`, `pnpm-lock.yaml`, `yarn.lock`, `bun.lock` or `.nvmrc`. CI runs Node 22 and `npm install`. No package was added and no lockfile was fabricated. A committed lockfile and pinned CI install should be a separate controlled dependency-reproducibility change after the current branch's actual dependency tree can be generated and audited.

## Verification scope and remaining work

The focused Vitest suite exercises the adapter boundary with deterministic test doubles. It verifies canonical SI mapping, all six DOFs, supports, both-end rx/ry/rz releases, load-case/combination scaling, nodal/member load conversions, capability rejection, foundation/semi-rigid rejection, stable ID mapping, local-axis roll, released-action checks, result provenance, residual consistency and recomputed equilibrium flags.

These tests do not call Awatif, PyNiteFEA or another production solver. They do not establish numerical parity or independently validate the in-repository frame formulation. A real candidate adapter, immutable artifact/source verification, independent axial/beam/portal/multi-storey parity, worker/browser testing and qualified engineering review remain release blockers.



## PyNiteFEA source/API review refinement (2026-11-15)

The immutable PyNiteFEA 3.2.1 Git tag resolves to commit `cfd2cd75f4c8d7141f5cdff250d1362e67668393`; its tagged manifest and LICENSE declare version 3.2.1, Python >=3.11 and MIT. The tagged API exposes all six global support restraints, 12 per-member end-release flags including torsion, member rotation in degrees, global/local nodal/member point loads, linearly varying partial-span member loads, load combinations, and first-order linear analysis with optional stability/statics checks. This makes it a technically plausible CI-only reference engine.

Required adapter conversions still needing tests:

- canonical roll radians -> PyNite member rotation degrees;
- canonical global XYZ vector components -> separate `FX/FY/FZ` or nodal load channels, preserving sign and units;
- normalized member position/interval -> physical member distance in metres;
- canonical rx/ry/rz end releases -> PyNite Rxi/Ryi/Rzi and Rxj/Ryj/Rzj, leaving all translational release flags false;
- PyNite local-axis and section-force sign conventions -> this contract's exact canonical rolled axes and local end-action convention. In particular, PyNite's vertical-member fallback differs from the canonical global-Y projection fallback.

PyPI's 3.2.1 wheel/sdist still report no provenance attestation. The safe next approach is to fetch/build from the immutable Git commit in a separate CI-only environment and pin Python, build tooling and every runtime dependency, rather than trusting the PyPI wheel. This contract PR does not yet implement that harness or claim parity.



## Repository CI verification (2026-11-15)

GitHub Actions run [43722204057](https://github.com/codeforgeacademy28/spatial-home-studio/actions/runs/43722204057), commit `8560f47c3a983afc8ee6969e5c805153c91fe2dc`, completed successfully:

- dependency installation and npm audit: 0 vulnerabilities;
- high/critical dependency gate: passed;
- TypeScript typecheck: passed;
- Vitest: 47 test files / 377 tests passed;
- production build: passed, 2,181 modules transformed in 8.95 s.

The initial run on the preceding commit exposed one strict equality assertion for IEEE negative zero in a scaled load vector (376/377 passed). The mapper now canonicalizes `-0` to `0` at the SI load boundary; the subsequent run above passed. This is adapter-contract test coverage only. It does not run a production external solver, establish cross-solver parity, or certify structural safety. Browser/device acceptance remains outstanding.


## PyNiteFEA engine-specific input-plan implementation

The versioned engine-neutral contract is now serialized into a deterministic PyNiteFEA 3.2.1 model plan. The serializer records the immutable upstream source commit and MIT licence, converts isotropic material properties, maps supports/releases and global load components, converts normalized member-load locations to physical metres, applies load-combination factors once, and derives PyNite member rotation from its pinned geometry-dependent local-axis fallback.

This is a TypeScript plan only. It does not import, install or execute PyNite and does not produce solver results. The plan's execution field is explicitly `not-executed`. See `docs/PYNITE_FEA_3_2_1_INPUT_MAPPING.md` for exact mapping, authored tests and remaining worker/result-parity blockers.


## PyNite preflight hardening

The engine-specific serializer now treats the model-plan input as untrusted runtime data, not merely a TypeScript-typed object. It validates unique IDs, node/member/support/load references, connected-node membership, finite SI material/section values, support masks and restrained-DOF lists, selected load cases/factors, source/applied load consistency and member-load interval bounds. Malformed root containers, node entries, release flags and support/load records fail with stable adapter errors.

Canonical mass density remains kg/m³; PyNite's `rho` field is emitted as weight density N/m³ using 9.80665 m/s², based on the pinned source's self-weight and consistent-mass semantics. A 3D pinned connection maps to all three local rotational releases (rx/ry/rz); explicit partial releases on rigid ends remain supported. Semi-rigid/unknown connections are rejected.

The focused serializer suite contains 32 authored cases. The latest workflow attempt failed before any steps were exposed, so these cases are not claimed as passing. No Python worker, PyNite execution or numerical parity is implemented.


## PyNite source provenance envelope

The engine-specific model plan now preserves the original analysis selection kind and ID separately from the internal PyNite load-combination name. Each member retains source beam/column kind, authored local-axis roll, both source connection IDs/types and explicit rx/ry/rz flags; effective PyNite release flags remain separate. Material and section source strings are retained for traceability but are not evidence of certification. Duplicate source connection IDs across member ends are rejected.

The PyNite source pin is refreshed to immutable commit `88787712a4b0ff2269d266dbef75612e7f8802a9` (3.2.1, MIT). Its refreshed uv.lock records project version 3.2.1 and shares an identical pyproject blob with the earlier source pin. This is preparation for a separate Python 3.11 worker only; no worker or numerical solve has been executed.

The focused serializer suite has 35 authored cases, but latest GitHub Actions runs failed before exposing any executed steps or logs. These cases remain unverified.


## PyNite support and material provenance

Serialized support records now retain the canonical support ID and semantic kind (fixed, pinned, roller or custom) beside the exact six-DOF restraint mask. A future worker must pass the mask to PyNite; the descriptive kind must not regenerate or override restraints. Input ordering is canonicalized by stable support ID.

Optional compressive and tensile strengths are retained in the audit envelope. The pinned PyNite Material API accepts optional yield strength only, so compressive/tensile values remain metadata and do not perform strength checks. The focused serializer suite now contains 37 authored cases, but remains unverified pending a runner that executes workflow steps.
