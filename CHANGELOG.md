## Unreleased — master content and systems truth pass (2026-12-12)

- Added a required-content guard (`npm run check:content`) that fails the build when a critical module is missing or empty, and CI now also runs the `server/` Node test suite. Both guard the failure that once dropped files from `master`.
- Whole-model edits now validate the architectural systems model before they commit: an invalid roof, MEP, finish or slab collection is rejected and the reasons are shown in the editor error line.
- The systems panel can remove authored roofs, ceilings, finishes, MEP components and measured takeoffs; finish removal also drops a finish material that no other finish uses. Removal uses the same validated edit and undo history.
- Added session-only, source-referenced BOQ rates for any measured row. The exported BOQ CSV now marks priced and unpriced lines and reports the priced subtotal; unpriced lines stay blank.
- Replaced the non-functional Share button with a project-file download (`<building>-project.json`) that uses the same versioned envelope as local autosave.
- Removed toolbar, explorer, zoom and rail controls that had no behaviour.
- Split the renderer (`three`, React Three Fiber, drei) and React runtime into separate build chunks.
- Added a generic IFC4 re-import regression test for storey count, wall count and total wall length. Browser acceptance is still manual.

## Unreleased — structural analysis inspector integration

- Connected authored load-case and load-combination selection to the experimental deterministic 3D linear-static frame solver.
- Added an explicit run action and displays for free DOFs, conditioning diagnostics, global equilibrium residuals, support reactions, local member-end actions and exact applied combination factors.
- Added tested stable UI selection-key mapping; invalid/empty keys are rejected.
- Solver failures remain visible errors; results are invalidated when structural model inputs change. No solver result is persisted.
- The panel clearly labels the solver as experimental and non-certifying. Load authoring, engineering-property/support authoring, independent cross-solver validation and browser/device acceptance remain outstanding.

## Unreleased — wall endpoint editing and segment snapping

- Added draggable start/end handles for selected walls; pointer movement previews the segment and commits one validated wall-update command on release.
- Added nearest-point-on-segment snapping within a separate 0.15 m UI tolerance after the 0.25 m metric grid snap.
- Added regression coverage for segment projection, endpoint clamping and invalid snap tolerances.

## Unreleased — hosted door and window editing

- Added validated hosted-opening update commands with inverse history operations and tests for atomic rejection and undo/redo.
- Reject overlapping opening cuts on the same host wall, in addition to existing host-bound checks.
- Added plan-editor controls to create centered doors/windows on selected walls, select opening markers, edit opening offsets/dimensions and delete openings.
- Replaced standard 3D wall boxes with extruded wall cross-sections containing actual rectangular door/window voids.

## Unreleased — interactive plan editor foundation

- Added a responsive 2D floor-plan editor with 0.25 m grid snapping, wall selection, two-point wall drawing, deletion, wall thickness/height editing and explicit endpoint coordinate editing.
- Connected wall add/update/remove operations to the validated immutable command/history layer and wired toolbar undo/redo to live editor changes.
- Synchronized accepted wall edits into the canonical building snapshot consumed by the standard 3D wall/slab viewport.
- Added dynamic storey navigation/counts and an add-storey action that opens the new storey in the plan editor.
- Added pure metric coordinate/snap/length helpers and regression tests. Session edits are not persisted; browser/device acceptance remains pending.

## Unreleased — open-source BIM/CAD architecture review

- Evaluated ThatOpen Components, web-ifc, OpenGeometry, Bonsai/IfcOpenShell, OpenPlan3D and OpenBIMStudio for browser authoring, BIM review, IFC exchange and solid-kernel capabilities.
- Recorded licence-aware adoption decisions, architecture boundaries, proof-of-fit gates and explicit non-adoption decisions in docs/OPEN_SOURCE_ADOPTION.md and ADR 0005.
- Retained React/Three.js/React Three Fiber and the deterministic canonical model; no runtime dependencies or external source were added.
- PR #42 CI passed dependency audit, TypeScript typecheck, unit tests and production build. External integration and browser acceptance remain unverified.

## Unreleased — persistent per-wall geometric constraints

- Added backward-compatible canonical wall constraint records for horizontal, vertical, fixed-angle and fixed-length constraints.
- Added a deterministic fixed-start solver that applies direction before length, independent of constraint-record order, and rejects dangling, duplicate or conflicting constraints.
- Added immutable add/update/remove commands with undo/redo and guards against deleting walls referenced by constraints.
- Extended browser-local project decoding and regression tests to validate persisted constraint records.
- Connected-wall propagation, global constraint solving, room-topology preservation and editor-panel authoring remain future work.

## Unreleased — interactive persistent wall constraints

- Added selected-wall controls to persist horizontal, vertical, current-angle and current-length locks, with explicit lock/unlock state.
- Constraint commands now solve and store canonical wall geometry; subsequent wall endpoint edits respect active constraints before hosted-opening validation.
- Added regression coverage for constrained geometry, edit persistence and undo behavior.

# Changelog

## Unreleased — semantic assignment of nested room boundaries

- Added an explicit adapter from normalized nested rings to canonical RoomSpace multipolygons.
- Requires a semantic assignment for every even-depth outer ring, including nested islands.
- Allows multiple disjoint outer regions to be grouped into one room while retaining direct child rings as holes.
- Rejects missing assignments and conflicting names for the same semantic room ID.
- Added regression tests for courtyard holes, nested-island room assignment, disjoint-region grouping and invalid assignments.
- No new dependencies. CI/typecheck/test/build verification is pending; automatic nested-ring derivation from wall topology and editor assignment controls remain outstanding.

## Unreleased — storey-level room coverage integration

- Added explicit per-storey usable floor polygon regions, including holes, to the canonical building model.
- Added `validateBuildingLevelRoomCoverage` to validate authored or fallback topology-derived room spaces against the storey's declared floor domain.
- Missing storeys or missing floor boundaries fail with explicit diagnostics; target boundaries are never guessed from walls or site bounds.
- Added regression tests for exact coverage, missing room area and missing-target behavior.
- No new dependencies. GitHub Actions run `42670544836` passed npm audit (0 vulnerabilities), TypeScript typecheck, all 135 tests across 21 files and production build. Interactive floor-boundary authoring and semantic nested-ring assignment remain outstanding.

## Unreleased — canonical room multipolygon model

- Extended canonical room spaces with multiple disjoint polygon regions and explicit hole rings.
- Updated room point-in-polygon and room-graph lookup to exclude courtyard/void interiors and hole boundaries.
- Explicit region geometry takes precedence over legacy single-boundary and rectangular-bounds fallbacks.
- Added regression tests for disjoint regions, holes, hole boundaries and legacy-bounds precedence.
- No new dependencies. CI/typecheck/test/build verification is pending; automatic wall-topology extraction and semantic ring assignment integration remain outstanding.

## Unreleased — building edit commands and undo/redo foundation

- Added immutable commands for adding/updating/removing walls, adding/removing storeys and adding/removing hosted openings.
- Added validation for IDs, wall geometry/dimensions, opening host/extent and referenced storey dependencies.
- Added inverse commands and atomic in-memory undo/redo history; a new edit clears the redo branch and failed commands leave the snapshot unchanged.
- Added regression tests for inverse edits, dependency protection, invalid input, undo/redo and hosted openings.
- No new dependencies. GitHub Actions run `42447101770` passed npm audit (0 vulnerabilities), TypeScript typecheck, all 130 tests across 21 files and production build. Editor UI wiring, persistence and collaboration remain future work.

## Unreleased — nested room boundary ring normalization

