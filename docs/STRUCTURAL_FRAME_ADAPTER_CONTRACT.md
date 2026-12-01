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


## PyNiteFEA 3.2.1 input-plan implementation (2026-11-16)

A separate engine-specific serializer now maps contract v1 to a deterministic PyNiteFEA 3.2.1 model-construction plan. See [PYNITE_FEA_3_2_1_INPUT_MAPPING.md](./PYNITE_FEA_3_2_1_INPUT_MAPPING.md). The plan records the immutable source revision `cfd2cd75f4c8d7141f5cdff250d1362e67668393`, MIT licence and explicit `execution: not-executed` status. It is not a solver implementation and has no artifact SHA because no executable artifact has been built or invoked.

The mapping covers SI material/section values, isotropic (G=E/[2(1+\nu)]), six global support DOFs, all six rotational end-release flags, global nodal/member load directions, physical member-load distances and one-time load-combination factor application. It also calculates a geometry-specific PyNite member rotation to reconcile the pinned source's default local-axis basis—including its vertical/near-vertical fallback—with the canonical local-axis/roll convention.

Focused tests reconstruct the pinned PyNite basis after the generated rotation and check horizontal, diagonal, upward/downward vertical and near-vertical members. Tests cover force/moment loads, partial varying distributed loads, release/support order, units and deterministic sorting. They do not execute PyNite or validate its numerical output. The independent Python worker, complete hash-pinned environment, result recovery, independent residual calculations and cross-solver benchmarks remain outstanding.


## External-engine serializer preflight boundary (2026-11-17)

The PyNite 3.2.1 model-plan serializer performs its own strict runtime validation, even when called with a directly constructed engine-neutral contract. It verifies unique stable identities, connected node/member references, finite coordinates and SI material/section properties, support-node/DOF consistency, selected load-case membership, load-factor provenance and member-load interval bounds. It rejects malformed references rather than allowing a Python worker/API call to fail later or silently overwrite an existing node/support/load definition.

The serializer also verifies that each redundant applied load vector equals its source vector multiplied by the selected factor. The actual PyNite plan continues to carry unscaled source loads and applies the factors once through the load combination.

These are input-integrity checks only. They do not execute PyNite, estimate conditioning, prove stability or establish response equivalence.


## PyNite SI material density mapping (2026-11-17)

The canonical model density is mass density in kg/m^3. The pinned PyNiteFEA source uses Material.rho as weight density in its self-weight path (rho*A -> force per member length) and divides rho*L*A by gravity in its consistent-mass path. The engine-specific model plan therefore retains densityKgPerM3 and emits rhoNPerM3 = densityKgPerM3 * 9.80665 for the PyNite rho argument. A future modal worker must use gravity=9.80665 m/s^2. The current linear-static plan does not generate self-weight loads automatically. This avoids a silent factor-of-g conversion and prevents implicit self-weight duplication.

## Numerical conditioning diagnostic — scale-safe diagonal equilibration (2026-11-24)

The experimental in-repository dense frame solver estimates the induced 1-norm condition number of its diagonally equilibrated reduced stiffness matrix. For positive diagonal entries, the scaling denominator is now formed as `sqrt(Kii) * sqrt(Kjj)` rather than `sqrt(Kii * Kjj)`. Taking square roots before multiplication avoids overflow/underflow in the intermediate diagonal product when the original entries are finite, while preserving the same mathematical diagonal scaling.

The estimator also fails closed to positive infinity if a diagonal root or any equilibrated matrix entry is non-finite. A regression uses a symmetric 2×2 matrix scaled by both 1e200 and 1e-200; its equilibrated matrix is `[[1, 1/8], [1/8, 1]]` and its exact induced 1-norm condition number is 9/7 in both cases.

This is a floating-point conditioning diagnostic for the experimental solver, not a proof of stability, a substitute for independent solver comparison, or an engineering acceptance criterion. Singular/mechanism detection, benchmark execution, member capacity/serviceability, second-order effects and qualified engineering review remain separate gates. No dependency or solver candidate decision changed in this increment.


