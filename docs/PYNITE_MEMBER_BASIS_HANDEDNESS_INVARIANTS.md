# Member basis handedness invariants

## Scope

This supplemental regression checks that the member-local basis is a **proper rotation** rather than a reflection, and that it preserves the cross product. It complements the orthonormality, norm-preservation and round-trip tests in PR #349.

For basis rows (x,y,z), the test checks:

[
x\times y=z,\qquad x\cdot(y\times z)=+1
]

The positive determinant is important: an orthonormal reflection would preserve vector norms and round trips but reverse orientation and can silently invert handed moment conventions.

For two arbitrary vectors (a,b), it also checks rotational equivariance:

[
R(a\times b)=(Ra)\times(Rb)
]

## Fixtures and units

The fixtures cover a skew member, a vertical member and a horizontal member, with nonzero roll in radians converted to the helper's degree input. Coordinates are metres; vectors are dimensionless mathematical test vectors. Tolerance is (10^{-10}) for these pure basis invariants.

## Verification status

The tests are committed on a branch stacked on PR #349. They have **not yet been executed** in this run. PR #349's pinned PyNite workflow passed (run 52977040791); its application CI failed in the unit-test step (run 52977040819), so this supplemental test must be interpreted alongside that existing test-runner failure. No new CI success is claimed.

## Limitations

These checks validate orientation and rotation algebra only. They do not establish member-end action sign conventions, free-body equilibrium, fixed-end actions, release behavior, solver conditioning or structural adequacy. Human engineering review remains mandatory.
