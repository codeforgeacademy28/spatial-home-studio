# Structural Analysis Engine Evaluation

**Status:** an experimental in-repository linear-static frame solver and inspector workflow are implemented on the active PR stack; independent reference-engine validation remains a release gate  
**Review date:** 2026-11-13

## Decision

Retain **Awatif 3.4.0** as the leading browser-oriented evaluation candidate, but do not integrate it yet. Its published package/API boundary, member-load mapping, release mapping, diagnostics and reproducible WASM build must be closed first. The current upstream `main` package manifest declares version 3.4.0 and MIT; the upstream README describes a linear-static 3D two-node frame tool with six DOF per node, end moment releases, local axes, point/distributed loads, supports, combinations, a C++/WASM solver and a TypeScript reference implementation. This is a candidate selection, not approval to use its results for construction. Keep it behind a replaceable adapter, pin an exact source commit, inspect the complete dependency tree and verify all inputs/outputs before integration. The upstream repository requires Node.js 22+, which must be reconciled with this project's pinned runtime.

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

## Current integration state and blockers

The canonical structural model now has explicit arrays for nodes, beams/columns, member-end connections, six-DOF supports, materials, sections, load cases and authored load combinations. The experimental solver consumes only a validated, connected frame submodel; it does not infer engineering properties from the architectural envelope.

The solver contract currently maps plan X to global X, storey elevation to global Y and plan Z to global Z. Coordinates and lengths are metres; node translations are metres and rotations radians. Material modulus is Pa, Poisson ratio dimensionless, area m², second moments/torsional constant m⁴, nodal forces N, nodal moments N·m and member line-load intensity N/m.

Supported analysis input includes explicit node point forces/moments, member point forces at normalized positions, and constant or linearly varying distributed forces over validated normalized member intervals. Explicit local-axis roll and rx/ry/rz member-end releases are represented. The solver rejects semi-rigid connections and incomplete connectivity instead of approximating them.

The remaining gaps are narrower but still release-blocking:

1. Material and section properties are user-authored numerical inputs; a provenance-checked manufacturer/standard section catalogue and verified grade/material library are not yet integrated.
2. The topology editor and project workflow still need robust node merge/continuity authoring and acceptance across multi-storey edits. Solver validation cannot repair disconnected or non-coincident model topology.
3. Member-applied couples, thermal actions, spring supports, semi-rigid joints, shear deformation, P-Delta, buckling, dynamics, truss-specific elements and nonlinear behavior are unsupported.
4. The dense in-repository solver is intentionally bounded to 360 DOFs by default; large models require a separately validated sparse backend and worker/performance strategy.
5. Foundations, slabs, walls, diaphragms, soil interaction, masonry infill and MEP-induced structural effects are outside this frame-only analysis model.
6. Local design checks, code-generated combinations, load envelopes, construction-stage analysis and complete-building structural verification are not implemented.
7. Browser/device acceptance and qualified structural-engineer review remain outstanding.

## Required adapter contract

- Accept only a validated, explicitly connected frame submodel.
- Require every analysed member to have a valid material and a section definition with SI units and provenance.
- Require all analysed member ends to map to shared structural node IDs with consistent 3D coordinates within a documented tolerance.
- Map support restraints and releases explicitly; reject unsupported semi-rigid behaviour rather than approximating it.
- Initially accept only load types whose application points and coordinate systems are represented exactly.
- Return displacements, reactions, member-end actions, equilibrium residuals, solver warnings and a machine-readable record of solver/version/input hashes.
- Detect singular/unstable systems and return a clear failure; never substitute zero results or hide a solver exception.
- Keep AI out of numerical analysis. AI may explain results but cannot generate or alter the deterministic calculation.

## Closed-form oracle and solver integration fixtures

The repository contains `src/domain/structural-closed-form-benchmarks.ts` with independently coded formula helpers for axial-bar tension, cantilever point/uniform loads, simply supported point/uniform loads and fixed-fixed uniform loads.

The solver regression suite now exercises the in-repository solver against selected independent formula cases, including:
- Axial bar displacement and support reaction.
- Cantilever tip point load, interior member point load, partial-span uniform load and linearly varying distributed load.
- Simply supported full-span uniform load and a two-element midspan point-load model.
- Fixed-fixed full-span uniform load, including support and member-end moments.

The 2026-11-11 midspan point-load fixture adds a true solved centre-node displacement by splitting the beam into two connected members. It also checks both support reactions, both adjacent member-end moment magnitudes, reaction sum and global equilibrium. The 2026-11-11 full-span UDL fixtures check selected reactions/end actions.

These are independent analytical references for small, linear-elastic beam/bar cases. They are not a second finite-element implementation, an accredited benchmark suite, an experimental measurement campaign or proof of arbitrary 3D frame correctness.

## Independent verification gate

Before any external solver is selected or results are enabled for real-project use:

