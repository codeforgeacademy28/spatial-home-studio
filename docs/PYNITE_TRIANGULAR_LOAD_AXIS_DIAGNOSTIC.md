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
