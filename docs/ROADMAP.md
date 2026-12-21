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
- [ ] Schema migrations, provenance and cloud/project persistence.
- [x] Add versioned browser-local project autosave and restore for the current canonical model; cross-device sync and persistent edit history remain outstanding.

## Stage 2 — Deterministic geometry core
- [x] Planar predicates, explicit linear/area tolerances and ring validation.
- [x] Finite-segment boundary membership uses clamped Euclidean point-to-segment distance, including circular endpoint caps; the area tolerance remains an orientation-prefilter floor.
- [x] Wall-network noding uses a deterministic derived endpoint representative for endpoint-to-endpoint touches within Euclidean tolerance; authored baselines remain unchanged and short-wall collapse is refused.
- [x] Wall baseline graph with proper-crossing and endpoint-on-baseline T-junction noding.
- [x] Bounded simple-face room-boundary candidates for supported planar graphs.
- [x] Initial two-sided wall offset panels with deterministic shared-node L/T/cross mitres.
- [x] Boolean union of offset panels into non-overlapping plan regions with preserved holes.
- [x] Vertical wall-side faces with actual hosted door/window voids and jamb/head/sill reveal surfaces.
- [x] Extrude unioned plan regions into closed prismatic shells with top/bottom caps and edge-incidence-two closure validation.
- [x] Subtract hosted door/window footprints from the volume per sill-to-head vertical interval, producing closed cells with real full-thickness voids.
- [x] Stitch vertical cells into one boundary face set, remove internal interface caps and validate edge-incidence-two closure.
- [x] Add single-cycle vertex-link validation to the post-opening boundary shell.
- [x] Add deterministic acute/near-parallel wall-offset angle-sweep regressions with large-origin translation, bounded miter reach and input-order invariance.
- [x] Localize joined-wall offset-panel polygon union and source-panel centroid attribution before clipping; restore canonical world coordinates after region normalization.
- [ ] Add broader adversarial fuzz/metamorphic geometry tests and independent review for post-opening shells.
- [x] Reject non-adjacent wall side-face triangle intersections with sweep-and-prune AABB filtering and SAT axes that include coplanar overlap; add translated and overlapping-component regressions.
- [ ] Extend shell intersection checks to cap/side and cap/cap surfaces, remove the conservative shared-vertex exclusion where a non-local intersection can still occur, and compare results with an independent mesh oracle.
- [x] Add swept-disc collision query against boolean-unioned joined-wall regions, including continuous path checks and hole clearance.
- [x] Preserve every non-zero swept segment, including motion shorter than the linear contact tolerance; apply tolerance only to the collision threshold and report full-segment Euclidean clearance.
- [x] Integrate finite-height vertical-cylinder sweeps with walkthrough movement, hosted door passage and wall bands from every storey; cache by immutable model snapshot.
- [x] Preserve sub-tolerance vertical movement when clipping finite-height bodies to wall-band overlap; apply linear tolerance to the contact interval, not to movement degeneracy.
- [x] Add finite-height vertical-cylinder collision against validated horizontal storey slab prisms, including strict non-penetrating face contact and stairwell/courtyard holes.
- [x] Add continuous finite-height vertical-cylinder collision against triangulated single-plane normal-thickness roof prisms, preserving courtyard holes and disconnected regions.
- [x] Add horizontal ceiling-solid collision to the finite-height controller through the separate validated ceiling adapter.
- [ ] Extend the cylinder model with rounded capsule end-caps and collision against stair edges and remaining overhead solids.
- [x] Add a room-boundary coverage validator for explicit target floor domains, including gap, outside-area and overlap diagnostics, holes, multiple regions and nested islands represented as separate polygons.
- [x] Reject positive-area overlap inside target and per-room multipolygon region collections before union-based coverage arithmetic; preserve adjacent partitions and islands inside parent holes.
- [x] Adapt bounded wall-network room faces into coverage validation and report uncovered area for open/incomplete networks.
- [x] Normalize arbitrary simple nested boundary rings into deterministic outer/hole multipolygon regions, including depth-two islands and disjoint regions.
- [x] Extend canonical RoomSpace and navigation queries to represent multiple disjoint regions and explicit holes.
- [x] Add an explicit semantic assignment adapter from normalized nested rings to canonical RoomSpace, including disjoint-region grouping and independently assigned nested islands.
- [ ] Automatically derive nested rings from wall topology and expose semantic assignment in the editor; preserve user-authored courtyard-versus-room intent.
- [ ] Property/metamorphic/fuzz tests and golden geometry fixtures.

## Stage 3 — Design studio
- [x] Basic 2D plan editor: wall selection, two-point wall creation, deletion, metric grid snapping, endpoint coordinate editing, exact wall-length editing and thickness/height properties.
- [x] Hosted door/window creation, property editing, deletion and pointer-drag repositioning with validated host-bound/overlap checks.
- [x] Local PNG/JPEG/WebP blueprint underlay upload, two-point metric scale calibration, explicit plan anchor/rotation and blueprint-to-plan affine alignment.
- [ ] PDF page import and DWG/DXF/IFC adapters with declared units/provenance; persistent blueprint assets and calibration metadata.
- [x] Persist per-wall horizontal, vertical, fixed-angle and fixed-length constraints in the canonical model, with immutable undoable commands, local-project validation and deterministic fixed-start solving.
- [x] Add plan-editor controls for persistent per-wall horizontal, vertical, current-angle and current-length locks; apply the solver to canonical geometry and subsequent wall edits.
- [ ] Dimension annotations, connected-wall constraint propagation, room-topology maintenance and advanced multi-wall constraint solving.
- [x] Add an immutable edit-command and in-memory undo/redo foundation for walls, storeys and hosted openings; connect wall editing and toolbar undo/redo to the live UI.
- [x] Synchronize authored wall changes from the 2D editor to the standard 3D wall/slab viewport.
- [x] Add, select, edit and remove rectangular hosted door/window openings through validated commands; render their voids in standard 3D wall solids and reject overlapping cuts.
- [x] Extend synchronized editing to rooms, floor boundaries and basic straight-flight stairs; parametric components and persistent history/storage remain separate.
- [ ] Parametric component catalogue and material system.
- [ ] Design alternatives and non-destructive history.
- [x] First-person walkthrough with deterministic transforms, stair-path traversal and joined wall collision (automated CI passed; browser/device acceptance remains open).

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
- [ ] AR/VR presentation only after core model and navigation acceptance.


## Open-source integration gates (reviewed 2026-11-09)

- [x] Evaluate browser BIM, residential floor-plan editor, IFC and B-rep kernel references; record licences, fit and non-adoption decisions.
- [x] Deliver the first 2D wall-editing milestone connected to the immutable domain command/history API; extend it with calibration, constraints, dimensions, drag handles, openings and room authoring.
- [ ] Prototype selected ThatOpen Components in an isolated branch; verify exact Three.js peer compatibility, React Three Fiber lifecycle, model selection mapping, cleanup, mobile performance and bundle cost.
- [ ] Build a read-only web-ifc import adapter with schema/unit detection, provenance, explicit unsupported-entity diagnostics and IFC fixtures.
- [ ] Add IFC export only after canonical mapping and round-trip fixtures pass; report lossy mappings instead of silently dropping data.
- [ ] Reconcile the OpenGeometry GitHub README 3.0.0 API with the npm package version surfaced during review (2.0.18); do not target an unpublished API.
- [ ] If a matching release is published, run a time-boxed OpenGeometry WASM kernel spike against existing geometry fixtures; compare solid validity, Boolean behavior, determinism, error bounds, memory, worker delivery and performance before deciding adoption.
- [ ] Add BCF/IDS review workflows and drawings/schedules as separate adapters/capabilities after stable canonical IDs and IFC mapping.
- [ ] Complete a clean-install lockfile and transitive dependency licence/security inventory before release.

No external dependency adoption is marked complete by this review. All proof-of-fit tasks remain gated until code, browser and CI evidence exists.
\n\n### Blueprint calibration implementation slices\n- [x] Add pure metres-per-pixel calibration, explicit pixel/plan anchor, optional rotation, inverse mapping and SVG affine transform helpers with tests.\n- [x] Add PNG/JPEG/WebP underlay upload, safe object-URL lifecycle, opacity control and calibration-point selection in the plan editor.\n- [ ] Add image/PDF page import adapters with source-unit/provenance metadata; CAD/DWG parsing remains a separately gated integration.\n- [ ] Add browser acceptance for rotated, scaled and offset blueprint underlays across multiple viewport sizes.\n

