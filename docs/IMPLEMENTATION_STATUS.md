# Implementation status

Last updated: 2026-11-28

## Implemented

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
- Automatic wall-network extraction still emits bounded simple faces only. An explicit semantic assignment adapter now converts normalized nested rings into canonical rooms: disjoint outers can share one room ID, nested islands require their own assignment, and courtyard holes remain attached to the assigned outer room.
- PDF/DWG/DXF parsing, persistent blueprint assets/calibration metadata and automatic dimension detection.
- Canonical parametric building schema for slabs, ceilings, roofs, detailed stair solids/landings, MEP and furniture.
- Full interactive multi-floor authoring remains incomplete: wall and hosted-opening editing, explicit floor/room authoring, multi-region/courtyard editing and basic straight-flight stair creation/edit/removal are implemented through validated commands. Persistent dimension annotations and multi-wall constraint solving, guided nested-room semantic assignment, multi-flight/landing stair authoring, parametric components and browser/device acceptance remain outstanding. Pointer-driven plan edits use 0.25 m grid snapping for wall geometry; explicit dimensions and opening offsets retain continuous metric precision.
- Undo/redo is connected for in-session commands only; persistent project storage, cross-session history, collaboration and design-option comparison are not implemented.
- Automatic semantic room assignment and nested-ring-to-room grouping remain incomplete. Storey coverage validation is integrated when an explicit `Level.floorRegions` target is supplied; floor regions still need to be authored by the user/editor and are not inferred from walls.
- First-person controller now consumes joined wall-region collision, vertical wall layers and hosted door cuts; windows remain blocking and invalid topology fails closed. Remaining: full 3D body capsule, stair-edge/handrail collision and overhead-solid headroom.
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
- Multi-flight/landing UI, exact rotated slab openings, stair collision/headroom verification, browser/touch acceptance and jurisdictional compliance remain outstanding. See `docs/STAIR_EDITING.md`.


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
- Exact polygonal slab subtraction, structural slab design, overhead/headroom checks and professional code review remain unimplemented.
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

**This is a plan and gap audit, not an implementation claim.** The current structural frame DTO still blocks pinned joints because per-axis release semantics are absent, and no solver is integrated. Current quantities are limited to existing room/opening/structural primitive schedules. MEP, roofs, ceilings, finishes, IFC/CAD exchange, manufacturer catalogue provenance/versioning, storey duplication/bulk reassignment/coordinated elevation propagation, and actual device acceptance remain incomplete. The existing CI run on PR #89 is automated typecheck/unit/build evidence only, not browser or device acceptance.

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

Implemented in the active stack: atomic architectural storey duplication copies floor regions, walls, rooms, hosted openings and wall constraints with collision-checked IDs, project-explorer action, undo/redo and regression tests. Duplication is blocked when structural members/nodes exist on the source storey. Stairs, MEP, roof/ceiling/finish assemblies, furniture and quantities are not copied. Structural topology duplication and bulk reassignment UI remain open.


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


## Interior member point-load reference increment (2026-11-12)

- [x] Added cantileverMemberPointLoadClosedForm as an independent SI oracle for a transverse point load at a normalized member position.
- [x] Replaced the inline expected-displacement expression in the solver regression with the shared oracle.
- [x] Compare solved tip displacement and rotation, fixed support shear and moment, recovered member-start local moment, and global equilibrium residuals.
- [x] Reject a non-finite or out-of-span oracle position ratio.
- [ ] Run current branch CI and record exact typecheck, test, build and dependency-audit outcomes.
- [ ] Validate the same member point-load case against a separately executed reference solver and extend to rotated/multi-member models.


## CI verification for the interior member point-load increment (2026-11-12)

