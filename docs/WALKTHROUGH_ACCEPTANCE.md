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
- [ ] Review the documented limitations: walkthrough collision uses a finite-height vertical cylinder against validated wall solids and horizontal floor slabs on every storey, with continuous plan/elevation sweeps, hosted door openings and boolean-subtracted stairwell/courtyard holes. Rounded capsule end-caps, non-planar overhead assemblies and user-authored ceiling/service openings remain outstanding; single-plane roofs, horizontal ceilings, stair solids and handrails now have geometric collision adapters. The prototype is not an egress/accessibility/code-compliance or construction-safety validator.

Record browser/device, commit SHA, test date and any failed step in the PR discussion before promoting the stacked changes out of draft.

## Joined-wall collision checks added

### Sub-tolerance movement and physical clearance

- [ ] Move toward a wall by a non-zero distance shorter than the linear contact tolerance; confirm collision uses the full swept segment and reports the closest point, not the starting pose.
- [ ] Move away from a wall by a non-zero distance shorter than the linear contact tolerance; confirm the sweep remains clear when its complete segment stays beyond `radius + tolerance.linear` and reports the endpoint-side minimum distance.
- [ ] Confirm only exactly identical start/end coordinates take the stationary point-distance path; tolerance must not collapse movement.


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
- [x] Integrate the finite-height wall-solid query into the walkthrough controller and test cache invalidation when an immutable building snapshot is replaced.
- [ ] Add rounded capsule end-caps, non-planar overhead assemblies and user-authored ceiling/service-opening collision acceptance.
- [ ] Repeat the desktop/mobile browser checks above against the integrated controller. Unit tests do not replace browser/device acceptance.


## Finite-height walkthrough controller integration

- [x] Automated regression: a raised door sill blocks the lower body even when the camera eye lies inside the door's vertical opening.
- [x] Automated regression: a continuous vertical body sweep collides with a wall band even when both endpoint poses are individually clear.
- [x] Automated regression: a body on the lower selected plan level still collides with an overlapping wall band on the adjacent upper storey.
- [x] Automated regression: replacing the immutable building snapshot rebuilds the per-storey collision model.
- [ ] Confirm the walkthrough uses the currently edited project after save/restore and storey edits in a running browser.
- [ ] Repeat desktop/mobile movement, door, stair and touch-control checks after the stacked PRs are integrated.

- [ ] Confirm a restored/edited project renders its own wall geometry in walkthrough and does not reuse starter-demo closed-shell faces.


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
- [ ] Change the roof's height-at-origin and X/Z rise gradients; compare several top-plane points with the documented plane equation.
- [ ] Confirm the underside is offset by the configured thickness along the plane normal, including on a sloped roof.
- [ ] Confirm roof geometry is rendered from the active project snapshot and is preserved after local save/restore.
- [ ] Duplicate a storey containing a roof; confirm roof IDs are remapped and the roof follows the duplicate storey datum; undo/redo the complete transaction.
- [ ] Confirm a storey with a roof cannot be deleted until the roof is removed or reassigned.
- [ ] Confirm malformed rings, overlapping regions, unknown storeys, duplicate IDs, non-finite slopes and non-positive thickness are rejected atomically.
- [ ] Confirm adjacent regions sharing an edge and a depth-two island inside a courtyard hole remain valid, while positive-area region overlap is rejected.
- [ ] Do not treat this single-plane display object as a roof-framing, drainage, wind/snow, waterproofing, structural or code-compliance check. Single-plane roof-solid collision is covered by automated tests; browser walkthrough acceptance, pointer-based 2D footprint editing and multi-plane roof collision remain outstanding.


## Horizontal floor-slab collision

