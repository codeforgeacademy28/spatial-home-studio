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
- [x] Wall baseline graph with proper-crossing and endpoint-on-baseline T-junction noding.
- [x] Bounded simple-face room-boundary candidates for supported planar graphs.
- [x] Initial two-sided wall offset panels with deterministic shared-node L/T/cross mitres.
- [x] Boolean union of offset panels into non-overlapping plan regions with preserved holes.
- [x] Vertical wall-side faces with actual hosted door/window voids and jamb/head/sill reveal surfaces.
- [x] Extrude unioned plan regions into closed prismatic shells with top/bottom caps and edge-incidence-two closure validation.
- [x] Subtract hosted door/window footprints from the volume per sill-to-head vertical interval, producing closed cells with real full-thickness voids.
- [x] Stitch vertical cells into one boundary face set, remove internal interface caps and validate edge-incidence-two closure.
- [x] Add single-cycle vertex-link validation to the post-opening boundary shell.
- [ ] Add broader adversarial fuzz/metamorphic geometry tests and independent review for post-opening shells.
- [x] Add swept-disc collision query against boolean-unioned joined-wall regions, including continuous path checks and hole clearance.
- [x] Integrate joined-wall collision with walkthrough movement, elevation bands and hosted door passage.
- [ ] Extend navigation collision to full 3D body capsules, stair edges/handrails and overhead solids.
- [x] Add a room-boundary coverage validator for explicit target floor domains, including gap, outside-area and overlap diagnostics, holes, multiple regions and nested islands represented as separate polygons.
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
- [ ] Add guided nested-boundary import/assignment UI for assigning multiple disjoint regions and holes to semantic rooms.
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
- [x] Add closed-form axial, cantilever point/UDL, simply-supported point/UDL, fixed-fixed UDL, column, local-axis and release regression fixtures; reject singular reduced stiffness and report reactions/member-end actions and equilibrium residuals.
- [x] Add a diagonally equilibrated floating-point inverse 1-norm condition diagnostic from all LU inverse columns and explicit warning metadata (diagnostic only; not a stability certificate).
- [x] Include condition-estimate context in structured singular/mechanism errors without returning a partial result.
- [ ] Independently compare identical models/results against Awatif or another reviewed reference solver and a wider accredited benchmark suite.
- [x] Add known-spectrum 2x2 condition-number tests (exact equilibrated values 3 and 19), plus malformed/singular matrix handling. Broader matrix-spectrum and large-system validation remains open.
- [ ] Add larger sparse-system support and browser worker/performance tests.
- [ ] Add second-order, buckling, dynamic, shell/plate, semi-rigid/spring, load-combination and local-code design capabilities with qualified engineering review.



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
- [ ] Add independently sourced reference-result fixtures with documented model assumptions, sign conventions, units and comparison tolerances.
- [ ] Run the full CI pipeline and browser/device download acceptance for the extended CSV schema.


## Structural reference benchmark verification update (2026-11-11)

- [x] Add independently sourced simply-supported and fixed-fixed uniform-load reference fixtures with documented assumptions, sign conventions, SI units and comparison tolerances; solver-level reactions/end actions are regression-tested.
- [ ] Compare identical portal-frame and multi-storey-frame inputs/results against a separately licensed, pinned reference solver.
- [ ] Run current CI and complete browser/device acceptance for structural authoring, analysis execution, diagnostics and result export.
- [ ] Obtain qualified structural-engineer review before any real-project structural use or compliance claim.


## Structural reference benchmark and solver-candidate follow-up (2026-11-11)

- [x] Add a simply supported midspan point-load fixture that checks reactions, actual centre-node displacement, adjacent member-end moments and global equilibrium.
- [x] Reassess solver candidates against upstream source, package, runtime, numerical backend and licence evidence; keep external candidates unintegrated pending reproducible mappings.
- [ ] Pin and validate an independent solver in an isolated CI reference harness.
- [ ] Add portal and multi-storey cross-solver benchmark manifests, tolerances and machine-readable diffs.
- [ ] Complete qualified structural-engineer review before any real-project use.


