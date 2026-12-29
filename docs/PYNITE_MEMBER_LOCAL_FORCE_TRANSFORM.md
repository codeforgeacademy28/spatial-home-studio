# PyNite member-local force transformation

**Status:** pure force-vector and distributed-load endpoint transformation primitives with regression tests; not yet wired into worker load submission or equilibrium aggregation.  
**Parent:** PR #342, branch `feat/pynite-local-member-force-transform`.  
**Authoritative implementation reference:** `Pynite/Member3D.py::Member3D.T` at immutable revision [88787712a4b0ff2269d266dbef75612e7f8802a9](https://github.com/JWock82/Pynite/blob/88787712a4b0ff2269d266dbef75612e7f8802a9/Pynite/Member3D.py).

## Coordinate and unit contract

`pynite_member_local_basis(i, j, rotation_degrees)` reproduces the pinned source's local x/y/z axes. Basis vectors are rows, each local unit axis expressed in global XYZ.

- Local x follows the i-to-j member axis.
- Vertical members use the pinned global-X local-y convention.
- Horizontal members use global Y as the reference for local y.
- Other members derive local z from the member projection onto global XZ and local y from z cross x.
- Member roll rotates y and z about x using Rodrigues' formula.

`member_local_force_to_global` maps exact local point-force directions `Fx/Fy/Fz`, magnitudes in N, to global XYZ N.

`member_local_distributed_force_to_global` maps two local endpoint intensity vectors to global endpoint vectors. Each input/output component is N/m. Endpoint order is preserved; the function does not integrate the load interval, calculate fixed-end actions, or invoke the solver. The transformed endpoints can be passed to the separate global distributed-load resultant kernel.

## Numerical checks

Nine unittest methods cover horizontal, vertical and inclined members; orthonormal/right-handed basis; 90-degree roll; translation invariance; endpoint-vector transformation and endpoint order; and malformed geometry, direction and numeric input rejection.

Adapter guards: member length > 1e-9 m and basis orthonormality error <= 1e-8. These are domain guards, not structural tolerances. Numeric inputs reject booleans, complex values and non-finite values.

## Solver provenance and candidate review (25 December 2026)

The worker remains pinned to PyNiteFEA 3.2.1, immutable source revision `88787712a4b0ff2269d266dbef75612e7f8802a9`, MIT. No runtime dependency change is made.

A new PyPI release, PyNiteFEA 3.4.0, appeared on 25 December 2026. Its published release notes describe sparse factorization reuse and a correction to plate/quad drilling stiffness that previously could cause small statics-check moment imbalances in models coupled to beams. PyPI reports no provenance attestations for the release files. The current official member documentation also states that transverse shear deformations are not currently considered. These are material compatibility/scope facts, not grounds for an automatic upgrade.

Decision: retain the immutable 3.2.1 source until the 3.4.0 source/license diff, Python and NumPy/SciPy runtime requirements, worker API behavior, and the full analytical/regression suite are reviewed. In particular, add a beam/plate or beam/quad coupled statics fixture before considering the drilling-stiffness change relevant to this worker. Do not claim the newer release fixes the worker's frame-only issues without a reproducible case.

OpenSeesPy is not adopted: its upstream README requires separate licensing for commercial redistribution/hosted services. A license review is required before any future use.

## Remaining limitations

This module handles force vectors only. It does not transform local moments, distributed-load fixed-end actions, or the twelve-component member-end action vector. It is not connected to the worker. The worker's existing roll-mapping routine is a separate adapter path and must be reconciled before these primitives are wired into model submission. Global support reaction equilibrium, member free-body verification, singularity/conditioning and internal mechanism diagnostics remain outstanding.

No structural adequacy, stability, design-code compliance or certification claim is made. Qualified human engineering review remains mandatory.


## Twelve-component member-end action mapping (29 December 2026)

The adapter now also provides `member_local_end_actions_to_global`. It accepts exactly twelve finite real values in the worker's documented order: i-end force XYZ (N), i-end moment XYZ (N*m), j-end force XYZ (N), j-end moment XYZ (N*m). It transforms each three-component block using the same proper orthonormal member basis.

This follows the pinned upstream source directly: `Member3D.F()` returns `self.T().T @ self.f(combo_name)`; `Member3D.T()` constructs a 12x12 block-diagonal matrix with the 3x3 direction-cosine matrix repeated for each translational and rotational block. Source: [pinned Member3D.py, T and F implementations](https://github.com/JWock82/Pynite/blob/88787712a4b0ff2269d266dbef75612e7f8802a9/Pynite/Member3D.py) (lines 944-1079 and 1085 onward in that immutable revision).

A new real-engine integration test runs the existing plan fixture through the pinned worker, then compares all twelve returned global member-end actions against the independently transformed local vector. It uses an absolute fixture comparison tolerance of 1e-7 in the corresponding component units. This is a coordinate-mapping regression check, not a member equilibrium or design check.

The test is expected to run in the pinned PyNite workflow. The existing worker global-equilibrium integration fixture passed in workflow run 52307015925 (28 December 2026). The application CI for the same parent commit failed in unit tests: 501 tests passed and 4 failed; production build was skipped. The current PR adds one more solver-backed assertion; its CI result must be checked before treating it as verified.

This transform does not infer support conditions, change end-action signs, recover released DOFs, or establish member free-body equilibrium. In particular, an equilibrium audit must account for member loads and end-action sign convention at a common reference point before reporting a member-level residual.
