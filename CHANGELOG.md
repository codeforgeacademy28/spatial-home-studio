# Changelog

## Unreleased — walkthrough and fixture CI regression fixes

- Corrected wall-blocking tests to use positions outside hosted internal-door clearances, preserving separate door-passage assertions.
- Updated demo wall-surface and shell fixtures to include hosted internal doors on both storeys.
- Fixed initial walkthrough room lookup to read the initialized active-level ref and added a regression test for overlapping plan coordinates across storeys.


## Unreleased — opening-aware solid viewport preview

- Added deterministic two-storey demo shell generation from canonical walls, hosted openings and the unified boundary-shell builder.
- Added an opt-in Three.js Solid preview that triangulates cap polygons (including holes) at the renderer boundary and renders actual opening voids/reveals.
- Kept the legacy box model as default and clearly labeled the experimental shell as not construction-certified.

## Unreleased — wall shell vertex-link validation

- Extended shell validation beyond edge incidence to verify each vertex link is one connected degree-two cycle.
- Added a regression fixture proving that two closed shells touching at only one vertex are rejected as non-manifold.

## Unreleased — unified wall boundary shell

- Added stitching of vertical opening-volume cells into one boundary face set.
- Removed coincident internal caps and retained only exposed bottom/top and sill/head interface faces.
- Split collinear side/cap edges consistently across adjacent height bands and validate edge incidence exactly two.
- Added door/window shell tests for head/sill caps, no-opening shells, contiguous bands and empty volumes.
- Full vertex-link manifold proof, junction-adjacent openings and per-wall height variation remain outstanding.

## Unreleased — per-wall height volume bands

- Partitioned wall volumes at each wall-top, sill and head elevation so walls can have different top heights within one storey operation.
- Recomputed the active wall-panel union for each band and preserved opening cuts only while the host wall exists.
- Added mixed-height volume and stitched-shell tests, including a window in a shorter wall beside a taller wall.
- All walls in one operation still share a base elevation; varying base elevations remain separate operations.

## Unreleased — deterministic opening volume geometry

- Canonicalized source region, panel and opening order before boolean operations.
- Added canonical ring-signature tie-breakers for region and cap ordering.
- Added a regression test comparing complete stitched shell output under reversed wall, panel, opening and region input order.

## Unreleased — opening across graph-split host edges

- Added a four-way crossing fixture where one door spans two noded host panels; verified host-only subtraction retains the crossing wall and removes only the exposed host-wall volume.

## Unreleased — junction-adjacent hosted openings

- Added host-specific clipping from original offset panels, so door/window cuts remove only the host wall's material and preserve intersecting branch/cross walls.
- Added a T-junction regression test for a door ending exactly at the junction; the host wall is cut while the branch wall remains.
- Preserved conservative clearance behavior for callers that do not supply source panels and added exact source edge/wall attribution after clipping.
- Some L-mitre endpoint placements and mixed wall heights remain unsupported.

## Unreleased — volumetric hosted openings

- Subtract hosted door/window plan footprints from wall regions only between each opening's sill and head elevations.
- Extrude each vertical band into individually closed volume cells; openings remove the full wall thickness rather than merely hiding side-face pixels.
- Add opening footprint containment/overlap validation, conservative junction-end clearance, volume accounting and door/window tests.
- Adjacent vertical cells still retain coincident interface caps; stitching them into one boundary shell and post-cut manifold validation remain pending.

## Unreleased — closed wall-region extrusion

- Added prismatic extrusion of unioned plan regions into closed shells with top/bottom polygon caps, outer and inner vertical faces, and volume calculation.
- Preserved room holes through the caps and generated inner boundary faces around each hole.
- Added exact edge-incidence-two shell closure validation and tests for ring holes, disconnected solids, volume and invalid inputs.
- Hosted openings are not yet subtracted from these extruded solids; the opening-aware surface preview remains a separate stage.

## Unreleased — dependency security gate

- Added an npm audit report to CI and a blocking gate for high/critical dependency vulnerabilities.
- Upgraded Vitest from the vulnerable 3.x line to pinned 5.1.0 after the audit identified critical issues in Vitest and its transitive worker pool.
- The updated dependency tree reports zero npm audit vulnerabilities; CI now fails on any high/critical advisory.

## Unreleased — wall plan-region boolean union