- [x] Reject positive-area overlap inside target and per-room multipolygon region collections before union-based coverage arithmetic; preserve adjacent partitions and islands inside parent holes.


## Interior member point-load reference increment (2026-11-12)

- [x] Add an independent cantilever interior member point-load oracle and compare displacement, rotation, support reactions, member-end action and equilibrium.
- [x] Reject non-finite or out-of-range oracle position ratios.
- [ ] Pin and validate a separate reference solver in an isolated CI harness.
- [ ] Extend cross-solver parity to rotated members, multiple members and portal/multi-storey frames.


## Finite-height joined wall-solid collision (2026-11-13)

- [x] Build a reusable collision snapshot from opening-aware vertical wall-volume bands.
- [x] Validate region-to-solid correspondence, layer elevations, volume accounting and the stitched external shell before collision queries.
- [x] Add exact vertical-overlap parameter clipping for a translating finite-height vertical cylinder.
- [x] Reuse joined-region swept-disc collision for L/T/cross junctions, courtyard holes and hosted opening voids.
- [x] Add regression tests for tunnelling, vertical filtering, doors, windows, jamb clearance, courtyard clearance, malformed topology and determinism.
- [ ] Wire the validated 3D wall-solid query into the first-person controller and invalidate/rebuild its snapshot on canonical model changes.
- [ ] Add rounded capsule end-cap collision and explicit floor/slab/ceiling, stair-edge, handrail and overhead-solid queries.
- [ ] Complete browser/device walkthrough acceptance and large-model performance profiling.


## Walkthrough finite-height controller integration (2026-11-13)

- [x] Build and cache the validated stitched wall-solid model per immutable building snapshot/storey.
- [x] Use the active editable building snapshot for walkthrough room resolution, spawn selection and collision.
- [x] Test continuous finite-height cylinder sweeps against every storey with walls, including adjacent-storey wall bands during stair traversal.
- [x] Add regression coverage for raised door sills, vertical sweeps, cross-storey wall collision and immutable-snapshot cache invalidation.
- [ ] Add rounded capsule end-caps, slab/floor/ceiling, stair-edge, handrail and overhead-solid collision.
- [ ] Complete desktop/mobile browser acceptance and large-model collision-cache performance profiling.


## Parametric storey slab foundation (2026-11-13)

- [x] Make storey floor-slab thickness an explicit optional metre parameter with a backward-compatible 0.18 m display default.
- [x] Drive the existing 3D slab extrusion from the active storey parameter while retaining floor-region islands, holes and stair voids.
- [x] Validate persistence and positive thickness; preserve the value through storey duplication and undo/redo.
- [ ] Introduce independent slab objects with per-region elevation/thickness, edge conditions, openings and material/finish assemblies.
- [ ] Add deterministic slab solid topology, collision, quantity and structural load-transfer models.
- [ ] Add roof/ceiling authoring and qualified structural/waterproofing/code validation using applicable sourced standards.


## Parametric single-plane roof authoring (2026-11-13)

- [x] Add storey-relative single-plane roof objects with explicit polygon regions/holes, rise gradients, normal thickness, positive-area overlap rejection, persistence, immutable history and 3D rendering.
- [ ] Add plan-pointer roof-footprint editing, gable/hip/multi-plane assemblies, ridges/valleys, roof openings, fascia/soffit and ceiling/finish assemblies.
- [ ] Add roof drainage/gutter geometry, deterministic roof quantities, collision and structural load-transfer models; validate wind/snow/waterproofing and local requirements only through sourced standards and qualified review.


## Structural member-action equilibrium verification (2026-11-13)

- [x] Add local per-member force and moment free-body residuals from recovered end actions plus the consistent equivalent nodal load vector.
- [x] Include member residual maxima in the analysis-level equilibrium gate and deterministic audit CSV.
- [x] Cover analytical beam/bar, member-load, release and local-axis fixtures with member-action balance assertions.
- [ ] Add an independently executed, artifact-hash-verified reference solver and compare reactions/member actions on rotated and multi-member models.
- [ ] Validate exact support/release/DOF/load mapping before enabling any external engine.
- [ ] Complete browser/device acceptance and qualified professional review.