- Added deterministic parent/child containment analysis for unordered simple boundary rings.
- Normalized outer/hole winding and emitted nested islands as separate polygon regions; retained disjoint outer regions.
- Rejected intersecting/touching rings, duplicate IDs and malformed simple rings.
- Added tests for four-level nested rings, coverage area, disjoint-region ordering and invalid input.
- No new dependencies. GitHub Actions run `42446749898` passed npm audit (0 vulnerabilities), TypeScript typecheck, all 122 tests across 20 files and production build. Semantic courtyard-versus-room interpretation and extraction integration remain outstanding.

## Unreleased — joined-wall walkthrough collision integration

- Replaced independent per-wall rectangle checks in the walkthrough with joined wall-region collision derived from deterministic planar graph, offset panels and boolean union.
- Added vertical wall-band selection at the current camera eye elevation; only hosted doors are cut into navigation geometry and windows remain blocking.
- Added immutable-model/storey geometry caching and fail-closed handling for invalid wall topology or unsupported opening geometry.
- Added regression tests for L-junction collision, finite endpoints and door passage only within the opening's vertical interval.
- GitHub Actions run `42446473302` passed npm audit (0 vulnerabilities), TypeScript typecheck, all 119 tests across 19 files and production build.

## Unreleased — room topology and walkthrough navigation

- Added automatic bounded room-face extraction from each storey's wall topology, with authored room spaces taking precedence and derived spaces used as fallback.
- Added a room graph connecting room spaces through hosted doors and identifying exterior/unknown space for the walkthrough HUD.
- Added the multi-storey first-person walkthrough controls and stair-aware room navigation to the joined-wall geometry stack.
- GitHub Actions run `42446473302` passed npm audit (0 vulnerabilities), TypeScript typecheck, all 119 tests across 19 files and production build. Browser/device acceptance remains outstanding.

## Unreleased — room boundary coverage validation

- Added deterministic polygon-set coverage checks against an explicit target floor domain.
- Report uncovered floor area, room area outside the target and overlaps between distinct rooms separately.
- Support holes, multiple disjoint regions per room and nested islands represented as separate polygon regions; validate ring winding, simplicity, hole containment and intersections.
- Added regression tests for exact partitions, gaps, overlaps, outside area, holes, nested islands, disjoint regions and malformed inputs.
- Added an adapter for bounded wall-network room faces, with regression coverage showing an open network is reported as uncovered area.
- No dependencies added. GitHub Actions run `42445989444` passed npm audit (0 vulnerabilities), TypeScript typecheck, all 87 tests across 15 files and production build on the wall-network adapter head. Storey-level wall-topology integration remains future work.

## Unreleased — joined-wall swept collision query

- Added a deterministic plan-space swept-disc collision query against boolean-unioned wall regions, using the complete movement segment to prevent tunnelling through joined walls.
- Collision follows merged outer/hole boundaries, blocks L/T/cross junction material and preserves a real enclosed void when the swept radius clears its boundary.
- Added regression tests for finite wall extents, cross-junction tunnelling, hole clearance, deterministic region ordering and invalid inputs.
- No dependencies added. GitHub Actions run `42445785585` passed npm audit (0 vulnerabilities), TypeScript typecheck, all 79 tests across 14 files and production build. Walkthrough integration, elevation filtering and hosted-opening passage remain future work.

## Unreleased — per-wall absolute base elevations

- Added optional absolute world `baseElevation` to canonical wall elements; omitted values default to the associated storey's elevation.
- Updated wall-side surfaces and hosted opening reveals to use each wall's own base datum.
- Partitioned wall volume operations at every wall base, wall top, opening sill and opening head; mixed vertical extents require original offset panels and rebuild active material per band.
- Anchored hosted opening sill/head elevations to the host wall base and validated finite base elevations plus operation minimum/maximum bounds.
- Added schema, wall-surface, volume-accounting and stitched-shell tests for raised walls, host-relative openings and exposed base interface caps.
- No new runtime dependencies were added.
- GitHub Actions run `42444157533` passed dependency installation, TypeScript typecheck, all 74 unit tests and production build.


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
\n\n## Unreleased — blueprint calibration geometry foundation\n\n- Added deterministic metres-per-pixel calibration from two source-image points and a user-confirmed physical distance.\n- Added pixel-to-plan and inverse transforms with explicit image-down Y semantics, optional rotation and SVG affine matrix output.\n- Added regression tests for invalid inputs, scale, rotation, round-trip mapping and SVG matrix equivalence.\n- This change does not yet include blueprint upload, underlay rendering, PDF/CAD parsing or calibration UI.\n

## Unreleased — blueprint image underlay and calibration UI

- Added local PNG/JPEG/WebP blueprint upload with a 20 MB limit, image decode validation and object-URL cleanup.
- Added adjustable underlay opacity, removal and recalibration controls.
- Added two-point interactive scale calibration with a known physical distance, explicit plan anchor and image-to-plan rotation.
- Connected the calibrated underlay to the deterministic SVG affine transform; no automatic scale guessing or server upload is performed.
- PDF/DWG import, persistence and browser visual acceptance remain outstanding.


## Unreleased — dimension-driven wall length

- Added an explicit metric wall-length field to the selected-wall inspector.
- Resizing preserves the wall start point and existing direction, and submits the computed endpoint through the validated wall-update/history path.
- Added pure geometry regression tests for horizontal and diagonal segments and invalid/degenerate dimensions.


## Unreleased — hosted door/window drag placement

- Added pointer-driven repositioning of existing hosted openings along their wall baseline, with a live preview and endpoint clamping.
- Commit once on pointer release through the existing validated edit/history command; overlapping cuts remain rejected atomically.
- Added projection/clamping tests for horizontal and vertical hosts, endpoints and invalid geometry.


## Unreleased — floor boundary and semantic room authoring

- Added 2D polygon drawing for explicit per-storey floor boundaries and named semantic rooms.
- Added room selection, rename and delete controls; changes flow through validated immutable edit commands with undo/redo.
- Added deterministic polygon normalization and self-intersection/degeneracy tests.
- Updated the 3D floor slab to consume explicit floor-region outer rings and holes, retaining the demo wall-bounds fallback only when no explicit floor boundary is authored.
- Documented remaining courtyard/hole editing, disjoint-region management, nested-ring assignment UI and browser acceptance.

## Unreleased — immutable floor-region editing operations

- Added pure immutable operations for appending disconnected floor regions, adding courtyard holes to an explicitly selected parent region, and removing individual holes or regions.
- Deep-clone nested ring arrays and reject invalid indices without mutating source data.
- Added regression tests for immutability, explicit parent selection and disconnected-region preservation.
- Interactive plan-editor controls and live room/floor coverage diagnostics remain outstanding.

## Unreleased — interactive floor regions and courtyard authoring

- Added 2D editor tools for appending disconnected floor regions and drawing courtyard holes against an explicitly selected parent region.
- Added region selection, individual region/hole removal and protection against deleting the final explicit floor region.
- Added room/floor coverage diagnostics for uncovered area, outside-target area and room overlap.
- Geometry changes continue through canonical model validation and undo/redo; browser/device acceptance remains outstanding.


## Unreleased — validated straight-flight stair authoring

- Added immutable stair add/update/remove commands with deep-cloned nested data and undo/redo support.
- Added deterministic validation for ascending storey connections, finite positive dimensions, tread/run capacity, total riser count, storey-rise agreement and landing metadata.
- Added 2D straight-flight stair placement, target-storey selection, width/headroom editing and deletion; changes synchronize to the 3D stair renderer.
- Added regression coverage for command lifecycle, history, deep cloning and invalid stair dimensions/topology.
- Multi-flight/landing UI, rotated slab openings, headroom/collision verification and browser/device acceptance remain outstanding.


## Unreleased — angular wall dimension editing

- Added deterministic wall-angle measurement and fixed-start rotation helpers that preserve exact wall length.
- Added a selected-wall direction-angle inspector control in degrees, integrated with canonical wall updates and undo/redo.
- Added regression tests for cardinal direction angles, rotated length preservation and invalid inputs.
- Persistent dimension annotations and multi-wall constraint solving remain outstanding.