- Added a renderer-independent boolean union adapter for offset wall panels using pinned MIT-licensed `polyclip-ts@0.16.8`.
- Added input/output ring validation, deterministic sorting, normalized outer/hole winding, room-hole preservation and source wall/edge attribution.
- Corrected T/cross offset-panel junction construction so T branches terminate on the host face and four-way crossings retain connected strip footprints.
- Added tests for L/T/cross junctions, disconnected wall runs, closed-room voids, input-order determinism and invalid polygons.
- Recorded the dependency decision, provenance, license and maintenance risks in ADR 0004.

## Unreleased — wall geometry viewport preview

- Added an opt-in viewport mode that renders deterministic wall-side and opening-reveal faces from the geometry core.
- Added ground/first-storey demo door and window fixtures so actual opening omissions are visible in the preview.
- Added a prominent warning that the preview is an open surface set, not a closed solid; standard wall-box rendering remains the default.

## Unreleased — vertical wall surfaces and hosted openings

- Added vertical wall-side quads using canonical wall height and storey elevation.
- Cut hosted rectangular door/window openings as real omissions from wall-side faces.
- Added thickness-spanning jamb, head and sill reveal faces; opening spans can cross graph-noded wall edges without creating false jambs at split points.
- Reject overlapping openings and invalid host extents.
- Added tests for solid wall surfaces, door voids, window reveals, graph-split openings and invalid input.
- Closed wall caps, junction union and manifold-solid validation remain outstanding.

## Unreleased — wall offset panels

- Added renderer-independent two-sided wall offset panels derived from the already-noded wall graph.
- Added deterministic L/T/cross junction mitres with bounded midpoint/bevel fallback for near-parallel or over-limit joins.
- Added tests for isolated offsets, shared L corners, graph-noded T/cross junctions, mixed thicknesses, input-order determinism and invalid input.
- Documented the distinction between offset panels and completed manifold wall solids/opening booleans.
- GitHub Actions passed typecheck, unit tests and production build on commit `f533e04`.

## Unreleased — wall-network topology

- Added a renderer-independent planar wall graph with proper-crossing and endpoint-on-baseline T-junction splitting.
- Added bounded simple-face room-boundary candidates and diagnostics for dangling endpoints, overlaps and invalid faces.
- Added deterministic wall-network tests and updated implementation status.

## Unreleased — canonical building model

- Added a renderer-independent multi-storey building document schema with storeys, walls, hosted doors/windows and stair connections.
- Added deterministic model validation for identity, references, opening extents and supplied stair geometry.
- Added tests for valid models and invalid host/stair constraints.

## Unreleased — geometry primitives

- Added renderer-independent planar geometry operations for signed ring area, segment intersection classification, simple-ring validation and point-in-ring classification.
- Added explicit linear/area tolerance contracts and tests for crossing, touching, overlap, degeneracy, self-intersection and boundary cases.

## 0.1.0 — 2026-11-07

- Established React, TypeScript and Vite application foundation.
- Added an interactive Three.js / React Three Fiber viewport.
- Added a two-level metre-based demo building fixture and wall-prism descriptor.
- Added explicit plan/world coordinate transforms with round-trip and yaw-convention tests.
- Added starter Vitest coverage for wall descriptors and coordinate transforms.
- Added architecture, engineering, roadmap, adoption and verification documentation.
- Build/typecheck/browser acceptance remain unverified in this environment.


## 2026-11-07 — First-person walkthrough preview
- Added a first-person presentation mode over the existing two-storey demo model, with pointer-lock look, WASD/arrow movement, fixed eye height and deterministic per-floor bounds.
- Added tests for ground/first-floor movement bounds and documented the missing wall collision, room navigation and stair traversal work.
- CI passed on the implementation commit: run 42360486323 (dependency audit, typecheck, unit tests and production build).


## 2026-11-07 — Wall-aware walkthrough collision
- Replaced free movement through the demo floor with deterministic camera-disc collision against canonical wall baselines and thickness.
- Allowed explicit hosted door intervals while keeping windows blocking; substepped movement to reduce tunnelling.
- Added automated collision tests and updated implementation status, architecture and roadmap. Exact solid-mesh collision, interior room connectivity, stairs and exterior egress remain open.


## 2026-11-07 — Deterministic walkthrough wall sliding
- Updated substepped first-person movement to resolve blocked diagonal steps along independent axes, allowing movement to continue along an unobstructed wall instead of stopping completely.
- Added regression coverage for wall sliding and clear-axis continuation; the existing hosted-door passage and window blocking checks remain in place.
- Corrected the walkthrough HUD so it describes the implemented wall collision and door behaviour while keeping stair/room-transition limitations visible.
- Exact offset-solid collision, room connectivity, exterior egress and stair traversal remain outstanding.


