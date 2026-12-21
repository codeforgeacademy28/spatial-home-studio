# PyNite independent equilibrium audit contract

**Status:** implementation contract; no independent PyNite equilibrium result is claimed by this document.  
**Dependency:** PR #331, branch `test/pynite-accept-real-numpy-scalars`.  
**Solver reference:** PyNiteFEA 3.2.1, immutable source revision `88787712a4b0ff2269d266dbef75612e7f8802a9`, MIT.

## Purpose

Define the acceptance boundary for a reusable audit calculated from the authored model plan and mapped PyNite result channels. PyNite's `check_statics` option and the experimental in-repository frame solver's equilibrium routines are useful diagnostics, but neither is silently relabelled as this independent worker audit.

The audit is a numerical consistency check. It is not a strength, stability, serviceability, code-compliance or structural-safety assessment.

## Authoritative input contract

The serializer is `src/domain/pynite-fea-3-2-1-model-plan.ts`. It emits a deterministic SI plan with:

- Global axes: X = plan X, Y = elevation, Z = plan Z.
- Nodal DOFs in order DX, DY, DZ, RX, RY, RZ.
- Nodal forces in N and nodal moments in N·m.
- Member point forces in N at a distance from member i-end in m.
- Member distributed forces with linearly varying endpoint intensities in N/m over an explicit interval in m.
- Member geometry from i-node to j-node in m.
- One selected load combination; authored load-case factors are applied once by the solver combination, not again by the audit.
- Supports represented by six explicit global restraint booleans.
- Member releases represented by explicit local rotational release flags.

The audit must consume the same selected analysis and source-load identity as the executed plan. It must not infer support restraints from support labels or infer member releases from a connection label.

## Global resultant equations

Choose one documented global origin O and use it consistently. Let `r_i` be a position vector from O to the point of application and `F_i` a force vector.

For all supported applied forces and support reactions:

`R_F = sum(F_applied) + sum(F_reaction)`

`R_M,O = sum(M_nodal) + sum(r_i × F_i) + sum(M_reaction) + sum(r_support × F_reaction)`

The audit reports all three signed force residual components in N and all three signed moment residual components about O in N·m. It also reports vector magnitudes; magnitudes must not replace component diagnostics.

### Nodal actions

- Nodal force contributes directly to global force.
- Its moment contribution about O is `r_node × F`.
- Nodal applied moments contribute directly to global moment.
- Support reaction forces contribute both force and `r_support × F_reaction`.
- Support reaction moments contribute directly to global moment.

### Member point loads

For a member from position `r_i` to `r_j`, use its actual straight centreline and the authored distance from i-end. The global application point is `r(s) = r_i + (s/L)(r_j-r_i)`. Add the global force resultant and `r(s) × F`. Do not treat a local-axis load component as global without applying the pinned member transformation.

### Linearly varying distributed loads

For each supported global component, integrate the authored linear intensity over its actual interval `[a,b]` along the member. With `t=(s-a)/(b-a)` and `q(t)=q_a+(q_b-q_a)t`:

- Resultant component: `Q = L (b-a) (q_a + q_b)/2`.
- First moment about the i-end along the member: `S = L² (b-a) [a(q_a+q_b)/2 + (b-a)(q_a+2q_b)/6]`, where a and b are dimensionless member-length ratios.
- The resultant's global application line is the member centreline; its global moment about O is computed from the integrated vector first moment, not from an assumed midspan point when the load varies.
- Integrate each global vector component independently. If components change sign or the total resultant is zero, retain the integrated force and moment directly; do not divide by a near-zero resultant to invent a centroid.

The formula uses ratios a and b in [0,1] and member length L in metres. Result Q is N; S is N·m about the i-end. Rotate the integrated vector and its first-moment vector consistently into global coordinates before adding the origin moment.

If the pinned PyNite load API's effective interval or component convention cannot be established from the immutable source, mark that load unsupported/incomplete instead of assuming the mapping.

## Two distinct verification layers

### A. Whole-model global equilibrium

Use only externally applied actions and support reactions. Do not add internal member-end actions to the whole-model external balance; doing so double-counts internal action pairs.

Return:

- signed `forceResidualN[3]`;
- signed `momentResidualNmAboutOrigin[3]`;
- corresponding Euclidean magnitudes;
- force and moment tolerances with their scale terms;
- supported and unsupported source load IDs;
- result-channel completeness and analysis identity;
- a status of `passed`, `failed` or `incomplete`.

### B. Per-member free-body equilibrium

For each member, transform its two end-action vectors using the exact pinned PyNite local-axis basis and the member's actual geometry. Add the member's own point/distributed load resultants and their moments about the member i-end. Report six signed residual components (three forces in N and three moments in N·m) per member.

This is separate from global equilibrium. It must state the action sign convention at i/j ends and verify it against pinned-source API definitions and known analytical fixtures before a pass can be emitted.

## Tolerances and deterministic behavior

