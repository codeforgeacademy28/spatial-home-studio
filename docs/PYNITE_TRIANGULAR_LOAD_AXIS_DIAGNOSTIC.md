# PyNite triangular-load direction diagnostic

## Finding from the corrected PR #310 CI run

The original differential test attempted to compare global `FY` with member-local `Fy` by submitting both through the Spatial Home Studio worker adapter. The second submission never reached PyNite: `worker.validate_plan` intentionally accepts only global distributed-load directions `FX`, `FY`, and `FZ`. The worker raised `INVALID_MEMBER_DIST_LOAD` for lowercase `Fy`.

This is a boundary-contract rejection, not evidence of a PyNite global/local transformation discrepancy. The adapter's serialized model-plan contract is global-axis-only; a raw-engine comparison must construct equivalent FEModel3D models directly, outside `execute_plan`, and compare results without weakening the production input contract.

## Corrected regression

The follow-up test now asserts that a lowercase member-local direction is rejected deterministically with `INVALID_MEMBER_DIST_LOAD`. It does not claim global/local equivalence and does not call a solver with an input the adapter does not support.

## Independent triangular-load failure remains

Fixture H remains failed/unverified. The prior pinned worker run #47660756998 executed 38 tests: 36 passed, one error (the invalid diagnostic input described above), and one closed-form failure. The latter measured tip vertical displacement `-0.009777777777777785 m` against the independent Euler–Bernoulli reference `-0.014666666666666666 m` (33.33% relative discrepancy).

The statics output for the global-Y triangular load reported a global-Y resultant/reaction pair and a global-Z moment/reaction pair, consistent with a transverse load acting about the Z axis. The displacement discrepancy is still unexplained. Do not change the oracle or tolerance to hide it.

## Next diagnostic required

Build a minimal direct-PyNite test using the pinned `FEModel3D` API, bypassing only the SHS adapter validation for the purpose of a controlled source-level experiment. Compare:
- a global `FY` load;
- the corresponding member-local `Fy` load;
- the resulting local member-end actions and global nodal response.

That experiment must be kept separate from the worker contract test. If direct PyNite shows equivalence, investigate the distributed-load fixed-end action formulation, section inertia/local-axis orientation and response extraction. If it differs, preserve component-level evidence and trace the exact pinned implementation before modifying the adapter.

## Provenance and boundary

The worker remains pinned to PyNiteFEA 3.2.1 at immutable revision `88787712a4b0ff2269d266dbef75612e7f8802a9`, MIT. The application model-plan contract uses SI units and global load directions only. No runtime dependency, production solver mapping, expected analytical value or tolerance is changed.

This diagnostic is not proof of arbitrary 3D load transformation, structural stability, member adequacy, code compliance or safety. Qualified structural-engineer review remains mandatory.


## Direct-engine comparison added (2026-12-08)

A separate regression constructs two otherwise identical models directly through the pinned PyNiteFEA 3.2.1 FEModel3D API, bypassing only the Spatial Home Studio worker's intentional global-only request validation. One model receives a full-span linearly varying global FY load and the other receives the corresponding member-local Fy load. It compares all six free-node displacement/rotation components plus all twelve local and all twelve global member-end action components.

The test uses a 4 m global-X member, the same SI material/section values as Fixture H, a fixed i-end, and an explicit zero-to-1,500 N/m triangular load. It does not modify the production adapter, its global-only direction contract, Fixture H's closed-form oracle or tolerance. The comparison has been authored but has not yet executed on CI; no equivalence result is claimed. If it passes, investigate the pinned fixed-end action formulation, section-axis inertia mapping and result extraction. If it fails, preserve component-level differences for source tracing.

The test is pinned to immutable source revision 88787712a4b0ff2269d266dbef75612e7f8802a9 (MIT). It is a diagnostic only and does not establish structural adequacy or safety.


## Direct-engine test execution correction (2026-12-09)

The first direct-engine CI attempt reached PyNite and completed both analyses, but the diagnostic errored while serializing member action values: the pinned API returns NumPy-backed scalar arrays that cannot be passed individually to `float()`. The test now normalizes each complete result vector with `numpy.asarray(..., dtype=float).reshape(-1)` before converting its entries. This changes test-side extraction only; no solver input, model contract, production adapter, analytical oracle, or tolerance changes. The same CI attempt still independently failed Fixture H at -0.0097777778 m versus -0.0146666667 m. The direct global/local comparison therefore remains unverified until this corrected test executes.

