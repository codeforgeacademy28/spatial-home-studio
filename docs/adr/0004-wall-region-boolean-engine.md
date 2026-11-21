# ADR 0004: Boolean union engine for wall plan regions

- Status: Accepted for a bounded geometry-core prototype; production adoption remains subject to review.
- Date: 2026-11-07

## Context

The offset-panel stage creates independent two-sided wall footprints. L/T/cross intersections can overlap, so downstream wall solids need a single non-overlapping plan region with stable outer rings and preserved holes. Implementing a sweep-line boolean engine inside this application would create a large numerical-maintenance burden.

## Decision

Use the pinned npm package `polyclip-ts@0.16.8` behind the renderer-independent adapter `src/geometry/wall-regions.ts`.

The adapter:
- validates each input panel as a simple ring before passing it to the boolean engine;
- sorts input panels by stable edge ID;
- unions panel polygons using the package's Martinez-Rueda-Feito implementation;
- validates every returned outer and inner ring with the application's explicit metre-based tolerances;
- normalizes outer rings counter-clockwise and holes clockwise;
- sorts output regions and holes deterministically;
- maps source edge/wall IDs back to each output component by testing panel centroids;
- rejects malformed output rather than silently repairing it.

The package is MIT licensed. Its implementation uses BigNumber-backed coordinates and declares `bignumber.js` and `splaytree-ts` as runtime dependencies. The upstream API documents non-overlapping MultiPolygon output and preserved interior rings. Sources: [package README](https://www.npmjs.com/package/polyclip-ts), [upstream repository](https://github.com/luizbarboza/polyclip-ts), [MIT license](https://github.com/luizbarboza/polyclip-ts/blob/main/LICENSE).

## Alternatives considered

- `polygon-clipping@0.15.7`: MIT and widely used, but its latest release is older and it does not provide the same BigNumber-backed TypeScript fork.
- A custom in-house polygon boolean engine: rejected for now because robust segment event ordering, coincident edges and hole topology are a substantial correctness burden.
- A larger CAD/geometry kernel: deferred until the application requires broader B-rep/solid operations and can justify the bundle/runtime cost.

## Risks and controls

- The package is maintained by a small upstream project and has a slower release cadence. Pin the exact version, review dependency changes, and retain independent geometry fixtures.
- BigNumber arithmetic does not make all application-level geometry exact: source coordinates are still JavaScript numbers, and final coordinates are converted back to numbers.
- The boolean output is only a 2D plan region. It does not establish wall-solid manifoldness, structural validity or construction compliance.
- No construction-certified result may be inferred from this operation.
- A committed dependency lockfile and a full transitive license/security inventory remain release gates.

## Consequences

The geometry core now has a deterministic adapter boundary for plan-region union. The next stage can extrude region rings and subtract opening footprints by vertical interval, while keeping the clipping dependency isolated from domain schema and rendering code.
