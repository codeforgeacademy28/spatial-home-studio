# Wall geometry pipeline

## Current deterministic pipeline

The geometry pipeline is layered and renderer-independent:

1. `buildWallNetwork` in `src/geometry/wall-network.ts` nodes baseline intersections, builds graph edges and extracts bounded simple room-face candidates.
2. `buildWallOffsetPanels` in `src/geometry/wall-offsets.ts` consumes that graph and canonical wall thicknesses to create two-sided plan offset panels.
3. `unionWallOffsetPanels` in `src/geometry/wall-regions.ts` boolean-unions panel footprints into non-overlapping plan regions and preserves room voids as holes.
4. `extrudeWallRegions` in `src/geometry/wall-solids.ts` extrudes each region into a closed prismatic shell with top/bottom caps and outer/inner vertical faces, validating that every shell edge has incidence two.
5. `buildWallSurfaces` in `src/geometry/wall-surfaces.ts` remains the opening-aware side-surface preview; volumetric opening subtraction is a separate pending step.
6. Opening reveals are generated as jamb, head and (when sill height is positive) sill quads spanning wall thickness.
7. Three.js will consume derived faces only; it must not own dimensions, wall identity or topology.

All plan coordinates and thicknesses use metres. The graph's explicit `GeometryTolerance` governs baseline intersection classification. Wall offsetting uses a separate angular denominator guard and a miter reach limit; these are not interchangeable tolerances.

## Offset-panel contract

- Input is a validated `WallNetworkResult` plus canonical wall IDs and positive thicknesses.
- Each graph edge becomes a wall panel with four plan corners offset by half the source wall thickness.
- Split edges retain the source `wallId`, while `edgeId` uniquely identifies each panel.
- At each graph node, incident rays are sorted by angle. L/generic corners use deterministic miter joins; T junctions preserve the continuous host strip and terminate the branch on the host face; four-way crossings preserve both continuous strips so the shared footprint is connected.
- Near-parallel or over-limit joins use a deterministic midpoint/bevel fallback to avoid unbounded spikes.
- Junction diagnostics classify endpoint, L, T, cross, generic corner, straight and complex nodes.
- An invalid wall graph or missing/invalid thickness is rejected rather than silently repaired.

## Important current limitations

- The output is a set of overlapping 2D offset panels, not a boolean-unioned wall region or manifold solid.
- Miter/bevel joins are a geometric footprint policy. They do not imply a structural connection or code-compliant detail.
- The wall graph currently rejects collinear overlaps rather than unioning them.
- Door/window openings are represented in the canonical schema and validated for host bounds, but no wall solid is yet cut. A decal or transparent plane is not an opening.
- Unioned plan regions can now be extruded into closed prismatic shells with top/bottom caps, inner/outer vertical faces and an exact edge-incidence-two closure check.
- The extruded base solids do not yet subtract hosted openings; the existing opening-aware surface preview remains separate. Boolean volumetric voids and manifold validation after opening subtraction are still pending.
- Openings that overlap on the same host wall are rejected. Opening spans are clipped across graph-split edges; jamb ownership is assigned only at the actual opening boundaries.
- Holes and multi-polygon room topology are not delivered by this increment.
- The studio now has an opt-in surface-preview mode using the same deterministic core output. It is a diagnostic view only; the standard wall-box renderer remains the default.
- Browser/manual visual acceptance of the preview is still outstanding.

## Next engineering gates

1. Subtract hosted opening footprints from the extruded wall volume per vertical interval and generate true jamb/head/sill boundaries.
2. Add manifold checks after opening subtraction for L/T/cross junctions, acute corners and mixed thicknesses.
3. Connect the closed-solid builder to the default 3D viewport and add golden visual fixtures.
4. Run property/metamorphic tests, browser acceptance and CI on all supported runtimes.

This remains an engineering prototype. It is not construction-certified output.
