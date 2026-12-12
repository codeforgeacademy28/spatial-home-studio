# Implementation status

Last updated: 2026-12-12

## Current state (2026-12-12)

- `master` now contains the architectural systems, MEP, BOQ and IFC code, not only merge ancestry. The systems panel is mounted in the studio shell, `building.replace` edits the whole model with undo/redo, and system roofs and MEP runs are drawn in the 3D view.
- A systems edit is validated before it commits. An invalid roof, MEP, finish or slab collection is rejected and the message appears in the editor error line.
- The systems panel can remove authored roofs, ceilings, finishes, MEP components and measured takeoffs.
- The preliminary BOQ export accepts session-only, source-referenced rates; priced and unpriced lines are labelled and unpriced lines stay blank. Rates are not saved with the project.
- The project can be downloaded as a versioned JSON file. The previous Share button did nothing and was removed; there is no sharing service.
- CI runs the required-content guard, the browser unit tests, the `server/` Node tests, the production build and the dependency audit.
- Verification for this state is local: `npx tsc --noEmit`, `npx vitest run`, `node --test server`, `npm run check:content` and `npx vite build`. GitHub Actions has not run on this commit yet. Browser checks were manual.
- Still outstanding: unknown IFC round trips against third-party applications, the remote PyNite panel (needs sign-in, a project ID and a database), device/browser acceptance on real hardware, and qualified engineering review.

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

- Added a computed floating-point inverse 1-norm condition diagnostic from all LU inverse columns on the diagonally equilibrated reduced stiffness matrix, with unresolved/high (>= 1e10) warning metadata.
- The value is a floating-point condition diagnostic, not a rigorous error bound, stability certificate or solver acceptance gate. Known-spectrum 2x2 fixtures verify exact equilibrated condition numbers 3 and 19; malformed and singular matrices return an unresolved estimate.


## Frame solver benchmark and singular-diagnostic follow-up (2026-11-10)

- Added independent closed-form regression fixtures for a simply supported beam under full-span uniform load and a fixed-fixed beam under full-span uniform load, including deflections, reactions, support moments, internal member-action continuity and global equilibrium.
- Added a synthetic axial series-chain fixture with a 10¹⁰ axial-stiffness ratio to exercise the high-condition warning after diagonal equilibration.
- Singular/mechanism solver errors now include the condition estimate, estimator identity and a non-certifying warning in structured error details; rejected systems still return no displacements or reactions.
- Extended solver-candidate review with Stabileo: browser Rust/WASM and 2D/3D frame/truss scope are attractive, but its repository declares AGPL-3.0 and does not document a standalone TypeScript/npm solver API. It is not integrated.
- GitHub Actions run 42831296463 passed on code-bearing commit c94598e292ad557848b14b4970103bf00fe769a8: dependency install/audit (zero vulnerabilities), TypeScript typecheck, 44 test files / 339 tests, and production build (2,178 modules, 6.85 s). Vite emitted its existing >500 kB chunk advisory; Node punycode and Actions Node 20 deprecation warnings were non-fatal. A documentation-only verification record follows this code-bearing commit.
- Remaining: broader matrix-spectrum and large-system validation, independent reference-engine comparison on identical models, sparse solving, browser worker/performance tests and qualified engineering review.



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

## Complete solver audit metadata in CSV (2026-11-10)

- Extended each exported row with the solver engine and status, exact condition-estimate method, conditioning warning, scaled-pivot interpretation note and the solver's explicit limitation list.
- Export now includes the maximum free-DOF force/moment residuals and each component of the global force and moment residual vectors, in addition to their magnitudes and pass/tolerance flag.
- The audit fields are repeated on node/member rows so filtering or extracting individual records does not detach engineering limitations and diagnostics from the result record. The metadata-only row remains available for an analysis with no entity rows.
- CSV schema remains deterministic with fixed-width records; identifiers and audit text are quoted and formula-neutralized, while non-finite numeric values fail closed.
- This improves traceability only. It does not add independent validation, code checking, engineering approval or a structural safety claim.


## Structural reference benchmark verification update (2026-11-11)

