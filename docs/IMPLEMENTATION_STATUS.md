# Implementation status

Last updated: 2026-11-08

## Implemented

- React + TypeScript + Vite application shell and Three.js / React Three Fiber viewport.
- Responsive studio workspace with project/level navigation and property panel.
- Explicit metre-based two-level demo fixture and renderer-neutral wall-prism descriptor.
- Plan/world coordinate adapters with explicit yaw convention and round-trip tests.
- Renderer-independent planar geometry primitives: signed ring area, segment intersection classification, simple-ring validation, and point-in-ring with explicit boundary result.
- Explicit linear and area tolerances; degenerate segments and malformed rings are reported instead of silently repaired.
- Wall-network topology prototype: deterministic wall-ID ordering, intersection splitting for proper crossings and endpoint-on-baseline T-junctions, graph node/edge generation, dangling-endpoint diagnostics, overlap rejection and bounded simple-face (room) extraction.
- Wall-network tests for rectangular rooms, T-junction partitioning, crossing nodes, overlap diagnostics, dangling/degenerate walls and input-order determinism.
- Canonical multi-storey document schema v1 with stable IDs for storeys, walls, hosted openings and stair connections; walls may declare an optional absolute world `baseElevation` in metres, defaulting to their storey elevation.
- Deterministic model-consistency diagnostics for duplicate IDs, invalid wall dimensions, missing opening hosts, opening bounds, storey references and supplied stair rise/tread/headroom constraints.
- New wall-offset panel core: consumes noded graph edges and canonical wall thicknesses, offsets each side by half-thickness, resolves endpoint L/T/cross mitres, and applies a bounded deterministic bevel fallback for near-parallel/acute joins.
- Wall-offset tests for isolated walls, shared L joins, graph-noded T and cross junctions, input-order determinism, mixed thickness and invalid input.
- Vertical wall-side surface generation from offset panels using canonical storey elevations and wall heights.
- Hosted rectangular door/window voids cut from side faces, with thickness-spanning jamb/head/sill reveal quads; openings are clipped across graph-split edges and overlapping openings are rejected.
- Wall-surface tests for solid wall sides, door voids, window sill/head/jambs, openings crossing graph splits and invalid/overlapping openings.
- Added canonical door/window examples to the two-storey starter building and a viewport toggle that renders deterministic wall-side/reveal surfaces instead of legacy wall boxes.
- Added an explicit on-screen warning that the preview is an open surface set, not a closed wall solid; standard box rendering remains available.
- Added a boolean wall-plan region adapter using pinned MIT-licensed `polyclip-ts@0.16.8`; validates input panels and output rings, preserves holes, normalizes winding and restores source panel identity.
- Added prismatic wall-region extrusion with top/bottom polygon caps, outer/inner vertical quads, volume calculation and closed-shell validation requiring every mesh edge to have exactly two incident faces. Room holes remain open through both caps and are bounded by inner vertical faces.
- Added volumetric hosted-opening subtraction by vertical interval: doors/windows remove the full wall-thickness footprint only between sill and head, then each resulting band is extruded into closed cells. Added volume accounting and tests for door/window voids, overlap rejection and host bounds.
- Added per-wall absolute base-elevation support to wall-side surfaces, hosted-opening reveals, vertical volume band partitioning and stitched shells; opening sill/head elevations are measured from each host wall's own base. Mixed base/top elevations require original offset panels so active wall material is reconstructed explicitly per band.
- Added a unified boundary-shell stitcher: removes internal band caps, adds only exposed sill/head interface caps, subdivides shared edges across adjacent bands and checks edge incidence exactly two and a connected degree-two vertex link at every shell vertex after opening subtraction.
- Added a seeded, dependency-free metamorphic suite across 12 reproducible mixed-height/mixed-base wall layouts; verifies analytic base/removed/remaining volumes, contiguous vertical bands, closed-shell edge/vertex-link topology, input-order determinism and translation invariance.
- Added a renderer-independent swept-disc collision query against boolean-unioned wall plan regions. It tests the complete movement segment against outer and hole boundaries, prevents tunnelling through joined L/T/cross wall footprints, preserves enclosed-void clearance and returns deterministic colliding-region IDs.
- Added L-mitre hosted-opening fixtures proving that a host-contained near-corner opening preserves the perpendicular branch and stitches to a closed shell, a rectangular footprint extending beyond the host miter is rejected, and a tangent cut is rejected with an explicit diagnostic instead of leaking a low-level degenerate-segment error.
- Connected the unified opening-aware shell to the opt-in Three.js Solid preview for both demo storeys; cap polygons with holes are triangulated by Three.js ShapeUtils only at the renderer boundary. The standard box model remains the default.
- CI now reports npm audit findings and blocks high/critical dependency vulnerabilities; Vitest was upgraded to pinned 5.1.0 after the previous 3.x dependency tree reported critical advisories.
- Corrected T-junction footprint construction so the branch terminates on the continuous host-wall face; four-way crossings preserve both continuous strips. Boolean-union tests verify connected L/T/cross regions and exact T/cross footprint areas.
- Architecture, engineering, roadmap, provenance and change-governance documentation.

