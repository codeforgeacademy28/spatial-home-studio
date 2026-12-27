# Independent global equilibrium audit kernel

Status: wired into the Python worker response as an independent external-equilibrium diagnostic; closed-form unit fixtures are present. It runs after actual PyNite reactions and member actions have been collected.
Branch: feat/pynite-independent-global-equilibrium-audit, stacked on PR #343.
Solver remains PyNiteFEA 3.2.1, immutable source revision 88787712a4b0ff2269d266dbef75612e7f8802a9, MIT. No dependency added.

## Contract and units

Coordinates/member lengths are m; nodal/member point forces N; distributed force intensities N/m; moments N*m. The audit consumes the authored plan's uppercase FX/FY/FZ member directions as global axes, applies the selected load-combination factor once, and computes force and moment sums about the global origin.

Nodal force moments include position cross force. Nodal moments are added directly. Member point loads use their interpolated global application point. Linearly varying distributed loads use exact resultant and first-moment integration over the authored interval. Support reactions must be supplied as actual solver results in FX,FY,FZ,MX,MY,MZ order; no missing reaction is inferred.

The output contains applied resultants, support-reaction resultants and six residual components. No tolerance or pass/fail verdict is applied. A later caller must justify scale-aware tolerances independently.

## Independent fixtures

Six unittest methods cover nodal force/reaction-moment balance, interior member point-force moment, partial-span varying distributed-load integration, combination-factor application, malformed/missing reactions, non-finite loads and invalid/duplicate targets. Expected values come from direct vector statics and analytic integration, not PyNite output. Tests are committed; execution awaits this PR's workflow.

## Limitations

This kernel is not yet called from worker.py. It audits external global equilibrium only; member-end action and member free-body verification are not included. It assumes the model plan's uppercase member load directions are global. It does not diagnose internal mechanisms, conditioning, buckling, second-order response, code compliance or structural adequacy. A small residual is not a safety determination. Human engineering review remains mandatory.


## Worker integration (27 December 2026)

The worker now calls this independent Python audit after PyNite completes and after all node reaction and member-end result vectors have passed finite/dimension validation. It supplies only reactions for node IDs explicitly present in the plan's support definitions; non-support nodes are not counted as reaction sources. The selected combination factors and authored load operations are passed unchanged to the audit, which applies each factor once.

The response exposes the raw force and moment residuals under `verification.globalEquilibriumAudit`. Its status remains `computed-not-a-design-check`; the worker does not convert the residual into a pass/fail safety verdict. The existing TypeScript protocol/result validation remains a separate independent consumer-side check; this Python implementation is intentionally an independent cross-check, not a replacement for it.

A focused worker test verifies that the audit is present, consumes one declared support node, returns six residual components and preserves the false design-code/benchmark flags. The worker suite's actual CI result for this commit is the required verification; no local execution is claimed here.
