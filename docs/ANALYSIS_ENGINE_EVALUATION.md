# Structural Analysis Engine Evaluation

**Status:** candidate research plus bounded adapter; numerical engine is not installed or enabled  
**Review date:** 2026-11-10

## Current decision

Awatif remains the primary candidate for a restricted linear-static 3D frame prototype, but it is **not approved for direct dependency integration yet**. The source-level API and numerical formulation have now been inspected at a fixed commit and a pure, fail-closed adapter boundary has been added. The upstream engine is injected, not imported, so no solver result can be produced by the application unless a caller supplies a separately verified implementation.

Pinned source reviewed: `madil4/awatif@c962730396ba9cc61b09c588130251f24d9383c6`.

The upstream component manifest at that commit declares version `3.4.0`, MIT, ESM and Node.js `>=22`. Its `components/index.ts` exports the TypeScript `getPositionsAndForces` and `getReactions` functions. However, the public npm page result available during this review reported `@awatif/components` 3.2.0; the 3.4.0 published artifact, exports and complete dependency tree were not verified. The repository's app uses a workspace-style layout and wildcard component dependency. **No package was added or dependency range left floating.** Resolve the release/artifact discrepancy and inspect the complete package tree before adding a pinned runtime dependency.

## Numerical formulation and browser suitability

The inspected TypeScript reference path is a browser-oriented, linear-static 3D two-node frame formulation with six global DOFs per node. Its local stiffness implementation contains axial `EA/L`, Euler-Bernoulli bending terms proportional to `EI/L^3`, and torsion `GJ/L`; it transforms and assembles the global stiffness, reduces restrained DOFs and solves with Math.js LUP/LU. The repository also contains a C++/WASM implementation, but its build script requires Emscripten and a developer-local Eigen include path. The TypeScript path is easier to inject and test in a browser bundle, but its dense global matrix approach is not yet assessed for realistic building-scale model sizes.

The source inspected does not provide a condition-number estimate or a separate internal-mechanism diagnostic. The LU failure/non-finite path is not an adequate stability diagnostic. The formulation is linear elastic and small-displacement; this evaluation does not establish P-Delta, buckling, nonlinear, seismic or design-code capability.

## Adapter compatibility findings

The new `src/domain/structural-solver-adapter.ts` reproduces and bounds the inspected API:

- Awatif node axes use global Z as vertical; project axes are mapped by the proper rotation `[X, Y, Z] → [X, -Z, Y]`.
- Global DOFs are `[Ux, Uy, Uz, Rx, Ry, Rz]`; support restraints and force/moment vectors are permuted consistently.
- Awatif uses kN and kN·m with metre geometry; E and G are converted from Pa to kN/m², while area and inertias remain m² and m⁴.
- The solver derives local axes from geometry. The adapter accepts only axis-aligned or Y/Z-swapped authored frames (with sign changes) and rejects arbitrary roll.
- Awatif releases are only `My/Mz` at each end. Torsional `rx` releases are rejected.
- The upstream helper converts distributed line loads using simple `qL/2` nodal forces without consistent fixed-end moments. The adapter rejects all member distributed loads.
- The public TypeScript result returns absolute positions and member-end actions; reactions are recovered by a separate function. Nodal rotations are not exposed and remain unavailable in the mapped result.

These are compatibility restrictions, not evidence that Awatif has passed the adapter's independent benchmark gates.

## Alternatives reviewed

| Project | Relevant capability | Licence / decision |
|---|---|---|
| Awatif | Browser-oriented 3D linear-static two-node frame solver, TypeScript reference and C++/WASM path | MIT in inspected source; primary prototype candidate, but package artifact/API pin and independent verification remain open |
| PORTICO core | Browser 3D frame and area elements; static, modal, response-spectrum, P-Delta, buckling and nonlinear analysis | AGPL-3.0; do not embed without product/legal review of network-source obligations |
| Stabileo | Rust/WASM browser structural analysis; 2D/3D frames and trusses, shells, static/modal/buckling capabilities | AGPL-3.0; do not embed without product/legal review |
| OpenSees | Mature C++ finite-element framework for structural/geotechnical and natural-hazard response | External reference candidate only after legal review; published licence restricts use by other entities to internal purposes and requires separate permission for commercial distribution of incorporated source |

Primary sources:
- Awatif source, manifest, API, formulation and MIT licence: https://github.com/madil4/awatif
- PORTICO core README/licence: https://github.com/jpreyes/portico-core
- Stabileo README/licence: https://github.com/lambdaclass/stabileo
- OpenSees documentation/licence: https://opensees.github.io/OpenSeesDocumentation/

## Existing project input blockers

The canonical model now carries explicit 3D nodes, supports, material and section properties, load cases/combinations, per-end rotational releases and user-controlled local-axis roll. However, not every authored model is representable by Awatif:

1. Torsional member-end releases are unsupported.
2. Arbitrary local-axis roll is not supported by the inspected geometry-derived transformation.
3. Distributed member loads cannot be passed exactly through the inspected public nodal solver API.
4. Semi-rigid spring stiffness, translational releases, foundations, slabs, walls, diaphragms, soil springs and shell elements are outside this adapter.
5. Section/material source provenance and manufacturer/standard verification are not yet enforced by the model.
6. The dense solver's practical model-size limits and numerical conditioning behavior are unmeasured.

The adapter rejects unsupported cases instead of silently approximating them.

## Independent verification gate

Before enabling solver results in the product:

1. Run the pinned engine on the independent axial-bar and cantilever closed-form fixtures.
2. Run simply supported point/UDL fixtures only after an exact consistent-load path is available; the current adapter rejects distributed loads.
3. Verify portal and multi-storey frames, rotated members, per-end releases and mixed supports.
4. Check global and per-node force/moment equilibrium and independently recover member-end actions.
5. Add singular stiffness, internal mechanism, ill-conditioning, disconnected-node and invalid-property fixtures.
6. Compare against a separately maintained reference solver under an approved commercial licence; do not bundle OpenSees without separate legal approval.
7. Obtain qualified structural-engineer review of formulations, sign conventions, combinations, applicable Indian/project-jurisdiction standards and representative reports.

A benchmark pass is necessary, not sufficient. A linear-static frame result cannot certify a complete building, foundations, slabs, walls, seismic performance, fire/egress, constructability or local code compliance.

## Explicit non-claims

The adapter does not integrate or certify a solver. A clean numerical solve or a zero global residual is not proof of structural adequacy. AI must not generate, modify or certify numerical results. Human engineering review remains mandatory.