## Unreleased

- Added horizontal and vertical wall alignment actions that preserve the selected wall's start point and length.
- Added deterministic geometry tests and documented the current single-wall scope and solver limitations.


## Unreleased

- Added an initial multi-flight stair editing action: split an eligible flight and insert an intermediate landing while preserving total risers and rise.
- Added deterministic tests and documented the collinear-only limitation.


## Unreleased

- Added versioned browser-local project restore and autosave for validated building edits.
- Added defensive persisted-model validation and tests for corrupt data and storage failures.

## Unreleased — stair flight topology validation

- Added deterministic validation requiring each consecutive stair-flight pair to connect through a unique intermediate landing at the cumulative riser index.
- Reject disconnected flight endpoints, missing landings, duplicate indices and orphaned intermediate landings before a model edit is committed.
- Added regression tests for missing, displaced and duplicate landings.

## Unreleased — quarter-turn stair flight editing

- Added left/right 90-degree outgoing-flight rotation at authored intermediate landings.
- Preserved run length, riser count, tread depth and rise; expanded the conservative upper-floor opening bounds to include the turned route.
- Added selected-stair inspector controls and regression tests for rotation, immutability and invalid landing selection.

## Unreleased — stair opening envelope validation

- Added canonical validation that upper-floor stair openings contain the width-expanded footprint of every flight and intermediate landing.
- Reject clipped stair openings atomically and added regression coverage.
- Automatically expanded the conservative opening envelope when a stair width increase would otherwise clip the widened flight footprint.

## Unreleased — preliminary wall quantity takeoff

- Added deterministic per-wall gross/net volume rows and aggregate totals in cubic metres, subtracting hosted door/window rectangular voids.
- Added validation and regression tests for dimensions, host references, degenerate walls and over-subtracted openings.
- Documented limitations: junction overlap may be double-counted; finishes, waste, lintels, reinforcement and certified BOQ rules are excluded.

## Unreleased — wall finish areas and opening overlap validation

- Added one-face and both-face net wall finish-area estimates to deterministic wall takeoff rows and totals.
- Rejects hosted door/window rectangles that overlap in both wall-baseline and vertical intervals, preventing double-counted deductions.
- Added tests for finish area totals, true overlap rejection and vertically separated openings.
- Remains preliminary: junctions, reveals, finish layers/sides, waste and certified BOQ conventions are not included.


## Unreleased — deterministic room area schedule

- Added a renderer-independent room schedule for authored room polygons, including legacy single boundaries, disjoint regions and courtyard holes.
- Reports net plan area, boundary perimeter (including hole boundaries), stable per-room rows and per-storey totals.
- Added regression tests for area/perimeter calculations, hole deductions, multiple regions, legacy boundaries and malformed references/rings.
- The output is geometric plan area only; it does not infer rooms, calculate statutory/carpet/built-up area or provide a certified area statement.


## Unreleased — room area schedule CSV export

- Added deterministic CSV serialization for room area schedules, with room/storey identifiers, region/hole counts, net area, perimeter, totals and explicit geometric-area basis.
- Added correct quoting for commas, quotes and embedded line breaks, plus locale-independent three-decimal numeric output.
- Wired the project toolbar export action to download the room schedule as CSV.
- Added regression tests for stable output, totals, disclosure and text escaping. The export is not a statutory or certified area statement.

## Unreleased — deterministic structural primitive foundation

- Added renderer-neutral metric column, straight beam and isolated/strip/raft foundation prism types.
- Added deterministic validation for element identity, storey references, finite geometry, positive dimensions and degenerate beam baselines.
- Added stable structural prism volume schedules and regression tests for valid quantities, malformed data, cross-kind duplicate IDs, immutability and deterministic ordering.
- Structural primitives are not yet persisted, editable or rendered; no structural analysis or code-compliance capability is implied.

## Unreleased — canonical structural model integration

- Added optional structural primitives to the canonical building model with legacy-project compatibility.
- Added deep-cloned structural set/clear editor commands with validation, undo/redo and storey-reference deletion guards.
- Extended browser project restoration/autosave validation for structural columns, beams and foundations.
- Added 2D footprint overlays, 3D prism rendering and basic active-storey add/remove controls.
- Added persistence and command-history regression tests; engineering analysis and code compliance remain out of scope.

## Unreleased — structural member inspector and quantity export

- Added numeric dimensional editing for column, beam and foundation placement/size/elevation/rotation through validated undoable model commands.
- Added stable structural prism-volume CSV export with per-element rows and totals.
- Added tests for CSV escaping, deterministic ordering, totals and empty schedules.
- Exported volumes remain preliminary geometric estimates, not a certified structural BOQ.

## Unreleased — structural connectivity screening

- Added deterministic geometric diagnostics for beam endpoint contact with column footprints and column contact with foundation envelopes, including rotated rectangular footprints and configurable metric tolerance.
- Added structural-inspector warnings for missing geometric support contacts and regression tests for connected/disconnected members, elevation mismatch, rotated footprints, invalid tolerances, determinism and immutability.
- Explicitly scoped this as preliminary geometry screening, not structural analysis, load-path validation or code compliance.

## Unreleased — multi-storey column continuity screening

- Extended geometric support diagnostics to recognize upper columns supported by contacting lower columns, using elevation tolerance and oriented footprint overlap.
- Report unsupported column bases only when neither a foundation envelope nor a lower column provides geometric contact.
- Added regression coverage for aligned stacks, vertical discontinuities and plan offsets; this remains screening-only, not structural analysis.


## Unreleased — pointer-based structural member placement

- Added 2D plan tools to place columns and isolated foundation envelopes with one click and beams with a two-point baseline.
- Reused metric plan coordinates and wall-segment snapping; rejected beams shorter than 0.25 m.
- Routed placement through canonical structural edit history and autosave; added click selection feedback for rendered structural members.
- Dedicated member selection state/inspector focus, drag repositioning, grid/node snapping and browser/device acceptance remain outstanding.


## Unreleased — structural selection and drag editing

- Completed structural placement click handling for columns, beams and isolated foundations.
- Added selection, whole-member drag preview/commit, coordinate/dimension editing and deletion in the plan inspector.
- Preserved canonical validation/history/autosave by routing edits through the structural model command.


## Unreleased — structural nodes, connections and support conditions

- Added a legacy-compatible structural topology model for nodes, member-end connection types and explicit six-DOF support restraints.
- Added deterministic validation for dangling references, incompatible member ends, duplicate links/supports, storey mismatches and 0.02 m plan attachment tolerance.
- Added topology deep cloning and project persistence tests.
- No structural analysis or engineering adequacy is inferred from these records.


## Unreleased — interactive structural topology

- Added plan-view node markers and member endpoint/base/top/centre node authoring.
- Added editable rigid/pinned/semi-rigid connection labels and fixed/pinned/roller support restraint presets.
- Added dependent topology cleanup on member/node deletion and guarded movement of connected members.
- Connection and support records remain idealized user inputs; no engineering analysis or certification is implied.


## Unreleased — structural materials and load cases

- Added user-defined SI material definitions and optional member material references.
- Added categorized point/distributed/moment load records and explicit load combinations with validated factors.
- Added persistence, deep-clone and validation tests for material/load references and invalid values.
- No code-prescribed loads, material catalogue certification or structural analysis is included.


## Unreleased — structural materials and load authoring UI

- Added editor controls for SI material definitions and member material assignment.
- Added categorized load-case creation, node point-force/moment input, member distributed-force input and user-authored combinations.
- Enforced target-kind/load-kind compatibility and preserved canonical validation/history/autosave.
- No prescribed loads, automatic self-weight, code factors or structural analysis are provided.


## Unreleased — structural analysis engine evaluation

