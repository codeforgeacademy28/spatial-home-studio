# PyNiteFEA 3.2.1 input mapping

**Status (2026-11-16):** deterministic TypeScript model-plan serializer implemented with focused Vitest cases authored. The latest PR code commit has a completed GitHub Actions run, but the job failed before runner assignment and executed no steps; local execution was blocked by unavailable GitHub DNS. This module does not invoke PyNite, return analysis results, or approve PyNite as a production solver.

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
- PyNite's `def_releases` order is `Dxi,Dyi,Dzi,Rxi,Ryi,Rzi,Dxj,Dyj,Dzj,Rxj,Ryj,Rzj`. The serializer leaves all six translational releases false and maps the six explicit canonical rotational release flags exactly. It does not infer a full pin release from the generic connection label.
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


### Connection labels and explicit release-mask authority (corrected 2026-11-21)

The canonical `StructuralConnection` contract defines `endReleases.rx/ry/rz` as the numerical release instructions. Its validation explicitly states that the generic `pinned` label is not interpreted as a release pattern; a pinned connection must author at least one local rotational release. The connection type is retained separately for provenance and capability gating.

The previous engine-specific serializer revision incorrectly expanded every `pinned` label into all three rotational releases. That contradicted the canonical model and could silently release torsion or a bending axis that the user had not authored. The serializer now maps the six explicit per-end booleans exactly for both rigid and pinned labels. It rejects a pinned end with no explicit rotational release, matching canonical validation. A full three-axis pin must explicitly author `rx=true`, `ry=true`, and `rz=true`; a partial pin preserves only its selected releases. Semi-rigid and unknown connection types remain rejected.

The result mapper and PyNite plan now share the same explicit-release semantics. Connection type never expands or overrides the numerical release mask. This is a correction to the prior 2026-11-18 decision, not a claim about actual PyNite numerical behavior; the external engine is still not executed.


### Source provenance envelope (2026-11-19)

The engine-specific plan now retains the canonical analysis selection identity (kind and ID) separately from PyNite's fixed internal load-combination name. This prevents the worker boundary from losing whether the user selected a load case or a named load combination.

Each mapped member retains its source kind, authored local-axis roll in radians, both source connection IDs/types and the explicit per-end rx/ry/rz flags. The separate releases array mirrors the explicit per-end rotational flags exactly for both rigid and pinned labels. The source connection type remains separate provenance/capability metadata and never expands or overrides the numerical release mask.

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

One focused regression verifies stable support ordering, support identity/kind preservation, and all three optional strength provenance values. Together with the support-label/restraint-mask independence case, the suite contains 37 authored Vitest cases. Execution remains unverified until a runner completes typecheck, focused/full tests, dependency audit and production build.


### Support label and restraint-mask independence regression (2026-11-20)

The focused model-plan suite now also verifies that support input permutation produces byte-for-byte equivalent plan data and that changing a semantic source-kind label does not change the six explicit restraint booleans. This protects the worker boundary from deriving boundary conditions from descriptive UI labels. The regression is authored but not yet executed by CI.


## Explicit release-mask authority correction (2026-11-21)

A cross-check against `src/domain/structural-model.ts` found that the canonical validator requires explicit release flags on a pinned connection and explicitly says the generic label does not define a release pattern. The previous PyNite serializer's automatic expansion of `pinned` to `rx/ry/rz=true` contradicted that contract and could silently release an unselected axis. The mapper now passes only the authored per-axis flags for every connection type and rejects a pinned end with no explicit release. A full three-axis pin must author all three flags. The engine-neutral result mapper already checks these same explicit flags.

The focused model-plan suite now contains **38 authored Vitest cases**, including a regression that verifies a pinned connection with only `ry=true` remains exactly `ry=true`, plus a negative case for a pinned end with no explicit release. These tests are not marked passing until CI executes them.

The inherited PR #136 head run [44756966210](https://github.com/codeforgeacademy28/spatial-home-studio/actions/runs/44756966210) completed with failure before exposing any job steps (`steps=[]`, no runner logs; log retrieval returned `BlobNotFound`). No typecheck, unit tests, audit or production build ran for that head. The new PR must obtain a runner that executes its workflow before verification can be claimed.


### PR #269 CI outcome (2026-11-21)

The PR-head workflow [44913221282](https://github.com/codeforgeacademy28/spatial-home-studio/actions/runs/44913221282) completed with conclusion `failure`. The `verify` job exposed `steps: null`; the step-list endpoint returned an empty array, and the job-log download returned HTTP 404 `BlobNotFound`. A failed-job rerun was accepted by GitHub, but the second attempt also completed with failure and an empty step list. No checkout, dependency installation, audit, typecheck, Vitest or production build ran. The 38 focused model-plan tests remain authored and unverified; no code-level failure cause can be established from the available run metadata.


The final documentation-inclusive PR #269 head is `3cb33a47f112949625896180d921c036a593533d`. Its latest Actions run [44913472533](https://github.com/codeforgeacademy28/spatial-home-studio/actions/runs/44913472533) also completed with `failure`; the `verify` job exposed `steps: null`, the step-list endpoint returned `[]`, and job logs were unavailable. Therefore no typecheck, tests, audit or production build executed on the final head. The earlier code-bearing run [44913221282](https://github.com/codeforgeacademy28/spatial-home-studio/actions/runs/44913221282) and its failed-job rerun showed the same pre-step failure. Verification remains blocked.