- Use component-wise residuals and scale-aware absolute-plus-relative tolerances; publish the exact formula and scale terms in each audit result.
- Do not use a single unexplained percentage of the largest load as the only tolerance.
- Reject non-finite, boolean, complex and non-real values. Normalize accepted finite real NumPy scalars only at the worker boundary.
- Sort source IDs and result rows deterministically.
- Preserve negative zero normalization in serialized output.
- Missing reaction/action channels, unsupported load kinds, unresolved node/member references, unverified axis transforms or non-finite values make the audit `incomplete` or `failed`; they must never default to zero.
- A zero-load model is not evidence of a stable or adequate structure.

## Required independent tests before implementation is considered verified

1. Nodal force and nodal moment at translated coordinates, checking `r × F`.
2. Member point force at both ends and at an interior ratio, including a rotated member.
3. Full-span constant distributed load.
4. Partial-span constant distributed load.
5. Partial-span linearly varying distributed load, including a sign-changing component.
6. Simultaneous global X/Y/Z distributed components on a rotated member.
7. Nonzero support reaction moments and reactions at non-origin coordinates.
8. Member local/global action transform with a rotated and rolled member.
9. Closed-form simply supported and cantilever cases with independent reaction and moment references.
10. Unsupported/missing load or result channels must produce `incomplete`, never a numerical pass.
11. Perturb one reaction and one member-end action independently; verify the corresponding residual fails.
12. Repeated identical inputs produce byte-stable audit output.

Tests should use independent hand/closed-form fixtures and a pinned real-engine run. Fake models test protocol and error handling only; they are not numerical evidence.

## Existing work to reconcile, not duplicate

- `docs/STRUCTURAL_REFERENCE_BENCHMARKS.md` describes equilibrium assertions for the experimental in-repository Euler–Bernoulli solver. Those equations and sign conventions are not automatically valid for PyNite result arrays.
- The PyNite worker currently requests `check_statics=True`, extracts nodal reactions and local/global member-end actions, and validates that result channels are finite. This is not yet the independent audit specified here.
- `docs/PYNITE_TRIANGULAR_LOAD_AXIS_DIAGNOSTIC.md` records a direct-engine global-FY/member-local-Fy equivalence diagnostic for one axis-aligned member. It does not prove arbitrary rotated/rolled member equivalence.
- The model-plan serializer supports nodal force, nodal moment, member point force and linearly varying distributed force. The audit must cover these exact forms or explicitly report incomplete coverage.

## Provenance and safety boundary

The worker's pinned PyNite source revision and MIT license are recorded in the model plan and worker constants. Any future numerical dependency or API change requires a separate immutable source, license, maintenance, runtime and formulation review.

An equilibrium pass only means the reported external actions balance within the stated numerical tolerance for the supported load/result scope. It does not establish stiffness correctness, absence of mechanisms, conditioning, buckling resistance, member capacity, connection capacity, code compliance or structural adequacy. Qualified structural-engineer review remains mandatory.


## Implemented numerical kernel: distributed-load integration

A pure Python kernel now exists at `workers/pynite/distributed_load_resultants.py`.
It integrates a linearly varying global XYZ force-intensity vector over an
explicit partial member interval. Inputs are SI: member length and distances
in m; endpoint intensities in N/m. Outputs are force resultant in N and the
first-moment vector about the member i-end in N·m.

For interval endpoints a and b (metres), span d=b-a, and endpoint vectors
q0 and q1 (N/m), each component is integrated as:

`Q = d (q0 + q1) / 2`

`S_i = d ((2a+b) q0 + (a+2b) q1) / 6`

This direct first-moment calculation does not divide by the resultant and
therefore remains defined for sign-changing loads whose net resultant is zero.
Each global component is integrated independently. The helper rejects
booleans, complex/non-real values, non-finite inputs, malformed vectors and
invalid intervals; it uses only the Python standard library.

Focused tests are in `workers/pynite/test_distributed_load_resultants.py`
for partial uniform, partial triangular, sign-changing zero-resultant and
multi-axis global vectors, plus invalid inputs.

**Integration status:** this is an isolated, tested-kernel increment only.
It is not yet called by `execute_plan`, does not transform PyNite local-axis
load directions, and does not produce a global equilibrium status. No
PyNite result or equilibrium pass is claimed until pinned-source axis mapping,
member point-load integration, reactions and the full worker audit are wired
and tested together. The test suite must be executed in the pinned worker
environment before this increment is considered verified.


## Corrected multi-axis first-moment fixture

The original multi-axis fixture's expected first-moment vector was incorrect.
For the interval [0.5, 2.5] m with endpoint intensities
(2, -1, 4) and (6, 3, -2) N/m, direct integration of s*q(s) gives
(34/3, 10/3, 5/3) N·m about the i-end. The regression test now asserts
those values with a tight floating-point comparison. The distributed-load
kernel equations are unchanged. This correction is based on direct
component-wise integration, not on solver output.

The latest PR #336 application CI run (run 50636716699) completed on
2026-12-20 with typecheck passed and unit tests failed (501 passed, 4 failed).
The four failures are in existing DXF export, storey duplication undo,
MEP validation precedence, and structural-analysis gateway response tests;
the new Python helper is not executed by that JavaScript test command.
The pinned PyNite analytical benchmark workflow (run 50636716518) passed.
No production build ran because the application test step failed.