## Reduced-stiffness positive-definiteness preflight (2026-11-25)

Before the in-repository dense LU solve, the free-DOF stiffness matrix is checked after symmetric diagonal equilibration. The check:

- rejects non-square/non-finite matrices, negative stiffness diagonals, and zero diagonals (the latter are classified as a mechanism);
- verifies matrix symmetry to a scale-aware floating-point tolerance;
- performs a Cholesky factorization on the dimensionless equilibrated matrix;
- rejects materially negative pivots as NON_POSITIVE_DEFINITE_STIFFNESS;
- rejects zero or pivots at/below the configured relative pivot tolerance as SINGULAR_OR_MECHANISM;
- reports the minimum dimensionless Cholesky pivot and maximum relative equilibrated symmetry residual in numerical diagnostics.

The Cholesky pivot threshold reuses relativePivotTolerance (default 1e-12). Since diagonal equilibration makes the original diagonal entries unity, these pivots are dimensionless and do not depend on force/length unit scale. The check is a conservative numerical preflight, not an eigenvalue proof, a buckling check or a structural-stability certificate. The existing LU solve and equilibrium calculations still run only after the preflight succeeds.

Focused fixtures cover a positive-definite matrix, an indefinite matrix, a singular/near-mechanism matrix, an asymmetric matrix and the same positive-definite matrix at 1e200 and 1e-200 stiffness scales. They are authored but remain unexecuted while GitHub Actions cannot allocate a runner.


## Empty reduced systems and honest numerical diagnostics (2026-11-26)

A model may have zero free degrees of freedom after authored support restraints are applied. In that case the reduced stiffness matrix is empty: no LU elimination, Cholesky factorization, or condition estimate has been performed. The previous numeric sentinel values of `1` for minimum pivots and condition estimate were not measured results and could be mistaken for a well-conditioned factorization.

The solver now reports `reducedSystemFactorizationStatus = "not-applicable-no-free-dofs"` and emits `null` for the minimum LU pivot, minimum equilibrated Cholesky pivot, maximum symmetry residual, and equilibrated condition estimate. The method fields explicitly say the corresponding operation was not performed. For non-empty reduced systems, existing finite numerical metrics remain unchanged. A zero-free-DOF model may still have authored support reactions recovered from the constrained residual; this diagnostic change does not classify it as structurally adequate or safe.

The deterministic analysis CSV now includes the factorization status, Cholesky pivot, equilibrated symmetry residual, and definiteness-check method. Null numeric metrics are emitted as empty cells, not zero or a fabricated unit value. Tests cover both a fully restrained two-node frame and the exported metadata alignment.

These are truthful reporting semantics for an empty algebraic system. They do not replace independent solver benchmarks, internal-mechanism assessment for non-empty systems, professional review, or any design/code check.


## Symmetric diagonal equilibration for the actual reduced-system solve (2026-11-27)

The in-repository solver now performs its dense LU solve on the same symmetrically diagonally equilibrated reduced stiffness matrix used by the Cholesky preflight and condition estimate. Let D = diag(sqrt(Kii)), A = D^-1 K D^-1, and g = D^-1 f. The solver computes A y = g with scaled partial-pivot LU, then recovers the physical displacement vector as u = D^-1 y. Reactions and member actions continue to be recovered from the original unscaled global stiffness/load model and the recovered SI displacements.

This avoids asking the LU factorization to operate on the raw reduced matrix when translational and rotational DOFs or member stiffness scales differ substantially. The solve boundary rejects non-finite or dimensionally misaligned reduced systems, non-positive scaling diagonals, non-finite equilibrated loads, and non-finite recovered displacements with deterministic errors. It does not regularize, perturb or silently repair a matrix.

The reducedSystemSolveMethod diagnostic records symmetric-diagonal-equilibration+scaled-partial-pivot-lu for a non-empty solve and not-applicable-no-free-dofs when no solve is performed. minimumScaledPivot now explicitly describes the elimination pivot on the equilibrated reduced matrix; it remains a screening metric, not a condition number or stability certificate. The CSV includes the method so exported results retain the numerical path used.