## Not implemented

- Arbitrary mitred-end opening placements and generalized wall-junction boolean repair remain unsupported; invalid or uncontained cuts are rejected rather than silently healed.
- Room boundary holes, nested rings and multiple polygon regions.
- Blueprint image/PDF/CAD import, calibration and 2D sketch editor.
- Canonical parametric building schema for slabs, ceilings, roofs, detailed stair solids/landings, MEP and furniture.
- Multi-floor authoring/editing, constraints, undo/redo, persistence and design-option comparison.
- First-person controller integration of the joined-wall collision query, elevation filtering and hosted-opening-aware passage; physical 3D collision against rails, stair edges and overhead solids.
- Quantity schedules, drawing sheets, IFC/CAD exchange and engineering analysis.
- Jurisdiction-specific structural, fire, accessibility, electrical and plumbing compliance.

## Verification status

- Earlier planar geometry/schema increment: GitHub Actions typecheck, unit tests and production build passed on commit `d254110`.
- Wall-network topology increment: GitHub Actions typecheck, unit tests and production build passed on commit `e59d33a`, as recorded in PR #2.
- Wall-offset panel increment: GitHub Actions passed TypeScript typecheck, Vitest unit tests and production build on commit `f533e04`.
- Wall-side/opening surface increment: GitHub Actions run `42309448327` passed typecheck, unit tests and production build.
- Viewport wall-surface preview increment: GitHub Actions run `42309877759` passed typecheck, unit tests and production build.
- Wall plan-region union increment: GitHub Actions run `42310460021` passed dependency audit (0 vulnerabilities), TypeScript typecheck, all 47 unit tests and production build.
- Production build currently emits a 1.34 MB minified JavaScript chunk (389.7 kB gzip); code splitting is a performance follow-up, not a correctness failure.
- Seeded metamorphic geometry verification now covers 12 reproducible wall-volume layouts; broad adversarial fuzzing, near-degenerate numerical cases and browser/manual acceptance remain outstanding.
- Dependency lockfile and licence inventory status must be checked before release.

- Per-wall absolute base-elevation increment: GitHub Actions run `42444603635` passed dependency installation, npm audit (0 vulnerabilities), TypeScript typecheck, all 74 Vitest tests across 13 files and production build. Earlier runs `42444508314` and `42444518044` failed in shell fixtures because supplied operation top elevations did not match the highest absolute wall top; the fixture bounds were corrected and the latest head passed.
- Seeded wall-volume metamorphic increment: GitHub Actions run `42444983345` passed npm audit (0 vulnerabilities), TypeScript typecheck, all 75 Vitest tests across 14 files and production build on commit `d835f22`.
- Joined-wall swept collision increment: regression tests and documentation have been added on this dependent branch; CI/typecheck/test/build verification is pending.

## Engineering boundary

The application remains a design/visualization prototype. No generated geometry is certified for construction. Construction use requires project-specific inputs, validated engineering workflows, applicable local standards and qualified professional review.
