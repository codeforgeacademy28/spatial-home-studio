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
- [x] Add user-controlled local-axis roll and per-axis member-end releases (canonical member roll and explicit per-end rotational release flags are persisted and mapped into the deterministic frame input and PyNite plan).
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


## Structural member-action equilibrium verification (2026-11-13)

- [x] Add local per-member force and moment free-body residuals from recovered end actions plus the consistent equivalent nodal load vector.
- [x] Include member residual maxima in the analysis-level equilibrium gate and deterministic audit CSV.
- [x] Cover existing analytical beam/bar, member-load, release and local-axis fixtures with member-action balance assertions.
- [ ] Add an independently executed, artifact-hash-verified reference solver and compare reactions/member actions on rotated and multi-member models.
- [ ] Validate the adapter's exact support/release/DOF/load mapping before any external engine is enabled.
- [ ] Complete browser/device acceptance and qualified professional review.


## Structural solver coordinate-mapping follow-up (2026-11-14)

- [x] Verify a plan-diagonal axial member at 45°, 90° and 135° against the independent axial-bar closed form, including global displacement/reaction mapping and local member actions.
- [ ] Add rotated distributed-load, combined axial/bending, rolled-axis and multi-member frame reference cases.
- [ ] Resolve immutable source and artifact provenance for an independent CI solver; do not treat an un-attested package checksum as provenance.
- [ ] Implement and validate a bounded adapter only after exact DOF, release, support, load and result mappings are proven.



## Structural solver adapter contract v1 (2026-11-15)

- [x] Define a versioned engine-neutral SI adapter input for global XYZ nodes, six DOFs, beam/column topology, per-end connections and rx/ry/rz releases, supports, material/section properties and source-aware scaled loads.
- [x] Add explicit candidate capability checks for every supported load/release/DOF/axis/result feature; reject incompatible candidates before execution.
- [x] Add strict stable-ID result mapping, exact SI checks, canonical rolled-axis validation, released-end action checks, provenance/source/artifact hash requirements and free-DOF/equilibrium gate recomputation.
- [x] Wrap external adapter failures deterministically without synthesizing results or changing the non-certified status.
- [ ] Select and pin a real candidate only after immutable artifact provenance and complete model-contract parity are demonstrated. Awatif currently lacks direct mapping for member loads, torsional rx releases and this project's local roll; PyNiteFEA 3.2.1 has no PyPI provenance attestation and is Python-only.
- [ ] Generate and audit a committed lockfile; the inspected branch currently has no npm/pnpm/yarn/Bun lockfile and CI uses `npm install`.
- [ ] Run independent cross-solver axial, cantilever, simply-supported, release, rotated-axis, portal-frame and multi-storey comparisons, then browser worker/device acceptance and professional review.



### Next independent reference-engine milestone — PyNiteFEA 3.2.1

- [x] Verify immutable source tag commit `cfd2cd75f4c8d7141f5cdff250d1362e67668393`, MIT license, Python >=3.11 and the exact support/release/load/roll/linear-analysis API at that commit.
- [ ] Build only from that immutable source commit in CI; pin Python, build tooling, NumPy, SciPy, Matplotlib, PrettyTable and all transitive dependencies. Do not use the PyPI 3.2.1 artifact as an oracle while it has no provenance attestation.
- [ ] Add a separate Python reference harness and map SI units, all six supports, rx/ry/rz releases, local roll, nodal/member loads and result signs.
- [ ] Validate PyNite's different vertical-member local-axis fallback and member-end sign conventions against canonical closed-form fixtures before comparing multi-member frames.


## Independent solver adapter follow-up (2026-11-16)

- [x] Implement a deterministic PyNiteFEA 3.2.1 model-plan serializer against immutable source revision `cfd2cd75f4c8d7141f5cdff250d1362e67668393`.
- [x] Map SI materials/sections, support DOFs, exact rotational releases, global load components, member load distances, combination factors and geometry-corrected local-axis roll.
- [ ] Build a separately pinned Python environment and execute the model plan in CI from the immutable upstream source.
- [ ] Recover results and independently check reaction, member-action and global equilibrium without trusting solver pass flags.
- [ ] Establish condition-estimate semantics and compare axial, beam, rotated-member, release, portal and multi-storey fixtures.
- [ ] Keep PyNite CI-only; evaluate a separate reproducible browser/WASM engine only after full input/result contract parity is demonstrated.


## PyNite adapter preflight follow-up (2026-11-17)

- [x] Harden the serializer against malformed direct contract callers: IDs/references, finite coordinates/properties, support masks, load-case/factor consistency and member-load ranges.
- [x] Add negative-path regression coverage without adding an unverified external dependency.
- [ ] Restore a functioning CI runner and execute the serializer tests, typecheck and production build.
- [ ] Implement an isolated PyNite worker built from the immutable source commit with a hash-pinned Python environment.
- [ ] Compare actual node displacements, support reactions and member-end actions against independent analytical references and the existing TypeScript solver.

- [x] Resolve PyNite rho unit semantics from pinned FEModel3D/Member3D source and convert canonical mass density to SI weight density explicitly.