## Horizontal floor-slab collision (2026-11-14)

- [x] Derive slab regions from explicit floor boundaries or the deterministic wall-envelope fallback; treat a zero-area single/collinear wall envelope as no slab.
- [x] Validate and boolean-union adjacent regions; reject positive-area overlap; preserve courtyard holes and disconnected regions.
- [x] Subtract destination-storey stairwell rectangles only when fully contained and non-overlapping.
- [x] Validate closed horizontal slab prisms and continuous finite-height cylinder collision with strict top/underside contact.
- [x] Check slab collision across all storeys and invalidate cached geometry when the immutable building snapshot changes.
- [ ] Add sloped roof/ceiling, stair tread/landing, handrail, overhead-solid and rounded capsule end-cap collision.
- [ ] Complete desktop/mobile browser acceptance and large-model profiling.
- [ ] Add independent slab quantities, structural load transfer, edge/support conditions and qualified engineering review.


## Structural solver coordinate-mapping follow-up (2026-11-14)

- [x] Verify a plan-diagonal axial member at 45°, 90° and 135° against the independent axial-bar closed form, including global displacement/reaction mapping and local member actions.
- [ ] Add rotated distributed-load, combined axial/bending, rolled-axis and multi-member frame reference cases.
- [ ] Resolve immutable source and artifact provenance for an independent CI solver; do not treat an unattested package checksum as provenance.
- [ ] Implement and validate a bounded adapter only after exact DOF, release, support, load and result mappings are proven.


## Sloped roof solid collision (2026-11-15)

- [x] Validate roof regions/holes and reject positive-area overlap between disconnected regions.
- [x] Triangulate polygon-with-holes footprints with existing Three.js r179 ShapeUtils/Earcut and verify triangle-area conservation.
- [x] Extrude triangles along the exact roof normal and configured normal thickness into convex triangular prisms.
- [x] Test the continuously swept finite-height vertical cylinder against every prism with deterministic GJK support mapping; use AABBs only as a conservative broad phase.
- [x] Cache roof collision models by immutable building snapshot and fail closed on invalid roof geometry.
- [x] Apply the geometric contact margin once and use a smaller scale-aware GJK tolerance in a local frame; regression-test exact contact, measurable penetration and large plan translation.
- [x] Render roof solids translucently during walkthrough.
- [ ] Extend collision to ceilings, gable/hip/multi-plane roofs, roof openings, stair treads/risers, landings, handrails and rounded capsule end-caps.
- [ ] Complete browser/device acceptance and large-model profiling; validate against independent geometric reference fixtures.
- No new dependency. Three.js ShapeUtils is part of the existing MIT-licensed dependency. No structural, drainage, wind/snow, waterproofing or building-code compliance is inferred.


## Stair tread, landing and flight-guard collision (2026-11-15)

- [x] Build deterministic oriented tread/riser and landing boxes from canonical stair parameters.
- [x] Build exact analytic finite-cylinder support shapes for flight handrails and posts.
- [x] Share dimensions and exact clipped rail/post segment descriptors between renderer and collision builder; cache by immutable building snapshot.
- [x] Sweep the finite-height walkthrough cylinder continuously against all stair solids; preserve the analytic active-stair path by treating its treads/risers/landings as support surfaces while keeping guards blocking.
- [x] Add regressions for collision/contact, vertical tunnelling, active flight traversal, lateral rail escape and malformed geometry.
- [ ] Add perimeter guards around intermediate/end landings and close unguarded stairwell edges.
- [ ] Replace rectangular stair opening with exact polygonal openings; add ceilings/overhead solids and rounded capsule end-caps.
- [ ] Complete browser/device walkthrough acceptance and independent geometric reference checks.
- No new dependency. This is geometric collision only, not stair/guard, fire-egress, accessibility or building-code compliance.


## Shared stair landing perimeter guards (2026-11-15)