- Added solver-level regression comparisons for simply supported and fixed-fixed full-span uniform-load beams against separately implemented closed-form oracle functions and public reference equations.
- Verified vertical support reactions, simply-supported zero end moments, fixed-end moment magnitudes, a statics-derived simply-supported midspan moment, zero-free-DOF fixed-fixed handling and global equilibrium.
- Recorded fixture inputs, sign conventions, assumptions, source provenance and comparison tolerances in `docs/STRUCTURAL_REFERENCE_BENCHMARKS.md`.
- This is analytical reference verification for two beam cases only. Independent second-solver comparison, portal/multi-storey frame fixtures, browser/device acceptance and qualified structural-engineer review remain outstanding.


## Structural midspan point-load verification increment (2026-11-11)

- [x] Added a two-element simply supported beam regression fixture with a centre-node point load.
- [x] Compared both support reactions, centre-node displacement and adjacent member-end moment magnitudes against an independent closed-form oracle.
- [x] Checked reaction sum against applied load and required global equilibrium.
- [ ] Pin and validate an independent reference solver in an isolated CI harness.
- [ ] Add portal/multi-storey cross-solver fixtures and qualified engineering review.


## Room coverage region-collection validation (2026-11-12)

- Target floor regions and each room's multi-region geometry are checked for positive-area overlap before coverage arithmetic. Union operations can no longer hide overlapping polygons or double-count target area.
- Edge-adjacent regions and an island strictly inside a parent region's hole remain valid; regression tests cover both cases.
- Added regression cases for overlapping target regions, overlapping regions within one room, valid nested islands and adjacent target partitions.
- Existing `polyclip-ts` is reused; no dependency changes.
- Browser/device acceptance and the broader joined-wall/room coverage checklist remain outstanding.


## Interior member point-load reference increment (2026-11-12)

- [x] Added `cantileverMemberPointLoadClosedForm` as an independent SI oracle for a transverse point load at a normalized member position.
- [x] Compare solved tip displacement and rotation, fixed support shear and moment, recovered member-start local moment, and global equilibrium residuals.
- [x] Reject non-finite or out-of-span oracle position ratios.
- [ ] Validate the same member point-load case against a separately executed reference solver and extend to rotated/multi-member models.


## Finite-height joined wall-solid collision (2026-11-13)

- Added a validated collision snapshot built from opening-aware wall-volume layers. It checks region/solid correspondence, layer elevations, volume accounting and the stitched external shell before publishing a reusable copied/frozen snapshot.
- Added `queryWallSolidCylinderCollision` for a finite-height vertical circular cylinder translated linearly through joined wall regions. The body path is clipped to each layer's exact vertical-overlap parameter interval before continuous swept-disc testing.
- Added regression coverage for joined-cross tunnelling, elevated wall filtering, vertical movement, hosted-door clearance, jamb clearance, window sill blocking, courtyard-hole clearance, malformed solid metadata, layer ordering, invalid body inputs and input-order determinism.
- The geometry primitive is not yet integrated into the walkthrough controller. The existing controller path remains the prior 2D swept-disc query with vertical filtering. Rounded capsule end-caps, slabs/ceilings, stairs, rails and overhead-solid collision remain outstanding.
- No new runtime or development dependency was added. Browser/device acceptance remains outstanding.


## Finite-height walkthrough controller integration (2026-11-13)

- Replaced eye-elevation-only 2D collision filtering with finite-height vertical-cylinder sweeps against validated wall-solid collision models.
- Check all storeys with walls on every body sweep so stair transitions and vertical movement cannot pass through an adjacent storey's wall band.
- Keep bounded stair-following substeps, but test each substep continuously in plan and elevation; preserve deterministic axis sliding.
- Pass the active editable `BuildingModel` into `WalkthroughControls`; derive room spaces, spawn and collision from the same snapshot rather than a module-level demo constant.
- Normalize stale starting camera Y to the active floor/stair datum before movement sweeps.
- Keep the precomputed closed-shell preview demo-only; restored/edited projects render their own active wall elements.
- Cache validated collision models by immutable building identity and storey; replacing the snapshot naturally rebuilds collision geometry.
- No new dependency. Rounded capsule ends, slab/ceiling, stair-edge, handrail and overhead-solid collision plus browser/device acceptance remain open.


