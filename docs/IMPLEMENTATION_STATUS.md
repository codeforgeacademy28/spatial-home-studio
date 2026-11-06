# Implementation status

Last updated: 2026-11-07

## Verified repository baseline

- Repository started with product README and architecture/governance direction.
- Initial application scaffold and interactive 3D concept workspace have now been committed.
- A small deterministic TypeScript building fixture defines two explicit levels and centreline walls in metres.
- A renderer adapter converts wall baselines into rectangular prism descriptors.
- The 3D viewport renders the demo building with orbit controls and level visibility.

## Implemented in this milestone

- React + TypeScript + Vite application shell.
- Responsive desktop workspace layout with tool rail, viewport, level explorer and properties panel.
- Three.js / React Three Fiber viewport with orbit navigation.
- Explicit two-level demo building model and metre-based wall data.
- Degenerate wall-baseline guard in the renderer-neutral wall descriptor.
- Explicit plan-to-world/world-to-plan transform adapter with finite-input checks and round-trip/yaw tests.
- Initial adoption decision: reuse patterns and evaluate libraries; do not copy whole applications.
- Added a renderer-independent wall-network geometry module that offsets centreline baselines by half-thickness, classifies shared endpoint L/T/cross junctions, computes deterministic miter joins and rejects invalid input.
- Added focused Vitest cases for single-wall offsets, L/T/cross endpoint junctions, input-order determinism and invalid geometry.

## Not implemented / not verified

- Wall network geometry currently handles shared endpoints only; interior segment crossings are not automatically split/noded.
- Wall footprints are independent 2D quads. A unified manifold wall region, vertical wall-face generation and solid topology are not implemented.
- No true door/window boolean voids, jamb/head/sill faces, room boundary extraction, holes or multiple polygon regions.
- No blueprint import, calibration or 2D drawing editor.
- No topology/room extraction, robust wall joins across arbitrary intersections, real door/window voids or stair geometry.
- The two-level sample is a visual fixture, not an architecturally complete house.
- No persistence, undo/redo state, component editing, first-person controller or exports.
- No structural, MEP, fire, accessibility or jurisdiction-specific code calculations.
- Starter and new geometry Vitest suites have been authored but have not been executed in this environment.
- Build, typecheck and real-browser interaction have not been run in this execution environment. Do not treat the UI as browser-accepted.

## Next engineering gates

1. Node interior segment intersections and validate endpoint graph topology.
2. Build consistent joined wall boundary regions and vertical wall faces.
3. Add hosted door/window openings that create real voids.
4. Extract room boundaries with holes and multiple polygons.
5. Introduce a canonical building schema with stable IDs, hosted openings, slabs, stairs, roofs and component instances.
6. Add a real 2D plan editor bound to the same canonical model.
7. Validate level transitions and first-person orientation before shipping walkthrough mode.

## Safety boundary

The current model is a design/visualization prototype only. It must not be used as construction documentation or as evidence of structural/code compliance.