- [x] Automated regression: standing contact on the slab top does not block horizontal movement.
- [x] Automated regression: exact contact immediately below the slab underside is not penetration.
- [x] Automated regression: a continuous vertical sweep through a slab is blocked even when both endpoint poses are clear.
- [x] Automated regression: courtyard and stairwell holes remain traversable only when the full circular footprint clears the hole boundary.
- [x] Automated regression: adjacent floor regions sharing an edge are unioned; positive-area overlap is rejected.
- [x] Automated regression: stair openings outside the floor domain or overlapping another opening fail closed.
- [x] Automated regression: a single/collinear wall-only envelope does not invent a zero-area slab.
- [x] Automated regression: collision geometry is rebuilt when an immutable building snapshot changes.
- [ ] In a browser, walk normally on each storey and confirm the slab top never blocks floor contact or horizontal movement.
- [ ] Walk through every modeled stairwell opening in both directions; confirm the slab blocks movement immediately outside the opening.
- [ ] Verify courtyard voids, disjoint floor regions and a partially open floor boundary at desktop and mobile camera scales.
- [ ] Confirm an invalid floor boundary/opening displays the slab diagnostic and prevents walkthrough movement rather than permitting fall-through.
- [ ] Record browser/device, commit SHA, test date and any failed step before promoting the stacked changes.



## Sloped roof solid collision

- [x] Automated regression: continuous horizontal sweep blocked when both endpoint poses are outside the roof footprint but the swept body crosses a roof prism.
- [x] Automated regression: continuous vertical sweep through a roof prism is blocked.
- [x] Automated regression: body wholly below the underside or above the top plane remains clear; exact underside contact is non-penetrating within tolerance.
- [x] Automated regression: the contact margin is applied once, measurable penetration is blocked, and contact classification is stable after a 1,000 km plan-coordinate translation.
- [x] Automated regression: sloped roof top/underside vertices use the canonical plane gradient and normal thickness.
- [x] Automated regression: courtyard holes remain clear; a circular footprint reaching the hole boundary collides with roof material.
- [x] Automated regression: disconnected regions remain separate and positive-area overlap is rejected.
- [x] Automated regression: malformed/touching hole topology fails closed.
- [x] Automated regression: replacing the immutable building snapshot rebuilds roof collision geometry.
- [ ] In a browser, walk beneath a sloped roof and confirm the translucent roof remains visible without obscuring the view.
- [ ] Walk along roof eaves and courtyard edges; confirm no tunnelling or unexpected blocking beyond tolerance.
- [ ] Confirm invalid roof geometry prevents walkthrough movement and surfaces the existing diagnostic.
- [ ] Record browser/device, commit SHA and test date before promoting the stacked changes.


## Stair tread, landing and guard-solid collision

- [x] Automated regression: canonical stair dimensions and clipped flight-guard segment IDs/geometry are shared by the renderer and collision builder.
- [x] Automated regression: continuous body sweeps collide with treads/risers outside an active stair path.
- [x] Automated regression: active stair/landing traversal treats analytic tread/riser surfaces as support while retaining rail/post collision.
- [x] Automated regression: lateral escape through a flight handrail is blocked.
- [x] Automated regression: a continuous switchback-landing transfer is not blocked by flight-side rails/posts that overlap the landing footprint.
- [x] Automated regression: an unconnected intermediate-landing perimeter edge blocks a finite-height body sweep while connected flight corridors remain open.
- [x] Automated regression: lower/upper landing perimeter openings extend through their floor-side end-landing footprints so entry/exit is not blocked.
- [x] Automated regression: vertical sweeps through guard posts are blocked.
- [x] Automated regression: malformed stair dimensions and opening envelopes fail closed.
- [ ] In a browser, traverse each flight in both directions and across every intermediate landing; verify no snagging or floating.
- [ ] Attempt lateral movement through both flight rails and around landing ends; confirm all stairwell edges are protected.
- [ ] Check guard clearance at flight starts/ends, switchback landings and stacked stairs from every storey.
- [ ] Record browser/device, commit SHA and test date before promoting the stacked changes.
- The current active-stair path bypasses its own tread/riser/landing collision because elevation is analytically interpolated. It is not a rigid-body stair solver and does not certify stair, handrail, guard, egress or accessibility compliance.


## Exact polygonal stairwell opening acceptance