## Parametric storey slab thickness (2026-11-13)

- Added optional `Level.slabThickness` in metres; the top face follows storey elevation and the extrusion extends downward. Legacy projects retain the 0.18 m display default.
- Added a storey-properties field; edits use `level.update`, immutable history and exact inverse restoration. Storey duplication copies an explicitly authored thickness.
- `FloorSlab` uses per-storey thickness while preserving explicit floor-region islands, courtyard holes and stair-opening voids.
- Project persistence validates the optional value and remains backward-compatible with version-1 projects without it.
- Regression tests cover positive-value validation, undo/redo, legacy default preservation and persisted invalid values.
- This does not establish structural adequacy or code compliance. Independent slab objects, local zones, reinforcement, support/edge conditions, dead-load transfer and engineering review remain open.


## Parametric single-plane roof authoring (2026-11-13)

- Added optional `BuildingModel.roofs` storey-attached parametric roof planes with explicit multipolygon footprints, holes, plan origin, storey-relative height, X/Z rise gradients and positive normal thickness.
- Added deterministic plane evaluation and true normal-offset geometry helpers; the 3D renderer derives an extruded mesh while retaining disconnected regions and courtyard holes.
- Added immutable roof add/update/remove commands, deep-cloned history, project persistence validation, cross-element ID checks, storey deletion guards and roof-aware storey duplication/undo.
- Added project-explorer roof authoring and dimensional inspector controls. Footprints copy explicit floor regions or use a documented wall-envelope fallback.
- Regression coverage includes plane gradients, normal thickness, flat roofs, malformed parameters/rings, positive-area overlapping-region rejection, persistence, legacy projects, command undo/redo and storey duplication.
- No dependency added. This is single-plane architectural display geometry only; pointer-based footprint editing, gable/hip/multi-plane roofs, openings, ceiling/drainage/finish assemblies, roof collision, structural framing/load transfer, wind/snow/waterproofing design and qualified code review remain open. Browser/device acceptance has not run.


## Per-member action equilibrium verification (2026-11-13)

- [x] Calculate local free-body force residuals from both recovered member-end actions and the consistent equivalent nodal member-load vector.
- [x] Calculate local moment residuals about the member start, including end-force lever arms and equivalent nodal load moments.
- [x] Expose per-member residual vectors/magnitudes and aggregate maximum member residuals in the analysis result.
- [x] Include member-action checks in the overall equilibrium pass flag.
- [x] Export per-member residuals and aggregate flags in deterministic CSV; align audit values with named headers and enforce fixed row width.
- [ ] Compare identical member-action results against a separately executed, provenance-verified reference solver.
- [ ] Complete browser download/device acceptance and qualified structural-engineer review.


## Horizontal floor-slab collision (2026-11-14)

- Added `buildFloorSlabCollisionModel` using explicit storey floor regions or the renderer's deterministic wall-endpoint envelope fallback.
- Boolean-unioned adjacent regions, rejected positive-area overlap, preserved holes/multiple regions, and subtracted destination-storey stair opening rectangles only after proving full containment and non-overlap.
- Extruded the resulting regions through the existing closed-solid validator; the collision model records solid count, face count and volume.
- Added continuous finite-height vertical-cylinder sweeps against horizontal slab prisms. Strict vertical overlap permits exact top/underside contact while blocking penetration and vertical tunnelling.
- Integrated slab checks across every storey and added immutable-snapshot cache invalidation. Invalid floor/stair-opening topology fails closed.
- Updated the 3D floor renderer to consume the same validated boolean-subtracted regions as collision, and to display an invalid-slab diagnostic rather than a permissive fallback.
- Regression coverage includes courtyard holes, multiple/disjoint regions, shared-edge union, overlap rejection, opening containment/overlap, top/underside contact, vertical tunnelling, stairwell passage, degenerate wall-envelope fallback and cache invalidation.
- No new dependency. Sloped roof/ceiling, stair tread/landing, rail, overhead and rounded capsule collision plus browser/device acceptance remain outstanding. This is not a structural slab design or code-compliance check.


## Diagonal plan-axis axial benchmark (2026-11-14)