## Root cause isolated (2026-12-10)

The corrected direct-engine comparison executed successfully in pinned worker run #48320275617: global FY and member-local Fy produced component-equivalent free-node displacement/rotation vectors and local/global member-end action vectors for the horizontal member. This rules out a global-versus-local direction mismatch for this specific axis-aligned diagnostic case; it does not establish equivalence for arbitrary orientations or authored roll.

The remaining Fixture H discrepancy was traced to an arithmetic error in the benchmark input, not to PyNite's load transformation. The fixture supplied an LC1 endpoint intensity of -1000/1.5 N/m while also applying an LC1 combination factor of 1.5. The combined endpoint intensity is therefore -1000 N/m, not -1500 N/m. The independent closed-form oracle correctly used -1500 N/m, so the old 2/3 displacement ratio was exactly the unintended load scaling ratio.

The fixture now supplies -1000 N/m to LC1 and retains the 1.5 combination factor, yielding the intended combined endpoint intensity of -1500 N/m. The analytical displacement, rotation, reaction and root-moment equations and their tolerances are unchanged. This is a correction to benchmark input arithmetic; the corrected test must still pass pinned CI before the benchmark is marked verified.

Run #48320275617 executed 39 worker tests: 38 passed and Fixture H failed before this correction. The direct global/local diagnostic passed. No post-correction worker result is available yet. Application CI run #48320275482 passed dependency installation, audit and TypeScript typecheck, then failed its unit suite (501 passed, 4 failed); production build was skipped. Those unrelated application failures remain open.

The worker remains pinned to PyNiteFEA 3.2.1, immutable source revision 88787712a4b0ff2269d266dbef75612e7f8802a9, MIT. No runtime dependency or production adapter behavior changed. Engineering review remains mandatory; no safety, adequacy, code-compliance or certification claim follows from this benchmark.


## Load-combination scaling boundary regression (2026-12-11)

The corrected Fixture H worker run #48566666882 completed successfully: the pinned-source verification, pinned runtime installation, and complete real-PyNite worker/analytical benchmark step all passed. This verifies the corrected triangular-load benchmark on that commit, including its unchanged closed-form oracle and tolerances.

A separate adapter-boundary regression now asserts that characteristic member-distributed-load intensities are forwarded unchanged to `add_member_dist_load`, while the authored load-combination factor is supplied exactly once through `add_load_combo`. This guards against repeating the Fixture H arithmetic defect in future adapter changes: the adapter must neither pre-scale load-case values nor omit the solver combination factor. The fake-model test verifies conversion/forwarding semantics only; the pinned real-engine benchmark remains the evidence for numerical response.

Application CI run #48566666812 completed dependency installation, audit/vulnerability gates and TypeScript typecheck successfully, then failed the unit-test step; the production build was skipped. No application-wide green CI is claimed. The current worker run does not establish numerical conditioning, internal mechanism detection, buckling, second-order response or design-code compliance. Human engineering review remains mandatory.


## Non-finite result fail-closed regression (2026-12-12)

A worker boundary regression now injects a NaN nodal displacement from a fake solver model and asserts that the JSON-line request handler returns the deterministic `INVALID_NUMBER` error without a partial `result` object. The production mapper already validates every displacement, reaction and member-action scalar before serialization; this test protects that boundary against future changes that might accidentally emit non-standard JSON or partial numerical output. This is a fake-model protocol test, not evidence of solver numerical stability.

Latest PR #320 head CI on 2026-12-11:
- Pinned PyNite workflow #48801496815: completed successfully. Immutable source verification, pinned runtime installation and the complete real-PyNite worker/analytical benchmark step all passed.
- Application CI #48801496873: failed. Dependency installation, audit/vulnerability gate and TypeScript typecheck passed; Vitest reported 501 passed and 4 failed; production build was skipped. Failures include DXF coordinate serialization assertion, storey-duplication undo, MEP error precedence, and structural-analysis client handling of an invalid gateway response (HTTP 502).

The application failures are outside this worker-only branch and are not represented as solver regressions. No application-wide build/test success is claimed. The worker's stability/statics flags and benchmark results do not establish matrix conditioning, internal-mechanism completeness, buckling, second-order response, design-code compliance or structural adequacy. Human engineering review remains required.