- [x] Automated regression: a diagonal flight cuts only its oriented corridor and actual landing footprints; unrelated slab material inside the old axis-aligned envelope remains blocking.
- [x] Automated regression: legacy single-flight stairs are normalized through the existing flight fallback without a project schema migration.
- [x] Automated regression: generated footprint polygons must remain inside the legacy bounds envelope and the destination floor domain.
- [x] Automated regression: positive-area overlap between separate stair openings is rejected; edge contact remains allowed by boolean-area tolerance.
- [ ] In a browser, traverse diagonal and multi-flight stairs from both storeys and confirm the visible slab void matches the stair flight/landing geometry.
- [ ] Verify slab openings remain correct after stair edits, storey elevation changes, undo/redo, project save and restore.
- [ ] Record browser/device, commit SHA and test date before promoting the stacked changes.


## Parametric ceiling and overhead clearance

- [x] Automated regression: the canonical soffit is the lower face and thickness extends upward.
- [x] Automated regression: exact body/soffit contact is non-penetrating; measurable penetration is blocked.
- [x] Automated regression: continuous vertical and horizontal sweeps cannot tunnel through ceiling solids.
- [x] Automated regression: courtyard/service holes and disconnected ceiling regions remain open/solid as authored.
- [x] Automated regression: invalid ceiling topology fails closed and immutable snapshot replacement rebuilds collision geometry.
- [ ] In a browser, compare visible ceiling meshes with walkthrough collision at the same storey and elevation.
- [ ] Traverse each stair beneath ceilings and confirm the controller blocks before its finite-height body intersects the ceiling; test both directions and landings.
- [ ] Verify ceiling geometry after soffit/thickness edits, undo/redo, storey duplication, local save and restore.
- [ ] Check mobile/touch and desktop performance with multiple ceiling regions and holes.
- [ ] Record browser/device, commit SHA and test date before promoting the stack.

The controller uses a fixed 1.6 m vertical body envelope. These tests are geometric movement-clearance checks, not statutory headroom, stair design, fire-egress, accessibility or building-code validation.


## Parametric ceiling service openings

- [ ] Add a 0.3 m service opening and confirm the deterministic candidate is wholly inside ceiling material.
- [ ] Edit opening centre, width, depth and rotation; confirm the 3D visible void and walkthrough collision use identical boundaries.
- [ ] Walk through the opening only when the complete controller footprint clears it; confirm movement is blocked immediately outside the cutout.
- [ ] Confirm a body wider than the opening cannot pass even when its centre is inside the opening.
- [ ] Confirm openings in courtyard holes, outside the ceiling footprint, with non-positive dimensions or overlapping another opening are rejected atomically.
- [ ] Confirm edge-adjacent openings are accepted and remain separate only where the boolean result preserves material.
- [ ] Undo/redo opening edits, save/restore the project, and duplicate a storey; confirm nested opening IDs remain unique and geometry is unchanged.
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
- [ ] Undo/redo hinge, swing, angle and thickness changes; save/restore; confirm the nested leaf settings are unchanged.
- [ ] Record browser/device, commit SHA and test date. This is geometric panel collision only; frames, thresholds, latching, fire ratings, egress and code compliance remain outside this acceptance increment.

## Parametric fixed window frame and glazing

- [ ] Add a window to a selected wall and confirm the default frame/glazing assembly is created with positive clear aperture and depth no greater than the host wall.
- [ ] Confirm the plan footprint follows horizontal, vertical and diagonal host walls and remains centred within the wall thickness.
- [ ] Confirm the 3D frame contains four perimeter members and a central glazing panel with the authored thickness.
- [ ] Edit frame width, frame depth and glazing thickness; confirm plan and 3D geometry update from the same canonical dimensions.
- [ ] Reject frame widths that consume the clear aperture, frame depth beyond host-wall thickness, non-positive values and glazing thicker than frame depth.
- [ ] Confirm window assemblies cannot coexist with door-leaf metadata and cannot be assigned to door openings.
- [ ] Confirm undo/redo restores the exact nested assembly values; save/restore preserves them; legacy windows without assembly metadata remain unchanged.
- [ ] Confirm windows remain non-traversable in walkthrough while the conservative opaque-window policy is active; do not interpret rendered glazing as an operable or certified window.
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

## Nested room semantic assignment

