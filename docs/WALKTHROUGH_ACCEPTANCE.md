# Walkthrough consolidated acceptance checklist

Use this once the stacked walkthrough PRs have been integrated and the application is deployed locally or in a preview environment. This is a manual browser/device checklist; passing automated unit tests does not replace it.

## Storey authoring and elevation

- [ ] Add a new storey and confirm its default elevation is above the highest declared storey datum.
- [ ] Edit the active storey's name and floor-to-floor metadata; confirm the project explorer and model summary update.
- [ ] Edit a storey base elevation without connected stairs; confirm views move to the new elevation without changing plan coordinates.
- [ ] Attempt an elevation equal to or within 1e-6 m of another storey; confirm rejection and unchanged prior value.
- [ ] Move a connected stair's destination storey so its rise no longer matches; confirm rejection is atomic.
- [ ] Confirm the storey datum field is locked and domain commands reject changes while structural members/nodes reference the storey.
- [ ] Delete an empty storey and verify undo/redo restores/removes it in the original collection position.
- [ ] Confirm storeys with walls, rooms, floor regions, structural elements/nodes or connected stairs cannot be deleted.
- [ ] Confirm floor-to-floor metadata edits do not silently move adjacent storeys.

## Desktop
- [ ] Enter Walkthrough from the 3D model and confirm pointer lock starts only after clicking the viewport.
- [ ] Look around with the mouse; confirm pitch is bounded and Escape releases pointer lock.
- [ ] Move with WASD and arrow keys; confirm acceleration/deceleration feels controlled and diagonal movement is not faster than straight movement.
- [ ] Walk into each internal/exterior wall face and corner; confirm the camera cannot pass through solid material and can slide along an unobstructed wall.
- [ ] Pass through each explicitly modeled internal door; confirm adjacent solid wall sections and windows remain blocking.
- [ ] Exit through the ground-floor exterior door, walk around within the site bounds and re-enter; confirm other exterior wall spans block passage.
- [ ] Watch the room label change as you cross internal doors and move outside.

## Switchback stair and storey transitions
- [ ] Approach the lower landing and enter the first flight without clipping into the handrails.
- [ ] Walk up the first flight; confirm camera height changes in eased per-riser steps rather than following a continuous ramp.
- [ ] Turn across the intermediate landing; confirm camera height holds steady and movement does not get stuck at the turn.
- [ ] Walk up the second flight; confirm the active storey changes only after reaching the upper landing.
- [ ] Confirm the upper floor slab opening is visible around the switchback while approaching and climbing.
- [ ] Walk back down both flights and across the landing; confirm the reverse transition returns to the ground storey.
- [ ] Change the selected storey manually and confirm a collision-free spawn is selected on that storey.

## Visual and mobile checks
- [ ] Confirm all declared storeys remain visible in first-person mode, including destination-floor walls and slab openings.
- [ ] Confirm visible door/window openings match the hosted-opening collision behaviour.
- [ ] Confirm tread/riser, landing and handrail meshes align with the navigation path.
- [ ] On a touch device, use the D-pad to move and drag the look pad to rotate; confirm pointer gestures do not leave movement keys stuck.
- [ ] Rotate/resize the viewport and check the HUD and touch controls remain usable.

## Release gates
- [ ] GitHub Actions dependency audit, TypeScript typecheck, unit tests and production build all pass on the final integrated commit.
- [ ] Review browser console for runtime errors and WebGL warnings.
- [ ] Test at least one desktop browser and one mobile browser/device.
- [ ] Review the documented limitations: demo room polygons are explicit, collision is against finite individual wall footprints (not joined wall solids), and the prototype is not an egress/accessibility/code-compliance or construction-safety validator.

Record browser/device, commit SHA, test date and any failed step in the PR discussion before promoting the stacked changes out of draft.

## Joined-wall collision checks added

- [ ] Verify joined L/T/cross junctions at actual browser camera scale, including finite end clearances.
- [ ] Verify door passage at sill/head boundaries and confirm windows remain non-traversable.
- [ ] Verify movement while ascending/descending stairs selects the correct wall vertical band.
- [ ] Verify invalid/overlapping wall topology fails closed and surfaces a useful diagnostic.
- [ ] Verify large-model geometry cache invalidation by replacing the immutable building-model snapshot.
- [ ] Perform desktop and mobile browser acceptance; automated CI does not replace this check.


