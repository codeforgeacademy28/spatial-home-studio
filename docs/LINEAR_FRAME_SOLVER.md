# Linear static 3D frame solver — implementation boundary

**Status:** experimental in-repository deterministic solver implementation. It is not an independently certified or independently validated structural solver.

## Solver candidate review and decision

Reviewed 2026-11-10:

- **Awatif 3.4.0** is the strongest browser-oriented candidate found. Its public repository describes a linear-static 3D two-node frame solver with six DOFs per node, end moment releases, local axes, point/distributed loads and a C++/WebAssembly implementation plus a TypeScript reference. Its repository and component package declare MIT licensing. Source reviewed at commit `c962730396ba9cc61b09c588130251f24d9383c6`; component package metadata reports version 3.4.0.
- The published npm package `@awatif/components` surfaced as version 3.2.0, not the reviewed 3.4.0 source. The current 3.4.0 source is a monorepo subdirectory with workspace-relative imports; direct npm installation would therefore silently select an older package/API, while a Git URL to the monorepo root is not a clean standalone dependency boundary. We did not add this dependency.
- The reviewed Awatif reference solver uses MathJS LU and the WASM solver uses Eigen sparse LU. Its public API returns positions/internal member actions; reaction recovery is a separate helper. It does not expose a verified condition-number/stability certificate through the reviewed adapter API. Its source uses a narrower four-flag bending-release contract (My/Mz at both ends) than this project's six local rotational release flags.
- **PORTICO core** is browser-based and advertises broader frame/area and nonlinear capabilities, but is AGPL-3.0. That is a material distribution/compliance decision for this product, so it was not adopted.
- **OpenSees** is a mature framework, but the reviewed OpenSeesJS npm wrapper is a Node native addon, not a browser WASM adapter; it is not the best fit for this browser-first runtime.
- Decision: do not add an unverified or mismatched binary/package dependency. Implement a small, explicit experimental in-repository linear frame engine with independent closed-form regression fixtures, while retaining solver-candidate provenance. Revisit Awatif only after a versioned 3.4 package/API is published or a reproducible source-vendoring and license/provenance process is approved.

## Implemented in this increment

`solveLinearStaticFrame(model, levels, loadCaseId)` builds a deterministic two-node 3D frame system from explicit structural nodes and member-end connections.

- Stable lexical ordering of node IDs, member IDs, support IDs and load IDs.
- Global axes are X = plan X, Y = elevation, Z = plan Z; coordinates are metres.
- Six global DOFs per node: translations in metres and rotations in radians.
- Explicit material/section properties only: E in Pa, Poisson ratio dimensionless, A in m², Iy/Iz/J in m⁴. No section/material defaults are inferred from drawn width/depth.
- Converts global member point forces (N) at an explicit normalized member position and linearly varying distributed-force intensities (N/m) over validated start/end ratios into local consistent nodal actions using linear axial and cubic Euler-Bernoulli Hermite interpolation; three-point Gauss-Legendre integration exactly integrates the degree-four load/interpolation product. An omitted end intensity means constant intensity. Nodal forces use N and nodal moments use N·m.
- Builds a right-handed local member triad with deterministic vertical-member fallback and user roll about local +X.
- Implements 3D Euler-Bernoulli axial, torsional and biaxial bending stiffness, explicit local rx/ry/rz end releases, and static condensation for released bending rotations.
- Applies six-DOF support restraints, estimates the 1-norm condition of a diagonally equilibrated reduced stiffness matrix using a deterministic computed inverse-column inverse-norm estimator, solves the reduced dense system using scaled partial-pivot Gaussian elimination, recovers support reactions and local member-end actions, and checks free-DOF and global force/moment residuals.
- Reports an estimated equilibrated condition number and a warning when it is unresolved or at least 1e10. This is a screening estimate, not a rigorous bound, condition certificate or stability assessment.
- Fails closed on incomplete connectivity, missing engineering properties, semi-rigid joints, unsupported member load targets, invalid models, mechanisms/singular reduced stiffness and models exceeding the dense solver DOF limit (default 360).

## Independent closed-form regression fixtures