- [ ] Create an outer wall loop and a nested loop; verify the extractor returns a candidate and does not automatically call it a courtyard or a separate room.
- [ ] Assign the outer region to a named semantic room; verify the direct child ring remains a hole only after explicit assignment.
- [ ] Add a depth-two island; verify it requires its own assignment and remains a separate region/room unless explicitly grouped.
- [ ] Assign two disjoint nested outer regions to one existing semantic room; verify one room contains two regions and coverage is counted once.
- [ ] Move an outer source wall so the normalized outer boundary changes; verify the old fingerprint is stale and excluded from extracted rooms.
- [ ] Move only a direct courtyard/lightwell wall while keeping the outer perimeter fixed; verify the prior assignment becomes stale and coverage reports the resulting gap.
- [ ] Add or remove a direct hole without changing the outer ring; verify the prior assignment becomes stale.
- [ ] Reorder direct holes or change ring winding/cyclic start without changing geometry; verify the region-v2 fingerprint remains stable.
- [ ] Remove a source loop; verify the orphaned assignment is reported and can be cleared.
- [ ] Undo/redo assignments and reload the local project; verify the mappings persist exactly.
- [ ] Duplicate the storey; verify assignments are not copied to wall topology with remapped IDs.
- [ ] Confirm uncovered-area diagnostics remain until every required boundary is assigned and the explicit floor domain is fully covered.
- [ ] Complete keyboard/pointer, narrow-viewport and browser persistence acceptance before release.


## Segment tolerance and room-boundary acceptance — 2026-11-22

- [ ] Place a partition endpoint within the declared linear tolerance of a long host wall; confirm the wall graph creates one shared T-junction and the joined collision region remains continuous.
- [ ] Move the same endpoint beyond the declared tolerance; confirm it is not silently welded and the open-topology diagnostic remains visible.
- [ ] Check point-in-ring classification immediately inside, on and outside a long boundary edge at distances around the configured linear tolerance.
- [ ] Create a courtyard hole closer than the linear tolerance to its outer ring; confirm validation rejects it as non-strict containment.
- [ ] Increase courtyard clearance beyond tolerance; confirm the region is accepted and room coverage is evaluated without changing canonical coordinates.
- [ ] Repeat near-junction and hole-clearance checks at large translated project coordinates within IEEE-754 representable precision.


## Euclidean finite-segment tolerance

- [ ] Confirm a point on a diagonal segment endpoint cap is classified as boundary only when its Euclidean distance is within the configured linear tolerance.
- [ ] Confirm a point whose X and Y offsets are each below tolerance but whose radial distance exceeds tolerance is classified outside, not boundary.
- [ ] Confirm a diagonal wall branch endpoint within radial tolerance is noded and one beyond radial tolerance remains disconnected.
- [ ] Repeat the near/far endpoint cases after large-coordinate translation and with reversed wall input ordering.
- [ ] Confirm strict courtyard-hole containment continues to reject boundary contact and does not silently repair source coordinates.


Verification record for PR #272: final-head Actions run #45111909246 failed before executing any workflow step. Verify job 137485948434 returned steps: null, an empty step list and no logs URL; log retrieval returned HTTP 404 BlobNotFound. Dependency installation, audit, typecheck, unit tests and production build did not run. Keep all automated and browser acceptance items open until checks execute on a final integrated head.

- [ ] Confirm tolerance-welded near-endpoint junctions use the same derived node when either source wall direction or input order is reversed; confirm authored coordinates are unchanged.

Code-bearing geometry head verification for PR #272: Actions run #45112679403 failed before any workflow step. Verify job 137488361041 returned steps: null, an empty step list and no logs URL; log retrieval returned HTTP 404 BlobNotFound. Dependency installation, npm audit, typecheck, Vitest and production build did not run. The local clone attempt failed because github.com could not be resolved. Keep all automated and browser acceptance items open.

## Joined-wall panel union and room coverage metamorphic acceptance — 2026-11-24