## Structural analysis reference verification

- [x] Automated regression fixtures compare selected simply supported and fixed-fixed uniform-load frame responses with independent closed-form reference equations.
- [ ] Compare identical portal-frame and multi-storey-frame inputs/results against a separately licensed, pinned reference solver.
- [ ] Complete browser/device acceptance for structural authoring, analysis execution, diagnostics and result export.
- [ ] Obtain qualified structural-engineer review before any real-project structural use or compliance claim.


## Room coverage region-set checks

- [ ] Confirm a target floor domain with two overlapping polygon regions is rejected with an explicit diagnostic rather than double-counted.
- [ ] Confirm a single room containing overlapping polygon regions is rejected atomically.
- [ ] Confirm edge-adjacent target regions and an island strictly inside a parent region's courtyard hole are accepted.
- [ ] Confirm overlap between distinct room IDs is reported separately from overlap within one room's region collection.


## Finite-height wall-solid collision regression coverage

- [x] Automated test: continuous body sweep detects tunnelling through joined cross-junction wall material.
- [x] Automated test: walls wholly above the finite body do not block it; collision begins when vertical intervals overlap.
- [x] Automated test: vertical movement is clipped to the wall-band overlap interval.
- [x] Automated test: a body that fits through a hosted door is clear, while insufficient jamb clearance collides.
- [x] Automated test: window sill/head bands remain blocking for a full-height body.
- [x] Automated test: courtyard holes preserve interior clearance.
- [ ] Integrate the finite-height wall-solid query into the walkthrough controller and verify cache invalidation after edits.
- [ ] Add rounded capsule end-caps, slab/ceiling, stair-edge, handrail and overhead collision acceptance.
- [ ] Repeat desktop/mobile browser checks against the integrated controller. Unit tests do not replace browser/device acceptance.


## Walkthrough finite-height controller integration

- [x] Build/cache the validated wall-solid model per immutable building snapshot and storey.
- [x] Verify walkthrough room resolution, spawn and collision all use the active editable project snapshot.
- [x] Test finite-height sweeps against all storeys, including adjacent-storey walls during stair traversal.
- [x] Test raised door sills, vertical tunnelling with clear endpoints and cache invalidation after snapshot replacement.
- [ ] Add rounded capsule end-caps, slab/floor/ceiling, stair-edge, handrail and overhead-solid collision.
- [ ] Complete desktop/mobile browser acceptance and large-model collision-cache performance profiling.


## Parametric storey slab thickness

- [ ] Change a storey's slab thickness and confirm the slab top remains at the storey elevation while its underside moves downward by the entered amount.
- [ ] Confirm courtyard holes, disconnected floor regions and stair openings remain voids after changing thickness.
- [ ] Duplicate a storey with an explicit slab thickness and confirm the value is copied; undo/redo restores the exact prior value.
- [ ] Restore a legacy version-1 project without `slabThickness` and confirm the 0.18 m display default is preserved.
- [ ] Confirm zero, negative, null and non-finite thickness values are rejected without changing the project snapshot.
- [ ] Treat the field as display geometry only; do not infer structural adequacy, reinforcement or code compliance from thickness.


## Parametric single-plane roof authoring

- [ ] Add a roof to a storey with an explicit floor boundary and confirm disconnected regions and courtyard holes are retained.
- [ ] Add a roof to a storey without an explicit floor boundary and confirm the documented exterior-wall envelope fallback is used.
- [ ] Change roof height-at-origin and X/Z rise gradients; compare sample top-plane points with the documented plane equation.
- [ ] Confirm the underside is offset by configured thickness along the plane normal, including on a sloped roof.
- [ ] Confirm roof geometry is rendered from the active project snapshot and preserved after local save/restore.
- [ ] Duplicate a storey containing a roof; confirm roof IDs are remapped and roof follows the duplicate storey datum; undo/redo the transaction.
- [ ] Confirm a storey with a roof cannot be deleted until the roof is removed or reassigned.
- [ ] Confirm malformed rings, overlapping regions, unknown storeys, duplicate IDs, non-finite slopes and non-positive thickness are rejected atomically.
- [ ] Confirm adjacent regions sharing an edge and a depth-two island inside a courtyard hole remain valid, while positive-area region overlap is rejected.
- [ ] Do not treat this single-plane display object as roof-framing, drainage, wind/snow, waterproofing, structural or code-compliance validation. Roof collision and pointer-based 2D footprint editing remain outstanding.