### Blueprint import and calibration UI
- [x] Upload local PNG/JPEG/WebP underlays with file-size/type checks, opacity control and image object-URL lifecycle management.
- [x] Select two calibration points on the fitted underlay, enter a known distance, explicit plan anchor and rotation, then position the underlay through the canonical affine transform.
- [ ] Add persistent project assets and calibration metadata with schema migration/versioning.
- [ ] Add PDF page import and separately gated DWG/DXF/IFC import adapters with provenance and unit declarations.
- [ ] Verify calibration and plan alignment in browser acceptance at multiple aspect ratios and viewport sizes.


## Dimension-driven authoring

- [x] Add direct metric wall-length editing that preserves the wall fixed start point and current direction.
- [x] Add direct wall direction-angle editing that preserves the fixed start and exact segment length.\n- [ ] Add persistent dimension annotations and multi-wall geometric constraints with deterministic conflict diagnostics.
- [x] Add explicit floor-boundary drawing/editing controls.\n- [ ] Add guided semantic room assignment controls for imported/nested regions.
- [ ] Add browser acceptance for dimension edits, blueprint alignment and synchronized 3D updates.


## Hosted opening placement

- [x] Drag existing door/window openings along their host wall with endpoint clamping and validated commit on pointer release.
- [ ] Add dimensioned opening placement and visual host-wall clearance feedback during drag.
- [ ] Add browser acceptance for pointer/touch interactions and overlap rejection feedback.


## Editor interaction milestones

- [x] Direct metric wall-length editing with fixed-start/direction preservation.
- [x] Drag existing hosted openings along their host wall with endpoint clamping and validated commit.
- [ ] Add floor-boundary drawing/editing and semantic room assignment UI.
- [ ] Add angular constraints, dimension annotations and conflict diagnostics.


## Floor and room authoring

- [x] Draw an explicit simple outer floor-boundary polygon per storey and persist it in the canonical model/history.
- [x] Draw named room polygons; select, rename and delete semantic rooms.
- [x] Validate polygon simplicity, winding, non-degenerate edges and positive area before accepting edits.
- [x] Render authored floor regions in the 3D slab instead of relying on a wall-bounds rectangle when explicit floor regions exist.
- [ ] Add interactive courtyard/hole editing and append/manage multiple disjoint floor regions.
- [x] Add guided nested-boundary assignment UI with per-storey source fingerprints, stale mapping detection, new/existing room grouping and explicit nested-island assignment.
- [x] Fingerprint complete nested regions (outer plus direct holes); stale assignments when a courtyard/lightwell boundary moves, appears or disappears.
- [ ] Add ring merge/split editing, boundary repair previews and reviewed reassignment after source topology changes.
- [ ] Add live room-vs-floor coverage diagnostics and browser/device acceptance.

## Floor-region editing follow-up

- [x] Add immutable operations for disconnected floor regions and explicit courtyard-hole editing/removal.
- [x] Add regression tests for deep immutability, parent selection and invalid indices.
- [ ] Wire the operations into the 2D editor with region selection and safe previews.
- [ ] Add live floor/room coverage diagnostics and browser/device acceptance.

## Interactive floor-region authoring

- [x] Wire disconnected floor-region drawing and append operations into the 2D plan editor.
- [x] Add explicit region selection and individual region/courtyard removal controls.
- [x] Add courtyard-hole drawing with deterministic clockwise winding and canonical model validation.
- [x] Surface room/floor coverage diagnostics for uncovered, outside-target and overlapping area.
- [ ] Add browser pointer/touch acceptance and visual regression fixtures.
- [ ] Add construction-aware slab, drainage, waterproofing and structural checks through independently verified rules and qualified review.


## Validated stair authoring

- [x] Add immutable stair add/update/remove commands with deep-cloned inverse history operations.
- [x] Validate storey references/elevation, riser totals, tread/run constraints, floor opening bounds and landing metadata.
- [x] Add 2D straight-flight placement between lower and upper storeys and synchronize it to the 3D stair renderer.
- [x] Add stair width/headroom editing, deletion and undo/redo.
- [x] Add an initial multi-flight authoring action that splits an eligible flight and inserts a collinear intermediate landing.
- [ ] Add user-positioned turned flights, switchbacks, quarter-turns and winders.
- [ ] Replace conservative axis-aligned upper-floor opening with a validated rotated polygon opening.
- [ ] Add stair/headroom/handrail collision checks and browser/touch acceptance.
- [ ] Add applicable local stair/fire/accessibility code checks with source/version provenance and professional review.


## Angular wall dimension editing

- [x] Add deterministic wall direction-angle measurement and fixed-start rotation helpers.
- [x] Add an inspector angle control that preserves wall length and commits through canonical edit history.
- [x] Add regression tests for cardinal directions, length preservation and invalid inputs.
- [ ] Add persistent dimension annotations, multi-wall constraints and conflict diagnostics.
- [ ] Add browser/touch acceptance for metric and angular edits.

### Stair topology and authoring hardening

- [x] Require each adjacent multi-flight pair to connect through one unique landing at the matching cumulative riser index.
- [x] Reject disconnected flight endpoints and orphaned/duplicate intermediate landings in canonical edit commands.
- [ ] Add user-authored turned/switchback flight routing and exact rotated slab openings.
- [ ] Add 3D stair/headroom/guard collision and browser/device acceptance.

### Turned stair flight editing

- [x] Add left/right quarter-turn editing for the outgoing flight at each intermediate landing.
- [x] Preserve flight run/riser geometry and expand the conservative slab-opening envelope after turns.
- [ ] Add arbitrary user-positioned turn angles, switchback layout tools and exact polygonal slab openings.
- [ ] Add full 3D stair/headroom/guard collision and jurisdiction-specific compliance workflows.

### Stair opening integrity

- [x] Validate that the declared upper-floor opening contains every width-expanded flight footprint and landing rectangle.
- [ ] Replace the conservative rectangle with exact polygonal slab opening subtraction and validate slab thickness/structural design.

### Construction quantities
- [x] Add a deterministic preliminary per-wall gross/net volume schedule with hosted opening deductions and tests.
- [ ] Produce authoritative unioned-solid quantities, material/finish schedules, waste factors, lintel/reinforcement quantities and reviewed BOQ rules.

### Wall finish quantities
- [x] Report gross, opening-deducted and net wall-face areas for one face and both faces.
- [x] Reject intersecting hosted opening rectangles before volume/area aggregation.
- [ ] Account for wall junction unions, reveal returns, material layers, finish-specific sides, waste and BOQ measurement standards.


### Room area schedule

- [x] Add deterministic room plan-area and boundary-perimeter schedule for authored polygons, multiple regions and courtyard holes.
- [x] Aggregate room totals by storey and reject malformed or unresolved room geometry references.
- [ ] Add user-facing schedule/export UI and clearly label geometric area versus jurisdiction-specific statutory/carpet/built-up area definitions.


### Room area schedule

- [x] Export deterministic room area/perimeter schedule as CSV from the project toolbar.
- [ ] Add selectable area conventions and jurisdiction-specific definitions only with explicit local requirements and professional review.

### Structural model foundation

- [x] Define renderer-neutral metric column, beam and foundation prism primitives.
- [x] Validate structural IDs, storey references, placement and positive dimensions deterministically.
- [x] Calculate preliminary structural-prism geometric volume schedules with regression tests.
- [ ] Integrate structural primitives into canonical BuildingModel, project schema/version migration, immutable commands and undo/redo.
- [ ] Add plan/3D rendering, selection and dimension editing for columns, beams and foundations.
- [ ] Add explicit member connectivity, support conditions, load cases and material properties before any analysis adapter.
- [ ] Add independent structural-analysis verification, applicable local code packs and qualified engineer review; never infer construction safety from geometric validity.

### Structural model integration

- [x] Integrate optional structural primitives into the canonical BuildingModel without breaking legacy projects.
- [x] Add immutable structural set/clear commands, deep cloning, validation, undo/redo and storey deletion guards.
- [x] Persist and validate structural members in the existing local project envelope.
- [x] Display columns, beams and foundation envelopes in 2D plan and 3D model views.
- [x] Add basic active-storey structural member creation/removal controls.
- [ ] Add pointer-based plan placement, snapping, selection, dimensional editing and member property inspectors.
- [ ] Add connected-member topology, support conditions, material properties and explicit design assumptions.
- [ ] Integrate a separately verified structural analysis workflow and jurisdiction-specific code packs with qualified engineer review.

### Structural member authoring and quantities

- [x] Add dimensional inspector fields for column placement/size/elevation/rotation, beam endpoints/section/elevation and foundation envelope dimensions.
- [x] Route dimensional edits through validated immutable commands, undo/redo and local autosave.
- [x] Export deterministic per-member geometric structural volume schedule as CSV.
- [ ] Add pointer-based placement and snapping in the plan editor, with selectable structural members.
- [ ] Add connectivity graph, node alignment, member support conditions and load/material metadata.
- [ ] Validate quantity schedule against unioned solid geometry and project-specific BOQ conventions.