- [ ] Compare L-, T- and four-way-cross offset-panel unions at the local origin and after a 1,000,000,000-unit world-coordinate translation; use a tolerance consistent with the coordinate ULP.
- [ ] Confirm region count, outer/hole topology, area and source edge/wall attribution are invariant within the declared numeric tolerance.
- [ ] Confirm a courtyard wall loop preserves its hole and a disconnected wall run remains a separate region after translation.
- [ ] Repeat swept joined-wall collision queries at the local and translated positions; compare collision IDs and minimum boundary distance.
- [ ] Validate a floor target containing a courtyard hole and a depth-two island, with one semantic room composed of multiple disjoint regions; confirm zero uncovered, outside and overlap area.
- [ ] Repeat room coverage for twelve deterministic seeded 3×3 rectangular partitions after translation and room-order reversal.
- [ ] Confirm source wall baselines and canonical project coordinates are unchanged by the boolean adapter.
- [ ] Record final integrated commit SHA, tolerance, maximum coordinate magnitude, browser/device and test date. Do not infer arbitrary-precision geometry or survey accuracy from translation stability.

- [ ] Repeat translated joined-wall union fixtures with reversed wall directions and input permutations; confirm region topology, areas and source attribution remain stable, including disconnected runs.

Verification record for PR #274 final code head `8657f361e9ef0ddce43ec00f133e44fc11f9bca2`: push run [#45322437992](https://github.com/codeforgeacademy28/spatial-home-studio/actions/runs/45322437992) failed before workflow steps. Verify job `138203930195` returned `steps: null`, `logs_url: null`, and the step endpoint returned an empty array. Keep automated and browser acceptance items open.

## Nested shared-boundary Euclidean tolerance — 2026-11-25

- [ ] Confirm adjacent diagonal faces with a shared edge whose endpoint discrepancy is within the configured Euclidean linear tolerance are accepted only when interiors lie on opposite sides.
- [ ] Confirm a diagonal endpoint with each coordinate offset below tolerance but radial distance above tolerance is not accepted as shared adjacency.
- [ ] Repeat with reversed ring winding, cyclic start vertices and ring input ordering; confirm deterministic region IDs/order and no source-coordinate mutation.
- [ ] Confirm point-only contacts and nested rings touching their parent remain rejected even when shared-edge adjacency is enabled.
- [ ] Record final integrated commit SHA, geometry tolerance and test date; automated regression and browser acceptance remain separate gates.


Verification record for PR #276 code head `7ce2e0e2000dada124889d57980f9cd2f059de22`: Actions run [#45543223567](https://github.com/codeforgeacademy28/spatial-home-studio/actions/runs/45543223567) failed before execution. Verify job `138966511527` returned `steps: null`, the step endpoint returned an empty array and log retrieval returned HTTP 404 `BlobNotFound`. Automated and browser acceptance items remain open.

## Joined-wall sweep clearance diagnostics

- [ ] Move parallel to a joined wall at a gap below linear tolerance with a zero-radius test sweep: collision is tolerance-positive, while the reported minimum boundary distance equals the non-zero physical gap.
- [ ] Repeat with a gap above linear tolerance: no collision and the reported distance remains the physical gap.
- [ ] Sweep through a wall at a shallow angle whose endpoint offsets are individually within tolerance: report zero distance for the true crossing.
- [ ] Repeat with reversed wall direction, region ordering, a courtyard hole boundary and a large translated coordinate frame.
- [ ] Verify the same collision snapshot drives both walkthrough blocking and diagnostic clearance; browser/device acceptance remains a separate release gate.


Verification record for PR #278 code-bearing head `f43b821aeab020072bb07185f6e70675a53aaf98`: Actions run [#45750498283](https://github.com/codeforgeacademy28/spatial-home-studio/actions/runs/45750498283) failed before workflow steps. Verify job `139676982021` returned `steps: null` and `logs_url: null`; the step endpoint returned an empty array and log retrieval returned HTTP 404 `BlobNotFound`. Automated and browser acceptance items remain open.


Verification record for PR #280 final code/documentation head before this CI note: Actions run [#45936751145](https://github.com/codeforgeacademy28/spatial-home-studio/actions/runs/45936751145) failed before workflow steps. Verify job `140301601281` returned `steps: null` and `logs_url: null`; the step endpoint returned an empty array and log retrieval returned HTTP 404 `BlobNotFound`. Dependency installation, npm audit, typecheck, Vitest and production build did not execute. Keep PR #280 draft; browser/device acceptance remains open.


