
## Unreleased — exclude expected adjacent wall-shell face contact (2026-12-02)

- Pass the validated shell face-adjacency graph into cap-aware triangle intersection validation and exclude triangle pairs from source faces that share a topological shell edge.
- This addresses false-positive cap/side boundary contacts in the multi-band demo wall shell while retaining non-adjacent side/side, cap/side and cap/cap intersection checks.
- Non-local intersections between triangles belonging to adjacent faces remain an explicit limitation; independent mesh-oracle validation is still required.
- Regression execution before this correction: 520/541 Vitest tests passed; two failures were the demo shell adjacency false positives, and 19 failures remain in other suites. Typecheck passed; production build was skipped. Re-run the final head before claiming resolution.


## Unreleased — strict TypeScript CI recovery (2026-12-02)

- Correct the strict TypeScript errors exposed after the npm 11 toolchain pin: canonical tuple typing for a ceiling persistence fixture, optional hosted-opening typing in door-leaf tests, a precise MultiPolygon return type for joined-region union input, an unused shell-face callback parameter, and scalar linear-tolerance mapping in walkthrough door-leaf collision.
- Preserve runtime geometry and collision semantics except that the walkthrough now passes the documented linear tolerance value to the door-leaf query.
- Existing persistence, door-leaf, wall-region overlap and walkthrough regressions cover the affected paths. Re-run typecheck, Vitest and production build on the corrected final head; no pass is claimed.

## Unreleased — wall-shell cap/side and cap/cap intersection validation (2026-12-02)

- Extended the wall-shell triangle self-intersection pass from side faces to horizontal polygon-with-holes caps using the existing Three.js ShapeUtils/Earcut dependency.
- Verify cap triangulation preserves outer area minus hole areas, then include cap/side and cap/cap pairs in the sweep-and-prune/SAT pass.
- Added regressions for an internal solid crossing an outer cap, coplanar overlap between stacked component caps, and large-coordinate cap/side intersection. Existing courtyard-hole validation now exercises cap triangulation.
- Exact shared-vertex triangle pairs remain excluded as expected local boundary contact; non-local intersections between such pairs remain outstanding. This is not yet complete mesh self-intersection validation.
- No new dependency, canonical geometry mutation or renderer change. Tests are committed but unexecuted; CI verification is pending the pinned npm toolchain PR #295.

## Unreleased — pin application CI npm toolchain (2026-12-02)

- Pin GitHub Actions application CI to Node.js 22.23.5 and npm CLI 11.21.3, asserting the exact npm version before dependency installation.
- This applies the npm 11 Arborist peer-resolution fix to the wall-shell stack after its npm 10.9.9 install failure. The independent PR #294 run confirms install, audit and typecheck can complete with the pin, but its Vitest step failed on a structural fixture; no wall-shell test or build pass is implied.
- No application dependency or lockfile changed. Lockfile-based `npm ci`, full wall-shell verification and browser acceptance remain outstanding.

## Unreleased — wall-shell side-face self-intersection validation (2026-12-01)

- Added a renderer-independent sweep-and-prune AABB broad phase and triangle SAT narrow phase for non-adjacent side-face triangles in stitched wall shells.
- SAT checks face normals, edge cross-products and in-plane edge normals so transverse intersections and coplanar side-face overlaps are both considered.
- Added regressions for crossing disconnected solids, coplanar overlap and large-coordinate translation. Existing valid adjacent-face and courtyard-hole shell cases remain covered.
- The check excludes same-quad triangle pairs and pairs sharing an exact vertex. Cap/side, cap/cap and non-local shared-vertex intersections remain open; this is not complete mesh self-intersection validation.
- No runtime dependency added. Tests are authored but not yet executed; no typecheck, audit or production-build pass is claimed.

## Unreleased — PR #282 vertical wall-sweep verification blocker (2026-11-28)

