# Implementation status

Last updated: 2026-11-08

## Implemented

- Walkthrough collision regression fixtures place blocked movement outside hosted internal-door clearance; separate tests still verify passage through the modeled doors.
- Demo wall surface and shell fixtures include hosted internal doors on both storeys.
- Fixed initial walkthrough room lookup to use the initialized current-level ref; added overlapping-plan-coordinate coverage proving room identity is filtered by active storey.

- React + TypeScript + Vite application shell and Three.js / React Three Fiber viewport.
- Responsive studio workspace with project/level navigation and property panel.
- Explicit metre-based two-level demo fixture and renderer-neutral wall-prism descriptor.
- Plan/world coordinate adapters with explicit yaw convention and round-trip tests.
- Renderer-independent planar geometry primitives: signed ring area, segment intersection classification, simple-ring validation, and point-in-ring with explicit boundary result.
- Explicit linear and area tolerances; degenerate segments and malformed rings are reported instead of silently repaired.
- Wall-network topology prototype: deterministic wall-ID ordering, intersection splitting for proper crossings and endpoint-on-baseline T-junctions, graph node/edge generation, dangling-endpoint diagnostics, overlap rejection and bounded simple-face (room) extraction.
- Wall-network tests for rectangular rooms, T-junction partitioning, crossing nodes, overlap diagnostics, dangling/degenerate walls and input-order determinism.
- Canonical multi-storey document schema v1 with stable IDs for storeys, walls, hosted openings and stair connections.
- Deterministic model-consistency diagnostics for duplicate IDs, invalid wall dimensions, missing opening hosts, opening bounds, storey references and supplied stair rise/tread/headroom constraints.
- New wall-offset panel core: consumes noded graph edges and canonical wall thicknesses, offsets each side by half-thickness, resolves endpoint L/T/cross mitres, and applies a bounded deterministic bevel fallback for near-parallel/acute joins.
- Wall-offset tests for isolated walls, shared L joins, graph-noded T and cross junctions, input-order determinism, mixed thickness and invalid input.
- Vertical wall-side surface generation from offset panels using canonical storey elevations and wall heights.
- Hosted rectangular door/window voids cut from side faces, with thickness-spanning jamb/head/sill reveal quads; openings are clipped across graph-split edges and overlapping openings are rejected.
- Wall-surface tests for solid wall sides, door voids, window sill/head/jambs, openings crossing graph splits and invalid/overlapping openings.
- Added canonical door/window examples to the two-storey starter building and a viewport toggle that renders deterministic wall-side/reveal surfaces instead of legacy wall boxes.
- Added an explicit on-screen warning that the preview is an open surface set, not a closed wall solid; standard box rendering remains available.
- Added a boolean wall-plan region adapter using pinned MIT-licensed `polyclip-ts@0.16.8`; validates input panels and output rings, preserves holes, normalizes winding and restores source panel identity.
- Added prismatic wall-region extrusion with top/bottom polygon caps, outer/inner vertical quads, volume calculation and closed-shell validation requiring every mesh edge to have exactly two incident faces. Room holes remain open through both caps and are bounded by inner vertical faces.
- Added volumetric hosted-opening subtraction by vertical interval: doors/windows remove the full wall-thickness footprint only between sill and head, then each resulting band is extruded into closed cells. Added volume accounting and tests for door/window voids, overlap rejection and host bounds.
- Added a unified boundary-shell stitcher: removes internal band caps, adds only exposed sill/head interface caps, subdivides shared edges across adjacent bands and checks edge incidence exactly two and a connected degree-two vertex link at every shell vertex after opening subtraction.
- Connected the unified opening-aware shell to the opt-in Three.js Solid preview for both demo storeys; cap polygons with holes are triangulated by Three.js ShapeUtils only at the renderer boundary. The standard box model remains the default.
- CI now reports npm audit findings and blocks high/critical dependency vulnerabilities; Vitest was upgraded to pinned 5.1.0 after the previous 3.x dependency tree reported critical advisories.
- Corrected T-junction footprint construction so the branch terminates on the continuous host-wall face; four-way crossings preserve both continuous strips. Boolean-union tests verify connected L/T/cross regions and exact T/cross footprint areas.
- Architecture, engineering, roadmap, provenance and change-governance documentation.


## Current increment — first-person walkthrough preview

