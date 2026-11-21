# Structural Analysis Engine Evaluation

**Status:** research and integration gate; no solver is enabled in the product yet  
**Review date:** 2026-11-10

## Decision

Select **Awatif 3.4.0** as the primary integration candidate for a contained, frame-only linear-static prototype. The current upstream `main` package manifest declares version 3.4.0 and MIT; the upstream README describes a linear-static 3D two-node frame tool with six DOF per node, end moment releases, local axes, point/distributed loads, supports, combinations, a C++/WASM solver and a TypeScript reference implementation. This is a candidate selection, not approval to use its results for construction. Keep it behind a replaceable adapter, pin an exact source commit, inspect the complete dependency tree and verify all inputs/outputs before integration. The upstream repository requires Node.js 22+, which must be reconciled with this project's pinned runtime.

- Repository: https://github.com/madil4/awatif
- Current upstream package manifest version: `3.4.0` (checked 2026-11-10).
- Current upstream package manifest and LICENSE both declare MIT; retain the upstream copyright and licence notice if code is vendored.
- Exact source commit must be pinned during integration; do not rely on a moving `main` branch.
- Relevant source: `components/analysis/l-solver/getPositionsAndForces.ts`, `getReactions.ts`, and the stiffness/transformation helpers.
- Upstream tests include cantilever, portal-frame and multi-storey frame cases, support reactions and a C++/WASM implementation alongside a TypeScript reference. These are useful regression fixtures, but their existence alone is not independent validation of our adapter.

## Alternatives reviewed

| Project | Relevant capability | Licence / decision |
|---|---|---|
| Awatif | Browser-oriented 3D linear-static frame solver; two-node beam elements, 6 DOF/node, releases, supports, load cases and combinations | MIT; preferred prototype candidate |
| PORTICO core | Browser 3D frame and area elements; static, modal, response-spectrum, P-Delta, buckling and nonlinear analysis | AGPL-3.0; do not embed without product/legal review of network-source obligations |
| Stabileo | Rust/WASM browser structural analysis; 2D/3D frames and trusses, shells, static/modal/buckling capabilities | AGPL-3.0; do not embed without product/legal review |
| OpenSees | Mature C++ finite-element framework for structural/geotechnical and natural-hazard response | External reference candidate only after legal review; published licence restricts use by other entities to internal purposes and requires a separate permission for commercial distribution of incorporated source. Do not bundle or redistribute in the commercial product without a licence. |

Sources:
- Awatif README and MIT licence: https://github.com/madil4/awatif
- PORTICO core README/licence: https://github.com/jpreyes/portico-core
- Stabileo README/licence: https://github.com/lambdaclass/stabileo
- OpenSees documentation: https://opensees.github.io/OpenSeesDocumentation/

## Current integration blockers

The existing Spatial Home Studio structural model is not yet a solver-ready analytical model:

1. Member geometry currently stores plan footprints and envelope dimensions. It does not yet store explicit section properties (A, I_y, I_z, J), shear areas, local-axis roll, or a verified section-property source.
2. Beam/column centreline and joint-elevation conventions must be unified. Plan coordinates are X/Z and vertical elevation maps to Y in the viewer; a solver adapter must map to XYZ consistently and reject non-coincident joints rather than silently snapping them.
3. The current material data supplies (E), density, Poisson ratio and optional strengths, but no validated section library or material grade provenance.
4. Load cases are now explicit, but point/member load placement, local-vs-global direction, load distribution and equivalent nodal load generation need a formal, tested contract.
5. The topology editor can create separate endpoint nodes; a node merge/continuity workflow and connected-member propagation are needed before frame connectivity is dependable.
6. Foundations, walls, slabs, diaphragms, soil springs, masonry infill and building-services effects are outside a simple frame-only solver.

## Required adapter contract

- Accept only a validated, explicitly connected frame submodel.
- Require every analysed member to have a valid material and a section definition with SI units and provenance.
- Require all analysed member ends to map to shared structural node IDs with consistent 3D coordinates within a documented tolerance.
- Map support restraints and releases explicitly; reject unsupported semi-rigid behaviour rather than approximating it.
- Initially accept only load types whose application points and coordinate systems are represented exactly.
- Return displacements, reactions, member-end actions, equilibrium residuals, solver warnings and a machine-readable record of solver/version/input hashes.
- Detect singular/unstable systems and return a clear failure; never substitute zero results or hide a solver exception.
- Keep AI out of numerical analysis. AI may explain results but cannot generate or alter the deterministic calculation.