- [x] Add a closed-form axial-bar regression for members rotated 45°, 90° and 135° in the plan X/Z plane.
- [x] Compare rotated global tip displacement and fixed-support reaction vectors, recovered local axis and local axial end actions.
- [x] Require per-member and global equilibrium checks for every rotated case.
- [ ] Extend coordinate-invariance coverage to distributed loads, mixed-axis bending, rolled sections and multi-member frames.
- [ ] Complete an independently executed second-solver comparison after candidate artifact provenance is verified.
- [ ] Browser/device and worker acceptance remains outstanding.


## Sloped roof solid collision (2026-11-15)

- Added roof ring/hole and multi-region validation, polygon-with-holes triangulation, triangle-area conservation and normal-thickness prism generation.
- Added continuous GJK support-mapping collision between the swept vertical-cylinder body and each convex triangular roof prism; broad-phase AABBs only reject impossible pairs.
- Integrated roof collision for every authored roof/storey. Geometry is cached by immutable building snapshot; invalid roof geometry fails closed.
- Made walkthrough roof meshes translucent so overhead collision solids remain visible.
- Added regressions for courtyard holes, disjoint regions, overlap rejection, horizontal/vertical tunnelling, sloped normal-thickness geometry, exact contact, measurable penetration and cache invalidation. The GJK contact margin is applied once; its smaller scale-aware numerical tolerance operates in a prism-centred local frame.
- Reuses existing Three.js r179 MIT-licensed ShapeUtils/Earcut; no dependency or copied source added.
- Ceilings, multi-plane roofs, roof openings, stair/rail solids, rounded capsule end-caps and browser/device acceptance remain outstanding. No structural, waterproofing or code compliance is claimed.


## Stair tread, landing and flight-guard collision (2026-11-15)

- Added a shared convex support-mapping GJK core for swept finite-height vertical cylinders against polyhedra, oriented boxes and analytic finite circular cylinders; roof collision now uses the same core.
- Added deterministic stair solids for oriented treads/risers, intermediate and end landings, two flight-side handrails and vertical posts. Stair model inputs are validated and invalid geometry fails closed.
- Integrated stair collision across every authored stair and cached it by immutable building snapshot. On an active validated stair path, walkable tread/riser/landing solids are treated as support surfaces while rails/posts remain blocking; outside that path all stair solids block.
- Shared complete clipped flight-guard segment descriptors (rail endpoints, post endpoints, radii and stable IDs) between 3D renderer and collision builder; corrected diagonal riser placement to offset in both X and Z.
- Added regression tests for exact box contact/penetration, continuous sweeps, analytic cylinder guards, large-coordinate translation, stair solid counts, active-path support, rail/post collision, switchback-landing transfer gap and walkthrough flight/escape behavior.
- No new dependencies. Landing perimeter guardrails, exact polygonal openings, ceiling/overhead solids, rounded capsule end-caps and browser/device acceptance remain outstanding. This is not a stair, guard, egress, accessibility or code-compliance certification.


## Shared stair landing perimeter guards (2026-11-15)

- Added deterministic perimeter guard rails and posts around lower, intermediate and upper landing footprints.
- Lower/upper end-landing openings extend to the floor-side edge; intermediate landing openings are clipped only at actual flight-corridor intersections. Renderer and collision consume the same segment descriptors.
- Added regression tests for exact collision/contact, flight and landing rail/post collision, guarded landing-edge sweeps and traversable lower/upper landing connections.
- Exact polygonal stairwell openings, ceiling/overhead solids, rounded capsule end-caps and browser/device acceptance remain outstanding. Landing guard geometry is not a code-compliance check.


## Exact polygonal stairwell openings (2026-11-15)

- Replaced rectangular stairwell slab subtraction with a deterministic union of oriented flight-corridor polygons and lower/intermediate/upper landing footprints shared with stair geometry.
- Kept legacy `openingBounds` as a validation envelope; it is no longer used as the cut geometry.
- Validate generated footprints against the envelope and destination floor domain; reject positive-area overlap between separate stair openings.
- Added a diagonal-flight regression proving unused corners inside the old bounding rectangle remain solid and block the finite-height walkthrough body.
- No new dependency; existing `polyclip-ts` is reused. Arbitrary user-authored polygonal voids, ceilings, rounded capsule end-caps and browser/device acceptance remain open.