## Sub-tolerance vertical wall-band sweeps

- [ ] Move a finite-height body upward by a non-zero foot-elevation distance shorter than the linear tolerance, starting just outside and ending inside the expanded wall-band overlap; confirm the clipped plan path still detects wall collision.
- [ ] Reverse the same vertical/plan sweep; confirm collision result, layer attribution and clearance are invariant.
- [ ] Move a body out of a wall-band overlap by a non-zero vertical distance shorter than linear tolerance while its later plan path approaches the wall; confirm the later, vertically disjoint portion is not tested against that wall band.
- [ ] Confirm exactly equal start/end foot elevations use the stationary interval path; a merely sub-tolerance delta must not.
- [ ] Repeat with descending movement, non-zero body radius, hosted door openings and multiple adjacent wall bands.
- [ ] Record final integrated commit SHA and test date. Automated tests and browser/device walkthrough acceptance remain separate gates.


Verification record for PR #282 head `f8f2f7cd6ddc90fa69d5adfebc773e4523a2b64f`: Actions run [#46104958971](https://github.com/codeforgeacademy28/spatial-home-studio/actions/runs/46104958971) failed before verification steps. Verify job `140855521500` returned `steps: null` and `logs_url: null`; dependency installation, npm audit, typecheck, Vitest and production build did not execute. Keep all automated and browser acceptance items open.

## Wall-shell face orientation

- [x] Automated regression rejects one reversed side face even though every undirected edge still has incidence two.
- [ ] Confirm valid stitched shells for solid walls, door openings, window sill/head reveals, courtyards, disjoint regions and mixed-height bands pass the directed-edge check in CI.
- [ ] Compare shell orientation and signed volume with an independent mesh oracle.
- [ ] Confirm rendered wall solids and walkthrough collision consume the same validated shell snapshot.
- [ ] Complete browser/device walkthrough acceptance; this geometry check does not certify structural or code compliance.


## Wall-shell global outward orientation

- [ ] Confirm valid stitched shells for walls with doors, windows, sill/head reveals, raised bases and mixed-height bands have positive signed volume per edge-connected component.
- [ ] Confirm a globally reversed closed shell is rejected even though every shared edge is paired in opposite directions.
- [ ] Confirm two disjoint outward-oriented wall solids are accepted independently and an inward-oriented second component is rejected.
- [ ] Confirm courtyard-hole boundary loops subtract void volume while remaining connected through their cap faces.
- [ ] Repeat signed-volume checks after large plan-coordinate translations and verify deterministic results under face-order permutation.
- [ ] Compare volume/orientation with an independent mesh reference and complete browser/device walkthrough acceptance.



Verification record for PR #286 final head `9fba08c3030e2efbc8495624a672e30300fcaa08`: Actions run [#46349329871](https://github.com/codeforgeacademy28/spatial-home-studio/actions/runs/46349329871) failed before verification steps. Verify job `141618955760` reported `steps: null` and `logs_url: null`; the step endpoint returned an empty array and log retrieval returned HTTP 404 `BlobNotFound`. Dependency installation, npm audit, typecheck, Vitest and production build did not execute. Keep automated and browser acceptance items open.


Documentation-head follow-up for PR #286: Actions run [#46349416130](https://github.com/codeforgeacademy28/spatial-home-studio/actions/runs/46349416130), job `141619240664`, failed before executable steps with `steps: null` and `logs_url: null`; the step endpoint returned an empty array and log retrieval returned HTTP 404 `BlobNotFound`. No automated verification ran.


## Wall-shell side-face self-intersection — 2026-12-01

- [ ] Confirm two individually closed, outward-oriented wall-solid components whose vertical side faces cross are rejected before a collision snapshot is published.
- [ ] Confirm positive-area coplanar overlap between side faces is rejected even when component vertex/edge topology is independently closed.
- [ ] Confirm spatially separated disconnected components and ordinary adjacent faces sharing their expected exact vertices remain accepted.
- [ ] Repeat transverse intersection detection after a large coordinate translation and with reversed face input ordering; confirm the same face-pair diagnostic is selected.
- [ ] Confirm side-face triangles use the same quad diagonal as signed-volume validation and coplanar SAT includes in-plane edge normals.
- [ ] Add cap/side, cap/cap, and non-local shared-vertex intersection cases before marking complete shell self-intersection validation.
- [ ] Compare against an independent mesh oracle and record browser/device, final integrated commit SHA and test date. No structural, construction-code or safety compliance is inferred from this geometric check.

