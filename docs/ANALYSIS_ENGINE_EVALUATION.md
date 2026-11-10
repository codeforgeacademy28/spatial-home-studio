# Structural Analysis Engine Evaluation

**Status:** research and integration gate; no solver is enabled in the product yet  
**Review date:** 2026-11-10

## Decision

Use **Awatif 3.4.0** as the first candidate for a contained, frame-only linear-static prototype because its repository and component package declare the MIT licence, and its current scope includes linear-static 3D two-node frame elements with six degrees of freedom per node, end moment releases, local axes, supports, load cases and combinations. Do not treat this as approval to use its results for construction. Keep the engine behind a replaceable adapter and retain an independently implemented verification suite.

- Repository: https://github.com/madil4/awatif
- Reviewed source revision: `c962730396ba9cc61b09c588130251f24d9383c6`
- Reviewed package version: `3.4.0`
- Licence: MIT; retain the upstream copyright and licence notice if code is vendored.
- Relevant source: `components/analysis/l-solver/getPositionsAndForces.ts`, `getReactions.ts`, and the stiffness/transformation helpers.
- Upstream tests include cantilever, portal-frame and multi-storey frame cases, support reactions and a C++/WASM implementation alongside a TypeScript reference. These are useful regression fixtures, but their existence alone is not independent validation of our adapter.

## Alternatives reviewed

| Project | Relevant capability | Licence / decision |
|---|---|---|
| Awatif | Browser-oriented 3D linear-static frame solver; two-node beam elements, 6 DOF/node, releases, supports, load cases and combinations | MIT; preferred prototype candidate |
| PORTICO core | Browser 3D frame and area elements; static, modal, response-spectrum, P-Delta, buckling and nonlinear analysis | AGPL-3.0; do not embed without product/legal review of network-source obligations |
| Stabileo | Rust/WASM browser structural analysis; 2D/3D frames and trusses, shells, static/modal/buckling capabilities | AGPL-3.0; do not embed without product/legal review |
| OpenSees | Mature C++ finite-element framework for structural/geotechnical and natural-hazard response | Strong independent comparison/reference candidate; integration/build boundary needs separate evaluation |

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

## Independent verification gate

Before enabling results in the product, add tests against analytical solutions and an independent reference implementation:

1. Axially loaded bar and cantilever beam with closed-form displacement and reaction checks.
2. Simply supported beam under point and uniform loads, including shear/moment and deflection checks.
3. Portal frame with pin/roller supports and equilibrium checks.
4. Multi-storey frame, end releases, rotated members and mixed support restraints.
5. Global force and moment equilibrium: applied actions plus reactions within a declared numerical tolerance.
6. Mesh-refinement and coordinate-invariance tests where the element formulation supports them.
7. Singular mechanism, disconnected node, zero-length member, invalid material/section and unsupported load rejection tests.
8. Compare a curated benchmark set against OpenSees or another independently maintained solver; retain input files, solver versions, tolerances and result diffs.

A benchmark passing is necessary, not sufficient. A qualified structural engineer must review formulations, sign conventions, load combinations, applicable Indian and project-jurisdiction standards, and representative reports before any real-project use.

## Explicit non-claims

This evaluation does not integrate or certify a solver. A frame-only linear-static result cannot certify a complete building, foundations, slabs, walls, seismic performance, fire/egress, constructability or local code compliance. A clean solve is not proof of structural safety.
