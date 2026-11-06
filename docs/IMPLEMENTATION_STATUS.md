# Implementation status

Last updated: 2026-11-07

## Implemented

- React + TypeScript + Vite application shell and Three.js / React Three Fiber viewport.
- Responsive studio workspace with project/level navigation and property panel.
- Explicit metre-based two-level demo fixture and renderer-neutral wall-prism descriptor.
- Plan/world coordinate adapters with explicit yaw convention and round-trip tests.
- Renderer-independent planar geometry primitives: signed ring area, segment intersection classification, simple-ring validation, and point-in-ring with explicit boundary result.
- Explicit linear and area tolerances; degenerate segments and malformed rings are reported instead of silently repaired.
- Wall-network topology prototype: deterministic wall-ID ordering, intersection splitting for proper crossings and endpoint-on-baseline T-junctions, graph node/edge generation, dangling-endpoint diagnostics, overlap rejection and bounded simple-face (room) extraction.
- Wall-network tests for rectangular rooms, T-junction partitioning, crossing nodes, overlap diagnostics, dangling/degenerate walls and input-order determinism.
- Canonical multi-storey document schema v1 with stable IDs for storeys, walls, hosted openings and stair connections.
- Deterministic model-consistency diagnostics for duplicate IDs, invalid wall dimensions, missing opening hosts, opening bounds, storey references and supplied stair rise/tread/headroom constraints.
- New wall-offset panel core: consumes noded graph edges and canonical wall thicknesses, offsets each side by half-thickness, resolves endpoint L/T/cross mitres, and applies a bounded deterministic bevel fallback for near-parallel/acute joins.
- Wall-offset tests for isolated walls, shared L joins, graph-noded T and cross junctions, input-order determinism, mixed thickness and invalid input.
- Architecture, engineering, roadmap, provenance and change-governance documentation.

## Not implemented

- Boolean union of offset panels into one consistent wall region and manifold solid topology.
- Vertical wall-face generation, closed top/bottom/end surfaces and robust watertightness validation.
- Actual hosted door/window void subtraction and jamb/head/sill surface generation. Opening dimensions and host bounds are validated in the canonical schema only.
- Room boundary holes, nested rings and multiple polygon regions.
- Blueprint image/PDF/CAD import, calibration and 2D sketch editor.
- Canonical parametric building schema for slabs, ceilings, roofs, detailed stair solids/landings, MEP and furniture.
- Multi-floor authoring/editing, constraints, undo/redo, persistence and design-option comparison.
- First-person controller, collision, stair traversal and navigation validation.
- Quantity schedules, drawing sheets, IFC/CAD exchange and engineering analysis.
- Jurisdiction-specific structural, fire, accessibility, electrical and plumbing compliance.

## Verification status

- Earlier planar geometry/schema increment: GitHub Actions typecheck, unit tests and production build passed on commit `d254110`.
- Wall-network topology increment: GitHub Actions typecheck, unit tests and production build passed on commit `e59d33a`, as recorded in PR #2.
- Wall-offset panel increment: tests are authored but have not yet run in this execution. CI is required before treating them as passed.
- Browser/manual acceptance and geometry fuzz/property testing remain outstanding.
- Dependency lockfile and licence inventory status must be checked before release.

## Engineering boundary

The application remains a design/visualization prototype. No generated geometry is certified for construction. Construction use requires project-specific inputs, validated engineering workflows, applicable local standards and qualified professional review.