Verification record for PR #288: code and regression tests were committed on `feature/wall-shell-side-face-intersection`. Automated execution is pending; keep all checklist items open until the final stacked head has successful typecheck, unit tests, dependency audit and production build, followed by browser/device acceptance.


CI verification record for PR #288 final code head `f2f006e840d40a1bc3a41610c1c0c6965967401c`: run [#46572457266](https://github.com/codeforgeacademy28/spatial-home-studio/actions/runs/46572457266), job `142386657125`, and one retry job `142386879023`. Both completed checkout and Node setup, then failed during `npm install` under Node `v22.23.5` / npm `10.9.9` with `Cannot read properties of null (reading 'edgesOut')`. Audit, typecheck, Vitest and production build were skipped. Keep every acceptance item open; no test pass is claimed.


## Wall-shell cap intersection acceptance — added 2026-12-02

- [ ] Run the closed-cube and courtyard-hole cap triangulation regressions.
- [ ] Run the internal-solid side-through-outer-cap regression.
- [ ] Run the lower-top/upper-bottom coplanar cap-overlap regression.
- [ ] Run the large-coordinate cap/side regression.
- [ ] Verify valid side/cap shared boundaries and triangulation seams are not reported as self-intersections.
- [ ] Compare cap and side intersection results with an independent mesh oracle.
- [ ] Verify the rendered wall mesh and walkthrough collision consume the same validated shell snapshot.


## CI typecheck recovery acceptance — added 2026-12-02

- [ ] Confirm strict typecheck completes after the tuple-fixture, door-opening helper, polygon-set type, unused callback and walkthrough tolerance corrections.
- [ ] Run the complete Vitest suite, including room-region overlap, project storage, door-leaf and cap-aware wall-shell tests.
- [ ] Run production build before browser/device acceptance.


## Adjacent wall-shell face acceptance — added 2026-12-02

- [ ] Re-run the demo opening-aware wall-shell fixtures with top/bottom caps and multiple vertical bands.
- [ ] Confirm expected shared-edge cap/side contacts are accepted.
- [ ] Confirm disconnected cap/side and coplanar cap/cap overlap fixtures remain rejected.
- [ ] Compare non-local intersections between adjacent faces against an independent mesh oracle.


## Near T-junction offset-panel acceptance — added 2026-12-02

- [ ] Confirm a branch endpoint within linear tolerance is projected onto the interior host baseline in the derived graph.
- [ ] Confirm authored source wall coordinates remain unchanged.
- [ ] Confirm wall input order and both endpoint directions produce the same shared node.
- [ ] Confirm offset panels remain simple and joined-region union/coverage and collision queries succeed.
- [ ] Confirm an endpoint beyond linear tolerance is not welded.


## T-junction branch orientation acceptance — added 2026-12-02

- [ ] Validate all three wall panels at an exact T junction as simple rings.
- [ ] Repeat with the host baseline reversed and branch baseline reversed independently.
- [ ] Confirm joined-region union and collision results are invariant under wall order and endpoint direction.
- [ ] Re-run the near T-junction within-tolerance projection regression and the beyond-tolerance non-weld regression.


## Geometry semantic regression acceptance — added 2026-12-02

- [ ] Confirm a closed door leaf follows a rotated host baseline and preserves wall-local orientation.
- [ ] Confirm undoing removal restores the last edited ceiling state.
- [ ] Confirm a courtyard hole is excluded from usable floor target area and uncovered area is computed over the remaining domain.
- [ ] Confirm derived window dimensions within numeric tolerance.
- [ ] Confirm exact ceiling soffit contact is clear and positive penetration collides.


## Disconnected ceiling-region collision acceptance — added 2026-12-02