1. Pin a reproducible candidate distribution and all transitive/toolchain artifacts; retain source commit, package hashes, license notices and build provenance.
2. Implement a replaceable adapter that maps SI units, X/Y/Z coordinates, six DOFs per node, support restraints, local-axis roll, all three rotational end releases, load-case factors and supported load types without silent loss.
3. Reject unsupported torsional releases, member loads, semi-rigid behavior, local-axis definitions or result fields explicitly until their mapping is verified.
4. Compare identical portal-frame and multi-storey-frame models against a separately executed solver with documented assumptions, sign conventions, units, solver versions and tolerances.
5. Add rotated-member, mixed-axis, end-release, multi-member loading and coordinate-invariance cases; compare reactions and member-end actions, not only displacements.
6. Verify global force and moment equilibrium independently from the solver's own pass flag, and test singular mechanisms, disconnected nodes, zero-length members, invalid properties and unsupported inputs.
7. Add mesh-refinement or element-subdivision comparisons where the formulation supports them.
8. Run the adapter in a browser worker where appropriate, with deterministic repeatability, bounded memory/time, cancellation/error handling and browser/device acceptance.
9. Retain a human engineering review gate for formulations, material/section provenance, load assumptions, applicable Indian/project-jurisdiction standards and representative reports.

PyNiteFEA is a candidate for a CI-only independent reference harness, not a browser dependency. Awatif is the leading browser candidate but remains blocked by its package/API and mapping gaps described above. No candidate has yet passed this gate.

A benchmark passing is necessary, not sufficient. A qualified structural engineer must review formulations and representative outputs before any real-project use.

## Explicit non-claims

This evaluation does not integrate or certify a solver. A frame-only linear-static result cannot certify a complete building, foundations, slabs, walls, seismic performance, fire/egress, constructability or local code compliance. A clean solve is not proof of structural safety.


## Current implementation and reference-fixture update (2026-11-11)

The repository now contains an experimental deterministic in-repository 3D Euler-Bernoulli frame solver, explicit load-case/load-combination selection, numerical/equilibrium diagnostics and deterministic audit CSV export. It is not an external solver integration and remains non-certifying.

The latest verification increment adds solver-level comparisons against independently tabulated simply supported and fixed-fixed uniform-load beam solutions. The fixtures record SI units, global/local sign conventions, boundary conditions and numerical tolerances in `docs/STRUCTURAL_REFERENCE_BENCHMARKS.md`. They validate selected reactions and end actions only; they do not establish broad solver correctness or replace comparison against a second implementation.

Awatif remains a candidate for future cross-solver comparison, not a dependency: the reviewed upstream source/package version boundary and release-contract mismatch must be resolved before an adapter can be considered reproducible.


## Primary-source compatibility re-review (2026-11-11)

### Decision update

No external solver is approved for product runtime integration or automated cross-solver acceptance yet. Awatif remains the leading browser-runtime candidate, while PyNiteFEA is the strongest currently identified candidate for an independent CI-only comparison. Neither is wired into the product. The in-repository solver remains experimental and all engineering review gates remain in force.

### Awatif — browser-runtime candidate, blocked from reproducible integration

Reviewed upstream source commit: `c962730396ba9cc61b09c588130251f24d9383c6` (2026-10-15).

Primary-source findings:

- The upstream root and `components/package.json` at that exact commit both declare version `3.4.0` and MIT licensing. The root requires Node.js `>=22`; the component package exposes TypeScript source through `module`/`types: index.ts`, has no standalone package build, and depends on MathJS `^15.2.0`, Three.js `^0.183.2`, lit-html and vanjs-core. The root workspace uses Vite `^8.0.8`.
- The npm registry currently publishes `@awatif/components` at `3.2.0`, not `3.4.0`. The reviewed 3.4.0 source is a monorepo subdirectory rather than a separately published, built package. Installing the npm name would therefore not pin the reviewed source/API; installing the repository root would install the Awatif application, not a stable components-only package.
- This product's CI uses Node 22, so the upstream Node engine floor is compatible with CI. The app currently uses Vite 7 and Three.js 0.179.x, however, while the upstream workspace declares Vite 8 and Three.js 0.183.x. That is not automatically a runtime incompatibility, but it is an unverified source/dependency integration and must be tested before adoption.
- The TypeScript reference solver uses a six-DOF-per-node, two-node 3D frame stiffness assembly and MathJS sparse LU (`lup`/`lusolve`). The C++/WASM backend uses Eigen sparse LU and an Emscripten-generated wrapper. They are separate numerical backends and must be compared against each other and against external reference cases; the presence of both implementations is not proof that they agree.
- The reviewed API accepts nodal force vectors, returns deformed positions and local internal actions, and requires a separate reaction-recovery function. The adapter would have to map our canonical SI model into Awatif's indexed mesh/maps and map its separate outputs back to stable model IDs.
- The reviewed release flags cover four local bending rotations (My/Mz at start/end); this product models rx/ry/rz releases at both ends. Torsional release rx has no direct corresponding flag and must be rejected, not approximated. The reviewed solver API also has no explicit user roll parameter matching our member local-axis roll.
- Member point/distributed loads are not accepted by the reviewed nodal-load assembly function. Converting them to equivalent nodal loads would require a separately verified fixed-end-action correction during member-force recovery; simply inserting equivalent nodal loads would not preserve the same output contract.
- The reviewed API does not expose a verified condition estimate or stability certificate. Those diagnostics would remain the responsibility of a separate adapter/verification layer.
- The WASM wrapper depends on a generated Emscripten module. The upstream `build:wasm` command embeds a developer-specific absolute Eigen include path (`/Users/mohamed/Applications/eigen/`). A reproducible build therefore needs a pinned Emscripten/Eigen toolchain and a corrected portable build script, or an audited binary provenance/hash and browser smoke test.