## Complete non-finite result-channel regression (2026-12-13)

The worker protocol tests now exercise non-finite values across every serialized result family: nodal displacement, support reaction, local member-end action, and global member-end action. NaN displacement and reaction values must return `INVALID_NUMBER`; non-finite local/global action vectors must return `INVALID_SOLVER_RESULT`. Every case asserts that the protocol response contains no partial `result` payload. The tests use injected fake solver objects and verify fail-closed mapping/serialization only; they do not simulate matrix conditioning or prove that the finite-element solution is physically valid.

The production adapter was not changed. No solver dependency, unit convention, DOF mapping, release mapping, support mapping, load conversion, numerical tolerance, or public contract changed. The pinned PyNite analytical benchmark evidence remains the successful parent run #48984599519. The application workflow #48984599542 completed dependency installation, audit gates and TypeScript typecheck, then failed unit tests; production build was skipped. No application-wide green result is claimed.


## Strict numeric member-action vector typing (2026-12-14)

The member-action vector mapper now rejects booleans and string values even when Python could coerce them to floating-point numbers (for example, `True` or `"1.25"`). Only real numeric components are accepted before finite-value and exact-length checks. This prevents malformed solver objects or adapter regressions from silently turning non-numeric values into plausible force/moment values.

Focused fake-model regressions cover both a boolean and a numeric string in a 12-component local member-action vector. Both must return `INVALID_SOLVER_RESULT` and omit the entire `result` payload. Existing NumPy-backed PyNite vectors are flattened to Python scalar values before this strict check, preserving the supported pinned API path.

This is protocol/type-integrity validation only. It does not add equilibrium verification, matrix conditioning, internal-mechanism detection or structural safety assessment. PyNiteFEA remains pinned to revision `88787712a4b0ff2269d266dbef75612e7f8802a9` (MIT); no runtime dependency or numerical tolerance changes.


## Non-real NumPy scalar boundary regression (2026-12-15)

The strict 12-component member-action vector boundary now has additional focused regressions for `numpy.bool_`, Python complex, and `numpy.complex128` values. These cases are distinct from ordinary Python booleans and numeric strings: NumPy scalar wrappers can otherwise be overlooked when hardening a Python/NumPy adapter boundary. Each injected component must produce `INVALID_SOLVER_RESULT` and the JSON-line response must omit the complete `result` payload.

This is a protocol type-integrity test only. It does not change PyNite numerical inputs, the SI model-plan contract, DOF/release/support/load mapping, solver dependencies, benchmark references, or tolerances. It does not add global equilibrium or matrix-conditioning logic.

Verification for this increment is pending its own GitHub Actions run. The latest recorded parent PR #326 run remains pinned PyNite workflow #49299675859 (completed successfully) and application workflow #49299675969 (failed during unit tests after typecheck passed; production build was skipped). These parent results are not evidence that this new regression has executed. PyNite remains pinned to immutable revision `88787712a4b0ff2269d266dbef75612e7f8802a9`, MIT. Human engineering review remains mandatory; no adequacy, safety, code-compliance or certification claim is made.


## Finite real NumPy scalar acceptance regression (2026-12-17)

The strict member-action vector boundary now has a positive compatibility regression alongside its rejection cases. Finite `numpy.float64`, `numpy.float32`, and `numpy.int64` values are accepted and normalized to ordinary Python floats in the 12-component local action result. This prevents hardening against booleans/complex values from accidentally rejecting legitimate NumPy real scalars used by numerical libraries.

The test injects these scalar types through a fake member result and checks the exact mapped component values. It does not execute or validate a PyNite structural solution and does not alter SI units, DOF mapping, load conversion, numerical tolerances or solver provenance. The pinned engine remains PyNiteFEA 3.2.1 at immutable revision `88787712a4b0ff2269d266dbef75612e7f8802a9` (MIT).

Verification for this increment is pending its own GitHub Actions runs. The preceding PR #328 head `e777bc994ed9301076b1a4e70fe2846631839a5d` had pinned PyNite workflow #49562947314 **success**, application CI #49562947331 **failure** (dependency/security gates and typecheck passed; unit tests failed; production build skipped), and Vercel status **success**. Those results do not verify this new test. Human engineering review remains mandatory; no adequacy, safety, code-compliance or certification claim is made.
