# Wall geometry core — first implementation gate

## Purpose

The first deterministic wall-network primitive converts centreline wall segments into two-sided plan footprints and resolves shared endpoint joins. It is renderer-independent and uses metres in the canonical plan X/Z coordinate plane.

## Contract

- Each wall has a stable caller-provided ID, a centreline start/end and positive thickness.
- The centreline is the authoritative baseline; offsets are generated at half the wall thickness on each side.
- Endpoint clusters are built deterministically from sorted wall IDs and endpoint names using the explicit `nodeTolerance` option (default `1e-7 m`).
- Junction rays are angle-sorted. Adjacent offset boundary lines are intersected to form mitres.
- Parallel/near-parallel or over-limit mitres use a deterministic midpoint/bevel fallback. The miter limit is relative to the larger incident half-thickness.
- Junction classification distinguishes endpoint, L, T, cross, generic corner, straight and complex nodes.
- Invalid IDs, non-finite coordinates, non-positive thickness, degenerate baselines and invalid tolerances are rejected.

## Current limitations — do not overstate

This is the first plan-footprint and endpoint-join gate, not the completed solid wall kernel.

- Only shared baseline endpoints are clustered. A baseline crossing another baseline in its interior must be explicitly split before this API is called; crossings are not automatically noded.
- The current output is a 2D four-corner footprint per wall. It does not yet union overlapping wall footprints into a single manifold region.
- No vertical wall-face triangulation, caps, solid boolean subtraction, door/window voids, room polygon extraction, holes or multi-polygon support are implemented here.
- The midpoint fallback is a geometric join policy, not a structural connection or code-compliance rule.
- The authored tests are not verification evidence until run in a clean install/CI environment.

## Required next gates

1. Add robust segment-intersection detection and explicit graph noding for interior L/T/cross intersections.
2. Replace independent footprints with a consistent joined boundary/topology representation; test manifoldness and winding.
3. Generate vertical wall surfaces and end/top/bottom faces from the canonical wall profile.
4. Subtract hosted door/window opening profiles to create true through-voids, including jamb, head and sill surfaces.
5. Extract room boundaries and support holes and multiple polygons with robust predicates.
6. Add deterministic golden fixtures, property/metamorphic tests and browser rendering acceptance.

The geometry remains an engineering prototype. No construction, structural or jurisdictional approval is implied.
