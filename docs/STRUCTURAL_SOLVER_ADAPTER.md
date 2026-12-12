# Structural solver adapter boundary

**Status:** pure adapter and injected-engine contract implemented; no numerical engine dependency is installed or enabled.  
**Review date:** 2026-11-10

## Scope of this increment

`src/domain/structural-solver-adapter.ts` maps the canonical `StructuralFrameInput` into the narrow request shape used by Awatif's TypeScript linear-static frame functions and maps returned positions, reactions and member-end actions back to project SI coordinates. The numerical functions are injected through `AwatifLinearStaticEngine`; this repository does not yet import, bundle or invoke Awatif by default.

The result status is always `computed-unverified`, `safetyDetermination` is `not-performed`, and `engineeringReviewRequired` is always true. This adapter does not establish stability, capacity, code compliance or structural adequacy.

## Pinned upstream provenance and API evidence

- Upstream repository: https://github.com/madil4/awatif
- Source commit inspected and recorded: `c962730396ba9cc61b09c588130251f24d9383c6` (2026-10-15).
- `components/package.json` at that commit declares `@awatif/components` version `3.4.0`, MIT, ESM, and Node.js `>=22`.
- `components/index.ts` exports `getPositionsAndForces` and `getReactions`.
- `getPositionsAndForces.ts` accepts node coordinates, two-node element index pairs, nodal load/support maps, section/material property maps and an optional release map. It returns absolute translated positions and local member-end forces.
- `getReactions.ts` is a separate function; it reconstructs reactions from the returned member actions, applied nodal loads and support restraints.
- `components/data-model.ts` defines six global DOFs per node in `[Ux, Uy, Uz, Rx, Ry, Rz]` order and element properties `E, A, Iy, Iz, G, J`.
- `components/releases/data-model.ts` supports only `[My_start, Mz_start, My_end, Mz_end]`; torsional `Mx` releases are not represented.
- `getLocalStiffnessMatrix.ts` implements a 12-DOF two-node linear-elastic frame stiffness with axial `EA/L`, Euler-Bernoulli bending `EI/L^3` terms and torsion `GJ/L`. The TypeScript path reduces the restrained system and calls Math.js LUP/LU solve. The source inspected does not provide a condition-number estimate or a separate internal-mechanism diagnostic.
- `getLoads.ts` converts line loads to simple `qL/2` end nodal forces without consistent fixed-end moments. The adapter therefore rejects all member distributed loads instead of using that approximation.

The upstream component manifest in the inspected source is newer than the public npm page result available during this review (which reported `@awatif/components` 3.2.0). The published 3.4.0 artifact, package exports and dependency tree were not independently verified. The source repository also uses a workspace-style app layout and wildcard internal component dependency. For those reasons, no npm/Git runtime dependency was added; the adapter is pinned to the inspected source commit and accepts the engine through injection only.

## Coordinate and unit conversion

Spatial Home Studio uses global `X=plan X`, `Y=elevation`, `Z=plan Z`. Awatif's inspected examples and transformation code use `Z` as vertical. The adapter applies the proper-rotation mapping:

`Awatif [X, Y, Z] = [project X, -project Z, project Y]`.

- Node coordinates and displacements: metres; displacement is recovered from returned absolute positions.
- Global force components: N → kN by multiplying by `0.001`.
- Global moments: N·m → kN·m by multiplying by `0.001`.
- Elastic modulus and derived shear modulus: Pa → kN/m² by multiplying by `0.001`.
- Area: m²; second moments and torsion constant: m⁴; geometry: m.
- DOF order remains `[ux, uy, uz, rx, ry, rz]`; support restraints are permuted to match the coordinate rotation.
- Nodal force and moment vectors are rotated into Awatif axes before unit conversion. Authored load-case factors are applied only for the explicitly selected load combination; no jurisdictional factors are inferred.

## Local axes, section properties and releases

Awatif derives its own local basis from member geometry. The adapter reproduces the inspected `getTransformationMatrix` convention and compares it against each authored right-handed local basis. Only coincident or Y/Z-swapped axes (including sign reversals) are accepted. Arbitrary local-X roll is rejected instead of silently changing the section orientation. Section `Iy/Iz` and flexural release flags are permuted from the actual axis alignment.

The adapter rejects any torsional `rx` release because Awatif exposes only local `My/Mz` releases. Explicit `ry/rz` releases map to the upstream four-boolean release tuple. Semi-rigid spring behavior and translational end releases are not supported.

## Accepted and rejected loads

Accepted: explicitly targeted nodal point forces and nodal moments in global SI components, for one selected load case or one selected authored combination.

Rejected: all member distributed loads, unresolved node targets, unsupported load kinds and unknown load-case/combination IDs. No approximate distributed-load conversion is performed.

## Result mapping and diagnostics

- Returned absolute positions are differenced against the exact submitted node coordinates and rotated back to project XYZ displacements.
- Six-component global reactions are rotated back to project axes and converted from kN/kN·m to N/N·m.
- Member-end axial/shear/torsion/bending actions are mapped from Awatif local Y/Z axes to the authored project local axes and converted to N/N·m.
- The adapter validates array sizes, element identity coverage and finite numeric outputs. Missing, malformed or non-finite results fail closed.
- Global force and moment residuals are computed from the selected authored nodal actions plus returned support reactions, including `r × F` about the global origin.
- Released flexural end moments are checked against an explicit absolute tolerance. Failed checks remain visible in the result; they do not get zeroed by this adapter.
- The upstream public result function does not return nodal rotations; rotation output is explicitly `null`, not fabricated.

Default equilibrium tolerances are absolute `1e-3 N` and `1e-3 N·m`, plus relative `1e-8` against the sum of applied/reaction magnitudes. These are adapter regression thresholds, not engineering acceptance criteria.

## Verification performed in this increment

Focused tests cover coordinate/DOF permutations, SI-to-kN conversion, shear modulus derivation, section-axis swapping, per-end release mapping, load-case/combination expansion, unsupported torsional releases and distributed loads, arbitrary roll rejection, result mapping, global force/moment equilibrium, malformed solver outputs and deterministic engine failure.

The tests exercise the adapter with synthetic injected engine responses. They do **not** run Awatif itself and do not constitute independent validation of the upstream formulation. The actual GitHub Actions result is recorded in the pull request after CI completes.

## Remaining gates

1. Verify the published package artifact, exports, transitive dependency licences and exact lockfile integrity before adding a runtime dependency.
2. Execute the pinned upstream engine against the independent axial-bar, cantilever and simply-supported closed-form fixtures; retain numerical diffs and tolerances.
3. Compare portal and multi-storey frame results against an independently maintained solver under an approved licence.
4. Add matrix rank/conditioning estimates and internal mechanism diagnostics that do not rely only on global restraint rank.
5. Independently verify member-end action recovery and per-node equilibrium, including support reactions and any future distributed-load consistent vectors.
6. Add near-vertical, rotated-axis, release and singular-mechanism benchmarks using the actual engine.
7. Obtain qualified structural-engineer review before enabling results for real projects.

No structural design certification, code compliance, construction readiness or structural safety is claimed.
