# Spatial Home Studio consolidated acceptance checklist

Use this once the stacked walkthrough PRs have been integrated and the application is deployed locally or in a preview environment. This is a manual browser/device checklist; passing automated unit tests does not replace it.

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
- [ ] Review the documented limitations: the current walkthrough uses a plan-space swept-disc query against joined wall regions, selects vertical wall bands and subtracts hosted doors; it is not a full 3D body capsule and does not model stair-edge/handrail collision or overhead headroom. No egress, accessibility, structural, code-compliance or construction-safety approval is claimed.

Record browser/device, commit SHA, test date and any failed step in the PR discussion before promoting the stacked changes out of draft.

## Joined-wall collision checks added

- [ ] Verify joined L/T/cross junctions at actual browser camera scale, including finite end clearances.
- [ ] Verify door passage at sill/head boundaries and confirm windows remain non-traversable.
- [ ] Verify movement while ascending/descending stairs selects the correct wall vertical band.
- [ ] Verify invalid/overlapping wall topology fails closed and surfaces a useful diagnostic.
- [ ] Verify large-model geometry cache invalidation by replacing the immutable building-model snapshot.
- [ ] Perform desktop and mobile browser acceptance; automated CI does not replace this check.


## Deterministic geometry and room topology

- [ ] Verify metre units, plan/world transforms, coordinate orientation and explicit tolerance settings on representative imported and authored plans.
- [ ] Verify wall graph crossings, T-junctions, collinear-overlap rejection, dangling endpoints and deterministic output under reversed wall order.
- [ ] Verify L/T/cross wall offsets, shared-edge adjacency, boolean unions, wall holes, opening cuts and closed-shell edge/vertex-link invariants.
- [ ] Verify continuous swept-disc collision at joined junctions, finite endpoints, enclosed voids and exact door sill/head boundaries.
- [ ] Verify nested room loops produce outer/hole/depth-two island regions; adjacent rooms sharing a wall remain separate; point-only contacts, crossings and nested touching rings fail closed.
- [ ] Verify authored room regions with multiple disjoint polygons and holes; confirm hole interiors and boundaries are not classified as room space.
- [ ] Verify each configured storey's explicit room-coverage target reports uncovered area, outside area and overlaps independently.
- [ ] Verify a missing room-coverage target is reported as unchecked and is never inferred from site bounds, wall extents or renderer meshes.
- [ ] Verify courtyard-versus-independent-room semantics are explicitly authored; even-odd ring nesting alone must not assign meaning.
- [ ] Verify wall-thickness compensation and slab/floor-domain alignment separately before treating centreline-derived room boundaries as usable-area measurements.

## 2D/3D authoring and parametric components

- [ ] Verify the 2D plan editor can create, select, move, resize and delete walls/rooms with dimensioned constraints.
- [ ] Verify snapping, typed dimensions, unit conversion, keyboard access and deterministic undo/redo for every supported edit.
- [ ] Verify 2D and 3D views update from the same canonical model without drift or renderer-owned geometry state.
- [ ] Verify multi-storey add/remove/reorder/elevation edits and all cross-storey references.
- [ ] Verify parametric doors, windows, slabs, ceilings, roofs, stair flights/landings, rails, furniture and kitchen/bathroom components preserve host/level relationships and regenerate geometry deterministically.
- [ ] Verify material/specification changes do not alter canonical geometry dimensions unless explicitly parameterized.

## Blueprint import and calibration

- [ ] Import supported raster/PDF/CAD source formats while preserving the original file and provenance.
- [ ] Calibrate scale from a user-confirmed known dimension; reject missing, contradictory or non-finite calibration.
- [ ] Verify imported coordinates, rotation, units, origin and layer mapping against independent dimensions.
- [ ] Verify manual tracing/editing does not silently mutate or discard the source document.

## Structural and building-services planning

- [ ] Verify structural elements, spans, supports, load cases and analysis assumptions are explicit and independently reviewable.
- [ ] Verify electrical, plumbing, drainage, ventilation and other services use typed components, routings, clearances and clash diagnostics.
- [ ] Verify every analysis result records method, version, inputs, units, assumptions, uncertainty and validation evidence.
- [ ] Require applicable local standards, qualified professional review and signed approval before any compliance/safety claim.

## Drawings, quantities and exchange

- [ ] Generate dimensioned plans, sections, elevations, schedules and drawing sheets from the canonical model.
- [ ] Verify quantity/BOQ outputs against independent fixture calculations and expose exclusions, waste factors and assumptions.
- [ ] Verify supported CAD/IFC import/export profiles with round-trip fixtures, units, stable IDs, classifications and loss reports.
- [ ] Verify issue/revision status, annotations and professional sign-off metadata survive export/import where supported.

## Persistence, collaboration, performance and accessibility

- [ ] Save/reopen projects without geometry, identity, units or edit-history drift; verify schema migrations and recovery from interrupted writes.
- [ ] Verify concurrent edits, conflict detection/resolution, permissions, audit history and offline/reconnect behavior.
- [ ] Profile large multi-storey models; verify geometry caching/invalidation, worker boundaries, memory use and progressive rendering.
- [ ] Verify keyboard-only workflows, semantic labels, focus order, contrast, reduced motion and screen-reader announcements.
- [ ] Verify desktop/mobile responsive layouts and supported browser/WebGL fallbacks.

## Professional and release boundary

- [ ] Review all geometry and engineering outputs against project-specific source data and independently reproducible calculations.
- [ ] Record applicable jurisdiction, standard title/version/clause and qualified reviewer for every compliance assertion.
- [ ] Keep the product clearly labeled as a design/visualization prototype until structural, fire, egress, accessibility and services validation has been completed and approved by qualified professionals.
- [ ] Record browser/device, commit SHA, test date, evidence and failed steps on the final integrated acceptance PR before any stack promotion.
