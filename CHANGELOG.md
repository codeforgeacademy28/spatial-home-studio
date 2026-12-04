## 2026-12-01 — Pinned PyNite simply-supported midspan point-load benchmark

- Added a real PyNite worker benchmark for closed-form Fixture C using two 2 m members, a shared midspan node and a 2,000 N factored nodal point load. It checks reactions, midspan displacement/rotation, support and centre member-end moments, and global force/moment equilibrium.
- Corrected Fixture C's closed-form midspan deflection to 0.0011111111111111111 m from PL³/(48EI) for P=2,000 N, L=4 m, E=200 GPa and I=1.2e-5 m⁴; the prior documented 0.002777777777777778 m was arithmetically inconsistent with those inputs.
- Added a Python-only feature-branch workflow that verifies the immutable PyNite source SHA and runs the worker test module with exact dependency versions, independently of npm/TypeScript CI. The run is pending; no real-engine benchmark pass is claimed yet.

## 2026-12-01 — Preserve small finite structural loads

- Removed the fixed 1e-9 geometric epsilon from structural load non-zero validation. After finite checks, an authored load is non-zero when any component is exactly non-zero; exact-zero vectors remain invalid. This lets tiny finite loads reach the solver's explicit equilibration/recovery underflow guards instead of being rejected as malformed. Added a 1e-200 N model-validation regression and documented the dimensional rationale. Follow-up PR is stacked on PR #291. CI run 46667463082 passed typecheck and all 41 frame-solver plus 12 structural-model tests; overall Vitest still had 500 passed/5 failed assertions and nine empty Node server suites, so the production build was skipped. The PyNite Python worker was not run.

## 2026-12-01 — CI typecheck regression repairs

- Fixed 13 strict TypeScript errors exposed after npm 11.21.3 allowed CI to progress: remote structural-selection narrowing and nullable condition formatting; recursive IFC placement return/parameter inference; readonly IFC route tuple serialization; and the deliberately invalid PyNite source-revision test cast. Runtime IFC coordinate operations and solver model contracts are unchanged. The follow-up PR is stacked on PR #290; typecheck, Vitest and production build are pending a fresh run.

## 2026-12-01 — CI npm pin execution result

- PR #289 Actions run 46665471666 verified the Node 22.23.5/npm 11.21.3 pin, installed 164 packages and passed both npm audit steps with 0 vulnerabilities. Typecheck then exposed TS1005 at src/domain/building-systems.test.ts:178; unit tests and production build were skipped. PR #290 contains the minimal missing-parenthesis correction; its CI rerun is pending. No application test/build or structural benchmark pass is claimed.

## 2026-12-01 — CI-exposed BOQ test syntax correction

- Fixed a missing closing parenthesis in the overflowing BOQ subtotal test assertion after the pinned npm toolchain allowed CI to reach TypeScript typecheck. No production quantity/BOQ logic changed. Follow-up PR is stacked on CI remediation PR #289; typecheck, Vitest and build remain pending execution.

## 2026-12-01

- **CI npm toolchain remediation:** the latest observed npm 10.9.9 install on Node 22.23.5 failed in Arborist peer resolution with "Cannot read properties of null (reading 'edgesOut')" (Actions run 46572686816). Pin Node 22.23.5 and npm CLI 11.21.3 in application CI and the Node-based PyNite workflow jobs; assert the npm version before installing dependencies. Upstream npm issue #9787 records the npm 10 failure and npm 11 fix. This is a toolchain remediation awaiting CI confirmation, not a test pass. No npm lockfile exists yet, so full dependency reproducibility remains outstanding. See docs/CI_TOOLCHAIN.md.

## 2026-11-30

- **Pinned PyNite simply-supported beam benchmark:** add a real-engine two-element 4 m beam fixture under a full-span uniform load. Compare both support reactions, exact midspan deflection/moment references, simple-support end moments, and global force/moment balance. Update benchmark, PyNite mapping, worker README and implementation-status documentation. The test is authored but not executed; no PyNite or application CI pass is claimed.

## 2026-11-29

- **Structural solver finite-result guards:** reject non-finite global stiffness entries and accumulated loads before support reduction; reject non-finite global displacement residuals before reaction mapping and non-finite force/moment resultants before returning analysis output. Added regression fixtures for overflow during accumulation of individually finite member stiffness contributions and nodal loads. Tests remain unexecuted because the available Actions run failed before steps began; no typecheck, test, audit or production-build pass is claimed.

## Unreleased — reject underflowed loads and displacements in the equilibrated frame solve (2026-11-28)

- Reject a non-zero reduced SI load that becomes exact zero during symmetric stiffness equilibration (UNDERFLOW_EQUILIBRATED_LOAD).
- Reject a non-zero equilibrated displacement that becomes exact zero during recovery to physical SI units (UNDERFLOW_RECOVERED_DISPLACEMENT).
- Add finite-input beam regressions for both representational-loss paths. Tests remain unexecuted pending CI runner availability; no build or solver benchmark pass is claimed.

## Unreleased — solve the reduced frame system in symmetric equilibrated coordinates (2026-11-27)

- Apply the same symmetric diagonal equilibration to the actual dense LU solve that is already used by the Cholesky preflight and condition estimator: solve the equilibrated reduced stiffness/load system, then recover original SI displacements.
- Reject malformed/non-finite reduced systems, unsafe diagonal scaling, non-finite equilibrated loads and non-finite displacement recovery; do not regularize or silently alter the stiffness.
- Expose the exact reduced-system solve method in numerical diagnostics and deterministic CSV exports; clarify that the minimum scaled pivot is measured on the equilibrated matrix.
- Add extreme common stiffness/load-scale cantilever regression coverage, deterministic overflow-failure fixtures and CSV method-alignment assertions. Tests remain unexecuted while GitHub Actions runner allocation is blocked.