The test suite includes independent formula comparisons for:
- Axial bar: `u = FL/(EA)`.
- Cantilever with tip transverse force: `δ = FL³/(3EI)`; member point force at distance `a` from the fixed end: `δ_tip = P a² (3L − a)/(6EI)`.
- Cantilever with uniform transverse line load: `δ = qL⁴/(8EI)`.
- Simply supported beam with central point force: `δ = PL³/(48EI)`, including equal support reactions.
- Singular/unrestrained mechanism rejection, explicit material/section requirements, torsional end-release behavior and dense-system size guard.

These are analytic formula regression tests. They do not independently validate the entire solver against a second production solver, experimental data or an accredited structural benchmark suite.

## Follow-on conditioning diagnostic increment (2026-11-10)

- Replaced the bounded Hager iteration with a computed inverse 1-norm by evaluating every inverse column from one LU factorization of the diagonally equilibrated reduced stiffness matrix. This avoids a known underestimation mode on small matrices. The result remains a floating-point diagnostic, not a stability certificate.
- Added exact known-spectrum regression cases (condition numbers 3 and 19), plus malformed and singular matrix rejection tests.

## CI verification snapshot (2026-11-10)

GitHub Actions run 42825438436 passed on commit af749294a02d7ed1316e9d2f18aeabf4bd242e09: dependency installation, npm audit (zero vulnerabilities), TypeScript typecheck, 44 test files / 334 tests, and production build. Vite transformed 2,178 modules and completed the build; it emitted an advisory that the existing minified JavaScript chunk exceeds 500 kB. This CI result verifies the repository's automated code checks, not independent structural-engineering validation.

## Authored load combinations (2026-11-10)

- `solveLinearStaticFrame` accepts the legacy load-case ID string, an explicit `{ kind: "load-case", id }` selection, or an explicit `{ kind: "load-combination", id }` selection.
- A combination expands its authored load-case factors in stable load-case-ID order. Nodal forces/moments, positioned member point forces and member distributed-load start/end intensities are all scaled before deterministic load-ID assembly.
- The result records the exact selection, nullable `loadCaseId` / `loadCombinationId`, and the sorted factor list used. A combination result never masquerades as a single load case.
- Negative factors are allowed when explicitly authored. Non-finite scaled load components fail with a stable `COMBINATION_LOAD_OVERFLOW` error. Unknown combinations/cases fail without returning results.
- The combination regression compares against independent closed-form cantilever superposition for a nodal tip force, an interior member point force and a linearly varying distributed load; it also checks support reaction, global equilibrium, factor-order determinism and legacy single-case compatibility.
- This is linear superposition only. No load factors are generated from IS 456, IS 875, IS 1893 or any other jurisdiction/standard; no design combination, envelope, accidental combination or code compliance is claimed. The project inspector now exposes a load-case/load-combination selector and explicit run action for this solver API. Load-case/load-combination authoring controls are not yet implemented in the inspector.

## Important limitations and release gates