- Recorded a licence-aware comparison of browser-oriented analysis engines, preferred MIT candidate, integration blockers and independent benchmark gates.
- No solver has been integrated or certified by this documentation-only milestone.


## Unreleased — analytical section properties

- Added explicit SI section records (area, Iy, Iz, torsional constant) with provenance and member references.
- Added validation, persistence/deep-clone coverage and editor UI for creating/assigning sections.
- No solver consumes these properties yet; they must be sourced and reviewed before analysis.


## Unreleased — section properties and vertical topology

- Added SI analytical section properties with member assignment and project persistence.
- Added connection elevation checks and cross-storey column-top connectivity validation with regression tests.
- Section data are not yet solver-consumed or independently verified.


## Unreleased — hosted opening schedule

- Added deterministic door/window geometry schedule with host/storey references, sill/head heights and opening area.
- Added escaped CSV export with count/area totals and disclosed geometric basis.
- No product specifications, hardware or certified BOQ quantities are implied.


## Unreleased — structural analysis input readiness gate

- Added deterministic preflight diagnostics for explicit frame-member materials/sections, connected member ends, supported joint idealizations, support restraints and beam distributed-load compatibility.
- Added tests for missing/unsupported inputs, deterministic diagnostic ordering and the distinction between readiness and stability.
- No structural solver or structural design capability is included; support stability, member forces, reactions and code compliance remain unverified.


## Unreleased — structural analysis readiness editor integration

- Display structural analysis input blockers and warnings in the materials/loading editor.
- Tighten preflight to reject empty frame models, disconnected support restraints and point-force/moment records that do not target explicit nodes.
- Add regression coverage for empty models, support attachment and nodal load target compatibility.
- The preflight is not a solver and makes no claims about stability, member capacity, deflection or code compliance.


## Unreleased — deterministic structural frame input contract

- Added a pure 3D frame-input adapter mapping plan X/elevation/plan Z to global X/Y/Z SI coordinates.
- Mapped explicitly connected frame nodes, member geometry, user-supplied material/section properties, support restraints and global loads; no silent snapping or node merging.
- Added deterministic provisional local axes and explicit rejection of disconnected nodal loads and ambiguous pinned/semi-rigid joints.
- Added regression tests and a durable coordinate/local-axis/unsupported-semantics contract document.
- No solver is invoked and no structural response, stability, adequacy or code compliance is claimed.


## Unreleased — integrated nested room topology and per-storey coverage

- Integrated deterministic nested-ring normalization into wall-topology extraction, including valid shared edges between adjacent faces while rejecting point-only and touching nested boundaries.
- Extracted courtyard holes and nested islands as polygon regions; generated room names remain non-semantic placeholders.
- Added explicit per-storey floor-region coverage reporting during extraction.
- Fixed room fallback to operate independently per storey, so authored rooms on one level no longer suppress derived rooms on another.
- Added regression tests for shared walls, nested courtyard loops, explicit coverage and partially authored multi-storey projects.


## Unreleased — live topology-derived room coverage in plan editor

- Replaced the editor's authored-room-only coverage calculation with the canonical per-storey room resolver.
- The active-storey panel now shows whether coverage uses authored rooms or wall-topology fallback, and surfaces topology extraction issues alongside area gaps/overlaps.


## Unreleased — wall-volume metamorphic and junction verification

- Added 12 fixed-seed wall-volume fixtures with independent analytic base/removed/remaining volume checks, vertical-band continuity, stitched-shell topology, input-order invariance and translation invariance.
- Added L-mitre hosted-opening tests for branch preservation, host-boundary overrun and tangent-cut diagnostics.
- Added acute/obtuse miter-limit tests for bounded reach and deterministic output.
- Converted low-level degenerate-segment failures caused by tangent opening cuts into contextual user-facing geometry diagnostics.


## Unreleased — deterministic structural member self-weight

- Added pure SI self-weight generation for beams and columns using authored density, analytical section area and configurable gravity.
- Added stable load IDs, atomic validation and generated-case refresh without overwriting user-authored load cases.
- Added structural editor controls and regression tests for line-load values, downward global-Y direction, determinism and invalid inputs.
- Explicitly excludes foundations, slabs, walls, finishes, equipment and imposed loads.


## Unreleased — stacked stair overlap regression

- Added an overlapping-plan stair fixture spanning ground→first and first→attic levels to verify camera-elevation candidate selection and deterministic fallback.
- Confirmed the elevation-aware selection logic and camera elevation argument are present in the cumulative walkthrough code.


## Unreleased — structural library management

- Added edit-in-place flows for material and section definitions and rename/recategorize for load cases.
- Added safe deletion for unused materials/sections, unreferenced load cases and combinations.
- Added pure dependency-aware immutable mutation helpers and regression tests; assignments and combination references are protected.
- Manufacturer/standard catalogue ingestion and shared library workflows remain outstanding.


## Unreleased — column self-weight frame-input compatibility

- Corrected the readiness gate to accept explicit distributed-force records on columns as well as beams.
- Added regression coverage proving a column self-weight line load is retained on the corresponding frame element DTO.


## Unreleased — competitive VR presentation reconnaissance

- Carried the Koodaram public competitive research and user-provided field demonstration observations into the cumulative feature stack.
- Preserved evidence boundaries, unresolved product identity/capability questions and a clean-room functional study plan.


## Unreleased — protect authored dead loads during self-weight refresh

- Preserve non-generated user-authored loads in the generated dead-load case when refreshing member self-weight.
- Reject malformed records that occupy the reserved `self-weight:` identifier namespace rather than silently overwriting them.
- Clarify the editor's refresh behavior and add regression tests for preservation and reserved-ID conflicts.


## Unreleased — preserve load-case identity in structural frame DTO

- Moved member distributed actions into their originating frame-input load-case records instead of flattening them onto elements.
- Preserved explicit load-combination IDs and factors as unexpanded DTO data.
- Added regression tests for multiple load cases and deterministic factor ordering; solver-specific transformations remain gated.


## Unreleased — integrate storey authoring into the active stack

- Added project-explorer controls for storey name, absolute base elevation and floor-to-floor metadata.
- Added empty-storey removal with UI/domain guards for floor regions, walls, rooms, stairs, structural members and structural nodes.
- Enforced distinct storey elevation datums and revalidated stair rise/direction before accepting elevation edits.
- Added immutable command/undo/redo regression tests, storey authoring documentation and manual acceptance checks.


## Unreleased — prevent stale structural elevations on storey edits

- Locked storey base-elevation editing while structural members or nodes reference that storey, preventing the storey datum from diverging from explicit structural elevations.
- Kept the same protection in domain commands and added regression coverage; the UI explains the blocker.
- Limited stair revalidation to actual elevation changes so name/floor-to-floor metadata edits are not blocked by unrelated legacy stair geometry.


## Unreleased — complete-platform workstream audit (2026-11-10)

- Added a detailed engineering contract for seven outstanding platform workstreams: explicit 3D member-end releases/local axes, independently verified frame analysis, MEP and architectural systems/quantities, IFC/CAD exchange, manufacturer-backed catalogues/shared-library versioning, safe storey lifecycle operations, and actual browser/device acceptance.
- Recorded dependency order, canonical data contracts, test matrices, provenance requirements and release gates.
- Explicitly documented that this change is a gap audit and implementation plan only; it does not claim these capabilities are implemented or construction-ready.


## Unreleased — explicit 3D member-end releases and local-axis orientation

- Added user-controlled beam/column local-X roll (canonical radians, inspector degrees) with deterministic right-handed local Y/Z rotation in the frame-input adapter.
- Added explicit per-end local rotational release flags (rx torsion, ry/rz flexure) and separate inspector controls for beam start/end and column base/top.
- Carried both end-release triplets into the frame DTO; generic pinned labels now require an explicit non-empty release pattern rather than implying one.
- Added validation and regression tests for malformed release data, roll values, end-specific mapping and right-handed rotated axes.
- Solver-specific local-axis/section convention verification, solver integration, translational releases and semi-rigid springs remain outstanding.


