# Wall geometry pipeline

## Current deterministic pipeline

The geometry pipeline is layered and renderer-independent:

1. `buildWallNetwork` in `src/geometry/wall-network.ts` nodes baseline intersections, builds graph edges and extracts bounded simple room-face candidates.
2. `buildWallOffsetPanels` in `src/geometry/wall-offsets.ts` consumes that graph and canonical wall thicknesses to create two-sided plan offset panels.
3. `buildWallSurfaces` in `src/geometry/wall-surfaces.ts` lifts joined plan panels to vertical side faces and omits the hosted door/window rectangles.
4. Opening reveals are generated as jamb, head and (when sill height is positive) sill quads spanning wall thickness.
5. Three.js will consume derived faces only; it must not own dimensions, wall identity or topology.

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
- The current surface builder emits vertical side quads and hosted opening reveals, but it does not yet close wall ends, tops or bottoms, boolean-union junctions, triangulate a watertight solid or validate manifoldness.
- Openings that overlap on the same host wall are rejected. Opening spans are clipped across graph-split edges; jamb ownership is assigned only at the actual opening boundaries.
- Holes and multi-polygon room topology are not delivered by this increment.
- The studio now has an opt-in surface-preview mode using the same deterministic core output. It is a diagnostic view only; the standard wall-box renderer remains the default.
- Browser/manual visual acceptance of the preview is still outstanding.

## Next engineering gates

1. Close wall end/top/bottom surfaces and define explicit ownership at shared junctions.
2. Add robust wall-region union and topology/manifold checks for L/T/cross junctions, acute corners and mixed thicknesses.
3. Add room-boundary holes and multiple polygon regions; verify winding and containment.
4. Connect the surface/solid builder to the 3D viewport and add golden visual fixtures.
5. Run property/metamorphic tests, browser acceptance and CI on all supported runtimes.

This remains an engineering prototype. It is not construction-certified output.