## Horizontal floor-slab collision

- [x] Automated regression: standing contact on the slab top does not block horizontal movement.
- [x] Automated regression: exact contact immediately below the slab underside is not penetration.
- [x] Automated regression: a continuous vertical sweep through a slab is blocked even when both endpoint poses are clear.
- [x] Automated regression: courtyard and stairwell holes remain traversable only when the full circular footprint clears the hole boundary.
- [x] Automated regression: adjacent floor regions sharing an edge are unioned; positive-area overlap is rejected.
- [x] Automated regression: stair openings outside the floor domain or overlapping another opening fail closed.
- [x] Automated regression: a single/collinear wall-only envelope does not invent a zero-area slab.
- [x] Automated regression: collision geometry is rebuilt when an immutable building snapshot changes.
- [ ] In a browser, walk across floor boundaries and through stair openings on desktop and mobile devices.
- [ ] Verify roof/ceiling, stair treads/landings, handrails, overhead solids and rounded capsule ends separately when implemented.


## Sloped roof solid collision

- [x] Automated regression: continuous horizontal sweep blocked when both endpoint poses are outside the roof footprint but the swept body crosses a roof prism.
- [x] Automated regression: continuous vertical sweep through a roof prism is blocked.
- [x] Automated regression: body wholly below the underside or above the top plane remains clear; exact underside contact is non-penetrating within tolerance.
- [x] Automated regression: contact margin is applied once, measurable penetration is blocked, and contact classification is stable after a 1,000 km plan-coordinate translation.
- [x] Automated regression: sloped roof top/underside vertices use the canonical plane gradient and normal thickness.
- [x] Automated regression: courtyard holes remain clear; a circular footprint reaching the hole boundary collides with roof material.
- [x] Automated regression: disconnected regions remain separate and positive-area overlap is rejected.
- [x] Automated regression: malformed/touching hole topology fails closed.
- [x] Automated regression: replacing the immutable building snapshot rebuilds roof collision geometry.
- [ ] In a browser, walk beneath a sloped roof and confirm translucent roof remains visible without obscuring the view.
- [ ] Walk along roof eaves and courtyard edges; confirm no tunnelling or unexpected blocking beyond tolerance.
- [ ] Confirm invalid roof geometry prevents walkthrough movement and surfaces the existing diagnostic.
- [ ] Record browser/device, commit SHA and test date before promoting the stacked changes.


## Stair tread, landing and guard-solid collision

- [x] Automated regression: canonical stair dimensions and clipped flight-guard segment IDs/geometry are shared by renderer and collision builder.
- [x] Automated regression: continuous body sweeps collide with treads/risers outside an active stair path.
- [x] Automated regression: active stair/landing traversal treats analytic tread/riser surfaces as support while retaining rail/post collision.
- [x] Automated regression: lateral escape through a flight handrail is blocked.
- [x] Automated regression: continuous switchback-landing transfer is not blocked by flight-side rails/posts overlapping the landing footprint.
- [x] Automated regression: vertical sweeps through guard posts are blocked.
- [x] Automated regression: malformed stair dimensions and opening envelopes fail closed.
- [ ] In a browser, traverse each flight in both directions and across every intermediate landing; verify no snagging or floating.
- [ ] Attempt lateral movement through both flight rails and around landing ends; confirm all stairwell edges are protected.
- [ ] Check guard clearance at flight starts/ends, switchback landings and stacked stairs from every storey.
- [ ] Record browser/device, commit SHA and test date before promoting the stacked changes.
- The current active-stair path bypasses its own tread/riser/landing collision because elevation is analytically interpolated. It is not a rigid-body stair solver and does not certify stair, handrail, guard, egress or accessibility compliance.


## Landing-perimeter guard regression coverage

- [x] Automated regression: an unconnected intermediate-landing perimeter edge blocks a finite-height body sweep while connected flight corridors remain open.
- [x] Automated regression: lower/upper landing perimeter openings extend through their floor-side end-landing footprints so entry/exit is not blocked.
- [ ] In a browser, traverse flights and intermediate landings in both directions; check for snagging, floating and unguarded edges.
- [ ] Validate all landing perimeter guard heights/openings and stairwell-edge closures against applicable local standards with qualified review.