## Unreleased — independently audit PyNite global and member equilibrium (2026-11-23)

- Recompute whole-model force/moment resultants from canonical SI nodal/member loads, exact combination factors and returned support reactions after worker-result parsing.
- Recompute per-member free-body force/moment residuals from returned global end actions and independently integrated point/distributed member-load resultants.
- Integrate linearly varying distributed-load first moments directly, including sign-changing zero-resultant cases; use the first submitted node as a deterministic local moment reference to avoid large absolute-coordinate offsets.
- Expose residual vectors, scale-aware numerical tolerances and explicit pass flags without changing the worker's independent-benchmark or design-code flags.
- Add focused analytical/resultant fixtures (including empty-frame rejection) and protocol coverage. Tests are authored but not executed while the Actions quota/runner deferral remains in force.

## Unreleased — preserve authored PyNite member-end release masks (2026-11-22)

- Align the TypeScript PyNite serializer and Python worker with the canonical member-end release contract: the exact authored local rx/ry/rz flags are authoritative, and a generic pinned label never expands them.
- Reject pinned member ends without an explicitly authored rotational release; reject stale worker plans whose twelve PyNite flags do not match source connection provenance.
- Add TypeScript/Python regressions for partial pinned releases, missing releases, all-axis expansion mismatch and exact def_releases argument mapping.
- Tests remain unexecuted while GitHub Actions runner/quota availability is blocked.

## Unreleased — durable PyNite execution records (2026-11-20)

- Add PostgreSQL-backed execution-job persistence for canonical request envelopes, input hashes, lifecycle state, solver results, provenance and structured errors.
- Require an injected durable store in the isolated service and persist before acknowledging submissions; status reads now use the durable record.
- Recover abandoned queued/running records as explicit worker-restart failures instead of silently losing them or automatically replaying stale analyses.
- Add persistence, restart-recovery and adapter query-contract tests; include the new tests and migration in the worker workflow.
- The queue/dispatcher remains process-local and single-instance; multi-worker leases, retries/idempotency, live PostgreSQL integration, retention, deployment wiring and frontend integration remain open. Tests are authored but unexecuted while Actions quota is deferred.

## Unreleased — material-aware preliminary structural quantities (2026-11-20)

- Extend structural prism quantities with explicit material identity, density and density-derived mass for columns, beams and foundations when an authored material is assigned.
- Aggregate known mass separately and report elements with unassigned material; missing material properties are never inferred.
- Add structural inspector summary and CSV export with SI volume/mass fields and explicit scope limitations.
- This remains a preliminary geometric takeoff, not a complete BOQ: junction overlap, openings, reinforcement, waste, slabs, walls, finishes and excavation remain excluded. Tests are authored and await CI execution.

## Unreleased — isolated PyNite reference worker (2026-11-20)

- Added a JSON-lines Python worker pinned to PyNiteFEA 3.2.1 immutable source revision `88787712a4b0ff2269d266dbef75612e7f8802a9`.
- Implemented SI model-plan construction for nodes, materials, sections, frame members, six-DOF support masks, twelve member-end release flags, nodal loads, member point/distributed loads and the selected load combination.
- Added fail-closed runtime validation for solver/source pin, model topology, IDs, units, finite properties, support/release dimensions and load extents; errors are returned as structured protocol envelopes with no partial results.
- Added extraction of nodal displacements/reactions and local/global member end actions, with finite-value checks.
- Added typed TypeScript request/result protocol validation and an isolated Python CI workflow with pinned runtime dependencies and cantilever point-load, axial-bar and uniform distributed-load closed-form parity tests.
- Worker execution is not yet connected to the browser UI or a deployed backend. Passing worker CI is required before solver outputs can be surfaced as engineering results; code-design checks and statutory compliance are not implemented.

## Unreleased — support restraint/provenance independence regressions (2026-11-20)

- Added a deterministic support-order permutation regression and proved the semantic support kind remains audit metadata: changing the label does not regenerate or alter the authored six-DOF restraint mask.
- The focused PyNite model-plan suite now contains 37 authored cases. Execution remains unverified pending a functioning CI runner.

## Unreleased — preserve support and material provenance in the PyNite plan

- Retain canonical support IDs and semantic support kinds beside the exact six-DOF restraint mask so future reactions can be traced to authored supports without inferring restraints from labels.
- Retain optional compressive and tensile material strengths in the audit envelope; the pinned PyNite Material API accepts optional yield strength only, so these two fields remain metadata and are not strength checks.
- Add a focused provenance regression; the PyNite serializer suite now contains 36 authored cases. CI execution remains unverified.

## Unreleased — record refreshed-source CI blocker

- Record final code-bearing PR #134 head 69ffa07d0440f838d1179f08f90cc1a51c3c1341 run 44537984648 and its rerun: both failed before exposing job steps, and log downloads returned BlobNotFound. No repository checks executed; the 35 serializer cases remain unverified.

## Unreleased — record PR #134 runner startup blocker

- Record actual final code-bearing PR #134 Actions run 44537588649 and its failed-job rerun: both failed before exposing any job steps; the log endpoint returned BlobNotFound. No typecheck, test, audit or production build ran, so the 35 authored serializer cases remain unverified.

## Unreleased — refresh PyNite source pin and lock provenance

- Refresh the PyNiteFEA 3.2.1 source pin to upstream commit 88787712a4b0ff2269d266dbef75612e7f8802a9 after reviewing the nine commits since the earlier pin; the FEModel3D, Member3D and Node3D API/formulation files used by the adapter are unchanged.
- Record the vectorized Analysis._unpartition change and upstream equivalence tests, the P-Delta member-result fix, and the refreshed 3.2.1 uv.lock/identical pyproject pairing.
- No PyNite execution or numerical parity is claimed; worker dependency installation and CI execution remain outstanding.