- [ ] Confirm positive penetration collides in each disconnected ceiling material region.
- [ ] Confirm the courtyard hole remains clear.
- [ ] Confirm the gap between disconnected regions remains clear.
- [ ] Confirm exact soffit contact remains non-colliding.


## Automated geometry CI gate — 2026-12-02

- [x] Pinned application CI install and dependency audit.
- [x] Strict TypeScript typecheck.
- [x] Full Vitest suite: 543/543 tests, 57/57 files.
- [x] Production build.
- [ ] Browser/device walkthrough and visual parity acceptance.
- [ ] Independent mesh-oracle comparison and qualified engineering review.


## Courtyard-hole overlap regression acceptance

- [ ] Automated: a room crossing a courtyard boundary reports overlap only against annular material, not the void.
- [ ] Automated: an explicit island wholly inside a courtyard hole is accepted without positive-area overlap.
- [ ] Browser: courtyard and nested-island boundaries remain visually distinct during room selection, editing and walkthrough.
- [ ] Browser: room-boundary merge/split preview refuses an operation that fills or crosses a courtyard void unless the user explicitly changes the target geometry.


- [ ] Confirm the triangular courtyard and nested-island fixture remains covered after the stacked geometry PRs are integrated; verify both original and reversed ring winding produce identical coverage diagnostics.


## Multi-region semantic room coverage — 2026-12-16

- [ ] Confirm one semantic room can own a courtyard-bearing region and a disjoint annex without double-counting area.
- [ ] Confirm a nested island inside the courtyard void remains separately assignable and does not overlap the surrounding room.
- [ ] Repeat coverage with target-region order, room order and per-room region order permutations; require identical target/union area and zero uncovered, outside and overlap diagnostics.
- [ ] Complete full CI and browser acceptance on the final integrated stack; this test does not validate wall-thickness offsets or semantic room inference.


- [ ] Confirm cyclic ring-start rotation preserves coverage while outer/hole winding remains in the documented canonical direction; separately confirm invalid winding is rejected rather than silently normalized.


## Triangular courtyard canonical winding and large-coordinate regression — 2026-12-17

- [ ] Confirm every material outer ring, including a separately assigned island, is counter-clockwise and every courtyard hole is clockwise.
- [ ] Confirm cyclic ring-start rotation preserves the 82.5-square-unit coverage result without reversing winding.
- [ ] Confirm translating the courtyard and island by 1e9 preserves target/assigned area and zero overlap, uncovered and outside diagnostics.
- [ ] Complete final-head dependency installation, audit, typecheck, full Vitest and production build.


## Geometry test typing correction — 2026-12-18

Corrected the independent polygon-hole oracle's signed-area helper to accept readonly canonical rings. This addresses the strict TypeScript failure observed on PR #330 without changing production geometry, winding validation or tolerance behavior. Full CI on the dependent correction branch remains required.


## Non-orthogonal courtyard-hole clipping — 2026-12-19

- [ ] Confirm the diagonal triangular-hole/rectangular-room fixture reports exactly 2 square units outside the usable floor domain and zero inter-room overlap.
- [ ] Confirm target material area is 82 square units and assigned room area is 9 square units.
- [ ] Run dependency install/audit, TypeScript, full Vitest and production build on the final child-PR head.


## Seeded room coverage partitions — 2026-12-20

- [ ] Confirm twelve deterministic 3×3 room-order permutations preserve 9-unit target/assigned union area and zero uncovered, outside and overlap diagnostics.
- [ ] Confirm translating the same partition by 1e9 preserves the coverage report within the declared area tolerance.
- [ ] Extend the deterministic comparison to concave polygons, courtyard holes, nested islands and tolerance-sensitive contacts.
- [ ] Run install, dependency audit, TypeScript, full Vitest and production build on the final child-PR head.


## Concave room-coverage boundary oracle — 2026-12-21

- [ ] Confirm two edge-adjacent rooms exactly cover the 7-square-unit concave L-shaped target without uncovered, outside or overlap area.
- [ ] Confirm a room in the concave notch reports 1 square unit outside target and zero inter-room overlap.
- [ ] Repeat after room-order reversal and cyclic outer-ring start rotation.
- [ ] Run dependency install/audit, TypeScript, full Vitest and production build on the final child-PR head.