- Added a separate Walkthrough viewport mode that reuses the same canonical demo-building fixture and the currently selected storey; it does not create a second building model.
- Added pointer-lock mouse look, WASD/arrow-key translation, a fixed 1.6 m camera eye height and 2.2 m/s nominal movement.
- Replaced rectangular-only free movement with deterministic camera-disc collision against canonical wall baselines and thickness; only hosted door openings are treated as traversable wall intervals, while windows remain solid.
- Movement is subdivided into short deterministic steps to reduce tunnelling through thin walls; floor extents and elevation are derived from the selected storey walls and level datum.
- Added tests for internal wall blocking, hosted door clearance, window blocking, movement tunnelling and per-storey camera elevation.
- Added renderer-independent floor-bound tests for ground and first-floor extents and elevation datums.
- Added an on-screen walkthrough HUD describing wall collision, hosted-door passage and stair/floor navigation controls.
- This is a presentation/navigation prototype only. Collision uses wall-baseline capsules as a conservative navigation approximation, not the generated wall-solid mesh. The demo includes hosted exterior and internal doors plus one straight stair flight; it still lacks a generated room graph, exterior egress, stairwell opening and validated reachability. The preview must not be used to infer accessible routes or construction conditions.

## Not implemented

- The deterministic wall-volume pipeline now includes per-wall top heights, vertical-band opening subtraction, boundary-shell stitching, edge-incidence closure and vertex-link checks for the supported fixtures. Independent geometry review and broader fuzz/property testing remain outstanding.
- Per-wall base elevations/storey offsets within one wall-volume operation remain unsupported; use separate level operations.
- Junction-adjacent openings must remain within the supported host-wall offset geometry; arbitrary junction overlap cases still need broader validation.
- Room boundary holes, nested rings and multiple polygon regions; complete face coverage validation against offset wall solids.
- Blueprint image/PDF/CAD import, calibration and 2D sketch editor.
- Canonical parametric building schema for slabs, ceilings, roofs, detailed stair solids/landings, MEP and furniture.
- Multi-floor authoring/editing, constraints, undo/redo, persistence and design-option comparison.
- Production first-person navigation: collision against exact offset wall solids (rather than baseline capsules), refined corner contact, general room/door graph construction and reachability, exterior egress, multi-flight stair authoring, physical rail/headroom/edge collision, arbitrary stair placement, reachable-space validation, mobile controls and browser/device acceptance.
- Quantity schedules, drawing sheets, IFC/CAD exchange and engineering analysis.
- Jurisdiction-specific structural, fire, accessibility, electrical and plumbing compliance.

## Verification status

- Earlier planar geometry/schema increment: GitHub Actions typecheck, unit tests and production build passed on commit `d254110`.
- Wall-network topology increment: GitHub Actions typecheck, unit tests and production build passed on commit `e59d33a`, as recorded in PR #2.
- Wall-offset panel increment: GitHub Actions passed TypeScript typecheck, Vitest unit tests and production build on commit `f533e04`.
- Wall-side/opening surface increment: GitHub Actions run `42309448327` passed typecheck, unit tests and production build.
- Viewport wall-surface preview increment: GitHub Actions run `42309877759` passed typecheck, unit tests and production build.
- Wall plan-region union increment: GitHub Actions run `42310460021` passed dependency audit (0 vulnerabilities), TypeScript typecheck, all 47 unit tests and production build.
- Production build currently emits a 1.34 MB minified JavaScript chunk (389.7 kB gzip); code splitting is a performance follow-up, not a correctness failure.
- Browser/manual acceptance and geometry fuzz/property testing remain outstanding.
- Dependency lockfile and licence inventory status must be checked before release.

## Engineering boundary

The application remains a design/visualization prototype. No generated geometry is certified for construction. Construction use requires project-specific inputs, validated engineering workflows, applicable local standards and qualified professional review.


## Current increment — deterministic walkthrough wall sliding

- Improved the renderer-independent movement solver: movement remains substepped, and a blocked diagonal step now attempts its X and Z components independently so the camera can slide along an unobstructed wall face instead of stopping at first contact.
- Every accepted substep still passes the same canonical wall-baseline/thickness and hosted-door clearance checks; floor bounds and fixed storey eye elevation remain enforced.
- Added regression tests for diagonal wall sliding and continued movement along a clear axis.
- This does not upgrade the conservative baseline-capsule approximation into exact offset-solid collision. Corner behaviour remains bounded by the substep resolution; room graph navigation, exterior egress, production stair assemblies and browser/device acceptance remain outstanding.
- Verification for this increment: GitHub Actions pending; no local browser acceptance has been performed.


## Current increment — experimental stair traversal

