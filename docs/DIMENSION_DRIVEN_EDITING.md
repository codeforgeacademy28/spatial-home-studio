# Dimension-driven wall editing contract

Status: direct metric length and direction-angle editing are implemented; multi-element constraint solving remains outstanding.

## Current controls

- Wall length edits preserve the selected wall's fixed start point and current direction.
- Wall direction-angle edits preserve the selected wall's fixed start point and exact current length.
- The angle is entered in degrees at the UI boundary and measured from plan +X toward plan +Z. Positive angles rotate toward +Z; negative angles rotate toward -Z.
- Both operations submit one canonical wall update command, so geometry validation, undo and redo use the existing immutable building history.
- The 2D plan already displays the measured wall length; the inspector exposes the current direction angle.

## Deterministic geometry

`resizePlanSegment` scales the existing direction vector to the requested metric length. `planWallAngleDegrees` measures direction with `atan2(ΔZ, ΔX)`. `rotatePlanSegment` uses the current segment length and the requested angle to derive a new endpoint around the unchanged start point. All inputs must be finite and zero-length segments are rejected; outputs are rounded to 10 decimal places for stable snapshots.

## Remaining work

- Persistent dimension annotations with selectable references and witness/extension lines.
- Multi-wall horizontal, vertical, parallel, perpendicular and angular constraints.
- Constraint solving with explicit degrees of freedom, deterministic conflict diagnostics and atomic rejection.
- Browser/touch acceptance and visual regression fixtures.

These controls are geometric editing aids, not structural design or construction compliance checks.