- [x] Add deterministic landing-perimeter guard rails/posts; clip end-landing openings through floor-side footprints and intermediate openings only where flight corridors cross the perimeter.
- [ ] Validate landing guard geometry against applicable jurisdictional requirements and close any remaining stairwell-edge voids.
- [ ] Replace rectangular stair opening with exact polygonal openings; add ceilings/overhead solids and rounded capsule end-caps.
- [ ] Complete browser/device walkthrough acceptance and independent geometric reference checks.


## Exact polygonal stairwell openings (2026-11-15)

- [x] Derive oriented flight-corridor polygons from canonical stair flights and rail-centreline offsets.
- [x] Union lower, intermediate and upper landing footprints with the flight corridors before subtracting the destination-storey slab.
- [x] Keep the legacy rectangular bounds as a validation envelope; do not cut unused bounding-box corners.
- [x] Validate footprint-envelope containment, destination-floor containment and non-overlap between separate stair openings.
- [x] Add a diagonal-flight regression verifying the actual opening remains clear while adjacent slab material inside the old bounds stays blocking.
- [ ] Add user-authored polygonal void editing and corresponding command/history/persistence support.
- [ ] Add ceiling/headroom solids, rounded capsule end-caps and browser/device acceptance.
- No new dependency; existing `polyclip-ts` boolean operations are reused. This is geometric clearance only, not stair/headroom/egress/accessibility or code compliance.


## Structural solver adapter contract v1 (2026-11-15)

- [x] Define a versioned, engine-neutral SI input contract with stable node/member ordering, global coordinate convention and six-DOF order.
- [x] Preserve beam/column topology, per-end rigid/pinned types, rotational release flags, local-axis roll, material/section values and source provenance.
- [x] Map nodal forces/moments, member point forces and full/partial linearly varying member loads with source IDs, load cases, authored factors and scaled SI components.
- [x] Reject foundations and semi-rigid joints rather than silently omitting or approximating unsupported behaviour.
- [x] Add a candidate capability gate and strict stable-ID result mapper with provenance, SI, local axes, released-end actions, residual and free-DOF checks.
- [x] Recompute per-member and aggregate equilibrium flags from returned residuals and explicit SI tolerances; mapped results remain experimental/non-certified.
- [ ] Implement a real candidate adapter only after exact artifact/source provenance and lossless candidate-specific DOF/release/load/result mappings are proven.
- [ ] Execute independent closed-form plus second-engine parity for axial, beam, released, rotated and portal/multi-storey cases.
- [ ] Add a committed dependency lockfile and pinned CI installation in a separately generated/audited dependency update.
- [ ] Complete browser worker/device acceptance and qualified structural-engineer review.


## Parametric ceilings and overhead collision (2026-11-16)

- [x] Add canonical storey-relative horizontal ceilings with explicit polygon regions/holes, soffit elevation and positive upward thickness.
- [x] Add immutable commands/history, persistence validation, storey duplication and deletion guards.
- [x] Add deterministic ceiling prism generation and continuous finite-height walkthrough collision on all storeys, reusing existing roof triangulation/GJK.
- [x] Add 3D rendering and inspector controls.
- [ ] Add arbitrary editable ceiling openings, service penetrations, suspended grids, bulkheads and finish assemblies.
- [ ] Add non-planar/multi-plane overhead solids, rounded capsule end-caps and complete browser/device acceptance.
- [ ] Validate statutory headroom, fire, acoustic, thermal and structural support requirements through sourced standards and qualified review.


## PyNiteFEA 3.2.1 input mapping (2026-11-16)

- [x] Add deterministic engine-specific PyNite 3.2.1 model-plan serializer pinned to immutable source revision and MIT licence metadata.
- [x] Map SI material/section properties, six support DOFs, rotational releases, global nodal/member loads, physical load distances, load-combination factors and geometry-corrected local-axis roll.
- [x] Add focused regression tests for horizontal, diagonal, vertical and near-vertical axes; unit/load/release mapping; deterministic output.
- [ ] Build and execute a separate Python worker from the immutable PyNite source commit with a complete hash-pinned toolchain/dependency environment.
- [ ] Verify PyNite result signs, node reactions/displacements, local member end actions and canonical axes; independently recompute global/member residuals.
- [ ] Cross-validate closed-form beam/bar and portal/multi-storey frame cases; establish defensible conditioning semantics.
- [ ] Keep PyNite CI-only; browser/WASM integration and qualified engineering review remain outstanding.


