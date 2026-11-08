# Product roadmap

## Stage 0 — Product foundation
- [x] Establish browser-first architecture direction.
- [x] Create an interactive two-level 3D concept workspace.
- [x] Record open-source references and adoption rules.
- [ ] Pin dependencies and run first clean install/build/typecheck.
- [x] Add geometry test harness and CI.

## Stage 1 — Canonical building model
- [x] Initial multi-storey schema with storeys, walls, hosted opening metadata and stair connections.
- [ ] Spaces, wall types, material layers and full canonical component relationships.
- [ ] Slabs, ceilings and roofs.
- [ ] Detailed stair flights, landings, railings and validated floor connectivity.
- [ ] Schema migrations, provenance and persistence.

## Stage 2 — Deterministic geometry core
- [x] Planar predicates, explicit linear/area tolerances and ring validation.
- [x] Wall baseline graph with proper-crossing and endpoint-on-baseline T-junction noding.
- [x] Bounded simple-face room-boundary candidates for supported planar graphs.
- [x] Initial two-sided wall offset panels with deterministic shared-node L/T/cross mitres.
- [x] Boolean union of offset panels into non-overlapping plan regions with preserved holes.
- [x] Vertical wall-side faces with actual hosted door/window voids and jamb/head/sill reveal surfaces.
- [x] Extrude unioned plan regions into closed prismatic shells with top/bottom caps and edge-incidence-two closure validation.
- [x] Subtract hosted door/window footprints from the volume per sill-to-head vertical interval, producing closed cells with real full-thickness voids.
- [x] Stitch vertical cells into one boundary face set, remove internal interface caps and validate edge-incidence-two closure.
- [x] Add single-cycle vertex-link validation to the post-opening boundary shell.
- [ ] Add fuzz/metamorphic geometry tests and independent review for post-opening shells.
- [ ] Room-boundary holes, nested rings and multiple polygon regions.
- [ ] Property/metamorphic/fuzz tests and golden geometry fixtures.

## Stage 3 — Design studio
- [ ] 2D plan editor with calibration, constraints, dimensions and undo/redo.
- [ ] Synchronized multi-storey 3D editor.
- [ ] Parametric component catalogue and material system.
- [ ] Design alternatives and non-destructive history.
- [x] Experimental first-person free-movement preview with explicit floor datums, fixed eye height and bounded ground/first-floor navigation.
- [x] Experimental camera-disc collision against canonical wall baselines; hosted doors are passable intervals and windows remain blocking.
- [x] Deterministic substepped wall sliding along unobstructed axes using canonical wall collision checks.
- [x] Exact finite wall-footprint collision for walkthrough camera discs, including rounded expansion at finite wall ends.\n- [x] Bounded ground-floor exterior movement through the explicitly hosted exterior door, with other exterior wall spans remaining blocking.\n- [x] Exterior node in the room graph and deterministic route from an interior room through the exterior door.\n- [x] Polygonal room-space lookup, including concave room boundaries, and live current-room HUD tracking across door/stair/exterior transitions.\n- [x] Extract bounded simple room polygons directly from each level's wall-centreline topology when authored spaces are absent; surface topology diagnostics and use extracted spaces for room graph/HUD fallback.\n- [ ] Validate full room-boundary coverage against offset wall solids; support room holes, nested rings and multiple regions; exact joined offset-solid collision and validated egress remain outstanding.
- [x] Experimental explicit stair-flight traversal with continuous eye-elevation interpolation and automatic ground/first-storey handoff in the demo fixture.
- [x] Demo stairwell floor opening, upper/lower landing pads, rendered guardrails/handrails and stair dimensional consistency checks.\n- [x] Deterministic room graph from hosted internal doors and stair connections, shortest route and reachability queries.\n- [x] Basic mobile touch movement/look controls in the walkthrough.\n- [x] Two-flight U-shaped switchback demo stair with intermediate landing, per-riser eased camera elevation and route connectivity.
- [x] Canonical stairwell opening bounds and validation that flight/handrail/landing envelopes fit the opening.\n- [x] Acceleration/deceleration and speed-scaled camera motion for smoother starts/stops.\n- [ ] Parametric arbitrary multi-flight/switchback authoring, physical rail/headroom/edge collision and browser/device acceptance.

## Stage 4 — Construction information
- [ ] Plans, sections, elevations, dimensions and schedules.
- [ ] Quantities and BOQ with explicit assumptions.
- [ ] IFC import/export profiles and round-trip fixtures.
- [ ] Review/issue workflow and professional sign-off boundary.

## Stage 5 — Specialist engineering integrations
- [ ] Structural analysis adapters with validated methods and load assumptions.
- [ ] Electrical, plumbing, drainage, ventilation and energy systems.
- [ ] Local code packs with source/version provenance and professional review.
- [ ] Never label outputs as safe or approved without evidence and authorized review.

## Stage 6 — Collaboration and presentation
- [ ] Versioned project storage and sharing.
- [ ] Browser performance and accessibility.
- [ ] Guided viewpoints, room/floor navigation, annotations and presentation controls.
- [ ] AR/VR presentation only after core model and navigation acceptance; reuse the same canonical model and validated navigation adapter.


## Current increment notes
- The walkthrough remains limited to the explicit demo fixture. It now uses wall collision, hosted door intervals, axis-resolved sliding and one straight stair flight with automatic storey handoff; room-graph reachability and exact wall-solid collision remain incomplete.
- Before calling walkthrough navigation production-ready, add exact wall-solid collision, stairwell/landing/handrail/headroom geometry, room-graph reachability, spawn-point reachability checks, pointer-lock/browser fallback handling and manual device acceptance.


## Walkthrough collision increment
- Added deterministic collision against the canonical demo wall baseline and thickness, with door-only pass-through and window blocking; added substepped movement and automated tests.
- Known limitation: the capsule-vs-baseline approximation is not the exact wall-solid boundary; the current demo has no interior door or stair network, and the floor perimeter still bounds movement. Do not call this navigation-complete.


## Walkthrough wall-sliding increment
- Added deterministic axis-resolved sliding when diagonal movement is blocked, while retaining substep tunnelling protection and hosted-door-only passage.
- The solver still uses wall-baseline capsules rather than the exact offset/boolean wall shell; it is not navigation-complete.


## Stair walkthrough increment
- Added one explicit metre-based stair connection to the demo building, rendered as deterministic tread/riser geometry.
- Walkthrough movement interpolates camera elevation continuously along the stair flight and switches the active storey at the upper/lower endpoints.
- This is a controlled straight-flight demonstration only; it does not yet model landings, railings, stairwell openings, headroom collision or code-compliant stair design.
- Added explicit internal door fixtures on both demo storeys; the existing hosted-opening collision rule now permits room crossing only at these door spans.


## Automatic room topology increment
- The planar wall-network face extractor is now connected to the canonical building domain through `extractRoomsFromWallTopology`.
- Room graph and walkthrough HUD resolution prefer authored spaces, then derive bounded room faces when no authored spaces exist.
- Invalid/overlapping topology is reported and does not silently produce room records. Open endpoints are diagnostic rather than automatically repaired.
- This increment does not yet establish that every interior point belongs to exactly one room or that room polygons coincide with wall-offset solids; coverage proof, holes/nested regions and semantic labels remain open.


## Stacked stair navigation increment
- Stair path resolution now considers all candidate flights/landings and selects the one closest to the camera's current elevation, avoiding first-match ambiguity when separate storeys reuse plan coordinates.
- A stacked ground/first/attic regression fixture covers overlapping plan-space stair paths.
- General stair authoring, automatic placement, physical rail/edge/headroom collision and code validation remain outstanding.
