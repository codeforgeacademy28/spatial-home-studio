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
- The upper-floor opening is an axis-aligned bounding rectangle; diagonal stairs can therefore reserve more slab area than the exact stair footprint.
- Headroom is stored and editable but is not measured against overhead solids. Handrail/guard geometry and collision are not validated by this command.
- No jurisdictional stair width, riser/tread, landing, handrail, guard, fire or accessibility compliance is certified. Project-specific review by qualified professionals is required.
- Browser/touch acceptance, stair navigation collision, and persistent project storage remain outstanding.

## Flight-to-landing topology validation

- Every adjacent pair of authored flights must have exactly one intermediate landing at the cumulative riser index.
- Both flight endpoints must fall within the landing footprint plus half the stair width; disconnected runs and orphan/duplicate intermediate landings are rejected atomically.
- This is a geometric connectivity check, not a walking-surface, structural, headroom, handrail or jurisdictional compliance certification.