## Parametric ceiling service openings (2026-11-17)

- [x] Add stable-ID rectangular ceiling openings with centre, width, depth and plan rotation.
- [x] Share one canonical boolean material builder between ceiling rendering and collision; validate topology, containment and non-overlap.
- [x] Integrate immutable command history, persistence, inspector controls and nested ID remapping during storey duplication.
- [ ] Add arbitrary polygonal/pointer-drawn openings and coordination with ducts, pipes, sleeves and fire-stopping.
- [ ] Reassess the maintenance status of the existing polyclip-ts dependency before expanding to more complex CAD topology.
- [ ] Complete browser/device acceptance and qualified services/fire/code review.


## PyNite serializer hardening follow-up (2026-11-18)

- [x] Validate duplicate/missing IDs, isolated nodes, member endpoints, material/section values, support references/masks, load targets, load-case selection/factors and member-load intervals at the public serializer boundary.
- [x] Require exact canonical unit keys and six-DOF order; reject malformed runtime containers and incomplete release records.
- [x] Convert canonical mass density kg/m³ to PyNite weight density N/m³ using 9.80665 m/s².
- [x] Map 3D pinned ends to rx/ry/rz releases; preserve explicit partial releases on rigid ends; reject semi-rigid/unknown connections.
- [ ] Obtain successful CI execution of typecheck, unit tests and production build; prior Actions attempts failed before runner assignment.
- [ ] Build/execute the pinned-source PyNite worker and compare reactions/member actions/residuals with independent fixtures.


## Parametric door leaf follow-up (2026-11-18)

- [x] Add optional hosted door-leaf pose: hinge side, signed swing direction, open angle and thickness.
- [x] Share deterministic oriented-box geometry across plan, 3D rendering and continuous walkthrough collision.
- [x] Add immutable nested edit cloning, validation, local persistence and legacy-opening compatibility.
- [ ] Add door frames, jambs, stops, thresholds, hinges/hardware, latching and frame clearances.
- [ ] Add pointer-based hinge placement, handing previews and door-swing arcs in plan.
- [ ] Add window frames, glazing, mullions, opening operation and collision policy.
- [ ] Add door/window schedules, quantity integration and manufacturer-backed component catalogues.
- [ ] Fire/smoke/acoustic ratings and jurisdiction-specific egress/door compliance require sourced standards and qualified review; no compliance is claimed by the geometric leaf model.


## Parametric fixed window assembly (2026-11-18)

- [x] Add optional fixed-frame/glazing dimensions to hosted windows while preserving legacy projects.
- [x] Derive four frame members, central glazing panel and oriented plan footprint from one deterministic domain helper.
- [x] Render identical assembly dimensions in 2D plan and 3D wall coordinates; expose frame/glazing inspector fields.
- [x] Create conservative defaults for newly authored windows; validate clear aperture, host-wall depth and glazing thickness.
- [x] Preserve nested door/window metadata through immutable history, inverse commands and local persistence.
- [ ] Add operable sash states, mullions/transoms, multiple panels, hardware and collision semantics for open windows.
- [ ] Add manufacturer-backed profiles, glazing build-ups, thermal/acoustic/impact properties and verified product provenance.
- [ ] Extend schedules and quantities with frame/glazing specifications.
- Walkthrough continues to treat the entire window opening as opaque wall material. No safety, thermal, acoustic, impact or code compliance is inferred.


## Joined-wall collision region-set hardening (2026-11-19)

- [x] Validate every wall-region collection before publishing a finite-height collision snapshot.
- [x] Reject positive-area overlap between distinct region solids rather than allowing a union to conceal duplicate material.
- [x] Preserve valid edge-sharing adjacency and disconnected islands occupying explicit parent holes.
- [x] Keep the polygon union at snapshot-build time rather than repeating it during per-frame movement queries.
- [x] Add regression tests for overlap, adjacency, nested island, duplicate IDs, area mismatch and malformed collision-volume input.
- [ ] Add deterministic randomized/metamorphic fixtures for acute L/T/cross joins, narrow gaps, nearly coincident edges and courtyard clearances.
- [ ] Add a rounded-capsule controller model and independently validate its swept 3D distance against joined wall solids.
- [ ] Complete browser/device walkthrough acceptance after CI can execute on the final stacked head.