## Versioned structural frame solver adapter boundary (2026-11-15)

- Added engine-neutral contract v1 in `src/domain/structural-frame-adapter-contract.ts`, with stable node/member ordering, global XYZ coordinates, six DOFs in ux/uy/uz/rx/ry/rz order, per-end connection types/releases, local-axis roll, explicit material/section values and source-aware nodal/member loads with authored combination factors.
- Reject unsupported foundations, foundation connections and semi-rigid joints instead of silently omitting or approximating them.
- Add a candidate capability gate for DOFs, supports, releases, loads, local-axis roll, reactions, member actions and canonical local axes.
- Add async adapter runner and strict result mapper checking provenance/hash, SI units, stable IDs/order, finite values, canonical rolled axes, released-end actions, residual-vector magnitudes, support-derived free DOF count and mapper-recomputed equilibrium gates.
- Tests use a deterministic test double only. No external engine was invoked and no numerical equivalence is claimed; mapped results remain experimental and not certified.
- PyNiteFEA 3.2.1 source tag is pinned to immutable Git commit `cfd2cd75f4c8d7141f5cdff250d1362e67668393` as the strongest CI-only candidate; a source-built, fully pinned Python environment and fixture parity are still required. Awatif remains blocked by release/build and mapping gaps.
- No dependency was added. This branch has no checked-in npm/pnpm/yarn/Bun lockfile; no lockfile was fabricated.


## Parametric ceiling solids and walkthrough head-clearance collision (2026-11-16)

- Added canonical storey-relative `CeilingSurface` with soffit elevation offset, positive upward thickness and polygon regions/holes.
- Added immutable add/update/remove commands, nested-region cloning, validation, undo/redo, storey duplication with remapped IDs and storey-deletion protection.
- Added persistence round-trip and invalid topology/reference/cross-element ID validation while retaining compatibility with legacy projects without a ceiling collection.
- Added horizontal ceiling-solid collision by adapting the validated roof prism builder; continuous finite-height body sweeps check all storeys, with immutable-snapshot caching and fail-closed invalid geometry.
- Added 3D ceiling rendering and inspector controls for name, soffit height and thickness.
- Reuses existing Three.js r179 ShapeUtils/Earcut and GJK; no new dependency.
- No structural, fire, acoustic, thermal, statutory headroom, stair-code or accessibility compliance is claimed. Browser/device acceptance and large-model profiling remain outstanding.


## PyNiteFEA 3.2.1 input mapping (2026-11-16)

- Added deterministic engine-specific PyNite 3.2.1 model-plan serializer pinned to immutable source commit `cfd2cd75f4c8d7141f5cdff250d1362e67668393` and MIT licence metadata.
- Maps canonical SI material/section properties, isotropic shear modulus, six support DOFs, both-end rotational releases, global nodal/member loads, physical load positions and one-time load-combination factors.
- Reconciles PyNite's geometry-dependent default local axes—including near-vertical members—with canonical axes and user roll by deriving the exact member rotation in degrees.
- Adds focused regression tests for horizontal/diagonal/vertical/near-vertical axes, load mapping, release/support order, units, material conversion and deterministic sorting.
- The plan is explicitly `not-executed`; no PyNite package is installed or invoked. Independent Python worker, source-built pinned environment, result mapping and cross-solver verification remain outstanding.


## Parametric ceiling service openings (2026-11-17)

- Added stable-ID rectangular ceiling openings with centre, width, depth and plan rotation; optional collection preserves legacy projects.
- Added one canonical `buildCeilingPlanRegions` boolean-material pipeline. It validates source topology, full containment and opening non-overlap, then subtracts the opening union.
- Updated ceiling rendering and finite-height collision to consume the same normalized post-cutout regions.
- Added inspector controls, immutable update/undo/redo integration, local persistence validation and nested opening-ID remapping on storey duplication.
- Regression tests are authored for rotated opening area/collision, outside and overlapping openings, command history, duplication and persistence.
- No new dependency; existing `polyclip-ts` and Three.js geometry are reused.
- Arbitrary polygonal/pointer-drawn openings, service routing, sleeves/fire-stopping, non-planar ceiling assemblies, browser/device acceptance and professional code review remain outstanding.