- PR workflow run [#46104958971](https://github.com/codeforgeacademy28/spatial-home-studio/actions/runs/46104958971) failed before verification steps. Verify job `140855521500` returned `steps: null` and `logs_url: null`; no checkout, dependency installation, npm audit, typecheck, Vitest or production build ran. No passing verification is claimed.
- PR #282 adds exact-endpoint stationary classification for vertical wall-band sweeps, sub-tolerance approach/departure regressions and weighted clipped-coordinate interpolation. Keep the PR draft; browser/device acceptance remains open.

## Unreleased — preserve sub-tolerance joined-wall sweep segments (2026-11-27)

- Treat a sweep as stationary only when start and end coordinates are exactly equal. A non-zero movement shorter than the linear contact tolerance now uses full finite-segment distance rather than measuring only from its start point.
- Keep physical clearance unexpanded; apply the configured linear tolerance only to the collision threshold.
- Add approaching and receding sub-tolerance sweep regressions, and update architecture, implementation status, roadmap and consolidated walkthrough acceptance documentation.
- No dependency added. Tests are authored but not executed. Final-head Actions run [#45936751145](https://github.com/codeforgeacademy28/spatial-home-studio/actions/runs/45936751145), verify job `140301601281`, failed before steps (`steps: null`, `logs_url: null`); the step endpoint returned an empty array and log retrieval returned HTTP 404 `BlobNotFound`. Dependency installation, npm audit, typecheck, Vitest and production build did not execute; no passing verification is claimed.

## Unreleased — PR #274 final-head verification blocker (2026-11-24)

- Push run [#45322437992](https://github.com/codeforgeacademy28/spatial-home-studio/actions/runs/45322437992) for code head `8657f361e9ef0ddce43ec00f133e44fc11f9bca2` completed with failure before steps. Verify job `138203930195` reported `steps: null` and `logs_url: null`; the step endpoint returned an empty array.
- Dependency installation, npm audit, typecheck, Vitest and production build did not execute. Keep PR #274 draft; no passing verification is claimed.

## Unreleased — wall-union input-direction metamorphic coverage (2026-11-24)

- Extend translated joined-wall union regressions to disconnected wall runs and to reversed wall ordering/direction for L/T/cross/courtyard/disconnected fixtures.
- Preserve source-region identity and geometry signatures under equivalent baseline orientation and ordering. Tests are authored but unexecuted; no dependency added.

## Unreleased — local-origin joined-wall panel union (2026-11-24)

- Translate validated offset-panel polygons into one deterministic local frame before boolean union; restore canonical world coordinates only after region normalization and source-panel attribution.
- Calculate source-panel centroids from local coordinates, avoiding unnecessary cancellation when wall plans use large projected-coordinate offsets.
- Add deterministic L/T/cross/courtyard translation fixtures, collision-query equivalence, nested-island room coverage and twelve seeded rectangular-partition metamorphic cases.
- No dependency added. Tests are authored but not executed; parent PR #272's latest code-bearing Actions run [#45112961925](https://github.com/codeforgeacademy28/spatial-home-studio/actions/runs/45112961925) failed before workflow steps were exposed (verify job `137489242490`, steps=null, logs_url=null). No install, audit, typecheck, unit test or production build ran.

## Unreleased — deterministic endpoint welding in wall-network noding (2026-11-23)

- When a tolerance-classified touch lies just beyond a finite segment endpoint, the derived wall graph now uses the touching endpoint as its shared representative and updates only the working graph endpoint.
- Preserve authored wall baseline coordinates; refuse the snap when it would collapse the opposite wall segment to the linear tolerance.
- Add regression coverage for diagonal endpoint-to-endpoint welding under reversed segment directions and source input order.
- No dependency added. Code-bearing head Actions run [#45112679403](https://github.com/codeforgeacademy28/spatial-home-studio/actions/runs/45112679403) failed before any workflow step; verify job `137488361041` returned `steps: null`, an empty step list and no logs URL, and log retrieval returned HTTP 404 `BlobNotFound`. Dependency installation, audit, typecheck, tests and production build did not run. The local checkout attempt also failed because the environment could not resolve github.com.

## Unreleased — Euclidean finite-segment tolerance (2026-11-23)

- Added a clamped point-to-finite-segment distance helper and made the shared boundary predicate enforce Euclidean linear tolerance, including circular endpoint caps. The area tolerance remains a conservative orientation-prefilter floor.
- Prevented diagonal endpoint near-misses from being classified as segment touches or wall-network junctions merely because their independent X/Y offsets are each within tolerance.
- Added regressions for near/far diagonal endpoint caps, degenerate segments, point-in-ring corner classification, segment intersection and wall-network noding.
- No dependency added. Final-head Actions run [#45111909246](https://github.com/codeforgeacademy28/spatial-home-studio/actions/runs/45111909246) failed before executing any workflow step: verify job `137485948434` reported `steps: null`, the step-list endpoint returned an empty array, `logs_url` was null and log retrieval returned HTTP 404 `BlobNotFound`. Dependency installation, npm audit, typecheck, Vitest and production build did not run; no passing verification is claimed.

## Unreleased — dimensionally consistent segment tolerances (2026-11-22)

- Added a shared point-on-segment predicate whose orientation determinant threshold scales the physical linear tolerance by segment length while retaining the explicit area-tolerance floor.
- Reused the predicate for point-in-ring boundary classification and wall-network endpoint-on-baseline noding, fixing long-wall near-T endpoints that were within linear tolerance but previously missed by the smaller fixed area threshold.
- Added regressions for endpoints just inside/outside tolerance, joined-wall collision region continuity and strict courtyard-hole clearance.
- No dependency added. Tests are authored but unexecuted. Final-head Actions run [#44985146937](https://github.com/codeforgeacademy28/spatial-home-studio/actions/runs/44985146937) failed before execution: verify job `137093970084` exposed no steps or logs, and log retrieval returned HTTP 404 `BlobNotFound`. Dependency installation, audit, typecheck, tests and production build are not claimed as passed.

## Unreleased — complete nested-region semantic fingerprints (2026-11-21)

- Upgraded nested room assignment fingerprints from outer-only ring-v1 to region-v2, covering the outer boundary and every direct hole.
- Canonicalized each ring by winding/start vertex and sorted hole fingerprints, while preserving exact coordinates and segmentation.
- Moving, adding or removing a courtyard/lightwell boundary now invalidates the prior assignment even when the outer perimeter is unchanged.
- Kept legacy ring-v1 assignments readable; they are conservatively stale for nested candidates and require explicit reassignment.
- Added fingerprint, end-to-end extraction, undo/redo and persistence regression coverage. Tests and CI remain unexecuted pending Actions runner quota; no passing verification is claimed.

## Unreleased — explicit nested room semantic assignment (2026-11-21)

- Added per-storey, fingerprinted semantic assignments for nested wall-topology rings.
- Prevented automatic courtyard-versus-room inference from ring depth alone.
- Added plan-editor assignment/grouping controls, stale assignment diagnostics and cleanup.
- Preserved assignments through immutable level history and local project storage; storey duplication clears source-topology mappings.
- Added regressions for nested islands, disjoint semantic rooms, fingerprint invariance and stale boundary changes.
- Verification remains pending because the parent GitHub Actions job fails before exposing steps/logs; no checks are claimed as passed.

## Unreleased — translated acute-junction geometry regressions (2026-11-20)

- Added deterministic angle-sweep fixtures for 2°, 5°, 10°, 30°, 150°, 175° and 178° wall junctions, checking bounded miter fallback, finite coordinates, translation invariance at a 1,000,000,000-unit origin, and input-order determinism.
- Test source and documentation updated; execution remains unverified while GitHub Actions fails before workflow steps start.

## Unreleased — local-origin conditioning for room and joined-wall geometry (2026-11-20)

- Reworked signed ring area to accumulate cross products relative to the first vertex, preventing catastrophic cancellation for small polygons at large absolute coordinates.
- Added a deterministic minimum-coordinate local origin for polygon boolean operations; joined-wall region validation and complete room-coverage union/difference calculations now share local coordinates without changing canonical model coordinates.
- Reworked point-to-segment distance and point-in-ring crossing comparisons to use segment-relative values, and made sweep midpoint calculation overflow-resistant.
- Added regression tests for ring winding/containment, joined-wall overlap and adjacency, swept boundary distance, exact room coverage and overlapping rooms at a 1,000,000,000-unit translation.
- No dependency added. Final-head CI, dependency audit, typecheck, tests and production build remain unverified until the GitHub Actions runner-start failure is resolved; browser and georeferenced CAD acceptance remain outstanding.

## Unreleased — parametric ceiling service openings (2026-11-17)

- Added stable-ID rectangular ceiling service penetrations with editable plan centre, width, depth and rotation.
- Added one deterministic boolean material builder shared by ceiling rendering and finite-height walkthrough collision; openings outside ceiling material or overlapping another opening are rejected.
- Added immutable command/history integration, local persistence validation and nested opening-ID remapping during storey duplication.
- Added regression fixtures for rotated opening area/collision, invalid containment/overlap, command history, duplication and project round-trip.
- Reused the existing polyclip-ts and Three.js geometry pipeline; no new dependency. MEP routing, sleeves/fire-stopping and code compliance are not implemented.

## Unreleased — parametric ceiling solids and walkthrough head-clearance collision (2026-11-16)

- Added a canonical storey-relative `CeilingSurface`: the authored elevation is the visible soffit above its owning storey datum and positive thickness extends upward.
- Added immutable add/update/remove ceiling commands, nested-region cloning, atomic validation, undo/redo, storey duplication with remapped ceiling IDs, and storey-deletion protection.
- Added local-project round-trip validation for ceiling dimensions, region topology, overlapping regions, storey references and cross-element IDs while preserving legacy projects without a ceiling collection.
- Added deterministic horizontal ceiling-solid generation by adapting the existing validated polygon-with-holes triangular-prism builder; disconnected regions and courtyard/service voids are preserved.
- Integrated continuous finite-height walkthrough collision against ceilings on every storey, with immutable-snapshot caching and fail-closed invalid geometry.
- Added 3D ceiling rendering and inspector controls for name, soffit height and thickness.
- Added regression coverage for exact soffit contact, penetration, vertical/horizontal tunnelling, courtyard voids, disconnected regions, invalid geometry, cache invalidation, persistence and undo/redo.
- Reused existing Three.js r179 ShapeUtils/Earcut and roof-solid GJK implementation; no new dependency or copied third-party source. No structural, fire, acoustic, thermal, stair-code or statutory headroom compliance is claimed.
- Browser/device acceptance and large-model profiling remain outstanding; multi-plane roofs, arbitrary ceiling openings editing, rounded capsule end-caps and non-planar overhead assemblies remain future work.

## Unreleased — exact polygonal stairwell slab openings (2026-11-15)

- Replaced rectangular stairwell slab cuts with the boolean union of each oriented flight corridor and the exact lower/intermediate/upper landing footprints used by the stair solids.
- Retained legacy openingBounds only as a conservative validation envelope; it no longer removes unrelated slab area around diagonal flights.
- Validate every generated footprint against that envelope, validate full containment in the destination slab, and reject positive-area overlap between separate stair openings.
- Added regression coverage proving a diagonal stair remains open while slab material inside its former axis-aligned bounding rectangle but outside the actual stair footprint remains blocking.
- Reused existing polyclip-ts boolean operations and the canonical stair geometry builder; no new dependency or third-party source added.
- GitHub Actions run [#43681514779](https://github.com/codeforgeacademy28/spatial-home-studio/actions/runs/43681514779) passed: 0 npm vulnerabilities, TypeScript typecheck, 52 test files / 426 tests and production build (2,187 modules; 6.28 s). Bundle-size, punycode and Node.js 20 wrapper migration warnings remain non-blocking.
- Arbitrary user-authored polygonal opening editing, ceiling/overhead solids, rounded capsule end-caps and browser/device acceptance remain outstanding. No stair, guard, headroom, egress, accessibility or code compliance is claimed.

## Unreleased — continuous sloped roof-solid walkthrough collision (2026-11-15)

- Added deterministic polygon-with-holes triangulation and normal-thickness triangular-prism collision geometry using existing Three.js r179 ShapeUtils/Earcut.
- Added continuous GJK support-mapping collision between the linearly swept finite-height vertical cylinder and each convex roof prism; no endpoint-only or fixed-sampling approximation is used.
- Preserved courtyard holes, nested islands represented as separate regions and disconnected regions; reject overlapping regions and verify triangle area.
- Integrated roof collision across walkthrough with immutable-snapshot caching and fail-closed invalid geometry.
- Render roof solids translucently during walkthrough so overhead collision geometry remains visible.
- Added regressions for sloped planes, normal thickness, horizontal/vertical tunnelling, holes, disjoint regions, overlap rejection, contact tolerance and cache invalidation.
- Reused existing MIT-licensed Three.js dependency; no package or copied source added. Ceilings, multi-plane roofs, roof openings, stair/rail solids, rounded capsule end-caps and browser/device acceptance remain outstanding.

## Unreleased — finite-height horizontal floor-slab collision (2026-11-14)

- Added deterministic floor-slab region derivation from explicit floor boundaries or the renderer's wall-envelope fallback.
- Validated region topology, merged adjacent floor regions, rejected positive-area overlap, preserved holes/multiple regions and subtracted fully contained destination-storey stair openings.
- Validated closed slab prisms and added continuous finite-height vertical-cylinder collision with strict non-penetrating top/underside contact.
- Integrated slab collision across all storeys, immutable-snapshot caching and fail-closed handling for invalid floor/opening topology.
- Updated the 3D slab renderer to consume the same canonical boolean-subtracted regions used by collision.
- Added regression coverage for holes, disjoint regions, shared edges, overlap, stair opening containment, vertical tunnelling, contact semantics, degenerate wall-envelope fallback and cache invalidation.
- No new dependency. Sloped roof/ceiling, stair/rail/overhead collision, structural slab design and browser/device acceptance remain outstanding.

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


## Unreleased — reject overlapping room-coverage region collections (2026-11-12)

- Validate target floor-domain and per-room multipolygon collections before union-based coverage calculations.
- Reject positive-area overlap within either collection so target area cannot be double-counted and overlapping same-room regions cannot be silently hidden by polygon union.
- Preserve valid edge-adjacent partitions and islands strictly inside parent-region holes.
- Add regression tests for overlapping target regions, overlapping regions within a room, adjacent target regions and nested islands.
- Reuse the existing `polyclip-ts` dependency; no package or lockfile changes.
- GitHub Actions PR run [43151504866](https://github.com/codeforgeacademy28/spatial-home-studio/actions/runs/43151504866) passed on commit `474c9887f3f66f07b7b1914535fd532b83f64f52`: dependency installation, audit-summary step, high/critical vulnerability gate, TypeScript typecheck, unit tests and production build completed successfully. Exact npm audit totals and test count were not exposed by the run metadata.
- Browser/device acceptance remains outstanding.


## Unreleased — finite-height joined wall-solid collision (2026-11-13)

- Add a validated, copied/frozen collision snapshot from opening-aware wall-volume layers, including region/solid metadata, volume and stitched-shell checks.
- Add continuous collision for a translating finite-height vertical cylinder, clipped to the exact vertical-overlap interval of each wall band.
- Preserve joined wall junctions, courtyard holes, hosted door passage, jamb clearance and window sill/head blocking.
- Add regression tests for fast tunnelling, vertical movement, elevated walls, door/window behaviour, courtyard clearance, malformed solid metadata and deterministic ordering.
- No new runtime or development dependencies.
- The geometry primitive is not yet wired into the walkthrough controller; rounded capsule end-caps, slabs/ceilings, stairs, railings, overhead solids and browser/device acceptance remain outstanding.

- GitHub Actions run [43361139461](https://github.com/codeforgeacademy28/spatial-home-studio/actions/runs/43361139461) passed on code-bearing commit `1833713cc894b07be3424fa686bde89ccc9a7017`: npm audit reported 0 vulnerabilities; TypeScript typecheck passed; 47 test files / 370 tests passed; production build passed (2,181 modules, 5.93 s). The existing 1,624.93 kB minified / 474.45 kB gzip chunk warning and non-fatal Node.js deprecation/action-runtime warnings remain.


## Unreleased — finite-height walkthrough controller integration (2026-11-13)

- Wired the validated finite-height vertical-cylinder wall-solid query into walkthrough movement; every bounded movement substep is checked continuously in plan and elevation.
- Test wall bands on all storeys, not only the currently selected plan level, so vertical stair transitions account for adjacent-floor walls.
- Pass the active editable building snapshot into walkthrough controls and derive room spaces, spawn and collision from that same snapshot.
- Cache validated collision models per immutable building identity/storey; replacing the snapshot invalidates the old cache without mutable global state.
- Add regressions for raised door sills, vertical tunnelling with clear endpoints, adjacent-storey collision and cache invalidation.
- No runtime or development dependencies added. Rounded capsule ends, slabs/ceilings, stair-edge, handrail and overhead-solid collision and browser/device acceptance remain outstanding.

- Normalize the initial walkthrough camera pose to the active floor/stair datum before collision sweeps; do not interpret stale camera Y as a real vertical teleport.
- Restrict the starter model's precomputed closed-shell preview to the starter model; restored/edited projects render their own active wall elements.

- Final PR-head verification: GitHub Actions run [#43362874988](https://github.com/codeforgeacademy28/spatial-home-studio/actions/runs/43362874988) passed typecheck, 47 test files / 374 tests, dependency audit with 0 vulnerabilities, high/critical gate and production build. Non-blocking bundle/deprecation warnings remain.


## Unreleased — parametric storey slab thickness (2026-11-13)

- Add optional positive `Level.slabThickness` and expose it in storey properties; the top face follows the storey datum and the slab extrudes downward.
- Drive the existing 3D floor-slab extrusion from the per-storey value while preserving explicit floor regions, courtyard holes and stair openings.
- Preserve backward compatibility for version-1 projects without the field using the legacy 0.18 m display default.
- Validate persisted thickness, copy explicit values during storey duplication and include the value in level-update inverse history.
- Add command-history and persistence regressions for update/undo/redo, legacy projects and invalid thickness.
- No dependency added. Independent slab objects, structural design, reinforcement, support/edge conditions, roof/ceiling systems and qualified code review remain outstanding.

- Final code-bearing PR verification: GitHub Actions run [#43363876443](https://github.com/codeforgeacademy28/spatial-home-studio/actions/runs/43363876443) passed typecheck, 47 test files / 378 tests, dependency audit with 0 vulnerabilities, high/critical gate and production build. Bundle and runtime/action deprecation warnings remain non-blocking.

- Final documentation-only PR-head verification also passed on `5e6ce9bf894439b923e147c608951c6ce343a62d`: push run [#43364128520](https://github.com/codeforgeacademy28/spatial-home-studio/actions/runs/43364128520) and PR run [#43364134404](https://github.com/codeforgeacademy28/spatial-home-studio/actions/runs/43364134404).

## Unreleased — parametric single-plane roof authoring (2026-11-13)

- Added storey-attached roof planes with explicit disconnected footprint regions and holes, plan origin, storey-relative elevation offset, X/Z rise gradients and positive normal thickness.
- Added deterministic roof plane/normal geometry helpers and derived 3D extrusion meshes; positive-area overlapping footprint regions are rejected; no new runtime or development dependency.
- Added immutable roof add/update/remove commands, deep-cloned undo/redo, persistence validation, global element-ID checks, storey deletion guards and roof-aware storey duplication.
- Added project-explorer creation and slope/elevation/thickness inspector controls; footprint defaults to explicit floor regions or a documented wall-envelope rectangle.
- Added regression tests for plane gradients, normal thickness, flat planes, invalid values/rings, persistence/legacy projects and storey duplication/history.
- Single-plane display geometry only. Gable/hip/multi-plane roofs, pointer footprint editing, roof openings, drainage, ceiling/finish assemblies, roof collision, structural framing/load transfer, wind/snow/waterproofing design and qualified code review remain outstanding.
- GitHub Actions run [#43366660330](https://github.com/codeforgeacademy28/spatial-home-studio/actions/runs/43366660330) passed dependency audit (0 vulnerabilities), typecheck, 389 tests across 48 files and production build; the existing large JavaScript chunk warning remains.


## Unreleased — roof collision contact-tolerance correction (2026-11-15)

- Corrected roof-solid GJK tolerance handling so the declared linear contact margin is applied once by shrinking the moving body; GJK now uses a smaller scale-aware numerical tolerance instead of applying the same geometric margin a second time.
- Recentered the swept body and roof prism into a local coordinate frame before support mapping to reduce cancellation for large plan coordinates.
- Added regressions for exact underside contact, measurable penetration and a 1,000 km plan-coordinate translation.
- Corrected the roof collision type import and preserved readonly tuple typing in the overlap fixture.
- No runtime or development dependency added; browser/device acceptance and independent geometric reference validation remain outstanding.


## Unreleased — stair tread, landing and flight-guard collision (2026-11-15)

- Extracted a reusable deterministic convex support-mapping GJK core and routed sloped-roof collision through it.
- Added oriented stair tread/riser and landing boxes plus analytic finite-cylinder handrail/post solids; shared exact clipped guard-segment endpoints, radii and IDs with the 3D renderer and corrected diagonal riser X/Z placement.
- Integrated continuous stair-solid collision into walkthrough movement with immutable-snapshot caching. Active stair paths treat their own treads/risers/landings as support surfaces while flight rails/posts remain blocking.
- Added generic convex, stair-solid and walkthrough integration regressions. No new dependency.
- Segmented flight-side rails and omitted posts within canonical landing footprints so intermediate/end landing transfers remain traversable; added a direct switchback-gap regression and updated its deterministic guard-solid fixture count.
- Added deterministic landing-perimeter guard rails/posts; lower/upper floor-side openings extend through end-landing footprints, while intermediate openings are clipped only at actual flight-corridor intersections. Renderer and collision use the same segment descriptors.
- Exact polygonal stairwell openings, ceiling/overhead solids, rounded capsule end-caps and browser/device acceptance remain outstanding; no stair/guard/egress/accessibility compliance is claimed.
## Unreleased — parametric door leaves and swing collision (2026-11-18)

- Added optional hosted door-leaf parameters for hinge side, signed swing direction, open angle and physical thickness.
- Added deterministic world-space oriented leaf solids, 2D plan leaf display, 3D panel rendering and continuous walkthrough collision against the existing GJK convex-solid kernel.
- Added immutable nested edit cloning, atomic validation and backward-compatible local persistence for legacy openings.
- New plan-editor doors receive a closed physical leaf; legacy doors remain voids until a leaf is explicitly enabled.
- Added regression tests for closed/open collision, hinge/swing orientation, persistence, undo/redo and invalid metadata.
- No new dependency. Door frames, hardware, thresholds, fire/acoustic ratings and statutory egress compliance remain unimplemented.

## Unreleased — parametric fixed window frames and glazing (2026-11-18)

- Added optional hosted window frame/glazing metadata and deterministic derivation of four frame members, central glazing and oriented plan footprint.
- Shared the canonical dimensions between plan rendering, 3D wall rendering and inspector editing; newly authored windows receive a conservative default assembly while legacy windows remain unchanged.
- Added strict aperture/frame-depth/glazing validation, door/window metadata mutual exclusion, nested edit cloning and inverse-history restoration.
- Added schema, geometry, edit-history, persistence and walkthrough-policy regression tests.
- No new dependency. Operable sashes, mullions, hardware, manufacturer-backed assemblies and performance/code validation remain outstanding; windows remain conservatively opaque to walkthrough collision.


## Unreleased — seeded narrow-gap collision regressions (2026-11-20)

- Added 16 deterministic sub-millimetre gap fixtures at both local and 1,000,000,000-unit translated coordinates.
- Asserted swept-footprint contact attribution, minimum boundary distance, region-order invariance and valid disjoint-region collection handling.
- No production geometry behavior or dependency changed; this increment adds regression coverage only.
- Verification remains pending because the current GitHub Actions runner fails before workflow steps execute.

## Unreleased — joined-wall collision region-set validation (2026-11-19)

- Added one-time validation of the complete joined-wall region collection before an immutable walkthrough collision snapshot is published.
- Reject positive-area overlap between distinct region solids while preserving edge-sharing adjacency and islands occupying explicit parent holes.
- Reused the existing `polyclip-ts` boolean kernel; no dependency was added.
- Added regression tests for overlapping, adjacent and nested-island region sets, duplicate IDs, area metadata mismatch and malformed collision-volume input.
- Updated architecture, implementation status, roadmap and consolidated walkthrough acceptance documentation.
- GitHub Actions verification remains blocked before job steps; typecheck, tests, audit and production build have not executed for this increment.


## Unreleased — nested shared-boundary Euclidean tolerance (2026-11-25)

- Replaced the nested-ring module's duplicate area-only/bounding-box endpoint predicate with the shared Euclidean finite-segment predicate.
- Added diagonal shared-boundary acceptance within radial tolerance and rejection when coordinate-wise offsets are below tolerance but Euclidean distance is above it.
- Preserved strict rejection of point-only contacts, nested touching rings and same-side shared-edge duplicates.
- No dependency or schema change. Automated verification remains pending on the final stacked head.


## CI verification record — PR #276 (2026-11-25)

- Final code head `7ce2e0e2000dada124889d57980f9cd2f059de22` triggered Actions run [#45543223567](https://github.com/codeforgeacademy28/spatial-home-studio/actions/runs/45543223567); verify job `138966511527` failed before steps (`steps: null`, empty step list, log retrieval HTTP 404 `BlobNotFound`).
- Dependency installation, npm audit, typecheck, Vitest and production build did not execute. No passing verification is claimed; PR #276 remains draft.

## Unreleased — unexpanded joined-wall sweep clearance (2026-11-26, draft PR #278)

- Separate true segment intersection from tolerance-expanded contact so the minimum boundary distance is not forced to zero for a non-intersecting near contact.
- Reuse the shared Euclidean point-to-finite-segment primitive for moving and stationary sweep distances.
- Preserve tolerance-aware collision decisions (`radius + linear tolerance`) while reporting physical centre-path clearance.
- Add regressions for a sub-tolerance parallel near contact, a beyond-tolerance clear path and a shallow-angle true crossing.
- No dependency or schema change. Automated verification remains pending.


## CI verification record — PR #278 code-bearing head (2026-11-26)

- Head `f43b821aeab020072bb07185f6e70675a53aaf98` triggered Actions run [#45750498283](https://github.com/codeforgeacademy28/spatial-home-studio/actions/runs/45750498283). The first attempt failed before workflow steps; one failed-job rerun was attempted and also failed before steps.
- Latest verify job `139676982021` reported `steps: null` and `logs_url: null`; the step endpoint returned an empty array and log retrieval returned HTTP 404 `BlobNotFound`.
- Dependency installation, npm audit, typecheck, Vitest and production build did not execute. No passing verification is claimed; PR #278 remains draft.

## Unreleased — oriented wall-shell edge pairing

- Extended `validateWallBoundaryShell` to require one forward and one reverse use for each undirected boundary edge, in addition to incidence-two closure and a single-cycle vertex link.
- Rejects inconsistent adjacent-face winding that previously passed undirected edge counts.
- Added a cube regression that reverses one side face while preserving incidence two.
- No geometry-generation behavior, dependency or canonical schema changed.
- Regression test authored but not executed; typecheck, full tests, audit and production build remain unverified while GitHub Actions jobs fail before executable steps.
- Global outward orientation, signed-volume validation and geometric self-intersection checks remain future work.


## Unreleased — wall-shell component outward orientation

- Partitioned closed oriented wall shells by shared-face edges and require each edge-connected material component to have a finite positive signed volume.
- Evaluate side quads as oriented triangles and cap outer/hole loops as signed fan contributions; courtyard holes subtract volume while remaining in the same face-connected component.
- Use a deterministic component-local origin and compensated summation to reduce cancellation from large absolute coordinates and accumulated triangle terms.
- Added regressions for a globally inward cube, disconnected components with one inward component, a translated cube and a courtyard-hole prism.
- No dependency or canonical schema change. Tests are authored but not executed; CI runner availability remains a verification blocker.
- Geometric self-intersection detection and independent mesh-oracle comparison remain outstanding.



## CI verification record — wall-shell component outward orientation (2026-11-30)

- Final PR #286 head `9fba08c3030e2efbc8495624a672e30300fcaa08` triggered Actions run [#46349329871](https://github.com/codeforgeacademy28/spatial-home-studio/actions/runs/46349329871).
- Verify job `141618955760` failed before executable steps: `steps: null`, `logs_url: null`, empty step-list response and HTTP 404 `BlobNotFound` when retrieving logs.
- Dependency installation, npm audit, typecheck, Vitest and production build did not execute. No passing verification is claimed.


- Documentation-head follow-up `2198d0e6daebd169580602fe8a60539d39400952` triggered Actions run [#46349416130](https://github.com/codeforgeacademy28/spatial-home-studio/actions/runs/46349416130); verify job `141619240664` again failed before steps with no logs (HTTP 404 `BlobNotFound`). No automated checks executed.


## Unreleased — PR #288 CI dependency-install blocker (2026-12-01)

- Final code head `f2f006e840d40a1bc3a41610c1c0c6965967401c`, Actions run [#46572457266](https://github.com/codeforgeacademy28/spatial-home-studio/actions/runs/46572457266): checkout and Node setup succeeded, but `npm install` failed with `Cannot read properties of null (reading 'edgesOut')` on Node `v22.23.5` / npm `10.9.9`.
- One failed-job retry reproduced the same install error. Dependency audit, vulnerability gate, typecheck, Vitest and production build were skipped. No passing verification is claimed.
- This matches a reported npm 10.9.9 Arborist issue ([npm/cli #9787](https://github.com/npm/cli/issues/9787)); exact dependency-graph root cause remains unconfirmed. No dependency or workflow changes were included in PR #288.


## Unreleased — project near T-junction endpoints onto host baselines (2026-12-02)

- Project a tolerance-classified endpoint onto the interior host segment before adding the shared graph node; update only the derived branch endpoint and leave authored wall baselines unchanged.
- Order projection candidates deterministically by distance, coordinates and stable IDs to preserve input-order and endpoint-direction invariance.
- Add three near T-junction projection permutations and verify exact host-line alignment; joined offset-panel and collision regressions remain pending the PR's own CI run.
- Latest cap-aware geometry CI: strict typecheck passed, 534/541 Vitest tests passed, 7 failed; production build skipped. The remaining door-leaf, ceiling, room-extraction, window and T-junction failures are not claimed resolved.


## Unreleased — correct T-junction branch panel winding (2026-12-02)

- Derive the T branch's left/right join corners from its outward ray normal and store them consistently for start and end endpoints; baseline assembly performs the orientation reversal once.
- Add four exact T-junction regressions covering both host directions and both branch endpoint directions, asserting each offset panel remains a simple ring.
- PR #299 CI: typecheck passed, 536/542 Vitest tests passed, 6 failed; production build skipped. Re-run the final head before claiming the exact T-junction fix.


## Unreleased — align geometry regression expectations with domain semantics (2026-12-02)

- Correct rotated-host closed-door, ceiling remove/undo, nested usable-floor coverage, derived window precision and ceiling exact-contact assertions.
- These are test-only corrections: wall-local direction, undo history semantics, usable target area excluding holes, floating-point numeric tolerance and open-contact collision policy are unchanged.
- Final dependent CI must confirm all tests and the production build; no pass is claimed.


## Unreleased — finish numeric and ceiling-contact regression assertions (2026-12-02)

- Use a numeric tolerance for the right window-jamb center as well as the glazing dimensions.
- Exercise positive penetration in both disconnected ceiling material regions; retain clear courtyard-hole and outside-region checks and the exact-contact non-collision policy.
- PR #301 prior run: typecheck passed, 541/543 tests passed, 2 failed; production build skipped. Re-run final head before claiming the suite or build passes.


## Unreleased — geometry CI green on 2026-12-02

- Pinned the application CI runtime to Node.js 22.23.5 and npm CLI 11.21.3 to avoid the npm 10.9.9 Arborist edgesOut install failure.
- Corrected strict TypeScript API/fixture issues, cap-aware wall-shell face intersection boundary classification, tolerance-aware T-junction noding and T-branch panel winding.
- Aligned regression expectations for wall-local door pose, undo-after-remove, usable floor coverage excluding holes, floating-point window dimensions and ceiling penetration versus exact contact.
- Final code-bearing head passed install, audit (0 vulnerabilities), typecheck, 543/543 Vitest tests and production build (6.76 seconds) in run #46809048672.
- Lockfile-based npm ci, browser/device acceptance, independent mesh-oracle comparison and qualified engineering review remain open.


## Unreleased — depth-two nested room island coverage regression (2026-12-03)

- Add a room-coverage fixture for an outer courtyard, a second material island within its void, and an inner island within the second region's void.
- Assert exact usable target/assigned area and zero uncovered, outside and inter-room overlap area across explicit room IDs.
- No production geometry, tolerance, schema or dependency changed. Test is authored but pending CI execution; no verification pass is claimed.

## Unreleased — nested room coverage permutation regression (2026-12-04)

- Add eight deterministic cases for nested courtyard/island coverage under ring-start rotations, reversed target-region and room order, and 1e9 coordinate translation.
- Assert invariant 308 m² coverage and zero uncovered, outside and overlap area.
- No production geometry or dependency changes; final-head CI remains pending.


## Unreleased — independent nested-room analytic area oracle (2026-12-05)

- Add a test-only local-frame shoelace oracle independent of the production polygon boolean and area functions.
- Verify the depth-two nested fixture's material areas (256 m², 48 m², 4 m²) and 308 m² total against room coverage diagnostics.
- Add a large-coordinate translated courtyard area check.
- No production geometry or dependency changes; final-head CI pending.


## Unreleased — independent concave room-area oracle (2026-12-06)

- Add a test-only local-frame shoelace reference for a concave L-shaped target partitioned into two rectangular room regions (5 m² = 3 m² + 2 m²).
- Compare target/assigned coverage diagnostics with independently calculated areas and zero uncovered/outside/overlap expectations.
- No production geometry or dependency changes; final-head CI pending.


## Unreleased — concave room outside-area oracle (2026-12-07)

- Add a test-only local-frame shoelace reference for a concave L-shaped target with an erroneously assigned region in its missing notch.
- Independently derive 5 m² target and 7 m² assigned area; assert 2 m² outside, zero uncovered and zero overlap area.
- No production geometry, schema, tolerance or dependency changed. Final-head CI and browser acceptance remain pending.

## Unreleased — independent room boundary-contact regression (2026-12-08)

- Add test-only segment orientation, on-segment and proper-crossing predicates for exact integer-coordinate fixtures.
- Verify a concave L-shaped partition with a shared positive-length boundary remains fully covered without overlap, and include a transverse-crossing control.
- No production geometry, runtime dependency, schema or tolerance policy changed. Final-head CI and browser acceptance remain pending.


## Unreleased — correct shared-boundary oracle fixture (2026-12-09)

- Correct the boundary-contact regression: the prior negative fixture was a genuine perpendicular transverse crossing, not shared-edge contact. Replace it with collinear positive-length segment overlap and preserve the transverse-crossing positive control.
- No production geometry or tolerance policy changed. Full final-head CI is required; the preceding PR #313 run had 550 passing tests and one failing assertion, so its production build was skipped.


## Unreleased — segment relation permutation invariance (2026-12-10)

- Added a dedicated test suite requiring the shared segment classifier to preserve `none`, `touch`, `cross` and `overlap` outcomes when segment arguments are swapped or either endpoint order is reversed.
- Covered endpoint-only contact, proper transverse crossing, partial and contained collinear overlap, and parallel near misses inside/outside the physical tolerance band.
- Test-only change; no production geometry, dependency or canonical schema changed. Final-head CI, dependency audit, typecheck, full tests and production build remain to be inspected.


## Unreleased — independent convex polygon overlap oracle (2026-12-11)

- Added src/geometry/convex-polygon-overlap-oracle.test.ts with a test-only Sutherland–Hodgman convex clipper independent of production polygon booleans.
- Compared production room-overlap area against an analytical 4.5 square-unit triangular intersection and repeated with room order reversed.
- No production geometry, tolerance, schema or dependency changed. Final-head CI is pending; the oracle is limited to convex polygons.


## Unreleased — convex containment and shared-edge coverage regressions (2026-12-12)

- Extend the independent test-only convex clipping oracle with a fully contained polygon whose boundaries do not cross; compare production overlap area against the independent area.
- Add an adjacent-room fixture whose polygons share only a positive-length edge and assert zero positive-area overlap, zero uncovered area and zero outside area.
- No production geometry, tolerance policy, runtime dependency or canonical model schema changed. Final-head CI remains pending.


## Unreleased — independent concave room-overlap oracle (2026-12-13)

- Added a test-only analytic overlap reference for an orthogonal concave L-shaped room intersecting a rectangle. The L is decomposed into two non-overlapping rectangles and interval arithmetic yields an independent 1.25 square-unit reference.
- Added room-order and ring-start rotation invariance checks.
- No production geometry, canonical schema, tolerance policy or dependency changed. Final-head CI and all required verification stages remain pending.


## Unreleased — independent courtyard-hole overlap regressions (2026-12-14)

- Added `src/geometry/polygon-hole-overlap-oracle.test.ts` with a test-only interval-arithmetic reference for a rectangular annulus intersecting a second room (2 square units of material overlap).
- Added a companion explicit-island case wholly within the courtyard void; it must remain non-overlapping while preserving exact target coverage.
- No production geometry, tolerance policy, canonical schema or runtime dependency changed. Final-head dependency audit, typecheck, full tests and production build remain pending.


## Unreleased — triangular courtyard and nested-island oracle fixture (2026-12-15)

- Add a deterministic exact-area regression for a triangular courtyard void and a separately assigned triangular island (100 − 18 + 0.5 = 82.5 square units).
- Repeat coverage validation with reversed outer, hole and island winding to check normalization invariance.
- Update architecture, implementation status, roadmap and consolidated walkthrough acceptance. No runtime dependency or production geometry implementation changed. Final-head CI is pending; no verification pass is claimed.


## Unreleased — multi-region room coverage regression (2026-12-16)

- Add an exact regression for one semantic room composed of a courtyard-with-hole and a disjoint annex, with a separately assigned island inside the courtyard void.
- Verify the target and assigned union both equal 94 square units, with zero uncovered, outside and inter-room overlap area, under target-region, room and per-room region ordering permutations.
- Test-only change; no production geometry, tolerance policy or dependency changed. Final-head dependency installation, audit, typecheck, Vitest and production build remain pending.


## Unreleased — correct courtyard ring-order metamorphic fixture (2026-12-16)

- Correct the triangular courtyard regression: `validateRoomBoundaryCoverage` intentionally requires CCW outer rings and CW holes, so reversing both is invalid input rather than a valid invariance transformation.
- Preserve the intended canonical-input permutation check by rotating cyclic start vertices without changing winding. Production geometry and tolerance behavior are unchanged.
- PR #327 CI run #49460192629 passed dependency installation, audit/vulnerability gates and TypeScript, then failed Vitest with 565 passed and one failed assertion in the reversed-winding fixture; production build was skipped. The corrected descendant must pass full CI before this issue is considered closed.


## Unreleased — triangular courtyard island winding and translation correction (2026-12-17)

- Correct the separately assigned triangular island to the required counter-clockwise material-ring winding; keep the courtyard hole clockwise.
- Add explicit signed-area assertions and retain cyclic start-vertex rotation without reversing winding.
- Add a 1e9 translated courtyard/island coverage regression; expected target and assigned union remain 82.5 square units with zero overlap, uncovered and outside area.
- Based on PR #329 Actions run #49713997002: install, audit/vulnerability gate and TypeScript passed; Vitest failed 566/567 and production build was skipped. New final-head CI is required.
- No production geometry or dependency changes.


## Next verification gate — 2026-12-18

Before extending polygon-set coverage, resolve the readonly-ring helper type error on a child branch of PR #330 and run install, audit, typecheck, full tests and production build on its final head. Do not mark triangular courtyard or translated-coordinate coverage complete until those gates pass.


## Unreleased — non-orthogonal courtyard clipping regression (2026-12-19)

- Add a deterministic test for a room crossing a diagonal triangular courtyard boundary; independently calculate the 2-square-unit void intersection.
- Require outside-target area (not inter-room overlap) to report 2 square units; assert target area 82 and room area 9.
- No production geometry, runtime dependency or tolerance policy changed. Final-head CI is pending.


## Unreleased — seeded room coverage partitions (2026-12-20)

- Add twelve deterministic room-order permutations for a 3×3 rectangular partition and a large-coordinate translated coverage case.
- Assert target/union area 9 and zero uncovered, outside and overlap area.
- Test-only; no production geometry, tolerance policy or dependency changes. Child-branch CI pending.


## Unreleased — concave room-coverage boundary oracle (2026-12-21)

- Added test-only exact-area checks for a concave L-shaped floor partitioned by edge-adjacent rooms.
- Added a concave-notch outside-target control and room-order/cyclic-start invariance regression.
- No production geometry, schema, tolerance policy or dependency changed. Final-head CI remains pending.