**Awatif outcome:** keep it as the first browser-runtime prototype candidate, but do not add the npm package, Git dependency, vendored source or WASM binary until the exact distributable, API, dependency tree, toolchain, license notices and adapter parity tests are reproducible.

### PyNiteFEA — CI-only reference candidate

- PyPI lists PyNiteFEA `3.2.1`, released 2026-10-29, with MIT licensing and Python `>=3.11`. The upstream project README describes elastic 3D static analysis, P-Delta and modal analysis, member point/linearly varying distributed/nodal loads, load cases/combinations, member force/deflection diagrams, springs and plate elements. It documents a textbook-example regression suite in CI.
- This is a different implementation and language from the TypeScript solver, so it is a plausible independent CI comparison engine. It is not a browser runtime and should not be shipped in the client bundle.
- Before selecting it for automated comparison, pin the exact PyPI artifact and hash, inspect its release source and test conventions, prove identical units/axes/releases/load conventions on the target fixture set, and run parity tests in a separate Python CI job. Do not treat its own test suite as validation of this project's adapter.

### Other candidates retained as non-selected

- **Frame3DD:** plain ANSI C; supports static/dynamic 2D/3D frames and trusses, with direct-stiffness assembly and local member-force/global reaction outputs. Its upstream repository declares GPL-3.0. It may be technically portable to WebAssembly, but GPL obligations and a separate browser/adapter/toolchain effort make it a poor default for a closed-source/commercial distribution.
- **OpenSees:** mature C++ framework with broad structural/geotechnical analysis. The upstream `COPYRIGHT` file grants noncommercial educational/research use and internal-purpose use to other entities, and requires separate permission for commercial distribution. Do not embed or redistribute without a written licence decision.
- **PORTICO core** and **Stabileo** remain AGPL-3.0 candidates; no integration is approved without product/legal review of the applicable source/network obligations.

### Canonical model contract that any adapter must preserve

The current model contract is explicit and must remain the source of truth:

- Global coordinates: plan X maps to global X, elevation maps to global Y, plan Z maps to global Z; lengths are metres.
- Six global DOFs per node, ordered `ux, uy, uz, rx, ry, rz`; translations are metres and rotations radians.
- Material inputs: elastic modulus Pa, Poisson ratio dimensionless, density kg/m³ and optional strengths Pa. Section inputs: area m², second moments m⁴ and torsional constant m⁴.
- Supports are explicit booleans for all six DOFs. Member-end releases are explicit local `rx/ry/rz` booleans per end. Semi-rigid connections are rejected by the current solver.
- Load components are global XYZ: nodal forces N, nodal moments N·m, member line-load intensities N/m. Member loads can include normalized position/interval ratios and linearly varying end intensity.
- Result mapping must retain stable node/member IDs, global displacement/reaction components, local member-end actions/axes, applied load factors, equilibrium residual vectors and numerical diagnostics.

An adapter must reject unsupported input before calling a candidate engine. It must not silently drop torsional releases, member loads, local-axis roll, support DOFs, or result components. Equivalent nodal-load conversion and member fixed-end-force recovery require their own closed-form and equilibrium tests.

### Source provenance and pinned references

- Awatif repository and MIT licence: https://github.com/madil4/awatif
- Awatif reviewed source commit: https://github.com/madil4/awatif/tree/c962730396ba9cc61b09c588130251f24d9383c6
- Awatif component package manifest at that commit: https://github.com/madil4/awatif/blob/c962730396ba9cc61b09c588130251f24d9383c6/components/package.json
- Awatif TypeScript solver at that commit: https://github.com/madil4/awatif/blob/c962730396ba9cc61b09c588130251f24d9383c6/components/analysis/l-solver/getPositionsAndForces.ts
- Awatif WASM wrapper at that commit: https://github.com/madil4/awatif/blob/c962730396ba9cc61b09c588130251f24d9383c6/components/analysis/l-solver/getPositionsAndForcesCpp.ts
- Awatif local stiffness/release mapping at that commit: https://github.com/madil4/awatif/blob/c962730396ba9cc61b09c588130251f24d9383c6/components/analysis/l-solver/helpers/getLocalStiffnessMatrix.ts
- Published `@awatif/components` package: https://www.npmjs.com/package/@awatif/components
- PyNiteFEA upstream source/tests and MIT licence: https://github.com/JWock82/Pynite
- PyNiteFEA 3.2.1 package metadata: https://pypi.org/project/PyNiteFEA/3.2.1/
- Frame3DD upstream source and GPL-3.0 licence: https://github.com/hpgavin/frame3dd
- OpenSees upstream source and copyright terms: https://github.com/OpenSees/OpenSees/blob/master/COPYRIGHT

This review records a candidate decision only. No third-party solver dependency or source code has been added.


## Current upstream compatibility re-check (2026-11-12)

This check supersedes any implication that the Awatif application version, latest GitHub release tag and published npm component version are the same artifact.

### Awatif current source and distribution boundary

Reviewed current upstream main source files through GitHub contents API:

- Root package manifest commit: b95e67d9532ffd7d6e0af472e39e50b18694161a
- Components package manifest blob: a6093625bceaa92bbf96a61fd38d90e03edae81a
- TypeScript linear solver blob: 01d18cc6ac39644b130da65ea9cd85c4a6210025
- C++/WASM wrapper blob: 7c8091f4bfd6d6b2a58abe4ef690bae1c458a82d
- Local stiffness/release mapping blob: 29023344e0401ec1a03c01977002ea982b82ed89

Findings from these primary source files and the upstream release/npm pages:

- Current upstream README describes Awatif 3.4 as a browser tool for linear-static 3D frames, six DOFs per node, two-node beam elements, end moment releases, local axes, line meshing, point/distributed loads, load cases/combinations and supports. It identifies a C++/WASM solver plus a TypeScript reference implementation.
- Root and components package manifests both declare 3.4.0, MIT and ESM. The components package exports TypeScript source (index.ts) and its build script explicitly says there is no standalone package build. Its dependency ranges include MathJS ^15.2.0, Three.js ^0.183.2, lit-html ^3.3.2 and vanjs-core ^1.6.0.
- The root application manifest requires Node >=22 and Vite ^8.0.8. Its build:wasm script embeds a developer-specific absolute Eigen include path under /Users; this is not a reproducible portable WASM build command as checked.
- The GitHub releases page still lists v3.3.0 as the latest published release tag, while current main manifests declare 3.4.0. The npm registry page for @awatif/components reports 3.2.0. These are distinct source/release/registry versions; do not describe npm 3.2.0 as the published 3.4.0 component.
- The current product package manifest uses Vite 7 and Three.js 0.179.x; Awatif main uses Vite 8 and Three.js 0.183.x. This is a dependency/runtime integration delta requiring a deliberate compatibility test, not an assumed drop-in.
- Current TypeScript getPositionsAndForces accepts indexed mesh nodes/elements, nodal loads, supports, element properties and optional releases. It assembles sparse stiffness with MathJS LU and returns positions plus local internal-force maps. Reaction recovery is a separate API. The function signature does not represent this product's member point/distributed-load records.
- Current local stiffness release mapping remains four bending rotations [4, 5, 10, 11] (My/Mz at both ends). It does not represent all six local rotational release flags (rx/ry/rz at both ends); torsional releases must be rejected, not silently dropped.
- The current root dependency ranges for @awatif/ui and @awatif/components are *, and the component workspace does not create a standalone package build. A reproducible product adapter needs a source commit, dependency graph, generated WASM artifact/toolchain and complete licence/provenance record—not just the application version string.

**Decision remains unchanged:** Awatif is the leading browser-oriented prototype candidate, but no product dependency or adapter is approved. The current API has no direct member point/distributed-load contract, no direct torsional release mapping, separate reaction recovery, and an unverified runtime/toolchain boundary. No approximation is permitted until equivalent-load conversion and force recovery have dedicated closed-form and cross-engine tests.

### PyNiteFEA current package evidence

PyPI currently lists PyNiteFEA 3.2.1 (released 2026-10-29), MIT licence and Python >=3.11. Its project page describes 3D elastic static analysis, P-Delta and modal analysis, member point and linearly varying distributed loads, nodal loads, load cases/combinations, member response diagrams and support reactions. It is suitable for a separately executed CI reference experiment, not a browser bundle dependency. The release page reports no PyPI provenance attestation for the listed files, so pin the exact artifact SHA-256 and inspect the source archive before using it in a verification pipeline.

### Current candidate disposition

| Candidate | Current disposition |
|---|---|
| Awatif 3.4.0 source | Leading browser prototype candidate; blocked by release/package mismatch, Vite/Three delta, non-portable WASM build path and incomplete model-contract mapping |
| PyNiteFEA 3.2.1 | CI-only reference candidate; MIT/Python runtime, package hash/source review and sign/axis/release parity still required |
| Frame3DD | Technically relevant 2D/3D frame/truss solver; GPL-3.0 remains a redistribution constraint |
| OpenSees | Broad C++ framework; upstream copyright/use terms require separate legal approval before bundling or commercial redistribution |

Primary-source links:
- Awatif current README/root manifest: https://github.com/madil4/awatif and https://github.com/madil4/awatif/blob/main/package.json
- Awatif components manifest: https://github.com/madil4/awatif/blob/main/components/package.json
- Awatif current TypeScript solver: https://github.com/madil4/awatif/blob/main/components/analysis/l-solver/getPositionsAndForces.ts
- Awatif current C++/WASM wrapper: https://github.com/madil4/awatif/blob/main/components/analysis/l-solver/getPositionsAndForcesCpp.ts
- Awatif current local stiffness/release mapping: https://github.com/madil4/awatif/blob/main/components/analysis/l-solver/helpers/getLocalStiffnessMatrix.ts
- Awatif release tags: https://github.com/madil4/awatif/releases
- Published @awatif/components: https://www.npmjs.com/package/@awatif/components
- PyNiteFEA 3.2.1 metadata/source distribution: https://pypi.org/project/PyNiteFEA/3.2.1/
- PyNiteFEA upstream source and MIT licence: https://github.com/JWock82/Pynite
- Frame3DD upstream source/GPL-3.0: https://github.com/hpgavin/frame3dd
- OpenSees upstream copyright: https://github.com/OpenSees/OpenSees/blob/master/COPYRIGHT


