# Implementation status

Last updated: 2026-11-27

- The shared point-on-segment predicate now applies the declared linear tolerance as Euclidean distance to the finite segment, including circular endpoint caps. This prevents diagonal endpoint near-misses from being accepted solely because each coordinate offset independently falls inside tolerance. Added primitive, point-in-ring, segment-intersection and wall-network noding regressions. Tolerance-classified endpoint-to-endpoint touches now use a deterministic representative in the derived working graph; authored baselines remain unchanged and snaps that collapse a short wall are refused. Code-bearing head Actions run #45112679403 failed before the first workflow step; verify job 137488361041 returned steps: null, an empty step list and no logs URL, and log retrieval returned HTTP 404 BlobNotFound. Dependency installation, audit, typecheck, unit tests and production build did not execute. No passing verification is claimed.

## Implemented

- Finite-height wall collision no longer treats a non-zero vertical foot-elevation sweep at or below linear tolerance as stationary. The configured tolerance expands the wall/body overlap band, while the plan path is clipped to the actual overlap parameter interval. Weighted interpolation avoids avoidable overflow in finite opposite-sign endpoint differences; derived interval/interpolation arithmetic now fails explicitly when it leaves the finite numeric range. Added approaching/receding sub-tolerance vertical sweep regressions. Tests are authored but not executed; verification status is recorded in the PR and changelog. PR workflow run [#46104958971](https://github.com/codeforgeacademy28/spatial-home-studio/actions/runs/46104958971), verify job `140855521500`, failed before steps (`steps: null`, `logs_url: null`); dependency installation, audit, typecheck, tests and production build did not execute.


- Joined-wall sweep degeneracy is based on exact endpoint equality rather than `movementLength <= tolerance.linear`. Non-zero sweeps shorter than the contact tolerance are evaluated over the complete segment; physical minimum boundary distance is not replaced by the start-point distance. Added approaching/receding sub-tolerance regressions. Final-head Actions run [#45936751145](https://github.com/codeforgeacademy28/spatial-home-studio/actions/runs/45936751145) failed before execution: verify job `140301601281` returned `steps: null` and `logs_url: null`; the step endpoint returned an empty array and log retrieval returned HTTP 404 `BlobNotFound`. Dependency installation, npm audit, typecheck, Vitest and production build did not execute. No passing verification is claimed.

- Added deterministic acute/near-parallel wall-offset regression coverage across seven junction angles (2°–178°), including large-origin translation, bounded miter reach, finite output and source-order invariance. This is authored test coverage; the current branch's CI runner failure means the tests have not yet been executed.

- Persistent per-wall constraint records support horizontal, vertical, fixed-angle and fixed-length constraints. The deterministic solver anchors each wall at its authored start, applies direction before length independent of record order, rejects duplicate/dangling/conflicting constraints, and is covered by immutable undo/redo command and browser-local persistence tests. This is a per-wall solver only: connected-wall propagation, room topology preservation and global geometric conflict resolution are not implemented.

- React + TypeScript + Vite application shell and Three.js / React Three Fiber viewport.
- Responsive studio workspace with project/level navigation and property panel.
- Interactive 2D floor-plan editor with metric grid snapping, wall selection, two-point wall drawing, wall deletion, wall thickness/height editing, explicit endpoint coordinate editing and draggable endpoint handles.
- Wall drawing and endpoint movement snap first to the 0.25 m metric grid, then to the nearest existing wall segment within a separate 0.15 m UI snap tolerance.
- Wall and hosted-opening authoring is connected to the immutable building command/history layer; accepted edits update the canonical building snapshot and the standard 3D wall/slab view. Undo/redo toolbar actions are connected to the same history instance.
- The plan editor can add centered door/window openings to selected host walls, select existing openings, edit offset/width/sill/height and remove openings. Domain commands reject openings outside the host wall and overlapping opening cuts atomically.
- Standard 3D wall rendering now extrudes wall solids with actual hosted door/window voids; it is no longer a plain box for walls that contain openings.
- Project explorer storey counts and level creation now use the live building document; newly added storeys become the active plan-editing context.
- Plan pointer-to-model coordinate mapping and grid snapping are renderer-independent helpers with regression tests.
- Immutable building edit-command foundation for adding/updating/removing walls, adding/removing storeys and hosted openings, with inverse operations and in-memory undo/redo history.
- Explicit metre-based two-level demo fixture and renderer-neutral wall-prism descriptor.
- Plan/world coordinate adapters with explicit yaw convention and round-trip tests.
- Renderer-independent planar geometry primitives: signed ring area, segment intersection classification, simple-ring validation, and point-in-ring with explicit boundary result.
- Explicit linear and area tolerances; degenerate segments and malformed rings are reported instead of silently repaired.
- Wall-network topology prototype: deterministic wall-ID ordering, intersection splitting for proper crossings and endpoint-on-baseline T-junctions, graph node/edge generation, dangling-endpoint diagnostics, overlap rejection and bounded simple-face (room) extraction.
- Wall-network tests for rectangular rooms, T-junction partitioning, crossing nodes, overlap diagnostics, dangling/degenerate walls and input-order determinism.
- Automatic bounded-room extraction per storey from wall topology, with authored room spaces taking precedence and topology-derived rooms used as fallback when no authored spaces exist.
- Canonical room graph connecting extracted/authored rooms through hosted doors, plus exterior/unknown-space classification and live room/exterior HUD in the walkthrough.
- Canonical room spaces now support multiple disjoint polygon regions and explicit courtyard/void holes; room point lookup respects those holes and does not fall back to legacy bounds when regions are supplied.
- Each storey may carry an explicit usable floor boundary (multiple regions and holes); `validateBuildingLevelRoomCoverage` checks authored or topology-derived spaces against that domain and refuses to infer a missing target.
- Canonical multi-storey document schema v1 with stable IDs for storeys, walls, hosted openings and stair connections; walls may declare an optional absolute world `baseElevation` in metres, defaulting to their storey elevation.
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
- Added per-wall absolute base-elevation support to wall-side surfaces, hosted-opening reveals, vertical volume band partitioning and stitched shells; opening sill/head elevations are measured from each host wall's own base. Mixed base/top elevations require original offset panels so active wall material is reconstructed explicitly per band.
- Added a unified boundary-shell stitcher: removes internal band caps, adds only exposed sill/head interface caps, subdivides shared edges across adjacent bands and checks edge incidence exactly two and a connected degree-two vertex link at every shell vertex after opening subtraction.
- Connected the unified opening-aware shell to the opt-in Three.js Solid preview for both demo storeys; cap polygons with holes are triangulated by Three.js ShapeUtils only at the renderer boundary. The standard box model remains the default.
- CI now reports npm audit findings and blocks high/critical dependency vulnerabilities; Vitest was upgraded to pinned 5.1.0 after the previous 3.x dependency tree reported critical advisories.
- Corrected T-junction footprint construction so the branch terminates on the continuous host-wall face; four-way crossings preserve both continuous strips. Boolean-union tests verify connected L/T/cross regions and exact T/cross footprint areas.
- Architecture, engineering, roadmap, provenance and change-governance documentation.

## Not implemented

- Arbitrary mitred-end opening placements and generalized wall-junction boolean repair remain unsupported; invalid or uncontained cuts are rejected rather than silently healed.
- Wall-network extraction now derives normalized nested-region candidates. Nested geometry is not treated as a semantic courtyard/room decision: every even-depth outer region needs a current per-storey fingerprinted assignment; disjoint regions may share a room ID and nested islands require separate assignments.
- PDF/DWG/DXF parsing, persistent blueprint assets/calibration metadata and automatic dimension detection.
- Canonical parametric building schema for slabs, ceilings, roofs, detailed stair solids/landings, MEP and furniture.
- Full interactive multi-floor authoring remains incomplete: wall and hosted-opening editing, explicit floor/room authoring, multi-region/courtyard editing and basic straight-flight stair creation/edit/removal are implemented through validated commands. Persistent dimension annotations and multi-wall constraint solving, ring merge/split and boundary-repair workflows, multi-flight/landing stair authoring, broader parametric components and browser/device acceptance remain outstanding. Pointer-driven plan edits use 0.25 m grid snapping for wall geometry; explicit dimensions and opening offsets retain continuous metric precision.
- Undo/redo is connected for in-session commands only; persistent project storage, cross-session history, collaboration and design-option comparison are not implemented.
- Nested wall-topology assignments are explicit and persisted per storey; region-v2 fingerprints cover each outer ring and all direct holes, so any courtyard/lightwell boundary change blocks topology fallback until reassigned or cleared. Legacy outer-only ring-v1 assignments remain readable but are stale for nested candidates. Storey coverage validation still requires an explicit usable floor domain and never infers it from walls or site bounds.
- First-person controller now consumes the finite-height vertical-cylinder sweep against validated opening-aware wall-solid models for every storey. The active editable building snapshot is passed into walkthrough controls; room resolution and collision use the same snapshot. Collision geometry is cached by immutable building identity/storey, and a replacement snapshot rebuilds it. Horizontal storey floor slabs and single-plane sloped roof solids now have validated continuous finite-height collision; stairwell cuts use the boolean union of oriented flight corridors and exact landing footprints rather than their rectangular metadata envelope. Rounded capsule end-caps, multi-plane roofs and non-planar overhead assemblies remain unimplemented; horizontal parametric ceiling solids and continuous finite-height collision are now implemented in the dependent ceiling branch.
- Quantity schedules, drawing sheets, IFC/CAD exchange and engineering analysis.
- The 3D standard wall renderer now represents rectangular hosted opening voids, but arbitrary polygonal/curved openings and generalized wall-junction repair are unsupported.
- Browser/device acceptance of the new 2D editor has not yet been performed; no persistence or autosave service exists.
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

- Per-wall absolute base-elevation increment: GitHub Actions run `42444157533` passed dependency installation, TypeScript typecheck, all 74 Vitest tests across 13 files and production build.

## Engineering boundary

The application remains a design/visualization prototype. No generated geometry is certified for construction. Construction use requires project-specific inputs, validated engineering workflows, applicable local standards and qualified professional review.

- Walkthrough integration increment: GitHub Actions run `42446473302` passed npm audit (0 vulnerabilities), TypeScript typecheck, all 119 Vitest tests across 19 files and production build. It covers joined wall-region collision, vertical door passage, room graph and multi-storey walkthrough code.

- Nested ring normalization increment: GitHub Actions run `42446749898` passed npm audit (0 vulnerabilities), TypeScript typecheck, all 122 tests across 20 files and production build. An initial test exposed only a region-ordering expectation; output now sorts by containment depth, area and stable ID.

- Building edit command increment: GitHub Actions run `42447101770` passed npm audit (0 vulnerabilities), TypeScript typecheck, all 130 tests across 21 files and production build. Commands snapshot inputs, preserve collection order on undo, revalidate hosted openings after host-wall edits and keep failed edits atomic.

- Canonical room multipolygon increment: authored RoomSpace can carry multiple regions with explicit holes; room navigation excludes courtyard interiors and hole boundaries. Regression tests cover disjoint regions and precedence over legacy bounds. GitHub Actions verification is pending.

- Storey coverage integration increment: explicit `Level.floorRegions` are now the target for validating authored or topology-derived room spaces; missing target boundaries fail with a clear diagnostic. Regression tests cover complete partitions, missing room area and no-inference behavior. GitHub Actions run `42670544836` passed npm audit (0 vulnerabilities), TypeScript typecheck, all 135 tests across 21 files and production build on the complete implementation source and documentation state.

- Semantic nested-room assignment increment: normalized rings now map into canonical RoomSpace records using explicit outer-ring assignments; disjoint regions may be grouped, nested islands are assigned independently and conflicting/missing assignments are rejected. Regression tests added; CI verification is pending.


## Open-source architecture review (2026-11-09)

- Reviewed ThatOpen Components (MIT), web-ifc (MPL-2.0), OpenGeometry (MPL-2.0), Bonsai/IfcOpenShell (LGPL/GPL components), OpenPlan3D (MIT) and OpenBIMStudio (MIT) as candidate references.
- Decision recorded: retain React/Three.js/React Three Fiber and our canonical deterministic model; use external tools only behind isolated viewer, IFC or CAD-kernel adapters.
- ThatOpen Components is the preferred candidate for a later viewer/coordination proof-of-fit; web-ifc is the preferred candidate for a later loss-aware IFC adapter; OpenGeometry is deferred until the npm 2.0.18 package and GitHub README 3.0.0 source/API discrepancy is reconciled; only then consider a time-boxed B-rep/WASM spike.
- No package, runtime dependency, copied source or external asset was added in this review. This is deliberate: the repository cannot currently demonstrate clean local installation, bundle impact, peer compatibility, worker/WASM asset loading or format round trips from the GitHub-only environment.
- PR #42 CI passed on commit 26bd915de15a22b4a9e735f3ad69377ff688a7a2: dependency audit, typecheck, unit tests and production build. This does not verify the new external integration candidates.
- Browser/device acceptance, IFC round trips, kernel comparison, licence inventory and clean-install lockfile verification remain outstanding.


- Interactive plan editor increment: GitHub Actions run `42677678471` passed on head `150b4ee633d3773f10862e341214c9c49bfa0853`: npm audit reported 0 vulnerabilities, TypeScript typecheck passed, all 146 tests across 22 files passed, and the production build succeeded. Tests cover metric snapping, pointer-to-plan conversion, invalid viewport handling, wall-length measurement, segment projection and deterministic snap tie-breaking. Browser/device acceptance and visual QA remain outstanding.

- Hosted-opening authoring increment: add/update/remove commands and overlap validation have regression tests. The 2D editor adds door/window openings and the standard 3D wall mesh uses extruded shapes with true rectangular voids. Included in passing run `42677678471`; no browser/device acceptance is claimed.
\n\n## Blueprint calibration foundation (PR #45)\n\n- Added a renderer-independent calibration model that derives metres-per-pixel from two user-selected source-image points and a user-confirmed physical distance.\n- Added explicit image-pixel to canonical plan X/Z transforms with image-down Y semantics, optional plan rotation, inverse hit-test mapping and SVG affine-matrix generation.\n- Added regression tests for scale calculation, invalid/degenerate inputs, rotation, inverse round trips and SVG transform equivalence.\n- This is the deterministic geometry foundation only: the pure calibration math is now connected to a local raster underlay UI in PR #45; PDF/DWG/DXF parsing, image persistence and automatic dimension detection remain outstanding.\n

## Blueprint image underlay and interactive calibration (PR #45)

- Added local PNG/JPEG/WebP blueprint image upload (20 MB limit), decode validation and object-URL cleanup; image remains session-local and is not uploaded to a server.
- Added an adjustable-opacity image underlay in the plan editor and removal/recalibration controls.
- Added two-point calibration selection on the fitted underlay, known-distance entry in metres, explicit plan X/Z anchor and rotation in degrees; calibrated image placement uses the deterministic SVG affine transform.
- Calibration controls show image pixel dimensions and computed metres-per-pixel. Invalid file types, decode failures, oversized files and invalid calibration inputs are surfaced in the editor.
- PDF/DWG import, persistence, auto-detection, multi-page handling and browser/device visual acceptance remain unimplemented.


## Dimension-driven wall editing (2026-11-10)

- Added a direct wall-length dimension control in the selected-wall inspector. Entering a valid length resizes the segment from its fixed start point and preserves its current direction; the canonical wall update command remains responsible for model validation and history.
- Added a renderer-independent segment-resize helper with regression tests for horizontal/diagonal orientation, exact length, zero-length input and invalid dimensions.
- Blueprint PNG/JPEG/WebP underlay upload, two-point scale calibration and explicit plan anchor/rotation controls are now implemented in PR #45. PDF/DWG/DXF parsing, persistent project assets/calibration metadata and browser/device acceptance remain outstanding.
- The dimension field applies precise metric lengths and is not rounded to the 0.25 m pointer-snap grid.


## Hosted opening drag placement (2026-11-10)

- Added pointer-drag placement for existing door/window openings along their host wall baseline. The preview is clamped so the full opening remains within the host wall; final placement is submitted once on pointer release through the validated opening-update command.
- Domain validation remains authoritative: overlapping hosted cuts or invalid geometry reject the edit atomically and leave the prior model state intact.
- Added pure projection/clamping regression tests for horizontal/vertical hosts, both host endpoints, zero-length walls and invalid widths.

- Hosted opening drag-placement increment: PR #46 adds live projection/clamping previews and a single validated commit on pointer release. Domain validation continues to reject overlapping openings atomically; browser/device pointer acceptance remains pending.


## Floor-boundary and semantic room authoring (2026-11-10)

- Added explicit floor-boundary polygon drawing to the 2D editor. The boundary is stored as a canonical per-storey floor region and rendered as a plan overlay.
- Added semantic room polygon drawing, room naming/renaming, selection and deletion. Authored room boundaries are stored in the canonical RoomSpace polygon-region model.
- Added validated immutable `level.update` and `room.add`/`room.update`/`room.remove` edit commands with deep-cloned inverse operations for undo/redo.
- Polygon input is grid-snapped, normalized to counter-clockwise winding and checked for finite coordinates, degenerate edges, zero area and self-intersection. Floor regions and room polygons are also validated by the polygon-set coverage geometry.
- The 3D floor slab now consumes explicit floor regions (including holes) and retains the existing wall-bounds fallback only when no explicit boundary exists.
- Current authoring scope draws one simple outer ring per operation. Interactive hole/courtyard editing, multiple region append/merge controls, automatic room derivation-to-assignment workflow and browser/device acceptance remain outstanding.

## Multi-region floor editing operations (2026-11-10)

- Added immutable editor operations to append disconnected floor regions, add courtyard holes to an explicitly selected region, remove individual holes and remove individual regions.
- Operations deep-clone nested ring arrays, preserve source snapshots and reject invalid region/hole indices.
- Added regression tests for immutability, explicit parent selection, disconnected-region preservation and invalid-index atomicity.
- Canonical geometry/model validation remains authoritative; these helpers do not bypass the validated `level.update` command.
- Interactive plan-editor controls, live room/floor coverage diagnostics and browser/device acceptance remain outstanding. See `docs/FLOOR_REGION_EDITING.md`.

## Interactive multi-region floor and courtyard authoring (2026-11-10)

- Added plan-editor tools to replace a floor boundary, append disconnected floor islands and draw courtyard voids inside an explicitly selected region.
- Added floor-region selection and inspector controls to remove individual regions and courtyard holes; the last explicit region is protected from deletion.
- Added deterministic room/floor coverage feedback for uncovered area, room area outside the target and overlaps.
- All edits continue through the canonical `level.update` command and existing undo/redo history. Invalid geometry is rejected atomically.
- Browser/device pointer and visual acceptance remains outstanding; coverage feedback does not imply code or structural compliance.


## Validated stair authoring (2026-11-10)

- Added immutable `stair.add`, `stair.update` and `stair.remove` commands with deep cloning of flight, landing and opening-bound arrays, plus reversible history operations.
- Added deterministic validation for existing ascending storeys, positive finite dimensions, non-empty upper-floor opening bounds, per-flight run/riser/tread constraints, total riser count, storey-rise agreement and landing dimensions.
- Added 2D straight-flight stair placement between storeys, with derived riser count/height, editable width/headroom, deletion and live 3D synchronization.
- Added regression tests for add/update/remove, undo/redo, deep cloning and invalid level/rise/run/landing inputs.
- Multi-flight/landing authoring UI, statutory stair-headroom verification, browser/touch acceptance and jurisdictional compliance remain outstanding; finite stair/rail collision and exact polygonal slab openings are implemented. See `docs/STAIR_EDITING.md`.


## Angular wall dimension editing (2026-11-10)

- Added deterministic helpers to measure a wall direction angle and rotate its endpoint around the fixed start while preserving exact wall length.
- Added a selected-wall direction-angle inspector control in degrees; accepted edits use the canonical wall-update command and shared undo/redo history.
- Added regression tests for cardinal directions, rotated segment length preservation, zero-length rejection and non-finite input.
- Persistent dimension annotation objects, multi-wall constraint solving/conflict diagnostics and browser/device acceptance remain outstanding. See `docs/DIMENSION_DRIVEN_EDITING.md`.


## Orthogonal wall constraint milestone

- Added explicit horizontal and vertical constraint actions to the selected-wall inspector.
- The deterministic operation holds the wall start point fixed and preserves the current centreline length while aligning the end point to the chosen axis.
- Axis direction is deterministic: the dominant original component selects the sign; equal components resolve consistently.
- Pure geometry tests cover both axes, length preservation, fixed anchors, degenerate geometry and non-finite inputs.
- These are applied geometric edits, not persistent constraint entities. They do not propagate changes to connected walls, solve multi-wall networks, preserve room topology automatically, or resolve conflicting constraints. A general parametric solver and browser/touch acceptance remain outstanding.
- The feature is still a design-editing aid; it does not establish structural or code compliance.


## Intermediate stair landing authoring

- Added a deterministic helper to split the longest eligible flight at a riser boundary, preserving its run-per-riser ratio, total riser count and total rise.
- The selected-stair inspector now exposes **Add intermediate landing** and reports flight/landing counts. The edit is committed through the existing validated stair update command, so shared undo/redo remains available.
- Landing elevation uses the lower storey's absolute elevation plus the cumulative rise of preceding flights and the split flight segment.
- Regression tests cover flight continuity, riser/rise preservation, landing datum, immutability and insufficient-riser rejection.
- Scope is intentionally limited to collinear splits. User-positioned turns, switchbacks, winders, rotated floor openings, full stair collision and browser/touch acceptance remain outstanding.


## Browser-local project persistence

- Added a versioned JSON envelope (schemaVersion 1) for the canonical building model, with defensive validation of storeys, wall geometry, hosted-opening references, stair references and required collections before restoration.
- The app restores a valid saved project on startup and autosaves validated edits, undo and redo to browser local storage.
- Corrupt or unsupported saved data is not silently overwritten; the app falls back to the demo model and surfaces a restore warning. Storage quota/security failures are surfaced as local-save-unavailable status.
- Automated tests cover round-trip encoding, restore/save, unsupported versions, malformed JSON, duplicate storeys, degenerate walls, missing host references and storage failures.
- This is device/browser-local persistence only. It does not provide cloud sync, collaboration, multi-project management, schema migration beyond version 1, or persistence of undo/redo history.

## Stair flight topology validation

- Added deterministic command-layer validation requiring an intermediate landing between every consecutive flight pair, indexed by cumulative risers.
- Validates that both adjacent flight endpoints reach the landing footprint, and rejects duplicate, orphaned, endpoint-indexed or disconnected landings.
- Regression tests cover missing, displaced and duplicate landings. This does not certify stair usability, structural adequacy, headroom, guards, handrails or local code compliance.

## Quarter-turn stair flight editing

- Added left/right 90-degree outgoing-flight rotation at an authored intermediate landing, preserving the landing centre, flight length, riser count and total rise.
- Added inspector actions for each intermediate landing; edits commit through canonical stair update commands and therefore participate in undo/redo and local autosave.
- Recomputed a conservative axis-aligned opening envelope to include rotated flight/landing footprints. Exact polygonal slab openings, route fit, full 3D collision/headroom, structural checks and browser/device acceptance remain open.

## Stair opening envelope validation

- Canonical stair add/update validation checks each flight's width-expanded footprint and each intermediate landing rectangle against the declared upper-storey opening bounds.
- Clipped/missing slab openings are rejected before committing an edit; regression coverage added.
- Exact polygonal slab subtraction and horizontal ceiling collision are implemented; structural slab design, statutory overhead/headroom checks and professional code review remain unimplemented.
- Widening a stair through canonical edit commands expands the conservative opening envelope to retain containment; manually shrinking an opening remains subject to strict validation.

- Added deterministic preliminary per-wall quantity takeoff: centreline-prism gross volume, hosted door/window void deductions, stable wall rows and aggregate cubic-metre totals. It explicitly reports as an estimating aid; junction overlap, finishes, waste, lintels, reinforcement and certified BOQ rules are not covered.

- Extended preliminary wall takeoff with gross/opening/net one-face finish areas and both-face net area. Hosted openings that overlap in both wall-baseline and vertical intervals are rejected to prevent double-counted void deductions.


## Deterministic room area schedule (2026-11-10)

- Added a renderer-independent schedule from authored canonical RoomSpace polygons, supporting legacy single boundaries, multiple disjoint regions and courtyard holes.
- Reports net room floor area (outer rings minus holes), total boundary perimeter (including hole boundaries), region/hole counts, stable room rows and per-storey totals in metric units.
- Rejects duplicate/empty room IDs, missing storey references, missing boundaries, malformed/non-finite/degenerate rings and non-positive net room area.
- The schedule does not infer rooms from walls, validate polygon intersections/containment independently of canonical authoring, account for wall finish offsets or establish statutory floor-area definitions. It is a geometric schedule, not a certified area statement.


## Room area schedule CSV export (2026-11-10)

- Added stable CSV serialization for geometric room-area schedules, including room IDs/names, storey IDs, region/hole counts, net area, perimeter, totals and an explicit area-basis disclosure.
- CSV fields containing commas, quotes or line breaks are escaped according to CSV quoting rules; numeric values are emitted to three decimal places using locale-independent formatting.
- Connected the project toolbar export action to a browser-generated CSV download.
- This is a geometric plan-area export only, not a statutory/carpet/built-up area statement or certified quantity document.

## Deterministic structural primitive foundation (2026-11-10)

- Added renderer-neutral metric primitives for rectangular columns, straight prismatic beams and rectangular isolated/strip/raft foundation envelopes.
- Added deterministic validation for globally unique structural element IDs, known storey references, finite placements/elevations, supported foundation kinds, positive dimensions and non-degenerate beam baselines.
- Added a stable geometric quantity schedule using column width × depth × height, beam centreline length × width × depth, and foundation width × depth × thickness.
- Added regression tests for quantity totals, duplicate IDs across element kinds, missing storeys, invalid dimensions, degenerate beams, unsupported foundation kinds, source immutability and deterministic ordering.
- This is an isolated domain foundation: structural primitives are not yet part of the persisted BuildingModel, editor commands, 2D/3D rendering or project autosave. It does not define connectivity, load paths, materials, reinforcement, soil interaction, analysis, design capacity or code compliance. Quantities are geometric prism estimates, not a structural BOQ or engineering approval.

## Canonical structural model integration (2026-11-10)

- Added an optional structural model to the canonical BuildingModel, preserving compatibility with legacy projects that omit structural data.
- Added atomic structural-model set/clear commands with deep cloning, undo/redo and validation against storey references, duplicate IDs and existing architectural element IDs. Storeys referenced by structural members cannot be deleted.
- Extended version-1 browser project decoding to validate and restore structural columns, beams and foundations; legacy projects remain valid and structural data participates in autosave.
- Added 2D plan footprint overlays and 3D prism rendering for columns, beams and foundation envelopes, plus project-panel add/remove actions on the active storey.
- Added persistence and command-history regression tests.
- Placement actions currently create starter geometry at the active storey's wall-bounds centre; direct pointer placement, dimensional inspector editing, member connectivity and engineering analysis are not yet implemented. These are concept primitives and do not establish structural adequacy or code compliance.

## Structural member dimension inspector and quantity export (2026-11-10)

- Added on-blur numeric editing for column placement, width/depth/height/base elevation/rotation; beam endpoints, width/depth/base elevation; and foundation placement, width/depth/thickness/base elevation/rotation.
- All dimensional edits commit through canonical structural set commands, validation, undo/redo and browser autosave. Rejected dimensions restore the prior displayed value.
- Added stable structural quantity CSV export with per-element type/storey/geometric volume and aggregate volume, using locale-independent three-decimal metric values and CSV escaping.
- Added regression tests for CSV quoting, deterministic rows, totals and empty schedules.
- Quantities remain primitive-envelope estimates; member intersections, junction union, materials, reinforcement, excavation, waste, load paths and certified BOQ conventions are not modelled.

## Structural connectivity screening (2026-11-10)

- Added deterministic, renderer-independent diagnostics for beam endpoint contact with column footprints at compatible elevations and column footprint contact with foundation envelopes at matching base elevations.
- Uses oriented rectangular footprints, a configurable metric tolerance (default 0.02 m), stable issue ordering and explicit element references. Invalid tolerances are rejected.
- Displays the current diagnostic count and individual geometric support-gap messages in the structural inspector.
- This is a coarse geometry screen only. It does not model nodes, member end offsets, rigid joints, shear walls, load paths, support conditions, material properties, stiffness, forces, stability, soil capacity or any design-code provisions. A clean screen does not imply structural safety or adequacy; qualified engineering review remains mandatory.

## Vertical column continuity screening (2026-11-10)

- Extended structural connectivity diagnostics to recognize a lower column whose top elevation and oriented plan footprint contact an upper column base. Upper-storey columns no longer require a direct foundation envelope when a lower column provides this geometric continuity.
- A column base is now reported unsupported only when neither a foundation envelope nor a lower column footprint contacts it within the configured tolerance.
- Added regression tests for aligned multi-storey column stacks, vertical gaps and plan-offset columns.
- This remains simplified geometric contact screening; it does not establish force transfer, joint detailing, load capacity, stability, or code compliance.


## Unreleased — pointer-based structural placement

- Added plan-editor placement tools for columns, beams and isolated foundations using the existing metric plan transform and wall-segment snapping.
- Column/foundation placement commits on one click; beam placement uses two clicks and rejects degenerate baselines. All edits flow through the canonical structural command/history and local autosave path.
- Structural footprints and beam lines are selectable in the plan canvas for lightweight selection feedback.
- Browser/device acceptance, advanced grid/node snapping, drag repositioning and dedicated selected-member property binding remain outstanding.
- Placement defaults are conceptual starting dimensions and are not engineering design recommendations.


## Unreleased — structural plan interaction completion

- Completed the structural plan-tool click handlers for column/foundation placement and two-point beam placement; placement uses metric plan coordinates and wall-segment snapping and commits through `structural.set`.
- Added persistent in-editor selection state, pointer-drag repositioning with a live preview, and a basic dimension/coordinate inspector with deletion for columns, beams and foundations.
- Dragging translates whole members while preserving beam length/orientation and member dimensions; edits remain subject to canonical structural model validation, undo/redo and autosave.
- Grid intersections, endpoint/node snapping, member rotation handles, connection graph, support-condition modelling, and browser/device acceptance remain outstanding.
- All default member sizes are conceptual placeholders, not engineering design recommendations.


## Unreleased — structural topology model

- Added optional structural node records with metric plan position, storey and elevation; explicit member-end connection records with rigid, pinned or semi-rigid labels; and support records with six boolean restraint degrees of freedom.
- Validation checks globally unique topology/member IDs, dangling references, member-kind/end compatibility, same-storey attachment, plan coincidence within 0.02 m, duplicate member-end attachments, duplicate supports per node, and valid non-empty restraint sets.
- Topology records are deep-cloned through canonical structural commands and round-trip through version-1 browser-local project persistence while remaining optional for older structural projects.
- This is a topology and boundary-condition data model only. It does not calculate stiffness, force transfer, reactions, stability, member capacity or code compliance. UI authoring for topology is the next milestone.


## Unreleased — interactive structural topology authoring

- Added plan-view structural node markers and a node inspector for member-end connections and support conditions.
- Selected columns, beams and foundations can create associated endpoint/base/top/centre nodes and typed member connections; connection idealization is explicitly selected by the user.
- Node inspector allows changing connection type and adding/removing fixed, pinned or roller support presets with explicit six-DOF restraints. Deleting a member removes its connections and prunes orphaned nodes/supports; moving a connected member is blocked until connected-member propagation is supported.
- These are idealized model inputs only; no physical connection detailing or structural analysis is performed.


## Unreleased — structural materials and load-case model

- Added user-defined structural material records with category, density, elastic modulus, Poisson ratio, optional strengths and optional source/provenance text; members may reference a material ID.
- Added categorized load cases with global XYZ point-force, member distributed-force and moment vectors, plus load combinations with explicit finite non-zero case factors.
- Validation checks material property ranges, dangling material/load targets, supported load/target combinations, finite non-zero load vectors, combination references and duplicate factors.
- Definitions are deep-cloned and persisted in the legacy-compatible project envelope. No default material strengths, code factors or load values are asserted as universally valid.
- These records are inputs only; no load generation, load path, combinations per jurisdiction, stiffness analysis or design verification is implemented.


## Unreleased — structural material and load authoring UI

- Added an editor panel to create user-defined material definitions with SI density, modulus, Poisson ratio, optional strengths and source/provenance text; selected structural members can be assigned a saved material.
- Added categorized load-case creation, node point-force/moment input, member distributed-force input, and user-built load combinations with explicit factors.
- Inputs commit through canonical structural model validation, history and local autosave. Unsupported target/type combinations are rejected.
- The UI does not supply code-prescribed material grades, loads or factors and does not run analysis.


## Structural analysis engine evaluation

- Evaluated browser-oriented open-source candidates and recorded licence/provenance, current solver scope, integration blockers and independent verification gates in `docs/ANALYSIS_ENGINE_EVALUATION.md`.
- Awatif 3.4.0 (MIT) is the preferred contained frame-only linear-static prototype candidate; no solver code or results are integrated yet.
- AGPL-3.0 alternatives are not embedded pending product/legal review. Frame-only analysis cannot replace shell/foundation/soil/seismic/code design or qualified engineering review.


## Unreleased — explicit analytical section properties

- Added user-defined section records carrying SI area (m²), second moments of area Iy/Iz (m⁴), torsional constant J (m⁴) and source/provenance text.
- Columns and beams can reference a section ID; validation checks positive finite properties and rejects dangling section references.
- Section definitions are deep-cloned and persisted with existing structural data. UI now exposes section entry and assignment to selected frame members.
- Section values are not inferred from member envelope width/depth; users must enter or import authoritative section properties with local-axis orientation and source verified.


## Structural section properties and connection elevations

- Added user-authored analytical section properties (area, Iy, Iz, J) in SI units with source/provenance; columns and beams can reference these sections.
- The editor can create section records and assign them to selected columns/beams; values persist with project autosave.
- Structural connectivity validation now checks member-end elevations within 0.02 m. A column top may connect to a node on the next storey when plan position and elevation agree; this supports vertical multi-storey continuity without weakening other storey checks.
- Section data are not yet consumed by an analysis engine and remain user-supplied, unverified inputs.


## Hosted opening quantity schedule

- Added a deterministic door/window schedule from authored hosted openings, including host wall/storey, width, height, sill/head heights and rectangular opening area.
- Added stable CSV export with door/window counts, area subtotals and explicit geometric area basis.
- Schedule generation rejects duplicate IDs, missing hosts, non-finite dimensions and openings outside host wall limits.
- This is a geometric opening schedule, not a statutory door/window specification, hardware schedule, glazing specification or certified BOQ.


## Structural analysis input readiness gate (2026-11-10)

- Added renderer-independent `diagnoseStructuralAnalysisReadiness` and `isStructuralAnalysisInputReady` preflight functions for a future linear-static 3D beam/column frame adapter.
- The gate requires explicit material and SI section assignments, exactly one node connection at each frame-member end, supported rigid/pinned joint idealizations, explicit support restraints, and compatible distributed-load targets.
- It emits stable blocker/warning diagnostics, surfaces empty load cases and missing user-authored combinations, and explicitly warns that support count is not a stability proof.
- Foundations remain envelopes, not soil springs or frame elements. Semi-rigid joints are blocked because no rotational spring stiffness is currently modelled.
- This is input validation only. No stiffness matrix, solver, reactions, member forces, stability proof, design check or code compliance has been implemented. Solver integration remains gated on independent analytical benchmarks and a solver rank/mechanism check.
- Regression tests cover ready inputs, missing material/section, missing end connections, semi-rigid joints, missing supports, unsupported distributed-load targets and deterministic diagnostics.

## Remaining acceptance gates

- Run GitHub Actions on the latest PR head; no local build/test execution or CI result is claimed for the readiness-gate branch yet.
- Add a solver only after independently benchmarked 2D/3D frame cases, load mapping, local-axis conventions, release semantics, singularity/mechanism handling and result recovery are verified against hand calculations and a second trusted solver.
- Complete structural/architectural/MEP UI integration, device/browser acceptance, CAD/BIM round trips, and qualified local-code/professional review.


## Structural analysis readiness UI and stricter preflight (2026-11-10)

- Integrated the structural analysis readiness diagnostics into the materials/loading editor so users see blockers and warnings alongside authored inputs.
- The preflight now blocks an empty frame model, requires at least one support attached to a frame-connected node, and rejects nodal force/moment records that do not target explicit structural nodes.
- Empty structural models no longer receive a misleading missing-support blocker; they receive the more direct no-frame-members blocker.
- Added regression cases for empty models, disconnected supports and invalid nodal load targets. The readiness gate remains input validation only; it does not calculate structural response or certify stability.
- Latest branch head: `20119566f22a0b79563bda4eedbe2886c411e7dd`. CI/browser acceptance has not yet been confirmed.


## Deterministic 3D frame input contract (2026-11-10)

- Added `buildStructuralFrameInput`, a pure domain adapter that maps authored plan X/elevation/plan Z to global X/Y/Z metres, retaining explicit SI material, section, support and load data.
- Builds stable frame nodes/elements from explicit member-end node IDs, calculates 3D element lengths and deterministic right-handed provisional local axes, and rejects disconnected nodal loads.
- Blocks pinned joints because the model lacks per-axis rotational release semantics; blocks semi-rigid joints because rotational spring stiffness is absent.
- Added regression tests for coordinate mapping, vertical-member axes, pinned-joint rejection, non-coincident endpoints, disconnected nodal loads and deterministic ordering.
- This is a solver-input DTO only. No solver dependency, stiffness assembly, displacement/reaction/member-force output, matrix-rank/mechanism detection or code compliance is implemented. See `docs/STRUCTURAL_FRAME_INPUT_CONTRACT.md`.


- Automatic room extraction now normalizes nested bounded wall-face rings into deterministic multipolygon rooms, retaining courtyard holes and nested islands. Adjacent room faces may share a wall edge only when their interiors lie on opposite sides; point-only contacts, crossings and nested touching rings remain invalid. Explicit floor-region coverage is reported during extraction when a target exists. Authored rooms take precedence per storey, not globally, so a partially authored building still derives missing storeys.

- The plan editor's live room-coverage panel now calls the canonical per-storey room resolver: authored rooms on the active storey are preferred, and wall-topology-derived rooms are used when that storey has no authored spaces. The panel identifies the source and shows both polygon coverage issues and wall-topology diagnostics.

- Wall-volume geometry verification now includes 12 deterministic seeded layouts with independently calculated analytic base/removed/remaining volumes, vertical-band continuity, stitched-shell validation, input-order permutation invariance and translation invariance. Added L-mitre hosted-opening tests for preserved branch material, rejected overrun/tangent cuts with contextual diagnostics, and acute/obtuse miter reach bounds.


## Deterministic member self-weight load generation (2026-11-10)

- Added a pure generator that derives beam/column gravity line loads from authored material density, analytical section area and an explicit gravity magnitude (default standard gravity 9.80665 m/s²).
- Loads are global-Y downward distributed member forces in N/m, with stable per-member IDs; refreshing replaces only the reserved generated dead-load case and preserves other user load cases.
- Generation fails atomically when frame-member material/section references or model geometry are invalid; no partial load case is emitted.
- The editor exposes the gravity input and generate/refresh action. Foundations, slabs, walls, finishes, cladding, equipment and imposed actions are not included; this is a member-only self-weight helper, not a complete dead-load takeoff or code load generator.
- Regression tests cover calculations, sign/units, explicit gravity, determinism, immutability, refresh behaviour, user-case preservation and invalid/missing inputs.


## Stacked stair overlap regression (2026-11-10)

- Confirmed that the cumulative walkthrough already passes camera floor elevation into `stairProgressAt` and selects among all valid plan-overlapping stair candidates by nearest modeled elevation, with deterministic ID/progress tie-breaking.
- Added a regression fixture with two stair connections occupying identical plan coordinates across ground→first and first→attic storeys; the test proves the camera elevation selects the correct upper-storey stair while the no-elevation fallback remains deterministic.
- The test completes the verification gap from the original stacked-stair disambiguation PR. Browser/device walkthrough acceptance remains outstanding.


## Structural library management (2026-11-10)

- Material and analytical section definitions can now be edited in place from the structural panel; IDs remain stable so member references are preserved.
- Material, section and load-case deletion uses renderer-independent guards. Assigned materials/sections cannot be deleted, and load cases referenced by combinations cannot be deleted until those dependencies are resolved.
- Load cases can be renamed and recategorized without losing their authored loads. Unreferenced load cases and combinations can be removed; combinations can be deleted explicitly.
- Added pure immutable library mutation functions and regression tests for dependency protection, missing IDs and source immutability.
- Catalogue import, standards provenance validation and multi-user/shared libraries remain future work.


## Column self-weight and frame-readiness compatibility (2026-11-10)

- Corrected the structural readiness gate to accept distributed member loads on both beams and columns; previously generated column gravity loads were incorrectly blocked by a beam-only check.
- Confirmed `buildStructuralFrameInput` carries member point and distributed loads onto each frame element and added regressions proving generated column line loads and positioned point forces survive DTO mapping.
- Updated readiness regression coverage and the frame-input contract. The adapter still does not infer load transformations or run a solver.


## Competitive VR/presentation reconnaissance (2026-11-10)

- Carried the evidence-led Koodaram Builders public reconnaissance and the user-provided field demonstration observations into the active PR stack.
- The report distinguishes observed tablet/VR presentation from unverified authoring, blueprint conversion, synchronization, real-time rendering and BIM capabilities; unknowns remain explicitly marked.
- Added a clean-room black-box study plan and feature-parity checklist. No competitor source code or assets are copied.

- Hardened generated member self-weight refresh: user-authored loads in the reserved dead-load case are preserved; malformed records occupying the reserved `self-weight:` ID namespace block refresh rather than being silently replaced. Updated the editor explanation and regression tests.

- Corrected the frame-input DTO so distributed member actions remain grouped by their originating load case; load-combination IDs and authored factors are now preserved in the DTO without expansion. This avoids losing action-case identity before any solver integration.

- Ported the missing storey authoring feature from the parallel PR #55 branch into the active stack: project explorer controls now edit storey name/base elevation/floor-to-floor metadata and safely remove only empty storeys. Domain validation enforces unique elevation datums, revalidates stair connections on elevation changes, and protects floor regions plus structural members/nodes from deletion. Undo/redo tests and manual browser acceptance scenarios were added.

- Tightened storey elevation safety: datum edits are blocked while structural members/nodes are attached because their explicit elevations are not automatically propagated; metadata-only edits no longer fail due to unrelated legacy stair geometry.


## Complete-platform workstream audit (2026-11-10)

A seven-workstream implementation contract was added in `docs/COMPLETE_PLATFORM_WORKSTREAMS.md`. It defines the model, verification and acceptance gates for explicit 3D member-end releases/local axes; an independently verified frame solver; MEP/roof/ceiling/finishes/quantities; IFC/CAD; manufacturer-backed catalogues/shared versioning; storey duplication/reassignment/elevation propagation; and real browser/device acceptance.

**This is a plan and gap audit, not an implementation claim.** The current structural frame DTO still blocks pinned joints because per-axis release semantics are absent, and no solver is integrated. Current quantities are limited to existing room/opening/structural primitive schedules. MEP, multi-plane roofs, ceiling finish/service assemblies, IFC/CAD exchange, manufacturer catalogue provenance/versioning, storey duplication/bulk reassignment/coordinated elevation propagation, and actual device acceptance remain incomplete. The existing CI run on PR #89 is automated typecheck/unit/build evidence only, not browser or device acceptance.

The safe order and release gates are specified in the workstream document. Do not enable structural analysis or claim construction readiness until its independent benchmarks, stability/mechanism checks, equilibrium checks and qualified engineering review pass.


## Explicit 3D member-end releases and local-axis roll (2026-11-10)

- Added optional canonical `localAxisRollRadians` to beams and columns; the structural inspector exposes a degree-based control and persists the value through the canonical structural update path.
- Added explicit per-member-end local rotational release flags `rx/ry/rz` to structural connections. The inspector exposes separate checkboxes for beam start/end and column base/top connections when a node is attached.
- The frame-input DTO now carries both end-release triplets and rotates its deterministic right-handed local Y/Z basis by the authored local-X roll.
- Validation rejects non-finite roll values, malformed release records and pinned connections without an explicit non-empty rotational release pattern.
- Added tests for release mapping, local-axis roll and right-handedness, and malformed input.
- Still not implemented: solver integration, solver-specific Iy/Iz convention verification, translational end releases, semi-rigid rotational springs, structural analysis results or independent engineering verification. The default local-axis reference convention remains provisional.


## Closed-form frame benchmark oracles (2026-11-10)

- Added pure SI closed-form reference functions for axial bar tension, cantilever tip point load, cantilever full-span UDL, simply supported full-span UDL, simply supported midspan point load and fixed-fixed full-span UDL.
- Added unit tests for expected displacements, rotations, reactions and moments, plus rejection of non-positive/non-finite inputs.
- Rechecked upstream Awatif 3.4.0 package metadata and MIT licence; selected it as the primary integration candidate behind a replaceable adapter, pending exact commit pinning and input/output compatibility work.
- Identified OpenSees' published licence restrictions: do not embed or redistribute it in a commercial product without a separate licence/legal approval. Independent benchmark comparison remains a release gate.
- These oracles do not run a solver and do not independently verify any product solver results.


## Coordinated storey elevation propagation (2026-11-10)

- Replaced the blanket structural-reference lock with an atomic elevation-propagation transaction.
- Structural nodes assigned to the edited storey move by the datum delta; beams and foundations assigned to the storey move their base elevations.
- Columns move their base elevation and recompute height against an attached top node, preserving an upper-storey node when only the lower datum moves.
- Rejects non-positive/inverted column heights and any resulting invalid structural connectivity; connected stairs are revalidated before commit.
- The inverse command stores the exact prior structural snapshot so undo restores exact model values; added undo/redo and failure-atomicity regression coverage.
- The project explorer now allows elevation edits and explains propagation/rejection behavior.
- Storey duplication, bulk reassignment and architectural wall/MEP propagation remain outstanding.


## Atomic bulk storey reassignment (2026-11-10)

- Added the `level.reassign` domain command for explicit batches of walls, rooms, structural members and structural nodes.
- Requires every selected ID to exist on the declared source storey and requires distinct existing source/target storeys.
- Applies the source-to-target elevation delta to selected structural nodes/members; recomputes affected connected column heights and validates the resulting frame topology before committing.
- Partial structural moves that leave connected beam/member endpoints on the wrong storey or elevation are rejected atomically.
- Added undo/redo and invalid-topology regression coverage.
- This is currently a domain command; project-explorer bulk selection/preview UI, storey duplication and stair reassignment remain outstanding.


## Storey duplication milestone (2026-11-10)

Implemented in the active stack: atomic architectural storey duplication copies floor regions, walls, rooms, hosted openings and wall constraints with collision-checked IDs, project-explorer action, undo/redo and regression tests. Duplication is blocked when structural members/nodes exist on the source storey. Stairs, MEP, roof/finish assemblies, furniture and quantities are not copied; parametric ceilings are copied with remapped IDs. Structural topology duplication and bulk reassignment UI remain open.


## CAD exchange milestone (2026-11-10)

Implemented deterministic one-way 2D metric DXF export: AC1015, metre units, per-storey wall centreline and opening marker layers, room/floor polylines, provenance comments, precision/tolerance validation, toolbar export and unit tests. Not implemented: general DXF interoperability, IFC, BIM property mapping, structural/MEP/3D assembly exchange or receiving-CAD application acceptance.


## Structural pre-analysis diagnostics (2026-11-10)

- Added `assessGlobalRigidBodyRestraints`: constructs the six global rigid-body restraint equations from support DOFs and node coordinates, then reports numerical constraint rank and remaining global rigid-body modes.
- Added `calculateNodalActionResultant`: computes authored nodal force and moment resultants in global SI coordinates, including `r × F`, with independent force/moment tolerances.
- Unsupported distributed member loads and unresolved nodal references are reported explicitly and prevent a complete zero-resultant result; no reactions or member actions are inferred.
- Added deterministic tests for rank-6 fixed support, rank deficiency, support-position effects, dangling supports, equal/opposite nodal forces, resultant couples, applied moments and incomplete inputs.
- Scope is deliberately limited: the rank screen does not detect internal mechanisms or stiffness singularity, and nodal bookkeeping does not calculate reactions/member forces. Solver integration and independent solver verification remain outstanding.


## CAD exchange follow-up (2026-11-10)

- Added a strict metric AC1015 DXF subset importer for LINE and LWPOLYLINE entities, explicit metre-unit enforcement, layer/closure preservation, provenance extraction, fail-closed unsupported-entity handling and tolerance-based geometry comparison.
- Added exporter/importer regression fixtures for units, malformed streams, unsupported entities, degenerate lines and coordinate drift.
- This is not a general DXF reader: stable element identity, Z/elevation, semantic BIM relationships, structural/MEP exchange and third-party CAD acceptance remain open.


## Experimental linear-static 3D frame solver (2026-11-10)

- Added `solveLinearStaticFrame` with deterministic node/member/support/load ordering; explicit six-DOF nodes and member-end topology; SI material/section requirements; 3D Euler-Bernoulli axial/torsion/biaxial bending stiffness; deterministic local axes and roll; rotational release condensation; nodal actions, positioned member point forces and linearly varying member line loads over full or partial spans.
- Added scaled partial-pivot reduced-system solving with explicit singular/mechanism failure, support reaction recovery, local member-end actions, free-DOF residual checks and global force/moment resultant checks.
- Added closed-form regression fixtures for axial bar, cantilever point force, cantilever uniform load, simply supported central point load, vertical column axial shortening, local-axis roll and released bending/torsion behavior.
- Candidate review: Awatif 3.4.0 source is MIT and browser-oriented, but the npm package surfaced is 3.2.0 and its release mapping is narrower than this model's six rotational release flags. PORTICO core is AGPL-3.0; OpenSeesJS is a Node native addon. No third-party solver dependency was added.
- This is an experimental in-repository solver, not an independently verified production solver. Dense limit is 360 DOFs by default; the pivot metric is not a condition number. P-Delta, buckling, dynamics, shells, semi-rigid joints, springs, foundations, load combinations, nonlinear/code design and professional review remain outstanding.


## Frame solver CI verification snapshot (2026-11-10)

- GitHub Actions run 42825438436 passed: npm install, npm audit with zero reported vulnerabilities, TypeScript typecheck, 44 test files / 334 tests, and production build.
- Vite transformed 2,178 modules and completed successfully; it emitted an advisory that the minified JavaScript bundle exceeds 500 kB.
- The CI result verifies the implementation compiles and its regression suite passes. It does not replace independent cross-solver validation, benchmark accreditation or qualified structural-engineer review.


## Follow-on frame conditioning diagnostics (2026-11-10)

- Replaced the bounded Hager inverse-norm iteration with a computed inverse 1-norm using every column from one LU factorization of the diagonally equilibrated reduced stiffness matrix.
- Added known-spectrum 2x2 tests with exact condition numbers 3 and 19, plus malformed and singular matrix tests. The result remains a floating-point diagnostic, not a stability certificate.


## Structural solver increment — partial-span distributed loads (2026-11-10)

- Added optional `startRatio` / `endRatio` to member distributed loads, defaulting to the full member. Ratios are measured from the member start and validated in [0, 1] with strictly positive span.
- Replaced the closed-form full-span-only equivalent load vector with two-point Gauss-Legendre integration of local axial and cubic Hermite bending interpolation. This integrates constant-intensity partial-span load vectors exactly in exact arithmetic.
- Added a cantilever partial-span transverse-load analytical deflection benchmark, reaction/equilibrium checks and invalid-interval rejection test.
- Variable/trapezoidal and thermal loads, independent second-solver comparison, larger sparse systems, second-order/buckling/dynamic analysis and professional engineering approval remain outstanding.


## Member point-force solver increment (2026-11-10)

- Added explicit `positionRatio` to member point-force records, measured from member start and constrained to [0, 1]. Global point-force components are in newtons.
- Added consistent local axial and cubic Hermite transverse point-load vectors; member point forces share the distributed-load release condensation, transformation, reaction recovery and equilibrium-check path.
- Added fail-closed validation for missing/out-of-range point positions, conflicting interval metadata, distributed loads targeted at nodes and unsupported member moments.
- Added member point-force selection and normalized-position entry to the Structural Data panel; manual browser/device interaction acceptance remains outstanding.
- Added an analytical cantilever interior point-force tip-deflection benchmark with support-reaction and global-equilibrium assertions, plus invalid-position tests.
- This does not independently verify the solver against a second engine or add variable loads, member couples, load combinations, P-Delta, buckling, dynamics or code design.


## Linearly varying member distributed-load increment (2026-11-10)

- Added optional `endComponents` to member distributed-force records. `components` is the intensity at the loaded interval start; `endComponents` is the intensity at its end, both in global XYZ N/m. Omitted end intensity means constant load.
- Replaced two-point with three-point Gauss-Legendre integration for member distributed loads; this exactly integrates the degree-four product of linear load intensity and cubic Euler-Bernoulli interpolation for a linear intensity profile over a partial interval.
- Added finite endpoint-intensity validation and preservation through the canonical model and frame-input DTO.
- Added Structural Data panel controls for optional end intensity and an analytical cantilever variable-load deflection/reaction/equilibrium benchmark.
- Higher-order load profiles, thermal actions, member-applied couples, independent solver comparison and professional review remain outstanding.


## Authored load combinations for the experimental frame solver (2026-11-10)

- Added explicit load-case or load-combination selection to `solveLinearStaticFrame`; legacy string load-case calls remain compatible.
- Applies stored factors deterministically to nodal forces/moments, positioned member point forces and linearly varying distributed member-load start/end intensities.
- Solver results now identify the exact selection and sorted factors; combinations do not masquerade as a single load case.
- Added closed-form cantilever superposition checks across all three load channels, reaction/global-equilibrium assertions, stable ordering, negative-factor support, unknown-combination handling and overflow rejection.
- This is first-order linear superposition only. No IS/jurisdiction-specific factors, design combinations, envelopes or code compliance are inferred. The UI run/selection workflow is not yet connected.
- Independent second-solver validation, truss/space-frame benchmark coverage, internal-mechanism classification beyond reduced-system singularity, per-node member-action equilibrium and qualified structural-engineer review remain release gates.


## Load-combination solver CI verification (2026-11-10)

- GitHub Actions PR run 42836585563 passed on commit 3df4b75f61d03492b5e0bb1efe3487ed1af9c956: dependency installation, npm audit with zero vulnerabilities, TypeScript typecheck, 44 test files / 345 tests and production build.
- Vite transformed 2,178 modules and completed in 8.54 s. The existing JavaScript chunk advisory remains (1,595.26 kB minified / 464.86 kB gzip); build succeeded. A non-fatal Node.js 20 deprecation warning was emitted for checkout/setup-node actions.
- Automated checks do not constitute independent solver validation or structural-engineering approval.


## Structural analysis inspector integration (2026-11-10)

- Connected the experimental 3D linear-static frame solver to the Structural inspector through an explicit selector for existing authored load cases and load combinations.
- Added an explicit run action and displays for node/member result counts, free DOFs, equilibrated condition estimate, global equilibrium residuals, support reactions, local member-end actions and applied combination factors.
- UI selection key mapping is isolated in `src/domain/linear-frame-analysis-selection.ts` and covered for load-case IDs, combination IDs, punctuation and invalid/empty values.
- Solver errors are displayed as errors and do not produce results. Results clear when structural model data or selection changes.
- The panel discloses SI units and the experimental first-order linear-elastic boundary; it does not claim stability, safety, code compliance or design adequacy.
- Load authoring and editing, supports/nodes/connections/material/section authoring, browser/device acceptance and independent cross-solver verification remain open.

## Deterministic analysis-result CSV export (2026-11-10)

- The inspector can export the currently displayed solver result as a UTF-8 CSV snapshot. The export records analysis kind/ID, exact applied load factors, SI units, experimental stability label, equilibrium status/residual magnitudes, free DOF count and numerical conditioning metrics.
- Node records include translational displacement (m), rotation (rad), support reaction force (N) and moment (N·m). Member records include local start/end actions (N, N·m) and the three local-axis basis vectors.
- Node and member rows are sorted by stable element ID. Numeric values use deterministic JavaScript number serialization; non-finite values reject export rather than becoming blanks. Text cells are quoted and spreadsheet formula-leading model identifiers are neutralized.
- Export is a snapshot of the exact solver result, not a design report, code check or safety certificate. It carries the same experimental/non-certified limitation as the in-app analysis.
- Previous results are invalidated when either structural model data or storey definitions change. Browser/device download behavior has not yet been acceptance-tested.


### Structural analysis CSV audit completeness (2026-11-10)

- [x] Include solver engine/status, condition-estimate method, conditioning warning, pivot interpretation, limitation statements, free-DOF residual maxima and component-wise global force/moment residuals in every CSV record.
- [x] Keep metadata, node and member records at a fixed schema width; retain stable ordering, finite-number enforcement and spreadsheet formula neutralization.
- [ ] Execute the new CSV regression suite in CI and complete browser download/accessibility acceptance.
- [ ] Independently cross-validate structural response against a second solver and accredited benchmark cases; the exported audit metadata is not a validation certificate.


## Structural reference benchmark verification update (2026-11-11)

- Added solver-level regression comparisons for simply supported and fixed-fixed full-span uniform-load beams against separately implemented closed-form oracle functions and public reference equations.
- Verified vertical support reactions, simply-supported zero end moments, fixed-end moment magnitudes, a statics-derived simply-supported midspan moment, zero-free-DOF fixed-fixed handling and global equilibrium.
- Recorded exact fixture inputs, sign conventions, assumptions, source provenance and comparison tolerances in `docs/STRUCTURAL_REFERENCE_BENCHMARKS.md`.
- This is analytical reference verification for two beam cases only. Independent second-solver comparison, portal/multi-storey frame reference fixtures, browser/device acceptance and qualified structural-engineer review remain outstanding.


## CI verification (2026-11-11)

GitHub Actions run [42955820855](https://github.com/codeforgeacademy28/spatial-home-studio/actions/runs/42955820855) passed on commit `d33d665223decfc6e56e5281c5994c3bbc5de44d`:

- Dependency installation and npm audit: **0 vulnerabilities**; high/critical gate passed.
- TypeScript typecheck: passed.
- Unit tests: **46 test files / 355 tests passed**.
- Production build: passed; 2,181 modules transformed in 7.83 s.
- Existing non-blocking bundle advisory remains: JavaScript output 1,624.61 kB minified / 474.38 kB gzip, above the configured 500 kB chunk warning threshold.
- A non-fatal Node.js `punycode` deprecation warning was emitted during CI cleanup.

These checks verify the automated software regression suite, not independent cross-solver validity, structural adequacy or professional approval. Browser/device acceptance remains outstanding.


## Structural midspan point-load verification increment (2026-11-11)

- [x] Added a two-element simply supported beam regression fixture with a centre-node point load.
- [x] Compare both support reactions, centre-node displacement and both adjacent member-end moment magnitudes against the independent closed-form oracle.
- [x] Check vertical reaction sum against applied load and require the solver's global equilibrium flag.
- [x] Re-reviewed Awatif, PyNiteFEA, Frame3DD and OpenSees against current primary-source package/source/license/runtime evidence; no third-party solver dependency was added.
- [ ] Build and verify a reproducible Awatif 3.4.0 source/WASM distribution or select another legally approved browser-capable runtime engine.
- [ ] Implement and test the external adapter's complete SI/DOF/support/release/member-load/result mapping; no external adapter is enabled.
- [ ] Compare identical portal/multi-storey, rotated-member, released-member and mixed-support models against a separately executed reference solver.


## CI verification for the midspan point-load increment (2026-11-11)

GitHub Actions run [43032369065](https://github.com/codeforgeacademy28/spatial-home-studio/actions/runs/43032369065) completed successfully on commit `8e6270009c7566c78e67b68270988203732e737c`:

- Dependency installation completed; npm audit reported **0 vulnerabilities**, and the high/critical vulnerability gate passed.
- TypeScript typecheck passed.
- Vitest: **46 test files / 356 tests passed** (including the new two-element midspan point-load reference test).
- Production build passed; 2,181 modules transformed in 5.96 s.
- Existing non-blocking bundle advisory remains: JavaScript output 1,624.61 kB minified / 474.38 kB gzip, above the configured 500 kB warning threshold.
- Non-fatal warnings remain for Node.js `punycode` deprecation and GitHub Actions actions/checkout@v4 and setup-node@v4 targeting Node.js 20 while the runner forces Node.js 24.

This run verifies the code at commit `8e6270009c7566c78e67b68270988203732e737c`; it does not establish independent cross-solver validation, structural adequacy or safety. The subsequent documentation-only updates are checked by the current PR run separately.


## Room coverage region-collection validation (2026-11-12)

- Target floor regions and each room's multi-region geometry are now checked for positive-area overlap before coverage arithmetic. The union result is no longer allowed to hide duplicate/overlapping polygons or double-count target area.
- Edge-adjacent regions and an island strictly inside a parent region's hole remain valid; regression tests cover both cases.
- Added regression cases for overlapping target regions, overlapping regions within one room, valid nested islands and adjacent target partitions.
- Existing `polyclip-ts` is reused; no dependency changes.
- GitHub Actions PR run [43151504866](https://github.com/codeforgeacademy28/spatial-home-studio/actions/runs/43151504866) passed on commit `474c9887f3f66f07b7b1914535fd532b83f64f52`: dependency installation, audit-summary step, high/critical vulnerability gate, TypeScript typecheck, unit tests and production build all completed successfully. The run metadata did not expose the npm audit vulnerability totals or Vitest test count, so neither is asserted here.
- Browser/device acceptance and the broader joined-wall/room coverage acceptance checklist remain outstanding.


## Finite-height joined wall-solid collision (2026-11-13)

- Added a validated collision snapshot built from the opening-aware wall-volume layers. It checks region/solid count and metadata, face-count consistency, ordered contiguous vertical bands, volume totals and the stitched external boundary shell before publishing a reusable copied/frozen snapshot.
- Added `queryWallSolidCylinderCollision` for a finite-height vertical circular cylinder translated linearly through the actual joined wall regions. The body path is clipped to each layer's exact vertical-overlap parameter interval before continuous swept-disc testing.
- Added regression coverage for joined-cross tunnelling, elevated wall filtering, vertical movement, hosted-door clearance, jamb clearance, window sill blocking, courtyard-hole clearance, malformed solid metadata, layer ordering, invalid body inputs and input-order determinism.
- The walkthrough controller now integrates the finite-height cylinder query continuously per movement substep and checks every storey whose wall bands can overlap the body. The controller receives the active project snapshot and uses it for both room resolution and collision. Rounded capsule end-caps and non-planar overhead-solid collision remain outstanding; horizontal slabs/ceilings, stair solids and rails have since received separate finite-solid collision adapters.
- No new runtime or development dependency was added. Browser/device acceptance remains outstanding.
- GitHub Actions run [43361139461](https://github.com/codeforgeacademy28/spatial-home-studio/actions/runs/43361139461) passed on code-bearing commit `1833713cc894b07be3424fa686bde89ccc9a7017`: dependency installation, npm audit (**0 vulnerabilities**), high/critical vulnerability gate, TypeScript typecheck, Vitest (**47 test files / 370 tests passed**) and production build (**2,181 modules**, 5.93 s).
- Existing non-blocking build warning remains: JavaScript bundle **1,624.93 kB minified / 474.45 kB gzip**, above the 500 kB chunk warning threshold. Non-fatal Node.js `punycode` deprecation and GitHub Actions Node.js 20-to-24 migration warnings remain.


## Unreleased — finite-height walkthrough controller integration (2026-11-13)

- Replaced eye-elevation-only 2D collision filtering with finite-height vertical-cylinder sweeps against the validated wall-solid collision model.
- Check all storeys with walls on every body sweep so stair transitions and vertical movement cannot pass through an adjacent storey's wall band.
- Keep bounded stair-following substeps, but test each substep continuously in plan and elevation; preserve deterministic axis sliding.
- Pass the active editable `BuildingModel` into `WalkthroughControls`; derive room spaces, spawn and collision from the same snapshot rather than a module-level demo constant. Normalize a stale starting camera Y to the selected floor/stair datum before movement sweeps.
- Keep the precomputed closed-shell preview demo-only; restored/edited projects render their own active wall elements rather than stale demo shell faces.
- Cache validated collision models by immutable building object identity and storey; add regression tests for raised door sills, vertical tunnelling, adjacent-storey walls and snapshot-replacement cache invalidation.
- No new dependency. Rounded capsule ends, non-planar overhead-solid collision and browser/device acceptance remain open; horizontal slab/ceiling and stair/handrail collision have since been added.

- The controller's start pose is normalized to its active floor/stair elevation before collision sweeps; an arbitrary stale camera Y is not treated as a physical vertical teleport.
- Walkthrough rendering no longer reuses the starter demo's precomputed closed-shell faces for restored or edited project snapshots.

- Final PR-head CI verification: GitHub Actions run [#43362874988](https://github.com/codeforgeacademy28/spatial-home-studio/actions/runs/43362874988) on commit `19e542f7891d9f20395880b89ad855084a941094` passed dependency installation, `npm audit` (0 vulnerabilities across info/low/moderate/high/critical), the high/critical gate, TypeScript typecheck, all 47 Vitest files / 374 tests, and the production build (8.73 s).
- The first implementation attempt failed one existing stale-camera-Y regression because the new continuous sweep correctly rejected an unrealistic vertical teleport through an upper-storey wall. The controller now normalizes its starting pose to the active floor/stair datum before movement; the final PR-head CI above passed.
- Remaining non-blocking CI warnings: production bundle chunk exceeds the 500 kB warning threshold; Node.js `punycode` deprecation; GitHub Actions `checkout@v4`/`setup-node@v4` Node.js 20 deprecation warning. Browser/device acceptance and performance profiling have not run.


## Parametric storey slab thickness (2026-11-13)

- Added optional `Level.slabThickness` in metres; the top face follows the storey elevation and the extrusion extends downward. Legacy projects retain the 0.18 m display default.
- Added a storey-properties field; edits use `level.update`, immutable history and exact inverse restoration. Storey duplication copies an explicitly authored thickness.
- `FloorSlab` now uses the per-storey thickness while preserving explicit floor-region islands, courtyard holes and stair-opening voids.
- Project persistence validates the optional value and continues to round-trip legacy schema-version-1 projects without it.
- Regression tests cover positive-value validation, undo/redo, legacy default preservation and persisted invalid values.
- This does not establish structural adequacy or code compliance. Independent slab objects, local zones, reinforcement, support/edge conditions, dead-load transfer and engineering review remain open. Code-bearing verification and final documentation-only PR-head verification are recorded below.

- Final code-bearing PR CI: GitHub Actions run [#43363876443](https://github.com/codeforgeacademy28/spatial-home-studio/actions/runs/43363876443) passed dependency installation, `npm audit` with 0 vulnerabilities at every severity, the high/critical gate, TypeScript typecheck, 47 Vitest files / 378 tests, and production build (7.61 s).
- Non-blocking warnings remain: the production JavaScript chunk is 1,630.56 kB minified (476.01 kB gzip), above the 500 kB warning threshold; Node.js `punycode` deprecation; GitHub Actions Node.js 20 deprecation for current checkout/setup-node wrappers.
- Browser/device acceptance and structural slab engineering validation have not run; the thickness field is a display geometry parameter only.

- Final documentation-only PR-head verification: GitHub Actions push run [#43364128520](https://github.com/codeforgeacademy28/spatial-home-studio/actions/runs/43364128520) and PR run [#43364134404](https://github.com/codeforgeacademy28/spatial-home-studio/actions/runs/43364134404) both passed on final head `5e6ce9bf894439b923e147c608951c6ce343a62d`.

## Parametric single-plane roof authoring (2026-11-13)

- Added optional `BuildingModel.roofs` storey-attached parametric roof planes with explicit multipolygon footprints, holes, plan origin, storey-relative height, X/Z rise gradients and positive normal thickness.
- Added deterministic plane evaluation and true normal-offset geometry helpers; the 3D renderer derives an extruded mesh while retaining disconnected regions and courtyard holes.
- Added immutable roof add/update/remove commands, deep-cloned history, project persistence validation, cross-element ID checks, storey deletion guards and roof-aware storey duplication/undo.
- Added project-explorer roof authoring and dimensional inspector controls. Footprints copy explicit floor regions or use a documented wall-envelope fallback.
- Regression coverage includes plane gradients, normal thickness, flat roofs, malformed parameters/rings, positive-area overlapping-region rejection, persistence, legacy projects, command undo/redo and storey duplication.
- No dependency added. This is single-plane architectural display geometry only; pointer-based footprint editing, gable/hip/multi-plane roofs, openings, ceiling/drainage/finish assemblies, multi-plane roof collision, structural framing/load transfer, wind/snow/waterproofing design and qualified code review remain open. Browser/device acceptance has not run.
- Code-bearing verification: GitHub Actions run [#43366660330](https://github.com/codeforgeacademy28/spatial-home-studio/actions/runs/43366660330) on commit `ce7c767860496fbb8e7104f65f2596415da831a1` passed dependency audit (0 vulnerabilities), TypeScript typecheck, 48 test files / 389 tests and production build. Build output: 1,641.14 kB minified JavaScript (478.36 kB gzip); the existing >500 kB chunk warning remains. No browser/device acceptance was run.



## Horizontal floor-slab collision (2026-11-14)

- Added `buildFloorSlabCollisionModel` using explicit storey floor regions or the same deterministic wall-endpoint envelope used by the 3D slab renderer.
- Boolean-unioned adjacent regions, rejected positive-area overlap, preserved holes/multiple regions, and subtracted destination-storey stair opening rectangles only after proving full containment and non-overlap.
- Extruded the resulting regions through the existing closed-solid validator; the collision model records solid count, face count and volume.
- Added continuous finite-height vertical-cylinder sweeps against horizontal slab prisms. Strict vertical overlap permits exact top/underside contact while blocking penetration and vertical tunnelling.
- Integrated slab checks across every storey and added immutable-snapshot cache invalidation. Invalid floor/stair-opening topology fails closed.
- Updated the 3D floor renderer to consume the same validated boolean-subtracted regions as collision, and to display a visible invalid-slab diagnostic instead of rendering a permissive fallback.
- Added regression coverage for courtyard holes, multiple/disjoint regions, shared-edge union, positive-area overlap rejection, opening containment/overlap, top/underside contact, vertical tunnelling, stairwell passage, degenerate single/collinear wall fallback and cache invalidation.
- No new dependency. Multi-plane roof/ceiling assemblies, non-planar overhead and rounded capsule collision plus browser/device acceptance remain outstanding. This is not a structural slab design or code-compliance check.


## Sloped roof solid collision (2026-11-15)

- Added roof ring/hole and multi-region validation, polygon-with-holes triangulation, triangle-area conservation and normal-thickness prism generation.
- Added continuous GJK support-mapping collision between the swept vertical-cylinder body and each convex triangular roof prism; broad-phase AABBs only reject impossible pairs.
- Integrated roof collision for every authored roof/storey. Geometry is cached by immutable building snapshot; invalid roof geometry fails closed.
- Made walkthrough roof meshes translucent so overhead collision solids remain visible.
- Added regressions for courtyard holes, disjoint regions, overlap rejection, horizontal/vertical tunnelling, sloped normal-thickness geometry, exact contact, measurable penetration and cache invalidation. The GJK contact margin is applied once; its smaller scale-aware numerical tolerance operates in a prism-centred local frame.
- Reuses existing Three.js r179 MIT-licensed ShapeUtils/Earcut; no dependency or copied source added.
- Horizontal ceiling solids, single-plane roof collision and stair/rail solids are implemented; multi-plane roofs, roof openings, rounded capsule end-caps and browser/device acceptance remain outstanding. No structural, waterproofing or code compliance is claimed.


## Stair tread, landing and flight-guard collision (2026-11-15)

The initial PR-head CI run exposed that flight-side rails and endpoint posts continued through the switchback landing and blocked horizontal transfer. Rails are now clipped against canonical landing rectangles and posts within those rectangles are omitted. The slab-opening regression fixture now uses a consistent 3.2 m plan run for 16 × 0.2 m treads; its former 1.0 m run was correctly rejected before the slab-opening assertion could execute. The follow-up run confirmed the switchback gap and all walkthrough tests; the remaining failure was a stale pre-clipping guard-count expectation (40), updated to the deterministic segmented model count (26).

- Added a shared convex support-mapping GJK core for swept finite-height vertical cylinders against polyhedra, oriented boxes and analytic finite circular cylinders; the roof collision adapter now uses the same core.
- Added deterministic stair solids for oriented treads/risers, intermediate and end landings, two flight-side handrails and vertical posts. Stair model inputs are validated and invalid geometry fails closed.
- Integrated stair collision across every authored stair and cached it by immutable building snapshot. On an active validated stair path, walkable tread/riser/landing solids are treated as support surfaces while rails/posts remain blocking; outside that path all stair solids block.
- Shared the complete clipped flight-guard segment descriptors (rail endpoints, post endpoints, radii and stable IDs) between the 3D renderer and collision builder; corrected diagonal riser placement to offset in both X and Z.
- Added deterministic perimeter guard rails and posts around lower, intermediate and upper landing footprints; lower/upper landing edge segments are clipped against the convex floor-side corridor of their connected end flight, extended through the end-landing footprint; intermediate landing edge segments are clipped only at actual flight-corridor intersections. Renderer and collision consume the same guard-segment descriptors.
- Added regression tests for exact box contact/penetration, continuous sweeps, analytic cylinder guards, large-coordinate translation, stair solid counts, active-path support, flight and landing rail/post collision, a guarded landing-edge sweep, a clear switchback-landing transfer gap and walkthrough flight/escape behavior.
- No new dependencies. Exact polygonal stairwell openings and horizontal ceiling/overhead solids are implemented; rounded capsule end-caps and browser/device acceptance remain outstanding. Landing guard geometry is not a code-compliance check. This is not a stair, guard, egress, accessibility or code-compliance certification.
- Final code-bearing PR-head CI run #43679891215 on `2e2b8aed33ef8c6650cd414d2bddada9fc2cc1ff`: dependency install, npm audit (0 vulnerabilities), high/critical gate, TypeScript typecheck, 425 tests across 52 files and production build all passed. Build transformed 2,187 modules in 8.78 s; JS output was 1,666.09 kB minified / 485.87 kB gzip. Non-blocking warnings: >500 kB chunk advisory, Node.js `punycode` deprecation and GitHub Actions Node.js 20 wrapper migration notice.
- Final PR-head CI run #43679343290 on `38b4dde9a67a31d15aed999b56e969fd5e1d899a`: dependency install, npm audit (0 vulnerabilities), high/critical gate, TypeScript typecheck, 424 tests across 52 files and production build all passed. Build transformed 2,187 modules in 8.12 s; JS output was 1,663.21 kB minified / 484.78 kB gzip. Non-blocking warnings: >500 kB chunk advisory, Node.js `punycode` deprecation and GitHub Actions Node.js 20 wrapper migration notice.


## Exact polygonal stairwell openings (2026-11-15)

- Replaced rectangular stairwell slab subtraction with a deterministic union of oriented flight-corridor polygons and the lower/intermediate/upper landing footprints shared with stair geometry.
- Kept legacy openingBounds as a validation envelope, preserving existing project data without a schema migration.
- Validate generated footprints against the envelope and destination floor domain; reject positive-area overlap between separate stair openings.
- Added a diagonal-flight regression proving unused corners inside the old bounding rectangle remain solid and block the finite-height walkthrough body.
- No new dependency; existing polyclip-ts is reused. Arbitrary user-authored polygonal voids, ceiling/service penetrations, rounded capsule end-caps and browser/device acceptance remain open.

- Final code-bearing PR-head GitHub Actions run [#43681514779](https://github.com/codeforgeacademy28/spatial-home-studio/actions/runs/43681514779) on `df3770816e605bf7ec6c3bb2644a68ff74c5770e` passed dependency installation, npm audit (**0 vulnerabilities**), the high/critical vulnerability gate, TypeScript typecheck, **52 test files / 426 tests**, and production build (**2,187 modules**, 6.28 s). Bundle: **1,666.95 kB minified / 486.27 kB gzip**. Non-blocking warnings: >500 kB chunk advisory, Node.js `punycode` deprecation and GitHub Actions Node.js 20-to-24 action-wrapper migration notice. No local browser/device acceptance was run.


## Parametric horizontal ceilings (2026-11-16)

Implemented in the dependent ceiling branch:
- Canonical `CeilingSurface` with storey ownership, soffit elevation offset, positive upward thickness and polygon region sets with holes.
- Add/update/remove commands with deep immutable region snapshots, atomic topology/dimension validation, undo/redo and stable IDs.
- Storey duplication remaps ceiling IDs; storey deletion is blocked while ceilings reference the storey.
- Local project storage validates and round-trips optional ceiling collections; legacy projects without ceilings remain valid.
- Three-dimensional ceiling mesh derives from the canonical footprint and soffit/thickness parameters.
- Continuous finite-height walkthrough collision is evaluated against horizontal ceiling solids across every storey, including vertical and horizontal sweeps and stair traversal. Invalid ceiling geometry fails closed.
- Existing Three.js r179 ShapeUtils/Earcut triangulation and the roof-solid convex GJK implementation are reused; no new dependency or third-party source was added.

Outstanding: arbitrary user-authored ceiling opening/region editing, suspended ceiling grids and service penetrations, multi-plane/non-planar overhead assemblies, rounded capsule end-caps, browser/device acceptance, large-model profiling and independent geometric reference checks. The collision body is a 1.6 m controller envelope; this is not a statutory stair-headroom or accessibility check.


### Verification blocker — parametric ceiling branch (2026-11-16)

- Draft PR #127 head `f3b6649babe8f89e2ffb3f0b01baca177e6a7ec6` triggered GitHub Actions CI run [#43801353012](https://github.com/codeforgeacademy28/spatial-home-studio/actions/runs/43801353012).
- The single `verify` job completed with `failure` but reported `steps: null`; a failed-job retry produced the same pre-step failure. The workflow-job log endpoint returned HTTP 404 `BlobNotFound`, so no runner-level reason was available.
- Therefore dependency installation, npm audit, TypeScript typecheck, unit tests and production build did **not** execute. No check is reported as passed. The workflow must be rerun once GitHub provides a job that reaches its first step.


## Parametric ceiling service openings — 2026-11-17

- Added stable-ID rectangular ceiling openings with centre, width, depth and plan rotation; optional collection preserves legacy projects.
- Added one canonical `buildCeilingPlanRegions` boolean-material pipeline. It validates source topology, full containment and opening non-overlap, then subtracts opening union.
- Updated both ceiling rendering and finite-height collision to consume the same normalized post-cutout regions.
- Added inspector controls, immutable update/undo/redo integration, local persistence validation and nested opening-ID remapping on storey duplication.
- Regression tests are authored for rotated opening area/collision, outside and overlapping openings, command history, duplication and persistence.
- No new dependency; existing `polyclip-ts` and Three.js geometry are reused.
- **Final-head CI blocker:** PR #129 head `5c244a1886fad2cf7ec60eb88c4d81742f109b6d` triggered Actions run [#44016623846](https://github.com/codeforgeacademy28/spatial-home-studio/actions/runs/44016623846). Its `verify` job completed as failure with an empty `steps` array; the job-log endpoint returned 404 `BlobNotFound`. A failed-job rerun was accepted and produced the same pre-step failure. No runner-level reason was exposed. Dependency installation, audit, typecheck, tests and production build did **not** execute and are not claimed as passed. No local execution is available in this environment.
- Arbitrary polygonal/pointer-drawn openings, service routing, sleeves/fire-stopping, non-planar ceiling assemblies, browser/device acceptance and professional code review remain outstanding.


## Parametric door leaf and swing collision — 2026-11-18

Draft PR #131 adds optional HostedOpening.doorLeaf metadata (hinge side, signed local swing direction, open angle and thickness), immutable command cloning/validation, project persistence validation, 2D plan leaf display, 3D oriented leaf rendering and continuous walkthrough collision against a world-space oriented box. New doors created in the plan editor receive a closed 40 mm leaf (capped by host-wall thickness); legacy door openings without leaf metadata remain unchanged and windows cannot receive leaf metadata.

Regression fixtures cover closed-door blocking, a 90-degree open leaf clearing the doorway while remaining collidable along the leaf, end-hinge/negative-swing geometry, legacy openings, nested edit-history cloning, persistence round-trip and invalid metadata. No dependency was added.

**Verification blocker remains:** repository Actions runs continue to create a failed job with an empty steps array and no downloadable job log (BlobNotFound) before checkout or any workflow command. This increment's typecheck, tests, audit and production build have not executed in GitHub Actions and are not reported as passed. The local runtime cannot clone/execute this private repository. The PR remains draft pending a runner that reaches its first step. The latest PR #131 run (#44238315424, attempt 2) still has one failed verify job with steps null and no log URL. The public GitHub Status page currently lists Actions as operational and reports no incident on 2026-11-18, so no public outage explains this repository's repeated failures; this does not rule out an account-, repository- or runner-specific restriction. The available job metadata does not expose a definitive root cause; check Actions billing/usage and repository/organization runner policy, then contact GitHub Support with run/job IDs if it persists.

## Parametric window frame and fixed glazing increment — 2026-11-18

Added optional fixed window-frame/glazing metadata, deterministic frame-member and glazing-panel derivation, oriented plan footprint, 2D/3D rendering, inspector editing and default assembly creation for new plan-editor windows. Edit history now captures nested door/window metadata in inverse commands, correcting loss of prior opening subcomponent state during undo. Project restoration and canonical schema validation reject mixed door/window metadata, impossible clear apertures, frame depth beyond the host wall and glazing thicker than frame depth. Legacy windows without assembly metadata remain unchanged.

Regression tests were added for rotated host walls, narrow-window defaults, geometry dimensions, schema validation, atomic command undo/redo, persistence and conservative walkthrough blocking. No dependency was added. Window operation, multi-panel/mullion layouts, hardware, thermal/acoustic/impact performance and manufacturer data remain outstanding.

**Verification status:** PR #131 run #44238517807 and the initial PR #132 final-head run #44239525803 both failed before the first job step, with an empty step list, no runner name and no downloadable job log. The code checks (dependency installation, audit, typecheck, unit tests and production build) therefore have not executed for this increment. No local repository checkout is available in the current execution environment.


## Joined-wall collision region-set hardening — 2026-11-19

Added `validateWallRegionCollection` as a one-time validation at the immutable wall-collision snapshot boundary. In addition to validating each outer ring, hole, winding and area metadata, it compares summed region material area with the boolean union area and rejects positive-area overlap between distinct joined-wall regions. Shared-edge adjacency and an island placed inside a parent region's explicit hole remain valid.

`buildWallSolidCollisionModel` now performs this collection check before matching region solids or publishing the frozen collision model. The boolean union is not repeated by per-frame movement queries. Regression coverage includes overlapping regions, edge-sharing regions, an island inside a courtyard hole, duplicate IDs, area-metadata mismatch and a malformed volume passed to the snapshot builder. No new dependency was introduced.

**Verification status for this increment:** the current GitHub Actions environment has not executed the repository's verification steps. The latest PR #132 final-head run (#44239640892, attempt 3) reports a failed `verify` job with no steps and no job log URL; retrieving the job log returns HTTP 404 `BlobNotFound`. The latest repository runs on PR #130 (#44321382245, pull request; #44321367207, push) show the same pre-step failure with no runner logs. Dependency installation, npm audit, TypeScript typecheck, unit tests and production build are therefore **not executed**, not passed. A local checkout attempt also failed because this runtime could not resolve `github.com`; no local tests are claimed. The new dependent PR must remain draft until a runner reaches the first workflow step and all required checks are inspected.


**Final PR verification follow-up:** PR #133's pull-request-triggered run [#44455133176](https://github.com/codeforgeacademy28/spatial-home-studio/actions/runs/44455133176) failed before steps on attempt 1 (job `135328223289`) and again after rerunning failed jobs on attempt 2 (job `135328548246`). Both job records expose `steps: null` and no log URL. The attempt-1 job-log download returned HTTP 404 `BlobNotFound`. The PR remains draft; no repository code check has executed for this increment.


## Narrow-gap collision regression follow-up — 2026-11-20

Added a deterministic seeded metamorphic regression with 16 narrow-gap layouts. Each fixture is evaluated in both local and 1,000,000,000-unit translated coordinates and with region input order reversed. The assertions cover collision presence, exact region attribution, minimum boundary distance and acceptance of the non-overlapping region collection. These tests exercise the existing collision kernel; no production behavior or dependency changed.

**Verification status:** authored but not executed in this environment. GitHub Actions has repeatedly failed before the first workflow step, so this regression must remain unverified until dependency installation, typecheck, Vitest and production build actually run.

## Numerical conditioning follow-up — 2026-11-20

- [x] Evaluate signed ring area relative to a ring-local origin to avoid catastrophic cancellation from large absolute coordinates.
- [x] Translate joined-wall region collections and complete room-coverage target/room sets to one deterministic local origin before polygon boolean union/difference operations.
- [x] Use segment-relative point-distance and point-in-ring crossing calculations for large-coordinate collision queries.
- [x] Add deterministic regression fixtures at a 1,000,000,000-unit coordinate offset for ring winding/validation, joined-wall overlap/adjacency, swept boundary distance and exact room coverage/overlap.
- [ ] Run final-head dependency audit, typecheck, all unit tests and production build when GitHub Actions runner startup is available; no local checkout is available in the current runtime.
- [ ] Validate georeferenced CAD import with representative source coordinate systems and documented unit/precision metadata.

The change improves numerical conditioning but does not claim arbitrary-precision geometry or eliminate floating-point limitations in every downstream triangulation/rendering kernel.

## Explicit nested room semantic assignment — 2026-11-21

- [x] Derive normalized nested-ring candidates from bounded wall-network faces, including source outer/hole ring IDs.
- [x] Stop treating nested children as courtyards by default; every even-depth outer region requires explicit semantic assignment.
- [x] Persist per-storey assignments with canonical ring fingerprints; reject malformed, duplicate and conflicting mappings.
- [x] Invalidate assignments when source coordinates/vertex sequence change or source ring IDs disappear.
- [x] Group disjoint regions into one semantic room while retaining direct child holes and independently assigned nested islands.
- [x] Expose new/existing-room assignment and stale-mapping cleanup in the plan editor.
- [x] Preserve assignment metadata through immutable level edits, undo/redo and local project persistence; clear source mappings on storey duplication.
- [x] Add regressions for courtyard assignment, nested islands, disjoint-region grouping, fingerprint invariance and stale-boundary invalidation.
- [ ] Execute final-head dependency installation, npm audit, typecheck, tests and production build; complete browser/device acceptance.

The parent PR #135 head's latest Actions run failed before job steps were exposed: the verify job reported steps=null, no runner name and no downloadable log (BlobNotFound). This is an infrastructure/runner-start blocker, not a passing or code-failure result. No local checkout or test execution was available during this increment.


## Complete nested-region assignment fingerprints — 2026-11-21

- [x] Replace outer-only nested assignment matching with canonical region-v2 fingerprints covering the outer ring and every direct hole.
- [x] Normalize each ring by winding and cyclic start vertex; sort hole fingerprints so harmless hole-list ordering changes remain stable.
- [x] Invalidate prior semantic assignments when any direct hole moves, is added or is removed while the outer boundary stays unchanged.
- [x] Keep legacy ring-v1 assignments readable by edit/persistence validation; extraction marks them stale for nested candidates until explicitly reassigned.
- [x] Add geometry, end-to-end extraction, immutable history and persistence regressions.
- [ ] Execute dependency installation, npm audit, typecheck, Vitest and production build after Actions runner quota is available; complete browser/device acceptance.

No runtime verification was available in this increment. The latest parent run #44865220518 failed before runner allocation (verify job steps are null and no runner/log is available); repository workflow retries are deferred because the Actions quota is believed exhausted. No test, typecheck, audit or build pass is claimed.


## Dimensionally consistent segment tolerances — 2026-11-22

- [x] Add a shared point-on-segment predicate with a segment-length-scaled orientation threshold and explicit area-tolerance floor.
- [x] Reuse the predicate for point-in-ring boundary classification and wall-network endpoint-on-baseline noding.
- [x] Add regressions for near/far T-junction endpoints, joined-wall collision continuity and strict room-hole clearance.
- [ ] Execute dependency installation, npm audit, typecheck, Vitest and production build when a runner is available; complete browser/device acceptance.

Tests are authored but not executed. The final-head Actions run [#44985146937](https://github.com/codeforgeacademy28/spatial-home-studio/actions/runs/44985146937) failed before execution. Verify job `137093970084` reported `steps: null`, the step-list endpoint returned an empty array, `logs_url` was null, and log retrieval returned HTTP 404 `BlobNotFound`. No dependency installation, audit, typecheck, Vitest or production build ran; no passing verification is claimed.

- The derived wall-network graph now welds two finite endpoints only when their Euclidean separation is within the explicit linear tolerance, choosing a deterministic endpoint representative in the working graph. Authored baseline coordinates remain unchanged, and a snap that would collapse a short segment is refused. Regression coverage includes reversed segment directions and input ordering.

## Joined-wall panel boolean local-origin conditioning — 2026-11-24

- [x] Translate all offset-panel rings into one deterministic minimum-coordinate frame before polygon union.
- [x] Perform source-panel centroid attribution in the same local frame to avoid summing large absolute coordinates.
- [x] Restore canonical world coordinates on normalized outer/hole rings after union and attribution; retain area, region IDs and source identity.
- [x] Add L/T/cross/courtyard translation regressions, collision-query equivalence, nested-island coverage and twelve deterministic seeded floor-partition cases.
- [ ] Execute dependency installation, npm audit, typecheck, Vitest and production build on the final stacked head; complete browser/device acceptance.

No dependency was added. Tests are authored but not executed in this run. The latest parent PR #272 code-bearing Actions run [#45112961925](https://github.com/codeforgeacademy28/spatial-home-studio/actions/runs/45112961925) failed before exposing any job steps: verify job `137489242490` returned `steps: null` and `logs_url: null`. No checkout, install, typecheck, Vitest, dependency audit or production build ran. This PR must remain draft until those checks execute on the final stacked head.

The local-origin transform conditions the boolean union after panel vertices have been generated; it cannot restore sub-ULP detail already lost during world-coordinate construction. Fine-grained CAD input still requires a coordinate frame and linear tolerance consistent with representable precision.

- Extended the metamorphic suite to disconnected wall runs and reversed source wall order/direction; tests remain authored but unexecuted pending runner allocation.

Final code-bearing push verification for PR #274: Actions run [#45322437992](https://github.com/codeforgeacademy28/spatial-home-studio/actions/runs/45322437992) failed before executing any step. Verify job `138203930195` reported `steps: null` and `logs_url: null`; the job-step endpoint returned an empty array. No checkout, dependency install, npm audit, typecheck, Vitest or production build ran. This is an infrastructure/runner-start failure, not a source-code test result. The PR remains draft.

## 2026-11-25 — nested shared-boundary tolerance unification (draft PR #276)

- Replaced the nested-ring module's duplicate endpoint-on-segment helper with the shared `primitives.pointOnSegment` predicate.
- Shared-boundary adjacency now uses the same dimensionally consistent orientation precheck and Euclidean finite-segment distance as wall-network noding and strict hole-clearance validation.
- Added diagonal shared-edge regressions for an endpoint within radial tolerance and a coordinate-wise near-miss outside radial tolerance.
- No dependency, schema or authored-coordinate change.
- Tests are authored but not executed in this run. GitHub Actions runner startup has previously failed before workflow steps; typecheck, Vitest, audit, production build and browser acceptance remain unverified for this increment.


Final-head CI record for PR #276 code head `7ce2e0e2000dada124889d57980f9cd2f059de22`: GitHub Actions run [#45543223567](https://github.com/codeforgeacademy28/spatial-home-studio/actions/runs/45543223567) completed with failure before execution. Verify job `138966511527` reported `steps: null`; the step endpoint returned an empty array and log retrieval returned HTTP 404 `BlobNotFound`. No checkout, dependency installation, npm audit, typecheck, Vitest or production build ran. This is a runner/job-start failure, not a source-code test result. Keep PR #276 draft.

## 2026-11-26 — unexpanded joined-wall sweep clearance (draft PR #278)

- Separated exact-with-respect-to-represented-coordinates segment intersection from tolerance-based collision classification.
- Reused the geometry core's clamped Euclidean point-to-finite-segment distance for both stationary and moving sweeps.
- A tolerance-only near contact remains collision-positive when within the configured linear tolerance, but no longer reports a fabricated zero minimum boundary distance.
- Added regressions for within-tolerance and beyond-tolerance parallel paths, plus a true shallow-angle crossing.
- No dependency or canonical model/schema change.
- Tests are authored but not executed. Code-bearing head `f43b821aeab020072bb07185f6e70675a53aaf98` Actions run [#45750498283](https://github.com/codeforgeacademy28/spatial-home-studio/actions/runs/45750498283) failed before workflow steps; verify job `139676982021` reported `steps: null` and `logs_url: null`, the step endpoint returned an empty array, and log retrieval returned HTTP 404 `BlobNotFound`. Dependency installation, npm audit, typecheck, Vitest and production build did not execute. No passing verification is claimed.

## Wall boundary face-winding validation

- Added directed edge-use accounting to `validateWallBoundaryShell`.
- A closed shell now requires exactly two uses of every undirected edge, with one traversal in each direction; inconsistent adjacent-face winding is rejected.
- Added a regression that reverses one side face of an otherwise closed cube. Undirected incidence remains two, so the fixture isolates the winding invariant.
- No geometry coordinates, face construction, canonical schema or dependencies changed.
- **Verification:** test authored; not executed. GitHub Actions runner availability and local checkout remain blockers. Typecheck, full Vitest suite, dependency audit and production build are unverified.
- **Still outstanding:** global outward-orientation/signed-volume validation, triangle/face self-intersection checks, independent shell oracle comparison, and browser walkthrough acceptance.


## Wall-shell signed-volume orientation validation

- Partitioned the closed, consistently wound shell into edge-connected face components.
- Compute a component-local, compensated signed-volume sum from oriented side-face triangles and cap boundary rings. Oppositely wound cap holes subtract courtyard voids without being treated as independent solids.
- Reject non-finite, zero or negative component signed volume, so every disconnected material component must use the global outward convention.
- Added regressions for a globally inward cube, independently checked disconnected cubes (including one inward component), a large translated cube and a courtyard-hole prism.
- Added a distinct-face incidence guard for each paired shell edge.
- No dependency, canonical model or generated geometry change.
- **Verification:** tests authored but not executed in this run; typecheck, full Vitest, audit, production build and browser acceptance remain unverified until a GitHub Actions runner executes.
- **Still outstanding:** face/triangle geometric self-intersection, non-planar/degenerate cap triangulation policy, independent mesh-oracle comparison and rendered/collision snapshot parity.



## Final-head verification — wall-shell component outward orientation (2026-11-30)

- PR #286 final code head `9fba08c3030e2efbc8495624a672e30300fcaa08` triggered Actions run [#46349329871](https://github.com/codeforgeacademy28/spatial-home-studio/actions/runs/46349329871).
- Verify job `141618955760` completed with failure but exposed `steps: null` and `logs_url: null`; the job-step endpoint returned an empty array and log retrieval returned HTTP 404 `BlobNotFound`.
- No checkout, dependency installation, npm audit, typecheck, Vitest or production build executed. Combined commit status returned no individual checks.
- The signed-volume regressions are committed but unexecuted. This is a pre-step workflow/job failure, not a passing or failing source-level test result.
- Browser/device acceptance and independent mesh-oracle comparison remain outstanding.


- Final documentation-head follow-up `2198d0e6daebd169580602fe8a60539d39400952` triggered Actions run [#46349416130](https://github.com/codeforgeacademy28/spatial-home-studio/actions/runs/46349416130). Verify job `141619240664` also failed before steps (`steps: null`, `logs_url: null`); the step endpoint returned an empty array and log retrieval returned HTTP 404 `BlobNotFound`. No verification commands executed.


## 2026-12-01 — wall-shell side-face intersection validation

- Added a renderer-independent sweep-and-prune broad phase over side-face triangle AABBs and a triangle separating-axis narrow phase. The axis set includes both face normals, all edge cross-products and in-plane edge normals for coplanar triangle overlap.
- The shell validator now rejects transverse and coplanar side-face intersections between non-adjacent faces after closure, directed-edge, vertex-link and per-component orientation checks.
- Added regression fixtures for intersecting disconnected solids, coplanar side-face overlap and large-coordinate translated intersections. Existing adjacent-face cube, disconnected non-touching components and courtyard-hole shell fixtures remain in the suite.
- The check intentionally excludes triangle pairs from one quad and pairs sharing an exact vertex. Cap/side and cap/cap intersections, and non-local intersections between vertex-sharing triangles, remain unimplemented. This increment must not be described as complete shell self-intersection validation.
- No dependency added. The implementation and tests are committed; automated execution is pending the final-head Actions result. Typecheck, Vitest, npm audit, production build and browser acceptance are not claimed as passed.


### PR #288 final-head CI result — 2026-12-01

- Final code head: `f2f006e840d40a1bc3a41610c1c0c6965967401c`; PR workflow run [#46572457266](https://github.com/codeforgeacademy28/spatial-home-studio/actions/runs/46572457266).
- Runner allocation, checkout and Node setup succeeded. The runner used Node `v22.23.5` with npm `10.9.9`.
- `npm install` failed twice, including one retry, with the exact error `Cannot read properties of null (reading 'edgesOut')`. Dependency audit, vulnerability gate, typecheck, Vitest and production build were skipped.
- The failure is consistent with a reported npm 10.9.9 Arborist peer-graph crash (npm/cli issue [#9787](https://github.com/npm/cli/issues/9787)); this is a likely toolchain cause, not a proven diagnosis of this repository's exact dependency edge. No dependency or CI workflow change was made in this geometry PR.
- Do not mark the new tests as passed. A reproducible install environment (for example, a supported npm 11 toolchain after CI workflow review) is required before automated verification.


## CI npm toolchain recovery — 2026-12-02

- The wall-shell PR #288 final-head run used Node `v22.23.5` / npm `10.9.9`; runner setup and checkout succeeded, then `npm install` failed with the Arborist `edgesOut` error. Audit, typecheck, tests and build were not reached.
- The independent structural stack's PR #294 application run [#46671055577](https://github.com/codeforgeacademy28/spatial-home-studio/actions/runs/46671055577) confirms Node/npm pinning to npm `11.21.3` gets through dependency installation, both audit steps and TypeScript typecheck on that branch. Its Vitest step failed on a structural fixture; its production build was skipped. This is toolchain evidence, not verification of the wall-shell branch.
- PR #295 applies the same exact Node/npm pin to the wall-shell stack so its own tests can run. The wall-shell suite and production build remain unverified until this branch's Actions run completes.
- No package dependency or lockfile was changed. Reproducible lockfile-based installation remains open.


## Wall-shell cap/side and cap/cap intersection validation — 2026-12-02

- Extended the wall-shell triangle pass to triangulate horizontal cap faces with the existing Three.js ShapeUtils/Earcut implementation; outer rings and holes are normalized and cap triangulation must preserve net polygon area.
- The sweep-and-prune broad phase and pair-local triangle SAT now compare non-adjacent side/side, side/cap and cap/cap triangle pairs. Same-face triangulation pairs and exact shared-vertex boundary contacts remain excluded.
- Added regressions for an internal component side crossing an outer cap, coplanar overlap between lower/upper caps, and a translated cap/side crossing at large coordinates. The existing courtyard-hole shell fixture now also passes through cap triangulation as part of validation.
- No new package, canonical geometry mutation or renderer change.
- **Verification:** source and regression changes committed; the new tests have not yet run. PR #295 pins the application CI toolchain so the next geometry head can reach install/audit/typecheck/tests/build. No test or build pass is claimed.
- **Still outstanding:** non-local intersections between triangles sharing exact vertices, independent mesh-oracle comparison, and rendered-versus-collision snapshot parity.


## Strict typecheck recovery after npm toolchain pin — 2026-12-02

- PR #295 successfully completed Node/npm pinning, dependency installation and both audit steps (0 vulnerabilities), then exposed six strict TypeScript errors in five files. The exact job log is [run #46807261150, job 143208301835](https://github.com/codeforgeacademy28/spatial-home-studio/actions/runs/46807261150/job/143208301835).
- PR #296 reproduced the same six errors after the new cap-aware wall-shell source was added; its install and audit steps also succeeded. The exact log is [run #46807448649, job 143208926392](https://github.com/codeforgeacademy28/spatial-home-studio/actions/runs/46807448649/job/143208926392).
- The errors are: an untyped ceiling fixture's coordinate arrays, an over-narrow door-opening test helper, a polygon-set return type that widened to `Geom`, one unused shell-face map parameter, and a walkthrough call passing the full tolerance object to a scalar linear-tolerance API.
- PR #297 annotates the ceiling fixture with canonical tuple types, widens the test helper to `HostedOpening`, preserves the `MultiPolygon` return type for union inputs, removes the unused callback parameter and passes `WALK_GEOMETRY_TOLERANCE.linear` to door-leaf collision.
- Existing project-storage, door-leaf, wall-region overlap and walkthrough regressions cover the affected runtime paths. This repair is not yet verified until its own typecheck and subsequent test/build steps complete.


## Adjacent wall-shell face contact correction — 2026-12-02

- The first executable Vitest run after strict typecheck passed reported two false positives in the demo opening-aware wall-shell fixtures: a side face and its top cap were flagged despite being topologically adjacent through a validated shared shell edge.
- The shell validator now passes its already-validated face-adjacency graph into the triangle pass. Candidate triangle pairs from adjacent source faces are excluded as expected boundary contact, while non-adjacent side/side, cap/side and cap/cap pairs remain checked.
- This removes the boundary-contact false positive without weakening the disconnected-component cap/side and cap/cap regression fixtures.
- **Verification before this correction:** install and both audit steps passed (0 vulnerabilities); strict typecheck passed; Vitest ran 541 tests with 520 passing and 21 failing across 9 files; production build was skipped. The two demo wall-shell failures were directly caused by the new cap/side adjacency classification. The remaining 19 failures are in door-leaf, ceiling, room-extraction, window-assembly, geometry-metamorphic, wall-region and walkthrough suites; their relation to this increment has not yet been isolated.
- **Verification after this correction:** pending its own final-head Actions run.
- **Limitation:** non-local intersections between triangles from adjacent source faces remain unclassified; this is not complete mesh self-intersection validation.


## Joined-wall near T-junction projection — 2026-12-02

- The first executable cap-aware wall-shell run [#46808104790](https://github.com/codeforgeacademy28/spatial-home-studio/actions/runs/46808104790) confirmed npm installation, audit (0 vulnerabilities) and strict typecheck passed. Vitest reported 534 passed / 7 failed across 57 files; production build was skipped.
- The previous run had 21 failures. The two demo wall-shell cap/side false positives are no longer reported after PR #298's validated adjacent-face exclusion; the remaining failures include a near T-junction offset-panel rejection in both geometry metamorphic and joined-wall collision tests.
- Root cause: the wall network used the near branch endpoint itself as the shared node even when it lay a few nanometres off the interior host baseline. This introduced a tolerance-sized kink into the host and produced a self-intersecting offset panel.
- PR #299 projects tolerance-classified interior endpoint-to-segment contacts onto the host line in the derived graph, moves only the working branch endpoint, and preserves authored baseline coordinates. The new regression checks three input-order/direction permutations and exact host-line alignment.
- **Verification:** implementation and regression committed; PR #299's own typecheck, Vitest and build are pending.
- **Remaining test failures at the last completed run:** door-leaf plan pose; ceiling edit/undo-redo; nested room extraction semantics; window assembly floating-point assertion; ceiling-solid courtyard/disconnected-region collision; joined-wall T-junction metamorphic and collision fixtures. Do not claim these are resolved by the projection change until the next CI run.


## T-junction branch panel winding correction — 2026-12-02

- PR #299's final-head run [#46808418672](https://github.com/codeforgeacademy28/spatial-home-studio/actions/runs/46808418672) passed npm installation, audit (0 vulnerabilities) and strict typecheck. Vitest reported 536 passed / 6 failed across 57 files; production build was skipped.
- The near T-junction joined-wall collision test now passes after endpoint projection, but the exact T-junction metamorphic test still rejected the branch offset panel as a self-intersecting ring.
- Root cause: the T-branch join used the host-axis direction to label branch left/right and then conditionally swapped the join again for an end endpoint. This could reverse the branch panel at the start-end orientation chosen by the canonical graph.
- PR #300 derives branch left/right from the branch ray's own left normal and stores the join consistently relative to the outward ray. Panel assembly performs the start/end swap once. Four regressions cover both host orientations and both branch endpoint directions.
- **Verification:** code and tests committed; PR #300 final-head CI pending.
- **Other remaining failures:** door-leaf rotated-host expectation, ceiling edit/remove undo expectation, nested room coverage expectation, window floating-point equality and ceiling-solid exact-touch expectation. These are separately reviewed as test expectation issues in the next acceptance cleanup; no pass is claimed yet.


## Geometry regression expectation cleanup — 2026-12-02

- PR #299 CI run [#46808418672](https://github.com/codeforgeacademy28/spatial-home-studio/actions/runs/46808418672) passed strict typecheck and audit (0 vulnerabilities), with 536/542 Vitest tests passing and six failures.
- PR #300 corrects the exact T-junction branch-panel orientation; its final-head CI is pending.
- PR #301 updates five assertions that contradicted existing documented semantics rather than changing production geometry: a closed rotated-wall door leaf follows the host baseline; undoing removal restores the previously edited ceiling; a 16 m² courtyard hole is excluded from the 84 m² usable floor target, so an unassigned target has 84 m² uncovered; window dimensions use floating-point tolerance; and ceiling collision is tested with actual penetration rather than exact soffit contact.
- No production source or runtime collision policy changes in this test-only increment.
- **Verification:** updated assertions committed; final-head typecheck, full Vitest and production build pending.


## Final two regression expectation corrections — 2026-12-02

- PR #301 run [#46808863681](https://github.com/codeforgeacademy28/spatial-home-studio/actions/runs/46808863681) passed npm install, both audit steps and strict typecheck. Vitest reported 541 passed / 2 failed; production build was skipped.
- The remaining failures were another floating-point exact comparison for the right window jamb (2.1750000000000003 versus 2.175) and the outer-material ceiling collision assertion still testing exact soffit contact rather than penetration.
- PR #301 now uses a numeric tolerance for the right-jamb center and tests positive penetration in both disconnected ceiling material regions. The courtyard-hole and outside-region samples remain clear at the same plan points.
- **Verification:** follow-up assertions committed; final-head CI must re-run the full suite and production build.


## Final geometry-stack verification — 2026-12-02

PR #301 final code-bearing head b90eb8b495e038d92e1f1f6b2748a637c9da727a passed GitHub Actions run [#46809048672](https://github.com/codeforgeacademy28/spatial-home-studio/actions/runs/46809048672):
- Node.js 22.23.5 and npm CLI 11.21.3 pinned and asserted.
- Dependency installation: 150 packages; 0 vulnerabilities reported.
- npm audit summary and high/critical gate: passed.
- Strict TypeScript typecheck: passed.
- Vitest: 57/57 files and 543/543 tests passed.
- Production build: passed in 6.76 seconds.

Non-blocking warnings remain: npm 11 reported esbuild@0.28.2's postinstall script is not in allowScripts, but the optional platform binary was present and the production build passed; GitHub warned that actions/checkout@v4 and actions/setup-node@v4 target Node 20 and are being forced onto Node 24. The app workflow still uses npm install and has no reviewed lockfile, so lockfile-based npm ci remains open. Browser/device acceptance and engineering sign-off remain outstanding.


## Nested room-region depth regression — 2026-12-03

- Added an explicit two-level nested-island fixture: an outer courtyard region, a disjoint middle ring inside its void, and a third material island inside the middle ring's void.
- The fixture verifies target/assigned union area (308 m²), zero uncovered/outside/overlap area, and stable semantic assignment across three room IDs.
- This extends test coverage for the existing representation (each island is a separate region); it does not add arbitrary nested-hole syntax or infer room semantics.
- Test authored on `test/depth-two-nested-room-islands`; execution, typecheck, audit and production build are pending GitHub Actions.

## Nested room permutation regression — 2026-12-04

- Added eight deterministic cases across zero and 1e9 coordinate translations and four ring-start rotations.
- Each case reverses target-region order and room assignment order while preserving stable room IDs.
- Asserted 308 m² target/assigned union area and zero uncovered, outside and overlap area.
- Test is committed for CI; execution and full-suite verification are pending.


## Independent nested-room area oracle — 2026-12-05

- Added a test-only ring-local shoelace oracle independent of the production polygon boolean and area helpers.
- Independently derives 256 m² outer material, 48 m² middle material and 4 m² inner material (308 m² total), then compares coverage diagnostics.
- Added a translated-courtyard oracle check at 1e9 coordinates.
- No production geometry, schema, tolerance or dependency changes. Final-head CI is required before marking the regressions verified.

- Added an independent analytic L-shaped room coverage regression: a concave 5 m² target is partitioned into 3 m² and 2 m² rooms. A test-only local-frame shoelace calculation provides expected areas without calling production geometry helpers. This is fixture-level area verification; arbitrary polygon intersection/containment oracle coverage remains outstanding.


## Room topology — concave outside-area regression

- Added an independent analytic fixture for a concave L-shaped target whose missing upper-right notch receives an erroneous room assignment.
- The oracle derives 5 m² target area and 7 m² assigned area, then checks 2 m² outside area, zero uncovered area and zero overlap.
- This is a focused area-accounting regression; arbitrary polygon intersection/containment still needs an independent oracle.
- New-head CI, browser acceptance and qualified engineering review remain separate verification requirements.

## Room boundary-contact oracle — 2026-12-08

- Added test-only orientation and on-segment predicates plus a proper segment-crossing predicate, independent of production polygon helpers.
- Added a concave L-shaped partition regression: two assigned regions share a positive-length boundary, while no proper edge crossing occurs; production coverage must report zero overlap, uncovered and outside area.
- Added a transverse-crossing control fixture for the independent classifier.
- This validates exact integer-coordinate boundary classification only; arbitrary polygon clipping/containment, tolerance-sensitive contacts and browser repair remain outstanding. Final-head CI is required; no pass is claimed before execution.


## Boundary-contact regression correction — 2026-12-09

- CI for PR #313 exposed an incorrect negative fixture: the supposed shared-edge example actually used a perpendicular segment crossing the edge interior, so the oracle correctly returned `true`.
- Replaced that segment with a collinear positive-length overlap; retained the separate transverse-crossing positive control.
- Prior run: install, audit and typecheck passed; Vitest failed one assertion (550 passed / 1 failed); production build was skipped. Follow-up branch requires full final-head CI.


### Segment relation permutation coverage (2026-12-10)

- Added a dedicated regression suite for argument-order and endpoint-direction invariance of the shared segment relation classifier.
- Cases cover proper crossings, endpoint-only touches, partial/contained collinear overlaps and parallel near misses beyond the declared tolerance; a within-tolerance contact control is included.
- Test-only increment; production geometry and dependencies are unchanged. Final-head CI is required before considering these invariants verified.


### Independent convex polygon overlap oracle — 2026-12-11

- Added a test-only Sutherland–Hodgman convex clipping implementation independent of polyclip-ts and production geometry helpers.
- Compared the production room-overlap diagnostic for two intersecting right triangles against the independently calculated 4.5 square-unit intersection.
- Repeated the comparison with room input order reversed.
- Test-only addition; no production geometry, tolerance, schema or dependency changed. Final-head CI is pending.
- Concave clipping, holes, arbitrary containment and tolerance-sensitive polygon-set differential tests remain outstanding.


- Added independent convex coverage regressions for complete containment (no boundary crossings) and edge-only adjacency. The contained polygon must report positive overlap; adjacent rooms sharing an edge must retain zero overlap, zero uncovered area and zero outside area. These are authored tests on the PR #321 stack; final-head CI is pending and no pass is claimed.


## 2026-12-13 — concave overlap differential regression

- Added `src/geometry/concave-polygon-overlap-oracle.test.ts` with an independent interval-arithmetic oracle for an L-shaped room intersecting a rectangle.
- Expected intersection: 1.25 square units; added room-order and ring-start rotation invariance coverage.
- Test-only change; no production geometry, schema, tolerance policy or dependency changed.
- Final-head CI, typecheck, full tests, audit and production build remain pending.


## Courtyard-hole overlap differential regressions — 2026-12-14

- Added an independent interval-arithmetic oracle for a rectangular courtyard ring intersected by a second room; the material intersection is 2 square units.
- Added a companion case proving a room wholly inside the courtyard void is not reported as overlapping the ring, with exact target coverage preserved by the explicit island region.
- Test-only change; production geometry, tolerance policy, schemas and dependencies are unchanged.
- Final-head CI, audit, typecheck, full Vitest and production build remain pending. General arbitrary-hole clipping and seeded polygon-set comparisons remain outstanding.


- Added a deterministic triangular-courtyard regression with a nested triangular island. The independent reference uses exact shoelace areas (82.5 square units) and checks reversed ring winding. New head CI is pending; no pass is claimed until dependency audit, typecheck, full Vitest and production build complete. General non-rectangular polygon-with-hole clipping and seeded arbitrary polygon sets remain outstanding.


- Added a deterministic multi-region room coverage regression combining a courtyard-with-hole, a separately assigned nested island, and a disjoint annex assigned to the same semantic room. The exact usable target and assigned union are both 94 square units under target/room ordering permutations. This exercises the existing polygon-set representation; no production algorithm or dependency changed. Final-head CI is pending.


CI audit on 2026-12-16 found that the preceding triangular-courtyard regression reversed both outer and hole winding, violating the explicit input contract (`outer` counter-clockwise, `holes` clockwise). The stacked follow-up corrects the metamorphic case to rotate cyclic start vertices while preserving winding. The production validator is unchanged. The earlier PR #327 run passed install, audit and typecheck but failed Vitest (565 passed, 1 failed); production build was skipped. Re-run the complete workflow on the corrected descendant head.


## Triangular courtyard island winding and large-coordinate correction — 2026-12-17

- Inspected PR #329 final-head CI run #49713997002 and its job log: install, dependency audit/vulnerability gate and TypeScript passed; Vitest failed one assertion (566 passed / 1 failed), so production build was skipped.
- The failing ring was the separately assigned triangular island: its points were clockwise despite the validator contract requiring every material outer ring CCW and every hole CW. The earlier diagnosis that focused on courtyard ring reversal was incomplete.
- Corrected the island to CCW, added explicit signed-area contract assertions, and retained cyclic start-vertex rotation (not winding reversal) as the metamorphic transform.
- Added a 1e9 translated triangular courtyard/island coverage regression. Expected target and assigned union remain 82.5 square units with zero overlap, uncovered and outside area.
- Production geometry, tolerance policy and dependencies are unchanged. Final-head CI must run on this correction before acceptance.


## Verification follow-up — readonly ring test helper

The independent winding oracle consumes immutable canonical room rings. Its signed-area helper now accepts readonly point arrays, matching `RoomCoverageRegion` without copying or mutating geometry. This is a test typing correction only; no runtime geometry behavior changed. PR #330's typecheck failure and the skipped downstream gates are recorded in the acceptance log.


## Non-orthogonal courtyard clipping regression — 2026-12-19

- Added a triangular courtyard-hole case intersected by a rectangular room, with an independent analytic 2-square-unit intersection reference.
- Asserted the void portion is reported as outside-target area (2), with zero room-overlap area; target area is 82 and assigned room area is 9.
- PR #332 final-head Actions run #50220763622 completed successfully: dependency installation, audit/vulnerability gate, TypeScript, Vitest and production build all passed. The new child PR still requires its own final-head CI.
- Test-only change; no runtime dependency or production geometry change.


## Seeded room-coverage partitions — 2026-12-20

- Added twelve deterministic permutations of a 3×3 rectangular room partition using an integer mixer rather than nondeterministic randomness.
- Added a 1e9 translated partition regression; expected target and assigned union areas are 9 with zero uncovered, outside and overlap diagnostics.
- PR #334 final-head workflow run #50438765780 completed successfully: install, dependency audit/high-critical gate, TypeScript, unit tests and production build passed.
- New child branch requires its own final-head CI. These fixtures do not establish arbitrary-polygon robustness or replace joined-wall collision verification.


## 2026-12-21 — Concave room coverage boundary oracle

- Added independent exact-area regressions for an L-shaped target partitioned by two edge-adjacent rooms.
- Added a concave-notch control requiring 1 square unit of outside-target area and zero inter-room overlap.
- Added room-order and cyclic ring-start invariance coverage.
- Production geometry and dependencies unchanged. Final-head CI and browser acceptance pending.
