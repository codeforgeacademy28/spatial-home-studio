# PyNiteFEA 3.2.1 input mapping

**Status (2026-11-22):** the TypeScript serializer and pinned Python worker require and preserve the exact authored local rx/ry/rz release mask. A generic pinned connection label is semantic provenance only and never expands the mask. Regression cases are authored but not executed. The latest PR #139 CI run [44848677980](https://github.com/codeforgeacademy28/spatial-home-studio/actions/runs/44848677980) and worker run [45030205341](https://github.com/codeforgeacademy28/spatial-home-studio/actions/runs/45030205341) failed before exposing verification steps; the repository owner documented exhausted Actions quota and deferred retries. This worker remains experimental and is not an engineering approval.

## Pinned upstream source and licence

- Project: [JWock82/Pynite](https://github.com/JWock82/Pynite)
- Version: `3.2.1`
- Immutable source revision: `88787712a4b0ff2269d266dbef75612e7f8802a9`
- SPDX licence expression: `MIT`
- Licence file: [LICENSE at the pinned revision](https://github.com/JWock82/Pynite/blob/88787712a4b0ff2269d266dbef75612e7f8802a9/LICENSE)
- API source: [FEModel3D.py](https://github.com/JWock82/Pynite/blob/88787712a4b0ff2269d266dbef75612e7f8802a9/Pynite/FEModel3D.py)
- Element axes and response source: [Member3D.py](https://github.com/JWock82/Pynite/blob/88787712a4b0ff2269d266dbef75612e7f8802a9/Pynite/Member3D.py)
- Node supports, displacements and reactions: [Node3D.py](https://github.com/JWock82/Pynite/blob/88787712a4b0ff2269d266dbef75612e7f8802a9/Pynite/Node3D.py)
- Runtime/dependency manifest: [pyproject.toml](https://github.com/JWock82/Pynite/blob/88787712a4b0ff2269d266dbef75612e7f8802a9/pyproject.toml)

The pinned manifest declares Python `>=3.11`, MIT, NumPy `>=2.4.0`, SciPy, Matplotlib and PrettyTable. PyPI 3.2.1's published artifacts have no provenance attestation. A SHA-256 digest pins bytes but does not prove a source-to-build relationship. The future reference runner must build from the immutable Git commit in an isolated CI environment and pin Python, build tooling and all resolved runtime dependencies. This repository change adds no Python or npm dependency.

### PyNite rho unit correction from implementation source

The canonical application stores mass density in kg/m^3. The pinned PyNite source's FEModel3D.add_member_self_weight computes line load as rho * section.A, and Member3D.consistent_m computes mass using rho * L * A / gravity. Therefore, when using coherent SI units, PyNite's Material.rho field must be supplied as weight density in N/m^3, not copied directly from kg/m^3.

The model plan now retains the canonical densityKgPerM3 and separately derives rhoNPerM3 = densityKgPerM3 * 9.80665, using the exact standard gravity constant exported as PYNITE_SI_STANDARD_GRAVITY_M_PER_S2. A future worker must pass rhoNPerM3 to add_material(..., rho=...). If modal mass is later enabled, its gravity argument must be 9.80665 m/s^2 to recover kg consistently. This current linear-static plan does not automatically call add_member_self_weight and does not add any implicit self-weight load, so explicit authored self-weight must not be duplicated.

Primary source evidence: [FEModel3D.add_member_self_weight at the pinned revision](https://github.com/JWock82/Pynite/blob/88787712a4b0ff2269d266dbef75612e7f8802a9/Pynite/FEModel3D.py) and [Member3D.consistent_m at the pinned revision](https://github.com/JWock82/Pynite/blob/88787712a4b0ff2269d266dbef75612e7f8802a9/Pynite/Member3D.py).

## Implemented model-plan serializer

`src/domain/pynite-fea-3-2-1-model-plan.ts` creates a deterministic, JSON-serializable plan from structural adapter contract v1.

### Units and material properties

The plan uses one consistent SI unit system: coordinates/lengths m, translations m, rotations rad in the canonical contract, forces N, moments N·m, distributed intensities N/m, elastic/shear modulus Pa, density kg/m³, area m² and second moments/torsional constant m⁴. PyNite does not enforce units; consistency is the caller's responsibility.

PyNite's material API accepts (E,G,\nu,\rho). The canonical model stores (E,\nu,\rho_{mass}), so the plan derives isotropic shear modulus and a separate PyNite weight-density value:

\[
G=\frac{E}{2(1+\nu)}
\]

The model plan retains canonical mass density in kg/m^3 and emits rhoNPerM3 = densityKgPerM3 * 9.80665 for PyNite's rho argument. The pinned self-weight implementation uses rho*A as force per length, and its consistent-mass routine divides rho*L*A by gravity; this establishes rho as weight density (N/m^3) in an SI model. This assumes homogeneous isotropic linear elasticity. It does not infer anisotropic timber, masonry or composite behaviour. Yield strength is passed only when supplied. Compression/tension strengths are retained in the engine-neutral input but are not mapped to PyNite's material constructor.

Sections map (A,I_y,I_z,J) directly to `add_section` in SI units.

### Nodes, supports, releases and local axes

- Nodes are added with global `X, Y, Z` coordinates in metres, preserving the canonical plan-X/elevation/plan-Z mapping.
- PyNite's `def_support` order is `DX,DY,DZ,RX,RY,RZ`; the six canonical support-mask booleans are passed in that exact order.
- PyNite's `def_releases` order is `Dxi,Dyi,Dzi,Rxi,Ryi,Rzi,Dxj,Dyj,Dzj,Rxj,Ryj,Rzj`. The serializer leaves all six translational releases false and maps the six explicit canonical rotational release flags exactly. A generic `pinned` connection label is retained only as provenance; it does not infer or expand releases. Each pinned end must author at least one of local `rx/ry/rz`, and the TypeScript serializer plus Python worker independently reject a pinned end with no explicit rotational release. A partial pinned release remains partial in the twelve-flag PyNite call.
- PyNite's `add_member` rotation argument is degrees, while the canonical user roll is radians. A simple radian-to-degree conversion is insufficient for some orientations because PyNite's unrotated local-axis fallback differs from the canonical convention for vertical and near-vertical members.
- `getPyNiteFEA321MemberRotationDegrees` mirrors the pinned `Member3D.T()` unrotated basis branches, including Python `math.isclose`'s default relative tolerance, constructs the canonical rolled target axis, and computes the signed basis offset about local +X. The resulting angle is normalized to ([-180^\circ,180^\circ)). Tests reconstruct the PyNite basis after Rodrigues rotation and compare it with the canonical target for horizontal, upward/downward vertical, diagonal and near-vertical cases.

The vertical/near-vertical conversion is specific to the pinned source implementation. It must be rechecked if the PyNite source revision changes.

### Loads and combinations

Canonical load components are global XYZ. The serializer uses PyNite's uppercase global directions to avoid an unverified local-load sign transformation:

- Nodal forces: `FX/FY/FZ`.
- Nodal moments: `MX/MY/MZ`.
- Member point forces: `FX/FY/FZ`, with normalized member position converted to physical distance (x=rL) in metres.
- Member distributed forces: `FX/FY/FZ`, with normalized partial interval converted to physical `x1/x2` distances and independent start/end intensities in N/m.

The plan preserves unscaled source load values under their original load-case IDs. Authored factors are sent once through a single PyNite `add_load_combo` definition. The serializer deliberately does not send factor-scaled values and then apply factors again. Zero vector components are omitted as individual API calls; non-zero and linearly varying components are preserved.

The analysis plan requests `FEModel3D.analyze_linear(log=False, check_stability=True, check_statics=True, sparse=True)`. PyNite's stability and statics checks are additional engine diagnostics, not a substitute for independent residual calculations.

## Source/API compatibility findings

The exact pinned source provides:

- `add_node`, `add_material`, `add_section`, `add_member`;
- six global support restraints;
- twelve member-end release flags, including torsion;
- member rotation in degrees;
- global nodal forces and moments;
- global or local member point loads and partial linearly varying distributed loads;
- load combinations and first-order `analyze_linear`;
- nodal global displacements/reactions and member local end-force vector access.

The upstream member documentation states that transverse shear deformation is not currently considered. PyNite members are beam-column elements; this serializer does not create a dedicated truss element. A pin-ended member with selected rotational releases is not automatically a tension-only/compression-only truss.

## Verification actually performed

The authored focused Vitest cases cover:

1. Pinned version, source revision, MIT metadata and explicit `execution: not-executed` state.
2. Stable node/member ordering and SI section/material mapping, including (G) derivation.
3. Exact six-DOF support order and both-end rx/ry/rz release mapping.
4. Global nodal force/moment mapping and no double application of combination factors.
5. Member point-load position conversion to metres.
6. Partial, linearly varying distributed-load conversion and global directions.
7. Radians-to-degrees member roll conversion.
8. Upward/downward vertical fallback correction.
9. Reconstruction of canonical local axes for horizontal, vertical, diagonal and near-vertical members.
10. Fail-closed handling of zero-length geometry and non-SI input.

These tests are intended to validate deterministic model mapping only. They do not import or execute PyNite and do not establish numerical response equivalence. They have not yet been confirmed passing by CI or a local test run for the latest PR head.

## Explicit blockers and next steps

- Implement a separate Python reference worker that consumes this plan and constructs the pinned PyNite model.
- Build PyNite from the immutable Git commit and commit a complete, hash-pinned Python environment (including build tooling and transitive dependencies).
- Capture node displacements/reactions and member local end actions with verified signs and canonical local axes.
- Independently calculate global and per-member equilibrium residuals from the original canonical loads; do not reuse PyNite's pass flags as the sole verification.
- Cross-compare axial bar, cantilever, simply supported, partial distributed load, rotated member, release, portal-frame and multi-storey fixtures against the closed-form oracles and existing TypeScript solver.
- Establish condition-estimate semantics. PyNite's stability check is not a condition-number estimate; report condition estimates as unavailable until a defensible method is independently implemented.
- Keep the runner CI-only until its artifact provenance and numerical parity are established. This is not a browser solver.
- Preserve the qualified structural-engineer review gate.

A passing mapping test, PyNite factorization, equilibrium tolerance or closed-form fixture does not establish complete-building structural adequacy, construction safety, certification or local code compliance.


## Additional fail-closed validation

The serializer compares every canonical unit label and the complete global-coordinate/local-axis/DOF convention before building a plan. It rejects duplicate load-case factors instead of allowing an object-key overwrite, and rejects conflicting material or section properties when two members reference the same ID. The plan therefore cannot silently reinterpret a non-SI coordinate frame, lose a duplicate factor or select one of two inconsistent definitions based on input ordering.


## CI and execution status (2026-11-16)

- PR #128 head at the latest documentation review: `0283ec07045b8e04ce85baf3e74bb4e12c6d2f61`.
- GitHub Actions run `43888437035` for earlier commit `257156d3f37f9aff881f23fdefa8f399da261846` completed with conclusion `failure`. A rerun of its failed job also concluded `failure`.
- GitHub's job response exposed no step summaries, and the workflow-job log download returned `BlobNotFound`; the failure stage/cause therefore cannot be established from available logs.
- The later PR head has no associated PR-triggered workflow run or commit status in the inspected response. A local clone/test attempt was blocked because the container could not resolve `github.com`.
- Typecheck, unit-test, production-build and browser acceptance are therefore **not verified for this increment**. Do not infer success from the authored tests or from the preceding PR #126 CI run.


## Strict model-plan preflight (2026-11-17)

The serializer now validates its public input boundary even when a caller constructs StructuralFrameAdapterInput directly rather than obtaining it from createStructuralFrameAdapterInput. This prevents malformed contracts from bypassing the structural-model validator before a future Python worker receives the plan.

Preflight now rejects:
- Empty or duplicate node/member/support/load IDs, non-finite node coordinates and isolated nodes.
- Missing member endpoints, material/section IDs, non-finite or non-positive section properties, invalid isotropic material properties and invalid optional strengths.
- Missing support nodes, duplicate support definitions at one node, invalid restraint masks, unsupported support kinds and disagreement between the six-entry mask and canonical restrained-DOF list.
- Missing nodal/member load targets, load cases not included in the selected combination, duplicate load IDs, stale load-factor provenance and applied/source component disagreement.
- Non-finite load components, member point-load positions outside [0,1], distributed intervals not satisfying 0 <= start < end <= 1, and load-case selections that do not contain exactly their own case at factor 1.

Applied component vectors are checked against source components multiplied by the selected factor using a documented 1e-12 relative-to-unit-scale tolerance. The serializer still exports source components and applies factors once through the PyNite combination; this check only proves the redundant audit fields are internally consistent.

### Verification status

- Added 12 focused negative-path tests for malformed coordinates/identities, section/material properties, support references/DOF mapping, load references/factors, load interval bounds and orphan nodes, plus one positive SI weight-density conversion test.
- Existing 13 mapping and local-axis tests remain in the suite.
- The new tests are authored but **not yet executed successfully**. The preceding PR #128 workflow failed before runner assignment (no steps ran, and job logs were unavailable); the local environment could not resolve GitHub for a clone. A fresh CI run on this PR must pass before these checks are considered verified.
- No Python worker, PyNite execution, external numerical parity, browser acceptance or structural safety determination is added by this increment.


### Latest preflight increment (2026-11-17)

The focused serializer suite now contains 26 cases: 12 new negative-path cases, one SI weight-density conversion case, and 13 earlier mapping/local-axis cases. The latest PR #128 run `43889808428` completed with failure; its single job exposed no steps or downloadable logs. This PR's own checks must complete successfully before the preflight is treated as verified. No local test execution was possible in the current environment because the repository clone could not resolve GitHub.


### SI density mapping verification note (2026-11-17)

A primary-source re-review found that PyNite's rho is used as weight density in its self-weight and consistent-mass routines. The model plan now emits both canonical mass density (kg/m^3) and PyNite rho (N/m^3), converted with 9.80665 m/s^2. The new focused test checks this conversion. This is a mapping test only; no PyNite numerical run has yet been performed.


### Final PR #130 CI attempt (2026-11-17)

The final inspected head is 4344b916be860c2420a443ddb8c78f6929e89429. GitHub Actions run 44104097520 completed with failure, but the verify job exposed no steps and the log download returned BlobNotFound. A previous run 44103252639 and a failed-job rerun also failed without exposing any steps or logs. The CI result is therefore unverified at source level: no checkout, install, typecheck, tests or build was observed. Do not mark the 26 serializer tests as passing. The next run needs a functioning GitHub-hosted runner or another reproducible execution environment.


## Runtime-shape and material-output correction (2026-11-18)

A line-by-line review of the committed serializer found that the SI weight-density value was calculated during preflight but was not recalculated in the separate output-material mapping scope. The material mapper now computes `rhoNPerM3 = densityKgPerM3 × 9.80665` locally and includes it in finite/positive validation before serializing. The existing density regression exercises this output field; this correction also removes the undefined identifier that would otherwise fail TypeScript compilation.

The public serializer now rejects malformed root containers, missing material/section objects, incomplete rotational-release records, malformed support arrays and unsupported/non-object load records with stable `StructuralFrameAdapterError` codes. These guards are specifically for runtime callers that deserialize or construct input outside TypeScript's static guarantees.

Verification status: four additional runtime-shape test cases (nine assertions) have been authored. The previous PR #130 workflow run failed before exposing any executed step; therefore the existing 26 cases and these new assertions remain **unverified** until a runner completes typecheck, tests and build. No PyNite execution or numerical parity is claimed.


### Exact runtime container and DOF-order correction (2026-11-18)

The follow-up guard now also rejects non-object node entries, requires the units object to contain exactly the canonical unit keys, and requires the DOF-order array to contain exactly all six canonical entries. This closes a vacuous-`every()` case where an empty DOF array would otherwise pass an element-by-element equality check.

Two further regression assertions cover a null node entry and an empty DOF order. The focused serializer suite now contains 31 test cases. All remain unverified pending a GitHub Actions run with actual executed steps.


### Pinned-connection to member-release semantics (2026-11-18)

A review of the engine-neutral contract exposed that the serializer carried `startConnectionType`/`endConnectionType` but previously emitted only the separate explicit release booleans. A member end marked `pinned` with no explicit release flags could therefore have been serialized as rigid. The serializer now maps a 3D pinned end to all three local rotational releases (rx, ry, rz); explicit partial releases on rigid ends remain supported. This contract defines a pin as releasing torsion and both flexural rotations. Semi-rigid and unknown connection types are rejected, and stable connection IDs are required.

Regression coverage now verifies a pinned end with all explicit release flags false still produces three rotational releases, preserves partial releases on a rigid end, and rejects semi-rigid input. This is an input-mapping test only; actual PyNite numerical behaviour remains unexecuted and unverified.


### Final connection-mapping and test-count reconciliation (2026-11-18)

The pinned-end mapping correction is included in the serializer: `pinned` means all three local rotational DOFs (rx/ry/rz) are released; explicit partial releases remain available on rigid ends. The preflight rejects semi-rigid/unknown connection types and requires non-empty connection IDs. This avoids a silent rigid-member serialization when a connection was authored as pinned.

The current `pynite-fea-3-2-1-model-plan.test.ts` contains **32 Vitest test cases** (counted from the committed `it(...)` declarations). Earlier interim counts of 26 and 31 in this document are superseded by this total.

Final code-bearing commit `eed450e113741a43caf59bbe30ed34816f2f4125` was checked by GitHub Actions run [44320753146](https://github.com/codeforgeacademy28/spatial-home-studio/actions/runs/44320753146), which concluded failure before exposing any workflow steps. The first job attempt and its rerun both returned empty step lists; log downloads returned `BlobNotFound`. No typecheck, test, audit or build command ran. These 32 tests are authored but **not verified as passing**. The local container also could not resolve `github.com`, so a local clone-based run was unavailable.


### Source provenance envelope (2026-11-19)

The engine-specific plan now retains the canonical analysis selection identity (kind and ID) separately from PyNite's fixed internal load-combination name. This prevents the worker boundary from losing whether the user selected a load case or a named load combination.

Each mapped member retains its source kind, authored local-axis roll in radians, both source connection IDs/types and the explicit per-end rx/ry/rz flags. The separate releases array remains the effective PyNite release mapping: a 3D pinned end expands to all three local rotational releases, while the source envelope preserves the exact authored flags that led to that expansion. This distinction is required for auditable result mapping and future model round-trips.

Material and section definitions now retain their authored source strings alongside numeric properties. These metadata fields are not passed to PyNite's numerical API; they remain in the request/audit envelope so results can be traced to the supplied engineering-property source. The worker must not treat a free-text source string as proof of manufacturer or standard compliance.

The public serializer also rejects duplicate connection IDs across all member ends. The canonical model uses globally unique structural identities; allowing two member ends to reuse one ID would make downstream result/provenance joins ambiguous.

Regression coverage added: preserve load-combination and load-case kind/ID; preserve material/section source text, beam/column kind, authored roll and both source connection records; reject duplicate source connection IDs across member ends.

The focused serializer suite now contains **35 authored Vitest cases**. These cases remain unverified until a GitHub Actions run executes checkout, dependency installation, typecheck, tests and build. The preceding PR #130 run [44321382245](https://github.com/codeforgeacademy28/spatial-home-studio/actions/runs/44321382245) completed with failure but exposed steps as null, no runner log URL and no executed commands. No typecheck/test/build success is inferred from that metadata. This increment adds no dependency and still does not execute PyNite or establish numerical parity.


### Current source pin refresh (2026-11-19)

The model-plan constant now pins PyNiteFEA 3.2.1 to upstream commit `88787712a4b0ff2269d266dbef75612e7f8802a9`, superseding the earlier candidate pin `cfd2cd75f4c8d7141f5cdff250d1362e67668393`.

The upstream diff from the previous pin contains nine commits. The API/formulation files used by this adapter (`FEModel3D.py`, `Member3D.py`, and `Node3D.py`) are unchanged. The changed analysis code vectorizes `Analysis._unpartition` without changing its global-index placement semantics and adds a dedicated regression file `Testing/test_unpartition.py`; `BeamSegY.max_moment` now forwards the P-Delta flag to its moment evaluator. The current adapter calls first-order `FEModel3D.analyze_linear`, not the P-Delta workflow. The latter fix is recorded as upstream maintenance evidence, not a capability claimed by this integration.

The current pin also aligns with the refreshed upstream `uv.lock` at the same commit (blob `1ea8d7cd9269efecb50b9b7d0c0527e2350efe43`), whose local project entry is 3.2.1. Its `pyproject.toml` blob is unchanged from the previous pin (`a0bb6ebbff15365a7fdfe0345b18694d2f2c0a14`). A worker should consume this lock with a pinned uv/Python 3.11 environment, install dependencies without building the editable project, and import the pinned source checkout directly. This is a reviewed source/lock pairing, not yet a tested worker environment.


### PR #134 CI outcome for source-provenance increment (2026-11-19)

Final code-bearing head `1ca1dc11a2affca1f389de8d3f19d6f1720513c4` triggered Actions run [44537588649](https://github.com/codeforgeacademy28/spatial-home-studio/actions/runs/44537588649), conclusion `failure`. Its `verify` job returned `steps: null`, no runner log URL and an empty step list. The job-log endpoint returned HTTP 404 `BlobNotFound`. A failed-job rerun also completed with failure and again returned no steps/logs. Therefore dependency installation, npm audit, typecheck, Vitest and production build did not execute. The 35 focused serializer tests are authored but **not verified as passing**. A local clone attempt is also unavailable because this runtime cannot resolve github.com.


### Refreshed-source final-head CI outcome (2026-11-19)

After the source pin was refreshed to `88787712a4b0ff2269d266dbef75612e7f8802a9`, code-bearing head `69ffa07d0440f838d1179f08f90cc1a51c3c1341` triggered Actions run [44537984648](https://github.com/codeforgeacademy28/spatial-home-studio/actions/runs/44537984648). The run completed with `failure`; the verify job had `steps: null`, an empty step list and no runner log URL. Its log download returned HTTP 404 `BlobNotFound`. A failed-job rerun also failed with no steps and the same missing-log response. No dependency installation, audit, typecheck, Vitest or production build executed. The 35 serializer tests remain authored but unverified.


## Support and complete material provenance envelope (2026-11-20)

The serialized support record now preserves the canonical support ID and semantic kind (fixed, pinned, roller, or custom) in addition to the node and six-DOF restraint mask. The future worker must pass the explicit mask to FEModel3D.def_support; the source kind is audit metadata and must not override or regenerate the authored restraint flags. This keeps reaction records traceable to the exact canonical support without inferring a boundary condition from a UI label.

The material record now also preserves optional compressive and tensile strengths. At the pinned PyNite source revision, Material.__init__ and FEModel3D.add_material accept E, G, nu, rho, and optional fy; there are no compression- or tensile-strength constructor fields. Therefore compressiveStrengthPa and tensileStrengthPa remain provenance-only metadata, while yieldStrengthPa is the candidate mapping for optional fy. None of these strengths are used by the first-order linear stiffness calculation or establish member capacity.

Primary source: [PyNite Material.py at the pinned revision](https://github.com/JWock82/Pynite/blob/88787712a4b0ff2269d266dbef75612e7f8802a9/Pynite/Material.py) and [FEModel3D.add_material](https://github.com/JWock82/Pynite/blob/88787712a4b0ff2269d266dbef75612e7f8802a9/Pynite/FEModel3D.py).

One focused regression verifies stable support ordering, support identity/kind preservation, and all three optional strength provenance values. The suite now contains 36 authored Vitest cases. Execution remains unverified until a runner completes typecheck, focused/full tests, dependency audit and production build.


### Support label and restraint-mask independence regression (2026-11-20)

The focused model-plan suite now also verifies that support input permutation produces byte-for-byte equivalent plan data and that changing a semantic source-kind label does not change the six explicit restraint booleans. This protects the worker boundary from deriving boundary conditions from descriptive UI labels. The regression is authored but not yet executed by CI.


## Isolated reference worker and JSON protocol (2026-11-20)

The repository now includes `workers/pynite/worker.py`, a newline-delimited JSON worker that accepts protocol version 1 and the complete serialized model plan. It imports `Pynite.FEModel3D.FEModel3D` from the pinned source tree at revision `88787712a4b0ff2269d266dbef75612e7f8802a9`; it refuses other solver versions/revisions, non-SI plans, unsupported analysis methods, disabled stability/statics checks, malformed supports/releases, unknown references, non-finite values and out-of-member load positions.

The worker constructs the model in deterministic plan order, applies the explicit six-DOF support mask and twelve end-release flags, creates the single selected load combination and calls `analyze_linear(log=False, check_stability=True, check_statics=True, sparse=True)`. It returns node displacement vectors (m/rad), support reactions (N/N·m), and local/global member end action vectors (N/N·m). It returns structured errors and never returns partial results after a solver exception. The worker does not infer support conditions from semantic labels and does not add self-weight implicitly.

`src/domain/pynite-worker-protocol.ts` defines the typed request/result envelope. The response parser validates the source pin, selected analysis identity, SI units, exact node/member ID sets, vector dimensions, finite result values and conservative verification flags before callers can consume results.

### Worker verification

- `workers/pynite/test_worker.py`: standard-library unit tests for model-construction calls, support/release masks, density and combination mapping, invalid pin/input rejection, structured errors, plus actual PyNite cantilever point-load, axial-bar and uniform distributed-load benchmarks against closed-form deflection/extension and support reactions/moments.
- `.github/workflows/pynite-worker.yml`: checks out the immutable PyNite source revision, installs pinned Python 3.11 runtime dependencies and runs the worker tests.
- `src/domain/pynite-worker-protocol.test.ts`: TypeScript request envelope and untrusted result/provenance validation cases.

The worker is an isolated reference execution component, not a deployed backend and not yet connected to the browser application. Do not present its output as a verified structural design until the workflow executes successfully and the wider independent benchmark suite has passed. It performs no member capacity, serviceability, seismic, fire, durability or code-compliance checks. The PyNite engine is a numerical analysis candidate only; independent solver verification and qualified engineering review remain mandatory.


## Worker boundary follow-up — 2026-11-20

The Python adapter validates source member kind, authored local-axis roll, both end-connection identities/types and explicit release metadata. It verifies the full 12-entry release mask against the authored end-connection state and rejects translational releases because the current structural adapter contract supports rotational releases only. It also requires one combined support record per node: the pinned `FEModel3D.def_support` implementation assigns all six node support booleans on each call, so repeated calls for one node would silently overwrite earlier restraints. Finally, the JSON-lines parser rejects duplicate object keys and non-standard numeric constants before constructing the FE model.

These safeguards validate consistency between serialized source intent and the PyNite API mapping. They do not independently verify the finite-element formulation or structural adequacy.

The worker independently recomputes the expected `rotationDegrees` from each member's endpoint coordinates and `sourceLocalAxisRollRad`, mirroring the pinned upstream `Member3D.T()` basis selection. It rejects mismatched orientation metadata before constructing the FE model. This is a consistency guard, not a substitute for real-engine rolled/inclined-member benchmarks.

The worker's real-engine benchmark suite now includes a 90° rolled-cantilever check. For a global-Y tip load on a horizontal member, rotating the authored local section axes by 90° should swap the governing bending inertia; the expected displacement ratio is derived from the section's orthogonal second moments of area. This is an authored regression, not a verified result until it executes on the pinned source/runtime.

Further real-engine benchmark fixtures have been authored for an interior member point load on a cantilever and for pure cantilever torsion. The point-load case checks closed-form free-end deflection and root reaction/moment; the torsion case checks free-end twist and root torque. These tests remain unexecuted pending a functioning CI runner.

## Authored release-mask parity correction (2026-11-22)

A cross-boundary review found that an earlier serializer/worker implementation expanded every pinned label to all three rotational releases. This contradicted the canonical connection contract, where the authored rx, ry and rz flags are the numerical authority.

The serializer and Python worker now use the exact authored flags at both member ends. They reject a pinned label with no authored rotational release using PYNITE_PINNED_RELEASES_REQUIRED and PINNED_RELEASES_REQUIRED, respectively. The worker additionally rejects a plan whose twelve PyNite flags differ from the connection provenance. No solver result is implied by successful serialization or preflight.

Regression coverage includes a pinned end with only local ry released, rejection of a pinned end with no explicit release, rejection of a stale all-three-axis expansion, and an assertion that the worker passes the exact twelve-flag vector to FEModel3D.def_releases.

**Verification:** tests are authored but not executed. On 2026-11-22, the branch-triggered worker workflow [45030205341](https://github.com/codeforgeacademy28/spatial-home-studio/actions/runs/45030205341) and application CI [45030206534](https://github.com/codeforgeacademy28/spatial-home-studio/actions/runs/45030206534) completed with failure before a runner/job step was available. No typecheck, Vitest, Python unittest, audit or production build is claimed for this increment.

## Independent equilibrium audit on the TypeScript result boundary (2026-11-23)

src/domain/pynite-independent-equilibrium.ts recomputes whole-model and per-member free-body balance after parsePyNiteWorkerResponse has validated result provenance, IDs, vector dimensions and finiteness. It does not trust PyNite's check_statics flag or any worker-supplied pass claim.

### Whole-model resultants

The audit independently integrates the submitted, unscaled source operations using the exact selected combination factors once:

- Nodal global forces contribute force and r × F moment about a deterministic reference point at the first submitted node; nodal moments contribute direct couples. The returned diagnostic records this point as momentReferencePointM, avoiding unnecessary precision loss when a model uses large absolute survey coordinates.
- Member point loads use the member's geometric interpolation at the authored physical distance.
- Linearly varying partial member loads use their exact force and first-moment integrals. The first moment is evaluated directly, including sign-changing loads whose net force is zero; no centroid division is used.
- Returned support reactions contribute global force and r × R + M.

The resulting global residual is the vector sum of the original canonical applied resultants and returned support reactions. This calculation starts from the authored plan operations, not PyNite's assembled P-FER vector. The pinned upstream Analysis._check_statics implementation uses its own assembled P-FER and reaction vectors; this audit is deliberately a separate reconstruction from the canonical input.

### Member free-body resultants

For every member, the audit combines the returned global end-action vector with the exact member-load resultant:

F_i + F_j + F_load = 0

M_i + M_j + (r_j - r_i) × F_j + M_load about i = 0

The global end-action ordering is the pinned PyNite Member3D.F() ordering, where the pinned source returns T().T @ f(). Primary source: https://github.com/JWock82/Pynite/blob/88787712a4b0ff2269d266dbef75612e7f8802a9/Pynite/Member3D.py. PyNite's reaction/statics implementation is at https://github.com/JWock82/Pynite/blob/88787712a4b0ff2269d266dbef75612e7f8802a9/Pynite/Analysis.py. Member loads in this adapter are global-axis forces only; local-axis member loads and applied member couples are not supported by the input contract.

### Numerical tolerance and interpretation

The audit uses an absolute floor of 1e-4 N / 1e-4 N·m plus 1e-8 relative to the sum of contributing resultant magnitudes. It reports residual vectors, magnitudes, scales and per-member/global pass flags. These are numerical consistency tolerances, not code limits, safety factors or engineering acceptance criteria.

An out-of-tolerance result remains inspectable with withinTolerance: false; it is never converted into a pass. independentBenchmarkVerified remains false because equilibrium closure is not a closed-form or second-engine benchmark. Design-code checks remain false.

### Verification status and limitations

Focused Vitest fixtures are authored for factored axial loading, nodal force moment arms, member point loads, linearly varying distributed loads, a sign-changing zero-resultant load, deliberately unbalanced global/member results, and invariance under a large global coordinate translation. The protocol test also asserts that the audit is attached after parsing.

These tests have not executed in this run. The repository's existing GitHub Actions quota/runner deferral remains in force; no workflow retry, typecheck, full Vitest run, dependency audit or production build is claimed.

The audit does not calculate stiffness conditioning, detect internal mechanisms independently, verify displacement accuracy, assess member capacity, serviceability, buckling, P-Delta, seismic/wind design or code compliance. PyNite remains an isolated first-order linear reference engine candidate. Qualified structural-engineer review remains mandatory.
### PR #273 CI record (2026-11-23)

GitHub Actions run 45201808643 completed with conclusion failure. Its verify job 137786976799 returned steps=null; the job-step endpoint returned an empty array and no logs URL was available. No checkout, install, typecheck, Vitest, audit or production build was observed. This is not a code-test failure result because no verification command ran, but it also provides no passing evidence. No manual retry was triggered under the documented Actions quota/runner deferral.
### Latest code-bearing head CI (2026-11-23)

After the empty-frame guard and regression were committed, GitHub Actions run 45202268200 completed with failure. Verify job 137788565882 returned steps=null; the job-step endpoint returned an empty array and logs_url was null. No verification command ran. The subsequent head update contains documentation only and has no associated workflow run in the inspected commit response. No manual retry was triggered.
### Latest PR head workflow (2026-11-23)

Run 45202400604 is associated with head d30b8bc5a6b540078261e124cc16d0ccadbd212e. It completed with failure; verify job 137789027782 had steps=null, the job-step endpoint returned an empty array, and logs_url was null. No verification command ran. No manual retry was triggered.

## Real-engine simply-supported uniform-load regression (2026-11-30)

The pinned worker test suite now includes a two-element simply-supported beam under a full-span global-Y uniform load. The 4 m span is split at 2 m so the midspan displacement is returned as a node result. The left support restrains translations plus global RX solely to remove the free torsional rigid-body mode; the right support restrains global Y/Z translations and leaves global X free. Both support RZ rotations are free, preserving the simple in-plane bending boundary condition.

Each 2 m member receives -1,000 N/m in LC1 and the existing 1.5 load-combination factor gives w = 1,500 N/m. With L = 4 m, E = 200 GPa and IZ = 1.2e-5 m^4, the independent references are 3,000 N at each support, 3,000 N m maximum midspan moment and -0.002083333333333333 m midspan deflection. The test also verifies zero simple-support end moments and force/moment balance from the returned reactions.

The regression was executed against the immutable PyNite source on PR #293 head `b9629ba70bd751851cebb9cdf9ebbfc9196058b3`. Dedicated workflow run [46669292006](https://github.com/codeforgeacademy28/spatial-home-studio/actions/runs/46669292006) verified the source SHA and MIT license marker, installed the pinned Python runtime, and passed all 35 worker tests, including both the uniform-load and midspan point-load simply-supported fixtures. No dependency or upstream source revision changed.


## Direct load-case selection and factor provenance

A direct load-case selection is represented by exactly one selected factor of **1.0**. Every adapter load row for that selected case must therefore carry `factorApplied: 1`, and its applied force, moment or distributed intensity must equal its unscaled source components. The PyNite model-plan serializer emits the source components and applies the selected factor once through the internal analysis load combination.

Do not create a load-case plan by changing only the analysis selection on already factored load-combination rows. For example, an LC-A row prepared for a ULS combination factor of -0.5 is not valid input for a direct LC-A selection at factor 1. Rebuild the selected adapter rows from the source load case. The serializer deliberately rejects stale factor provenance and inconsistent applied vectors with `PYNITE_LOAD_FACTOR_MISMATCH`; this validation is retained.