## Closed-form oracle implementation

The repository now contains `src/domain/structural-closed-form-benchmarks.ts` and unit tests for:
- Axial bar tension: displacement and support reaction.
- Cantilever tip point load: tip deflection/rotation and support shear/moment.
- Cantilever full-span uniform load: tip deflection/rotation and support shear/moment.
- Simply supported full-span uniform load: reactions, maximum moment and midspan deflection.
- Simply supported midspan point load: reactions, maximum moment and midspan deflection.
- Fixed-fixed full-span uniform load: reactions, support moments and midspan deflection.

These are independently coded closed-form reference oracles and input-validation tests, not a solver comparison. They do not verify the Awatif adapter until the solver is actually integrated and the same fixtures are solved through it.

## Independent verification gate

Before enabling results in the product, add tests against analytical solutions and an independent reference implementation:

1. Axially loaded bar and cantilever beam with closed-form displacement and reaction checks.
2. Simply supported beam under point and uniform loads, including shear/moment and deflection checks.
3. Portal frame with pin/roller supports and equilibrium checks.
4. Multi-storey frame, end releases, rotated members and mixed support restraints.
5. Global force and moment equilibrium: applied actions plus reactions within a declared numerical tolerance.
6. Mesh-refinement and coordinate-invariance tests where the element formulation supports them.
7. Singular mechanism, disconnected node, zero-length member, invalid material/section and unsupported load rejection tests.
8. Compare a curated benchmark set against a separately executed, legally approved independent solver. OpenSees is not approved for commercial redistribution under the reviewed licence; obtain legal permission or select a separately licensed reference engine before automating it. Retain input files, solver versions, tolerances and result diffs.

A benchmark passing is necessary, not sufficient. A qualified structural engineer must review formulations, sign conventions, load combinations, applicable Indian and project-jurisdiction standards, and representative reports before any real-project use.

## Explicit non-claims

This evaluation does not integrate or certify a solver. A frame-only linear-static result cannot certify a complete building, foundations, slabs, walls, seismic performance, fire/egress, constructability or local code compliance. A clean solve is not proof of structural safety.


## Current implementation and reference-fixture update (2026-11-11)

The repository contains an experimental deterministic in-repository 3D Euler-Bernoulli frame solver, explicit load-case/load-combination selection, numerical/equilibrium diagnostics and deterministic audit CSV export. It is not an external solver integration and remains non-certifying.

Regression fixtures compare selected simply supported and fixed-fixed uniform-load beam responses against independently tabulated closed-form equations. They record SI units, global/local sign conventions, boundary conditions and tolerances in `docs/STRUCTURAL_REFERENCE_BENCHMARKS.md`. These selected cases do not establish broad solver correctness or replace comparison against a second implementation. Independent cross-solver comparison and qualified review remain release gates.


## Primary-source compatibility re-review (2026-11-11)

No external solver is approved for product runtime integration or automated cross-solver acceptance yet. Awatif remains a browser-runtime candidate, while PyNiteFEA is a candidate for an isolated CI-only comparison harness. Neither is wired into the product. The in-repository solver remains experimental.

Awatif's reviewed source/package version boundary, distributable, WASM build reproducibility, local-axis roll, torsional release and member-load mappings remain unresolved. PyNiteFEA requires an isolated, pinned artifact and verified SI/axis/release/load mapping before it can serve as an independent reference. Frame3DD (GPL-3.0), OpenSees (commercial-use permission constraints) and AGPL candidates require separate legal review. No third-party dependency is approved by this review.

Any adapter must preserve six DOFs, SI units, explicit supports, releases, loads and stable result IDs, and reject unsupported semantics rather than silently dropping them. Identical portal/multi-storey models must be compared against a separately executed reference engine before engineering use.


## Current upstream compatibility re-check (2026-11-12)