- Added a canonical demo stair connection with explicit lower/upper storeys, plan endpoints, width, riser count, tread depth, riser height and supplied headroom.
- Added explicit hosted internal door openings on both demo storeys so the existing collision adapter permits room-to-room passage only at those modeled door intervals.
- Rendered individual tread/riser solids from the same stair data used by navigation.
- Walkthrough movement interpolates eye elevation continuously along the flight; the active storey changes at the upper/lower endpoints so wall collision uses the destination storey after arrival.
- Added deterministic tests for stair progress and elevation at mid-flight and both endpoints.
- Added an upper-storey slab opening around the flight, rendered handrails/guardrails and deterministic stair-connection checks for rise consistency, positive dimensions, clear width and supplied headroom. Added subtle first-person head-bob with reduced amplitude while climbing.\n- Known limits: one straight flight, no multi-flight/switchback authoring, physical rail collision, overhead headroom solids, stair edge/fall physics, or jurisdictional code validation. The fixture is illustrative and is not evidence of safe stair geometry.
- CI and browser/device acceptance are pending for this increment.
\n\n## Current increment — room connectivity and mobile walkthrough\n\n- Added explicit demo room spaces on both storeys and a deterministic room graph derived from hosted internal doors and stair endpoints.\n- Added breadth-first reachability and shortest-room-route queries, with regression tests for the connected two-storey demo. Exterior doors are not treated as room-to-room edges.\n- Added touch D-pad movement and drag-to-look controls as a mobile fallback alongside desktop pointer-lock/keyboard controls.\n- Updated stair geometry with a thick upper-storey slab containing a true opening, rendered guardrails/handrails, and checks for connected-storey rise, tread run, clear width, dimensions and supplied headroom.\n- Added subtle first-person head-bob with reduced amplitude on stair flights.\n- Remaining: physical rail/headroom/edge collision, multi-flight stairs, arbitrary room polygons and generated room topology from wall geometry, exterior egress, and browser/device acceptance.\n- Verification for this increment: CI and browser/device acceptance pending; no local build/test result is claimed.\n\n\n## Current increment — finite wall-footprint collision\n\n- Replaced distance-to-wall-baseline capsules with a renderer-independent point-to-oriented-rectangle distance calculation using each wall centreline, thickness and finite endpoints.\n- Camera-disc expansion now follows the actual rectangular wall footprint and its finite ends; hosted door spans remain traversable while windows and non-door wall material remain solid.\n- Added a regression test distinguishing finite rectangular wall-end contact from the previous over-conservative rounded baseline capsule.\n- This still uses canonical rectangular wall footprints rather than the joined offset/boolean wall shell, so complex junction mitres and generated solid topology remain a follow-up.\n- CI and browser acceptance pending; no local test/build result is claimed.\n\n\n## Current increment — bounded exterior door egress\n\n- Added explicit site bounds for ground-floor navigation. Ground-floor movement may extend into the bounded exterior area, but the exterior wall footprints remain solid except at modeled hosted door intervals.\n- Added regression coverage proving the demo exterior door permits exit and a solid wall segment prevents exit.\n- Extended the room graph with a distinct exterior node connected only by hosted exterior doors; reachability and shortest-route queries can now resolve routes to outside.\n- This is a bounded navigation demo, not a complete site model or verified means-of-egress analysis. First-floor exterior exits, door swing/threshold geometry, ramps, accessibility, fire egress and jurisdiction-specific requirements remain unimplemented.\n
## Current increment — switchback stair traversal

- Extended stair connections with ordered flights and explicit intermediate landings, including each flight's run/riser parameters and the landing's riser index/elevation.
- Replaced the straight demo flight with a two-flight U-shaped switchback: users climb the first run, turn across the intermediate landing and climb the second run; descending follows the reverse path.
- Updated tread/riser/handrail generation and the upper-storey stairwell opening to match the switchback footprint.
- Stair navigation now tracks cumulative riser progress across multiple flights and holds elevation across landings; storey handoff still occurs only at the top/bottom endpoints.
- Validation checks total risers, total storey rise, each flight run, landing dimensions and landing elevation against its riser index. Added ascent/descent/landing regression tests.
- Remaining: arbitrary stair editing, curved/winder stairs, physical rail collision, edge/fall handling, overhead headroom solids and professional code validation.
- CI and browser acceptance pending; no local build/test result is claimed.
## Current increment — stairwell clearance and movement smoothing