GitHub Actions run [43231649746](https://github.com/codeforgeacademy28/spatial-home-studio/actions/runs/43231649746) completed successfully on commit c43144ea077a7cdc14c9107c0df5e0546761c2a2:

- Dependency installation completed; npm audit reported 0 vulnerabilities and the high/critical dependency gate passed.
- TypeScript typecheck passed.
- Vitest: 46 test files / 357 tests passed, including the new cantilever interior member point-load oracle comparison and range-validation regression.
- Production build passed; 2,181 modules transformed in 5.69 s.
- Non-blocking bundle warning remains: JavaScript output 1,624.61 kB minified / 474.38 kB gzip, above the 500 kB chunk advisory threshold.
- Non-fatal Node.js punycode deprecation and GitHub Actions Node.js 20-to-24 migration warnings remain.

This verifies the repository CI suite for the recorded commit. Browser/device acceptance, independent second-solver parity and qualified engineering review remain outstanding; this CI result is not a structural safety or adequacy certification.


## Per-member action equilibrium verification (2026-11-13)

- [x] Calculate local free-body force residuals from both recovered member-end actions and the consistent equivalent nodal member-load vector.
- [x] Calculate local moment residuals about the member start, including end-force lever arms and equivalent nodal load moments.
- [x] Expose per-member residual vectors/magnitudes and aggregate maximum member residuals in the analysis result.
- [x] Include member-action checks in the overall equilibrium pass flag; a member action mismatch can no longer be hidden by a balanced global resultant alone.
- [x] Export per-member residuals and aggregate flags in deterministic CSV; correct metadata-row audit-column alignment and enforce fixed row width.
- [x] Add regression assertions across axial, cantilever, distributed/member-point loading, simple-support, release, rolled-axis and load-combination solve cases.
- [x] Confirm typecheck, complete unit suite, production build and dependency audit on the PR's actual GitHub Actions run.
- [ ] Compare identical member action results against a separately executed and provenance-verified reference solver; current local residuals are not independent cross-solver evidence.
- [ ] Complete browser download/device acceptance and qualified structural-engineer review.


## CI verification for member-action equilibrium increment (2026-11-13)

GitHub Actions run [43438106829](https://github.com/codeforgeacademy28/spatial-home-studio/actions/runs/43438106829) passed on commit `653b746bd3509ef44d8cabb78008a4fd3c3da5ee`:

- Dependency installation and npm audit completed; **0 vulnerabilities** were reported and the high/critical gate passed.
- TypeScript typecheck passed.
- Vitest: **46 test files / 359 tests passed**.
- Production build passed; 2,181 modules transformed in 5.80 s.
- Non-blocking bundle advisory: JavaScript output 1,626.44 kB minified / 474.86 kB gzip, above the 500 kB warning threshold.
- Non-fatal Node.js `punycode` deprecation and GitHub Actions actions/checkout@v4 / setup-node@v4 Node.js 20-to-24 migration warnings remain.

The first run exposed a test-only assertion mismatch for CSV boolean quoting (358 passed, one failed); the assertion was corrected to match the exporter's quoted boolean field, and the follow-up run above passed. No solver regression failed. Browser/device acceptance, independent second-solver parity and qualified engineering review remain outstanding.


### Diagonal plan-axis axial benchmark (2026-11-14)

- [x] Add a closed-form axial-bar regression for members rotated 45°, 90° and 135° in the plan X/Z plane.
- [x] Compare rotated global tip displacement and fixed-support reaction vectors, recovered local axis and local axial end actions.
- [x] Require per-member and global equilibrium checks for every rotated case.
- [ ] Extend coordinate-invariance coverage to distributed loads, mixed-axis bending, rolled sections and multi-member frames.
- [ ] Complete an independently executed second-solver comparison after candidate artifact provenance is verified.
- [ ] Browser/device and worker acceptance remains outstanding.


- Verification for the diagonal axial benchmark: GitHub Actions run 43601722545 passed on commit dbc0c5828a577c7f5f28e0008bc52791072ddf90 (0 npm audit vulnerabilities, typecheck passed, 46 test files / 360 tests passed, production build passed; 2,181 modules, 6.82 s).



### Versioned structural frame solver adapter boundary (2026-11-15)

- [x] Add a versioned, engine-neutral SI input contract with stable node/member ordering, global coordinate convention and six-DOF order.
- [x] Preserve beam/column topology, per-end rigid/pinned types, all six local rotational release flags, roll, explicit material/section values and source provenance.
- [x] Map nodal forces/moments, member point forces and full/partial linearly varying member loads with source load IDs, load-case IDs, authored factors and scaled SI components.
- [x] Reject foundations and semi-rigid joints in the frame adapter rather than silently omitting or approximating unsupported behaviour.
- [x] Add a candidate capability gate for DOFs, supports, releases, loads, local-axis roll, reactions, member actions and canonical local axes.
- [x] Add an async adapter runner with deterministic error wrapping and a result mapper that checks provenance, SHA-256, SI units, stable IDs/order, finite values, canonical rolled axes, released-end actions, residual-vector magnitudes and support-derived free DOF count.
- [x] Recompute per-member and aggregate equilibrium flags from returned residuals and explicit SI tolerances; mapped results remain experimental and not certified.
- [x] Add focused deterministic test-double coverage for mapping, capability rejection, invalid outputs and failure handling.
- [ ] Implement a real candidate adapter only after exact artifact/source provenance and lossless candidate-specific DOF/release/load/result mappings are proven.
- [ ] Execute independent closed-form plus second-engine parity for axial, beam, released, rotated and portal/multi-storey cases.
- [ ] Add committed dependency lockfile and pinned CI installation in a separately generated/audited dependency update; current branch has no npm/pnpm/yarn/Bun lockfile and CI runs `npm install` under Node 22.
- [ ] Browser worker/device acceptance and qualified structural-engineer review remain mandatory.



### PyNiteFEA source-pinned CI candidate refinement (2026-11-15)

- [x] Resolve the PyNiteFEA 3.2.1 Git tag to immutable source commit `cfd2cd75f4c8d7141f5cdff250d1362e67668393`; inspect tagged manifest and MIT license.
- [x] Inspect primary API for six-DOF supports, all 12 member-end releases, degree-based local roll, nodal/member point and partial linearly varying member loads, and first-order linear analysis.
- [x] Identify exact adapter conversions still required: radians/degrees, normalized distances/metres, vector load splitting, release parameter mapping, vertical-member local-axis normalization and member-action sign parity.
- [ ] Build PyNite from the immutable Git commit in an isolated CI-only Python environment with pinned Python/build/runtime dependencies; do not consume the un-attested PyPI 3.2.1 wheel.
- [ ] Implement and test the candidate adapter against closed-form fixtures and compare reactions/member actions for rotated/released/portal-frame models.



- Adapter contract verification: GitHub Actions run [43722204057](https://github.com/codeforgeacademy28/spatial-home-studio/actions/runs/43722204057) passed on commit `8560f47c3a983afc8ee6969e5c805153c91fe2dc`: npm audit 0 vulnerabilities; high/critical gate passed; typecheck passed; 47 test files / 377 tests passed; production build passed (2,181 modules, 8.95 s). The preceding attempt had one negative-zero equality assertion failure; canonicalizing scaled `-0` to `0` resolved it. This remains test-double/contract verification, not an external engine run.


### PyNiteFEA 3.2.1 input mapping (2026-11-16)

- [x] Add a deterministic engine-specific PyNite 3.2.1 model-plan serializer pinned to immutable source commit `cfd2cd75f4c8d7141f5cdff250d1362e67668393` and MIT licence metadata.
- [x] Map canonical SI material/section properties, isotropic shear modulus, six support DOFs, all rotational end releases, global nodal/member loads, physical load positions and one-time load-combination factors.
- [x] Reconcile PyNite's geometry-dependent default local axes—including near-vertical members—with the canonical axes and user roll by deriving the exact member rotation in degrees.
- [x] Add focused regression tests for horizontal/diagonal/vertical/near-vertical axes, load mapping, release/support order, units, material conversion and deterministic sorting.
- [ ] Build and execute a separate Python worker from the immutable PyNite source commit with a complete hash-pinned toolchain and dependency environment.
- [ ] Verify PyNite result signs, node reactions/displacements, local member end actions and canonical axes; independently recompute global/member residuals.
- [ ] Cross-validate closed-form beam/bar and portal/multi-storey frame cases; establish a defensible conditioning method.
- [ ] Browser/WASM integration, worker/device acceptance and qualified engineering review remain outstanding.

The TypeScript serializer is an input mapping only. It does not invoke PyNite, produce solver results or certify stability/adequacy.


### PyNite input-mapping verification blocker (2026-11-16)

- Latest PR #128 head `b78ccebff5bfdb66e57a7aaf886cf30d06869c7e` is a documentation-only verification record. GitHub Actions run [43889683723](https://github.com/codeforgeacademy28/spatial-home-studio/actions/runs/43889683723) for preceding docs commit `4ad97528554405e3b138f6e8d2474fa1df3140ef` completed with `failure` before runner assignment (`runner_id=0`, empty runner name, `steps=[]`).
- The code-bearing commit `9af7f5d01c7953535a25ad8fcdcb2398baf45db2` run [43889242037](https://github.com/codeforgeacademy28/spatial-home-studio/actions/runs/43889242037) and its failed-job rerun also failed before runner assignment. Job-log downloads returned `BlobNotFound`; no checkout, dependency installation, typecheck, test or build step ran, so no code-level failure cause can be inferred. Earlier run [43888437035](https://github.com/codeforgeacademy28/spatial-home-studio/actions/runs/43888437035) on commit `257156d3f37f9aff881f23fdefa8f399da261846` also failed at job startup.
- Local repository execution was unavailable because the container could not resolve `github.com`.
- Typecheck, unit tests and production build are **not verified for the latest PR head**. The authored tests must not be reported as passing until an actual run completes.


### PyNite model-plan preflight hardening (2026-11-17)

- [x] Add strict runtime validation at the public PyNite model-plan boundary for unique identities, node/member/support/load references, finite SI properties, support DOF consistency, selected load cases, factor provenance and member-load interval bounds.
- [x] Reject isolated nodes, duplicate support definitions at a node, malformed source/applied load vectors and invalid optional material strengths before any external worker is invoked.
- [x] Add 12 focused negative-path regression cases and one SI weight-density conversion regression.
- [ ] Obtain a successful GitHub Actions run for the new PR. The preceding PR #128 workflow failed before runner assignment with no executed steps/logs; no local clone was possible because GitHub DNS was unavailable.
- [ ] Implement and execute the pinned-source PyNite worker; compare actual results and independent residuals against the closed-form fixtures.

- [x] Correct the PyNite material density unit boundary: retain canonical kg/m^3 and derive the engine rho argument as N/m^3 using standard gravity 9.80665; add a focused conversion regression.


### Latest verification attempt (2026-11-17)

- PR #130 final inspected head: 4344b916be860c2420a443ddb8c78f6929e89429.
- GitHub Actions run 44104097520 completed with conclusion failure. Its verify job 134111641963 exposed no steps, no runner metadata and no log URL; the job-log endpoint returned BlobNotFound. Earlier run 44103252639 and its failed-job rerun had the same no-step/no-log failure. This is an infrastructure/runner-startup blocker, not a diagnosed source failure.
- No successful typecheck, unit-test or production-build run exists for this PR head. The 26 serializer cases remain authored, not verified.


### PyNite serializer compile and runtime-shape correction (2026-11-18)

- [x] Recompute PyNite weight density in the output-material mapping scope and validate it before emitting `rhoNPerM3`; the prior value was only local to preflight and would not be available in the output mapper.
- [x] Add stable runtime shape guards for missing root containers, missing material/section objects, incomplete end-release flags, malformed support arrays and invalid load records.
- [x] Add four focused runtime-shape test cases (nine assertions) for malformed runtime objects and output density mapping.
- [ ] Obtain a successful CI run for typecheck, unit tests and production build. The prior run 44104411017 failed with no executed steps exposed; no code-level failure was diagnosed from its job metadata.
- [ ] Build and execute the pinned PyNite source worker; independently compare analytical benchmarks, reactions, member-end actions and equilibrium residuals.


### Exact unit and DOF container correction (2026-11-18)

- [x] Require exactly the canonical unit-key set and exactly six DOF-order entries; reject an empty DOF array rather than allowing an empty `every()` check to pass.
- [x] Reject non-object node entries with a stable adapter error.
- [x] Add regression assertions for null node entries and an empty DOF-order array.
- [ ] Execute typecheck, the full unit suite and production build on a functioning runner; latest runs still fail before exposing steps.


### Pinned-end release mapping correction (2026-11-18)

- [x] Map a 3D `pinned` connection to all three local rotational releases (rx/ry/rz); preserve explicit partial releases on `rigid` ends.
- [x] Reject semi-rigid/unknown connection types and missing connection IDs at the PyNite serializer boundary.
- [x] Add a regression for pinned-end expansion, rigid partial releases and semi-rigid rejection.
- [ ] Verify actual PyNite release response against an independent beam/portal benchmark after a functioning worker CI environment is available.


### Final pinned-end mapping and verification record (2026-11-18)

- [x] Translate 3D pinned member-end connections into rx/ry/rz releases; preserve explicitly authored partial releases on rigid ends.
- [x] Reject semi-rigid/unknown connection types and missing connection IDs at the engine-specific serializer boundary.
- [x] Current focused serializer test file contains 32 Vitest cases (counted from committed test declarations).
- [ ] Successful typecheck, full test suite, audit and production build remain outstanding. Latest code-bearing head `eed450e113741a43caf59bbe30ed34816f2f4125` run [44320753146](https://github.com/codeforgeacademy28/spatial-home-studio/actions/runs/44320753146) failed before any step was exposed; its rerun also exposed no steps and log downloads returned `BlobNotFound`.
- [ ] Implement and numerically validate the pinned-source PyNite worker after reproducible dependency provenance and runner availability are established.


### PyNite source-provenance envelope (2026-11-19)

- [x] Preserve the original selected analysis kind and ID separately from PyNite's internal combination name.
- [x] Preserve source beam/column kind, authored roll radians, both member-end connection IDs/types and explicit source release flags alongside the effective PyNite release array.
- [x] Preserve material and section source/provenance strings in the worker/audit plan without treating free text as certification evidence.
- [x] Reject duplicate source connection IDs across member ends so result/provenance joins remain unambiguous.
- [x] Add three focused regressions; the serializer test file now contains 35 authored cases.
- [ ] Execute the focused and full test suites, typecheck, audit and production build. The preceding PR #130 run [44321382245](https://github.com/codeforgeacademy28/spatial-home-studio/actions/runs/44321382245) failed before exposing a runner or steps; no code checks ran.
- [ ] Implement the isolated source-built PyNite worker and verify numerical response, reactions and member-end action signs against independent analytical fixtures.


### PyNite dependency-lock provenance recheck (2026-11-19)

- [x] Inspect the immutable PyNite 3.2.1 pyproject and lockfile at the selected source commit; identify that its uv.lock project entry is stale at 3.2.0 despite pyproject 3.2.1.
- [x] Verify a refreshed upstream lock at commit 88787712a4b0ff2269d266dbef75612e7f8802a9 records project 3.2.1 and the pyproject blob is byte-identical to the selected source commit.
- [x] Record exact Python 3.11 runtime resolutions for NumPy 2.4.6, SciPy 1.17.1, Matplotlib 3.11.1 and PrettyTable 3.18.0, with registry hashes in the upstream lock.
- [ ] Derive a minimal worker-only lock, pin the uv executable and verify a clean install in a functioning CI runner.
- [ ] Build the worker against the pinned PyNite source tree and run analytical parity fixtures.


### PyNite source revision refresh (2026-11-19)

- [x] Advance the model-plan provenance pin to current PyNiteFEA 3.2.1 source commit 88787712a4b0ff2269d266dbef75612e7f8802a9 after comparing the nine intervening commits.
- [x] Verify FEModel3D.py, Member3D.py and Node3D.py are unchanged from the prior pin; record Analysis._unpartition vectorization and the new upstream equivalence tests.
- [x] Align the candidate source pin with the refreshed uv.lock at the same commit and verify pyproject.toml is byte-identical to the earlier pin.
- [ ] Derive/pin a minimal worker environment and execute the Python reference harness; no numerical solve has run.


### PR #134 CI verification blocker (2026-11-19)

- [ ] The code-bearing head `1ca1dc11a2affca1f389de8d3f19d6f1720513c4` run [44537588649](https://github.com/codeforgeacademy28/spatial-home-studio/actions/runs/44537588649) completed with failure before any step: `verify.steps = null`, no runner log URL, empty step list and log download HTTP 404 `BlobNotFound`.
- [ ] The failed-job rerun also completed with failure and no steps/logs. No dependency install, audit, typecheck, unit test or production build ran.
- [ ] The 35 focused serializer cases remain authored but unverified. A local Git clone is blocked by unavailable github.com DNS in this runtime.


### Refreshed-source final-head CI (2026-11-19)

- [ ] Code-bearing head `69ffa07d0440f838d1179f08f90cc1a51c3c1341` run [44537984648](https://github.com/codeforgeacademy28/spatial-home-studio/actions/runs/44537984648) completed with failure before any step; `verify.steps = null`, logs URL absent and log download returned HTTP 404 `BlobNotFound`.
- [ ] Failed-job rerun also completed with failure and no steps/logs. No dependency install, audit, typecheck, tests or production build ran; the 35 focused cases remain unverified.


## PyNite support/material provenance increment (2026-11-20)

- [x] Preserve canonical support ID and semantic support kind alongside the exact six-DOF restraint mask; the future worker must use the mask and must not infer restraints from the kind label.
- [x] Preserve optional compressive and tensile material strengths in the audit envelope; PyNite's pinned Material API accepts optional yield strength only, so compression/tension strengths remain metadata and no strength check is implied.
- [x] Add a regression for deterministic support provenance ordering and optional material-strength retention; focused serializer suite now contains 37 authored cases, including support-order permutation and label-versus-restraint independence.
- [ ] Execute typecheck, full tests, dependency audit and production build. Latest PR #134 runner retry still fails before exposing any step; this new PR must obtain an actual successful run.
- [ ] Implement the isolated pinned-source PyNite worker and compare real solver outputs with independent axial/beam/frame oracles.


### Support semantics regression follow-up (2026-11-20)

- [x] Verify reversing canonical support input order produces an identical serialized plan.
- [x] Verify changing a support's semantic label changes provenance only and never rewrites its explicit six-DOF restraint mask.
- [ ] Execute focused/full Vitest, typecheck, dependency audit and production build; CI runner-start failures remain unresolved.


## PyNite reference execution worker (2026-11-20)

- [x] Add an isolated JSON-lines Python worker pinned to PyNiteFEA 3.2.1 source revision `88787712a4b0ff2269d266dbef75612e7f8802a9`.
- [x] Map the deterministic SI model plan into nodes, materials (including weight-density conversion already performed by the serializer), sections, members, explicit supports, twelve-DOF release vectors, nodal/member loads and a selected load combination.
- [x] Enforce solver/source URL/revision, SI units, isotropic E/G/nu consistency, mass-to-weight-density conversion, geometric member lengths, analysis options, finite numeric values, unique identities, valid references, explicit release coverage and member-load extents before invoking the engine.
- [x] Run first-order `FEModel3D.analyze_linear` with stability and statics checks enabled; return node displacements/reactions and local/global member end actions with finite-result checks.
- [x] Add typed TypeScript JSON protocol construction and untrusted-response validation bound to the submitted plan IDs and provenance.
- [x] Add Python boundary tests with a fake engine and real PyNite cantilever, axial-bar and uniform-load closed-form parity tests, plus a dedicated pinned-source CI workflow.
- [ ] Execute the new worker CI successfully. Existing Actions runner-start failures have prevented verification in prior PRs; no tests are claimed passing until this workflow completes.
- [ ] Connect the worker to a secured backend/job service; the browser application does not spawn Python or execute this worker directly.
- [ ] Independently validate axial, shear, bending, torsion, releases, local-axis orientation, multi-member frames, reaction equilibrium and convergence/stability against trusted analytical or independently implemented reference fixtures.
- [ ] Implement separate member capacity/design checks, applicable Indian/local code validation and qualified professional review. PyNite first-order linear analysis is not a building-code design approval.


## PyNite worker hardening follow-up — 2026-11-20

- [x] Reject multiple support records for one node because the pinned PyNite `def_support` API replaces, rather than merges, all six restraint booleans.
- [x] Validate member kind, authored local-axis roll, both connection identities/types and explicit rotational release metadata before model construction.
- [x] Cross-check all twelve release flags against the authored end connections; reject translational release flags outside this adapter's supported contract.
- [x] Reject duplicate JSON object keys and non-standard JSON numeric constants (`NaN`, `Infinity`) at the worker input boundary.
- [x] Add regression cases for duplicate support overwrite, release-provenance mismatch, pinned-end release expansion and strict JSON parsing.
- [ ] Execute the pinned worker workflow and full repository verification; latest GitHub Actions jobs still fail before runner steps are exposed.

These are fail-closed input-contract safeguards. They do not add design checks or establish solver accuracy; the PR remains draft pending actual execution and independent benchmark review.

- [x] Recompute the expected PyNite member rotation from node coordinates and authored local-axis roll using the pinned upstream local-basis convention; reject inconsistent serialized angles.
- [x] Add a vertical-member basis regression and a tampered-rotation rejection case.

- [x] Add a real-engine rolled-cantilever benchmark that checks the 90° local-axis roll swaps orthogonal bending stiffness according to the section inertia ratio. Authored only; not yet executed.

- [x] Author real-engine member-point-load closed-form parity for interior point-load position, tip deflection and root force/moment.
- [x] Author real-engine cantilever torsion parity for tip twist and root torque.
- [ ] Execute all real-engine cases against the pinned PyNite revision; no numerical benchmark is verified until the worker workflow actually runs.

## PyNite reference worker — inclined-member benchmark (2026-11-20)

- Added a real-engine closed-form axial benchmark for a 3-4-5 inclined frame member, checking global displacement components and support reaction-vector magnitude/direction under a factor-scaled axial load.
- This expands the independent-oracle matrix beyond axis-aligned cantilevers and axial bars.
- The test is authored but not executed: GitHub Actions jobs for the current head fail before runner allocation (`runner_id=0`, empty steps). No Python, TypeScript, audit or build pass is claimed.

### Multi-member axial-chain benchmark (2026-11-20)

A pinned-engine two-member axial-chain regression now checks displacement accumulation across a shared intermediate node, the free-end displacement, support reaction equilibrium in the axial direction, and the presence of both member result records. This is a narrow multi-member oracle; it does not validate general 2D/3D frame connectivity, joint stiffness, arbitrary release combinations, or nonlinear behavior. The test is authored but not executed because Actions runner allocation remains unresolved.


### Multi-member bending and stability validation fixtures (2026-11-20)

- [x] Add an independently assembled 2D Euler-Bernoulli frame stiffness oracle in the worker test suite (global assembly, restrained/free DOF solve, and independently recovered support reactions).
- [x] Add a one-bay, two-column/one-beam portal-frame comparison against that oracle.
- [x] Add a two-storey, one-bay frame comparison with lateral and vertical nodal actions against the same independent reference formulation.
- [x] Add a real-engine partial beam-end rotational release regression and require the released local end moment to be zero within tolerance.
- [x] Add recovered local member-end force and torsion balance assertions for a nodal-load-only portal frame.
- [x] Add an unrestrained-frame fail-closed regression to exercise the solver stability/error boundary.
- [ ] Execute the expanded real-engine tests against the immutable PyNite source revision and inspect numerical output/tolerances. The current Actions runner-start problem still prevents a passing execution record.
- [ ] Extend independent parity to general 3D frame orientations, non-prismatic/offset members, distributed and partial-span loads on multi-member frames, and systematic release combinations.
- [ ] Compare the same fixtures against a second independently maintained frame solver and document version, formulation, units, sign conventions and numerical tolerances.
- [ ] Complete qualified structural-engineer review before any production use. These first-order linear benchmarks do not validate member design, code compliance, second-order effects, seismic/wind design or building safety.


### Structural engineer review gate (2026-11-20)

- [x] Add `docs/PYNITE_STRUCTURAL_ENGINEERING_REVIEW.md` as a release-gate checklist covering solver identity, formulation, units/axes/releases, load semantics, numerical verification, stability, code/design checks and professional sign-off.
- [ ] Obtain an actual independent second-maintained-solver comparison; the new portal/multi-storey 2D stiffness oracle is a separate test implementation, not a separately maintained certified solver.
- [ ] Obtain documented review and sign-off from a qualified structural engineer. No professional review or approval is claimed.


- [x] Strengthen the portal-frame member free-body oracle to verify all three local force sums and all three local moment balances, including the end-force lever arm, for nodal-load-only members. Execution remains blocked by runner allocation.


### Additional 3D, release, convergence and cross-solver fixtures (2026-11-20)

- [x] Add a spatially skew 3D member benchmark with global axial load components, displacement projection and reaction-vector comparison against closed-form (PL/EA).
- [x] Add a release permutation regression for start-end, end-end and both-end local (rz) releases on the portal-frame beam.
- [x] Add 1/2/4/8 element cantilever mesh-refinement fixtures under uniform member loading and compare tip displacement with the Euler-Bernoulli closed-form solution.
- [x] Add a separate CI job for OpenSeesPy 3.8.0.0, comparing the canonical one-bay portal-frame nodal displacements and support reactions with the pinned PyNite result.
- [x] Record the OpenSeesPy internal-use vs commercial redistribution boundary and anaStruct GPL alternative assessment in `docs/PYNITE_CROSS_SOLVER_LICENSE_DECISION.md`.
- [ ] Execute both the pinned PyNite suite and the OpenSeesPy parity job; the Actions runner-start failures have prevented numerical evidence so far.
- [ ] Extend cross-engine parity to multi-storey, member-load and release cases, and add 3D bending parity. The current 3D skew test is axial-response verification, not full 3D frame parity.
- [ ] Obtain professional engineering review and written commercial solver licensing clearance before any product/runtime use of OpenSeesPy.


### Latest verification attempt (2026-11-20)

- Both new worker jobs, including `verify-openseespy-parity`, were created. The latest retry of PyNite run #140 and CI run #2228 again failed before runner allocation; job records have no runner, steps or logs. No test code executed, so all new numerical checks remain authored/unverified.


### Cross-engine parity expansion and Actions quota deferral (2026-11-20)

- [x] Refactor the OpenSeesPy comparison harness to guarantee process-global model cleanup with `finally: ops.wipe()`, including assertion/solver failure paths.
- [x] Extend the independent OpenSeesPy comparison from the one-bay portal to a two-storey portal frame; compare in-plane nodal displacements/rotations and supported-node reactions.
- [ ] Add OpenSeesPy parity for member distributed/point loads and release permutations, with identical sign conventions and explicit formulation matching.
- [ ] Add full 3D bending/torsion parity; the current spatially skew 3D test covers axial response only.
- [ ] Re-run pinned PyNite, OpenSeesPy, TypeScript, application tests, audit and production build after the monthly Actions quota resets. No checks are represented as passing while they remain unexecuted.
- [ ] Review all numerical outputs and tolerances, then obtain qualified structural-engineer review before any design/construction use.

**CI scheduling decision:** The repository owner believes the monthly GitHub Actions quota is exhausted. No more workflow retries will be triggered in the current quota period. This is a deferred verification gate, not evidence of a test failure or success.


## Roadmap reconciliation and complete-platform audit (2026-11-20)

- [x] Canonical beam/column records retain authored local-X roll in radians; the Structural inspector edits roll in degrees and stores radians.
- [x] Structural connections retain explicit per-end local rotational release flags (rx/ry/rz); the inspector exposes end-specific controls and refuses edits when the corresponding structural node/connection is absent.
- [x] Deterministic frame-input and PyNite model-plan adapters preserve local axes, release flags, material/section provenance, SI units and load identities.
- [x] Isolated PyNite 3.2.1 worker, typed JSON-lines protocol, strict input/result validation and authored analytical regression suite are present.
- [x] Independent 2D frame oracle and one-bay/two-storey frame fixtures are authored; OpenSeesPy cross-engine comparison fixtures now include one-bay and two-storey portal cases.
- [ ] These numerical tests have not been executed on the current head because the owner has identified exhausted monthly GitHub Actions quota. Defer Actions runs until the next quota period and do not claim test success.
- [ ] Structural solver is not approved for production/design use: full 3D bending/torsion parity, member-load cross-engine parity, runtime backend isolation, numerical output review and qualified structural-engineer sign-off remain.
- [ ] Roof/ceiling/finish/MEP canonical systems and their editors are not complete.
- [ ] BOQ remains preliminary: authoritative unioned-solid/material-layer/waste/reinforcement/lintel measurement rules and professional review remain.
- [ ] IFC4 interoperability, manufacturer-backed catalogue releases and full browser/device acceptance remain outstanding.

This audit intentionally distinguishes implementation from authored-but-unexecuted tests and from production release gates.


## Authenticated PyNite backend service scaffold (2026-11-20)

Implemented on `feature/pynite-reference-worker`:

- Added `server/pynite-job-service.mjs`: bearer-authenticated server-to-server job submission/status/cancellation API; bounded request/response sizes, bounded queue/concurrency, execution timeout, strict PyNite source/version/SI preflight, immutable input SHA-256, result provenance and fail-closed verification flags.
- Default executor uses a digest-pinned OCI image and Docker CLI with no shell, `--network none`, read-only root, non-root UID/GID, dropped capabilities, no-new-privileges, memory/CPU/PID limits and bounded tmpfs.
- Added `server/pynite-job-service.test.mjs` for auth, provenance, solver-pin rejection, non-certification flags and cancellation.
- Added `docs/PYNITE_BACKEND_JOB_SERVICE.md` and worker README deployment notes.

**Not complete / not verified:** service tests have not been run; no immutable worker image has been built or attested; the Docker runtime lifecycle has not been exercised; job/result storage is in-memory and not durable; no end-user/tenant authorization, persistent audit store, rate limiter, observability, frontend client or result invalidation wiring exists. The service token is a machine credential and must never be embedded in the browser. This is not production deployment approval.

**Engineering scope remains unchanged:** PyNite remains first-order linear analysis only. No capacity/strength, deflection acceptance, buckling/P-Delta, seismic/wind, material design or Indian-code checks are implemented or claimed. Such checks require separately validated code-specific design modules, authoritative standard editions/load combinations, independent verification and qualified structural-engineer review.

**Verification policy:** GitHub Actions retries remain deferred until the next monthly quota period. No service, worker, application or numerical test pass is claimed for this increment.


## User-defined workstreams B–E audit (2026-11-20)

The roadmap now contains a dedicated B–E checklist using the exact categories supplied by the user. The current status is:

- **B — Structural solver validation:** all listed basic analytical benchmark fixtures plus 2D frame/portal/multi-storey, partial-release, equilibrium and unstable-frame fixtures are authored. None of the current pinned real-engine matrix is newly claimed as executed. Independent OpenSeesPy coverage is limited to nodal-load planar frames; member-load/release parity and full 3D bending/torsion remain open. Professional review is not obtained.
- **C — Production integration:** an authenticated Node.js job-service scaffold and isolated Docker execution policy are committed. Service tests are wired into the worker workflow but unexecuted. No attested worker image, durable storage, tenant authorization, frontend integration, invalidation wiring or deployed runtime exists.
- **D — Engineering capabilities:** no verified member capacity, serviceability, buckling/P-Delta, seismic/wind or Indian-code design module is implemented. The linear solver's stiffness response must not be presented as a design check.
- **E — Platform:** selected structural authoring, DXF, quantity schedules and storey operations exist as partial foundations. Complete structural UI, MEP, roof/ceiling, finishes, authoritative BOQ, IFC4, manufacturer catalogues, coordinated multi-storey workflows and browser/device acceptance remain open.

No B–D release checkbox is marked complete for numerical execution, production deployment, code compliance or professional approval without evidence. GitHub Actions retries remain deferred until the quota period resets.


## Local-axis visualization and solver/service regression additions (2026-11-20)

- Exported `calculateStructuralLocalAxes` from the deterministic frame-input domain module and reused it in the Structural inspector to display the actual computed local +X/+Y/+Z vectors in global coordinates. The triad is shown only when both explicit member endpoint nodes exist; no visual axis is guessed from the rendered mesh.
- Added geometry tests for horizontal, inclined and near-vertical members, orthonormality, and rejection of zero-length axes. These are authored and not executed in this quota period.
- Added a PyNite portal-frame sway-mechanism regression: pinned column bases plus both beam-end flexural releases under lateral load must return a structured failure without a result.
- Expanded job-service tests for oversized request rejection, malformed JSON, execution timeout and queue backpressure. These tests are wired to the worker workflow but have not been run.
- No benchmark, TypeScript, application or service test result is claimed as passing.


## Application gateway and structural result invalidation (2026-11-20)

- Added `server/pynite-application-gateway.mjs`: same-origin gateway requiring injected identity resolution, project authorization and trusted server-side model-plan construction. It ignores client-provided solver plans, keeps the service token server-side, and scopes job reads/cancellation to the authenticated subject plus project permission.
- Added gateway tests for unauthenticated callers, forbidden projects, trusted plan construction, service credential confinement and cross-user job access. Wired both gateway and job-service tests into the pinned worker workflow.
- Added `src/domain/structural-analysis-snapshot.ts` with deterministic exact snapshot comparison over geometry, topology/connections/releases, supports, materials, sections, loads, combinations and storey identities; tests cover edits across all those input families.
- **Not yet production wired:** identity provider and project-store adapters are injected but not connected to the real app; no frontend API route or poller exists. Gateway ownership/invalidation records now have a PostgreSQL adapter and migration, but deployment DB migration and live recovery/retention validation remain open. Solver queue/result payloads inside the worker service remain in-memory. Snapshot comparison is not yet consumed by a persisted result UI.
- Tests are authored and CI-wired but unexecuted while Actions quota remains deferred.


### Server-side stale-result invalidation follow-up (2026-11-20)

The application gateway now re-builds the canonical authorized project plan when a job status is polled and compares its exact serialized SHA-256 with the service's submitted-input hash. If geometry, supports, releases, material/section data, loads, combinations or other plan inputs changed, it permanently marks that job stale for the gateway process, cancels it when still queued/running, and returns no result payload. If the authorized plan can no longer be rebuilt, it fails closed and suppresses the old result. A gateway regression test covers changing the model revision, cancellation and result suppression.

Remaining limitations: stale detection occurs on status polling (the UI is not yet connected to poll). Job ownership and invalidation now use the PostgreSQL adapter and migration documented below, but the deployed identity/project adapters, database migration, retention policy and live database recovery tests are not yet wired. The pure snapshot comparator is also available for client/application state integration, but is not a cryptographic integrity mechanism.


### Durable solver job ownership adapter (2026-11-20)

- [x] The application gateway now requires a job-store adapter; process-local ownership is no longer accepted.
- [x] Added PostgreSQL adapter and SQL migration for durable ownership/project/selection metadata and stale-state persistence.
- [x] Added adapter unit tests and CI wiring (authored; execution deferred while Actions quota is exhausted).
- [ ] Deployment database migration, live PostgreSQL integration/recovery tests, retention/deletion policy and identity/project/frontend wiring remain outstanding.


### Preliminary material-aware structural quantities (2026-11-20)

- [x] Structural quantity rows now include explicit material ID, source density and density-derived mass where a valid material is assigned.
- [x] Structural inspector now displays a preliminary per-project count/volume/known-mass summary and exports the schedule as CSV.
- [x] Reject non-finite per-element volume/mass and aggregate overflow rather than exporting `Infinity`.
- [x] Aggregate known mass excludes unassigned material elements and reports their count separately; CSV preserves blank unknowns rather than inventing a value.
- [ ] This remains primitive-prism geometry only: junction overlap, cutouts, reinforcement, waste, concrete/steel takeoff rules, excavation, finishes and complete building BOQ are not included. Tests are authored but not executed in this session.


## Durable PyNite execution persistence increment (2026-11-20)

- Added a PostgreSQL execution-job adapter and migration for durable canonical request envelopes, input hashes, status/timestamps, solver results, provenance and structured errors.
- The isolated service now requires the durable adapter, persists before returning 202, persists state transitions and result records, and reads status from PostgreSQL. There is no process-memory-only production fallback.
- Startup recovery fails abandoned queued/running records with an explicit WORKER_RESTARTED code rather than replaying analyses with potentially stale model input.
- Added adapter query-contract tests and service persistence/restart/timeout assertions; included the new adapter and tests in the worker workflow.
- The dispatcher and queue are still process-local. This increment is durable job-record/result storage, not a durable multi-worker queue: deployment must use one worker instance until database-backed claims/leases exist. Automatic retries/idempotency, real PostgreSQL integration/recovery tests, retention/deletion, encryption/backups, observability, deployment wiring and frontend integration remain incomplete.
- Tests are authored but unexecuted while Actions quota is deferred. The migration has not been applied to a live database; no production deployment is claimed.

## PostgreSQL distributed queue lease primitives (2026-11-20)

- Added migration `003_pynite_worker_queue_leases.sql` with persisted worker identity, fencing token, lease expiry and attempt counter.
- Added `server/pynite-worker-queue.mjs`: atomic `SKIP LOCKED` claims, bounded lease durations, token-fenced renewals and terminal writes, and explicit failure for expired leases.
- Added SQL-contract tests and wired them into the PyNite workflow.
- **Integration is not complete:** the HTTP service still uses its process-local dispatcher and has not yet been switched to the queue primitives. Do not scale beyond one worker-service instance. The next change must connect claim/heartbeat/fenced completion and cancellation to the service lifecycle.
- No live PostgreSQL contention/recovery test, migration deployment, benchmark execution or Actions pass is claimed. Apply migration 003 only after migration 002 and after the service integration has been reviewed.


## Spatial bending and torsion benchmark expansion (2026-11-20)

- Added a pinned-engine analytical fixture for a spatial cantilever under simultaneous global FY, FZ and MX actions. It checks both orthogonal bending deflections (using the corresponding section inertias), twist (GJ), and all six root reaction components against closed-form equations.
- This complements the existing single-axis torsion, rolled-section orientation and skew 3D axial fixtures.
- The new fixture is authored, not executed. It does not establish general 3D multi-member frame correctness or second-engine parity. OpenSeesPy parity remains planar only; independent 3D parity, distributed/point member loads and 3D release permutations remain open.
- No benchmark is marked verified until the pinned runtime executes and its numerical output is reviewed.


## Distributed PyNite worker and frontend client increment (2026-11-21)

- Added `server/pynite-worker-runner.mjs`, an independent worker loop that polls the PostgreSQL queue, claims jobs with a lease, renews leases, executes the isolated solver adapter and writes terminal results only with the active fencing token. Supports bounded concurrency and unique worker identity.
- Added an external-worker mode to `createPyniteJobService`. When enabled, the API persists jobs but does not enqueue them in its local in-memory dispatcher. It skips single-process restart recovery and delegates cancellation to the PostgreSQL queue so claim tokens are revoked. Existing local mode remains for compatibility/tests; production multi-replica deployments must set `externalWorkers: true`.
- Added PostgreSQL queue cancellation and bounded terminal retention pruning (30-day default, bounded batches) with migration 004 index.
- Added same-origin browser API client for submit/status/cancel. It sends only a project identifier and explicit load-case/combination selection; it contains no service token.
- Added a non-root worker Dockerfile and a manually triggered GHCR build/Trivy/SBOM/provenance-attestation workflow.
- Added tests for external-worker API mode, worker lease/fencing behavior, retention SQL contract and browser client request contract.

**Not verified/deployed:** no code was run in this session. The PostgreSQL migrations have not been applied to a live or staging database. No multi-connection contention, crash recovery, retention, image build, vulnerability scan, provenance verification or deployment has been executed. The API gateway identity/project adapters are still injected interfaces; the repository does not identify the real production identity provider, tenant ACL or persistent project backend. The same-origin client is not yet mounted into the editor UI because the current app's projects are browser-local and no same-origin API server is configured.

**Solver release gate:** the combined spatial bending/torsion fixture and prior benchmarks remain authored, not executed. Full independent 3D OpenSeesPy parity and qualified engineer sign-off remain outstanding.

## Broader building-platform scope

MEP (electrical/plumbing/drainage/HVAC/fire), parametric roof/ceiling assemblies, finish assemblies, IFC exchange, robust DWG/DXF import/export and authoritative complete BOQ are not implemented. Existing DXF export and preliminary structural/room/opening quantity schedules do not constitute those complete domains. No construction-ready compliance or cost claim is made.


## PostgreSQL migration and worker integration harness (2026-11-21)

- Implemented `server/pynite-migrations.mjs`: ordered migration discovery, PostgreSQL advisory lock, transaction per migration, SHA-256 checksum tracking and refusal to accept drift in an already-applied migration.
- Implemented `server/migrate.mjs`, an explicit CLI that requires `DATABASE_URL`. It needs the deployment toolchain to provide the `pg` package and an approved target.
- Added `server/pynite-postgres.integration.test.mjs`, opt-in through `PYNITE_TEST_DATABASE_URL`, for simultaneous claims by two queue adapters, stale-token fencing, running/queued cancellation, simulated expired-lease recovery and terminal retention.
- Added a conditional Actions job that runs only when a dedicated disposable PostgreSQL URL secret is configured. The regular worker test command includes the integration test, which is skipped without that environment variable.
- This is executable integration infrastructure, not a live verification result. No database URL was available in this implementation session; migrations have not been applied and PostgreSQL tests have not run.
- The integration database must be disposable and isolated; the test applies schema migrations and creates records. Do not point it at production.

## External release gates still open

- Worker image has not been built, vulnerability-scanned, attested, published or deployed. The Dockerfile currently uses a version-tagged base image and the dependency file is not a complete hash-locked transitive dependency set; improve the supply-chain lock before claiming reproducibility.
- Real identity/project adapters remain deployment-specific. The repository has only injected adapter contracts; no identity provider, project ACL backend or persisted project service has been selected/configured here.
- The same-origin browser client remains a tested module, not mounted into the editor. The editor's project is browser-local and there is no same-origin API route or stable persisted project identifier to submit safely.
- PyNite numerical benchmarks and OpenSeesPy parity are authored but not executed. Full 3D bending/torsion cross-engine parity is outstanding.
- Qualified structural-engineer review has not been obtained.
- MEP, parametric roofs/ceilings, finish assemblies, IFC exchange, robust DWG/DXF interoperability and complete authoritative BOQ remain incomplete. Existing DXF and preliminary quantity exports are not equivalent to these domains.


## Additional implementable platform increments (2026-11-21)

- Added `src/domain/building-systems.ts`: canonical optional model types and deterministic validation/quantity methods for gable/mono-pitch/flat roof surfaces, ceiling regions, finish assignments/material coverage, electrical, water supply, drainage, HVAC and fire-system component registers/routes.
- Added preliminary quantity/BOQ rows for net wall finish area (hosted opening deduction), gross wall prism volume, room floor areas, roof surfaces, ceiling regions, finish consumption and 3D MEP route lengths. Each row carries a measurement basis and source element IDs. Rates are blank unless supplied with source name/reference and observation date; no market rates are fabricated.
- Added a mounted editor panel to author roofs, derive ceiling polygons from room regions, add finish quantities and register MEP components; added CSV quantity export.
- Added 3D display of authored roof and ceiling surfaces.
- Added project storage validation and round-trip coverage for optional building systems.
- Added an authenticated remote analysis submission/poll/cancel panel to the editor, feature-gated by `VITE_PYNITE_REMOTE_ENABLED=true`.
- Added deployable Node entrypoints for the PostgreSQL API, independent worker runner and fail-closed identity/project gateway adapters.
- Hardened the Python worker image definition: digest-pinned base image is mandatory, transitive dependency hashes are generated at build time and enforced at install, and published images receive immutable commit tags.
- Added an OpenSeesPy 3D cantilever parity fixture covering both principal bending directions, torsional rotation and all six support reaction/displacement components. This test is authored but not executed.

## Important limitations after this increment

- Building-systems types and UI are a first deterministic authoring/takeoff foundation, not complete engineering design: MEP routes are geometric only; no circuit sizing, load schedules, pipe pressure-loss, drainage gradients, HVAC loads/duct sizing, fire strategy, equipment selection or code validation is performed.
- Roof geometry supports simple gable/mono-pitch/flat surfaces only; no hips, valleys, dormers, parapets, gutters, roof openings, structural framing or weatherproofing details.
- Finish takeoff is explicit-area/room-area based; wall finish assignment must use a measured wall area. No layer assemblies, substrate preparation, labor, wastage rules by trade or manufacturer system validation.
- BOQ is preliminary geometric takeoff with optional user-sourced INR rates; no Karnataka schedule-of-rates source is bundled, and no reinforcement, formwork, excavation, junction deductions or complete labor/plant/tax model is implemented.
- IFC import/export and robust DWG support remain unimplemented. Existing DXF import/export remains a limited 2D exchange path.
- Runtime bootstraps are repository-ready but require a real PostgreSQL database, digest-pinned published image, server-only identity/project adapters, same-origin reverse proxy and dedicated worker host. None were configured or deployed here.
- No benchmark, PostgreSQL integration, image build, scan, attestation, deployment or independent engineering review is claimed as executed.


- Extended deterministic DXF export to include roof footprints/ridge lines, ceiling boundaries, 3D MEP route linework and structural column/beam/foundation plan layers. This is richer geometry exchange, not IFC semantics or robust DWG/IFC round-trip.
- MEP editor now allows explicit XYZ start/end coordinates for cable, pipe, duct and drain routes and calculates their 3D geometric length. No hydraulic/electrical/HVAC/fire sizing is performed.


- Added 3D MEP route rendering by discipline, explicit XYZ route authoring and 3D DXF LINE import/export with elevation-preserving round-trip geometry tests.
- Expanded preliminary BOQ takeoff to include hosted opening counts/areas, stair connection/opening quantities and deterministic structural member volumes plus explicitly assigned density-derived mass.
- Wall finish takeoff now requires explicit measured wall area; room floor area is never silently reused as wall surface area. Room-derived finish references must match the assigned storey.


- Hardened MEP route validation: routed elements must be cable/pipe/duct/drain, contain non-zero finite 3D segments, remain connected in order within 1 µm and use metre units. Finish coats must be positive integers. BOQ rejects duplicate/invalid quantity rows and arithmetic overflow.
- Building-system editing is now routed through the editor's immutable undo/redo command history. Storey duplication clones roofs, ceilings, finish assignments and MEP routes with remapped element/room IDs; undo removes only the generated system records and refuses destructive partial removal.
- Finish authoring now offers floor, wall and ceiling surfaces. Floor/ceiling finishes can derive area from a selected room; wall finishes require explicit measured area.

- Storey duplication now remaps roof, ceiling, finish and MEP records alongside walls/rooms/openings, with corresponding undo protection and collision checks. BOQ additionally rejects aggregate subtotal overflow; routed MEP quantities reject non-finite accumulated length.


## MEP metadata validation increment (2026-11-21)

- Added discipline-specific metadata ownership: electrical metadata is rejected on non-electrical components; fluid metadata is restricted to water-supply/drainage; air metadata to HVAC; fire metadata to fire-system components.
- Electrical voltage/power/current, pipe nominal diameter/flow, HVAC airflow and fire coverage must be positive finite values when supplied. Pressure metadata remains non-negative. Electrical phase count is restricted to one or three.
- Explicit MEP quantities now require an explicit unit, preventing unitless takeoff rows from being treated as meaningful quantities.
- Added regression tests for discipline mismatch, zero physical values, invalid phase count and missing quantity units.
- These are data-integrity checks only. They do not calculate circuit capacity, pipe pressure loss, drainage gradient, ventilation demand, sprinkler spacing or statutory compliance. Tests are authored; execution remains subject to available CI/local runtime.


### Additional persisted-model validation (2026-11-21)

- Reject unsupported runtime roof-kind, finish-material unit and MEP quantity-unit values, including malformed persisted JSON that bypasses TypeScript's compile-time unions.
- Added regression coverage for each invalid enum value.
- This is schema/data-integrity hardening; it does not add roof typologies, finish assembly design or MEP engineering calculations.


## BOQ traceability and MEP screening increment (2026-11-21)

- BOQ rows now require a supported discipline/unit, non-empty item and basis, at least one source element ID, and unique non-empty source IDs. This prevents untraceable quantities entering the priced schedule.
- BOQ rates that do not reference an existing quantity row are rejected rather than silently ignored. Existing dated INR rate provenance and overflow checks remain.
- Added deterministic first-pass electrical current screening for single-phase and balanced three-phase AC using explicit real power, voltage, power factor and optional efficiency.
- Added circular-pipe mean-velocity screening from explicit volumetric flow and internal diameter.
- Results expose formulas and assumptions. These are arithmetic screening tools only: no conductor/protection sizing, voltage-drop, hydraulic pressure-loss, drainage gradient, ventilation, fire or statutory compliance is performed.
- Regression tests authored for valid calculations, invalid assumptions, numeric overflow and BOQ source traceability/orphan rates. Tests remain unexecuted in this environment; no verification pass is claimed.


## IFC4 semantic exchange and expanded preliminary BOQ (2026-11-21)

- Added an IFC4 STEP exporter for the current canonical building model. It writes an IFC project/site/building/storey hierarchy, storey decomposition, spatial containment, IfcWall, IfcOpeningElement, IfcDoor, IfcWindow, IfcSpace and IfcBuildingElementProxy instances for structural primitives, stairs, roofs, ceilings and MEP components.
- Hosted doors/windows are related to their opening voids with IfcRelVoidsElement and IfcRelFillsElement. SI metre, square-metre and cubic-metre units and a 3D model representation context are declared.
- Each supported product receives IFC property sets with source IDs and model attributes. A project-level Spatial Home Studio canonical-model property preserves the complete native model for loss-aware round-trip through this exporter/importer pair.
- IFC import currently only restores this Spatial Home Studio canonical property; generic third-party IFC import remains outstanding. Walls, hosted opening voids and door/window fills now emit simple IFC swept-solid Body representations with metric placement transforms. Structural, stair, roof, ceiling, room and MEP product geometry, native material/layer/quantity sets, and independent IFC schema/BIM-tool validation remain outstanding. IFC and auditable BOQ exports are exposed in the Building Systems editor panel.
- Expanded deterministic preliminary BOQ rows with wall centreline length, net wall volume after hosted openings, opening perimeter, stair riser/flight counts, roof projected area and roof plan perimeter.
- Added a BOQ CSV report preserving measurement basis, source element IDs, materials, sourced rate details, priced/unpriced status, exclusions and explicit PRELIMINARY_NOT_FOR_CONSTRUCTION status. Spreadsheet formula-leading text is neutralized.
- Added regression tests for IFC4 semantic entities/relationships, canonical payload round-trip, malformed references/GlobalIds, expanded takeoff and auditable CSV. Tests remain authored but unexecuted; no independent IFC validator or third-party BIM round-trip has been run.


### IFC4 geometry increment (2026-11-21)

- Added IFC4 IfcRectangleProfileDef / IfcExtrudedAreaSolid / IfcShapeRepresentation / IfcProductDefinitionShape geometry for wall prisms, hosted opening voids and door/window fills, with per-product local placements in metres.
- Corrected IFC4 spatial storey attribute ordering and added robust nested STEP argument scanning, dangling-reference and GlobalId checks, and X2 Unicode decoding for native payload round-trips.
- The exported model is still a partial IFC4 exchange: many products remain proxy-only or carry no Body representation; generic third-party IFC import and independent schema validation are not implemented.
- Editor now exposes IFC4 semantic-preview export and the full auditable preliminary BOQ CSV.
- Regression tests assert swept-solid entities, Unicode/delimiter round-trip, relationship integrity and BOQ export. Tests have not been executed.


## IFC4 discipline geometry, generic import bridge and construction BOQ (2026-11-21)

- Extended IFC4 output with schema-semantic IfcColumn, IfcBeam, IfcFooting, IfcSlab, IfcStair, IfcStairFlight, IfcRoof, IfcCovering and routed IfcCableSegment/IfcPipeSegment/IfcDuctSegment products.
- Added swept-solid prism Body geometry for structural columns, beams, foundations and rectangular slabs; roof surface tessellation for flat, mono-pitch and gable roofs; stair-flight tread-top/riser surface tessellation; and routed MEP Curve3D polylines. Geometry omissions and assumptions are surfaced in exporter warnings.
- Added rectangular SlabAssembly geometry with plan-area and geometric-volume BOQ rows. Existing structural foundations now also produce footprint/perimeter rows.
- Added explicit source-referenced ConstructionTakeoff rows for reinforcement, formwork and earthworks. These values are user-measured inputs, not inferred engineering quantities. Validation requires a supported unit/category, measurement basis, source reference and known source element IDs.
- Added optional IfcOpenShell tooling: a generic IFC-to-neutral-mesh-manifest importer retaining IFC classes, GlobalIds, storey, inherited property sets and world-coordinate tessellation; and a schema/EXPRESS validation plus write/re-open round-trip script.
- Generic manifest import is not yet integrated into the editable Spatial Home Studio BuildingModel. The bridge deliberately preserves arbitrary external IFC products rather than fabricating native parametric walls/rooms/structure.
- External validation scripts and TypeScript regression tests are authored but unexecuted. No schema validation, third-party BIM round-trip or geometry-engine import is claimed. Engineering outputs remain preliminary and not for construction.


## IFC4 interoperability and expanded preliminary construction BOQ (2026-11-21)

- IFC export now emits metric swept-solid bodies for structural columns, beams, foundations and slabs; triangulated roof surfaces; stair-flight tread/riser surfaces; authored stair-landing top surfaces; and routed cable, pipe and duct curves. Structural source IDs, section/material references, MEP discipline/kind/nameplate metadata and roof/slab attributes are preserved in property sets.
- MEP device kinds now map to discipline-specific IFC4 classes where available (distribution boards, light fixtures, outlets, switching devices, pumps, tanks, valves, sanitary terminals, unitary equipment, air terminals, fans, sensors, alarms and fire-suppression terminals) rather than all being generic proxies. Non-routed devices still have no Body geometry.
- Generic IFC4 import is available in the editor and domain layer. It conservatively imports metre-based IfcBuildingStorey hierarchy and vertical rectangular IfcWall swept solids, resolves supported nested local placements, preserves explicit elevations, and warns/skips unsupported or ambiguously contained geometry. It does not invent openings, spaces, stair, structural, roof, ceiling, finish or MEP objects.
- Added an IfcOpenShell validation script at `scripts/validate-ifc4.py` for EXPRESS/schema validation plus write/reopen serialization round-trip, and usage/scope guidance in `docs/IFC4_INTEROPERABILITY.md`. This validation has not yet been run; no schema-conformance or external BIM round-trip success is claimed.
- BOQ now includes foundation geometric volume in addition to slab area/volume and foundation footprint/perimeter. The Building Systems editor exposes source-referenced, user-measured reinforcement, formwork and earthwork takeoffs with explicit units, basis, source element IDs and document/revision reference. No incomplete-model-derived rebar, formwork or excavation quantities are fabricated.
- Generic IFC import replaces the active project and resets its undo/redo history; the import is deliberately limited and must be reviewed and completed before use.
- All IFC geometry, imported models, quantities and costs remain preliminary and not for construction. No structural adequacy, code compliance, geotechnical design or quantity certification is implied.
- Added tests for generic IFC4 wall/storey import, non-metre rejection, structural geometry semantics, stair landings, discipline-specific MEP entities, foundation volume and project-history reset. Tests remain authored but unexecuted.


### IFC import and BOQ follow-through (2026-11-21)

- Added `src/domain/ifc4-generic-import.ts` and an editor file-import action. The importer validates IFC4 STEP entity syntax, duplicate IDs, dangling references, rooted GlobalIds and SI metre units. It imports storey elevations and supported vertical rectangular `IfcWall` swept solids, including supported nested local placements. It refuses ambiguous multi-storey wall containment and reports unsupported elements rather than fabricating native objects.
- Importing a generic IFC replaces the active project and deliberately clears prior-project undo/redo history. Only storeys and supported walls are converted to editable native elements; generic openings/fills, spaces, arbitrary profiles, mapped representations, structural members, stairs, roofs, ceilings, materials, finishes and MEP are not yet converted.
- IFC4 export now includes semantic MEP device classes and stair landing top-surface tessellation in addition to previously documented structural, roof, stair-flight and routed MEP geometry. Landing thickness and other omitted construction detail remain explicit limitations.
- Added an independent IfcOpenShell EXPRESS validation and write/reopen script. It has not been executed, and no schema-validity or external BIM round-trip pass is claimed.
- Added geometric foundation volume to preliminary BOQ. Added editor entry for user-measured reinforcement, formwork and earthwork quantities with source model element, unit, basis and source document/revision reference. These are auditable measured inputs, not inferred design quantities.
- All imported/exported geometry, takeoffs and costs remain preliminary and not for construction. Tests are authored but not executed.

## PyNite authored member-end release-mask consistency (2026-11-22)

- Corrected the TypeScript PyNite model-plan serializer so connection type is retained as semantic provenance and never expands the explicit local rx/ry/rz release flags.
- Added a fail-closed serializer error when a member end is labelled pinned but has no explicitly authored rotational release.
- Corrected the Python worker's independent plan validation to enforce the same rule and compare all twelve PyNite release flags against the exact authored start/end flags.
- Added TypeScript and Python regressions for a partial pinned release, no-release rejection, stale all-axis expansion rejection and the exact flags passed to FEModel3D.def_releases.
- **Verification not executed:** latest branch-triggered PyNite worker run [45030205341](https://github.com/codeforgeacademy28/spatial-home-studio/actions/runs/45030205341) exposed no job records; application CI [45030206534](https://github.com/codeforgeacademy28/spatial-home-studio/actions/runs/45030206534) failed with steps null and no runner logs. No typecheck, Vitest, Python unittest, dependency audit or production build is claimed. Actions retries remain deferred under the documented quota exhaustion.
- This is a deterministic input-mapping correction only. It does not establish solver parity, member capacity, structural adequacy, code compliance or construction safety. Qualified structural-engineer review remains mandatory.

## PyNite independent global/member equilibrium audit (2026-11-23)

- Added a TypeScript result-boundary audit that recomputes global applied-load resultants from the submitted canonical SI plan and the exact selected load-combination factors, then compares them with returned support reactions.
- Added per-member free-body force/moment residuals from returned global end actions plus independently integrated member point and linearly varying distributed loads. Global moments use the first submitted node as a deterministic local reference point, recorded in the diagnostic to avoid large absolute-coordinate offsets.
- Distributed-load first moments are integrated directly, including sign-changing loads with zero net resultant; no undefined centroid is used.
- Added scale-aware numerical consistency tolerances (1e-4 N / 1e-4 N·m absolute floors plus 1e-8 relative scale). Residuals and pass flags are exposed; failed balance is not promoted to structural safety.
- Added focused fixtures for factored axial load, nodal moment arms, member point loads, varying distributed loads, zero-resultant sign-changing loads, deliberately unbalanced global/member actions, empty-frame rejection and large-coordinate translation invariance.
- Verification not executed: the new Vitest cases and existing suite remain authored/unverified because the PR #139 Actions quota/runner deferral is documented. No typecheck, Vitest, audit or production build is claimed.
- The audit is a statics consistency check, not an independent solver benchmark or design check. Conditioning, independent internal-mechanism detection, displacement parity, member capacity, serviceability, buckling/P-Delta, seismic/wind and code checks remain outstanding. Qualified structural-engineer review remains mandatory.
### PR #273 CI outcome (2026-11-23)

- Run 45201808643 completed with failure; verify job 137786976799 had steps=null and the job-step endpoint returned an empty array.
- No checkout, dependency installation, typecheck, Vitest, dependency audit or production build was observed. This is an execution blocker, not evidence of code-level test failure or success.
- No manual Actions rerun was triggered because the repository's documented quota/runner deferral remains in force.
### Latest code-bearing PR #273 workflow (2026-11-23)

- Run 45202268200 completed with failure; verify job 137788565882 had steps=null, the job-step endpoint returned an empty array, and logs_url was null.
- No typecheck, Vitest, audit or build command ran. The latest docs-only branch head has no workflow run attached in the inspected commit response.
- No manual retry was triggered under the documented Actions quota/runner deferral.
### Latest PR #273 head CI (2026-11-23)

- Run 45202400604 for head d30b8bc5a6b540078261e124cc16d0ccadbd212e completed with failure.
- Verify job 137789027782 had steps=null; its job-step endpoint returned an empty array and logs_url was null. No typecheck, Vitest, audit or build ran.
- No manual Actions retry was triggered.

## Structural solver numerical-diagnostic correction (2026-11-24)

- Hardened `estimateEquilibratedConditionNumber1` in `src/domain/linear-static-frame-solver.ts`: diagonal equilibration now computes `sqrt(Kii) * sqrt(Kjj)` instead of `sqrt(Kii * Kjj)`, avoiding an intermediate overflow/underflow for finite stiffness scales. Non-finite equilibrated entries now return an unresolved (`Infinity`) estimate rather than flowing into LU.
- Added a deterministic 2×2 regression at global scales 1e200 and 1e-200. Both cases should reduce to `[[1, 1/8], [1/8, 1]]` and return the exact induced 1-norm condition number 9/7.
- Verification in this run: source/test edits and documentation were committed to a feature branch. GitHub Actions has a persistent pre-runner failure and the local environment cannot resolve `github.com`; therefore the new Vitest case, typecheck, full suite, audit and production build have **not executed**. No pass is claimed.
- No runtime/development dependency changed. PyNiteFEA remains an isolated Python reference candidate pinned to immutable MIT source revision `88787712a4b0ff2269d266dbef75612e7f8802a9`; no browser solver candidate was newly selected or integrated.
- Remaining gaps: execute the PyNite and in-repository analytical suites; compare independent closed-form and second-engine results; validate worker deployment/attestation and live PostgreSQL execution; independently characterize mechanisms/conditioning under representative building scales; obtain qualified structural-engineer review. This diagnostic does not establish structural adequacy or code compliance.


## Reduced-stiffness definiteness diagnostic (2026-11-25)

- Added a symmetric diagonal-equilibration and Cholesky preflight before the experimental dense frame LU solve.
- The preflight rejects non-symmetric reduced stiffness, materially indefinite stiffness, zero diagonal DOFs and zero/near-zero dimensionless Cholesky pivots. This adds a fail-closed screen for invalid stiffness assembly and internal mechanisms that a general LU solve could otherwise solve when the matrix is nonsingular but indefinite.
- Added numerical result fields for minimum equilibrated Cholesky pivot and maximum relative equilibrated symmetry residual. The existing stability status remains not-certified.
- Five focused matrix fixtures are authored: positive-definite, indefinite, singular/near-mechanism, asymmetric and extreme-scale cases. No execution is claimed; GitHub Actions runner failures remain a blocker.
- This is a numerical preflight only. It does not prove global stability, member capacity, serviceability, buckling resistance, second-order adequacy or code compliance. PyNite remains a separate unexecuted reference worker and qualified structural-engineer review remains mandatory.


## No-free-DOF numerical diagnostic semantics (2026-11-26)

- Corrected empty reduced-system reporting. When every authored DOF is restrained, the reduced matrix has dimension zero and no LU/Cholesky factorization or condition estimate is performed.
- Replaced prior synthetic `1` sentinels with `null` for minimum LU pivot, minimum equilibrated Cholesky pivot, maximum symmetry residual, and equilibrated 1-norm condition estimate. Added `reducedSystemFactorizationStatus` with explicit `not-applicable-no-free-dofs` state; method/note strings explain the skipped calculations.
- Kept the constrained-displacement/reaction recovery path intact. A zero-free-DOF result is not a structural-safety or adequacy finding.
- Extended deterministic analysis CSV with the factorization status, Cholesky pivot, symmetry residual and method; not-applicable numeric values are blank cells, not zero.
- Added focused regressions for an all-restrained two-node frame, empty matrix helpers, CSV column alignment and null export semantics.
- Tests are authored but not executed in this environment. The latest inspected CI runs for PRs #96–#98 and #277 failed before runner allocation with empty/null step lists; no typecheck, Vitest, audit or production build was run. No passing verification is claimed.
- No dependencies or solver selection changed. PyNiteFEA remains an isolated MIT-licensed reference worker pinned to immutable source revision `88787712a4b0ff2269d266dbef75612e7f8802a9`; its numerical benchmarks remain unexecuted. Qualified structural-engineer review remains mandatory.


## Symmetrically equilibrated reduced-system solve (2026-11-27)

- Changed the experimental 3D frame solver to solve K u=f in symmetric diagonal-equilibration coordinates: D=diag(sqrt(Kii)), A=D^-1 K D^-1, g=D^-1 f, solve A y=g, then recover u=D^-1 y.
- The same equilibrated stiffness is now the basis for the Cholesky preflight, condition estimate and dense scaled-partial-pivot LU solve. Reactions/member actions continue to use the original global stiffness, original applied loads and recovered SI displacements.
- Added deterministic rejection for malformed/non-finite reduced systems, unsafe stiffness scaling, non-finite equilibrated loads and non-finite unscaled displacement recovery. No matrix regularization or silent repair is performed.
- Added reducedSystemSolveMethod to numerical diagnostics and the CSV export. The pivot note now identifies that the minimum elimination pivot is measured on the equilibrated reduced system. Empty systems continue to report the solve method as not applicable.
- Added a cantilever regression that scales elastic modulus and applied load together by 1e140 and 1e-140 and checks that the physical displacement remains unchanged. Added negative regressions for equilibrated-load overflow and non-finite physical displacement recovery, plus CSV metadata assertions for the solve method.
- Verification status: code/test/documentation changes are committed to a feature branch. GitHub Actions is currently unable to allocate a runner on the inspected PR heads; therefore the new Vitest cases, typecheck, full test suite, dependency audit and production build have not executed. No pass is claimed. The independent arithmetic transformation is exact by substitution, but it is not a substitute for running the implementation.
- No dependency or solver selection changed. PyNiteFEA remains an isolated MIT-licensed reference worker pinned to immutable source revision 88787712a4b0ff2269d266dbef75612e7f8802a9; its real-engine benchmarks remain unexecuted. npm and Python runtime lockfiles remain outstanding.
- Remaining gates: execute repository and worker suites when Actions runners are available; compare PyNite and in-repository solver results against closed-form axial/cantilever/simply-supported and frame benchmarks; verify representative mixed-stiffness models and worker deployment; obtain qualified structural-engineer review. This solver remains experimental and does not establish structural adequacy or code compliance.


## Underflow-safe symmetric equilibration (2026-11-28)

- Added fail-closed detection when a non-zero reduced SI load becomes exactly zero during the D^-1 f transformation (UNDERFLOW_EQUILIBRATED_LOAD).
- Added fail-closed detection when a non-zero equilibrated solution component becomes exactly zero while recovering physical SI displacement (UNDERFLOW_RECOVERED_DISPLACEMENT).
- This prevents a transformed system from silently dropping an authored non-zero load or returning a zero displacement after representational underflow. Exact zero loads/responses remain valid; no arbitrary engineering minimum threshold is introduced.
- Added two beam-model regressions using finite inputs that target the load-scaling and displacement-recovery underflow paths. The fixtures are authored but not yet executed.
- No dependencies or solver candidates changed. The external PyNite worker remains an isolated MIT reference implementation; real-engine closed-form parity and artifact provenance remain unverified.
- The latest observed CI runs for PRs #96, #97, #98 and #281 all failed before any runner step (steps: null, logs_url: null). Typecheck, Vitest, dependency audit, production build and browser/integration tests have not executed. No pass is claimed.
- Remaining work: execute the new regressions and full repository suite when a runner is available; run PyNite axial/cantilever/simply-supported and frame parity benchmarks; complete reproducible npm/Python lockfiles and worker attestation; obtain qualified structural-engineer review. This guard does not establish structural adequacy or code compliance.


- **2026-11-29 — finite global assembly/result guards:** the experimental 3D frame solver now rejects non-finite global stiffness and accumulated load entries before support reduction, so fully restrained models cannot bypass those checks. It also rejects non-finite (K u-f) residuals before reaction mapping and non-finite global force/moment resultants before result construction. Stable errors are `NON_FINITE_GLOBAL_STIFFNESS`, `NON_FINITE_GLOBAL_LOAD`, `NON_FINITE_GLOBAL_RESIDUAL` and `NON_FINITE_GLOBAL_EQUILIBRIUM_RESULTANT`. Added two focused regressions for finite-input stiffness accumulation overflow and finite nodal-load accumulation overflow. Tests are authored but unexecuted; current GitHub Actions runs have failed before executing steps, and local typecheck/test/build are not verified. No dependency or solver candidate changed. The solver remains experimental and requires qualified structural-engineer review.


## Structural solver validation increment — pinned PyNite simply-supported beam reference (2026-11-30)

- Added a real-engine PyNiteFEA 3.2.1 regression for a 4 m simply-supported beam under full-span uniform load, split into two 2 m members to expose the exact midspan node response.
- The fixture checks closed-form support reactions, midspan deflection and moment, zero support end moments, and global force/moment balance. A single global RX restraint removes the otherwise free torsional rigid-body mode without prescribing in-plane end bending moments.
- Updated the PyNite input-mapping and benchmark documentation plus worker README coverage. Pinned source remains 88787712a4b0ff2269d266dbef75612e7f8802a9 (MIT); no dependency or solver implementation changed.
- The benchmark is authored but not executed in this run. GitHub Actions must run the dedicated worker workflow against the immutable source before any real-engine pass is claimed. The application typecheck, Vitest suite, production build, OpenSeesPy parity and PostgreSQL integration remain unverified for this new head.

## CI npm Arborist remediation (2026-12-01)

- Inspected the latest available repository CI log for PR #288: run [46572686816](https://github.com/codeforgeacademy28/spatial-home-studio/actions/runs/46572686816), job 142387402466. Runner setup, checkout and Node setup succeeded; Node was v22.23.5, bundled npm was 10.9.9, and the dependency-install step failed with "Cannot read properties of null (reading 'edgesOut')". Audit, typecheck, Vitest and production build were skipped.
- Confirmed the upstream npm CLI issue [#9787](https://github.com/npm/cli/issues/9787): the Arborist peer-resolution failure affects npm 10 and the fix is in npm 11. Pinned npm CLI 11.21.3 (released 2026-11-17, bundles Arborist 9.9.4) with Node 22.23.5; the npm manifest engine range ^20.17.0 || >=22.9.0 includes this Node version.
- Updated application CI and the Node-based jobs in the PyNite worker workflow to install and assert the exact npm CLI version before dependency installation. Added docs/CI_TOOLCHAIN.md and worker README guidance.
- **CI evidence:** PR #289 run [46665471666](https://github.com/codeforgeacademy28/spatial-home-studio/actions/runs/46665471666) passed Node 22.23.5 setup, npm 11.21.3 installation/version assertion, dependency installation (164 packages), and both audit steps (0 vulnerabilities). Typecheck then failed with TS1005 at src/domain/building-systems.test.ts:178 due to a missing closing parenthesis in an existing BOQ test; Vitest and production build were skipped. PR #290 applies the one-character syntax correction on a separate follow-up branch; its rerun remains pending. No typecheck, test, build or solver benchmark pass is claimed yet.
- **Reproducibility gap remains:** package.json still has version ranges and no committed npm lockfile exists on this branch. This change pins Node/npm tooling but does not lock the application dependency graph; generate and review a lockfile, then use npm ci, before claiming reproducible JavaScript installs.
- PRs #96, #97 and #98 remain open/draft/unmerged with their original bases and heads. Their latest inspected workflow runs (44859847276, 44859861438 and 44859877712) failed before exposing executable steps; earlier successful runs are historical only.
- No solver candidate, structural model contract, solver mathematics or human engineering review gate changed. The in-repository solver and PyNite reference worker remain experimental; qualified structural-engineer review remains mandatory.

## CI-exposed BOQ test syntax correction (2026-12-01)

- After the npm 11.21.3 remediation allowed dependency installation and audit to complete, application CI reached TypeScript typecheck and exposed TS1005 at src/domain/building-systems.test.ts:178.
- Corrected the missing closing parenthesis in the overflowing BOQ subtotal assertion. The expression and test intent are unchanged; no production BOQ implementation was modified.
- This is a minimal follow-up on a separate branch stacked on the CI toolchain PR #289, preserving that PR's focused scope.
- **Verification pending:** the correction is committed, but the new PR's typecheck, Vitest suite and production build must execute before it can be called verified. No test pass is claimed.

## CI typecheck regression repairs (2026-12-01)

- After the BOQ test syntax correction, application CI run [46666005333](https://github.com/codeforgeacademy28/spatial-home-studio/actions/runs/46666005333) passed Node/npm pinning, dependency installation and audit (0 vulnerabilities), then reached TypeScript typecheck and reported 13 errors in four files: App.tsx, ifc4-generic-import.ts, ifc4.ts and pynite-worker-protocol.test.ts.
- Corrected the remote analysis selection decoder's return type to exclude its local string shorthand, guarded the nullable condition estimate before formatting it in the UI, explicitly typed recursive IFC placement results, copied readonly IFC route tuples into mutable serializer arrays, and routed an intentionally invalid worker-plan test fixture through unknown before its negative cast.
- These changes are type-contract corrections; the IFC coordinate math and runtime model data are unchanged, and the protocol test still exercises runtime rejection of a wrong source revision.
- **Verification pending:** the fixes are committed on a separate follow-up branch stacked on PR #290. A new CI run must confirm typecheck, then execute Vitest and production build. No pass is claimed.

## Scale-independent structural load validation (2026-12-01)

- PR #291 CI run [46666704841](https://github.com/codeforgeacademy28/spatial-home-studio/actions/runs/46666704841) passed Node/npm pinning, dependency installation, both audits (0 vulnerabilities) and TypeScript typecheck. Vitest then reported 496 passing and 8 failing assertions across 15 failing files; production build was skipped.
- Three failing structural solver regressions (extreme common stiffness/load scaling, equilibrated-load underflow and recovered-displacement underflow) were rejected earlier by structural model validation because it reused the absolute geometric epsilon 1e-9 as a load-intensity threshold.
- Changed load non-zero validation to exact component comparison after finite-value checks. This preserves all finite non-zero authored SI loads for numerical analysis, while exact-zero load vectors remain invalid. The solver's explicit underflow/overflow guards remain responsible for representability failures.
- Added a direct model-validation regression for a finite 1e-200 N nodal force, and documented the dimensional/scaling rationale in the structural adapter contract.
- **CI verification:** PR #292 run [46667463082](https://github.com/codeforgeacademy28/spatial-home-studio/actions/runs/46667463082) passed npm 11.21.3 pinning, dependency installation, both audits (0 vulnerabilities) and TypeScript typecheck. Vitest reported 500 passed and 5 failed assertions; 14 files failed overall because nine Node server .mjs tests were incorrectly discovered by Vitest as empty suites and five unrelated source tests failed. All 41 tests in linear-static-frame-solver.test.ts passed, including the three extreme-scale/underflow regressions, and all 12 tests in structural-model.test.ts passed, including the new 1e-200 N case. Production build was skipped because Vitest failed; the pinned PyNite Python worker suite did not run in this application CI job. The load-validation correction is verified by its focused suites, but overall CI remains failing. No production build or real PyNite benchmark pass is claimed.

## Pinned PyNite simply-supported midspan point-load benchmark (2026-12-01)

- Added a real PyNite 3.2.1 worker test for the existing closed-form Fixture C: a 4 m simply supported beam split into two 2 m members with a shared centre node and a nodal point load. The authored load is -2,000/1.5 N; the existing combination factor 1.5 yields the 2,000 N analysis load.
- The test checks both 1,000 N support reactions, -0.0011111111111111111 m midspan deflection, zero centre rotation, zero support bending moments, 2,000 N·m moments at both adjacent centre member ends, vertical force equilibrium and moment equilibrium.
- Added .github/workflows/pynite-benchmarks.yml with a feature/pynite-* branch-push trigger and a Python-only job. It checks out PyNite at immutable SHA 88787712a4b0ff2269d266dbef75612e7f8802a9, verifies the MIT license marker, installs exact NumPy/SciPy/Matplotlib/PrettyTable versions using binary wheels and runs workers/pynite/test_worker.py independently of npm/TypeScript checks.
- The default main branch does not contain the older .github/workflows/pynite-worker.yml, so its pull_request trigger is not available for these stacked drafts. The new push trigger is intentionally scoped to PyNite feature branches and relevant paths so the pinned Python benchmark suite can execute without merging anything into main.
- **CI execution:** PyNite workflow run [46668964012](https://github.com/codeforgeacademy28/spatial-home-studio/actions/runs/46668964012) checked out the immutable PyNite source revision, verified the MIT license marker, installed all pinned Python dependencies and ran 35 worker tests. Thirty-four passed, including the existing simply-supported uniform-load benchmark; the new midspan point-load test failed because the node-load protocol requires the key magnitude, not magnitudeN. The test input was corrected in commit 3307606c78a7c8e39c4807c4456dc74de3e4e656; a fresh run is pending.
- The new workflow was triggered for the PR, so no merge into main is needed merely to observe this run. The earlier no-run observation was made before PR creation and is superseded. No PyNite result for the new point-load fixture is claimed until the corrected run passes.


## PyNite load-case selection regression correction (2026-12-01)

- The final PR #293 application CI run [46669290831](https://github.com/codeforgeacademy28/spatial-home-studio/actions/runs/46669290831) completed dependency installation, both audit steps and strict TypeScript typecheck successfully, then failed in Vitest: 500 tests passed and 5 assertions failed; 14 test files failed overall because nine Node server `.mjs` files were also discovered by Vitest as empty suites. Production build was skipped.
- One source failure was `src/domain/pynite-fea-3-2-1-model-plan.test.ts`: its direct LC-A load-case selection changed the selected factor from the ULS combination's -0.5 to 1 but reused load rows whose `factorApplied` and applied vectors still represented -0.5. The production validator correctly rejected that inconsistent input.
- Corrected the test fixture to rebuild its LC-A nodal-moment and member-point-load rows with factor 1 and unscaled source vectors. The test now asserts the resulting PyNite load operations, not only the selection identity. Existing negative tests for stale factor provenance remain unchanged.
- No production solver, model contract or load conversion logic changed. This is a correction to the test's adapter input construction and a clarification of the documented selection contract.
- **Actual PyNite worker verification:** PR #293's dedicated workflow run [46669292006](https://github.com/codeforgeacademy28/spatial-home-studio/actions/runs/46669292006) succeeded on head `b9629ba70bd751851cebb9cdf9ebbfc9196058b3`. Immutable PyNite source revision and MIT marker checks passed, pinned Python dependencies installed, and all 35 worker tests completed successfully. This is real-engine worker evidence for the existing fixtures, not application Vitest or production-build evidence.
- **PR #294 CI result:** run [46670768462](https://github.com/codeforgeacademy28/spatial-home-studio/actions/runs/46670768462) completed dependency installation, both audit steps and TypeScript typecheck successfully. The focused `pynite-fea-3-2-1-model-plan.test.ts` suite passed all 38 tests, including the corrected direct load-case selection case. Overall Vitest reported 501 passed / 4 failed assertions; 13 files failed because nine Node server `.mjs` files were mis-discovered as empty Vitest suites and four unrelated source test files failed (DXF export, storey-duplication undo, project-storage validation and structural-analysis client). Production build was skipped. The separate PyNite workflow [46670768595](https://github.com/codeforgeacademy28/spatial-home-studio/actions/runs/46670768595) passed all 35 real-engine worker tests.


The PR #294 application CI run reduced the source-level failing assertions from five to four and confirmed the complete 38-test PyNite model-plan suite passes. Remaining application test failures are outside this focused load-case fixture correction; the production build remains unverified because Vitest fails earlier in the workflow.


## 2026-12-02 — Partial-span linearly varying PyNite load benchmark (verified in pinned worker CI)

- Added a real PyNiteFEA 3.2.1 cantilever benchmark for a global-FY linearly varying distributed load applied only over 1 m to 3 m of a 4 m member. The authored intensities are -500/1.5 and -1,500/1.5 N/m with the existing explicit 1.5 combination factor.
- Added independent integration references for the 2,000 N downward resultant, 13,000/3 N m root moment, -0.006652777777777778 m free-end vertical displacement and -0.002083333333333333 rad free-end rotation. The test also checks support force and moment equilibrium.
- Updated `docs/STRUCTURAL_REFERENCE_BENCHMARKS.md` with the load function, SI units, influence-function derivation, tolerances, pinned PyNite source revision and explicit limitations.
- Dedicated PyNite workflow push run [46894223888](https://github.com/codeforgeacademy28/spatial-home-studio/actions/runs/46894223888) and PR run [46894265067](https://github.com/codeforgeacademy28/spatial-home-studio/actions/runs/46894265067) both completed successfully on this head. Each verified immutable source revision `88787712a4b0ff2269d266dbef75612e7f8802a9`, checked the MIT marker, installed the pinned Python dependencies and passed all 36 worker tests; the new partial-span varying-load test is explicitly `ok`.
- Application CI PR run [46894265102](https://github.com/codeforgeacademy28/spatial-home-studio/actions/runs/46894265102) completed with failure after install, both audit steps and TypeScript typecheck passed. Vitest reported 501 passed / 4 failed tests and 9 Node `.mjs` files as empty suites (13 failed files / 52 passed files overall); production build was skipped. The four source-level failures remain in DXF export, storey-duplication undo, project-storage validation and the structural-analysis client. This increment changes no TypeScript application code and does not resolve those application failures.
- Legacy `.github/workflows/pynite-worker.yml` push run [46894220276](https://github.com/codeforgeacademy28/spatial-home-studio/actions/runs/46894220276) concluded failure but returned no jobs or step logs; the cause cannot be established from the available run data.
- Remaining gates: resolve application test failures and Vitest discovery; investigate the empty legacy workflow run; obtain an independent second-engine comparison and qualified structural-engineer review. No structural adequacy or code compliance is claimed.



## 2026-12-03 — Full-span triangular PyNite load benchmark (execution pending)

- Added a real-engine regression for a 4 m cantilever under a full-span triangular global-FY load, zero at the fixed i-end and -1,500 N/m at the free j-end after the explicit 1.5 combination factor.
- Independent references: 3,000 N vertical reaction, 8,000 N m fixed-end moment, -0.0146666666666667 m free-end displacement and -0.005 rad free-end rotation. The regression also checks force and root-moment equilibrium.
- Complements the verified partial-span varying-load fixture by covering a full-span profile and exact zero-intensity endpoint. No production solver or dependency changed.
- New test and docs are committed on a branch stacked on PR #302; execution on the new head is pending. Prior 36/36 worker pass does not verify this increment. Application build and full suite remain separate gates.
- PyNite remains pinned to immutable MIT source revision 88787712a4b0ff2269d266dbef75612e7f8802a9. This is benchmark evidence only; qualified engineering review remains mandatory.


## 2026-12-04 — Full-span triangular-load benchmark blocked by axis/result discrepancy

- Re-read final-head Actions logs. The pinned worker environment installed and source identity checks passed, but Fixture H failed: measured tip Y displacement was -0.009777777777777785 m versus independent Euler–Bernoulli reference -0.014666666666666666 m. The worker statics table also showed unexpected non-zero components beyond the intended global-FY load. Cause is not isolated; investigate PyNite member-local axes, distributed-load direction semantics, adapter transformation and result component mapping before changing the oracle or accepting results.
- Worker suite: 36 passed, 1 failed (37 total). Application CI: install/audit/typecheck passed; Vitest 501 passed / 4 failed plus nine Node .mjs empty-suite discoveries; production build skipped. Exact runs are linked in docs/STRUCTURAL_REFERENCE_BENCHMARKS.md.
- Fixture H remains a failing regression intentionally. Do not weaken its tolerance, rewrite expected values from solver output, or describe it as verified. No runtime solver code changed in this audit increment.
