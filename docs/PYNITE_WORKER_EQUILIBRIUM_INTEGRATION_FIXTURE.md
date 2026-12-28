# Real-engine global equilibrium integration fixture

Status: added as a focused worker integration test on top of PR #345.

## Fixture and units

The test executes the existing `plan_fixture()` through the actual pinned PyNiteFEA worker, rather than a fake model. The fixture combines:
- an eccentric nodal force at the free node; and
- a partial-span, linearly varying member distributed force in a second global direction.

Coordinates and member distances are metres; nodal and point forces are N; distributed intensities are N/m; reactions and moments are N and N·m. The worker applies the authored load-combination factor through the solver. The independent audit applies the same selected factor once to the original authored load records and consumes the actual support reaction vector returned by PyNite.

## Assertions

The test requires the raw global force residual to be within 1e-5 N per component and the global-origin moment residual within 1e-4 N·m per component. These are fixture-specific regression tolerances, not a general acceptance criterion for arbitrary model scales. It also checks that the result remains `computed-not-a-design-check` and that neither benchmark verification nor design-code checking is claimed.

The reference is the global equilibrium identity using actual solver reactions. It is not a comparison of fabricated reaction values. The test skips explicitly when the pinned PyNite runtime is unavailable.

## Verification status and limitations

The parent PR #345 pinned PyNite workflow completed successfully on commit `fe56d448b845afa8043eae23ddee6494e9d4ddb0`; the parent application CI failed on four unrelated existing UI/domain regressions. This new test has not yet run in GitHub Actions at the time this document was authored.

This fixture validates external global equilibrium only. It does not validate member-end free-body equilibrium, stiffness conditioning, internal mechanisms, buckling, second-order response, serviceability, code compliance or structural adequacy. Human engineering review remains mandatory.