### Structural connectivity screening

- [x] Add deterministic beam-endpoint-to-column-footprint and column-to-foundation-envelope contact diagnostics with configurable metric tolerance.
- [x] Surface geometric support-gap diagnostics in the structural inspector and clearly label the non-engineering scope.
- [ ] Introduce explicit analytical nodes, member end offsets, support conditions, connectivity graph and load-path assumptions.
- [ ] Add independently verified structural analysis, load/material definitions, local code packs and qualified engineer review.

### Multi-storey column continuity

- [x] Recognize vertical column-to-column contact across storeys using elevation tolerance and oriented footprint overlap.
- [x] Avoid requiring upper-storey columns to have direct foundation envelopes when a lower column geometrically supports them.
- [ ] Add explicit structural nodes, member offsets, joint eccentricity, connection detailing and load-path validation.


## Structural editor interaction

- [x] Add pointer placement for columns, beams and isolated foundations with metric plan snapping.
- [ ] Add dedicated structural selection state, drag repositioning, endpoint/face snapping and property-inspector focus.
- [ ] Add explicit structural nodes, member connectivity graph, end releases and support-condition entities.
- [ ] Add material libraries, section catalogues and load-case/combinations with provenance and units.


## Structural interaction

- [x] 2D placement of columns, beams and isolated foundation envelopes.
- [x] Structural element selection, whole-member drag translation, coordinate/dimension inspector and delete.
- [ ] Grid/node/face/endpoint snapping, rotation handles and connected-member propagation.
- [ ] Explicit nodes, member connectivity graph, connection types, releases and support conditions.


## Structural topology

- [x] Define optional structural node, member-end connection and support-condition entities.
- [x] Validate references, member-end compatibility, plan coincidence, duplicate links/supports and restraint degrees of freedom.
- [x] Persist topology with legacy-compatible optional fields.
- [ ] Add interactive node/connection/support authoring and visualization.
- [ ] Add material properties, section definitions, load cases and combinations.
- [ ] Independently verified analysis engine and benchmark validation.


## Structural topology authoring

- [x] Create member-end nodes and explicit connection records from selected columns, beams and foundations.
- [x] Visualize/select nodes; edit connection idealization and add/remove fixed, pinned and roller support presets.
- [x] Cascade member deletion through dependent connections and orphaned nodes/supports; prevent unsafe drag edits of connected members until propagation exists.
- [ ] Add node merge/split tools, connected-member propagation and graphical joint editing.


## Structural materials and loads

- [x] User-defined material definitions and member material references.
- [x] Categorized dead/live/wind/seismic/snow/other load cases with point-force, member distributed-force and moment vectors.
- [x] Explicit load combinations and factor/reference validation.
- [ ] Material/section catalogue with jurisdiction-specific provenance and UI authoring.
- [ ] Prescribed load generation, national annex/code factors and independent analysis verification.


## Materials and loading UI

- [x] Create user-defined material definitions and assign materials to structural members.
- [x] Create categorized load cases; add nodal point forces/moments and member distributed loads in global SI axes.
- [x] Build explicit load combinations from selected cases and factors.
- [ ] Add editable/deletable material/load library management, self-weight generation and code-specific load generators.
- [ ] Connect validated load/material inputs to an independently verified analysis engine.


## Structural analysis

- [x] Record a licence-aware structural analysis engine evaluation and integration/verification gate.
- [ ] Establish explicit analytical section properties and centreline/joint coordinate conventions.
- [ ] Implement a frame-only solver adapter with deterministic SI mapping and solver diagnostics.
- [ ] Independently verify against closed-form beam/frame solutions and a separate reference solver before exposing results.
- [ ] Extend beyond frame elements only after independently verified plate/shell/foundation/soil formulations exist.


## Analytical section data

- [x] Add explicit SI section property records and assign to columns/beams.
- [x] Validate positive finite area, Iy, Iz and torsional constant; persist with source/provenance.
- [ ] Add manufacturer/standard section catalogues with axis orientation, shear areas and versioned provenance.
- [ ] Use section records in a frame-only analysis adapter after centreline and node topology conventions are verified.


## Structural analysis readiness

- [x] Add user-authored SI section properties (A, Iy, Iz, J), member references, editor authoring and persistence.
- [x] Validate connected member-end elevations and permit explicit upper-storey node attachment at column tops.
- [ ] Add validated section-shape calculators/catalogues and local-axis roll/orientation semantics.
- [ ] Connect an independently verified solver adapter to the explicit analytical frame model.


## Architectural schedules

- [x] Deterministic hosted door/window schedule and CSV export with geometric area basis.
- [ ] Expand schedules to frame/door/window hardware, glazing performance, finish types, room finish schedule and specification metadata.
- [ ] Add kitchen/bathroom/furniture component libraries and editable placement with clear dimensions and provenance.


## Structural analysis input preflight

- Implement a conservative deterministic preflight for a future linear-static 3D frame adapter.
- Require explicit materials, SI section properties, node connections at all beam/column ends, supported rigid/pinned idealizations, explicit supports and beam/column distributed loads.
- Surface missing load cases/combinations and foundations-as-envelopes as warnings; do not infer code factors or soil stiffness.
- Next: independently verified solver, mechanism/rank detection, load/result mapping and professional review. Preflight completion does not mean structural analysis is implemented.


- Surface the structural analysis input preflight in the editor, including blocker/warning diagnostics.
- Require a non-empty frame model and at least one explicit support on a frame-connected node; reject non-nodal point-force/moment targets for the initial adapter.
- Remaining: implement a solver only after independent analytical/reference-solver benchmarks, rank/mechanism detection, complete load mapping and result recovery. Browser/device acceptance and qualified local-code review remain required.


## Structural frame input contract

- [x] Add deterministic plan-X/elevation/plan-Z to global-X/Y/Z SI coordinate mapping for explicit frame topology.
- [x] Map connected nodes, beam/column elements, explicit material/section values, support restraints and global load records without coordinate snapping or node merging.
- [x] Generate provisional deterministic right-handed local axes and 3D element lengths.
- [x] Reject disconnected nodal loads and unsupported pinned/semi-rigid joint assumptions.
- [x] Document coordinate, units, local-axis and unsupported-semantics contract with regression tests.
- [ ] Add user-controlled local-axis roll and per-axis member-end releases.
- [ ] Verify exact solver adapter mapping against closed-form and independent reference benchmarks before invoking a solver.
- [ ] Implement mechanism/rank checks, equilibrium residuals and result recovery; complete qualified engineering review.


- [x] Integrate nested-ring normalization into automatic wall-topology room extraction, including valid shared edges between adjacent faces and strict rejection of non-manifold point contacts.
- [x] Check extracted rooms against explicitly authored `Level.floorRegions` and expose coverage diagnostics.
- [x] Resolve authored rooms per storey, with topology fallback for other storeys when room authoring is partial.
- [ ] Add semantic room/courtyard assignment controls to the editor; generated topology labels remain placeholders.

- [x] Wire the live floor-region coverage panel to the canonical per-storey authored-first/topology-fallback room resolver and show extraction diagnostics.

- [x] Add 12-seed deterministic wall-volume metamorphic checks against independent analytic volume calculations, shell closure, band continuity, input-order determinism and translation invariance.
- [x] Add L-mitre opening containment/tangency regression tests and acute/obtuse miter-limit tests.
- [ ] Broader mixed-thickness/adversarial fuzz sweeps and independent geometry review remain outstanding.


## Structural member self-weight

- [x] Generate deterministic downward global-Y member line loads from assigned material density, analytical section area and explicit gravity.
- [x] Refresh only the generated self-weight dead-load case while preserving user-authored load cases.
- [x] Expose gravity input and generate/refresh action in the structural data panel.
- [ ] Extend dead-load generation to authored slabs, walls, finishes, façade, stairs, equipment and other supported components with explicit material/geometry assumptions.
- [ ] Independently verify load transfer and solver response before using generated loads for design.


## Stacked stair overlap regression

- [x] Use camera floor elevation to disambiguate overlapping stair paths across stacked storeys.
- [x] Add a regression test with two distinct stair connections sharing identical plan coordinates and different vertical ranges.
- [ ] Complete manual browser/device acceptance for multi-storey stair traversal, landings and camera transitions.


## Structural library management

- [x] Edit existing material properties and provenance while preserving stable material IDs.
- [x] Edit existing section properties and provenance while preserving stable section IDs.
- [x] Rename/recategorize load cases without losing load records.
- [x] Delete unused materials/sections and unreferenced load cases/combinations with dependency guards.
- [ ] Add reviewed manufacturer/standard material and section catalogues with versioned provenance, axis orientation and shear properties.
- [ ] Add import/export and shared team libraries with conflict-safe versioning.