### PyNite adapter provenance envelope (2026-11-19)

- [x] Retain source analysis selection kind/ID, member kind, authored local roll, both source connection IDs/types/release flags, and material/section provenance in the deterministic worker plan.
- [x] Reject duplicate source connection IDs at the public serializer boundary.
- [ ] Execute the 35 focused serializer tests and full repository checks when GitHub Actions assigns a runner.
- [ ] Build and numerically validate the separate PyNite worker; this TypeScript plan still does not execute the external engine.


### PyNite worker dependency-lock preparation (2026-11-19)

- [x] Identify and reject the stale uv.lock bundled with pinned PyNite source commit cfd2cd7 (its project entry says 3.2.0 while pyproject says 3.2.1).
- [x] Identify refreshed uv.lock at upstream commit 88787712a4b0ff2269d266dbef75612e7f8802a9; verify its pyproject blob is identical to the pinned source commit and its lock records PyNiteFEA 3.2.1.
- [ ] Derive a minimal Python 3.11 worker lock from the refreshed source lock, pin uv, and verify a clean install.
- [ ] Execute the PyNite worker and analytical/reference comparisons only after the dependency environment is reproducible.


### PyNite source pin refresh (2026-11-19)

- [x] Review nine upstream commits and refresh the model-plan source revision to 88787712a4b0ff2269d266dbef75612e7f8802a9; the API/formulation files used by the adapter are unchanged.
- [x] Use the refreshed uv.lock/pyproject source pair as the candidate for a separately pinned Python 3.11 worker environment.
- [ ] Derive a minimal lock, pin uv, execute the worker and validate analytical/reference parity.


### Structural solver execution milestone (2026-11-20)

- [x] Add isolated pinned-source PyNite 3.2.1 JSON-lines worker for first-order linear frame analysis.
- [x] Add a typed request/response protocol and provenance/topology/finite-result guards.
- [x] Add worker CI using the immutable upstream source revision and pinned Python runtime packages.
- [x] Add real-engine cantilever point-load, axial-bar extension and uniform distributed-load closed-form parity tests.
- [ ] Obtain successful worker CI execution and record the tested commit/runtime manifest.
- [ ] Add broader independent axial, distributed-load, release, local-axis and frame benchmark fixtures before solver selection is approved.
- [ ] Integrate through a secured backend with job isolation, resource/time limits, artifact retention and auditable result provenance; do not run Python inside the browser.
- [ ] Implement member design/capacity and local building-code checks as separate validated modules with professional review.


## PyNite worker boundary hardening — 2026-11-20

- [x] Prevent support-mask overwrite by requiring one combined support mask per node.
- [x] Verify member rotational releases against explicit connection provenance and reject unsupported translational releases.
- [x] Reject ambiguous JSON objects and non-standard numeric constants before model construction.
- [ ] Run worker and application CI on a functioning runner, then review actual benchmark results.
- [ ] Expand independent frame benchmarks to pinned/partial releases, rolled/local axes, torsion, inclined members, multi-member equilibrium and near-mechanism stability.

- [x] Revalidate the serialized member rotation against endpoint geometry and authored local-axis roll before passing it to PyNite.
- [ ] Add real-engine rotated-section benchmarks comparing orthogonal bending stiffness and local/global end-action transformations.

- [x] Author a real-engine 90° rolled-cantilever inertia-swap benchmark; execute and independently review it when CI runner startup is restored.

- [x] Add real-engine interior member point-load and cantilever torsion closed-form benchmark cases.
- [ ] Execute and independently compare these benchmarks against a second solver/reference implementation.

- [ ] Execute the pinned PyNite real-engine suite on an available GitHub Actions runner, including the new inclined-member axial benchmark; inspect numerical outputs before treating the adapter as verified.
- [ ] Add independent multi-member frame, partial-release, support-equilibrium and second-solver comparison benchmarks after runner execution is restored.

### PyNite multi-member verification follow-up (2026-11-20)

- [x] Author a two-member axial-chain benchmark with an intermediate node, cumulative closed-form displacements, root reaction and member-result identity checks.
- [ ] Execute the multi-member benchmark and full pinned worker suite on GitHub Actions.
- [ ] Add multi-member bending-frame oracles, joint equilibrium, arbitrary partial-release cases, and 3D frame benchmarks before claiming general frame validation.


### Independent multi-member frame validation (2026-11-20)

- [x] Implement a separate small 2D Euler-Bernoulli frame stiffness assembly/solve in the Python test suite as a reference oracle (not a call into PyNite).
- [x] Add portal-frame and two-storey/one-bay frame displacement and support-reaction comparisons against the independent oracle.
- [x] Add partial beam-end rotational release zero-moment regression.
- [x] Add local member-end force/torsion balance checks and an unrestrained-frame fail-closed case.
- [ ] Run all real-engine fixtures against the exact pinned PyNite commit and record successful job logs and runtime identity.
- [ ] Expand to 3D skew frames, multi-bay/multi-storey frames, load-on-member combinations, release permutations, and mesh/refinement convergence checks.
- [ ] Perform independent second-solver comparison for identical canonical models and reconcile formulation/sign/unit differences.
- [ ] Obtain qualified structural-engineer review; solver regression is not code compliance or structural design certification.


