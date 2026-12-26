# Independent global equilibrium audit kernel

Status: pure SI calculation and closed-form unit fixtures; not yet wired into worker.py.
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