- [x] Accept and map explicit distributed member loads on both beams and columns, including generated column self-weight.


## Competitive presentation research

- [x] Preserve public Koodaram Builders and Interiors reconnaissance, user-provided field-demo observations, evidence ledger and clean-room study plan in the active documentation stack.
- [ ] Obtain an authorized product/demo capture to verify the actual authoring, model synchronization, VR rendering and export workflows before implementing any competitor-specific feature claims.

- [x] Preserve manually authored dead-load records when refreshing generated member self-weight and reject malformed reserved-ID collisions.

- [x] Preserve structural nodal/member load actions by originating load case and carry authored load-combination factors through the frame-input DTO without expanding them.
- [ ] Verify global-to-local load transformations and combination semantics against the selected solver and jurisdictional standards.

- [x] Port storey lifecycle/elevation authoring into the active stack with unique elevation datums, stair dependency revalidation, guarded deletion and undo/redo.
- [ ] Storey duplication, bulk element reassignment, coordinated structural regeneration and manual browser/device acceptance remain outstanding.

- [x] Block storey datum edits while explicit structural members/nodes are attached until coordinated elevation propagation is implemented; keep metadata-only edits independent of stair revalidation.
- [ ] Implement coordinated storey elevation propagation across structural member geometry, connected nodes, hosted constraints and dependent views.


## Complete-platform workstreams (audited 2026-11-10)

See [COMPLETE_PLATFORM_WORKSTREAMS.md](./COMPLETE_PLATFORM_WORKSTREAMS.md) for detailed contracts, dependency order and release gates.

- [ ] Explicit 3D member-end release DOFs, user-controlled local-axis roll, migration and editor triad.
- [ ] Integrate a replaceable frame solver adapter only after independent closed-form and OpenSees benchmark verification, mechanism detection and equilibrium checks.
- [ ] Roof, ceiling, finish assemblies and typed electrical/plumbing/drainage/HVAC/stormwater systems.
- [ ] Deterministic, provenance-backed construction quantities and auditable BOQ assumptions.
- [ ] IFC4 import/export and separate CAD adapters with unit/precision/provenance and round-trip validation.
- [ ] Manufacturer-backed structural catalogue ingestion and immutable shared-library releases.
- [ ] Storey duplication, preview-first bulk reassignment and atomic coordinated elevation propagation.
- [ ] Automated browser E2E suite plus real desktop, iOS, Android and tablet acceptance evidence.

These items are not marked complete by the documentation audit. Preserve explicit non-claims for unsupported analysis, local-code compliance and device acceptance.


## Structural frame semantics increment (2026-11-10)

- [x] Add explicit local-X roll in radians to beam/column canonical records and expose degree-based editing in the structural inspector.
- [x] Add explicit local rotational release flags per member end and expose start/end or base/top release controls when a structural node is attached.
- [x] Carry release flags and rolled right-handed local axes through the deterministic frame-input DTO.
- [ ] Verify local-axis orientation, section Iy/Iz mapping and release sign conventions against the selected solver and independent rotated-member benchmarks.
- [ ] Add translational end-release semantics and semi-rigid spring stiffness only with a solver formulation that explicitly supports them.


## Structural solver verification increment (2026-11-10)

- [x] Select Awatif 3.4.0 as the primary linear-static 3D frame integration candidate (MIT; exact commit pin and adapter compatibility remain pending).
- [x] Add closed-form SI oracle functions and tests for axial bar, cantilever, simply supported and fixed-fixed beam benchmarks.
- [ ] Integrate the candidate behind a replaceable adapter after verifying upstream API, runtime, dependency tree and license notices.
- [ ] Run each closed-form fixture through the integrated engine and compare results within documented tolerances.
- [ ] Obtain independent solver comparison under a commercially compatible licence; OpenSees requires separate legal review before any commercial product integration.
- [ ] Implement numerical rank/conditioning diagnostics, mechanism detection, and global/per-component force and moment equilibrium checks before exposing results.


## Coordinated storey elevation propagation (2026-11-10)

- [x] Propagate storey datum deltas to structural nodes, beam elevations and foundation elevations.
- [x] Recompute connected column heights while preserving top nodes anchored to adjacent storeys.
- [x] Validate candidate topology/stair rise atomically and reject inverted columns or invalid connections.
- [x] Preserve exact structural snapshots for undo/redo.
- [ ] Storey duplication with stable ID remapping for architectural/structural dependencies.
- [ ] Preview-first bulk reassignment with dependency validation.
- [ ] Coordinated architectural and MEP elevation propagation after those canonical systems are implemented.


## Bulk storey reassignment (2026-11-10)

- [x] Add atomic domain command for explicit wall, room, structural member and structural node reassignment between existing storeys.
- [x] Apply datum delta to selected structural elevations and validate connected topology before commit.
- [x] Add undo/redo and partial-structural-move rejection tests.
- [ ] Add project-explorer bulk selection, dependency preview and commit/cancel UI.
- [ ] Define and implement explicit stair reassignment policy.
- [ ] Implement full storey duplication with stable ID remapping and dependency preview.


### Storey lifecycle — next gates

- [x] Atomic architectural storey duplication with ID remapping, hosted opening/constraint remapping, undo/redo and structural-topology safety block.
- [ ] Structural topology duplication with node/member/support/load remapping and independently validated connectivity.
- [ ] Bulk reassignment multi-select/preview UI and explicit stair policy.
- [ ] MEP/roof/ceiling/finish/furniture propagation and deterministic quantities.


### CAD / BIM exchange

- [x] Deterministic one-way 2D metric DXF export with explicit units, precision/tolerance validation and provenance disclosure.
- [x] Strict metric AC1015 DXF subset import and deterministic exporter/importer geometry comparison; general DXF interoperability and semantic identity preservation remain open.
- [ ] IFC schema/library selection with license review, stable GlobalIds and property-set mapping.
- [ ] IFC round-trip fixtures for architectural, structural and MEP systems; report unsupported/lost data.
- [ ] Verify exported files in receiving CAD/BIM applications.


### Structural analysis preflight diagnostics (2026-11-10)

- [x] Add global rigid-body restraint-rank screening from explicit six-DOF support restraints.
- [x] Add nodal force and moment resultant checks with independent SI tolerances and explicit unsupported-load reporting.
- [ ] Detect internal member mechanisms and stiffness singularity/conditioning using a verified solver formulation.
- [ ] Integrate and pin a reviewed solver; verify reactions, member actions and equilibrium against independent closed-form and reference-solver benchmarks.
- [ ] Validate second-order effects, local/member stability and applicable jurisdictional design rules with qualified engineering review.


### Linear static frame solver prototype (2026-11-10)

- [x] Add an experimental deterministic 3D Euler-Bernoulli frame solver with explicit node/member topology, material/section properties, support restraints, local axes/releases, nodal actions and uniform member line loads.
- [x] Add closed-form axial, cantilever, simply-supported, column, local-axis and release regression fixtures; reject singular reduced stiffness and report reactions/member-end actions and equilibrium residuals.
- [ ] Independently compare identical models/results against Awatif or another reviewed reference solver and a wider accredited benchmark suite; add larger sparse-system support.
- [ ] Add second-order, buckling, dynamic, shell/plate, semi-rigid/spring, load-combination and local-code design capabilities with qualified engineering review.

- [x] Add a computed, diagonally equilibrated inverse 1-norm condition diagnostic to the experimental frame solver (not a stability certificate).
- [x] Validate condition estimates against known-spectrum matrices with exact 1-norm condition numbers (3 and 19), including singular/malformed inputs.
- [ ] Independently compare frame responses with a second solver.


- [x] Add partial-span constant-intensity member distributed loads using exact two-point Gauss integration of Euler-Bernoulli element interpolation, with analytical cantilever deflection and equilibrium tests.
- [x] Add member point forces at an explicit normalized position with Hermite consistent nodal actions, analytical cantilever deflection, reaction/equilibrium and invalid-position tests.
- [x] Add linearly varying member distributed loads over full/partial spans using three-point Gauss integration, with analytical deflection/reaction/equilibrium and DTO tests.
- [ ] Add higher-order/nonlinear distributed profiles and thermal member actions with independently checked consistent nodal actions.


## Linear-static frame load combinations (2026-11-10)