### Structural solver release gate — professional verification

- [x] Add a structural-engineering review checklist at `docs/PYNITE_STRUCTURAL_ENGINEERING_REVIEW.md`.
- [ ] Run the full pinned worker suite and resolve every numerical discrepancy.
- [ ] Compare identical canonical models with a second independently maintained solver and retain reproducible provenance/results.
- [ ] Obtain qualified structural-engineer review and documented limited-scope sign-off before any real-project use.


- [x] Strengthen the portal-frame member free-body oracle to verify all three local force sums and all three local moment balances, including the end-force lever arm, for nodal-load-only members. Execution remains blocked by runner allocation.


### Extended solver verification matrix (2026-11-20)

- [x] Add 3D skew-member axial displacement/reaction analytical regression.
- [x] Add start/end/both-end rotational release permutation coverage for planar portal frames.
- [x] Add 1/2/4/8 element uniform-load mesh-refinement comparison against closed-form cantilever displacement.
- [x] Add isolated OpenSeesPy 3.8.0.0 CI parity job for the one-bay portal frame.
- [x] Document cross-solver package provenance and licensing boundaries in `docs/PYNITE_CROSS_SOLVER_LICENSE_DECISION.md`.
- [ ] Run the CI jobs successfully and retain test logs, environment identity and numerical comparison outputs.
- [ ] Expand parity to multi-storey, distributed/member loads, release variants, and full 3D skew frame bending/torsion.
- [ ] Resolve OpenSeesPy commercial licensing before considering any use beyond internal QA; obtain qualified engineer review.


### Verification blocker update (2026-11-20)

- Latest PyNite workflow #140 (including the OpenSeesPy parity job) and CI #2228 did not execute workflow steps. The repository owner believes the monthly GitHub Actions quota is exhausted; defer further runs until the next quota period. Authored numerical tests remain unverified until they execute and their outputs are reviewed.


### OpenSeesPy cross-engine parity expansion (2026-11-20)

- [x] Generalize the CI-only OpenSeesPy comparison runner and guarantee solver state cleanup on all exits.
- [x] Add a two-storey portal-frame comparison in addition to the one-bay portal fixture.
- [ ] Add matched member point/distributed load and partial-release cases to the cross-engine matrix.
- [ ] Add full 3D bending/torsion parity with explicit axis, sign and formulation reconciliation.
- [ ] After monthly GitHub Actions quota resets, execute all pinned-worker and application CI jobs and retain the complete logs and numerical outputs.
- [ ] Complete qualified structural-engineer review; analytical/cross-solver tests are not code compliance or construction approval.

**Quota handling:** Monthly Actions quota exhaustion is the repository owner's current explanation for the runner blockage. Avoid further retries until the next quota period; keep all numerical checks explicitly pending.


## Complete-platform workstream status audit (2026-11-20)

This status is intentionally granular: a workstream is not complete merely because a schema, prototype, or test fixture exists. Checkboxes above are marked complete only where implementation evidence is present in this branch; execution-dependent verification remains open.

| Workstream | Status | Remaining release gates |
|---|---|---|
| A. 3D member-end releases and local axes | **Partially implemented** | Explicit local roll, per-end rotational releases and calculated local-axis triad in the inspector are implemented; legacy migration coverage, complete release-combination verification and engineering review remain. |
| B. Structural solver and verification | **Prototype/worker implemented; not verified** | Pinned PyNite worker and model plan exist; execute after Actions quota resets, review numerical results, extend full 3D bending/torsion and member-load parity, secure backend execution, and obtain qualified review. Not production-approved. |
| C. Roof, ceiling, finishes and MEP | **Not complete** | Canonical parametric domains, connectivity, validation, editor workflows and coordinated quantities remain to be implemented. |
| D. Construction quantities and BOQ | **Partially implemented** | Wall, room, structural-prism and opening schedules exist; unioned-solid quantities, finish/layer/waste/lintel/reinforcement rules, authoritative BOQ assumptions and review/export workflows remain. |
| E. IFC/CAD exchange | **Partially implemented** | Metric DXF subset import/export exists; IFC4 adapters, broader CAD interoperability, semantic round trips and receiving-application validation remain. |
| F. Manufacturer catalogues/shared libraries | **Not complete** | Reviewed manufacturer-backed records, immutable releases, project pinning, shared permissions, audit and conflict-safe versioning remain. |
| G. Storey lifecycle and coordinated propagation | **Partially implemented** | Architectural duplication, structural propagation and selected bulk reassignment exist; structural topology duplication, preview-first UI, stair policy and MEP/finish propagation remain. |
| H. Browser/device acceptance | **Not complete** | Automated browser E2E and recorded desktop/mobile/tablet acceptance remain. Actions verification is deferred until quota resets. |