## 2026-11-07 — Experimental stair traversal
- Added an explicit two-storey demo stair connection and derived tread/riser meshes.
- Added continuous camera elevation interpolation while walking the flight and automatic storey handoff at both endpoints.
- Added tests for flight progress and elevation; landing, railing, stairwell-opening, headroom and code validation remain outstanding.

- Added hosted internal door openings on both demo storeys and regression tests proving room passage is permitted only through those openings.


## 2026-11-07 — Stairwell geometry and walkthrough motion
- Cut a stairwell opening from the upper-storey slab so the flight is visible through the upper floor.
- Added rendered guardrails/handrails and deterministic stair rise/width/dimension checks.
- Added subtle first-person walking head-bob, reduced while climbing.
- Added regression coverage for stair rise consistency and clear width.
- Multi-flight stair authoring and physical rail/headroom/edge collision remain outstanding.
\n\n## 2026-11-07 — Room graph and mobile walkthrough\n- Added explicit demo room spaces and deterministic door/stair connectivity, reachability and shortest-route queries.\n- Added touch D-pad movement and drag-to-look controls for mobile walkthrough sessions.\n- Extended stair checks to verify modeled tread run matches the plan flight length.\n\n\n## 2026-11-07 — Finite wall-footprint walkthrough collision\n- Replaced rounded baseline-capsule collision with distance to each oriented finite rectangular wall footprint, expanded by the camera collision radius.\n- Preserved explicit hosted-door passage and solid window behaviour.\n- Added a regression case for finite wall-end contact; joined offset/boolean junction collision remains outstanding.\n\n\n## 2026-11-07 — Exterior door egress prototype\n- Added bounded ground-floor site navigation and passage through the explicitly modeled exterior door only.\n- Added an exterior node to room connectivity and shortest-route planning.\n- Added tests for valid exterior exit and blocked exit through solid wall material.\n
## 2026-11-07 — Switchback stair traversal
- Replaced the straight demo stair with two flights and a modeled intermediate landing.
- Added cumulative stair progress/elevation across flights and landing turns, with matching tread, riser, rail and stairwell geometry.
- Added validation for flight run, riser totals, landing size and landing elevation, plus full ascent/descent regression coverage.
## 2026-11-07 — Stairwell clearance and movement smoothing
- Made stairwell opening bounds canonical and derived the upper slab void from the stair connection.
- Added flight/handrail/landing envelope validation against the stairwell opening.
- Added smoothed acceleration/deceleration and speed-scaled camera motion.
## 2026-11-07 — Polygonal room navigation
- Added arbitrary room boundary rings and deterministic point-in-polygon room lookup, retaining rectangular bounds as a fallback.
- Resolved room-graph door/stair links against polygonal room spaces.
- Added live room/exterior tracking to the first-person walkthrough HUD, including floor-transition handoff.
## 2026-11-07 — Generic multi-storey navigation
- Generalized level identifiers and added room-aware collision-free spawn selection for arbitrary declared storeys.
- Derived floor slabs and stairwell openings from per-storey walls and stair connections.
- Added a third-storey navigation/spawn regression fixture.
## 2026-11-07 — Walkthrough architectural context
- First-person mode now renders all storeys and destination-floor stairwell openings during stair traversal.
- Uses opening-aware wall shell meshes so visible door/window openings align with walkthrough collision.
## 2026-11-07 — Natural per-riser stair motion
- Replaced continuous ramp-like camera elevation with tread plateaus and eased transitions at each riser.
- Added regression coverage for step height and transition continuity.

## 2026-11-08 — Automatic room extraction from wall topology
- Added deterministic per-level wall-network face extraction as a canonical room-space fallback.
- Connected extracted rooms to room graph generation and the first-person current-room HUD when authored room records are absent.
- Added regression tests for two-storey extraction, input-order determinism, invalid overlap handling and graph connectivity.
- Documented the remaining coverage, holes, nested-ring and semantic-classification limitations.


## 2026-11-08 — Stacked stair path disambiguation
- Updated stair progress resolution to select among overlapping plan-space stair paths using the camera's current elevation.
- Passed the current camera elevation through movement and walkthrough updates.
- Added a regression fixture for stacked ground/first/attic stair connections sharing plan coordinates.
