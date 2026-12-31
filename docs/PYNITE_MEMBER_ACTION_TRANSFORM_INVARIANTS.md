# Member-end action transformation invariants

**Status:** pure mathematical regression tests added on top of PR #348. They are not a substitute for the real-engine skew-member test.
**Dependency:** PR #348, branch `test/pynite-skew-member-end-action-transform`.
**Pinned engine:** PyNiteFEA 3.2.1, immutable source revision `88787712a4b0ff2269d266dbef75612e7f8802a9`, MIT.
**Units:** member coordinates m; force components N; moment components N·m; member roll supplied in degrees to match the PyNite adapter API.

## What is checked

The twelve-component transformation consists of four independent three-vector rotations: i-end force, i-end moment, j-end force and j-end moment. Each uses the same orthonormal member direction-cosine basis.

The tests assert:

1. The local basis is orthonormal for skew, vertical, horizontal and rolled members.
2. Each of the four vector blocks preserves its Euclidean norm under coordinate rotation.
3. Applying the inverse basis projection recovers all twelve local components to a numerical round-trip tolerance.
4. Degenerate geometry and incorrectly sized action arrays are rejected.

These are coordinate-map invariants, not structural equilibrium checks. Norm preservation does not validate end-action sign convention, member load fixed-end actions, releases, or the physical correctness of a solver model.

## Verification status

The tests are committed but require execution in the repository's pinned PyNite workflow. No local result is claimed. The prior PR #348 pinned PyNite workflow completed successfully (run 52763656277); PR #348 application CI failed at unit tests (run 52763656314), while dependency installation, audit and TypeScript typecheck passed. The production build was skipped.

## Remaining work

A separate member free-body audit must establish the precise PyNite end-action sign convention against independent statics, include point and distributed member loads, and explicitly handle released rotational DOFs. Until that work is complete, no member-level equilibrium status is inferred from these transform invariants. Human engineering review remains mandatory.