**Quota policy:** do not spend additional GitHub Actions runs during the current exhausted monthly quota. After reset, run the pinned worker, OpenSeesPy parity and full application checks; record exact commit, runtime, logs and numerical residuals. Do not convert authored tests into completed verification checkboxes before then.


### Production solver integration — backend service increment (2026-11-20)

- [x] Expose deterministic member local-axis calculation and display the computed right-handed X/Y/Z triad in the structural inspector when both endpoint nodes are connected.
- [x] Add geometry tests for horizontal, inclined and near-vertical local axes, orthogonality and zero-length rejection.

- [x] Add an authenticated, bounded Node.js job-service API scaffold for server-to-server submission, job status and cancellation.
- [x] Require an immutable OCI worker image digest; invoke Docker without a shell and apply network isolation, read-only root, non-root identity, dropped capabilities, no-new-privileges, memory/CPU/PID limits and execution timeout.
- [x] Record request SHA-256 and pinned solver/source revision in completed result provenance; reject worker responses that overstate benchmark or design-code verification.
- [x] Add Node built-in unit tests for authentication, provenance, unpinned solver rejection, fail-closed result flags and cancellation.
- [x] Add service unit-test cases for oversized bodies, malformed JSON, execution timeout and queue backpressure (authored; not executed).
- [ ] Execute service tests and validate timeout/cancellation/resource controls against the actual container runtime.
- [ ] Build and attest the immutable worker OCI image, add durable job/result storage, tenant authorization, rate limiting, audit/monitoring and recovery.
- [ ] Connect the application structural-analysis workflow through a trusted backend client and validate results with the existing TypeScript protocol parser.
- [ ] Complete threat modelling, penetration testing and deployment review before production exposure.

The current service is an integration scaffold only: its job queue/results are in-memory, no worker image has been built/attested, and no frontend connection exists. Do not expose it directly to the public internet or put its bearer token in browser code.


## User-defined workstreams B–E — explicit completion audit (2026-11-20)

This section uses the user's exact B–E definitions. It supersedes any ambiguity caused by the earlier A–H grouping. “Authored” means code/tests exist; it does not mean they ran or passed.

### B. Structural solver validation

- [x] Cantilever point-load, axial-bar, uniform distributed-load, interior point-load, torsion, rolled-section orientation, inclined-member and two-member axial-chain benchmark fixtures are authored.
- [x] Multi-member bending-frame reference fixtures, one-bay portal and two-storey frame comparisons, partial rotational-release checks, member-end force/moment equilibrium checks, and unstable-frame fail-closed fixture are authored.
- [x] A separate 2D Euler-Bernoulli stiffness oracle and CI-only OpenSeesPy one-bay/two-storey comparisons are present.
- [ ] Execute all real-engine benchmarks and record outputs against the exact pinned runtime; GitHub Actions quota deferral remains in effect.
- [x] Add a portal-frame sway-mechanism fixture (pinned bases with both beam-end flexural releases) that must fail closed.
- [ ] Add matched OpenSeesPy member point/distributed load and release parity, broader near-mechanism/ill-conditioning coverage beyond the new sway-mechanism fixture, and full 3D bending/torsion parity.
- [ ] Obtain qualified structural-engineer review and documented sign-off.

### C. Production solver integration

- [x] Add authenticated backend job API scaffold with submission, status, cancellation, bounded queue/concurrency/body size, timeout and immutable input/solver provenance.
- [x] Add isolated container execution policy requiring an immutable image digest and applying network/read-only/non-root/capability/resource limits.
- [x] Add service tests and wire them into the pinned worker workflow (execution pending quota).
- [ ] Build and attest the worker OCI image and test actual Docker/container runtime resource enforcement, timeout and cancellation.
- [ ] Replace in-memory job/result state with durable storage and retention/deletion controls.
- [ ] Add end-user/tenant authorization, per-tenant quotas, idempotency, durable audit, monitoring and recovery.
- [ ] Connect the frontend through a trusted application backend and parse results with the typed protocol.
- [ ] Invalidate/cancel stale jobs and results whenever geometry, loads, supports, releases, materials or sections change.

### D. Structural engineering capabilities

- [ ] Implement independently verified member capacity/strength checks.
- [ ] Implement deflection/serviceability checks with explicit limits and combinations.
- [ ] Implement buckling and validated second-order/P-Delta analysis.
- [ ] Implement seismic and wind actions/design workflows using applicable jurisdictional provisions.
- [ ] Implement material-specific design checks with traceable assumptions and edition-specific standards.
- [ ] Validate applicable Indian Standards and local authority requirements, including versioned clauses and load combinations.
- [ ] Independently verify each calculation path and obtain qualified structural-engineer review.

No structural design or code-compliance calculations are claimed by the current first-order PyNite solver. These items remain unchecked rather than being approximated with unverified formulas.

### E. Architectural and construction platform