## PyNite provenance and source-pin refresh (2026-11-19)

- [x] Preserve original analysis selection kind/ID, source member kind, authored roll, end connection IDs/types/releases and material/section provenance.
- [x] Reject duplicate source connection IDs across member ends.
- [x] Refresh the immutable PyNite 3.2.1 source pin to 88787712a4b0ff2269d266dbef75612e7f8802a9 after reviewing nine commits; confirm adapter API/formulation files are unchanged.
- [x] Align with refreshed 3.2.1 uv.lock and byte-identical pyproject; document separate lock/source checkout for Python 3.11 worker.
- [ ] Derive a minimal worker lock and pin uv; no worker installation or execution has run.
- [ ] Execute the 35 focused serializer tests, full typecheck/test/audit/build on a functioning runner.
- [ ] Implement and numerically validate the pinned-source PyNite worker against analytical references.


## Planar geometry numerical conditioning follow-up (2026-11-20)

- [x] Make ring area translation-stable by subtracting a local origin before shoelace accumulation.
- [x] Localize complete joined-wall and room-coverage polygon sets before boolean operations while preserving canonical world coordinates.
- [x] Add large-coordinate regression cases for room partitions, room overlap, joined-wall overlap and swept boundary distance.
- [x] Add acute/near-parallel wall-offset angle-sweep fixtures with bounded miter reach, large-origin translation and input-order invariance.
- [x] Add 16 seeded sub-millimetre gap fixtures at local and 1,000,000,000-unit translated coordinates; assert collision attribution and region-order invariance.
- [ ] Add representative georeferenced DWG/DXF/PDF calibration fixtures and compare boolean/area results against an independent robust geometry oracle.
- [ ] Add more deterministic acute-junction and nearly coincident-edge stress suites; document supported coordinate extents and tolerance scaling.
- [ ] Execute final-head CI and browser/device walkthrough acceptance when a functioning runner is available.


## PyNite support/material provenance (2026-11-20)

- [x] Preserve canonical support ID and semantic kind beside the explicit six-DOF restraint mask.
- [x] Preserve optional compressive/tensile material strengths as provenance-only metadata; map only the supported optional yield strength.
- [x] Verify support input-order permutation produces identical plans and semantic labels never rewrite restraint masks.
- [ ] Execute the 37 focused serializer cases and full typecheck/test/audit/build on a functioning runner.
- [ ] Implement and numerically validate the pinned-source PyNite worker against independent axial/beam/frame oracles.


## Rounded capsule collision foundation (2026-11-20)

- [x] Add an isolated support-mapped vertical capsule GJK primitive with spherical end caps and focused regression fixtures.
- [ ] Integrate capsule semantics consistently into the walkthrough controller, wall-region collision, stair/roof/floor/ceiling queries and spawn validation.
- [ ] Execute focused/full tests, typecheck, dependency audit and production build.
- [ ] Complete browser/device acceptance only after every collision subsystem uses the same capsule profile.


## Rounded-capsule walkthrough integration (2026-11-20)

- [x] Activate one vertical capsule profile for position checks, spawn selection and movement substeps.
- [x] Use exact capsule GJK against stair, roof and ceiling convex solids.
- [x] Replace wall/slab enclosing-cylinder projections with tolerance-bounded varying-radius capsule sweeps, preserving hosted openings, courtyards and stairwell holes.
- [x] Add upper-cap clearance, central-body collision, continuous sweep, door/jamb and slab-hole regression cases.
- [ ] Execute focused/full Vitest, typecheck, dependency audit and production build on a functioning runner.
- [ ] Complete browser/device walkthrough acceptance on desktop and mobile, including stairs, hosted openings, courtyard edges and low ceilings.