- Moved the stairwell opening rectangle into the canonical stair connection; the upper slab's extruded void is now derived from that data instead of hard-coded renderer coordinates.
- Added deterministic envelope checks to ensure every flight and handrail offset plus each intermediate landing fits inside the stairwell opening.
- Added a regression test for an undersized opening.
- Replaced instant constant-speed movement with smoothed acceleration/deceleration, speed-scaled head-bob and reduced stair bob; input state resets cleanly on manual floor selection.
- Supplied headroom remains a declared model parameter with a conservative minimum check; a full ceiling/overhead-solid intersection solver is still outstanding.
- CI and browser/device acceptance pending.
## Current increment — polygonal rooms and live room tracking

- Room spaces may now provide arbitrary polygon boundary rings; point-in-room uses deterministic ray casting with explicit boundary inclusion, while rectangular bounds remain a fallback for legacy fixtures.
- Room graph door and stair endpoints resolve against polygonal spaces rather than requiring axis-aligned room rectangles.
- The walkthrough tracks the current room or exterior node and displays it in the HUD, including the correct destination room during a floor handoff.
- Added concave L-shaped room point-in-polygon regression coverage.
- Room polygon authoring/import and automatic polygon extraction from wall-network faces remain outstanding; current demo polygons are explicit fixtures.
## Current increment — generic multi-storey navigation

- Generalized `LevelId` from the two hard-coded demo values to arbitrary string identifiers.
- Added deterministic collision-free spawn discovery using each storey's declared room polygons/bounds, with a bounded grid fallback when room centroids are obstructed.
- Walkthrough floor selection now uses the same spawn resolver rather than hard-coded ground/first-floor coordinates.
- Replaced ground/first-specific floor slab rendering with per-storey slab generation from that storey's wall extents and any stair connections terminating on it; stairwell voids come from canonical opening bounds.
- Added a third-storey fixture test proving spawn selection and eye elevation work without a hard-coded floor ID.
- This is navigation/rendering support, not yet a complete multi-storey authoring workflow or automatic level generation.
## Current increment — walkthrough architectural context

- First-person mode now renders all declared storeys, so the destination-floor slab and stairwell opening remain visible while approaching/climbing the stairs.
- Walkthrough mode uses the same opening-aware wall boundary shell meshes as the solid preview, so modeled door/window voids match the hosted-opening collision rules instead of showing uncut wall boxes.
- Updated walkthrough HUD to explain the all-storey/opening-aware presentation.
- The shell preview remains experimental and is not construction-certified; manual visual acceptance is still required.
## Current increment — per-riser stair movement profile

- Replaced the continuous incline camera-height profile with tread plateaus and eased vertical transitions near each riser, preserving smooth ascent/descent without abrupt camera jumps.
- The same profile is used in either direction because elevation is derived from normalized flight progress.
- Added regression coverage for mid-tread elevation and continuity across a riser transition.

## Current increment — automatic room extraction from wall topology

- Added a domain adapter that converts each level's canonical wall baselines into the existing deterministic planar wall network and maps bounded simple faces into canonical room spaces.
- Room IDs are stable for the same level/topology, extraction order is deterministic, and wall-network diagnostics are returned with the extraction result.
- Invalid networks (including degenerate and collinearly overlapping wall baselines) do not produce rooms. Open/dangling endpoints remain diagnostics; only explicitly closed bounded faces are emitted.
- Room graph generation and the walkthrough room HUD now resolve authored spaces first and automatically derive spaces from wall topology when the building has no authored room records.
- Added tests for both demo storeys, deterministic results under reversed wall ordering, invalid overlap rejection, and room graph connectivity using extracted faces.
- Scope boundary: this is centreline planar face extraction, not full room-boundary coverage proof against offset wall solids. It does not yet support room holes, nested rings, multiple disjoint polygons per room, curved walls, or semantic room naming/classification. Authored room spaces remain authoritative when present.
- Verification for this increment: source changes committed to the stacked feature branch; no local typecheck, unit-test run, production build, CI result or browser acceptance is claimed yet.


## Current increment — stacked stair path disambiguation

- Stair progress lookup now evaluates all valid flight and landing candidates instead of returning the first plan-space match.
- The camera's current elevation selects the nearest matching stair elevation, allowing separate stair connections on stacked storeys to share plan coordinates without selecting the wrong floor's flight.
- Walkthrough movement and camera HUD state pass the current camera elevation into stair resolution; deterministic tie-breaking uses stair ID and progress.
- Added a regression test with two distinct stair connections occupying the same plan coordinates between ground/first and first/attic levels.
- This resolves plan-overlap selection only; it does not add a multi-storey authoring UI, automatic stair placement, rail/edge/headroom solid collision, or stair-code validation.
- Verification: source and regression test committed to the stacked branch; CI and consolidated local/browser verification are pending.