- [ ] Complete structural authoring/editing UI and coordinated model lifecycle.
- [ ] Complete MEP domains, routing/connectivity, clash and system validation, and editing workflows.
- [ ] Complete parametric roof and ceiling systems.
- [ ] Complete architectural finish assemblies, material selection and layer-aware geometry.
- [ ] Complete authoritative construction quantities, BOQ assumptions, estimation and review/export workflows.
- [ ] Complete IFC4 and broader CAD import/export, semantic round trips, unit/provenance validation and receiving-application acceptance.
- [ ] Complete manufacturer-backed component catalogues and versioned/shared libraries.
- [ ] Complete multi-storey coordination/propagation across architectural, structural, MEP and finish systems.
- [ ] Complete browser/device E2E, performance, accessibility and desktop/mobile/tablet acceptance.

E is a separate platform programme, not part of the PyNite worker PR. Existing DXF, room/wall/opening schedules, structural data and selected storey operations are partial foundations only; they do not satisfy the complete-platform requirements.


### Authenticated project gateway and stale-result invalidation (2026-11-20)

- [x] Add a same-origin application gateway adapter requiring injected user authentication, project-level authorization and trusted server-side plan construction; client-supplied solver plans are ignored.
- [x] Scope job read/cancel to the authenticated subject and project authorization; add cross-user access-denial tests.
- [x] Add a deterministic structural-analysis snapshot comparator covering geometry, local-axis roll, connectivity/releases, supports, materials, sections, load cases and combinations.
- [x] Add invalidation tests for changes to each analysis input family.
- [ ] Wire the gateway to the deployed identity provider, project persistence and frontend route; apply and validate the PostgreSQL ownership migration in the deployment database.
- [x] On job-status polling, rebuild the authorized canonical plan, compare its SHA-256 with the submitted input hash, cancel queued/running stale jobs and suppress stale results.
- [ ] Wire the gateway to the live frontend poller; ownership/invalidation persistence is implemented through the PostgreSQL adapter but deployment/recovery tests remain open.
- [ ] Execute gateway, snapshot, application and worker tests when CI quota is available.


### Durable solver job ownership adapter (2026-11-20)

- [x] Remove the gateway process-memory ownership map and require a host-supplied durable job-store adapter.
- [x] Add a PostgreSQL adapter using parameterized queries for ownership creation/read and persisted stale-state transitions.
- [x] Add a versioned SQL migration and unit tests for persistence across adapter instances, ownership isolation and database errors.
- [ ] Apply the migration in the deployment database, configure backups/encryption/retention, and run integration tests against the actual supported PostgreSQL service.
- [ ] Connect the deployed identity provider, project store and frontend route/poller; add tenant quotas, idempotency and operational audit/monitoring.


### Preliminary material-aware structural quantities (2026-11-20)

- [x] Extend the deterministic structural prism schedule with explicitly assigned material ID, density and density-derived mass per member/foundation.
- [x] Report known material mass separately from elements without an assigned material; never infer missing material or density.
- [x] Extend stable CSV export and regression coverage for quoted IDs, assigned/unassigned materials and aggregate totals.
- [ ] Reconcile junction overlaps, openings, reinforcement, concrete grades, waste factors, excavation, finishes and measured BOQ rules before calling this an authoritative construction estimate.


### PyNite backend execution service (2026-11-20)
- [x] Add PostgreSQL persistence for solver job envelopes, input hashes, lifecycle state, structured errors, results and provenance; require the durable adapter rather than silently falling back to process memory.
- [x] Mark abandoned queued/running records as interrupted after a worker-service restart rather than automatically replaying potentially stale analyses.
- [ ] Replace the in-process dispatcher with a transactional multi-worker queue/lease protocol and idempotent submission/retry semantics.
- [ ] Apply migration 002_pynite_execution_jobs.sql in a real deployment and test PostgreSQL transactions, failure recovery, retention and deletion.
- [ ] Add encrypted result storage, backup/restore, tenant quotas, rate limits, audit/metrics/tracing and health/readiness monitoring.
- [ ] Connect the injected PostgreSQL adapter, identity/project gateway and frontend polling route in the actual application deployment.

### PostgreSQL worker queue lease primitives (2026-11-20)

- [x] Add migration 003 for worker identity, random claim fencing token, lease expiry and attempt count.
- [x] Add atomic ordered claim using PostgreSQL `FOR UPDATE SKIP LOCKED`, token-fenced lease renewal and terminal result/error writes.
- [x] Add expired-lease handling that fails closed instead of blindly replaying a job whose execution outcome may be unknown.
- [x] Add SQL-contract tests and wire them into the pinned worker workflow.
- [ ] Integrate these primitives into the HTTP service dispatcher, cancellation path and lifecycle; until that integration is complete, continue to run only one service instance.
- [ ] Add real PostgreSQL multi-connection contention, lease-expiry, fencing and crash-recovery tests. Apply migration 003 only after migration 002.


### Spatial bending/torsion benchmark expansion (2026-11-20)