- [x] Add explicit single load-case and authored load-combination selection while preserving the legacy solver call.
- [x] Apply authored factors deterministically across nodal actions, member point forces and full/partial linearly varying member loads.
- [x] Record selection/factors in results and reject missing selections or overflowed scaled loads.
- [x] Add closed-form superposition, reaction/equilibrium, deterministic ordering and negative-factor tests.
- [ ] Connect a user-visible load-combination selector to the analysis workflow without generating code factors automatically.
- [ ] Independently validate the complete solver against a second engine and qualified structural-engineer review.


## Structural analysis workflow follow-up (2026-11-10)

- [x] Connect authored load-case and load-combination selection to the experimental frame solver in the Structural inspector.
- [x] Display numerical diagnostics, global equilibrium residuals, support reactions, local member-end actions and applied combination factors with explicit limitations.
- [ ] Add validated UI authoring/editing for nodes, member-end connections/releases, support restraints, materials, sections, load cases, member/nodal loads and load combinations.
- [ ] Independently cross-validate representative 3D frame/truss benchmarks against a second compatible solver or independently reviewed reference calculations before expanding solver claims.
- [ ] Add browser/device acceptance for solver selection, execution, error handling, result invalidation and larger-model responsiveness.

## Structural analysis reporting follow-up (2026-11-10)

- [x] Export deterministic analysis snapshots with node displacements/reactions, member-end actions, local axes, applied load factors and numerical/equilibrium diagnostics.
- [ ] Add independent machine-readable reference benchmark report comparison and attach provenance for each benchmark.
- [ ] Add interactive result diagrams (member axial force, shear, bending moment and displacement) only after sign conventions and interpolation are independently verified.
- [ ] Complete browser/device acceptance for CSV download, large result sets, keyboard access and stale-result invalidation.


## Structural analysis audit export follow-up (2026-11-10)

- [x] Include full solver identity, status, numerical diagnostic method/warnings, solver limitations and component-wise equilibrium residuals in deterministic CSV output.
- [x] Add independently sourced simply-supported and fixed-fixed uniform-load reference fixtures with documented assumptions, sign conventions, SI units and comparison tolerances; solver-level reactions/end actions are regression-tested.
- [ ] Run the full CI pipeline and browser/device download acceptance for the extended CSV schema.


## CI verification (2026-11-11)

