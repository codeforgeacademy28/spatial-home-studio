# PyNite first-order frame solver engineering review checklist

**Status: NOT REVIEWED — NOT APPROVED FOR DESIGN OR CONSTRUCTION USE**

This checklist accompanies the experimental PyNiteFEA 3.2.1 reference worker. It is a review packet for a qualified structural engineer; it is not a substitute for an engineer's independent assessment, statutory approval, or project-specific design.

## Review scope and exact software identity

- [ ] Confirm the worker source commit and immutable PyNite source revision: `88787712a4b0ff2269d266dbef75612e7f8802a9`.
- [ ] Confirm Python version, dependency lock/hash, operating system, numerical libraries and reproducible installation.
- [ ] Review PyNite's MIT licence, source provenance and any transitive dependency obligations.
- [ ] Review the TypeScript model-plan serializer, Python JSON-lines boundary, result mapper and all unit/axis/release transformations.
- [ ] Confirm the worker is isolated from browser execution, has resource/time limits, validates input, fails closed and records immutable input/output provenance.

## Formulation and modelling assumptions

- [ ] Confirm the implementation is first-order, small-displacement, linear-elastic 3D frame analysis only.
- [ ] Confirm the member formulation, interpolation, shear-deformation assumptions, torsion model and treatment of warping.
- [ ] Confirm prismatic straight two-node member assumptions and limits for offsets, eccentricities, rigid zones, diaphragms, springs and semi-rigid joints.
- [ ] Confirm isotropic material assumptions and SI unit consistency (including PyNite weight-density conversion).
- [ ] Confirm local-axis convention, roll mapping, vertical-member basis, sign conventions and all global/local transformations.
- [ ] Confirm nodal and member point/distributed load direction, position, intensity, combination-factor and equivalent-load semantics.
- [ ] Confirm the semantics of each six-DOF support restraint and all twelve rotational member-end release flags.

## Required numerical verification

- [ ] Re-run the authored analytical fixtures: axial bar, inclined axial member, cantilever point load, interior member point load, uniform/partial/varying distributed load, torsion and rolled-section orientation.
- [ ] Re-run portal-frame and two-storey-frame comparisons against the independent 2D Euler-Bernoulli reference implementation.
- [ ] Review the partial-release test and confirm released end moments and remaining transfer actions are physically consistent.
- [ ] Review member-end free-body residuals, support reactions, global force balance and global moment balance.
- [ ] Exercise unstable mechanisms, insufficient restraints, duplicate/contradictory restraints, nearly singular systems and ill-conditioned but stable systems.
- [ ] Add and review a second independently maintained solver comparison on identical canonical models, with source/version hashes and reconciled formulation/sign conventions.
- [ ] Verify mesh/member subdivision invariance and convergence for representative load cases.
- [ ] Review numerical tolerances, scaling, floating-point sensitivity and deterministic result reproducibility.

## Structural design and jurisdictional review

- [ ] Independently verify load paths and completeness of dead, imposed, wind, seismic, snow, temperature, construction and accidental actions applicable to the project.
- [ ] Verify combinations, partial factors, serviceability limits and load envelopes against the governing jurisdiction and current adopted standards.
- [ ] Perform member strength, local/global buckling, lateral-torsional buckling, second-order/P-Delta, connection, base plate, anchorage and foundation checks as applicable.
- [ ] Review deflection, drift, vibration, robustness, ductility, detailing, durability, fire and constructability.
- [ ] Confirm soil/foundation interaction and diaphragm/collector assumptions where relevant.
- [ ] Review drawings, schedules, units, assumptions, exclusions, warnings and traceability from model inputs to reported results.

## Review record (must be completed by the responsible professional)

| Field | Required record |
|---|---|
| Reviewer | Name and professional registration / licence |
| Jurisdiction and applicable standards | Exact code editions and amendments |
| Project / model revision | Immutable model and source commit identifiers |
| Verification evidence | Reproducible benchmark reports and independent solver outputs |
| Findings | Defects, assumptions, exclusions and required corrections |
| Decision | Rejected / conditional / approved for stated limited scope |
| Date and signature | Reviewer-controlled record |

## Current known limitations

- The current adapter is not a member design or code-checking engine.
- The current benchmark suite is authored but has not been executed on GitHub Actions because jobs are failing before runner allocation.
- The 2D reference implementation is an independently assembled test oracle, not a separately maintained commercial/validated solver.
- No qualified structural engineer has reviewed or approved the worker.
- No output may be represented as structurally safe, code-compliant, construction-ready or professionally approved.

**Release gate:** keep the worker experimental and PR #139 draft until a successful pinned-runtime test run, independent second-solver comparison, and documented qualified-engineer review are complete.


## Additional spatial benchmark added (2026-11-20)

- [ ] Execute the combined spatial cantilever fixture with global FY/FZ/MX actions; review both principal bending responses, torsional twist and all support reactions against closed-form values.
- [ ] Independently reproduce the same 3D fixture in OpenSeesPy or another appropriately licensed independent engine. Reconcile local-axis orientation, torsional formulation, section properties, DOF restraints, load signs and numerical tolerances before comparison.
- [ ] Extend beyond the single-member fixture to spatial multi-member frames, member point/distributed loads, end releases and joint equilibrium.


## Additional independent 3D parity fixture (authored 2026-11-21)

- [ ] Execute `test_spatial_cantilever_biaxial_bending_and_torsion_matches_opensees_3d` on the exact pinned PyNite source and OpenSeesPy reference runtime.
- [ ] Review local-axis mapping for the global-X member, section (I_y/I_z/J) mapping, shear-deformation difference and sign conventions before accepting tolerance bands.
- [ ] Confirm both principal bending displacements, torsional rotation and all six support reaction components are non-zero/consistent as applicable.
- [ ] Extend this single-member parity to skew multi-member 3D frames, spatial joint equilibrium, 3D member point/distributed loads and rotational release permutations.

This test is authored only. A passing automated comparison is necessary evidence, not independent engineering approval.