## Exact polygonal stairwell opening acceptance

- [x] Automated regression: a diagonal flight cuts only its oriented corridor and actual landing footprints; unrelated slab material inside the old axis-aligned envelope remains blocking.
- [x] Automated regression: legacy single-flight stairs are normalized through the existing flight fallback without a project schema migration.
- [x] Automated regression: generated footprint polygons must remain inside the legacy bounds envelope and destination floor domain.
- [x] Automated regression: positive-area overlap between separate stair openings is rejected; edge contact remains allowed by boolean-area tolerance.
- [ ] In a browser, traverse diagonal and multi-flight stairs from both storeys and confirm the visible slab void matches stair flight/landing geometry.
- [ ] Verify slab openings remain correct after stair edits, storey elevation changes, undo/redo, project save and restore.
- [ ] Record browser/device, commit SHA and test date before promoting the stacked changes.


## Parametric ceiling collision and head clearance

- [x] Automated regression: exact soffit contact is non-penetrating while body penetration into the ceiling solid is blocked.
- [x] Automated regression: ceiling courtyard holes and disconnected regions are preserved.
- [x] Automated regression: continuous horizontal and vertical sweeps are blocked when crossing a ceiling prism.
- [x] Automated regression: malformed ceiling parameters/topology fail closed and a replaced immutable snapshot rebuilds collision geometry.
- [x] Automated regression: ceiling add/update/remove, persistence, legacy project compatibility and storey duplication/history.
- [ ] In a browser, traverse all stairs beneath low ceilings and verify no visible collision gaps or unexpected blocking.
- [ ] Verify ceiling service voids and courtyards remain traversable at their boundaries.
- [ ] Record browser/device, commit SHA and test date before promoting the stack.
- This is geometric body clearance, not a statutory headroom, fire, acoustic, thermal, accessibility or building-code check.


## Parametric ceiling service openings

- [ ] Add a 0.3 m service opening and confirm the deterministic candidate is wholly inside ceiling material.
- [ ] Edit opening centre, width, depth and rotation; confirm the 3D visible void and walkthrough collision use identical boundaries.
- [ ] Walk through the opening only when the complete controller footprint clears it; confirm movement is blocked immediately outside the cutout.
- [ ] Confirm a body wider than the opening cannot pass even when its centre is inside the opening.
- [ ] Confirm openings in courtyard holes, outside the ceiling footprint, with non-positive dimensions or overlapping another opening are rejected atomically.
- [ ] Confirm edge-adjacent openings are accepted and remain separate only where boolean material preserves the boundary.
- [ ] Undo/redo opening edits, save/restore the project and duplicate a storey; confirm nested opening IDs remain unique and geometry is unchanged.
- [ ] Confirm invalid opening geometry produces the ceiling diagnostic and fails closed rather than rendering/colliding against the uncut source footprint.
- [ ] Record browser/device, commit SHA and test date. Geometric cutouts do not validate ducts, pipes, sleeves, fire-stopping, structural impact or code compliance.


## Parametric hosted door leaves — acceptance checklist

- [ ] Add a new door from a selected wall; confirm it receives a closed leaf whose thickness does not exceed the host wall.
- [ ] Confirm the 2D plan leaf line and 3D leaf panel use the same hinge, swing direction and angle.
- [ ] Test both hinge sides and both signed swing directions at 0, 45, 90 and 180 degrees.
- [ ] Confirm a closed leaf blocks continuous body sweeps through the hosted opening.
- [ ] Confirm an open leaf clears the doorway where its actual panel is out of the path, while blocking a sweep that intersects the panel.
- [ ] Confirm a legacy door without leaf metadata remains a void and a window with door-leaf metadata is rejected.
- [ ] Confirm invalid angle, non-positive thickness and thickness exceeding the host wall are rejected atomically.
- [ ] Undo/redo hinge, swing, angle and thickness changes; save/restore; confirm nested leaf settings are unchanged.
- [ ] Record browser/device, commit SHA and test date. This is geometric panel collision only; frames, thresholds, latching, fire ratings, egress and code compliance remain outside this increment.


## Parametric fixed window frame and glazing

