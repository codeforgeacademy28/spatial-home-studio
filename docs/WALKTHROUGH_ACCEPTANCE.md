# Spatial Home Studio consolidated acceptance checklist

Use this after the dependent implementation stack has been integrated and the application is deployed locally or in a preview environment. This is a manual browser/device checklist; passing automated unit tests does not replace it.

## Storey authoring and elevation

- [ ] Add a new storey and confirm its default elevation is above the highest declared storey datum.
- [ ] Edit the active storey's name and floor-to-floor metadata; confirm the project explorer and model summary update.
- [ ] Edit a storey base elevation without connected stairs; confirm its walls and floor views move to the new elevation without changing plan coordinates.
- [ ] Attempt to assign an elevation equal to or within 1e-6 m of another storey; confirm the edit is rejected and the prior value remains.
- [ ] Attempt to move a connected stair's destination storey so the stair descends or its declared rise no longer matches; confirm the edit is rejected atomically.
- [ ] Delete an empty storey and verify undo/redo restores/removes it in the original collection position.
- [ ] Confirm a storey with walls, rooms or connected stairs cannot be deleted until those references are safely removed or reassigned.
- [ ] Confirm floor-to-floor metadata edits do not silently move adjacent storeys.

## Core authoring and model integrity

- [ ] Create, edit and delete walls on each storey; verify stable IDs, metric dimensions and 2D/3D synchronization.
- [ ] Create and move hosted doors/windows; verify host bounds, opening overlap rejection and actual wall voids.
- [ ] Draw floor regions, disconnected islands and courtyard holes; verify room coverage gap/outside/overlap diagnostics.
- [ ] Create and edit semantic rooms across multiple regions; verify holes and nested islands remain correctly assigned.
- [ ] Create stairs between storeys; verify riser totals, landing elevations, upper-floor openings and undo/redo.
- [ ] Confirm invalid edits fail atomically and never corrupt undo/redo history.


## Blueprint and synchronized editing

- [ ] Upload supported raster blueprints and confirm unsupported/oversized/corrupt files are rejected without leaking object URLs.
- [ ] Calibrate scale from two user-selected points and a known physical distance; verify the displayed metres-per-pixel and explicit plan anchor/rotation.
- [ ] Resize and rotate the viewport; confirm the underlay remains aligned with wall geometry and pointer hit testing.
- [ ] Edit walls/openings in 2D and verify the 3D view updates from the same canonical model.
- [ ] Verify grid snapping, segment snapping, metric dimensions, angular edits and orthogonal constraints at different zoom levels.
- [ ] Exercise undo/redo across wall, opening, floor, room, stair and storey edits; verify exact restoration and redo invalidation after a new edit.

## Parametric components and engineering information

- [ ] Verify doors and windows retain stable host relationships, dimensions, sill/head values and real wall voids after host edits.
- [ ] Verify slabs and courtyard openings follow authored floor regions and stair openings without unintended triangulation gaps.
- [ ] Verify roof, ceiling, railing, furniture, kitchen and bathroom components retain stable IDs and deterministic dimensions when their authoring increments are implemented.
- [ ] Verify structural and building-services elements retain explicit levels, hosts, units and provenance; do not treat geometric checks as engineering approval.
- [ ] Verify drawing sheets, dimensions, quantities and schedules against the canonical model before any construction use.
- [ ] Round-trip supported CAD/IFC exchange fixtures and record unsupported entities, units, precision loss and provenance.

## Persistence and collaboration

- [ ] Reload the same browser profile and confirm a valid local project restores exactly.
- [ ] Confirm autosave follows successful edits, undo and redo, and malformed/unsupported saved data is not silently overwritten.
- [ ] Confirm browser storage failures are visible and the user can still distinguish a saved project from an unsaved session.
- [ ] Verify project export/import, multi-device sync, collaboration and conflict resolution only when those capabilities are implemented; browser-local storage is not a backup or collaboration service.

## Performance and accessibility

- [ ] Profile representative small, medium and large buildings for geometry rebuilds, frame time, memory and interaction latency.
- [ ] Verify long geometry operations do not block the browser UI and cache invalidation follows immutable model changes.
- [ ] Complete keyboard-only operation, focus visibility, semantic labels, screen-reader announcements, contrast and reduced-motion checks.
- [ ] Verify touch target sizes and editor usability at narrow/mobile viewport widths.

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
- [ ] Review documented limitations: joined-wall 2D swept-disc collision is integrated with vertical wall bands and hosted door cuts, but full 3D body-capsule, stair-edge/handrail and overhead-solid collision remain incomplete; geometry checks do not certify egress/accessibility/code compliance or construction safety.

Record browser/device, commit SHA, test date and any failed step in the PR discussion before promoting the stacked changes out of draft.

## Joined-wall collision checks added

- [ ] Verify joined L/T/cross junctions at actual browser camera scale, including finite end clearances.
- [ ] Verify door passage at sill/head boundaries and confirm windows remain non-traversable.
- [ ] Verify movement while ascending/descending stairs selects the correct wall vertical band.
- [ ] Verify invalid/overlapping wall topology fails closed and surfaces a useful diagnostic.
- [ ] Verify large-model geometry cache invalidation by replacing the immutable building-model snapshot.
- [ ] Perform desktop and mobile browser acceptance; automated CI does not replace this check.