PyNiteFEA 3.2.1 wheel artifact pin candidate (PyPI-listed SHA-256): 4b00443e29ca7bcc747676fc3fcc680888a610c809c29828154b20dd1b7d180f. This hash identifies the listed py3-none-any wheel only; it is not a provenance attestation. Before a CI harness is added, independently download/verify this artifact, inspect its source and license files, and record the source commit plus all transitive environment locks.


## PyNiteFEA artifact provenance re-check (2026-11-13)

A fresh check of the primary PyPI release page and upstream GitHub project changes the reference-harness readiness assessment:

- PyPI lists PyNiteFEA 3.2.1, uploaded 2026-10-29, MIT licensed, requiring Python >=3.11. The package page documents 3D elastic static analysis, nodal/member point/member linearly varying distributed loads and load combinations.
- The published wheel `pynitefea-3.2.1-py3-none-any.whl` has PyPI SHA-256 `4b00443e29ca7bcc747676fc3fcc680888a610c809c29828154b20dd1b7d180f`; the source archive `pynitefea-3.2.1.tar.gz` has SHA-256 `ed3200dfd04ce29fd1c03f0a9d5cc6a9ac58190e1742b0355efce4490f6241f1`.
- PyPI explicitly reports **no provenance attestation** for either file. The current upstream GitHub `main` pyproject manifest still declares package version 3.2.0, and the visible GitHub release history identifies 3.2.0 rather than a matching 3.2.1 source tag. The PyPI page's 3.2.1 changelog is useful evidence but does not by itself bind the uploaded artifact to an immutable source commit.
- The current upstream project requires Python >=3.11 and declares NumPy >=2.4 plus SciPy and other dependencies. It is therefore an isolated Python CI candidate, not a browser runtime or a product-bundle dependency.

**Disposition:** do not yet install or execute PyNiteFEA in the reference CI job. First download and inspect the exact sdist/wheel, compare their source trees and LICENSE to an immutable upstream commit, identify the exact release commit (or obtain a maintainer-verifiable mapping), and lock all transitive Python dependencies. The recorded PyPI hashes identify the release artifacts but do not replace source provenance. The existing Awatif browser candidate remains blocked by its separate package/WASM/API mapping issues. No external solver is approved or integrated in this increment.

Primary sources:
- PyPI PyNiteFEA 3.2.1 metadata, files, hashes, release date and provenance status: https://pypi.org/project/PyNiteFEA/3.2.1/
- Upstream PyNite project README, capability notes and 3.2.1 changelog: https://github.com/JWock82/Pynite
- Upstream current pyproject manifest: https://github.com/JWock82/Pynite/blob/main/pyproject.toml
- Upstream GitHub release history: https://github.com/JWock82/Pynite/releases


## Primary-source candidate recheck (2026-11-14)

The current upstream files were re-read directly from their repositories; no candidate dependency was added.

### Awatif 3.4.0 — browser candidate, still not adapter-ready

- Current upstream main package.json reports 3.4.0, MIT, ESM, Node >=22, Vite ^8.0.8, and wildcard dependencies on @awatif/components and @awatif/ui. The package manifest blob SHA observed in this review is b95e67d9532ffd7d6e0af472e39e50b18694161a; this is a file-blob identifier, not a source commit pin.
- Current README describes a linear-static 3D two-node frame, six DOF per node, point/distributed loads, end moment releases, local axes, C++/WASM solve and a TypeScript reference implementation. The repository's visible latest release tag remains v3.3.0, so source-main and released-package provenance must not be conflated.
- Reviewed components/analysis/l-solver/getPositionsAndForces.ts (blob SHA 01d18cc6ac39644b130da65ea9cd85c4a6210025) assembles a six-DOF/node reduced sparse system through mathjs lup/lusolve. Its released-DOF map in that result-recovery path is [4, 5, 10, 11], i.e. the two bending rotations at each end; the current adapter contract also has torsional rx releases. A direct mapping would therefore be lossy unless torsional releases are explicitly rejected or handled by a separately verified layer.
- The repository's Node 22+/Vite 8 baseline also differs from this application's current Vite 7 dependency/runtime configuration. The wildcard component dependencies and source-main/release mismatch prevent a reproducible package pin today.
- Decision: retain as the leading browser candidate, but do not integrate until an immutable source commit, exact published component versions and dependency tree, WASM build provenance, and complete SI/DOF/support/release/load/result mapping are verified.

Primary sources: https://github.com/madil4/awatif (README, package manifest, MIT licence); components/analysis/l-solver/getPositionsAndForces.ts at the repository's current main branch.

### PyNiteFEA 3.2.1 — independent CI reference candidate, provenance still blocked