- [ ] Add a window to a selected wall and confirm the default frame/glazing assembly is created with positive clear aperture and depth no greater than the host wall.
- [ ] Confirm the plan footprint follows horizontal, vertical and diagonal host walls and remains centred within the wall thickness.
- [ ] Confirm the 3D frame contains four perimeter members and a central glazing panel with the authored thickness.
- [ ] Edit frame width, frame depth and glazing thickness; confirm plan and 3D geometry update from the same canonical dimensions.
- [ ] Reject frame widths that consume the clear aperture, frame depth beyond host-wall thickness, non-positive values and glazing thicker than frame depth.
- [ ] Confirm window assemblies cannot coexist with door-leaf metadata and cannot be assigned to door openings.
- [ ] Confirm undo/redo restores exact nested assembly values; save/restore preserves them; legacy windows without assembly metadata remain unchanged.
- [ ] Confirm windows remain non-traversable in walkthrough while the conservative opaque-window policy is active.
- [ ] Record browser/device, commit SHA and test date. Air/water tightness, fall protection, impact, fire, thermal, acoustic, accessibility and jurisdictional compliance require separate sourced validation and qualified review.


## Joined-wall collision region collection validation

- [ ] Confirm a collision snapshot rejects two individually valid wall regions with positive-area overlap, even when each region's own ring and stored area are valid.
- [ ] Confirm two wall regions sharing one complete edge are accepted and do not create a positive-area overlap diagnostic.
- [ ] Confirm a disconnected region wholly inside a parent region's explicit courtyard hole is accepted as material occupying the void.
- [ ] Confirm duplicate region IDs, invalid ring winding and region-area metadata mismatches fail closed before a collision snapshot is published.
- [ ] Confirm malformed overlapping region metadata cannot be passed to `buildWallSolidCollisionModel` to create a walkthrough collision snapshot.
- [ ] Confirm the polygon-set union is performed during snapshot creation and is not repeated for each movement query.
- [ ] Re-run fast cross/L/T-junction sweeps, courtyard/hole clearance and opening-jamb collision cases against the final stacked head.
- [ ] Record browser/device, final commit SHA and test date. This is planar wall-material validation only; rounded capsule collision and code/safety compliance remain separate work.


## Large-coordinate geometry conditioning

- [ ] Import or author a small floor plan with a large projected-coordinate offset and verify room areas, holes, wall joins and collision distances remain unchanged after translating the entire model.
- [ ] Compare the same room/wall fixtures at the local origin and at a 1,000,000,000-unit translation; confirm automated area and collision invariants remain within explicit tolerances.
- [ ] Confirm saved canonical coordinates are not rewritten by the local-origin boolean adapter and CAD provenance retains the original coordinate transform.
- [ ] Record source coordinate reference system, units, extent, tolerance, browser/device and commit SHA; do not infer survey accuracy from numeric stability alone.


## Rounded capsule geometry primitive

- [x] Automated regression: rounded upper/lower end caps do not collide with corner obstacles that only intersect the flat-ended cylinder envelope.
- [x] Automated regression: the central full-radius body still collides and a continuous capsule sweep cannot tunnel through a convex obstacle.
- [x] Automated regression: invalid capsule dimensions where total height is smaller than diameter are rejected.
- [ ] Integrate the same capsule profile across wall, stair, roof, floor and ceiling collision before browser acceptance; do not mix controller profiles between subsystems.
- [ ] Execute the focused suite and record a successful final-head CI run before promoting this geometry.


## Rounded-capsule controller integration

- [x] Position checks, spawn selection and movement substeps use the same vertical capsule dimensions.
- [x] Convex stair, roof and ceiling solids use exact rounded-capsule GJK.
- [x] Joined wall and slab region checks use varying-radius capsule cross-sections based on the exact vertical overlap with each wall/slab band.
- [x] Upper/lower rounded caps recover clearance where only the reduced spherical-cap cross-section overlaps a wall/slab band; central capsule segment retains full radius.
- [x] Continuous sweep preserves joined wall openings and floor-slab courtyard/stairwell holes.
- [ ] Validate hosted door/window transitions and multi-storey vertical stair sweeps on browser/device builds.
- [ ] Execute focused/full CI on the final stacked head and record successful test/typecheck/build results.
- [ ] Record browser/device, commit SHA and date before acceptance. This is geometric movement clearance, not statutory headroom, egress, accessibility or code compliance.
