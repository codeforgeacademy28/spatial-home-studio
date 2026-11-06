# Wall geometry pipeline

## Current deterministic pipeline

The geometry pipeline is layered and renderer-independent:

1. `buildWallNetwork` in `src/geometry/wall-network.ts` nodes baseline intersections, builds graph edges and extracts bounded simple room-face candidates.
2. `buildWallOffsetPanels` in `src/geometry/wall-offsets.ts` consumes that graph and canonical wall thicknesses to create two-sided plan offset panels.
3. A later solid builder will turn the offset/topology result into vertical wall faces and subtract hosted openings.
4. Three.js will consume derived meshes only; it must not own dimensions, wall identity or topology.

All plan coordinates and thicknesses use metres. The graph's explicit `GeometryTolerance` governs baseline intersection classification. Wall offsetting uses a separate angular denominator guard and a miter reach limit; these are not interchangeable tolerances.

## Offset-panel contract

- Input is a validated `WallNetworkResult` plus canonical wall IDs and positive thicknesses.
- Each graph edge becomes a wall panel with four plan corners offset by half the source wall thickness.
- Split edges retain the source `wallId`, while `edgeId` uniquely identifies each panel.
- At each graph node, incident rays are sorted by angle. Adjacent offset boundary lines are intersected to produce deterministic miter joins.
- Near-parallel or over-limit joins use a deterministic midpoint/bevel fallback to avoid unbounded spikes.
- Junction diagnostics classify endpoint, L, T, cross, generic corner, straight and complex nodes.
- An invalid wall graph or missing/invalid thickness is rejected rather than silently repaired.

## Important current limitations

- The output is a set of overlapping 2D offset panels, not a boolean-unioned wall region or manifold solid.
- Miter/bevel joins are a geometric footprint policy. They do not imply a structural connection or code-compliant detail.
- The wall graph currently rejects collinear overlaps rather than unioning them.
- Door/window openings are represented in the canonical schema and validated for host bounds, but no wall solid is yet cut. A decal or transparent plane is not an opening.
- No vertical face triangulation, jamb/head/sill surfaces, watertight solid validation, holes or multi-polygon room topology is delivered by this increment.
- Browser viewport integration and manual visual acceptance are not part of this core-only increment.

## Next engineering gates

1. Generate vertical wall faces and close end/top/bottom surfaces from the joined offset representation.
2. Subtract hosted rectangular door/window voids and generate jamb, head and sill surfaces.
3. Add robust wall-region union and topology/manifold checks for L/T/cross junctions, acute corners and mixed thicknesses.
4. Add room-boundary holes and multiple polygon regions; verify winding and containment.
5. Connect the solid builder to the 3D viewport and add golden visual fixtures.
6. Run property/metamorphic tests, browser acceptance and CI on all supported runtimes.

This remains an engineering prototype. It is not construction-certified output.