- Current upstream main pyproject.toml now declares version 3.2.1, MIT, Python >=3.11, and dependencies matplotlib, numpy>=2.4.0, prettytable and scipy. This resolves the earlier observed source-manifest 3.2.0 / PyPI 3.2.1 discrepancy as of this review; the current upstream manifest blob SHA is a0bb6ebbff15365a7fdfe0345b18694d2f2c0a14.
- PyPI's 3.2.1 wheel SHA-256 is 4b00443e29ca7bcc747676fc3fcc680888a610c809c29828154b20dd1b7d180f; PyPI reports the upload date as 2026-10-29 and explicitly reports no provenance attestation for the wheel or source distribution.
- The current project is TypeScript/Vite/browser-first, whereas PyNite is a Python runtime with NumPy/SciPy dependencies. It is suitable only as an isolated CI/reference process, not a browser bundle.
- Decision: keep as the leading independent CI reference candidate, but do not install or trust the wheel as an acceptance oracle until its exact source commit/artifact relationship and reproducible environment are independently established. A checksum proves downloaded bytes match a known digest; it does not prove who built or published them.

Primary sources: https://github.com/JWock82/Pynite/blob/main/pyproject.toml; https://github.com/JWock82/Pynite/blob/main/LICENSE; https://pypi.org/project/PyNiteFEA/3.2.1/.

### OpenSees — not approved for product bundling

The upstream COPYRIGHT file permits non-commercial use by educational/research/non-profit entities and internal-purpose use by other entities; commercial distribution requires separate permission from the University of California. Do not bundle or redistribute it in this product without a written licence decision. Source: https://github.com/OpenSees/OpenSees/blob/master/COPYRIGHT.

No solver was selected or integrated in this increment. No project dependency or lockfile was changed. The application currently has no checked-in npm lockfile at the inspected branch, so full dependency-tree reproducibility remains a separate release blocker.



## Versioned adapter boundary and current upstream re-check (2026-11-15)

A candidate-neutral TypeScript adapter contract is now implemented in `src/domain/structural-frame-adapter-contract.ts` (contract v1). It serializes the canonical model into stable SI nodes, beam/column members, per-end rigid/pinned connection types and rx/ry/rz releases, six-DOF support masks, material/section provenance, and factor-scaled nodal/member loads. It also declares a candidate capability gate and validates ordered ID-based results, SI units, exact local axes including roll, released-end actions, numerical diagnostics, provenance and recomputed equilibrium flags. This is an interface and validator only; it does not contain or invoke a production external solver.

### Awatif primary-source re-check

On 2026-11-15, current upstream `main` manifests and source were read directly:
- Root manifest declares 3.4.0, MIT and Node >=22; root Vite range is ^8.0.8. Its `build:wasm` command still embeds a developer-specific absolute Eigen path.
- Components manifest declares 3.4.0/MIT but has no standalone package build; it exports TypeScript source and declares MathJS ^15.2.0 and Three.js ^0.183.2. The app's Vite 7 / Three.js 0.179.x tree is not a verified drop-in match.
- `getPositionsAndForces` accepts nodal load vectors, uses MathJS sparse LU and returns positions/internal-force maps. Reaction recovery is separate. The local stiffness helper maps four flexural releases [4,5,10,11], not torsional rx releases at both ends. The reviewed entry point does not directly represent our member point/distributed load records or local-axis roll.
- Outcome unchanged: no dependency, Git submodule, vendored source or WASM binary is integrated. The candidate fails the adapter's current capability gate unless a versioned build and lossless pre/post-processing implementation are independently proven.

Sources: https://github.com/madil4/awatif/blob/main/package.json; https://github.com/madil4/awatif/blob/main/components/package.json; https://github.com/madil4/awatif/blob/main/components/analysis/l-solver/getPositionsAndForces.ts; https://github.com/madil4/awatif/blob/main/components/analysis/l-solver/helpers/getLocalStiffnessMatrix.ts.

### PyNiteFEA 3.2.1 primary-source re-check

The upstream `pyproject.toml` currently declares PyNiteFEA 3.2.1, MIT, Python >=3.11, NumPy >=2.4.0 and SciPy. PyPI confirms the 2026-10-29 release and wheel SHA-256 `4b00443e29ca7bcc747676fc3fcc680888a610c809c29828154b20dd1b7d180f`, but explicitly says neither wheel nor sdist has provenance. The candidate remains CI-only, not browser runtime, and is not used as an acceptance oracle until immutable source/artifact provenance and model/sign/release/load parity are established.

Sources: https://github.com/JWock82/Pynite/blob/main/pyproject.toml; https://github.com/JWock82/Pynite/blob/main/LICENSE; https://pypi.org/project/PyNiteFEA/3.2.1/.

### Adapter verification and dependency blocker

Focused tests use a deterministic test double only. They verify input conversion, capability rejection, stable-ID result mapping, provenance/hash requirements, canonical rolled axes, released-end zero actions, residual vector/magnitude consistency, free-DOF count and mapper-recomputed equilibrium gates. They do not call an external solver and do not prove numerical equivalence.

The inspected app branch has no npm/pnpm/yarn/Bun lockfile; CI uses Node 22 and `npm install`. No dependency was added and no lockfile was fabricated. A reproducible lockfile/CI install change remains a separate controlled blocker. See `docs/STRUCTURAL_FRAME_ADAPTER_CONTRACT.md` for the full contract and fail-closed rules.



### PyNiteFEA source/API compatibility update (2026-11-15, supersedes the earlier API-gap wording)