## Unreleased — closed-form structural benchmark oracles

- Added SI closed-form reference functions and tests for axial bar, cantilever point/UDL, simply supported point/UDL and fixed-fixed UDL cases.
- Confirmed current Awatif 3.4.0 package metadata and MIT licence; selected it as the primary candidate pending adapter/runtime verification and exact source pinning.
- Recorded OpenSees commercial redistribution restrictions and made legal approval or a commercially compatible independent reference engine an explicit gate.
- These formulas are reference oracles only; no structural solver has been integrated or verified by them.


## Unreleased — coordinated storey structural elevation propagation

- Enabled storey base-elevation edits with atomic structural node/member propagation.
- Move same-storey nodes, beams and foundations by the datum delta; adjust column base elevations and recompute height against connected top nodes anchored to adjacent storeys.
- Rejects inverted columns, invalid structural connectivity and stair-rise mismatches without mutating the project/history.
- Stores exact prior structural snapshots in inverse commands for exact undo/redo.
- Updated project-explorer messaging and storey-authoring contract. Storey duplication, bulk reassignment and architectural/MEP propagation remain outstanding.


## Unreleased — atomic bulk storey reassignment

- Added a domain command to reassign explicitly selected walls, rooms, structural members and structural nodes between existing storeys.
- Applied source/target elevation delta to structural geometry and validated all connected topology before commit; partial structural moves fail atomically.
- Added undo/redo and regression tests for successful moves and invalid partial frame moves.
- Bulk-selection/preview UI, stair reassignment and full storey duplication remain outstanding.


## Unreleased — atomic architectural storey duplication

- Added a canonical `level.duplicate` command and project-explorer action that duplicate floor regions, walls, rooms, hosted openings and wall constraints with collision-checked ID remapping.
- The operation is atomic and undoable/redoable; invalid geometry, invalid hosted openings, constraint failures and ID collisions reject the complete edit.
- Explicitly rejects duplication when structural members or nodes belong to the source storey rather than silently omitting engineering topology. Stairs and not-yet-modelled building systems are not copied.
- Added regression tests for remapped hosted openings/constraints, collision rejection, structural-topology blocking and undo/redo.
- This is architectural storey duplication, not complete structural/MEP storey cloning or construction validation.


## Unreleased — deterministic metric DXF plan export

- Added ASCII DXF AC1015 plan export with explicit metre units, X/Z-to-X/Y mapping, stable layer ordering and source-project provenance comments.
- Exported per-storey wall centrelines, hosted door/window extent markers, room boundaries/holes and explicit floor boundaries.
- Added finite-geometry, host-reference, opening-bounds, precision and coordinate-rounding-tolerance validation; exposed a Plan DXF toolbar action.
- Added deterministic serialization and malformed-input regression tests.
- DXF export and strict import of the emitted metric LINE/LWPOLYLINE subset are implemented with geometry comparison; general DXF interoperability, IFC/BIM semantics, 3D assemblies and structural/MEP data exchange remain outstanding.


## Unreleased — structural global-restraint and nodal-resultant diagnostics

- Added a deterministic six-DOF rigid-body restraint-rank screen using explicit support restraints and global node positions.
- Added nodal force/moment resultant bookkeeping about the global origin, including the moment contribution from position cross force; this is not a reaction or equilibrium solver.
- Unsupported member distributed loads and unresolved nodal references fail closed as incomplete; no support reactions or member forces are fabricated.
- Added closed-form regression fixtures for restraint rank, equal/opposite forces, non-zero resultant couple, applied moments and incomplete inputs.
- These are pre-analysis diagnostics only; they do not detect internal mechanisms or replace a verified structural solver.


## Unreleased — experimental linear-static 3D frame solver

- Added a deterministic, bounded in-repository 3D Euler-Bernoulli frame engine with six global DOFs per node, explicit member connectivity, SI material/section properties, local axes/roll, six rotational end-release flags, nodal actions and uniform global member line loads.
- Added support restraint application, scaled-pivot singular-system rejection, member-end force recovery, support reactions and free-DOF/global force-moment residual checks.
- Added closed-form axial-bar, cantilever point-load, cantilever uniform-load and simply-supported central-load regression fixtures, plus column, local-roll, release and mechanism cases.
- Solver is explicitly experimental and dense (default 360 DOFs); independent cross-solver validation, conditioning estimates, nonlinear/stability/design checks and professional review remain outstanding.


## Unreleased — frame conditioning diagnostics

- Added a diagonally equilibrated computed inverse 1-norm condition diagnostic using all LU inverse columns, with unresolved/high-conditioning warning metadata. This remains a floating-point diagnostic, not a rigorous error bound or stability assessment.


## Unreleased — frame solver benchmark and singular-diagnostic follow-up

- Added full-span uniform-load closed-form benchmarks for simply supported and fixed-fixed beams, checking midspan deflections, reactions, end moments, internal member-action continuity and global equilibrium.
- Added a synthetic 10¹⁰ axial-stiffness-ratio series chain to exercise the equilibrated conditioning warning.
- Added condition-estimate context to singular/mechanism errors while preserving fail-closed behavior and returning no partial structural result.
- Expanded solver provenance review to include the browser Rust/WASM Stabileo engine; its AGPL-3.0 license and lack of a documented standalone TypeScript solver API prevent integration without a separate legal/runtime decision.
- Independent cross-solver validation, broader matrix-spectrum and large-system validation, sparse solving and professional engineering review remain open.


## Unreleased — known-spectrum frame condition-number verification

- Replaced the bounded Hager inverse-norm iteration with a computed inverse 1-norm using all columns from one LU factorization of the diagonally equilibrated reduced stiffness matrix.
- Added exact 2x2 known-spectrum condition-number tests (3 and 19), plus malformed, non-finite and singular matrix handling.
- Kept the diagnostic out of the solver's acceptance gate; it does not certify stability or structural adequacy.


- GitHub Actions run 42831296463 passed on code-bearing commit c94598e292ad557848b14b4970103bf00fe769a8: 44 test files / 339 tests, TypeScript typecheck, zero reported npm vulnerabilities and production build. Existing Vite chunk-size and Node deprecation warnings were non-fatal.



## Unreleased — partial-span frame member loads

- Added optional member distributed-load start/end ratios (default full member span) and validation for finite load components and valid member intervals.
- Integrated the consistent local axial and cubic Hermite bending load vector over the loaded interval using two-point Gauss-Legendre quadrature.
- Added an analytical cantilever partial-span transverse UDL deflection benchmark, reaction/equilibrium assertions and invalid-interval rejection coverage.


## Unreleased — member point forces

- Added member point-force loading at an explicit normalized position from member start, with global XYZ force components and strict position/metadata validation.
- Added linear axial and cubic Euler-Bernoulli Hermite consistent nodal actions, including local-axis transformation and member-end release condensation.
- Added a cantilever interior point-force closed-form deflection benchmark, support-reaction/equilibrium assertions and invalid-position regression tests.
- Added Structural Data panel controls to choose member point force versus distributed force and enter the normalized point position.


## Unreleased — linearly varying member distributed loads

- Added optional global XYZ end-intensity components to member distributed forces, preserving constant-intensity behavior when omitted.
- Added three-point Gauss-Legendre consistent-load integration, exact for the supported linear intensity profile multiplied by cubic Euler-Bernoulli interpolation.
- Added Structural Data panel controls for start/end intensity, finite-value validation, model/DTO regressions and an analytical cantilever response/equilibrium benchmark.


## Unreleased — authored linear-static load combinations