A focused cantilever regression scales both elastic modulus and applied point load together by 1e140 and 1e-140; the expected physical displacement is unchanged. Additional failure fixtures require deterministic rejection when a finite load overflows during equilibration or when the recovered physical displacement overflows. These tests are authored but not executed because the latest Actions run failed before any runner step. No external dependency or solver candidate changed. PyNite remains a separate pinned MIT reference worker whose real-engine benchmark execution is still outstanding. This numerical scaling change does not establish structural adequacy, member capacity/serviceability, code compliance or construction safety; qualified structural-engineer review remains mandatory.


## Underflow-safe equilibrated load and displacement mapping (2026-11-28)

Symmetric diagonal equilibration can overflow (already rejected) but can also underflow a non-zero finite value to exact zero. That is a different failure: the transformed system would no longer contain the authored reduced load, or the recovered physical displacement would silently lose a non-zero solver response. A small absolute equilibrium tolerance must not make such a lost response look acceptable.

The in-repository solver now rejects both transformations explicitly:

- UNDERFLOW_EQUILIBRATED_LOAD: a non-zero reduced SI load becomes exactly zero while forming g = D^-1 f.
- UNDERFLOW_RECOVERED_DISPLACEMENT: a non-zero equilibrated solution component becomes exactly zero while recovering u = D^-1 y.

The errors include the affected reduced DOF index and the source/scaling values. Exact zero input loads and exact zero solved components remain valid. This is a representability guard, not a minimum meaningful engineering load/displacement threshold; it does not impose a design tolerance or imply structural adequacy.

Two beam-model regressions use finite, model-valid material/load values to exercise each conversion. They are authored but must be executed by Vitest/CI before the change is considered verified.


## Finite-result guards at the global assembly boundary (2026-11-29)

Finite model inputs and finite per-member values do not guarantee that their transformed or accumulated global contributions remain representable in IEEE-754 binary64 arithmetic. The in-repository experimental frame solver therefore checks every assembled global stiffness entry and global load component for finiteness **before support reduction**. This ordering is intentional: a fully restrained model has no reduced system and must not bypass the assembly checks.

After solving, the solver also rejects a non-finite global (K u-f) residual before reactions are mapped, and rejects non-finite force/moment resultants before constructing the public equilibrium record. Stable error codes are:

- `NON_FINITE_GLOBAL_STIFFNESS`: an assembled stiffness entry is not finite;
- `NON_FINITE_GLOBAL_LOAD`: an accumulated global load component is not finite;
- `NON_FINITE_GLOBAL_RESIDUAL`: the global displacement residual cannot be represented finitely;
- `NON_FINITE_GLOBAL_EQUILIBRIUM_RESULTANT`: global force or moment summation is non-finite.

These guards do not clip, rescale, regularize or silently discard model values. They prevent a result containing NaN/Infinity reactions or equilibrium residuals from being returned. The checks are numerical integrity guards, not stability, strength, serviceability or code checks.

Two focused regressions exercise (1) overflow caused by adding individually finite stiffness contributions at a shared node while all DOFs are restrained, and (2) overflow caused by accumulating individually finite nodal loads. Both tests are authored but remain unexecuted until a working test runner is available.

## Finite load magnitudes and numerical underflow

Structural model validation distinguishes an exactly zero load vector from a finite, non-zero load regardless of magnitude. It must not reuse the geometric tolerance (currently 1e-9) as an absolute force, moment or line-load threshold: those quantities have different SI dimensions, and such a threshold incorrectly discards small but authored loads before the solver's numerical diagnostics can inspect them.

All load components are first required to be finite. A load is non-zero when at least one component is exactly different from zero. Finite values that later underflow during stiffness equilibration or physical displacement recovery are rejected by the solver's explicit underflow errors; they are not silently replaced by zero. Exact zero vectors remain invalid as authored loads.

This policy preserves scale invariance of model validation and leaves representability decisions to the numerical solve boundary. It does not imply that arbitrarily small loads are physically meaningful or that an analysis result is suitable for design.