The GitHub tag `3.2.1` resolves to immutable commit `cfd2cd75f4c8d7141f5cdff250d1362e67668393`. At that exact commit, `pyproject.toml` declares PyNiteFEA 3.2.1, MIT, Python >=3.11, and dependencies matplotlib, NumPy >=2.4.0, prettytable and SciPy; the tagged `LICENSE` is MIT. This gives a source-pinned candidate even though PyPI's 3.2.1 wheel/sdist have no provenance attestation. Do not use the un-attested PyPI wheel as an oracle; a future CI reference harness can build/install from the exact Git commit and pin its full Python tool/dependency environment.

The tagged API is substantially closer to the canonical contract than the earlier high-level review established:

- `FEModel3D.def_support` exposes all six global translational/rotational restraints.
- `FEModel3D.def_releases` exposes all 12 local end DOFs, including torsional `Rxi/Rxj`, both flexural rotations and translations. The current model uses only rotational releases; the adapter can set translational releases false and map rx/ry/rz directly.
- `FEModel3D.add_member` accepts cross-section rotation in degrees about local +X; convert canonical radians to degrees explicitly.
- `add_node_load` accepts global forces and moments. `add_member_pt_load` accepts global or local point-force/moment directions. `add_member_dist_load` accepts global or local line-load directions, linear start/end intensities and partial member intervals in length units. Global vector loads can be split into separate global X/Y/Z components; normalized interval/position ratios must be multiplied by the member length.
- `analyze_linear` is a first-order static solver with optional stability and statics checks and sparse SciPy solve support. It is Python/NumPy/SciPy, not browser-capable; use only as a separately executed CI reference engine.
- `Member3D.T` has a different vertical-member local-axis fallback from this project. The adapter must convert the complete local triad/end-action convention, not just copy PyNite's local components. PyNite's roll is degrees, while this model stores radians. Reactions, load signs and member-end-action signs still require fixture-by-fixture parity tests.

**Updated disposition:** PyNiteFEA 3.2.1 is now the strongest candidate for a CI-only independent reference harness. Its API can represent the current supported six-DOF beam/column, all rotational releases, supports and member-load contract with explicit conversion. It is not approved until a source-built CI environment pins Python/build tools and every runtime dependency, retains license/source provenance, and passes axial/cantilever/simply-supported/release/rotated/portal-frame comparisons including reactions and end actions. No adapter or package has been added in this PR.

Primary sources at the immutable tag commit:
- https://github.com/JWock82/Pynite/tree/cfd2cd75f4c8d7141f5cdff250d1362e67668393
- https://github.com/JWock82/Pynite/blob/cfd2cd75f4c8d7141f5cdff250d1362e67668393/pyproject.toml
- https://github.com/JWock82/Pynite/blob/cfd2cd75f4c8d7141f5cdff250d1362e67668393/LICENSE
- https://github.com/JWock82/Pynite/blob/cfd2cd75f4c8d7141f5cdff250d1362e67668393/Pynite/FEModel3D.py
- https://github.com/JWock82/Pynite/blob/cfd2cd75f4c8d7141f5cdff250d1362e67668393/Pynite/Member3D.py
- PyPI 3.2.1 artifact provenance and SHA-256: https://pypi.org/project/PyNiteFEA/3.2.1/


## PyNiteFEA 3.2.1 engine-specific input mapping (2026-11-16)

The immutable source review has progressed into a TypeScript input-plan serializer, without installing PyNite or adding a runtime dependency. The serializer pins version 3.2.1, source commit `cfd2cd75f4c8d7141f5cdff250d1362e67668393`, MIT licence and explicit `execution: not-executed` status. Its full mapping and verification scope are documented in [PYNITE_FEA_3_2_1_INPUT_MAPPING.md](./PYNITE_FEA_3_2_1_INPUT_MAPPING.md).

New implementation details:
- Converts canonical isotropic (E,\nu,\rho) to PyNite (E,G,\nu,\rho), deriving (G=E/[2(1+\nu)]); no anisotropic material behaviour is inferred.
- Maps canonical support order directly to PyNite DX/DY/DZ/RX/RY/RZ and maps exact local rx/ry/rz releases into the 12-flag end-release API, leaving translational releases false.
- Maps canonical global nodal/member load components through PyNite uppercase global directions. Normalized member point/distributed intervals become physical distances in metres.
- Retains unscaled source load-case loads and applies authored factors once through a single load combination.
- Reconciles PyNite's pinned-source local-axis basis with the canonical convention by calculating the member rotation offset from the actual geometry. This includes PyNite's distinct near-vertical fallback; a direct radians-to-degrees conversion would be wrong for those members.

The focused TypeScript tests validate the serialized plan and reconstruct the local-axis basis. They do not invoke the Python package or establish numerical parity. PyPI's published 3.2.1 artifacts still have no provenance attestation. The next safe step is a CI-only worker built from the immutable source commit with a complete hash-pinned Python environment, followed by independent result/reaction/member-action recovery and benchmark comparison. PyNite's documented first-order beam-column formulation does not include transverse shear deformation; the serializer does not model dedicated truss, spring, foundation, semi-rigid or nonlinear behaviour.

No external solver is approved for product/browser execution. Awatif remains the browser-oriented candidate; PyNite remains an isolated CI reference candidate. The in-repository solver and all mapped external results remain experimental and non-certifying.


