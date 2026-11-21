# Structural diagnostics contract

## Purpose and boundary

This module adds two deterministic pre-analysis checks over the canonical structural model. It does **not** solve a frame, calculate reactions, member actions, deflections, capacities or code compliance.

## Global rigid-body restraint screen

`assessGlobalRigidBodyRestraints` assembles the six rigid-body displacement constraints for global translations and rotations. Each explicit support restraint contributes a row using the node's global position (plan X, elevation Y, plan Z); a scaled partial-pivot Gaussian elimination estimates matrix rank.

- Rank 6 means the authored support conditions restrain the six global rigid-body modes.
- Rank below 6 reports the remaining global rigid-body mode count.
- Dangling or non-finite support references are ignored and make the result indeterminate.
- This screen cannot detect internal member mechanisms, singular/ill-conditioned structural stiffness, member buckling, second-order effects, flexible joint behavior or local instability. A rank-6 result is not a stability certification.

## Nodal action resultant bookkeeping

`calculateNodalActionResultant` sums explicitly authored nodal point forces and nodal moments in global SI coordinates. It reports the resultant force and moment about the global origin, including `r × F` for each point force.

Member distributed loads are not converted to equivalent nodal actions; they are returned as unsupported IDs and make the result incomplete. Missing/non-finite nodal references likewise make the result incomplete. The function never invents support reactions to make the equations balance.

Force and moment tolerances are separate absolute SI thresholds (N and N·m). A zero-resultant-within-tolerance result is reported only when the input subset is complete and both residual magnitudes are within their declared tolerances.

## Verification fixtures

Tests cover a fixed-node rank-6 restraint, rank deficiency, spatial support position, dangling support indeterminacy, equal-and-opposite nodal forces with a non-zero couple, applied nodal couples, unsupported distributed loads and invalid tolerances.

These fixtures are algebraic regression oracles, not independent validation of a structural solver. Solver selection/integration, stiffness conditioning, internal mechanism detection, reaction recovery, member-force equilibrium and professional engineering review remain release gates.