## PyNite model-plan preflight and runtime-boundary hardening (2026-11-17 to 2026-11-18)

- Added strict runtime validation for unique identities, node/member/support/load references, finite SI properties, support DOF consistency, selected load cases, factor provenance and member-load interval bounds.
- Reject isolated nodes, duplicate support definitions at one node, malformed source/applied load vectors, invalid optional strengths and malformed top-level/runtime containers before any external worker is invoked.
- Corrected PyNite material density unit boundary: retain canonical kg/m³ and derive engine `rhoNPerM3` as N/m³ using standard gravity 9.80665 m/s²; added a focused conversion regression.
- Require exact canonical unit-key set and exactly six DOF-order entries; reject non-object node entries and incomplete release/support structures.
- Map 3D pinned member-end connections to rx/ry/rz releases while preserving explicit partial releases on rigid ends; reject semi-rigid/unknown connection types and missing connection IDs.
- The focused serializer suite contains 32 authored Vitest cases. Latest CI run 44320753146 failed before any steps/logs were available; no typecheck, tests or build are claimed passing. No PyNite execution or numerical parity is claimed.


## Parametric door leaf and swing collision (2026-11-18)

- Added optional hosted door-leaf pose: hinge side, signed swing direction, 0–180 degree angle and thickness.
- Added deterministic oriented-box geometry shared by 2D plan display, 3D rendering and continuous walkthrough collision.
- Added immutable edit-history cloning, validation and local persistence validation; legacy doors without leaf metadata remain compatible.
- New plan-editor doors receive a closed 40 mm leaf, capped at host-wall thickness; a legacy door can receive a physical leaf through the inspector.
- Added regression coverage for closed/open leaf collision, hinge/swing orientation, rotated host baselines, legacy openings, history cloning, persistence and invalid metadata.
- No new dependency. Door frames, jambs, stops, thresholds, hardware, latching, fire/acoustic ratings, egress width validation and jurisdictional compliance remain outstanding.


## Parametric fixed window frame and glazing (2026-11-18)

- Added optional fixed-frame/glazing dimensions to hosted windows while preserving legacy projects.
- Derived four frame members, central glazing panel and oriented plan footprint from one deterministic domain helper.
- Render the same assembly in 2D plan and 3D wall coordinates; expose frame width, frame depth and glazing thickness in the opening inspector.
- Create a conservative default assembly for newly authored plan-editor windows.
- Validate clear aperture, host-wall depth, glazing thickness and mutual exclusion with door-leaf metadata.
- Preserve nested window/door metadata through immutable edit history, inverse commands and local persistence.
- Added regression tests for rotated host walls, narrow-window defaults, geometry dimensions, schema validation, atomic command undo/redo, persistence and conservative walkthrough blocking.
- No new dependency. Window operation, mullions/transoms, hardware, manufacturer-backed profiles, thermal/acoustic/impact performance and code review remain outstanding. Windows remain opaque to walkthrough collision.


## Joined-wall collision region-set hardening (2026-11-19)

Added `validateWallRegionCollection` as a one-time validation at the immutable wall-collision snapshot boundary. In addition to validating each outer ring, hole, winding and area metadata, it compares summed region material area with the boolean union area and rejects positive-area overlap between distinct joined-wall regions. Shared-edge adjacency and an island placed inside a parent region's explicit hole remain valid.

`buildWallSolidCollisionModel` performs this collection check before matching region solids or publishing the frozen collision model. The boolean union is not repeated by per-frame movement queries. Regression coverage includes overlapping regions, edge-sharing regions, an island inside a courtyard hole, duplicate IDs, area-metadata mismatch and malformed volume passed to the snapshot builder. No new dependency was introduced.

CI remains blocked before job steps; dependency installation, audit, typecheck, tests and production build have not executed for this increment.


## PyNite source provenance envelope and refreshed source pin (2026-11-19)