- [x] Add a single spatial cantilever fixture applying simultaneous global FY, FZ and MX actions; compare both principal-axis bending deflections, torsional rotation and all six support reactions with closed-form elastic beam equations.
- [ ] Execute the pinned PyNite test against the immutable runtime and review the numerical output.
- [ ] Add independent OpenSeesPy 3D frame parity with reconciled local-axis orientation, section inertias, torsional constant, support DOFs and load signs.
- [ ] Add 3D multi-member frame, partial distributed/point-load and release parity; a single spatial member is not general 3D frame validation.


### Distributed PyNite service integration increment (2026-11-21)

- [x] Add independent PostgreSQL worker runner with polling, concurrent claims, lease heartbeat, fencing-token completion and explicit timeout/lease-loss handling.
- [x] Add external-worker mode to the HTTP job service. In this mode API submission persists queued work without running a process-local dispatcher; cancellation revokes the active claim token.
- [x] Add bounded terminal-job retention pruning (default 30 days, max 500 per invocation) and migration 004 index.
- [x] Add same-origin browser client for submit/status/cancel; browser never receives solver credentials.
- [x] Add hardened non-root worker image definition and manually gated GHCR build/scan/SBOM/provenance-attestation workflow.
- [ ] Run live PostgreSQL migrations 001–004, two-worker contention, crash/lease expiry, cancellation and retention integration tests.
- [ ] Build, scan, attest and deploy the worker image to a real environment; configure secrets, TLS, backups, alerting and resource quotas.
- [ ] Connect the injected identity/project adapters to the actual deployed identity/session and project ACL/persistence services.
- [ ] Mount the browser client into the editor UI and implement visible submit/poll/cancel/result states once a real project ID and same-origin server route exist.
- [ ] Obtain qualified structural-engineer review and independently execute analytical/cross-engine benchmarks.

### Remaining platform domains

- [ ] MEP: canonical electrical, plumbing, drainage, HVAC and fire-service systems with routing, clash detection, schedules and code-basis provenance.
- [ ] Roofs/ceilings: parametric assemblies, slopes, drainage, openings, ceiling systems and validated connections to storeys/walls.
- [ ] Finishes: room/face-based finish assemblies, layers, material takeoffs and specification provenance.
- [ ] IFC/CAD: schema-backed IFC import/export and robust DWG/DXF exchange, unit/coordinate mapping, round-trip fixtures and license/provenance review.
- [ ] Authoritative BOQ: complete scope coverage, deductions, junctions, reinforcement, waste, labor/rates and jurisdiction/market-specific source dates; current structural primitive quantities are preliminary only.


## 2026-11-21 release-readiness reconciliation

- [x] Add an advisory-lock-protected PostgreSQL migration runner with transactional application and migration checksum drift detection.
- [x] Add an explicit migration CLI that requires `DATABASE_URL`.
- [x] Add an opt-in PostgreSQL integration harness for concurrent queue claims, fencing, cancellation, lease-expiry recovery and retention.
- [ ] Configure a dedicated disposable PostgreSQL Actions secret and execute the live integration suite; no live database was available during implementation.
- [ ] Build, scan, attest, publish and deploy the worker image. The current base image is not digest-pinned and Python requirements are not fully hash-locked.
- [ ] Connect production identity/session and project authorization/persistence adapters.
- [ ] Mount the same-origin analysis client and bounded polling UI after the backend route and persisted project identity exist.
- [ ] Execute all pinned PyNite analytical benchmarks and OpenSeesPy parity jobs; full 3D bending/torsion parity remains required.
- [ ] Obtain qualified structural-engineer review and documented sign-off; this cannot be replaced by generated code or an internal checklist.
- [ ] Implement and integrate electrical, plumbing, drainage, HVAC and fire domains.
- [ ] Implement parametric roof geometry, ceiling assemblies and finish systems.
- [ ] Implement schema-backed IFC import/export, robust DWG/DXF import/export and round-trip fixtures.
- [ ] Implement complete, standards-based BOQ with junction/opening deductions, layers, reinforcement, waste, labor/rates, provenance and reviewed measurement rules.

The above checklist deliberately distinguishes repository code from deployment, execution and professional sign-off evidence. Do not mark a release gate complete merely because a script, workflow or test fixture has been authored.


## 2026-11-21 — building systems, remote analysis and 3D parity slices

