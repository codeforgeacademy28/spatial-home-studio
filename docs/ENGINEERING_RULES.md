# Engineering and geometry rules

1. Never use screen pixels as physical dimensions after calibration.
2. Never silently infer scale, floor height, wall thickness, structural member size or soil conditions.
3. Distinguish UI snapping tolerance, geometric modelling tolerance, robust predicate behaviour and export tolerance.
4. Reject or report degenerate segments, duplicate edges, self-intersections, ambiguous joins and non-manifold boundaries.
5. Wall baseline convention must be explicit per model (centreline or face); do not mix conventions.
6. Openings are hosted by walls and must be bounded by host geometry. A visual decal is not a wall opening.
7. Stairs connect explicit levels and require validated total rise, riser count, tread depth, width, landings, headroom and walking path.
8. Component replacement must preserve stable IDs/relationships and must not mutate unrelated geometry.
9. Renderer transforms and navigation transforms must share tested coordinate adapters.
10. Structural, electrical, plumbing, drainage, fire, accessibility and code checks are distinct specialist systems. A geometric pass is not a safety approval.

## Required tests

- Unit conversions and plan/world round trips.
- Translation/rotation invariance and scale laws.
- Wall lengths, offsets, joins and openings.
- Polygon winding, holes, self-intersections and area.
- Level elevations and stair connectivity/headroom.
- Serialization round trips and stable identity.
- Deterministic repeatability and diagnostic stability.

Construction use requires project-specific inputs, validated engineering methods, applicable local standards and qualified professional review.

## Mandatory engineering status and construction-use boundary

Every generated/imported/exported geometry artifact, engineering calculation and quantity schedule must be marked `PRELIMINARY_NOT_VALIDATED` and `PRELIMINARY_NOT_FOR_CONSTRUCTION`. User interfaces and exports must state that these outputs are not construction-certified and do not establish structural adequacy, safety, statutory/code compliance or construction readiness. IFC schema validity, geometric consistency, solver convergence, equilibrium residuals and passing software tests are not professional engineering approval. Independent discipline validation and qualified professional review are required before design, procurement or construction use. Never remove or downgrade these disclaimers based only on internal software validation.
