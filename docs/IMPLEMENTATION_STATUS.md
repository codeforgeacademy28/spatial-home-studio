# Implementation status

Last updated: 2026-11-07

## Implemented

- React + TypeScript + Vite application shell and Three.js / React Three Fiber viewport.
- Responsive studio workspace with project/level navigation and property panel.
- Explicit metre-based two-level demo fixture and renderer-neutral wall-prism descriptor.
- Plan/world coordinate adapters with explicit yaw convention and round-trip tests.
- Renderer-independent planar geometry primitives: signed ring area, segment intersection classification, simple-ring validation, and point-in-ring with explicit boundary result.
- Explicit linear and area tolerances; degenerate segments and malformed rings are reported instead of silently repaired.
- Canonical multi-storey document schema v1 with stable IDs for storeys, walls, hosted openings and stair connections.
- Deterministic model-consistency diagnostics for duplicate IDs, invalid wall dimensions, missing opening hosts, opening bounds, storey references and supplied stair rise/tread/headroom constraints.
- Starter unit tests for wall descriptors, coordinate transforms, planar geometry and canonical building-model validation.
- Architecture, engineering, roadmap, provenance and change-governance documentation.

## Not implemented

- Blueprint image/PDF/CAD import, calibration and 2D sketch editor.
- Robust wall offsetting, corner joins, T-junction resolution, wall-face generation and hosted openings.
- Room graph extraction from wall networks, holes/multi-polygons and room boundary repair.
- Canonical parametric building schema with stable IDs for slabs, ceilings, roofs, stairs, doors, windows, MEP and furniture.
- Multi-floor authoring/editing, constraints, undo/redo, persistence and design-option comparison.
- First-person controller, collision, stair traversal and navigation validation.
- Quantity schedules, drawing sheets, IFC/CAD exchange and engineering analysis.
- Jurisdiction-specific structural, fire, accessibility, electrical and plumbing compliance.

## Verification status

The new geometry functions include automated Vitest cases, but this remote editing session cannot execute npm install, typecheck, tests, production build or browser acceptance. These checks remain **not run**, not passed. A lockfile and dependency licence inventory are also outstanding.

## Engineering boundary

The application remains a design/visualization prototype. No generated geometry is certified for construction. Construction use requires project-specific inputs, validated engineering workflows, applicable local standards and qualified professional review.