- [x] Add canonical optional roof, ceiling, finish, and MEP component model types.
- [x] Add deterministic gable/mono-pitch/flat roof area, ceiling polygon area, room floor area, finish consumption and MEP route length takeoffs.
- [x] Add MEP discipline/kind validation for electrical, water supply, drainage, HVAC and fire component registers.
- [x] Add sourced-rate BOQ assembly; leave unpriced rates blank and retain measurement basis/provenance.
- [x] Mount editor authoring for roof footprints, room-derived ceilings, finish quantities, MEP components and quantity CSV.
- [x] Render supported parametric roof and ceiling surfaces in the 3D view.
- [x] Persist and validate optional building systems in local project storage.
- [x] Mount remote structural job submission, polling and cancellation behind `VITE_PYNITE_REMOTE_ENABLED`.
- [x] Add Node runtime entrypoints for durable solver API, independent worker runner and fail-closed identity/project gateway adapters.
- [x] Require a digest-pinned Python base image and hash-verified transitive worker dependencies at image build.
- [x] Author an OpenSeesPy 3D cantilever parity fixture for biaxial bending and torsion.
- [ ] Execute the new 3D parity and all numerical benchmark suites on available CI capacity.
- [ ] Configure the base-image digest variable, publish/scan/attest the worker image and deploy on a dedicated isolated worker host.
- [ ] Configure real identity/project/model-plan adapter modules and same-origin reverse proxy; persist canonical projects before enabling remote analysis.
- [ ] Execute live PostgreSQL migration and multi-worker tests on a dedicated disposable staging database.
- [ ] Obtain independent qualified structural engineer review and sign-off.
- [ ] Complete MEP engineering calculations and applicable standards validation; current component registers/routes are not engineering design.
- [ ] Complete advanced roof systems, ceiling assemblies, finish-layer specifications and manufacturer-backed catalogues.
- [ ] Implement IFC schema-backed import/export and robust DWG/CAD exchange with round-trip fixtures.
- [ ] Complete authoritative BOQ including structural reinforcement, excavation, formwork, openings/junctions, labor/plant, taxes, current source rates and jurisdiction-specific measurement rules.



- [x] Extend DXF export with supported roof/ceiling outlines, 3D MEP route lines and structural plan layers; round-trip parsing and full BIM semantics remain outstanding.
- [x] Add editor coordinate authoring for cable/pipe/duct/drain route segments with deterministic 3D length takeoff.


- [x] Render MEP route geometry in 3D by discipline and preserve non-planar route LINE elevations in DXF import/export.
- [x] Expand preliminary BOQ with opening counts/areas, stair opening areas and structural member volumes/density-derived masses.
- [x] Reject wall-finish quantity inference from room floor area and cross-storey finish assignments.


- [x] Validate MEP route continuity, non-degenerate segments and metre quantity units; harden BOQ duplicate/overflow checks.
- [x] Make building-system edits undoable and include roof/ceiling/finish/MEP elements in storey duplication and undo.
- [x] Expose floor, wall and ceiling finish assignment with room-derived floor/ceiling quantities and explicit wall measurements.

- [x] Include authored roof, ceiling, finish and MEP elements in storey duplication/undo with collision protection.
- [x] Reject aggregate BOQ subtotal overflow and non-finite routed MEP quantities.


### MEP component metadata integrity (2026-11-21)

- [x] Validate metadata against the owning MEP discipline.
- [x] Require positive finite supplied electrical, fluid, HVAC and fire physical values; preserve non-negative pressure metadata.
- [x] Require explicit units for explicitly authored quantities and validate single/three-phase electrical metadata.
- [ ] Engineering sizing, equipment selection, coordinated routing and jurisdictional compliance remain separate engineering workstreams and are not implied by metadata validation.


### Additional persisted-model validation (2026-11-21)

- Reject unsupported runtime roof-kind, finish-material unit and MEP quantity-unit values, including malformed persisted JSON that bypasses TypeScript's compile-time unions.
- Added regression coverage for each invalid enum value.
- This is schema/data-integrity hardening; it does not add roof typologies, finish assembly design or MEP engineering calculations.


### BOQ traceability and first-pass MEP screening (2026-11-21)

- [x] Reject BOQ rows without explicit source-element traceability or with duplicate source IDs.
- [x] Reject rate entries that reference no generated quantity row.
- [x] Add transparent first-pass electrical current and circular-pipe mean-velocity calculations with explicit assumptions.
- [ ] Full BOQ remains incomplete; first-pass MEP arithmetic is not sizing, equipment selection or code compliance.


## IFC4 exchange and auditable preliminary BOQ

- [x] Emit IFC4 STEP spatial hierarchy, SI units, storeys, walls, hosted openings, doors/windows, spaces and selected proxy products.
- [x] Preserve source IDs and discipline attributes in IFC property sets; retain canonical model in a project-level extension property for native round-trip.
- [x] Add hosted opening/door/window void-and-fill relationships.
- [x] Emit IFC4 swept-solid Body representations and placements for wall prisms, hosted opening voids and door/window fills.
- [ ] Emit complete interoperable geometry for structural, stair, roof, ceiling, room, MEP and finish components; validate every Body against the IFC4 schema.
- [x] Map structural members/foundations/slabs, roofs, stairs and routed MEP to discipline-specific IFC entities with source property sets.\n- [ ] Complete ceiling/finish/device semantics, material/layer associations, native quantity sets and structural connection/reinforcement mapping.
- [x] Add an IfcOpenShell-based generic IFC-to-neutral mesh manifest bridge preserving IFC classes, GlobalIds, storeys, property sets and world-coordinate tessellation.\n- [ ] Integrate generic manifests into the application and map selected external IFC entities to editable canonical objects.\n- [ ] Run independent IFC4 schema/EXPRESS validation and third-party BIM authoring-tool round-trip.
- [x] Expand auditable takeoff with wall length/net volume, opening perimeter, stair counts and roof plan measures.
- [x] Export preliminary BOQ CSV with quantity basis, source IDs, dated rate provenance, unpriced rows, exclusions and spreadsheet formula-injection protection.
- [x] Add rectangular slab area/volume and foundation footprint/perimeter quantities.\n- [x] Add explicitly measured, source-referenced reinforcement, formwork and earthwork takeoff rows.\n- [ ] Complete geometric slab openings/edge drops, foundation/excavation profiles, reinforcement schedules, formwork contact surfaces, waste, labor/plant, MEP schedules and measurement-standard-specific BOQ rules.
- [ ] Keep every quantity and cost report explicitly preliminary until project geometry, measurement rules, source rates and professional review are validated.


