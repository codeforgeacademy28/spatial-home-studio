# Stair authoring contract

Status: straight-flight authoring and insertion of collinear intermediate landings are implemented in the 2D plan editor; turned/switchback routing, code checks and browser acceptance remain outstanding.

## Authoring workflow

- Select the lower storey and choose **Draw stair**.
- Select a higher target storey, then click the lower-flight start and end points on the plan.
- The editor derives a riser count from the storey rise (approximately 180 mm per riser), computes exact riser height from the actual elevation difference, and uses the selected tread depth and width.
- The run must accommodate one tread per riser at the selected tread depth. Invalid or too-short runs are rejected before commit.
- A conservative axis-aligned upper-floor opening is derived from the stair run, width and end landing allowance. The canonical stair is committed through `stair.add`; updates/removal use `stair.update` and `stair.remove`.
- Stair changes participate in the shared immutable command history and appear in the existing 3D stair renderer.

## Canonical validation

The domain command checks stable IDs, distinct existing storeys, ascending elevation, finite positive dimensions, valid non-empty floor-opening bounds, positive flight runs, integer riser counts, per-flight tread/riser dimensions, sum of flight risers, total rise against the storey elevation difference (0.02 m tolerance), and landing dimensions/riser indices. Nested flight, landing and opening-bound arrays are deep-cloned for command/history safety.

## Explicit limitations

- The editor can split the longest eligible flight at a riser boundary and insert an intermediate landing. The split preserves total risers, rise, run-per-riser and command-history undo/redo. Repeated splits can create several collinear flights and landings.
- This first multi-flight increment is collinear only: it does not yet create quarter-turns, switchbacks, winders or user-positioned flight geometry. Landing footprints are axis-aligned rectangles.
- The legacy openingBounds remains an axis-aligned validation envelope, but the rendered/collision slab cutout is now the boolean union of oriented flight-corridor polygons and the exact lower/intermediate/upper landing footprints. Diagonal stairs no longer remove unused bounding-box corners. Arbitrary user-authored polygonal void editing remains outstanding.
- Headroom is stored and editable but is not measured against overhead solids. Handrail/guard geometry and collision are not validated by this command.
- No jurisdictional stair width, riser/tread, landing, handrail, guard, fire or accessibility compliance is certified. Project-specific review by qualified professionals is required.
- Browser/touch acceptance, stair navigation collision, and persistent project storage remain outstanding.

## Flight-to-landing topology validation

- Every adjacent pair of authored flights must have exactly one intermediate landing at the cumulative riser index.
- Both flight endpoints must fall within the landing footprint plus half the stair width; disconnected runs and orphan/duplicate intermediate landings are rejected atomically.
- This is a geometric connectivity check, not a walking-surface, structural, headroom, handrail or jurisdictional compliance certification.

## Quarter-turn flight editing

- Select a stair with an intermediate landing. The stair inspector exposes **Turn left 90°** and **Turn right 90°** for each landing that has an outgoing flight.
- The operation rotates the outgoing flight's start/end around the fixed landing centre, preserving its run length, riser count, tread depth and rise. The canonical `stair.update` command validates the result and shared undo/redo remains available.
- The upper-storey opening bounds are expanded to include the rotated flight and landing footprints. They remain an axis-aligned bounding rectangle, not an exact rotated polygonal opening; this may remove more slab than necessary.
- This is a quarter-turn geometry edit, not a complete switchback route planner. It does not solve stairwell fit, headroom, guard/handrail collisions, structural support, egress or local code compliance.

## Slab opening envelope validation

- Canonical stair commands now verify that the axis-aligned upper-storey opening contains the full plan footprint of every flight (including stair width) and every intermediate landing rectangle.
- Increasing stair width through a validated stair update expands the conservative opening envelope to contain the wider flight footprints; shrinking or manually narrowing an opening never silently repairs an invalid cut.
- An opening that clips any stair footprint is rejected atomically before it reaches rendering or project persistence.
- This validates only the authored 2D envelope. It does not subtract an exact polygonal void, inspect slab thickness/reinforcement, verify headroom or collision, or certify structural/fire/accessibility compliance.


## Walkthrough stair-solid collision

- Stair treads and risers are generated as oriented convex boxes; intermediate and end landings use the same box dimensions as the 3D renderer.
- Flight handrails and posts use analytic finite circular-cylinder collision shapes. The renderer and collision model share their radii, heights and offsets from stair-solid-collision.ts.
- The walkthrough continuously sweeps its finite-height vertical cylinder against these solids. While on a validated stair/landing path, the analytic stair-progress controller treats that stair's treads, risers and landings as support surfaces; rails/posts remain blocking. Outside the active path all stair solids block.
- Landing-perimeter rails and posts are now generated around lower, intermediate and upper landing footprints from deterministic convex flight-corridor intersections. Lower/upper end-landing openings extend to the floor-side edge; intermediate landing gaps are limited to actual flight-corridor intersections. Renderer and collision share the same segment descriptors. This is not a code-compliant guard design.
- Exact polygonal stairwell opening boundaries remain outstanding; the current opening is still an axis-aligned conservative envelope and browser acceptance is required.
- This is collision geometry, not a stair/handrail/guard/headroom, structural, fire-egress, accessibility or jurisdictional compliance check.


## Exact stairwell opening geometry

- The slab cutout is generated from the same canonical flight corridors and landing footprints used by stair collision/rendering; it is not the full openingBounds rectangle.
- Flight corridors are oriented polygons expanded to the rail-centreline envelope. Lower, intermediate and upper landings use their actual axis-aligned box footprints.
- The footprint union must remain inside the legacy bounds envelope and be fully contained in the destination floor domain. Separate stair openings may touch but may not overlap in positive area.
- Legacy single-flight projects are supported without a schema migration. User-authored arbitrary polygonal opening editing is not yet implemented.


## Ceiling interaction and geometric head clearance

Horizontal `CeilingSurface` elements are owned by a storey. Their soffit elevation is measured above the storey datum and positive thickness extends upward. The walkthrough tests the finite-height controller body continuously against these solids on every storey, so a stair movement sweep that penetrates a low ceiling is blocked. Courtyard/service holes and disconnected ceiling regions are preserved.

This is a controller-clearance envelope, not a measured or certified stair-headroom value. The current stair `headroom` field remains authored metadata; no jurisdictional headroom, fire-egress, accessibility or building-code compliance is inferred.