## Candidate provenance and dependency-lock recheck (2026-11-19)

### PyNiteFEA source and lockfile

The selected PyNite source revision remains `cfd2cd75f4c8d7141f5cdff250d1362e67668393` (MIT, Python >=3.11, project version 3.2.1). Its immutable `pyproject.toml` blob is `a0bb6ebbff15365a7fdfe0345b18694d2f2c0a14`; it declares broad runtime dependencies (Matplotlib, NumPy >=2.4.0, PrettyTable and SciPy) and a setuptools >=77 build backend.

A primary-source inspection found that the `uv.lock` at that same pinned source commit is stale: blob `839295b6d0627a4fb6148fb138875e100c258426` records the local project as `pynitefea 3.2.0`, while the unchanged pyproject declares 3.2.1. Do not run `uv sync --locked` against that stale lock.

The current upstream commit `88787712a4b0ff2269d266dbef75612e7f8802a9` updates `uv.lock` (blob `1ea8d7cd9269efecb50b9b7d0c0527e2350efe43`) and records the project as 3.2.1. The pyproject blob SHA is identical at both commits, proving the dependency manifest did not change between the selected source revision and the lock-refresh commit. The refreshed lock records exact package versions, registry URLs and SHA-256 hashes; for its Python 3.11 marker set it resolves NumPy 2.4.6, SciPy 1.17.1, Matplotlib 3.11.1 and PrettyTable 3.18.0.

This permits a reproducible worker experiment to use the immutable PyNite source checkout at `cfd2cd7...` while consuming the separately pinned refreshed lock from `8878771...`, because both commits have the same pyproject blob. The worker should use Python 3.11, pin the uv executable/version, install locked project dependencies without building/installing the editable PyNite project, and import the pinned source checkout directly. This avoids an unpinned setuptools build-backend install. The upstream lock is broad (about 745 KB and includes optional/dev dependency groups), so a minimal worker lock should be derived and validated before product integration.

This resolves the earlier observation that no usable lock was visible at the pinned source revision, but does not yet provide a worker, a locally executed install, or numerical verification. The current Actions runner has repeatedly failed before job steps, and this environment cannot resolve github.com for a local checkout.

### Awatif browser candidate

At current upstream commit `c962730396ba9cc61b09c588130251f24d9383c6`, Awatif's manifest remains version 3.4.0, MIT, Node >=22, Vite ^8.0.8, and wildcard `@awatif/ui`/`@awatif/components` dependencies. Its WASM build script references an absolute developer-local Eigen path. The reviewed local stiffness release map condenses flexural rotational DOFs `[4, 5, 10, 11]`; it does not directly map the canonical torsional `rx` releases. These are reproducibility and model-parity blockers, so Awatif remains an evaluation candidate only, not an integrated engine.

Primary sources:
- [PyNite pinned source](https://github.com/JWock82/Pynite/tree/cfd2cd75f4c8d7141f5cdff250d1362e67668393)
- [PyNite refreshed lock commit](https://github.com/JWock82/Pynite/commit/88787712a4b0ff2269d266dbef75612e7f8802a9)
- [Awatif current source](https://github.com/madil4/awatif/tree/c962730396ba9cc61b09c588130251f24d9383c6)


## PyNite source revision refresh (2026-11-19)

The engine-specific model-plan source pin is refreshed from commit `cfd2cd75f4c8d7141f5cdff250d1362e67668393` to current upstream commit `88787712a4b0ff2269d266dbef75612e7f8802a9`, while retaining PyNiteFEA version 3.2.1 and MIT licensing.

Primary-source comparison shows nine commits between the revisions. The adapter's API/formulation files `FEModel3D.py`, `Member3D.py` and `Node3D.py` are unchanged. `Analysis._unpartition` was changed from repeated list-index lookup to vectorized NumPy placement by global DOF index, with a new upstream `Testing/test_unpartition.py` equivalence/edge-case suite. `BeamSegY.max_moment` now forwards the P-Delta flag; this is outside the adapter's first-order `analyze_linear` scope but is relevant maintenance evidence.

The refreshed source commit carries `uv.lock` blob `1ea8d7cd9269efecb50b9b7d0c0527e2350efe43`, with a 3.2.1 project entry. Its `pyproject.toml` blob is byte-identical to the earlier selected source commit. For the future CI-only worker, this gives a source/lock pair that can be pinned independently. The lock is broad and includes optional/development packages; derive a minimal worker lock and pin the uv executable before execution.

No numerical PyNite run is added by changing the metadata pin. The serializer tests remain authored but CI execution is blocked by the repository's runner startup failure. No browser runtime, numerical parity, stability or structural adequacy is claimed.

Primary sources:
- [Pinned PyNite 3.2.1 source at 8878771](https://github.com/JWock82/Pynite/tree/88787712a4b0ff2269d266dbef75612e7f8802a9)
- [Nine-commit source comparison](https://github.com/JWock82/Pynite/compare/cfd2cd75f4c8d7141f5cdff250d1362e67668393...88787712a4b0ff2269d266dbef75612e7f8802a9)
- [Upstream vectorized unpartition regression](https://github.com/JWock82/Pynite/blob/88787712a4b0ff2269d266dbef75612e7f8802a9/Testing/test_unpartition.py)
