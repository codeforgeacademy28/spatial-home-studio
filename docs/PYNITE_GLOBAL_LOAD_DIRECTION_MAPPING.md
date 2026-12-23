# PyNite uppercase global force-direction mapping

**Status:** isolated adapter primitive with focused tests; not yet wired into worker aggregation.  
**Parent:** PR #339, branch `feat/pynite-member-point-load-resultants`.  
**Source contract:** PyNite documents uppercase `FX/FY/FZ` as model-global member force directions and lowercase `Fx/Fy/Fz` as member-local directions: https://pynite.readthedocs.io/en/latest/member.html

## Contract

`global_xyz_force_vector(direction, magnitude)` accepts only exact uppercase `FX`, `FY`, or `FZ` and returns a three-component global XYZ tuple. The magnitude's unit is intentionally supplied by the caller: N for a concentrated force or N/m for distributed-force intensity. The helper does not convert units.

Local lowercase directions are rejected. A local-to-global transformation must be implemented separately from the pinned PyNite member-axis basis and tested against its immutable source; this function does not infer that transformation.

## Verification

Four unittest methods cover all three axes, negative/fractional/zero magnitudes, invalid directions, booleans, non-real values and non-finite values. The new tests are named `test_*.py` and therefore match the repository's pinned PyNite test discovery introduced by PR #338. Execution on this branch is pending CI.

## Solver provenance and limits

No dependency is added. The worker remains pinned to PyNiteFEA 3.2.1, immutable revision `88787712a4b0ff2269d266dbef75612e7f8802a9`, MIT. This adapter primitive does not run a solver, calculate reactions, verify equilibrium or establish structural adequacy. Human engineering review remains mandatory.