- Linear first-order static analysis only; no geometric/material nonlinearity, P-Delta, buckling, dynamic/modal, seismic response spectrum, staged construction, temperature, settlement, spring supports or shell/plate elements.
- Straight prismatic two-node Euler-Bernoulli members only; shear deformation is neglected.
- Global member point forces at one normalized position and linearly varying member line loads over a full or partial member span are supported. Nonlinear/higher-order load distributions, thermal member loads and member-applied couples remain unsupported.
- One explicitly selected load case or authored load combination per solve. Combination factors are applied by linear superposition exactly as stored; the solver does not infer jurisdictional factors, generate design combinations or compute envelopes.
- Semi-rigid joints and rotational spring stiffness are unsupported and rejected.
- Foundations/soil and foundation flexibility are not included in the frame stiffness model.
- Dense solver is deliberately bounded (default 60 nodes / 360 DOFs). The scaled-pivot metric is not a matrix condition number. The computed inverse 1-norm estimate is computed on a diagonally equilibrated reduced matrix to avoid directly comparing translational and rotational SI scales; it is an estimate and may understate the true condition number.
- A nonsingular factorization and balanced residual do not establish internal/local stability, member capacity, serviceability, fire/seismic design, code compliance or structural adequacy.
- Independent comparison against a second solver (e.g. Awatif's TS/WASM reference on identical input), additional truss/frame/release benchmarks, browser worker/performance testing, and qualified structural-engineer review remain mandatory before production use.


## Primary-source provenance

- Awatif repository README and status: https://github.com/madil4/awatif/tree/c962730396ba9cc61b09c588130251f24d9383c6
- Awatif 3.4.0 component package metadata: https://github.com/madil4/awatif/blob/c962730396ba9cc61b09c588130251f24d9383c6/components/package.json
- Awatif TypeScript reference solver: https://github.com/madil4/awatif/blob/c962730396ba9cc61b09c588130251f24d9383c6/components/analysis/l-solver/getPositionsAndForces.ts
- Awatif WASM wrapper and release mapping: https://github.com/madil4/awatif/blob/c962730396ba9cc61b09c588130251f24d9383c6/components/analysis/l-solver/getPositionsAndForcesCpp.ts
- Awatif separate reaction recovery: https://github.com/madil4/awatif/blob/c962730396ba9cc61b09c588130251f24d9383c6/components/analysis/l-solver/getReactions.ts
- Published npm package metadata: https://www.npmjs.com/package/@awatif/components
- PORTICO core repository/license: https://github.com/jpreyes/portico-core
- OpenSees framework documentation: https://opensees.github.io/OpenSeesDocumentation/

The in-repository solver added here is original TypeScript code and does not import or vendor Awatif. Awatif is documented as a candidate/reference for a future independent cross-solver comparison; its MIT license does not make its numerical outputs independent verification by itself.


## Conditioning diagnostic CI verification (2026-11-10)

GitHub Actions run 42828679753 completed successfully on commit f087585f87e7e5578acdc55bcb2fcec968fab6fa. Dependency installation/audit, typecheck, unit tests and production build all passed. This verifies the automated code checks and regression assertion; it does not validate the Hager estimate against a broad matrix-spectrum benchmark set or independently validate structural response.

## Partial-span member distributed loads (2026-11-10)

- `StructuralLoad.startRatio` and `endRatio` optionally define the loaded interval as fractions of member length measured from its start. Omitted values mean 0 and 1. The interval must satisfy `0 <= startRatio < endRatio <= 1`.
- Consistent local nodal actions are integrated with two-point Gauss-Legendre quadrature. Since the Euler-Bernoulli axial and Hermite bending interpolation functions are at most cubic and load intensity is constant over the interval, this quadrature is exact for the element load vector up to floating-point roundoff.
- The solver rejects interval metadata on nodal loads, non-finite load components, member-target non-distributed load kinds, and invalid intervals.
- An analytical cantilever benchmark checks tip deflection for a partial transverse UDL using unit-load integration, plus vertical reaction and global equilibrium. This does not add trapezoidal, thermal or member point loads, and does not certify structural adequacy.


## Member point-force increment (2026-11-10)

- Added `StructuralLoad.positionRatio` for member point forces, measured from member start and required to be finite in [0, 1]. Point forces are global XYZ components in newtons.
- Assembles consistent local nodal actions using the linear axial interpolation and cubic Euler-Bernoulli Hermite bending functions; the member load passes through the same end-release condensation and action-recovery path as distributed loads.
- Rejects missing/out-of-range point positions, point-force interval metadata, distributed-load point positions, member-applied moments and distributed forces targeting nodes.
- Added a cantilever interior point-force closed-form tip-deflection benchmark, reaction/equilibrium assertions and invalid-position tests. This remains a first-order linear frame formulation and is not an independent solver validation.


## Linearly varying member distributed loads (2026-11-10)

- `StructuralLoad.components` defines the global XYZ line-load intensity at the start of the loaded interval; optional `endComponents` defines intensity at the end. Both use N/m. Omitted `endComponents` preserves uniform-load behavior.
- Uses three-point Gauss-Legendre integration of linearly interpolated intensity times the cubic Euler-Bernoulli Hermite functions. The product is degree four, so this quadrature is exact up to floating-point roundoff for the supported linear intensity profile and partial interval.
- Adds a cantilever full-span linearly varying transverse-load analytical deflection benchmark, reaction/equilibrium assertions, canonical-model validation and DTO-preservation tests.
- The Structural Data panel exposes a start/end intensity editor. This is a load-input authoring control, not code-compliant load generation; manual browser/device acceptance remains outstanding.


## Load-combination CI verification (2026-11-10)

GitHub Actions PR run 42836585563 passed on commit 3df4b75f61d03492b5e0bb1efe3487ed1af9c956: dependency installation, npm audit (zero vulnerabilities), TypeScript typecheck, 44 test files / 345 tests, and production build. Vite transformed 2,178 modules and completed in 8.54 s. It emitted the existing bundle-size advisory (1,595.26 kB minified, 464.86 kB gzip); the build succeeded. GitHub also emitted a non-fatal Node.js 20 deprecation warning for checkout/setup-node actions. This CI result verifies automated software checks and regression fixtures, not independent structural-engineering validation.


## Inspector analysis workflow (2026-11-10)

- Added an explicit selector for already-authored load cases and load combinations in the Structural inspector. Options are deterministically ordered by their stable UI keys; selection IDs are encoded/decoded without conflating load cases and combinations.
- Added an explicit **Run experimental analysis** action. It invokes the existing solver against the current canonical structural model and current storey list; solver validation remains authoritative and failures are shown without rendering fabricated results.
- Results display the solved node/member counts, free DOF count, computed equilibrated condition estimate, global force/moment residuals, non-zero support reactions, local member-end actions and the exact applied combination factors.
- The panel labels units (m, rad, N, N·m, SI) and explicitly states that equilibrium/tolerance and numerical factorization do not certify stability, strength, serviceability, safety or code compliance. The solver result remains experimental and professional review is mandatory.
- Results are invalidated when the structural model changes or the selected input is changed. No result is persisted as a model property.
- Load-case/load-combination authoring, material/section editing, support/node/connection authoring and browser/device acceptance remain outstanding. The selector is intentionally empty when the project has no authored analysis inputs; it does not synthesize loads or defaults.

## Deterministic analysis-result CSV export (2026-11-10)

- The inspector can export the currently displayed solver result as a UTF-8 CSV snapshot. The export records analysis kind/ID, exact applied load factors, SI units, experimental stability label, equilibrium status/residual magnitudes, free DOF count and numerical conditioning metrics.
- Node records include translational displacement (m), rotation (rad), support reaction force (N) and moment (N·m). Member records include local start/end actions (N, N·m) and the three local-axis basis vectors.
- Node and member rows are sorted by stable element ID. Numeric values use deterministic JavaScript number serialization; non-finite values reject export rather than becoming blanks. Text cells are quoted and spreadsheet formula-leading model identifiers are neutralized.
- Export is a snapshot of the exact solver result, not a design report, code check or safety certificate. It carries the same experimental/non-certified limitation as the in-app analysis.
- Previous results are invalidated when either structural model data or storey definitions change. Browser/device download behavior has not yet been acceptance-tested.


## Complete solver audit metadata in CSV (2026-11-10)

- Extended each exported row with the solver engine and status, exact condition-estimate method, conditioning warning, scaled-pivot interpretation note and the solver's explicit limitation list.
- Export now includes the maximum free-DOF force/moment residuals and each component of the global force and moment residual vectors, in addition to their magnitudes and pass/tolerance flag.
- The audit fields are repeated on node/member rows so filtering or extracting individual records does not detach engineering limitations and diagnostics from the result record. The metadata-only row remains available for an analysis with no entity rows.
- CSV schema remains deterministic with fixed-width records; identifiers and audit text are quoted and formula-neutralized, while non-finite numeric values fail closed.
- This improves traceability only. It does not add independent validation, code checking, engineering approval or a structural safety claim.


## Independently sourced reference fixtures (2026-11-11)

- Added solver-level comparisons for simply supported and fixed-fixed prismatic beams under full-span uniform load. The test fixtures use the separate closed-form oracle module and public beam-reference formulas; the solver is not used to generate its own expected values.
- Checks include both vertical support reactions, simple-support zero end moments, fixed-end moment magnitudes, a simply-supported midspan moment recovered independently from statics, and the solver's global equilibrium flag.
- The reference model is a 4 m beam with E = 200 GPa, Iz = 1.2e-5 m^4 and a 2 kN/m downward global-Y load. The beam runs along global +X; the selected local axes place local +y along global +Y and local +z along global +Z.
- Comparison tolerance is max(1e-7 in the result unit, 1e-8 times the reference magnitude); simple-support end moments use an absolute 1e-7 N·m tolerance.
- These are analytical beam-reference comparisons, not cross-solver validation. The full 3D frame solver remains experimental, and independent reference-engine comparison plus qualified engineering review remain release gates.


## CI verification (2026-11-11)

GitHub Actions run [42955820855](https://github.com/codeforgeacademy28/spatial-home-studio/actions/runs/42955820855) passed on commit `d33d665223decfc6e56e5281c5994c3bbc5de44d`:

- Dependency installation and npm audit: **0 vulnerabilities**; high/critical gate passed.
- TypeScript typecheck: passed.
- Unit tests: **46 test files / 355 tests passed**.
- Production build: passed; 2,181 modules transformed in 7.83 s.
- Existing non-blocking bundle advisory remains: JavaScript output 1,624.61 kB minified / 474.38 kB gzip, above the configured 500 kB chunk warning threshold.
- A non-fatal Node.js `punycode` deprecation warning was emitted during CI cleanup.

These checks verify the automated software regression suite, not independent cross-solver validity, structural adequacy or professional approval. Browser/device acceptance remains outstanding.


## Simply supported midspan point-load reference integration (2026-11-11)

- Added a two-member, three-node simply supported beam fixture with an explicit 2 kN downward global-Y nodal point load at the shared centre node.
- The solver is compared against the separate closed-form oracle for both 1 kN support reactions, 2 kN·m midspan bending moment and the 4 m beam's midspan displacement (SI units).
- The centre displacement is an actual solved DOF because the beam is split into two members at midspan; the moment is checked from both adjacent member-end actions. The support reaction sum is also checked against the applied point load.
- This exercises shared-node stiffness assembly and point-load transfer across adjacent elements. It does not add a new element formulation or validate arbitrary multi-member frames.


## CI verification for the midspan point-load increment (2026-11-11)

GitHub Actions run [43032369065](https://github.com/codeforgeacademy28/spatial-home-studio/actions/runs/43032369065) completed successfully on commit `8e6270009c7566c78e67b68270988203732e737c`:

- Dependency installation completed; npm audit reported **0 vulnerabilities**, and the high/critical vulnerability gate passed.
- TypeScript typecheck passed.
- Vitest: **46 test files / 356 tests passed** (including the new two-element midspan point-load reference test).
- Production build passed; 2,181 modules transformed in 5.96 s.
- Existing non-blocking bundle advisory remains: JavaScript output 1,624.61 kB minified / 474.38 kB gzip, above the configured 500 kB warning threshold.
- Non-fatal warnings remain for Node.js `punycode` deprecation and GitHub Actions actions/checkout@v4 and setup-node@v4 targeting Node.js 20 while the runner forces Node.js 24.

This run verifies the code at commit `8e6270009c7566c78e67b68270988203732e737c`; it does not establish independent cross-solver validation, structural adequacy or safety. The subsequent documentation-only updates are checked by the current PR run separately.


## Interior member point-load reference fixture (2026-11-12)

- Added an independent closed-form oracle for a cantilever carrying a transverse point load at a normalized interior member position.
- The 3 m cantilever uses a 1 kN global −Z point force at 0.4L (1.2 m), E = 200 GPa and Iy = 8×10⁻⁶ m⁴. The reference tip deflection is 0.00117 m, tip rotation 0.00045 rad, fixed shear 1,000 N and fixed moment 1,200 N·m.
- The solver test now compares tip displacement/rotation, support force/moment and recovered member-start moment against the separate oracle, and requires the free-DOF/global force and moment residuals to remain within configured tolerances.
- The oracle rejects non-finite or out-of-range normalized load positions rather than extrapolating.
- This improves verification of the existing member-point-load equivalent-load and force-recovery path; it does not add a new element formulation or establish cross-solver validity.


## CI verification for the interior member point-load increment (2026-11-12)

GitHub Actions run [43231649746](https://github.com/codeforgeacademy28/spatial-home-studio/actions/runs/43231649746) completed successfully on commit c43144ea077a7cdc14c9107c0df5e0546761c2a2:

- Dependency installation completed; npm audit reported 0 vulnerabilities and the high/critical dependency gate passed.
- TypeScript typecheck passed.
- Vitest: 46 test files / 357 tests passed, including the new cantilever interior member point-load oracle comparison and range-validation regression.
- Production build passed; 2,181 modules transformed in 5.69 s.
- Non-blocking bundle warning remains: JavaScript output 1,624.61 kB minified / 474.38 kB gzip, above the 500 kB chunk advisory threshold.
- Non-fatal Node.js punycode deprecation and GitHub Actions Node.js 20-to-24 migration warnings remain.

This verifies the repository CI suite for the recorded commit. Browser/device acceptance, independent second-solver parity and qualified engineering review remain outstanding; this CI result is not a structural safety or adequacy certification.


## Per-member end-action free-body equilibrium diagnostics (2026-11-13)

The solver now checks each recovered member's local end actions against the member's consistent equivalent nodal load before publishing its result:

- Local end action order is `[Fx, Fy, Fz, Mx, My, Mz]` at both member ends, in N and N·m.
- The member residual adds start/end resisting actions to the original local equivalent nodal load vector.
- Force balance is checked component-wise in the member's local axes.
- Moment balance is checked about the member start, including the moment arm of end forces and equivalent end-load forces over the member length.
- Each member result exposes the local force/moment residual vectors, their magnitudes and a tolerance flag. Analysis-level diagnostics expose the maximum member residuals and aggregate member-action pass flag.
- The overall equilibrium flag now requires free-DOF residuals, global force/moment balance and every member free-body check to satisfy the configured absolute SI tolerances.

This is a recovery/load-conversion consistency check based on the current element stiffness, equivalent-load and recovered-action calculations. It is not a second solver, an independent certification of the element formulation, a stability proof or a structural safety check. The default solver remains experimental and non-certifying.

The structural CSV now exports per-member residual vectors/magnitudes and the aggregate member-action flag. Its metadata row was also corrected so audit values align with their named CSV header columns; every output row is checked against the fixed schema width before serialization.

Focused regression assertions cover axial, cantilever, partial and varying member loads, interior member point loads, split simply-supported members, local-axis roll, released end rotations and authored combinations. GitHub Actions run [43438106829](https://github.com/codeforgeacademy28/spatial-home-studio/actions/runs/43438106829) passed on commit `653b746bd3509ef44d8cabb78008a4fd3c3da5ee`: dependency install/audit (0 vulnerabilities), high/critical gate, TypeScript typecheck, 46 test files / 359 tests, and production build (2,181 modules, 5.80 s). The build still emits a non-blocking 1,626.44 kB minified / 474.86 kB gzip JavaScript chunk warning; Node.js `punycode` and GitHub Actions Node.js 20-to-24 migration warnings remain. Browser/device acceptance and independent cross-solver verification are outstanding.


## Diagonal-member coordinate-mapping regression (2026-11-14)

A new solver regression rotates the same 2 m, 1,000 N axial-tension member through 45°, 90° and 135° in the global plan X/Z plane. The independent reference is \(PL/(EA)\), with SI inputs (N, m, Pa, m²). It compares global tip translations and fixed-base reactions against the rotated axial response, checks the recovered local member axis and axial end actions, and requires member and global equilibrium checks to pass.

This is a coordinate transformation/result-mapping regression for horizontal plan-diagonal members. The model's current beam/column geometry does not author arbitrary spatially inclined members, so no such capability is implied. The in-repository solver remains experimental and this fixture is not independent second-solver validation or an engineering approval.


### Verification record for diagonal coordinate mapping (2026-11-14)

GitHub Actions run [43601722545](https://github.com/codeforgeacademy28/spatial-home-studio/actions/runs/43601722545) passed on commit dbc0c5828a577c7f5f28e0008bc52791072ddf90: dependency installation, npm audit (0 vulnerabilities), high/critical dependency gate, TypeScript typecheck, 46 Vitest files / 360 tests and production build (2,181 modules, 6.82 s). Browser/device acceptance and independent solver comparison remain outstanding.



## Versioned external solver adapter boundary (2026-11-15)

- Added `src/domain/structural-frame-adapter-contract.ts`, contract v1, as an engine-neutral SI boundary; no third-party solver is selected or invoked.
- Canonicalizes node/member order by stable lexical ID, global XYZ coordinates, six DOFs in ux/uy/uz/rx/ry/rz order, all six support flags, per-end connection types and all rx/ry/rz releases, local-axis roll, explicit material/section properties, and source-aware nodal/member loads with authored combination factors applied deterministically.
- Rejects foundations, foundation connections and semi-rigid joints instead of silently omitting or approximating them. A candidate capability gate checks every required DOF, release, load form, local roll, reaction, member-end-action and canonical-axis capability before `solve` is called.
- Requires immutable source revision, SPDX license expression and executable SHA-256 for mapped results. The result mapper checks stable node/member IDs/order, exact SI, finite vectors, local-axis orthonormality/right-handedness and exact canonical roll convention, released rotational actions, residual vector/magnitude consistency, and the free-DOF count derived from six-DOF support masks. It recomputes per-member and aggregate equilibrium pass/fail from returned residuals and explicit SI tolerances.
- The adapter runner wraps candidate exceptions in a deterministic error code and never returns fabricated zero results. Mapped output remains `experimental-unverified` / `not-certified`.
- Tests use a deterministic test double; no external engine numerical comparison is claimed. Awatif remains blocked by current API/release mapping gaps and non-portable WASM build provenance; PyNiteFEA remains a CI-only candidate blocked by missing PyPI provenance and source/artifact mapping.
- The application branch has no checked-in package lockfile; CI uses Node 22 and `npm install`. No dependency was added and no lockfile was fabricated.
- Focused verification is recorded in `docs/STRUCTURAL_FRAME_ADAPTER_CONTRACT.md`; actual GitHub CI outcome is recorded after the PR run.



### PyNiteFEA candidate API re-review (2026-11-15)

The immutable Git tag `3.2.1` resolves to commit `cfd2cd75f4c8d7141f5cdff250d1362e67668393` (tagged manifest: version 3.2.1, MIT, Python >=3.11). Primary source inspection confirms PyNite exposes all six support DOFs, all 12 member-end release flags including torsion, degree-based member roll, global/local nodal/member point loads, partial linearly varying member loads and first-order linear analysis with optional stability/statics checks. This supersedes the earlier statement that its API was not yet established for the full load/release contract.

PyNite is now the strongest CI-only independent reference candidate, not a browser runtime. A future adapter must convert roll radians to degrees, normalized member load positions/intervals to metres, vector loads into its directional load channels, map rx/ry/rz to its rotational release parameters, and normalize its distinct vertical-member local-axis and member-action sign conventions. The PyPI 3.2.1 artifacts still lack provenance attestations; build from the immutable source commit and pin the Python/build/dependency environment instead of using the un-attested wheel. No external adapter or dependency has been added in this increment.



### Adapter contract CI record (2026-11-15)

GitHub Actions run [43722204057](https://github.com/codeforgeacademy28/spatial-home-studio/actions/runs/43722204057) passed on commit `8560f47c3a983afc8ee6969e5c805153c91fe2dc`: npm audit 0 vulnerabilities, high/critical gate passed, TypeScript typecheck passed, 47 test files / 377 Vitest tests passed, production build passed (2,181 modules, 8.95 s). The initial run found one test assertion sensitive to IEEE negative zero in factor-scaled loads; the adapter now canonicalizes negative zero before returning the canonical SI input. No external solver was invoked and browser/device acceptance remains outstanding.