GitHub Actions run [42955820855](https://github.com/codeforgeacademy28/spatial-home-studio/actions/runs/42955820855) passed on commit `d33d665223decfc6e56e5281c5994c3bbc5de44d`:

- Dependency installation and npm audit: **0 vulnerabilities**; high/critical gate passed.
- TypeScript typecheck: passed.
- Unit tests: **46 test files / 355 tests passed**.
- Production build: passed; 2,181 modules transformed in 7.83 s.
- Existing non-blocking bundle advisory remains: JavaScript output 1,624.61 kB minified / 474.38 kB gzip, above the configured 500 kB chunk warning threshold.
- A non-fatal Node.js `punycode` deprecation warning was emitted during CI cleanup.

These checks verify the automated software regression suite, not independent cross-solver validity, structural adequacy or professional approval. Browser/device acceptance remains outstanding.


## Structural reference benchmark and solver-candidate follow-up (2026-11-11)

- [x] Add a simply supported midspan point-load fixture that checks reactions, actual centre-node displacement, adjacent member-end moments and global equilibrium.
- [x] Reassess solver candidates against current upstream source, package, runtime, numerical backend and licence evidence; keep Awatif as a blocked browser candidate and PyNiteFEA as a CI-only reference candidate.
- [ ] Pin and validate PyNiteFEA 3.2.1 in an isolated CI reference harness, including source/artifact hash and exact model/units/sign convention mapping.
- [ ] Resolve the Awatif 3.4.0 distributable/version mismatch and reproduce its Emscripten/Eigen build before any browser adapter prototype.
- [ ] Implement a replaceable adapter with explicit unit/DOF/support/release/load/result contracts and rejection tests for unsupported inputs.
- [ ] Add portal and multi-storey cross-solver benchmark manifests, tolerances and machine-readable diffs.


## CI verification for the midspan point-load increment (2026-11-11)

GitHub Actions run [43032369065](https://github.com/codeforgeacademy28/spatial-home-studio/actions/runs/43032369065) completed successfully on commit `8e6270009c7566c78e67b68270988203732e737c`:

- Dependency installation completed; npm audit reported **0 vulnerabilities**, and the high/critical vulnerability gate passed.
- TypeScript typecheck passed.
- Vitest: **46 test files / 356 tests passed** (including the new two-element midspan point-load reference test).
- Production build passed; 2,181 modules transformed in 5.96 s.
- Existing non-blocking bundle advisory remains: JavaScript output 1,624.61 kB minified / 474.38 kB gzip, above the configured 500 kB warning threshold.
- Non-fatal warnings remain for Node.js `punycode` deprecation and GitHub Actions actions/checkout@v4 and setup-node@v4 targeting Node.js 20 while the runner forces Node.js 24.

This run verifies the code at commit `8e6270009c7566c78e67b68270988203732e737c`; it does not establish independent cross-solver validation, structural adequacy or safety. The subsequent documentation-only updates are checked by the current PR run separately.


## Finite-height joined wall-solid collision (2026-11-13)

- [x] Build a reusable collision snapshot from opening-aware vertical wall-volume bands.
- [x] Validate region-to-solid correspondence, layer elevations, volume accounting and the stitched external shell before collision queries.
- [x] Add exact vertical-overlap parameter clipping for a translating finite-height vertical cylinder.
- [x] Reuse joined-region swept-disc collision for L/T/cross junctions, courtyard holes and hosted opening voids.
- [x] Add regression tests for tunnelling, vertical filtering, doors, windows, jamb clearance, courtyard clearance, malformed topology and determinism.
- [ ] Wire the validated 3D wall-solid query into the first-person controller and invalidate/rebuild its snapshot on canonical model changes.
- [x] Add horizontal floor-slab solid validation and finite-height collision with strict contact semantics and boolean-subtracted stairwell openings.
- [x] Add continuous swept-cylinder collision against single-plane sloped roof solids, including courtyard holes and normal-thickness geometry.
- [x] Add horizontal ceiling-solid queries using the shared validated roof-prism collision kernel.
- [ ] Add rounded capsule end-caps and remaining non-planar overhead-solid queries.
- [ ] Complete browser/device walkthrough acceptance and large-model performance profiling.
- GitHub Actions run [43361139461](https://github.com/codeforgeacademy28/spatial-home-studio/actions/runs/43361139461) passed on code-bearing commit `1833713cc894b07be3424fa686bde89ccc9a7017`: dependency installation, npm audit (**0 vulnerabilities**), high/critical vulnerability gate, TypeScript typecheck, Vitest (**47 test files / 370 tests passed**) and production build (**2,181 modules**, 5.93 s).
- Existing non-blocking build warning remains: JavaScript bundle **1,624.93 kB minified / 474.45 kB gzip**, above the 500 kB chunk warning threshold. Non-fatal Node.js `punycode` deprecation and GitHub Actions Node.js 20-to-24 migration warnings remain.


## Walkthrough finite-height controller integration (2026-11-13)

- [x] Build and cache the validated stitched wall-solid model per immutable building snapshot/storey.
- [x] Use the active editable building snapshot for walkthrough room resolution, spawn selection and collision.
- [x] Test continuous finite-height cylinder sweeps against every storey with walls, including adjacent-storey wall bands during stair traversal.
- [x] Add regression coverage for raised door sills, vertical sweeps, cross-storey wall collision and immutable-snapshot cache invalidation.
- [x] Add horizontal floor-slab collision across all storeys, preserving courtyard and destination stairwell openings.
- [ ] Add rounded capsule end-caps, sloped roof/ceiling, stair-edge, handrail and overhead-solid collision.
- [ ] Complete desktop/mobile browser acceptance and large-model collision-cache performance profiling.


## Parametric storey slab foundation (2026-11-13)

- [x] Make storey floor-slab thickness an explicit optional metre parameter with a backward-compatible 0.18 m display default.
- [x] Drive the existing 3D slab extrusion from the active storey parameter while retaining floor-region islands, holes and stair voids.
- [x] Validate persistence and positive thickness; preserve the value through storey duplication and undo/redo.
- [ ] Introduce independent slab objects with per-region elevation/thickness, edge conditions, openings and material/finish assemblies.
- [x] Validate horizontal storey slab solid topology and integrate finite-height walkthrough collision with stairwell/courtyard openings.
- [ ] Add independent slab quantity, edge/support conditions and structural load-transfer models.
- [x] Add storey-relative single-plane roof objects with explicit polygon regions/holes, rise gradients, normal thickness, positive-area overlap rejection, persistence, immutable history and 3D rendering.
- [ ] Add plan-pointer roof-footprint editing, gable/hip/multi-plane assemblies, ridges/valleys, roof openings, fascia/soffit and ceiling/finish assemblies.
- [ ] Add roof drainage/gutter geometry, deterministic roof quantities, collision and structural load-transfer models; validate wind/snow/waterproofing and local requirements only through sourced standards and qualified review.


## Horizontal floor-slab collision (2026-11-14)

- [x] Derive slab regions from explicit floor boundaries or the deterministic wall-envelope fallback; treat a zero-area single/collinear wall envelope as no slab.
- [x] Validate and boolean-union adjacent regions; reject positive-area overlap; preserve courtyard holes and disconnected regions.
- [x] Subtract destination-storey stairwell rectangles only when fully contained and non-overlapping.
- [x] Validate closed horizontal slab prisms and continuous finite-height cylinder collision with strict top/underside contact.
- [x] Check slab collision across all storeys and invalidate cached geometry when the immutable building snapshot changes.
- [x] Add initial stair tread/riser/landing and flight-side rail/post collision using the shared convex GJK core.
- [x] Clip flight-side rail segments and omit posts within canonical landing footprints so switchback and end-landing transfers remain traversable.
- [ ] Add landing-perimeter guardrails, stairwell-edge guard closures, ceilings/overhead solids and rounded capsule end-cap collision.
- [ ] Complete desktop/mobile browser acceptance and large-model profiling.
- [ ] Add independent slab quantities, structural load transfer, edge/support conditions and qualified engineering review.


## Sloped roof solid collision (2026-11-15)

- [x] Validate roof regions/holes and reject positive-area overlap between disconnected regions.
- [x] Triangulate polygon-with-holes footprints with existing Three.js r179 ShapeUtils/Earcut and verify triangle-area conservation.
- [x] Extrude triangles along the exact roof normal and configured normal thickness into convex triangular prisms.
- [x] Test the continuously swept finite-height vertical cylinder against every prism with deterministic GJK support mapping; use AABBs only as a conservative broad phase.
- [x] Cache roof collision models by immutable building snapshot and fail closed on invalid roof geometry.
- [x] Apply the geometric contact margin once and use a smaller scale-aware GJK tolerance in a local frame; regression-test exact contact, measurable penetration and large plan translation.
- [x] Render roof solids translucently during walkthrough.
- [x] Add horizontal parametric ceiling solids and continuous finite-height collision across all storeys, preserving holes and disconnected regions.
- [ ] Extend collision to gable/hip/multi-plane roofs, roof openings, non-planar overhead assemblies and rounded capsule end-caps.
- [ ] Complete browser/device acceptance and large-model profiling; validate against independent geometric reference fixtures.
- No new dependency. Three.js ShapeUtils is part of the existing MIT-licensed dependency. No structural, drainage, wind/snow, waterproofing or building-code compliance is inferred.


## Stair tread, landing and flight-guard collision (2026-11-15)

- [x] Build deterministic oriented tread/riser and landing boxes from canonical stair parameters.
- [x] Build exact analytic finite-cylinder support shapes for flight handrails and posts.
- [x] Share dimensions and the exact clipped rail/post segment descriptors between the renderer and collision builder; cache by immutable building snapshot.
- [x] Sweep the finite-height walkthrough cylinder continuously against all stair solids; preserve the analytic active-stair path by treating its treads/risers/landings as support surfaces while keeping guards blocking.
- [x] Add regressions for collision/contact, vertical tunnelling, active flight traversal, lateral rail escape and malformed geometry.
- [x] Add deterministic landing-perimeter guard rails/posts; clip end-landing openings through the floor-side footprints and intermediate openings only where flight corridors cross the perimeter.
- [ ] Validate landing guard geometry against applicable jurisdictional requirements and close any remaining stairwell-edge voids.
- [x] Derive exact polygonal stairwell cutouts from oriented flight corridors and lower/intermediate/upper landing footprints; retain openingBounds only as a validation envelope.
- [ ] Add arbitrary user-authored polygonal opening editing, ceiling/service penetrations and rounded capsule end-caps.
- [ ] Complete browser/device walkthrough acceptance and independent geometric reference checks.
- No new dependency. This is geometric collision only, not stair/guard, fire-egress, accessibility or building-code compliance.


## Exact polygonal stairwell openings (2026-11-15)

- [x] Derive oriented flight-corridor polygons from canonical stair flights and rail-centreline offsets.
- [x] Union lower, intermediate and upper landing footprints with the flight corridors before subtracting the destination-storey slab.
- [x] Keep the legacy rectangular bounds as a validation envelope; do not cut unused bounding-box corners.
- [x] Validate footprint-envelope containment, destination-floor containment and non-overlap between separate stair openings.
- [x] Add a diagonal-flight regression that verifies the actual opening remains clear while adjacent slab material inside the old bounds stays blocking.
- [ ] Add user-authored polygonal void editing and corresponding command/history/persistence support.
- [x] Add horizontal ceiling solids and finite-height controller clearance; this is not statutory headroom validation.
- [ ] Add rounded capsule end-caps and browser/device acceptance.
- No new dependency; existing polyclip-ts boolean operations are reused. This is geometric clearance only, not stair/headroom/egress/accessibility or code compliance.


## Parametric horizontal ceilings and overhead clearance (2026-11-16)

- [x] Add a canonical storey-relative ceiling entity with soffit elevation and upward thickness semantics.
- [x] Preserve disconnected polygon regions, courtyard holes and nested islands.
- [x] Add validated add/update/remove commands, immutable undo/redo, storey duplication with remapped IDs and storey deletion protection.
- [x] Validate and persist optional ceiling collections without migrating legacy projects.
- [x] Render ceilings from canonical geometry and expose name, soffit and thickness inspector controls.
- [x] Build validated horizontal ceiling solids by reusing the existing roof triangulation/prism pipeline.
- [x] Integrate continuous finite-height horizontal/vertical walkthrough collision against ceilings across all storeys; fail closed on invalid topology.
- [x] Add regressions for contact, penetration, tunnelling, holes, disconnected regions, cache invalidation, persistence, duplication and undo/redo.
- [ ] Add pointer editing for arbitrary ceiling regions/openings, service penetrations, suspended ceiling systems and finish assemblies.
- [ ] Extend overhead collision to non-planar assemblies and rounded capsule end-caps.
- [ ] Complete desktop/mobile browser acceptance, stair traversal/head-clearance review and large-model profiling.
- Collision uses the fixed finite-height walkthrough body as a geometric envelope only. It does not certify statutory stair headroom, fire-egress, accessibility, acoustic/thermal performance or structural support.


## Parametric ceiling service openings — implementation increment 2026-11-17

Draft PR #129 adds rectangular service-penetration geometry to the existing ceiling model, shared post-boolean plan regions for rendering/collision, inspector editing, persistence, undo/redo and storey-duplication ID remapping. It remains unmerged and unverified until GitHub Actions executes the final-head dependency audit, typecheck, tests and production build. Next: arbitrary polygonal/pointer-drawn openings, sleeves and MEP coordination, then non-planar ceiling assemblies. No fire-stopping or services compliance is inferred.


## Parametric door leaf — implementation increment 2026-11-18

- [x] Optional hosted door-leaf pose: hinge side, signed swing direction, 0–180 degree angle and thickness.
- [x] Deterministic oriented-box geometry shared by 2D plan display, 3D rendering and continuous walkthrough collision.
- [x] Immutable edit-history cloning, validation and local persistence validation; legacy doors without leaf metadata remain compatible.
- [ ] Door frames, jambs, stops, thresholds, hinges/hardware, latching and frame clearances.
- [ ] Pointer-based hinge placement, handing previews and door-swing arcs in plan.
- [ ] Window frames, glazing, mullions, opening operation and collision policy.
- [ ] Door/window schedules, quantity integration and manufacturer-backed component catalogues.
- [ ] Fire/smoke/acoustic ratings and jurisdiction-specific egress/door compliance require sourced standards and qualified review; no compliance is claimed by the geometric leaf model.

## Parametric fixed window assembly — implementation increment 2026-11-18

- [x] Add optional fixed-frame/glazing dimensions to hosted windows while preserving legacy projects.
- [x] Derive four frame members, central glazing panel and oriented plan footprint from one deterministic domain helper.
- [x] Render the same assembly in 2D plan and 3D wall coordinates; expose frame width, frame depth and glazing thickness in the opening inspector.
- [x] Create a conservative default assembly for newly authored plan-editor windows.
- [x] Validate clear aperture, host-wall depth, glazing thickness and mutual exclusion with door-leaf metadata.
- [x] Preserve nested window/door metadata through immutable edit history, inverse commands and local persistence.
- [ ] Add operable sash states, mullions/transoms, multiple panels, hardware and collision semantics for open windows.
- [ ] Add manufacturer-backed profiles, glazing build-ups, thermal/acoustic/impact properties and verified product provenance.
- [ ] Extend schedules and quantities with frame/glazing specifications.
- Walkthrough continues to treat the entire window opening as opaque wall material. This is intentionally conservative until operable-window and glazing collision semantics are explicit; no safety, thermal, acoustic, impact or code compliance is inferred.


## Joined-wall collision region-set hardening — 2026-11-19

- [x] Validate every wall-region collection before publishing a finite-height collision snapshot.
- [x] Reject positive-area overlap between distinct region solids rather than allowing a union to conceal duplicate material.
- [x] Preserve valid edge-sharing adjacency and disconnected islands occupying explicit parent holes.
- [x] Keep the polygon union at snapshot-build time rather than repeating it during per-frame movement queries.
- [x] Add regression tests for overlap, adjacency, nested island, duplicate IDs, area mismatch and malformed collision-volume input.
- [ ] Add deterministic randomized/metamorphic fixtures for acute L/T/cross joins, narrow gaps, nearly coincident edges and courtyard clearances.
- [ ] Add a rounded-capsule controller model and independently validate its swept 3D distance against joined wall solids.
- [ ] Complete browser/device walkthrough acceptance after CI can execute on the final stacked head.

No new dependency was added. The current collision query remains exact for the explicitly documented vertically oriented constant-radius cylinder model; this increment validates the joined region collection supplied to that model and does not claim rounded-capsule or building-code compliance.


## Narrow-gap collision regression follow-up (2026-11-20)

- [x] Add 16 deterministic sub-millimetre gap fixtures with local and 1,000,000,000-unit translated coordinates.
- [x] Assert collision attribution, boundary distance and region-order invariance.
- [ ] Add acute-angle L/T/cross-junction stress fixtures and nearly coincident-edge cases.
- [ ] Compare georeferenced CAD and boolean results with an independent robust geometry oracle.
- [ ] Execute final-head CI and browser/device walkthrough acceptance.

This increment adds regression coverage only; it does not change collision semantics or establish a rounded-capsule controller.

## Planar geometry numerical conditioning follow-up (2026-11-20)

- [x] Make ring area translation-stable by subtracting a local origin before shoelace accumulation.
- [x] Localize complete joined-wall and room-coverage polygon sets before boolean operations while preserving canonical world coordinates.
- [x] Add large-coordinate regression cases for room partitions, room overlap, joined-wall overlap and swept boundary distance.
- [ ] Add representative georeferenced DWG/DXF/PDF calibration fixtures and compare boolean/area results against an independent robust geometry oracle.
- [ ] Add deterministic seeded/metamorphic acute-junction and narrow-gap stress suites; document supported coordinate extents and tolerance scaling.


## Geometry tolerance consistency — 2026-11-22

- [x] Use one shared point-on-segment predicate for segment intersection, point-in-ring and wall-network endpoint noding.
- [x] Scale the orientation determinant threshold by segment length so the physical linear tolerance is honored on long wall baselines.
- [x] Add near/far T-junction, joined-wall collision and strict room-hole-clearance regression fixtures.
- [ ] Execute the full test/typecheck/audit/build suite and broaden seeded adversarial geometry comparisons after runner allocation is restored.

## Joined-wall panel union conditioning — 2026-11-24

- [x] Run the joined offset-panel union and source-panel attribution in a shared local coordinate frame.
- [x] Preserve canonical world-coordinate output, stable region IDs and source edge/wall provenance.
- [x] Add translated L/T/cross/courtyard region fixtures, collision-query equivalence, nested-hole/island room coverage and seeded partition metamorphic tests.
- [ ] Execute the complete automated suite and browser/device acceptance on the final integrated stack.


### Nested room-boundary tolerance consistency

- [x] Reuse the shared Euclidean finite-segment predicate for nested-ring shared-edge endpoint classification (draft PR #276).
- [ ] Complete adversarial shared-edge segmentation, near-coincident boundary and large-coordinate topology comparisons.
- [ ] Complete interactive room merge/split, boundary repair preview and reviewed semantic reassignment.

## Joined-wall sweep distance diagnostics — 2026-11-26

- [x] Keep tolerance-expanded collision classification separate from the unexpanded Euclidean centre-path clearance reported to diagnostics (draft PR #278).
- [x] Reuse the shared finite-segment distance primitive and explicitly reject non-finite distance/intersection arithmetic.
- [ ] Execute collision, geometry, typecheck, audit and production-build suites on the final stacked head; complete browser/device walkthrough acceptance.

### Wall-shell orientation hardening

- [x] Require every shared undirected wall-shell edge to be used exactly twice, once in each direction; reject inconsistent face winding.
- [x] Add a focused regression where one face of an otherwise closed cube is reversed while undirected edge incidence remains two.
- [ ] Add signed-volume/global outward-orientation validation with explicit handling for disconnected shell components and holes.
- [ ] Add geometric self-intersection checks and independent shell-reference fixtures.
- [ ] Execute the full geometry suite and browser/device walkthrough after CI runner access is restored.


### Wall-shell global orientation and component volume

- [x] Partition a validated shell into edge-connected face components.
- [x] Compute compensated signed volume in a deterministic component-local coordinate frame.
- [x] Require each disconnected material component to have finite positive outward-oriented volume.
- [x] Preserve courtyard holes as oppositely wound cap boundary rings within the same component.
- [x] Add regressions for inward winding, disconnected components, large coordinate translation and courtyard holes.
- [ ] Add geometric self-intersection checks for non-adjacent faces/triangles, with shared-edge/shared-vertex exclusions.
- [ ] Compare generated shell volume and orientation against an independent mesh oracle.
- [ ] Execute the geometry suite, typecheck, audit, production build and browser walkthrough on the final stack.


### CI reproducibility and verification gate — 2026-12-02

- [x] Pin the application CI runtime to Node.js 22.23.5 and npm CLI 11.21.3; assert the npm version before installing dependencies.
- [ ] Run the wall-shell stack's install, audit, typecheck, complete Vitest suite and production build on its own final head.
- [ ] Generate and review a package lockfile using the pinned npm CLI, then move CI from `npm install` to `npm ci`.
- [ ] Record each verification stage separately; do not infer a passing test/build from successful installation or audit.


### Wall-shell face intersection coverage — 2026-12-02

- [x] Triangulate horizontal wall-shell caps with holes using the existing Three.js/Earcut dependency and verify net cap area.
- [x] Detect non-adjacent side/side, cap/side and cap/cap triangle intersections with a deterministic AABB broad phase and pair-local SAT narrow phase.
- [x] Add cap/side, coplanar cap/cap and large-coordinate regression fixtures.
- [ ] Detect non-local intersections between triangles sharing an exact vertex without rejecting expected shared-edge/shared-vertex boundary contact.
- [ ] Compare complete shell intersection results against an independent mesh oracle and verify rendered/collision snapshot parity.
- [ ] Execute the complete geometry suite, typecheck, audit and production build on the final pinned-toolchain stack.


### Strict TypeScript CI recovery — 2026-12-02

- [x] Restore npm installation using the exact pinned npm CLI.
- [x] Run dependency audit and high/critical gate on the geometry stack.
- [x] Correct the six strict TypeScript errors exposed by the first executable typecheck.
- [ ] Re-run typecheck, complete Vitest suite and production build on the corrected final head.


### Adjacent wall-shell face contact classification — 2026-12-02

- [x] Use validated shell edge adjacency to exclude expected cap/side and side/side shared-edge contact from the triangle broad/narrow phase.
- [ ] Classify non-local intersections between triangles belonging to adjacent source faces without rejecting their expected shared boundary.
- [ ] Complete independent mesh-oracle comparison and rendered/collision snapshot parity.


### Near T-junction offset-panel robustness — 2026-12-02

- [x] Project a tolerance-classified branch endpoint onto the interior host baseline in the derived wall graph; keep authored source coordinates immutable.
- [x] Add wall-order and endpoint-direction metamorphic regression coverage for the projected node.
- [ ] Re-run joined offset-panel union, region coverage and collision regressions on the final stack.
- [ ] Complete acute-angle L/T/cross, narrow-gap and nearly coincident edge stress fixtures.
- [ ] Complete room-boundary merge/split, semantic reassignment and interactive repair.


### T-junction offset-panel winding — 2026-12-02

- [x] Derive branch panel left/right corners from the branch outward-ray normal.
- [x] Apply start/end orientation mapping exactly once during panel assembly.
- [x] Add four orientation permutations and validate every generated panel as a simple ring.
- [ ] Re-run joined-wall metamorphic, offset-panel union and collision coverage tests on the final head.


### Geometry regression expectation alignment — 2026-12-02

- [x] Align rotated-host door pose assertion with wall-local closed-leaf direction.
- [x] Align remove/undo expectation with the last state before removal.
- [x] Align nested room coverage with usable target area excluding courtyard holes.
- [x] Use floating-point tolerance for derived window dimensions.
- [x] Test ceiling penetration separately from exact soffit contact.
- [ ] Re-run the complete suite and production build on the final dependent stack head.


### Final geometry regression cleanup — 2026-12-02

- [x] Use numeric tolerance for both glazing and right-jamb derived dimensions.
- [x] Test positive penetration in both disconnected ceiling material regions while retaining clear courtyard/outside samples.
- [ ] Re-run the complete Vitest suite and production build on the updated PR #301 head.


### Geometry foundation automated gate — 2026-12-02

- [x] Restore application CI installation with pinned Node 22.23.5 / npm 11.21.3.
- [x] Pass dependency audit and high/critical vulnerability gate (0 vulnerabilities reported).
- [x] Pass strict TypeScript typecheck on the final geometry stack.
- [x] Pass the full Vitest suite: 543/543 tests across 57 files.
- [x] Pass the production build.
- [ ] Add and review a package lockfile, then switch CI to npm ci.
- [ ] Complete browser/device walkthrough acceptance and independent mesh-oracle comparison.
- [ ] Obtain qualified engineering review for any structural or code-related claims.


### Nested room topology depth follow-up — 2026-12-03

- [x] Add a deterministic coverage regression for two nested island depths represented as separate polygon regions with explicit holes.
- [ ] Add seeded permutations of nested region order, room order, ring start vertex and large-coordinate translation for the same depth-two topology.
- [ ] Compare nested-region boolean area and containment against an independent geometry oracle.
- [ ] Complete interactive boundary repair and semantic room reassignment; topology validation does not infer intended room labels.

### Nested room permutation invariance — 2026-12-04

- [x] Add eight deterministic depth-two nested-room cases varying ring start vertices, target region order, room order and coordinate translation to 1e9.
- [ ] Add an independent geometry-oracle comparison for nested regions.
- [ ] Complete interactive room-boundary repair and semantic reassignment.


### Independent nested-room area oracle — 2026-12-05

- [x] Add test-only ring-local shoelace calculations independent of the polygon-boolean implementation.
- [x] Compare nested outer-minus-hole material areas and total assigned/target coverage against analytic values.
- [x] Verify area-oracle stability after a 1e9 coordinate translation.
- [ ] Add an independent polygon intersection/containment oracle for non-rectangular adversarial rings.
- [ ] Implement interactive boundary merge/split, repair preview and semantic reassignment.

- [ ] Extend independent room-coverage references to concave clipping, holes, boundary-touch cases and seeded polygon-set comparisons.


## Next room-topology verification increment

- Extend independent analytic coverage tests to concave-notch outside assignments and boundary-touch cases.
- Build an independent polygon-set oracle for non-rectangular intersections and containment before relying on production boolean results.
- Follow with deterministic seeded fixtures, then interactive room merge/split and repair preview with explicit rollback.

### Independent room boundary-contact oracle — 2026-12-08

- [x] Add test-only orientation and segment predicates independent of production polygon helpers.
- [x] Verify an L-shaped room partition sharing a positive-length edge without positive-area overlap.
- [x] Include a proper-crossing control fixture.
- [ ] Extend independent comparisons to arbitrary concave intersections, collinear partial overlaps, holes and tolerance-sensitive boundary contacts.
- [ ] Implement room merge/split preview with validation and rollback.


### Boundary-contact oracle fixture correction — 2026-12-09

- [x] Model shared positive-length boundary contact with collinear overlapping segments rather than a perpendicular segment that truly crosses the edge.
- [x] Retain a separate transverse-crossing positive control.
- [ ] Re-run full final-head CI, including typecheck, Vitest and production build.
- [ ] Extend to tolerance-aware collinear partial overlaps and general polygon-set comparisons.


### Segment predicate verification
- [x] Add metamorphic regressions for segment argument order and endpoint direction.
- [ ] Execute the new suite on the final dependent head.
- [ ] Extend differential fixtures to acute-angle near contacts and large translated coordinates.
- [ ] Compare the segment relation classifier against an independently implemented exact/integer-coordinate oracle before changing production tolerance behavior.


### Independent convex polygon overlap oracle — 2026-12-11

- [x] Add a test-only convex polygon clipping oracle independent of the production boolean library.
- [x] Compare a known triangular room overlap area (4.5 square units) with production coverage diagnostics.
- [x] Verify the overlap result is invariant under room ordering.
- [ ] Extend differential comparison to concave polygons, holes, containment without crossings and boundary-touch cases.
- [ ] Add deterministic seeded polygon-set fixtures and retain explicit failure minimization.
- [ ] Implement interactive room merge/split preview, validation and rollback.


### Polygon-set validation follow-up
- [x] Add convex oracle coverage for containment without edge crossings and zero-area edge adjacency.
- [ ] Extend independent differential fixtures to concave intersections, holes, nested islands and tolerance-sensitive contacts.
- [ ] Add deterministic seeded polygon-set metamorphic tests before enabling interactive room-boundary repair.


### Concave polygon-set verification
- [x] Add an independently derived orthogonal L-shape/rectangle overlap fixture (1.25 square units).
- [x] Check room ordering and ring-start rotation invariance for the concave fixture.
- [ ] Generalize the independent oracle to arbitrary simple concave rings and polygon holes.
- [ ] Add seeded deterministic polygon-set differential tests before interactive room merge/split editing.


### Independent courtyard-hole oracle — 2026-12-14

- [x] Add an analytically decomposed rectangular-annulus overlap fixture independent of production polygon booleans.
- [x] Verify that a room crossing the courtyard boundary overlaps only the annular material (2 square units).
- [x] Verify that an explicit island wholly inside the courtyard hole is accepted without positive-area overlap.
- [ ] Generalize independent differential coverage to non-rectangular holes, concave rings with holes and nested islands.
- [ ] Add deterministic seeded polygon-set comparisons before enabling interactive room-boundary repair.


- [x] Add an exact triangular courtyard-hole and nested-island coverage fixture with reversed-winding invariance.
- [ ] Extend independent differential coverage to arbitrary concave polygon-with-hole intersections, boundary contacts and seeded deterministic polygon sets.


- [x] Add an exact multi-region room fixture: one semantic room owns a courtyard region plus a disjoint annex, while an island inside the courtyard void is assigned separately; verify target and assigned union are 94 square units under region/room ordering permutations.
- [ ] Extend differential fixtures to non-orthogonal concave holes, translated coordinates and tolerance-sensitive contacts.


- [x] Keep ring-winding validation aligned with the documented input contract: outer rings counter-clockwise, holes clockwise. Test cyclic start-vertex invariance without presenting reversed winding as valid input.


### Triangular courtyard follow-up — 2026-12-17

- [x] Correct the nested triangular island to counter-clockwise winding.
- [x] Assert outer/island CCW and courtyard-hole CW signed-area contracts in the regression.
- [x] Add a 1e9 translated courtyard/island coverage case with unchanged 82.5-unit area.
- [ ] Run full final-head CI: install, audit, typecheck, Vitest and production build.
- [ ] Extend independent differential coverage to non-orthogonal concave holes and tolerance-sensitive contacts.


## Verification status — 2026-12-18

PR #330 final-head CI failed at TypeScript because the test-only signed-area helper required mutable arrays. A dependent correction updates the helper to accept readonly canonical rings. Dependency installation and audit passed on #330; typecheck failed, so unit tests and production build were skipped. Re-run all gates on the correction PR before considering this topology increment verified.


### Non-orthogonal courtyard clipping — 2026-12-19

- [x] Add an analytic triangular-hole/rectangular-room intersection regression (2 square units inside the void).
- [ ] Extend independent fixtures to oblique concave holes with multiple clipped components and tolerance-boundary contacts.
- [ ] Verify final-head CI before treating this differential case as accepted.


### Seeded partition coverage — 2026-12-20

- [x] Add twelve deterministic 3×3 room-order permutations with exact coverage assertions.
- [x] Repeat coverage at a 1e9 coordinate translation.
- [ ] Extend seeded differential tests to concave polygons, holes, nested islands and near-tolerance contacts.
- [ ] Verify this child branch's full CI before promoting the test increment.


## Room coverage follow-up — 2026-12-21

- [ ] Verify the concave L-shaped exact partition, notch-outside control and permutation regression on the final child-PR head.
- [ ] Extend independent coverage comparisons to concave regions with holes, depth-two islands and tolerance-sensitive contacts.
- [ ] Then continue joined-wall junction/collision validation and wall-shell non-local intersection checks.
