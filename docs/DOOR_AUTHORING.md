# Parametric hosted door leaves

## Scope

A HostedOpening of kind door may optionally carry a doorLeaf pose. The opening remains the canonical wall cut; the leaf is a separate finite-thickness component.

All lengths are metres. Angles are degrees in the UI/model and converted to radians only at the geometry boundary.

## Parameters

- hingeSide: start or end, relative to the host wall baseline direction.
- swingDirection: positive or negative, the sign of rotation around the host wall's local vertical axis.
- openAngleDegrees: 0 is closed; 180 is reversed.
- thickness: positive leaf thickness, no greater than the host wall thickness.

The wall-local basis is derived from the directed baseline. A start hinge extends along the positive baseline when closed; an end hinge extends toward the opening start. The swing sign is explicit so wall direction reversal does not silently infer handing.

## Geometry and collision

buildDoorLeafCollisionModels creates an oriented convex box in world coordinates. The 2D plan line and 3D panel use the same hinge, signed angle and local-axis convention. Walkthrough collision uses the existing continuous swept vertical-cylinder GJK query against that box. The hosted wall opening remains subtracted from the joined wall solid; the leaf is tested independently.

The controller remains the existing finite-height vertical cylinder. This increment does not implement rounded capsule end-caps or a full door-frame assembly.

## Editing and compatibility

- New doors created in the plan editor receive a closed 40 mm leaf, capped at host-wall thickness.
- Existing saved doors without doorLeaf remain unchanged and continue to behave as open voids.
- A legacy door can receive a physical leaf using the opening inspector.
- Windows cannot carry door-leaf metadata.
- Nested leaf settings are deep-cloned for immutable edit history and checked by command/persistence validation.

## Validation and limitations

The model rejects unknown hinge/swing values, non-finite or out-of-range angles, non-positive thickness, thickness greater than the host wall and leaf metadata on windows. Invalid authored leaf geometry fails closed in walkthrough collision.

Not included: jambs, frames, stops, thresholds, hinges/hardware, latch state, door closer dynamics, manufacturer catalogues, fire/smoke/acoustic ratings, egress width validation or accessibility/code certification. Those require separate parametric components, applicable sourced standards and qualified professional review.

## Verification

Draft PR #131 includes regression tests for closed and open leaf collision, both hinge/swing combinations, legacy compatibility, edit-history cloning and persistence validation. GitHub Actions is currently failing before any job step, with no runner log; therefore this increment has not yet been typechecked, tested, audited or production-built in CI.