- Refreshed the engine-specific PyNiteFEA 3.2.1 source pin to immutable upstream commit `88787712a4b0ff2269d266dbef75612e7f8802a9` after comparing nine intervening commits; adapter API/formulation files are unchanged.
- Aligned the source pin with refreshed upstream `uv.lock` (project entry 3.2.1) and byte-identical `pyproject.toml`; documented the separate lock/source-checkout strategy for a Python 3.11 worker.
- Preserved source analysis kind/ID, member kind, authored roll, both source connection IDs/types/release flags and material/section provenance in the plan.
- Rejected duplicate source connection IDs across member ends; added three focused regression cases. The serializer suite contains 35 authored cases.
- No PyNite execution, numerical parity or structural adequacy is claimed. Latest CI runs 44537588649 and 44537984648 failed before exposing steps/logs; typecheck, tests, audit and build did not execute.


## Numerical conditioning and narrow-gap regression follow-up (2026-11-20)

- Added deterministic acute/near-parallel wall-offset regression coverage across 2°, 5°, 10°, 30°, 150°, 175° and 178° junction angles, including large-origin translation, bounded miter reach, finite output and source-order invariance.
- Added a deterministic seeded metamorphic regression with 16 sub-millimetre gap layouts at local and 1,000,000,000-unit translated coordinates; assertions cover collision presence, exact region attribution, minimum boundary distance and input-order invariance.
- Evaluated signed ring area relative to a ring-local origin; translated complete joined-wall and room-coverage polygon sets to a deterministic local origin before boolean operations.
- Reworked point-to-segment distance and point-in-ring crossing to use segment-relative coordinates; made sweep midpoint calculation overflow-resistant.
- Added large-coordinate regressions for ring winding/containment, joined-wall overlap/adjacency, swept boundary distance, exact room coverage and overlapping rooms.
- No dependency or canonical-coordinate rewrite. Tests are authored but remain unverified while Actions fails before workflow steps; browser and georeferenced CAD acceptance remain outstanding.


## PyNite support/material provenance (2026-11-20)

- Preserved canonical support ID and semantic support kind alongside the exact six-DOF restraint mask; future workers must use the mask and must not infer restraints from the kind label.
- Preserved optional compressive and tensile material strengths in the audit envelope; PyNite's pinned Material API accepts optional yield strength only, so compression/tension strengths remain metadata and no strength check is implied.
- Added a regression for deterministic support provenance ordering and optional material-strength retention; focused serializer suite now contains 37 authored cases, including support-order permutation and label-versus-restraint independence.
- CI execution remains unverified; no typecheck, tests, audit or production build is claimed passing.


## Rounded vertical capsule collision primitive (2026-11-20)

- Added a support-mapped vertical capsule sweep against convex solids, represented as a swept path segment plus a vertical capsule core and spherical radius.
- Kept the existing flat-ended cylinder API unchanged and rejected capsule dimensions where total height is smaller than its diameter.
- Added focused regressions for upper/lower rounded-end clearance, central-body collision, continuous sweep tunnelling and invalid dimensions.
- The walkthrough controller and wall-region collision still use the prior cylinder envelope; capsule semantics are not yet active in navigation.
- CI verification remains outstanding because Actions fails before workflow steps; no tests/typecheck/build are claimed passing.


## Rounded-capsule walkthrough integration (2026-11-20)

- Switched the shared walkthrough body contract to a vertical capsule for position checks, movement substeps and collision-free spawn selection.
- Uses exact capsule GJK against stair solids, roof prisms and ceiling prisms.
- Replaced conservative enclosing-cylinder wall/slab projections with varying-radius capsule polygon sweeps. Horizontal radius is derived from vertical separation between the capsule's central segment and each wall/slab elevation band; joined openings, courtyards and stairwell holes remain in the region query.
- Uses deterministic recursive segment-to-boundary distance bounds; uncertainty is treated as contact when the remaining interval reaches declared linear tolerance or a defensive depth cap.
- Added regression coverage for upper-cap clearance, central-body collision, continuous sweeps, hosted door passage, jamb clearance, slab courtyard holes and controller body consistency.
- CI runner startup remains unresolved; tests/typecheck/build have not executed on the final integration head. Browser/device acceptance remains outstanding.
