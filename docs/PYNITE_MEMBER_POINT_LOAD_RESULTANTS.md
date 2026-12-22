# PyNite member point-load resultant kernel

**Status:** isolated pure-SI numerical helper with focused tests; not wired into the PyNite worker audit.  
**Dependency:** PR #338, head `3547637d5484321971e05514a7f9a3b3c3a1589f`.  
**Solver provenance:** unchanged: PyNiteFEA 3.2.1, immutable revision `88787712a4b0ff2269d266dbef75612e7f8802a9`, MIT. This helper adds no dependency and does not invoke PyNite.

## Contract

`member_point_force_resultant(i, j, s, F)` accepts member i/j coordinates in global XYZ metres, distance `s` from i along the straight member centreline in metres, and a force vector already expressed in global XYZ newtons.

Let `d = j - i`, `L = |d|`, `u = d/L`, and `r = s u`. The returned global application point is `i + r`; the resultant is `F`; and the moment about the member i-end is `r × F` in N·m. Both member endpoints are valid load positions.

The function deliberately does not convert local PyNite load components. The exact pinned-source local-axis mapping must be verified independently before a local load is transformed and passed here. This avoids silently applying a plausible but unverified rotation.

Inputs reject booleans, complex/non-real values, non-finite numbers, zero-length members and load positions outside [0,L]. Output values are checked for finiteness.

## Focused reference cases

The test module covers an interior vertical force on a horizontal member, both endpoints, a 3D member/force cross product, a translated member and invalid inputs. The expected moments are direct cross-product calculations, not PyNite solver outputs.

## Verification state

The five unittest methods are committed in this branch. No run for this new branch is available at report time; do not interpret the tests as executed. The parent PR #338's latest recorded pinned PyNite workflow passed (run 50815955924), and its application CI failed (run 50815955779). The new helper is not yet included in the pinned workflow's test discovery because that workflow only runs on the PR #338 head until this PR is opened and CI is triggered.

## Remaining work and safety boundary

The kernel is not yet called by `worker.py`; global nodal/member load aggregation, local-to-global conversion, reaction equilibrium and member free-body equilibrium remain unimplemented. It does not establish structural adequacy, code compliance or safety. Human engineering review remains mandatory.