No external solver is approved for product runtime integration or automated cross-solver acceptance. Awatif remains a browser-oriented prototype candidate, blocked by the published release/package boundary, Vite/Three.js compatibility delta, non-portable WASM build path, and incomplete member-load/torsional-release mappings. PyNiteFEA 3.2.1 is a possible isolated CI reference, subject to artifact hash/source review and exact SI/axis/release/load parity. Frame3DD and OpenSees require separate licence review before redistribution or commercial use.

Any adapter must preserve six DOFs, SI units, explicit supports, releases, loads and stable result IDs, and reject unsupported semantics rather than silently dropping them. Identical portal/multi-storey models must be compared against a separately executed reference engine before engineering use. No external dependency or adapter is approved by this review.


## PyNiteFEA artifact provenance re-check (2026-11-13)

PyPI lists PyNiteFEA 3.2.1 (uploaded 2026-10-29), MIT licensed and requiring Python >=3.11. The published wheel SHA-256 is `4b00443e29ca7bcc747676fc3fcc680888a610c809c29828154b20dd1b7d180f`; the source archive SHA-256 is `ed3200dfd04ce29fd1c03f0a9d5cc6a9ac58190e1742b0355efce4490f6241f1`. PyPI reports no provenance attestation for either file, and the current upstream manifest/release history does not provide an immutable 3.2.1 source mapping.

**Disposition:** do not yet execute PyNiteFEA in reference CI. First inspect the exact wheel/sdist, compare their source and licence files to an immutable upstream commit, identify a maintainer-verifiable release commit, and lock transitive Python dependencies. These hashes identify PyPI artifacts but do not replace source provenance. Awatif remains blocked by separate package/WASM/API mapping issues. No external solver is approved or integrated.


## Primary-source candidate recheck (2026-11-14)

No candidate dependency was added. Awatif remains the leading browser-oriented prototype candidate but is not adapter-ready: its current source-main, latest release tag and published component package do not yet establish one reproducible distributable; Vite/Three.js versions differ from this application; its visible release map covers bending rotations but not all torsional releases; and member-load/result mapping still requires dedicated parity tests.

PyNiteFEA 3.2.1 remains the leading isolated CI reference candidate, not a browser dependency. PyPI's wheel SHA-256 is `4b00443e29ca7bcc747676fc3fcc680888a610c809c29828154b20dd1b7d180f`, but PyPI reports no provenance attestation. Do not execute it as an acceptance oracle until its exact source commit/artifact relationship, licence files and reproducible transitive Python environment are independently verified. OpenSees requires a separate commercial-use permission decision before bundling or redistribution.

The application's own npm dependency graph also needs a checked-in lockfile for full reproducibility. No external solver is selected or integrated by this review.


## Versioned adapter boundary and current upstream re-check (2026-11-15)

A candidate-neutral TypeScript adapter contract v1 is implemented in `src/domain/structural-frame-adapter-contract.ts`. It serializes the canonical model into stable SI nodes, beam/column members, per-end rigid/pinned connection types and rx/ry/rz releases, six-DOF support masks, material/section provenance, and factor-scaled nodal/member loads. It declares a candidate capability gate and validates ordered ID-based results, SI units, exact local axes including roll, released-end actions, numerical diagnostics, provenance and recomputed equilibrium flags. This is an interface and validator only; it does not contain or invoke a production external solver.

### Awatif primary-source re-check

Current upstream manifests/source declare version 3.4.0/MIT and Node >=22/Vite 8. The components package exports TypeScript source without a standalone build and declares MathJS/Three.js versions that differ from this app. Its local stiffness helper maps flexural releases but not the full torsional release contract, and the reviewed entry point does not directly represent this app's member point/distributed load records or local-axis roll. No dependency, submodule, vendored source or WASM binary is integrated.

### PyNiteFEA 3.2.1 primary-source re-check

The upstream Git tag `3.2.1` resolves to immutable commit `cfd2cd75f4c8d7141f5cdff250d1362e67668393`; the tagged manifest declares version 3.2.1, MIT and Python >=3.11. The tagged API exposes six-DOF supports, all 12 member-end release flags including torsion, degree-based member roll, nodal/member point loads, partial linearly varying member loads and first-order linear analysis. PyNite is therefore the strongest CI-only reference candidate, not a browser runtime. A future adapter must explicitly convert radians/degrees, normalized positions/intervals to metres, vector loads to directional channels, release parameters, vertical-member local axes and member-action sign conventions.