## Unreleased — PyNite dependency-lock provenance recheck

- Inspect the pinned PyNite 3.2.1 source and discover its bundled uv.lock is stale (project lock entry 3.2.0 versus pyproject 3.2.1).
- Verify refreshed upstream uv.lock at commit 88787712a4b0ff2269d266dbef75612e7f8802a9 records 3.2.1 and the pyproject blob is identical to the selected source commit; document a separate-lock/source-checkout strategy for a Python 3.11 worker.
- Recheck Awatif current source: wildcard component dependencies, Node 22/Vite 8, developer-local Eigen build path and four-DOF bending-only release map remain integration blockers.

## Unreleased — PyNite source-provenance envelope

- Preserve the original load-case/load-combination selection identity in the deterministic PyNite model plan instead of retaining only the synthetic execution-combination name.
- Preserve source beam/column kind, authored local-axis roll, start/end connection IDs/types and explicit source release flags separately from the effective PyNite release mapping.
- Preserve material and section provenance strings for audit/result traceability; free-text provenance is not treated as certification evidence.
- Reject duplicate source connection IDs across member ends.
- Add three focused serializer regressions; 35 cases are authored but remain unverified because the preceding Actions run failed before exposing any runner steps.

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

- Added a deterministic Hager 1-norm inverse estimate on diagonally equilibrated reduced frame stiffness, including unresolved/high-conditioning warning metadata and focused regression coverage. This remains a diagnostic estimate, not a certified condition number or stability assessment.


## Unreleased — verified frame conditioning benchmarks

- Replaced the bounded Hager iteration (which can materially underestimate some small-matrix condition numbers) with a computed inverse 1-norm using all inverse columns from one LU factorization of the diagonally equilibrated reduced stiffness matrix.
- Added known-spectrum regression fixtures with exact equilibrated 1-norm condition numbers 3 and 19, plus malformed and singular matrix handling. The value remains a floating-point diagnostic, not a stability certificate.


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

