# PyNite triangular-load axis isolation

## Purpose

Fixture H in `STRUCTURAL_REFERENCE_BENCHMARKS.md` is retained as failed/unverified. Its pinned PyNiteFEA 3.2.1 run returned a free-end vertical displacement that differs from the independent Euler–Bernoulli reference. This diagnostic does not alter that fixture, its expected values, tolerances, or production mapping.

## Isolated comparison added

`test_global_and_local_y_triangular_loads_are_equivalent_for_global_x_member` builds two otherwise identical 4 m cantilever plans:

- one uses `FY` (global Y);
- the other uses `Fy` (member-local y);
- both use the same zero-to-negative linearly varying intensity and full-member interval.

The member axis is global +X and the adapter-authored unrolled local-y basis is intended to align with global +Y. The test compares every nodal displacement and reaction component plus local and global member-end action vectors. It therefore checks the pinned engine's actual direction transformation, not just a formula or mocked call.

## Interpretation

- If the comparison passes, a simple global-Y versus local-y direction mismatch is not sufficient to explain Fixture H. Continue investigating the pinned member load fixed-end action formulation, section-axis/inertia selection, and response component extraction.
- If it fails, preserve the failing component values and trace the exact transformation in the pinned source before changing the adapter.
- Neither outcome validates the triangular-load benchmark against closed form by itself.

PyNite documentation distinguishes uppercase global directions from lowercase member-local directions and documents linearly varying distributed loads. See the [member-load documentation](https://pynite.readthedocs.io/en/latest/member.html) and [FEModel3D API](https://pynite.readthedocs.io/en/latest/FEModel3D.html). The worker remains pinned to PyNiteFEA 3.2.1, immutable source revision `88787712a4b0ff2269d266dbef75612e7f8802a9`, MIT. No dependency or runtime changes are made.

## Verification status

The first execution on PR #308 exposed a test-harness defect before the differential comparison ran: `json` was used to deep-copy the plan but was not imported. The worker therefore reported a `NameError` for the diagnostic, independently of Fixture H's existing closed-form failure. This follow-up adds the missing standard-library import only; it does not change solver input mapping, benchmark equations, expected values, or tolerances. The prior run executed 38 tests: 36 passed, Fixture H failed its displacement oracle, and the new diagnostic errored before comparing results. The corrected differential test must execute in the next CI run before its axis-equivalence conclusion can be reported.

## Limits

This is an axis-equivalence diagnostic for one straight member, not a general proof of arbitrary 3D global/local transformation, distributed-load correctness, structural adequacy, code compliance, or safety. Qualified structural-engineer review remains mandatory.
