# Skew 3D member-end action transform regression

**Status:** solver-backed regression added; execution must be confirmed by this PR's pinned PyNite workflow.
**Dependency:** PR #347, branch `feat/pynite-global-member-end-action-map`.
**Units:** node coordinates m; applied nodal forces N; local/global member-end forces N and moments N*m.

## Fixture

The test uses a single 7 m skew member from (0,0,0) to (2,3,6) m, with a fully fixed i-end and explicit 0.37 rad authored local-axis roll converted through the same model-plan rotation contract. Three non-collinear global nodal force components are applied at the free end. This produces transverse actions and bending moments, so the test exercises all four three-component blocks rather than only an identity-axis/axial case.

## Independent mapping check

The worker executes the pinned PyNite 3.2.1 engine and returns both local and global twelve-component end-action arrays. The test independently applies `member_local_end_actions_to_global` to the actual local array and compares every component against PyNite's actual global array.

The mapping contract is:

`[Fx_i,Fy_i,Fz_i,Mx_i,My_i,Mz_i,Fx_j,Fy_j,Fz_j,Mx_j,My_j,Mz_j]`

The comparison uses a mixed absolute/relative regression bound `max(1e-7, abs(observed)*1e-9)` in the relevant component units. It is a software mapping tolerance for this deterministic fixture, not an engineering acceptance criterion.

## Verification and limitations

The parent PR #347 pinned PyNite workflow passed on 30 December 2026 (run #52540219185). Its application CI failed in the unit-test step (run #52540219187): dependency installation and audit gates passed, TypeScript typecheck passed, unit tests failed, and production build was skipped. The failure output did not identify the individual test cases in the available job summary. This new test has not yet run; no result is claimed.

This test checks coordinate transformation only. It does not establish member free-body equilibrium, released-end recovery, solver conditioning, internal mechanism completeness, buckling resistance, serviceability or code compliance. Qualified human engineering review remains mandatory.