GitHub Actions run [42955820855](https://github.com/codeforgeacademy28/spatial-home-studio/actions/runs/42955820855) passed on commit `d33d665223decfc6e56e5281c5994c3bbc5de44d`:

- Dependency installation and npm audit: **0 vulnerabilities**; high/critical gate passed.
- TypeScript typecheck: passed.
- Unit tests: **46 test files / 355 tests passed**.
- Production build: passed; 2,181 modules transformed in 7.83 s.
- Existing non-blocking bundle advisory remains: JavaScript output 1,624.61 kB minified / 474.38 kB gzip, above the configured 500 kB chunk warning threshold.
- A non-fatal Node.js `punycode` deprecation warning was emitted during CI cleanup.

These checks verify the automated software regression suite, not independent cross-solver validity, structural adequacy or professional approval. Browser/device acceptance remains outstanding.


## Unreleased — simply supported midspan point-load verification

- Added a two-member/three-node simply supported beam solver regression with a central nodal point load.
- Compared support reactions, solved midspan displacement and both adjacent member-end moment magnitudes against an independent closed-form oracle; checked reaction sum and global equilibrium.
- Re-reviewed solver candidates against primary source, package and licence evidence. No external solver dependency or product adapter was added because the Awatif 3.4.0 package/API boundary and member-load/release mappings remain unresolved.


## CI verification for the midspan point-load increment (2026-11-11)

GitHub Actions run [43032369065](https://github.com/codeforgeacademy28/spatial-home-studio/actions/runs/43032369065) completed successfully on commit `8e6270009c7566c78e67b68270988203732e737c`:

- Dependency installation completed; npm audit reported **0 vulnerabilities**, and the high/critical vulnerability gate passed.
- TypeScript typecheck passed.
- Vitest: **46 test files / 356 tests passed** (including the new two-element midspan point-load reference test).
- Production build passed; 2,181 modules transformed in 5.96 s.
- Existing non-blocking bundle advisory remains: JavaScript output 1,624.61 kB minified / 474.38 kB gzip, above the configured 500 kB warning threshold.
- Non-fatal warnings remain for Node.js `punycode` deprecation and GitHub Actions actions/checkout@v4 and setup-node@v4 targeting Node.js 20 while the runner forces Node.js 24.

This run verifies the code at commit `8e6270009c7566c78e67b68270988203732e737c`; it does not establish independent cross-solver validation, structural adequacy or safety. The subsequent documentation-only updates are checked by the current PR run separately.


## Unreleased — interior member point-load reference oracle

- Added an independent closed-form cantilever oracle for a transverse point load applied at a normalized interior member position.
- Strengthened the solver regression to compare tip displacement/rotation, support shear/moment, recovered member-start moment and global equilibrium; invalid position ratios are rejected.


## CI verification for the interior member point-load increment (2026-11-12)

GitHub Actions run [43231649746](https://github.com/codeforgeacademy28/spatial-home-studio/actions/runs/43231649746) completed successfully on commit c43144ea077a7cdc14c9107c0df5e0546761c2a2:

- Dependency installation completed; npm audit reported 0 vulnerabilities and the high/critical dependency gate passed.
- TypeScript typecheck passed.
- Vitest: 46 test files / 357 tests passed, including the new cantilever interior member point-load oracle comparison and range-validation regression.
- Production build passed; 2,181 modules transformed in 5.69 s.
- Non-blocking bundle warning remains: JavaScript output 1,624.61 kB minified / 474.38 kB gzip, above the 500 kB chunk advisory threshold.
- Non-fatal Node.js punycode deprecation and GitHub Actions Node.js 20-to-24 migration warnings remain.

This verifies the repository CI suite for the recorded commit. Browser/device acceptance, independent second-solver parity and qualified engineering review remain outstanding; this CI result is not a structural safety or adequacy certification.


## Unreleased — per-member structural action equilibrium

- Added per-member local force and moment free-body residuals using recovered end actions and consistent equivalent nodal member loads.
- Added aggregate member residual maxima and included per-member balance in the analysis-level equilibrium flag.
- Extended deterministic CSV output with per-member residual vectors/magnitudes and aggregate flags; corrected metadata audit-column alignment and enforced fixed row width.
- Added focused assertions across existing analytical and member-load solver fixtures. External cross-solver validation remains outstanding.


## Unreleased — diagonal structural coordinate verification (2026-11-14)

- Added a three-orientation plan-diagonal axial-member regression against the independent axial-bar closed form. The test checks global displacement and reaction vector rotation, local axis and end-action mapping, member equilibrium and global equilibrium.
- Re-reviewed current Awatif 3.4.0 and PyNiteFEA 3.2.1 primary-source manifests and licensing. No external dependency was integrated because exact release/source provenance and lossless adapter mappings remain unresolved.


- CI for the diagonal plan-axis axial regression passed on 2026-11-14: 46 test files / 360 tests, typecheck, dependency audit (0 vulnerabilities) and production build all passed in GitHub Actions run 43601722545.



## Unreleased — versioned structural solver adapter contract (2026-11-15)

- Added a versioned engine-neutral SI adapter input and async runner for a future external 3D frame solver. It preserves canonical global coordinates, six DOFs, per-end rigid/pinned connections, rx/ry/rz releases, local-axis roll, six-DOF support masks, material/section provenance and factor-scaled nodal/member load records.
- Added fail-closed candidate capability checks for DOFs, supports, member kinds, releases, local roll, nodal/member load forms, partial/linearly varying loads, support reactions, member actions and canonical local axes.
- Added strict result mapping with immutable source revision, license expression and executable SHA-256; stable node/member IDs/order; SI and finite-vector checks; canonical rolled-axis checks; released-end action checks; residual magnitude/vector consistency; support-derived free-DOF count; and mapper-recomputed per-member/aggregate equilibrium gates.
- Adapter tests use a deterministic test double only. No external solver dependency or production adapter was added; Awatif and PyNiteFEA remain blocked by documented API/provenance gaps. No dependency lockfile was fabricated.



## Unreleased — PyNiteFEA source/API candidate re-review (2026-11-15)

- Resolved PyNiteFEA 3.2.1 to immutable Git source commit `cfd2cd75f4c8d7141f5cdff250d1362e67668393` and inspected its MIT manifest/license plus support, release, roll, nodal/member-load and linear-analysis APIs.
- Promoted PyNiteFEA to the leading CI-only independent reference candidate; documented radians/degrees, normalized-distance/metre, vector-load, release and local-axis/sign conversion requirements. Its PyPI wheel remains un-attested, so a future harness must build from the immutable Git commit with a pinned Python dependency environment.



- Adapter contract CI: GitHub Actions run [43722204057](https://github.com/codeforgeacademy28/spatial-home-studio/actions/runs/43722204057) passed (0 npm audit vulnerabilities, typecheck passed, 47 test files / 377 tests passed, production build passed; 2,181 modules, 8.95 s). A prior negative-zero assertion failure was corrected by canonicalizing scaled `-0` to `0`.


## Unreleased — PyNiteFEA input mapping

- Added a deterministic PyNiteFEA 3.2.1 model-plan serializer pinned to immutable MIT-licensed source revision `cfd2cd75f4c8d7141f5cdff250d1362e67668393`.
- Mapped canonical SI nodes, isotropic material shear modulus, section properties, six support DOFs, both-end rotational releases, global nodal/member loads, physical member-load distances and authored load-combination factors.
- Added geometry-specific PyNite member rotation mapping to reconcile its vertical/near-vertical local-axis fallback with the canonical rolled axes.
- Added focused tests for axis reconstruction, support/release ordering, load conversion, unit boundaries and deterministic output. The plan explicitly records that PyNite has not been executed; independent Python runner, artifact environment, result mapping and cross-solver verification remain outstanding.


## Unreleased — PyNite model-plan preflight

- Hardened the PyNiteFEA 3.2.1 serializer's public boundary against duplicate identities, missing/isolated nodes, malformed supports, non-finite SI material/section properties, unselected load cases, stale factor provenance and invalid member-load intervals.
- Added 12 focused negative-path tests and one positive SI weight-density conversion test. Execution remains pending a successful CI runner; no external solver was installed or executed.

- Corrected PyNite material density mapping: canonical kg/m^3 is retained and a separate N/m^3 rho value is derived using 9.80665 m/s^2, matching pinned self-weight and consistent-mass source semantics.


## Unreleased — PyNite serializer runtime-boundary correction (2026-11-18)

- Corrected the PyNite material output mapper to calculate and validate SI weight density in its own scope; the previous preflight-local value was not available to the output mapper and would prevent compilation.
- Added runtime guards for malformed top-level containers, incomplete member-end release definitions, missing material/section objects, malformed support arrays and invalid load records.
- Added focused negative-path regressions. CI execution remains pending; no test, typecheck, build or external PyNite run is claimed.


- Tightened the PyNite serializer's runtime boundary to require the exact canonical unit-key set and six-entry DOF order, and reject malformed node entries; added focused regressions.


- Corrected the PyNite serializer to translate a 3D pinned connection into rx/ry/rz member-end releases while preserving explicit partial releases on rigid ends; reject semi-rigid and unknown connection types.


- Finalized pinned-end mapping (pinned => all rx/ry/rz releases; rigid => explicit releases), runtime type validation, and reconciled the serializer regression suite to 32 authored cases. CI run 44320753146 failed before any steps/logs were available; tests are not claimed passing.


## Unreleased — PyNite worker boundary hardening (2026-11-20)

- Reject duplicate support records for one node to prevent PyNite's full-mask `def_support` calls from overwriting prior restraints.
- Validate member kind, local-axis roll, end-connection provenance and rotational-only release masks against the serialized source model.
- Reject duplicate JSON keys and non-standard numeric constants at the JSON-lines boundary.
- Add regression coverage for support overwrite, release mismatch, pinned-end expansion and strict JSON parsing.
- Verification remains blocked by GitHub Actions jobs failing before runner steps; no test/build pass is claimed.

- Recompute and validate PyNite member rotation from geometry and authored local-axis roll, including vertical-member basis handling; add tampering and vertical-axis regression cases.

- Added a real-engine 90° rolled-cantilever benchmark for local-axis bending-inertia orientation; execution remains pending a functioning CI runner.

- Added real-engine closed-form benchmark fixtures for interior member point loading and cantilever torsion; verification is pending CI runner availability.

## Unreleased — inclined PyNite member benchmark

- Added a pinned real-engine 3-4-5 inclined-member axial benchmark with global displacement and support reaction checks against the closed-form axial-bar solution.
- Execution remains blocked because the current GitHub Actions jobs terminate before runner allocation; no test pass is claimed.

## GitHub Actions runner-start investigation (2026-11-20)

- Confirmed both CI and PyNite workflow definitions create jobs, but the latest jobs terminate before runner assignment: no runner ID/name, no steps, empty step list, and no downloadable job log (GitHub log endpoint returns BlobNotFound).
- Re-ran failed jobs from the latest head; the new attempts again ended before steps/log creation. This rules out a test-command failure but does not identify the account-side cause.
- Repository metadata confirms the linked account has admin permission and the repository is private. The public GitHub status API reported all systems operational at 2026-11-20 14:24 UTC; this does not exclude a repository/account-specific Actions provisioning or quota issue.
- Workflow YAML inspected: both jobs use the valid GitHub-hosted `ubuntu-latest` runner label and contain ordinary checkout/setup/test steps. No YAML edit can repair a job that GitHub fails before assigning a runner.
- A fresh push-triggered run is being used to distinguish a stale failed-run record from a persistent runner-assignment problem. If it also fails before runner allocation, account Actions usage/billing and GitHub Support investigation are required.## Unreleased — multi-member PyNite benchmark (2026-11-20)

- Added a real-engine two-member axial-chain benchmark with an intermediate node. It checks cumulative displacement at the intermediate and free nodes, total support reaction, and both member result identities against the closed-form axial-bar solution.
- This exercises multi-member topology and displacement continuity at a shared node. The test is authored but remains unexecuted until GitHub Actions provisions a runner.


## Unreleased — independent PyNite frame validation fixtures (2026-11-20)

- Added a separate 2D Euler-Bernoulli frame stiffness reference implementation in the Python test suite, assembling global stiffness and independently solving free DOFs and support reactions.
- Added pinned-engine one-bay portal-frame and two-storey/one-bay frame benchmarks with displacement and support-reaction comparisons against the independent reference.
- Added a partial beam-end rotational release regression that checks the released end moment, plus local member-end force/torsion balance assertions.
- Added an unrestrained-frame fail-closed test for the solver stability/error boundary.
- These benchmarks are authored but not executed. GitHub Actions runner allocation remains unresolved; no PyNite numerical parity, test pass or production solver validation is claimed.


## Unreleased — structural engineering review gate (2026-11-20)

- Added `docs/PYNITE_STRUCTURAL_ENGINEERING_REVIEW.md`, a professional review checklist covering formulation, model assumptions, unit/axis/release mapping, numerical verification, stability, jurisdictional design checks and reviewer sign-off.
- The checklist is a release gate only; no engineer review, second-maintained-solver comparison, code compliance or construction approval is claimed.


- Strengthened the portal-frame member free-body regression to check all three local force sums and all three local moment balances, including end-force lever arms, for nodal-load-only members.


## Unreleased — expanded solver validation and isolated cross-engine QA (2026-11-20)

- Added a skew 3D axial member benchmark, systematic portal-beam start/end/both-end rotational release cases, and 1/2/4/8 element cantilever mesh-refinement checks.
- Added a separate OpenSeesPy 3.8.0.0 CI job to compare one-bay portal-frame displacements and support reactions against PyNite.
- Added `docs/PYNITE_CROSS_SOLVER_LICENSE_DECISION.md` to record engine selection, provenance and licensing boundaries. OpenSeesPy remains CI-only; commercial product or cloud deployment requires separate licensing permission.
- These new tests are authored but not numerically verified until GitHub Actions runners execute them.


## Unreleased — expanded OpenSeesPy parity fixtures (2026-11-20)

- Refactored the isolated cross-engine test harness to clean up OpenSees global model state with a `finally` block even when solver calls or assertions fail.
- Added a two-storey portal-frame displacement and support-reaction comparison alongside the one-bay portal fixture.
- The new fixture is authored but not executed. Monthly GitHub Actions quota exhaustion is the current suspected CI blocker; workflow execution is deferred until quota resets. No test, parity, audit, typecheck or build pass is claimed.


## Unreleased — roadmap status reconciliation (2026-11-20)

- Reconciled the structural frame input contract checkbox: authored local-X roll and explicit per-end rotational releases are implemented in the canonical model and Structural inspector.
- Added a workstream-by-workstream status audit to docs/ROADMAP.md, distinguishing partial implementation from complete capabilities and recording remaining release gates for structural analysis, MEP/roof/ceiling/finishes, BOQ, IFC/CAD, catalogues, storey operations and device acceptance.
- Recorded the monthly GitHub Actions quota deferral. Numerical test execution remains pending; no solver validation or production-readiness claim is made.


## Unreleased — authenticated PyNite job service scaffold (2026-11-20)

- Added a standalone authenticated Node.js job API for pinned PyNite model-plan submission, status and cancellation.
- Added bounded request/response sizes, queue/concurrency, timeout and retained-job count; result provenance includes the canonical solver/source pin and SHA-256 of submitted input.
- Added digest-pinned Docker execution with network isolation, read-only root, non-root identity, dropped capabilities, no-new-privileges and CPU/memory/PID limits.
- Added service unit tests and wired them into the pinned worker workflow. Tests and real container lifecycle remain unexecuted due the current Actions quota deferral.
- Documented missing production controls: durable result storage, tenant authorization, rate limiting, audit/monitoring, attested worker image, frontend integration and result invalidation.
- Updated the roadmap with the user's exact B–E workstream definitions and evidence-based completion states. Structural design/code checks and qualified engineer approval remain outstanding.


## Unreleased — structural inspector and solver safety regressions (2026-11-20)

- Exposed the canonical deterministic local-axis calculation and displayed the computed member triad in the structural inspector, using explicit endpoint nodes and authored roll.
- Added horizontal/inclined/near-vertical axis orthonormality and degenerate-member tests.
- Added a pinned-base, double-released portal-frame sway mechanism regression to require fail-closed solver behavior.
- Expanded backend job-service tests for oversized payloads, malformed JSON, timeout and queue backpressure.
- All added tests remain authored/unexecuted pending available CI capacity.


## Unreleased — project-authorized solver gateway and stale-result suppression (2026-11-20)

- Added an authenticated application gateway that delegates identity and project access to host-provided adapters, builds solver plans from trusted project state, and keeps the solver service credential server-side.
- Added per-subject/project job access control and regression coverage for cross-user read denial.
- On status polling, the gateway now recomputes the authorized model-plan SHA-256; changed or unavailable model inputs cause queued/running work to be cancelled and all old result payloads to be suppressed as stale.
- Added deterministic structural-model snapshot comparison tests across geometry, releases, supports, material/section properties, loads and combinations.
- Frontend polling and durable multi-instance job ownership are still outstanding; tests remain authored and unexecuted pending CI capacity.


## Unreleased — PostgreSQL worker queue lease foundation (2026-11-20)

- Added a schema migration for worker claims, lease expiry, fencing tokens and attempt tracking.
- Added atomic PostgreSQL queue primitives using `FOR UPDATE SKIP LOCKED`, token-fenced lease renewal and terminal writes, plus explicit expired-lease failure handling.
- Added SQL-contract tests and included them in the pinned PyNite workflow.
- The current service dispatcher is not yet integrated with these primitives; the service remains single-instance only. No live PostgreSQL test or deployment is claimed.


## Unreleased — spatial frame benchmark coverage (2026-11-20)

- Added a 3D cantilever analytical benchmark combining both principal-axis bending and torsion, with checks for tip translations/rotation and all six support reaction components.
- The fixture is authored but unexecuted. Independent OpenSeesPy parity remains planar; full 3D cross-engine validation and professional review are still release gates.


## Unreleased — distributed worker integration foundation (2026-11-21)

- Added a PostgreSQL lease-based independent worker runner with polling, bounded concurrency, heartbeat renewal, fencing-token result persistence and lease-loss handling.
- Added external-worker API mode to prevent API replicas from dispatching solver work in process; cancellation revokes the active database claim.
- Added bounded terminal execution-job retention pruning and migration 004 index.
- Added a same-origin frontend API client for submission, polling and cancellation.
- Added a non-root worker image definition and manually gated GHCR build, vulnerability scan, SBOM and build-provenance attestation workflow.
- Live PostgreSQL integration, actual identity/project provider wiring, editor UI mounting, image publication/deployment, solver benchmark execution and qualified engineering review remain unverified.
- MEP, roofs, ceilings, finishes, IFC/CAD exchange and complete authoritative BOQ remain future platform work.


## 2026-11-21 — PostgreSQL migration and integration harness

- Added an advisory-lock-protected PostgreSQL migration runner with transactional per-file application and SHA-256 drift detection.
- Added an explicit migration CLI requiring `DATABASE_URL`; no database target is inferred.
- Added an opt-in disposable-PostgreSQL integration suite covering concurrent worker claims, fencing-token rejection, queued/running cancellation, expired lease recovery and terminal retention.
- Wired the integration suite into the worker workflow. It remains skipped until the repository configures `PYNITE_TEST_DATABASE_URL` to a dedicated disposable database.
- No live database migration or integration test is claimed as executed.


## 2026-11-21 — building systems, remote analysis and deployment scaffolding

- Added deterministic building-systems domain types and validation for roofs, ceilings, finishes, and electrical/water/drainage/HVAC/fire component registers.
- Added preliminary traceable quantities for wall surfaces/volumes, room floors, roofs, ceilings, finishes and MEP route lengths, plus sourced-rate-only INR BOQ assembly.
- Added a mounted systems editor with roof/ceiling/finish/MEP authoring and quantity CSV export; rendered roof and ceiling surfaces in the 3D viewport.
- Added persistence validation and round-trip tests for optional systems.
- Mounted authenticated remote structural analysis submit/poll/cancel UI behind `VITE_PYNITE_REMOTE_ENABLED`.
- Added API, worker and fail-closed gateway runtime entrypoints. Real identity/project modules and deployment configuration remain required.
- Added a 3D OpenSeesPy cantilever comparison fixture for biaxial bending, torsion, displacements and support reactions. Authored, not executed.
- Hardened worker image builds to require a digest-pinned Python base and install generated transitive hash-locked dependencies; added commit-SHA image tags.
- No live DB, numerical test, image build, attestation, deployment or professional review is claimed.


- Extended DXF export with roof footprints/ridge lines, ceiling outlines, 3D MEP route linework and structural plan layers.
- Added XYZ route-coordinate authoring for cable, pipe, duct and drain components, with deterministic 3D length quantities.


- Added 3D MEP route rendering and elevation-preserving DXF LINE import/export with round-trip regression coverage.
- Expanded preliminary quantity takeoff to include openings, stair openings, structural member volumes and assigned-material mass.
- Hardened finish measurement rules so wall area must be explicitly measured and room-derived finish areas cannot cross storeys.


- Added strict MEP route topology/unit validation and BOQ duplicate-row, invalid-quantity and overflow guards.
- Integrated building-system edits with undo/redo and storey duplication, including roof, ceiling, finish and MEP element ID/reference remapping.
- Expanded finish authoring to floor, wall and ceiling surfaces with room-derived horizontal areas and explicit wall area input.

- Storey duplication now carries roof, ceiling, finish and MEP elements with remapped room references and atomic undo; quantity and pricing aggregation now fails closed on overflow.


- Hardened MEP metadata validation by discipline and physical-value semantics; explicit quantities now require units. Added regression coverage. No MEP sizing or compliance claim.

- Reject invalid persisted roof kinds, finish-material units and MEP quantity units at runtime, with regression coverage.


- Hardened BOQ row provenance and rejected orphaned rates. Added first-pass electrical current and circular-pipe velocity screening helpers with explicit assumptions and regression tests; no compliance claim.


- Added initial IFC4 STEP semantic exchange with spatial decomposition, hosted opening/door/window relationships, source property sets and loss-aware native-model round-trip. IFC Body geometry and generic third-party IFC import remain outstanding and are explicitly warned.
- Expanded preliminary BOQ takeoff and added an auditable CSV export with source-element traceability, rate provenance, exclusions and spreadsheet formula-injection protection.


- Added IFC4 swept-solid Body geometry and placements for walls, hosted opening voids and door/window fills; hardened STEP parsing and Unicode round-trip. Exposed IFC4 and auditable preliminary BOQ exports in the editor. Other discipline geometry and generic IFC import remain outstanding.


## IFC4 discipline geometry, generic import bridge and construction BOQ (2026-11-21)

- Extended IFC4 output with schema-semantic IfcColumn, IfcBeam, IfcFooting, IfcSlab, IfcStair, IfcStairFlight, IfcRoof, IfcCovering and routed IfcCableSegment/IfcPipeSegment/IfcDuctSegment products.
- Added swept-solid prism Body geometry for structural columns, beams, foundations and rectangular slabs; roof surface tessellation for flat, mono-pitch and gable roofs; stair-flight tread-top/riser surface tessellation; and routed MEP Curve3D polylines. Geometry omissions and assumptions are surfaced in exporter warnings.
- Added rectangular SlabAssembly geometry with plan-area and geometric-volume BOQ rows. Existing structural foundations now also produce footprint/perimeter rows.
- Added explicit source-referenced ConstructionTakeoff rows for reinforcement, formwork and earthworks. These values are user-measured inputs, not inferred engineering quantities. Validation requires a supported unit/category, measurement basis, source reference and known source element IDs.
- Added optional IfcOpenShell tooling: a generic IFC-to-neutral-mesh-manifest importer retaining IFC classes, GlobalIds, storey, inherited property sets and world-coordinate tessellation; and a schema/EXPRESS validation plus write/re-open round-trip script.
- Generic manifest import is not yet integrated into the editable Spatial Home Studio BuildingModel. The bridge deliberately preserves arbitrary external IFC products rather than fabricating native parametric walls/rooms/structure.
- External validation scripts and TypeScript regression tests are authored but unexecuted. No schema validation, third-party BIM round-trip or geometry-engine import is claimed. Engineering outputs remain preliminary and not for construction.


- Expanded IFC4 semantic geometry for structural members, foundations, slabs, stair flights/landings, roofs and routed MEP; mapped MEP devices to discipline-specific IFC entities.
- Added conservative generic IFC4 storey/wall import, editor file-import flow, project-history reset, and an IfcOpenShell schema/round-trip validation script.
- Expanded preliminary BOQ with foundation volume and editor-authored source-referenced reinforcement, formwork and earthwork takeoffs. All results remain explicitly preliminary and unvalidated.


- Added generic IFC4 import for metric storeys and rectangular wall solids, with an editor file-import flow, nested placement handling and fail-closed entity/reference checks.
- Added discipline-specific MEP IFC entities and stair landing surface geometry.
- Added foundation volume and a UI for source-referenced measured reinforcement, formwork and earthwork BOQ rows.
- Added an IfcOpenShell schema/round-trip validation script; it remains unexecuted. All engineering outputs remain preliminary.

## 2026-11-24 — Scale-safe structural condition estimate

- Avoid overflow/underflow in diagonal equilibration of the experimental 3D frame solver by multiplying square roots of positive stiffness diagonals instead of multiplying the diagonals first.
- Return an unresolved condition estimate when equilibrated entries become non-finite.
- Add extreme finite-scale regression coverage (1e200 and 1e-200) against the exact 2×2 equilibrated condition number 9/7.
- Document the numerical scope and unverified CI status. No dependency or solver selection changed.


## 2026-11-25 — Reduced-stiffness definiteness preflight

- Added scale-equilibrated symmetry and Cholesky checks before the experimental 3D frame solver's dense LU solve.
- Fail closed for asymmetric, indefinite, singular or near-mechanism reduced stiffness matrices; zero diagonal DOFs are classified as mechanisms, and the reported symmetry residual is relative to the equilibrated entry scale.
- Added minimum dimensionless Cholesky-pivot and symmetry-residual diagnostics plus focused regression fixtures.
- Tests are authored but not executed because GitHub Actions jobs are failing before runner allocation; no build or numerical benchmark pass is claimed.


## 2026-11-26 — Report empty reduced systems without synthetic solver metrics

- For fully restrained models with zero free DOFs, report factorization status as not applicable and return null for LU/Cholesky pivots, equilibrated symmetry residual and condition estimate instead of synthetic numeric `1` values.
- Keep constrained displacement/reaction recovery intact; explicitly avoid implying structural adequacy from a zero-dimensional reduced system.
- Extend the deterministic analysis CSV with factorization status and Cholesky/symmetry diagnostics; null metrics serialize as empty cells.
- Add solver and CSV regression coverage. Tests remain unexecuted because the observed GitHub Actions runs failed before runner allocation; no typecheck, test, audit or production-build pass is claimed.


## 2026-12-01 — Correct direct PyNite load-case regression input

- Fixed the load-case-selection test fixture: selecting LC-A at factor 1 now rebuilds its adapter rows with factorApplied 1 and unscaled source force/moment components instead of reusing the -0.5-scaled ULS rows.
- Asserted the actual PyNite nodal-moment and member-point-load operations emitted for the direct load case. Production factor-provenance validation remains strict.
- PR #293's dedicated PyNite workflow run 46669292006 passed all 35 worker tests on immutable PyNite source revision 88787712a4b0ff2269d266dbef75612e7f8802a9. Its application CI run 46669290831 passed install, audit and typecheck but failed Vitest (500 passed, 5 failed assertions; nine Node .mjs files also discovered as empty suites); production build was skipped.
- PR #294 CI run [46670768462](https://github.com/codeforgeacademy28/spatial-home-studio/actions/runs/46670768462) passed dependency installation, both audit steps and TypeScript typecheck; all 38 PyNite model-plan tests passed. The overall Vitest run reported 501 passed / 4 failed assertions, with nine Node `.mjs` files mis-discovered as empty Vitest suites and four unrelated source-test failures. Production build was skipped. Dedicated PyNite worker run [46670768595](https://github.com/codeforgeacademy28/spatial-home-studio/actions/runs/46670768595) passed all 35 real-engine worker tests. No full application-suite or production-build pass is claimed.


## 2026-12-02 — Add partial-span linearly varying PyNite benchmark

- Added a pinned PyNiteFEA 3.2.1 real-engine cantilever fixture for a linearly varying global-FY distributed load acting only over the 1 m to 3 m interval of a 4 m member.
- Compared free-end displacement and rotation, fixed-support shear and moment, and independent force/moment equilibrium against closed-form influence-function integrals. The authored load uses the explicit 1.5 combination factor; SI units and actual design intensities are documented.
- Added Fixture G to `docs/STRUCTURAL_REFERENCE_BENCHMARKS.md`, including assumptions, formula derivation, tolerance and limitations. Dedicated PyNite workflow push run [46894223888](https://github.com/codeforgeacademy28/spatial-home-studio/actions/runs/46894223888) and PR run [46894265067](https://github.com/codeforgeacademy28/spatial-home-studio/actions/runs/46894265067) both passed all 36 worker tests on immutable source revision `88787712a4b0ff2269d266dbef75612e7f8802a9`; the new varying-load test passed. Application CI run [46894265102](https://github.com/codeforgeacademy28/spatial-home-studio/actions/runs/46894265102) passed install, audits and typecheck, then failed Vitest (501 passed, 4 failed tests plus nine Node `.mjs` empty-suite discoveries); production build was skipped. Legacy workflow run [46894220276](https://github.com/codeforgeacademy28/spatial-home-studio/actions/runs/46894220276) failed with no jobs or step logs, cause undetermined.
- Existing verified baseline: PR #294 dedicated PyNite run [46671054968](https://github.com/codeforgeacademy28/spatial-home-studio/actions/runs/46671054968) passed all 35 worker tests. Its application CI run [46671055577](https://github.com/codeforgeacademy28/spatial-home-studio/actions/runs/46671055577) passed install, audits and typecheck, then failed Vitest (501 passed, 4 failed assertions plus nine empty Node test-suite discoveries); production build was skipped.



## 2026-12-03 — PyNite full-span triangular distributed-load benchmark

- Added a real-worker cantilever regression for a full-span triangular global-FY load, zero at the fixed end and -1,500 N/m at the free end after combination scaling.
- Added independent closed-form displacement, rotation, support reaction and moment checks plus explicit force/moment equilibrium assertions.
- Documented SI units, combination-factor provenance, equations, immutable PyNite MIT source and limitations. The new-head worker/application workflows are pending; no test or build pass is claimed for this increment.


## 2026-12-04 — Audit failed full-span triangular PyNite benchmark

- Recorded final-head workflow evidence for PR #304: PyNite source pin/license/runtime installation passed, but the worker suite had 36 passes and 1 failure. Fixture H measured -0.009777777777777785 m at the free end against the independent Euler–Bernoulli reference -0.014666666666666666 m; unexpected additional statics components also require axis/mapping investigation. Kept the independent oracle unchanged and marked the fixture failed/unverified.
- Application CI passed dependency installation, audit and typecheck, then failed Vitest (501 passed / 4 failed; nine Node .mjs files discovered as empty Vitest suites); production build skipped. No structural result is accepted from the failed benchmark.