- Added explicit load-case/load-combination selection to the deterministic frame solver while preserving legacy load-case ID calls.
- Applies only the stored combination factors, in stable load-case order, to nodal actions, member point forces and variable/partial distributed member-load intensities.
- Records the exact selection and factor list in solver results; rejects missing selections and non-finite scaled loads deterministically.
- Added independent closed-form cantilever superposition, support-reaction/equilibrium, factor-order determinism, negative-factor, overflow and backward-compatibility tests.
- No jurisdictional load factors, automatic design combinations, load envelopes, code compliance or structural adequacy are inferred; UI run/selection integration and human engineering review remain outstanding.

## Unreleased — structural analysis result export

- Added deterministic CSV export for the exact experimental frame-analysis result, including selection/load factors, SI node displacements and reactions, member-end actions, local axes, equilibrium residuals and numerical diagnostics.
- Added stable row ordering, CSV quoting, spreadsheet-formula neutralization and non-finite-value rejection.
- Invalidates displayed analysis results when structural model or storey definitions change.

## Unreleased — structural analysis audit export

- Extended deterministic structural result CSV with solver identity/status, condition-estimate method, conditioning warning, pivot interpretation, explicit limitations, free-DOF residual maxima and component-wise global equilibrium residuals.
- Repeated audit metadata on each node/member record to preserve context when rows are filtered or extracted; retained fixed-width schema, deterministic ordering, finite-number rejection and spreadsheet formula neutralization.


## Unreleased — independent structural beam reference fixtures

- Added solver-level regression comparisons for simply supported and fixed-fixed beams under full-span uniform loading, using separate closed-form oracle functions and publicly documented reference equations.
- Verified support reactions, simple-support end-moment boundary conditions, fixed-end moment magnitudes, a statics-derived midspan moment and global equilibrium.
- Documented fixture assumptions, SI units, global/local sign conventions, provenance and comparison tolerances.
- No external solver dependency was added; cross-solver validation and qualified structural-engineer review remain open.

## CI verification (2026-11-11)

