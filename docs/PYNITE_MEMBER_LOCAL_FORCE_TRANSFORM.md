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