### IFC4 implementation refinement

- [x] Expose IFC4 semantic-preview export and auditable BOQ CSV from the Building Systems editor.
- [x] Harden STEP entity parsing, GlobalId/reference checks and X2 Unicode decoding for native round-trip.
- [ ] Complete discipline-specific IFC geometry, property/material/quantity mapping, generic import and external schema/BIM-tool verification.


## IFC4 discipline mapping and construction BOQ increment

- [x] Add semantic IFC4 entity mapping and geometry for structural columns, beams and foundations.
- [x] Add IFC4 slab primitive geometry and deterministic plan-area/volume quantities for rectangular authored slabs.
- [x] Add IFC4 roof tessellated surfaces for flat, mono-pitch and gable parametric roofs.
- [x] Add IfcStair/IfcStairFlight decomposition and tessellated tread/riser surfaces for explicitly modelled flights.
- [x] Map routed cable, pipe/drain and duct elements to IFC flow-segment entities with Curve3D polylines and source properties.
- [x] Add explicit source-referenced reinforcement, formwork and earthwork measured takeoffs; no engineering quantities are inferred.
- [x] Add IfcOpenShell generic IFC mesh-manifest import bridge and independent schema/round-trip validation scripts.
- [ ] Integrate imported neutral IFC manifests into the application viewer and review workflow; retain original IFC identity and geometry.
- [ ] Map generic imported IFC products into native parametric elements only through explicit, reversible, reviewed mappings.
- [ ] Complete ceiling, stair landing/stringer/handrail, MEP device, structural connection, reinforcement and material/layer geometry and semantics.
- [ ] Run IfcOpenShell schema + EXPRESS validation, geometry conversion, and external BIM authoring-tool round-trip on real sample models.
- [ ] Validate takeoff rules against the selected measurement standard; model openings, laps, bar bending schedules, formwork contact surfaces, excavation profiles, disposal, shoring and dewatering.
- [ ] Keep all geometry, engineering calculations, quantities and cost reports explicitly preliminary until independent professional validation.


## IFC4 interoperability and construction BOQ increment

- [x] Emit structural column, beam, footing and slab geometry as metric IFC4 swept solids with source/material/section property sets.
- [x] Emit roof surface tessellation, stair flight tread/riser surfaces and authored landing top surfaces.
- [x] Map routed cable, pipe/drain and duct paths to IFC flow-segment entities and add discipline-specific IFC classes for MEP devices.
- [x] Add conservative generic IFC4 import for metre-based storeys and vertical rectangular wall swept solids, with nested placement support and explicit unsupported-entity warnings.
- [x] Expose generic IFC4 import in the editor and reset project undo/redo history on project replacement.
- [x] Add independent IfcOpenShell EXPRESS validation and write/reopen round-trip script.
- [ ] Extend generic IFC import to hosted openings/fills, spaces, arbitrary swept profiles, mapped representations, structural members, stairs, roofs, ceilings, materials, finishes and MEP.
- [ ] Complete Body geometry for ceilings, non-routed MEP devices, stair thickness/undersides/stringers/handrails, roof thickness/layers and remaining structural assemblies.
- [ ] Run IfcOpenShell EXPRESS validation against representative exports, resolve every schema error, and round-trip through at least one independent BIM authoring/viewing tool. This remains unverified until actually run.
- [x] Add foundation geometric volume to preliminary BOQ.
- [x] Expose auditable user-measured reinforcement, formwork and earthwork takeoffs with source document, measurement basis, unit and source element traceability.
- [ ] Expand automatic quantity derivation only where canonical geometry and measurement rules are complete; otherwise keep values user-measured and source-referenced.


### Generic IFC import and BOQ follow-through

- [x] Add generic IFC4 STEP parser with entity/reference/GlobalId validation and strict metre-unit gate.
- [x] Convert supported storeys and vertical rectangular IfcWall swept solids into editable native model records; expose file import in the editor.
- [ ] Add generic import for hosted openings/fills, spaces, non-rectangular/mapped geometry, structural elements, stairs, roofs, ceilings, materials and MEP.
- [x] Map MEP device classes to IFC4 discipline-specific entity types and emit authored stair landing top surfaces.
- [x] Add geometric foundation volume and editor authoring for explicitly measured reinforcement, formwork and earthwork quantities.
- [ ] Run IfcOpenShell EXPRESS validation and write/reopen against real application exports; then verify exchange in an independent BIM application.