**Disposition:** do not yet execute PyNite as an acceptance oracle. Build from the immutable Git source commit, pin the Python/build/runtime dependency environment and licence/source provenance, then pass fixture-by-fixture parity for reactions and member actions. The un-attested PyPI wheel is not accepted as a reference artifact. No external solver is selected or integrated here.


## PyNiteFEA 3.2.1 engine-specific input mapping (2026-11-16)

The immutable source review has progressed into a TypeScript input-plan serializer, without installing PyNite or adding a runtime dependency. The serializer pins version 3.2.1, source commit `cfd2cd75f4c8d7141f5cdff250d1362e67668393`, MIT licence and explicit `execution: not-executed` status. Its mapping and verification scope are documented in `docs/PYNITE_FEA_3_2_1_INPUT_MAPPING.md`.

- Converts canonical isotropic (E, ν, ρ) to PyNite (E, G, ν, ρ), deriving G = E / [2(1+ν)]; no anisotropic behaviour is inferred.
- Maps canonical support order to PyNite DX/DY/DZ/RX/RY/RZ and maps exact local rx/ry/rz releases into its 12-flag end-release API, leaving translational releases false.
- Maps canonical global nodal/member load components through PyNite uppercase global directions. Normalized member point/distributed intervals become physical distances in metres.
- Retains unscaled source load-case loads and applies authored factors once through a single load combination.
- Reconciles PyNite's pinned-source local-axis basis with the canonical convention by calculating member rotation offset from actual geometry, including PyNite's distinct near-vertical fallback; direct radians-to-degrees conversion alone would be wrong for those members.

The focused TypeScript tests validate the serialized plan and reconstruct the local-axis basis. They do not invoke the Python package or establish numerical parity. PyPI's published 3.2.1 artifacts have no provenance attestation. The next safe step is a CI-only worker built from the immutable source commit with a complete hash-pinned Python environment, followed by independent result/reaction/member-action recovery and benchmark comparison. PyNite's documented first-order beam-column formulation does not include transverse shear deformation; this serializer does not model dedicated truss, spring, foundation, semi-rigid or nonlinear behaviour.

No external solver is approved for product/browser execution. Awatif remains the browser-oriented candidate; PyNite remains an isolated CI reference candidate. The in-repository solver and all mapped external results remain experimental and non-certifying.


## PyNite source revision and dependency-lock provenance refresh (2026-11-19)

The PyNiteFEA 3.2.1 model-plan pin is refreshed to immutable upstream commit `88787712a4b0ff2269d266dbef75612e7f8802a9`. Nine commits separate this from the earlier pin. The API/formulation files used by the adapter (`FEModel3D.py`, `Member3D.py`, `Node3D.py`) are unchanged; `Analysis._unpartition` was vectorized with an upstream equivalence/edge-case test, and `BeamSegY.max_moment` now forwards the P-Delta flag (outside the adapter's first-order `analyze_linear` path).

The refreshed upstream `uv.lock` at this commit records project version 3.2.1 and exact package versions/hashes; its `pyproject.toml` blob is byte-identical to the earlier source pin. The earlier lock at the old source revision was stale (project entry 3.2.0 vs pyproject 3.2.1). A future Python 3.11 worker can pin the refreshed lock and import the immutable source checkout separately, avoiding a stale `uv sync --locked` or unpinned editable build. The broad upstream lock includes optional/development groups; derive a minimal worker lock and pin uv before execution.

The deterministic TypeScript model plan now retains the original selected analysis kind/ID separately from the synthetic PyNite combination name; source member kind, authored roll, both end connection IDs/types/explicit releases; and material/section source strings. Duplicate connection IDs across member ends are rejected. Free-text provenance is for traceability, not certification evidence.

No PyNite worker has been built or executed. The 35 serializer cases are authored but remain unverified because GitHub Actions fails before runner assignment; no typecheck, test, audit or build is claimed. PyNite remains an isolated CI reference candidate, not a browser runtime or approved solver.