GitHub Actions run [42955820855](https://github.com/codeforgeacademy28/spatial-home-studio/actions/runs/42955820855) passed on commit `d33d665223decfc6e56e5281c5994c3bbc5de44d`: dependency installation and npm audit reported 0 vulnerabilities; typecheck, 46 test files / 355 tests, and production build passed. The build retained a non-blocking bundle-size advisory (1,624.61 kB minified / 474.38 kB gzip), and Node emitted a non-fatal `punycode` deprecation warning. These historical CI results do not verify the current integration commit.


## Unreleased — simply supported midspan point-load verification

- Added a two-member/three-node simply supported beam regression with a central nodal point load.
- Compared support reactions, solved midspan displacement and both adjacent member-end moment magnitudes against an independent closed-form oracle; checked reaction sum and global equilibrium.
- Re-reviewed solver candidates against primary source, package and licence evidence. No external solver dependency or product adapter was added because package/API and member-load/release mappings remain unresolved.


## Unreleased — reject overlapping room-coverage region collections (2026-11-12)

- Validate target floor-domain and per-room multipolygon collections before union-based coverage calculations.
- Reject positive-area overlap within either collection so target area cannot be double-counted and overlapping same-room regions cannot be silently hidden by polygon union.
- Preserve valid edge-adjacent partitions and islands strictly inside parent-region holes.
- Add regression tests for overlapping target regions, overlapping regions within one room, adjacent target regions and nested islands.
- Reuse the existing `polyclip-ts` dependency; no package or lockfile changes.


## Unreleased — interior member point-load reference oracle

- Added an independent closed-form cantilever oracle for a transverse point load applied at a normalized interior member position.
- Strengthened solver regression to compare tip displacement/rotation, support shear/moment, recovered member-start moment and global equilibrium; invalid position ratios are rejected.


## Unreleased — finite-height joined wall-solid collision (2026-11-13)

- Added a validated, copied/frozen collision snapshot from opening-aware wall-volume layers, including region/solid metadata, volume and stitched-shell checks.
- Added continuous collision for a translating finite-height vertical cylinder, clipped to the exact vertical-overlap interval of each wall band.
- Preserved joined wall junctions, courtyard holes, hosted door passage, jamb clearance and window sill/head blocking.
- Added regression tests for tunnelling, vertical movement, elevated walls, door/window behaviour, courtyard clearance, malformed solid metadata and deterministic ordering.
- No new runtime or development dependencies.
- The geometry primitive is not yet wired into the walkthrough controller; rounded capsule end-caps, slabs/ceilings, stairs, railings, overhead solids and browser/device acceptance remain outstanding.


## Unreleased — finite-height walkthrough controller integration (2026-11-13)

- Integrated validated finite-height vertical-cylinder wall-solid sweeps into walkthrough movement; every bounded movement substep is checked continuously in plan and elevation.
- Test wall bands on all storeys, not only the selected plan level, so stair transitions account for adjacent-floor walls.
- Pass the active editable building snapshot into walkthrough controls and derive room spaces, spawn and collision from that same snapshot.
- Cache validated collision models per immutable building identity/storey; replacing the snapshot invalidates the old cache.
- Normalize the initial walkthrough camera pose to the active floor/stair datum before collision sweeps; do not interpret stale camera Y as a physical vertical teleport.
- Keep the precomputed closed-shell preview starter-model-only; restored/edited projects render their own active wall elements.
- Rounded capsule ends, slabs/ceilings, stair-edge, handrail and overhead-solid collision plus browser/device acceptance remain outstanding.


## Unreleased — parametric storey slab thickness (2026-11-13)

- Added optional positive `Level.slabThickness` in metres; the slab top follows the storey datum and extrusion extends downward.
- Drive the 3D floor-slab extrusion from the per-storey value while preserving explicit floor regions, courtyard holes and stair openings.
- Preserve backward compatibility for version-1 projects without the field using the legacy 0.18 m display default.
- Validate persisted thickness, copy explicit values during storey duplication and include the value in level-update inverse history.
- Add command-history and persistence regressions for update/undo/redo, legacy projects and invalid thickness.
- This is display geometry only; independent slab objects, structural design, reinforcement, support/edge conditions and qualified code review remain outstanding.


## Unreleased — parametric single-plane roof authoring (2026-11-13)

- Added storey-attached roof planes with explicit disconnected footprint regions and holes, plan origin, storey-relative elevation offset, X/Z rise gradients and positive normal thickness.
- Added deterministic roof plane/normal geometry helpers and derived 3D extrusion meshes; positive-area overlapping footprint regions are rejected.
- Added immutable roof add/update/remove commands, deep-cloned undo/redo, persistence validation, global element-ID checks, storey deletion guards and roof-aware storey duplication.
- Added project-explorer creation and slope/elevation/thickness inspector controls; footprint defaults to explicit floor regions or a documented wall-envelope rectangle.
- Single-plane display geometry only. Gable/hip/multi-plane roofs, pointer footprint editing, roof openings, drainage, ceiling/finish assemblies, roof collision, structural framing/load transfer, wind/snow/waterproofing design and qualified code review remain outstanding.


## Unreleased — per-member structural action equilibrium

- Added per-member local force and moment free-body residuals using recovered end actions and consistent equivalent nodal member loads.
- Added aggregate member residual maxima and included per-member balance in the analysis-level equilibrium flag.
- Extended deterministic CSV output with per-member residual vectors/magnitudes and aggregate flags; corrected audit-column alignment and enforced fixed row width.
- Added focused assertions across analytical and member-load solver fixtures. External cross-solver validation remains outstanding.


## Unreleased — finite-height horizontal floor-slab collision (2026-11-14)

- Added deterministic floor-slab region derivation from explicit floor boundaries or the renderer's wall-envelope fallback.
- Validated region topology, merged adjacent floor regions, rejected positive-area overlap, preserved holes/multiple regions and subtracted fully contained destination-storey stair openings.
- Validated closed slab prisms and added continuous finite-height vertical-cylinder collision with strict non-penetrating top/underside contact.
- Integrated slab collision across all storeys, immutable-snapshot caching and fail-closed handling for invalid floor/opening topology.
- Updated the 3D slab renderer to consume the same canonical boolean-subtracted regions used by collision.
- Added regression coverage for holes, disjoint regions, shared edges, overlap, stair opening containment, vertical tunnelling, contact semantics, degenerate wall-envelope fallback and cache invalidation.
- No new dependency. Sloped roof/ceiling, stair/rail/overhead collision, structural slab design and browser/device acceptance remain outstanding.


## Unreleased — diagonal structural coordinate verification (2026-11-14)

- Added a three-orientation plan-diagonal axial-member regression against the independent axial-bar closed form. The test checks global displacement and reaction vector rotation, local axis and end-action mapping, member equilibrium and global equilibrium.
- Re-reviewed current Awatif and PyNiteFEA primary-source manifests and licensing. No external dependency was integrated because exact release/source provenance and lossless adapter mappings remain unresolved.


## Unreleased — continuous sloped roof-solid walkthrough collision (2026-11-15)

- Added deterministic polygon-with-holes triangulation and normal-thickness triangular-prism collision geometry using existing Three.js r179 ShapeUtils/Earcut.
- Added continuous GJK support-mapping collision between the linearly swept finite-height vertical cylinder and each convex roof prism; no endpoint-only or fixed-sampling approximation is used.
- Preserved courtyard holes, nested islands represented as separate regions and disconnected regions; reject overlapping regions and verify triangle area.
- Integrated roof collision across walkthrough with immutable-snapshot caching and fail-closed invalid geometry.
- Render roof solids translucently during walkthrough so overhead collision geometry remains visible.
- Added regressions for sloped planes, normal thickness, horizontal/vertical tunnelling, holes, disjoint regions, overlap rejection, contact tolerance and cache invalidation.
- Reused existing MIT-licensed Three.js dependency; no package or copied source added. Ceilings, multi-plane roofs, roof openings, stair/rail solids, rounded capsule end-caps and browser/device acceptance remain outstanding.


## Unreleased — stair tread, landing and flight-guard collision (2026-11-15)

- Extracted a reusable deterministic convex support-mapping GJK core and routed sloped-roof collision through it.
- Added oriented stair tread/riser and landing boxes plus analytic finite-cylinder handrail/post solids; shared exact clipped guard-segment endpoints, radii and IDs with the 3D renderer and corrected diagonal riser X/Z placement.
- Integrated continuous stair-solid collision into walkthrough movement with immutable-snapshot caching. Active stair paths treat their own treads/risers/landings as support surfaces while flight rails/posts remain blocking.
- Added generic convex, stair-solid and walkthrough integration regressions.
- Segmented flight-side rails and omitted posts within canonical landing footprints so intermediate/end landing transfers remain traversable.
- Landing-perimeter guards, exact polygonal stairwell openings, ceiling/overhead solids, rounded capsule end-caps and browser/device acceptance remain outstanding; no stair/guard/egress/accessibility compliance is claimed.


## Unreleased — shared stair landing perimeter guards (2026-11-15)

- Added deterministic landing-perimeter guard rails and posts around lower, intermediate and upper landing footprints.
- Lower/upper landing edge segments are clipped against the convex floor-side corridor of their connected end flight; intermediate landing edge segments are clipped only where actual flight corridors cross the perimeter.
- Renderer and collision consume the same segment descriptors, preserving traversable flight/landing connections while blocking unconnected landing edges.
- Added regression coverage for unconnected intermediate-landing edges and lower/upper landing floor-side openings.
- This is geometric collision/rendering only, not a jurisdictional guard height, opening-limit, load-capacity or code-compliance check.


## Unreleased — exact polygonal stairwell slab openings (2026-11-15)

- Replaced rectangular stairwell slab cuts with the boolean union of each oriented flight corridor and the exact lower/intermediate/upper landing footprints used by stair solids.
- Retained legacy `openingBounds` only as a conservative validation envelope; it no longer removes unrelated slab area around diagonal flights.
- Validate every generated footprint against that envelope, validate full containment in the destination slab, and reject positive-area overlap between separate stair openings.
- Added regression coverage proving a diagonal stair remains open while slab material inside its former axis-aligned bounding rectangle but outside the actual stair footprint remains blocking.
- Reused existing polyclip-ts boolean operations and the canonical stair geometry builder; no new dependency or third-party source added.
- Arbitrary user-authored polygonal opening editing, ceiling/overhead solids, rounded capsule end-caps and browser/device acceptance remain outstanding.


## Unreleased — versioned structural solver adapter contract (2026-11-15)

- Added a versioned engine-neutral SI adapter input and async runner for a future external 3D frame solver. It preserves canonical global coordinates, six DOFs, per-end rigid/pinned connections, rx/ry/rz releases, local-axis roll, six-DOF support masks, material/section provenance and factor-scaled nodal/member load records.
- Added fail-closed candidate capability checks for DOFs, supports, member kinds, releases, local roll, nodal/member load forms, partial/linearly varying loads, support reactions, member actions and canonical local axes.
- Added strict result mapping with immutable source revision, license expression and executable SHA-256; stable node/member IDs/order; SI and finite-vector checks; canonical rolled-axis checks; released-end action checks; residual magnitude/vector consistency; support-derived free-DOF count; and mapper-recomputed per-member/aggregate equilibrium gates.
- Adapter tests use a deterministic test double only. No external solver dependency or production adapter was added; Awatif and PyNiteFEA remain blocked by documented API/provenance gaps. No dependency lockfile was fabricated.


## Unreleased — parametric ceiling solids and walkthrough head-clearance collision (2026-11-16)

- Added canonical storey-relative `CeilingSurface`: authored elevation is the visible soffit above its owning storey datum and positive thickness extends upward.
- Added immutable add/update/remove ceiling commands, nested-region cloning, atomic validation, undo/redo, storey duplication with remapped ceiling IDs and storey-deletion protection.
- Added local-project round-trip validation for ceiling dimensions, region topology, overlapping regions, storey references and cross-element IDs while preserving legacy projects without a ceiling collection.
- Added deterministic horizontal ceiling-solid generation by adapting the existing validated polygon-with-holes triangular-prism builder; disconnected regions and courtyard/service voids are preserved.
- Integrated continuous finite-height walkthrough collision against ceilings on every storey, with immutable-snapshot caching and fail-closed invalid geometry.
- Added 3D ceiling rendering and inspector controls for name, soffit height and thickness.
- Reused existing Three.js r179 ShapeUtils/Earcut and roof-solid GJK implementation; no new dependency or copied third-party source. No structural, fire, acoustic, thermal, stair-code or statutory headroom compliance is claimed.
- Browser/device acceptance and large-model profiling remain outstanding; multi-plane roofs, arbitrary ceiling openings editing, rounded capsule end-caps and non-planar overhead assemblies remain future work.


## Unreleased — PyNiteFEA 3.2.1 input mapping

- Added deterministic PyNiteFEA 3.2.1 model-plan serialization pinned to immutable MIT-licensed source revision `cfd2cd75f4c8d7141f5cdff250d1362e67668393`.
- Mapped canonical SI nodes, isotropic material shear modulus, section properties, six support DOFs, both-end rotational releases, global nodal/member loads, physical member-load distances and authored load-combination factors.
- Added geometry-specific PyNite member rotation mapping to reconcile its vertical/near-vertical local-axis fallback with canonical rolled axes.
- Added focused tests for axis reconstruction, support/release ordering, load conversion, unit boundaries and deterministic output.
- The plan explicitly records `execution: not-executed`; independent Python runner, artifact environment, result mapping and cross-solver verification remain outstanding.


## Unreleased — parametric ceiling service openings (2026-11-17)

- Added stable-ID rectangular ceiling service penetrations with editable plan centre, width, depth and rotation.
- Added one deterministic boolean material builder shared by ceiling rendering and finite-height walkthrough collision; openings outside ceiling material or overlapping another opening are rejected.
- Added immutable command/history integration, local persistence validation and nested opening-ID remapping during storey duplication.
- Added regression fixtures for rotated opening area/collision, invalid containment/overlap, command history, duplication and project round-trip.
- Reused existing polyclip-ts and Three.js geometry pipeline; no new dependency. MEP routing, sleeves/fire-stopping and code compliance are not implemented.


## Unreleased — PyNite model-plan preflight hardening (2026-11-17 to 2026-11-18)

- Hardened the PyNiteFEA 3.2.1 serializer public boundary against duplicate identities, missing/isolated nodes, malformed supports, non-finite SI material/section properties, unselected load cases, stale factor provenance and invalid member-load intervals.
- Added strict runtime shape validation for malformed top-level containers, missing material/section objects, incomplete release flags, malformed support arrays and invalid load records.
- Corrected material density mapping: canonical kg/m³ is retained and PyNite weight density is derived as N/m³ using standard gravity 9.80665 m/s².
- Required exact canonical unit-key and six-entry DOF-order sets; reject malformed node entries and canonicalize all release semantics. A 3D pinned connection maps to rx/ry/rz releases; explicit partial releases on rigid ends remain supported; semi-rigid/unknown connections are rejected.
- Added focused negative-path and conversion regression cases. CI runner failures occurred before any job steps; tests/typecheck/build are not claimed passing. No external PyNite worker is installed or executed.


## Unreleased — parametric door leaves and swing collision (2026-11-18)

- Added optional hosted door-leaf parameters for hinge side, signed swing direction, open angle and physical thickness.
- Added deterministic world-space oriented leaf solids, 2D plan leaf display, 3D panel rendering and continuous walkthrough collision against the existing GJK convex-solid kernel.
- Added immutable nested edit cloning, atomic validation and backward-compatible local persistence for legacy openings.
- New plan-editor doors receive a closed physical leaf; legacy doors remain voids until a leaf is explicitly enabled.
- Added regression tests for closed/open collision, hinge/swing orientation, persistence, undo/redo and invalid metadata.
- No new dependency. Door frames, hardware, thresholds, fire/acoustic ratings and statutory egress compliance remain unimplemented.


## Unreleased — parametric fixed window frames and glazing (2026-11-18)

- Added optional hosted window frame/glazing metadata and deterministic derivation of four frame members, central glazing and oriented plan footprint.
- Shared canonical dimensions between plan rendering, 3D wall rendering and inspector editing; newly authored windows receive a conservative default assembly while legacy windows remain unchanged.
- Added strict aperture/frame-depth/glazing validation, door/window metadata mutual exclusion, nested edit cloning and inverse-history restoration.
- Added schema, geometry, edit-history, persistence and walkthrough-policy regression tests.
- No new dependency. Operable sashes, mullions, hardware, manufacturer-backed assemblies and performance/code validation remain outstanding; windows remain conservatively opaque to walkthrough collision.


## Unreleased — joined-wall collision region-set validation (2026-11-19)

- Added one-time validation of the complete joined-wall region collection before an immutable walkthrough collision snapshot is published.
- Reject positive-area overlap between distinct region solids while preserving edge-sharing adjacency and islands occupying explicit parent holes.
- Reused the existing polyclip-ts boolean kernel; no dependency was added.
- Added regression tests for overlapping, adjacent and nested-island region sets, duplicate IDs, area metadata mismatch and malformed collision-volume input.


## Unreleased — PyNite source-provenance envelope and refreshed source pin (2026-11-19)

- Refreshed PyNiteFEA 3.2.1 source pin to upstream immutable commit `88787712a4b0ff2269d266dbef75612e7f8802a9` after reviewing nine intervening commits; adapter API/formulation files are unchanged.
- Recorded the refreshed upstream 3.2.1 uv.lock/pyproject pairing and the separate-lock/source-checkout strategy for a Python 3.11 worker.
- Preserved source load-case/load-combination selection identity, source beam/column kind, authored local-axis roll, both-end connection IDs/types and explicit release flags, plus material/section provenance.
- Rejected duplicate source connection IDs across member ends and added focused serializer regressions.
- No PyNite execution or numerical parity is claimed. CI attempts failed before job steps; all 35 serializer cases remain authored but unverified.


## Unreleased — large-coordinate planar geometry conditioning (2026-11-20)

- Added deterministic acute/near-parallel wall-offset angle-sweep fixtures at 2°, 5°, 10°, 30°, 150°, 175° and 178°, checking bounded miter fallback, finite coordinates, translation invariance at a 1,000,000,000-unit origin and input-order determinism.
- Reworked signed ring area to accumulate cross products relative to the first vertex, preventing catastrophic cancellation for small polygons at large absolute coordinates.
- Added deterministic minimum-coordinate local origins for polygon boolean operations; joined-wall region validation and complete room-coverage union/difference calculations now share local coordinates without changing canonical model coordinates.
- Reworked point-to-segment distance and point-in-ring crossing comparisons to use segment-relative values, and made sweep midpoint calculation overflow-resistant.
- Added 16 deterministic sub-millimetre gap fixtures at local and 1,000,000,000-unit translated coordinates with collision attribution, boundary distance and region-order invariance checks.
- No dependency added. CI, browser and georeferenced CAD acceptance remain outstanding.


## Unreleased — PyNite support and material provenance (2026-11-20)

- Retain canonical support IDs and semantic support kinds beside the exact six-DOF restraint mask so future reactions can be traced to authored supports without inferring restraints from labels.
- Retain optional compressive and tensile material strengths in the audit envelope; the pinned PyNite Material API accepts optional yield strength only, so compression/tension strengths remain metadata and are not strength checks.
- Add focused provenance regression, deterministic support-order permutation and semantic-label/restraint-mask independence tests.
- The focused PyNite model-plan suite now contains 37 authored cases. Execution remains unverified pending a functioning CI runner.


## Unreleased — rounded vertical capsule GJK primitive (2026-11-20)

- Added a continuous support-mapped vertical capsule sweep against arbitrary convex solids, with spherical end caps and a central vertical segment.
- Kept the existing flat-ended cylinder API unchanged; the new primitive validates total height against capsule diameter and reuses the existing local-origin GJK/contact-tolerance pipeline.
- Added regressions distinguishing rounded-end contact from flat-cylinder contact, central-body overlap, continuous tunnelling and invalid dimensions.
- This is a geometry primitive only; walkthrough controller and wall-region collision are not yet switched to capsule semantics.


## Unreleased — rounded-capsule walkthrough integration (2026-11-20)

- Switched walkthrough movement, spawn validation and bounded substeps to a single vertical capsule body profile across walls, floor slabs, stairs, roofs and ceilings.
- Stair, roof and ceiling convex-prism queries use exact support-mapped capsule GJK with spherical end caps.
- Replaced conservative constant-radius wall/slab polygon adapters with tolerance-bounded varying-radius capsule queries that derive horizontal clearance from the capsule's vertical cross-section against each wall/slab elevation band.
- Added deterministic recursive segment-to-boundary distance bounds, preserving joined wall openings and slab courtyard/stairwell holes. Unresolved uncertainty is conservatively treated as contact at the declared linear tolerance, with a defensive recursion-depth cap.
- Added regressions for upper-cap clearance, central-body collision, continuous sweeps, hosted door passage, jamb clearance and slab courtyard holes.
- No statutory headroom, egress, accessibility or structural compliance is implied. Tests remain authored but unexecuted pending a functioning CI runner.
