# Architecture

## Layer boundaries

```
React application / tools / panels
            |
Viewport adapter (React Three Fiber / Three.js)
            |
Application services (commands, selection, history, persistence)
            |
Canonical building domain (IDs, levels, elements, relationships, units)
            |
Deterministic geometry core (predicates, topology, solids, quantities)
            |
Optional adapters (IFC, CAD, CAD kernel, analysis engines)
```

The canonical building model owns physical meaning. Meshes, buffers, helpers and scene objects are derived views and may be rebuilt at any time.

## Coordinate and unit contract

- Canonical length: metres.
- Plan coordinates: right-handed X/Z plane.
- Elevation: world Y.
- Three.js mapping: plan X → world X; plan Y → world Z; elevation → world Y.
- Angles: radians in algorithms; degrees only at UI boundaries.
- Every imported file declares source units and transform. No implicit scale guesses.
- Levels carry explicit elevation datums and floor-to-floor heights.

## Domain entities (target)

Building → Site → Levels → Spaces, walls, slabs, ceilings, roofs, hosted openings, stairs, railings, structural elements, MEP systems and component instances.

Every element has a stable ID, type, level/host references, physical parameters, material/specification references and provenance. Design options are versioned non-destructive alternatives.

## Geometry flow

1. Preserve source file and metadata.
2. Calibrate scale from a user-confirmed known dimension.
3. Parse into canonical primitives and record provenance/uncertainty.
4. Validate finite values, degeneracy, intersections and graph topology.
5. Resolve wall joins and boundaries using declared conventions/tolerances.
6. Generate room boundaries, slabs and true opening voids.
7. Generate stair geometry from explicit rise/run/width/landing data.
8. Validate invariants and emit diagnostics.
9. Derive render meshes, drawings and supported exchange representations.

## Current implementation

The initial app has a demo-only building fixture and a simple wall-prism renderer adapter. It is deliberately not yet the target domain schema or robust geometry pipeline. See implementation status for exact gates.

## Joined-wall collision

The deterministic geometry layer exposes `queryWallRegionCollision`, which accepts a plan-space movement segment, a circular footprint radius and validated boolean-unioned wall regions. It checks continuous segment-to-boundary distance and material containment, including hole boundaries, rather than testing each wall baseline independently. This avoids tunnelling and respects the wall union's shared L/T/cross footprint.

The primitive is renderer-independent and returns region IDs plus minimum centre-path boundary distance. It remains the planar subroutine used by `queryWallSolidCylinderCollision`, which clips a finite-height vertical-cylinder sweep to each opening-aware wall band's vertical overlap interval. The walkthrough controller integrates that query across all storeys. The planar query alone is not a full 3D body model or code-compliance validator.

A plan sweep is stationary only when both endpoint coordinates are exactly equal. A non-zero segment is never collapsed merely because its length is at or below the physical contact tolerance: the full segment determines minimum Euclidean clearance, while `radius + tolerance.linear` is applied separately to the collision decision. Vertical wall-band clipping follows the same contract: the linear tolerance expands the admissible body/wall overlap interval, but every non-zero foot-elevation movement is clipped to its actual parameter interval. This prevents short vertical approaches from being skipped and short departures from being tested beyond the wall overlap. Convex interpolation uses weighted endpoints to avoid avoidable overflow in the coordinate difference.


## Room coverage validation

`validateRoomBoundaryCoverage` in the deterministic geometry layer accepts an explicit target floor domain and room polygon sets. It uses polygon boolean union/difference to report uncovered area, room area outside the target and overlap between distinct rooms. It supports holes and multiple disjoint regions per room; nested islands are separate polygons within the multipolygon representation. Ring simplicity, winding, hole containment and intersection are validated before comparison.

The target boundary must come from an explicit, approved floor/slab model. The validator does not infer it from room labels or claim that a centreline-derived face set is complete. Storey-level extraction integration and semantic room classification remain outstanding.


The `validateWallNetworkRoomCoverage` adapter maps bounded `RoomBoundary` faces from `buildWallNetwork` into the generic validator and preserves the network's own diagnostics. The supplied target must share the extracted room faces' coordinate/boundary convention; no automatic half-wall-thickness offset is applied. An incomplete network that produces no room faces is reported as uncovered target area.


## Walkthrough collision integration

The walkthrough derives a validated `WallSolidCollisionModel` for each immutable building-model/storey pair. For each storey it builds the planar wall graph, offsets and unions wall panels, subtracts only explicitly hosted door openings, builds opening-aware vertical wall bands and validates the stitched external edge-closed shell before publishing the collision snapshot. Windows remain opaque for navigation. Invalid wall topology or solid metadata fails closed.

`WalkthroughControls` receives the active editable `BuildingModel` from the application instead of using the starter demo as a hidden global. Room-space resolution, spawn selection, stair traversal and collision therefore use the same project snapshot. The precomputed closed-shell mesh helper remains demo-only; restored/edited projects render their own active wall elements rather than reusing stale demo shell faces. The collision cache is a `WeakMap` keyed by immutable building object identity, with per-storey entries. Every editor snapshot replacement naturally selects a new cache; in-place mutation of an existing snapshot is unsupported.

The controller body is modelled as a vertically oriented cylinder with plan radius `WALK_RADIUS` and height `WALK_BODY_HEIGHT` (currently equal to the 1.6 m eye height). `isWalkSweepClear` sends the complete start/end pose to `queryWallSolidCylinderCollision` for every storey containing walls. This catches collisions with wall bands on adjacent floors while the camera is traversing stairs and detects vertical sweeps through a wall even when both endpoint poses are individually clear. Each bounded stair-following movement substep is tested continuously in plan and elevation; diagonal movement retains deterministic axis sliding.

The collision query remains exact only for the stated vertical-cylinder body and vertical prismatic wall bands, subject to the geometry tolerance contract. It is not a rounded capsule: cap taper, stair treads/edges, handrails and other non-wall solids remain separate work. Horizontal floor slabs, single-plane roofs and horizontal ceilings use separate finite-solid adapters. It does not provide physical human-body, egress, accessibility, building-code or construction-safety validation. Automated tests do not replace desktop/mobile browser acceptance.

## Room topology and navigation

The wall-network extractor builds a deterministic planar graph for each storey, normalizes bounded faces and returns nested boundary candidates. Non-nested simple faces may receive generic placeholder names. If any nested ring exists, geometry alone is not allowed to decide courtyard-versus-room meaning: every even-depth outer region needs a current, explicit per-storey semantic assignment. Unassigned regions remain uncovered and make topology extraction invalid; stale assignments are rejected rather than applied.

The plan editor supports assigning each candidate to a new semantic room or grouping it with an existing topology-derived room. Authored RoomSpace records remain authoritative on a storey; topology-derived rooms are used only when that storey has no authored room records. The room graph connects resolved spaces through hosted door openings and represents exterior/unknown space for the walkthrough HUD. This is geometric navigation, not a fire-egress or code-compliance validator.

## Nested boundary ring normalization

The nested-ring normalizer builds a deterministic parent/child containment hierarchy from simple rings. Even-depth rings become polygon outers, direct odd-depth children become holes, and depth-two islands become separate regions. Shared edges are accepted only for adjacent faces with opposite interior sides; crossings, point-only contacts and touching nested rings remain invalid.

A `region-v2` assignment fingerprint covers the normalized outer ring and all direct hole rings. It is invariant to winding, cyclic start vertex and hole-list order, while retaining exact coordinates and segmentation. Moving, adding or removing a direct hole therefore invalidates the prior semantic decision even if the outer perimeter is unchanged. Legacy outer-only `ring-v1` assignments remain readable but compare stale for nested candidates and require explicit reassignment.

## Building edit commands and history

`applyBuildingEdit` applies validated immutable wall, storey and hosted-opening commands and returns an inverse command. `BuildingEditHistory` provides atomic in-memory execute/undo/redo snapshots and clears the redo branch after a new edit. Commands reject duplicate IDs, degenerate wall geometry, invalid opening extents, removal of walls with hosted openings and removal of storeys still referenced by walls, rooms or stairs.

The initial plan editor now issues wall add/update/remove commands through this history layer. Its standard 3D wall/slab view consumes the resulting canonical snapshot, and the toolbar exposes in-session undo/redo. The editor supports two-point snapped wall drawing, selection, deletion, thickness/height editing and explicit endpoint coordinate edits. It does not yet provide drag handles, calibrated blueprint underlays, constraint solving, hosted-opening/stair/room editing, persistent project history, collaboration or conflict resolution; model snapshots remain immutable-by-convention.


## Canonical room multipolygons

Canonical RoomSpace records support multiple disjoint polygon regions and explicit hole rings. A semantic room can occupy disconnected regions and exclude courtyards/voids without collapsing them into a bounding box. Legacy single-boundary and rectangular-bounds fields remain supported; explicit regions take precedence.

The room graph tests region outers and excludes hole interiors and hole boundaries. Nested topology-derived regions are grouped only through current RoomTopologyAssignment records on the owning Level. Multiple disjoint outer regions may share one semantic room ID; nested islands require their own assignment.

## Storey-level room coverage integration

A `Level` may now declare `floorRegions`, an explicit usable floor domain represented by polygon outers and holes. `validateBuildingLevelRoomCoverage` maps those regions and the storey's authored (or fallback topology-derived) `RoomSpace` records into `validateRoomBoundaryCoverage`. It reports uncovered, outside and overlapping area for that storey. If the storey or explicit floor domain is missing, the function fails with a diagnostic rather than guessing from walls, room labels or site bounds.

The target still needs to be authored from an approved floor/slab design. The editor does not yet provide floor-boundary drawing tools, and nested-ring normalization still requires explicit semantic assignment before rooms are grouped.


## Semantic assignment of nested room rings

Each Level may persist roomTopologyAssignments containing a source outer-ring ID, canonical region-v2 fingerprint (outer plus all direct holes), semantic room ID and display name. The extractor returns candidates with source outer/hole IDs and normalized region geometry. The plan editor can create a new room or group the candidate into an existing topology-derived room. Direct odd-depth children remain holes; depth-two islands are independent candidates.

When source geometry changes, the fingerprint no longer matches and the mapping is excluded from extracted rooms until reviewed. Assignments whose source rings disappear are also reported and can be cleared. Assignment records participate in immutable level edits, undo/redo and local project persistence. Storey duplication clears them because duplicated walls receive new IDs.

The pure assignNestedBoundaryRingsToRooms adapter remains available for callers that already hold ring sets. Neither adapter nor editor claims regulatory room classification or fire-egress compliance.

## Open-source BIM, CAD and interoperability boundaries

The browser product remains React + TypeScript + Vite + Three.js / React Three Fiber. The canonical building document and deterministic geometry core remain authoritative and renderer-independent. External packages are adapters, never the source of truth.

- ThatOpen Components is the leading candidate for optional browser BIM review capabilities (measurement, clipping, highlighting, property inspection and drawings). Its Three.js integration must be proven against the exact installed Three.js and React Three Fiber versions before adding it.
- web-ifc is the leading browser IFC adapter candidate. Start with read-only import, explicit source-unit/schema detection, provenance retention, unsupported-entity diagnostics and fixtures. Add export only after round-trip behavior is verified.
- OpenGeometry is a candidate B-rep/WASM kernel only after its published npm version and GitHub 3.x source are reconciled (the review surfaced npm 2.0.18 while the current README describes 3.0.0). Its asset/worker requirements must be verified; it does not replace the existing deterministic geometry pipeline by assumption.
- Bonsai/IfcOpenShell are advanced OpenBIM authoring and validation references or optional external tools, not browser runtime dependencies.
- OpenPlan3D is a product/UX reference for 2D/3D floor-plan editing, snapping, component placement and project handoff, not an application to transplant into this React codebase.

All adapters translate through explicit canonical-model mappings. They must preserve stable identity where possible and produce a loss/diagnostic report for unsupported, ambiguous or non-round-trippable data. Never silently infer physical units, wall thickness, storey elevations or semantic room intent. External geometry validity does not replace application-level invariants or professional engineering review.

See docs/OPEN_SOURCE_ADOPTION.md and ADR 0005 for the review, adoption gates and non-adoption decisions.


## Interactive plan editor boundary

`src/editor/plan-editor-geometry.ts` contains pure metric snapping, pointer-to-plan conversion and wall-length helpers. `PlanEditor` is a UI adapter over the canonical `BuildingModel`: it renders storey room boundaries, walls and hosted-opening markers, and sends wall changes through `BuildingEditHistory` commands. It does not mutate the model directly. The 3D standard wall/slab view consumes the same building snapshot. The plan canvas is a schematic editing surface; it is not a calibrated blueprint importer, CAD drafting system or construction drawing. The 0.25 m snap grid is an editor interaction setting, distinct from geometry tolerance and construction tolerances.

## Hosted opening authoring and 3D voids

The plan editor can add a centered rectangular door or window to a selected wall, select an existing opening marker, edit its offset/width/sill/height and remove it. `opening.update` is a validated immutable command with an inverse for undo/redo. Validation checks host extents and rejects positive-area overlap between two opening cuts on the same wall; edits fail atomically. The standard 3D `WallMesh` now extrudes a wall cross-section with rectangular holes for its hosted openings, so door/window voids are visible in the ordinary model view. The implementation is limited to rectangular openings on straight wall baselines; it does not implement arched/curved openings, junction booleans, reveal detailing or a complete component catalogue.

## Plan editing snap and endpoint interaction

The plan editor applies a 0.25 m metric grid snap to pointer-derived positions, then optionally snaps the result to the nearest point on an existing wall segment within a 0.15 m UI interaction tolerance. The segment projection is a pure function with tests and is not a geometric kernel tolerance. Selected wall endpoints expose pointer-draggable handles; endpoint changes are submitted as a single validated wall-update command on pointer release, so undo history does not record every pointer-move frame. The domain layer still owns validity and hosted-opening containment. These tools do not yet implement a full constraint graph, dimension-driven solving or blueprint calibration.
\n\n## Blueprint calibration transform contract\n\nBlueprint image coordinates are source pixels with origin at the top-left and positive Y downward. Calibration requires two distinct pixel points and a user-confirmed positive physical distance; it produces a uniform metres-per-pixel scale. A separate pixel anchor maps to a canonical plan X/Z anchor, and an explicit rotation in radians maps image axes into plan axes. The pure adapter exposes both forward and inverse transforms plus SVG affine coefficients. It never guesses scale, orientation, source units or origin. Image decoding, file validation, UI state, persistence and PDF/CAD parsing belong to application/import adapters and are not implemented by the calibration math module.\n

## Blueprint image underlay adapter

The plan editor currently accepts local PNG, JPEG and WebP images up to 20 MB. It decodes dimensions in the browser, creates a session-local object URL, and revokes it when replaced or removed. Before calibration, the image is fitted to the plan bounds solely to let the user select source-image points. Calibration requires two points and a user-entered real distance, plus an explicit plan X/Z anchor and rotation; after application the image is positioned with the pure calibration affine matrix. Opacity is a presentation-only control. No file bytes or calibration metadata are persisted, and this adapter does not parse PDF, DWG, DXF or infer dimensions/units.


## Dimension-driven wall length

The selected-wall inspector may update a wall metric length without moving its start point. The renderer-independent `resizePlanSegment` helper scales the existing direction vector to the requested positive length and rejects non-finite, degenerate or sub-0.25 m requests. The editor sends the resulting endpoint through the existing validated wall-update command/history path; it does not silently grid-round explicit numeric dimensions. Angular constraints and a general constraint solver are not part of this increment.


## Hosted opening drag interaction

Opening markers expose a pointer drag target. The editor projects the pointer onto the canonical host-wall baseline, centers the opening on that projection, and clamps its offset to `[0, hostLength - openingWidth]`. A preview is rendered during pointer movement; a single `opening.update` command is issued on release. Existing domain validation rejects overlap, invalid host extents and vertical violations atomically. The projection helper is renderer-independent and does not use the 0.25 m wall-drawing snap grid.


## Interactive floor-boundary and semantic room authoring

The 2D plan editor can draw one simple outer floor ring for the active storey and create named semantic room polygons. Polygon vertices are snapped to the editor's 0.25 m interaction grid, normalized to counter-clockwise winding and validated as simple rings before they are submitted. Room and storey boundary changes use immutable `room.*` and `level.update` commands with deep-cloned inverse history operations.

An explicit `Level.floorRegions` collection is authoritative for the floor slab footprint; each region outer ring and its holes are extruded into the 3D slab, with stair openings also cut from the slab. If no explicit floor region exists, the legacy wall-extents rectangle remains a clearly limited fallback for the demo. The editor supports replacing the active floor domain, appending disconnected regions, selecting a parent region and adding/removing courtyard holes through immutable `level.update` commands. Each storey may also declare an optional positive `slabThickness` in metres; the slab top remains at the storey elevation and the extrusion extends downward. Legacy projects without this field retain the 0.18 m display default. Room polygon authoring creates one region per room; the canonical model supports disjoint regions and holes. These are deterministic geometry/display controls, not structural slab design, reinforcement, waterproofing or code-compliance checks.

## Floor-region editor operations

The editor's pure floor-region operations live in `src/editor/floor-region-editing.ts`. They return detached immutable region collections for appending disconnected floor islands, adding a hole to an explicitly selected parent, and removing a hole or region. They do not validate or commit geometry. All results must pass through the canonical `level.update` command before becoming authoritative; that command remains responsible for model invariants and polygon-set validation. Parent-region selection is explicit so a nested ring is never automatically classified as a courtyard or independent space. See `docs/FLOOR_REGION_EDITING.md`.

The plan editor now supports explicit floor-region management in addition to the initial single-boundary tool. Users can replace the floor domain, append disconnected islands, select a parent region and draw courtyard holes, then remove individual holes/regions. Region selection is explicit; nested-ring intent is never inferred. The UI normalizes outer/hole winding and submits every change through `level.update`, preserving canonical polygon-set validation and command-history undo/redo. A coverage inspector compares semantic room polygons with the explicit usable floor domain and reports gaps, outside area and overlaps. These checks are planar diagnostics only; they are not construction compliance or structural certification.


## Stair authoring and validation

Basic stair authoring is now connected to the canonical building-edit history. The editor creates a single straight flight from a lower storey to a higher storey, derives riser count and exact riser height from the storey elevation difference, and commits through validated `stair.add` / `stair.update` / `stair.remove` commands. The command layer deep-clones flight, landing and opening-bound data and validates level references, ascending elevations, positive dimensions, tread/run capacity, total riser count and total rise agreement. The upper-storey slab opening is currently an axis-aligned bounding rectangle, so diagonal stairs can reserve excess slab area. Headroom is metadata only; no overhead-clearance or code compliance is implied. See `docs/STAIR_EDITING.md`.


## Angular wall dimension editing

The selected-wall inspector now exposes a direction angle in degrees in addition to the existing metric length. `planWallAngleDegrees` measures the direction from plan +X toward +Z; `rotatePlanSegment` preserves the fixed start point and exact segment length while deriving the endpoint at the requested angle. Both length and angle edits flow through the canonical wall-update command and in-session undo/redo. This is direct single-segment editing, not a general constraint solver: persistent dimension objects, multi-wall geometric constraints and conflict diagnostics remain outstanding. See `docs/DIMENSION_DRIVEN_EDITING.md`.


## Plan editing constraints

The plan editor currently supports deterministic one-wall orthogonal alignment as an explicit edit: the start endpoint is anchored, the centreline length is preserved, and the end endpoint is projected onto a horizontal or vertical axis. This operation is intentionally not represented as a persistent constraint graph. Connected-wall propagation, multi-wall parallel/perpendicular constraints, solver convergence and conflict diagnostics require a separate validated constraint model before they can be claimed.


## Local project persistence

The current app persists the canonical BuildingModel in browser local storage using a versioned JSON envelope. The decoder validates core model shape and key references before hydration. Invalid/unsupported stored data is not automatically overwritten. Autosave follows successful immutable model updates, undo and redo. The storage adapter is intentionally isolated from the domain model; it is not a cloud persistence or collaboration layer, and edit-history stacks are not serialized.


## Persistent wall constraints

The canonical building model may carry optional `wallConstraints` records for backward-compatible projects. The first supported constraint set is deliberately per-wall: horizontal, vertical, fixed direction angle (degrees) and fixed length (metres). `solveWallConstraints` anchors each constrained wall at its authored start point and applies direction before length, so output does not depend on constraint record ordering. A wall may have at most one direction constraint and one length constraint; duplicate IDs, missing wall references and conflicting constraints fail atomically. Immutable edit commands support add/update/remove and undo/redo, and project decoding validates persisted records.

This is not yet a general parametric CAD solver. It does not propagate constraints through shared endpoints, preserve room topology, solve wall networks globally, or infer design intent. The current plan editor does not yet expose a constraint authoring panel; the domain and persistence API are implemented and tested.


## Interactive constraint authoring

The selected-wall inspector exposes persistent horizontal, vertical, current-angle and current-length locks. Adding or updating a constraint runs the deterministic per-wall solver and stores its solved geometry in the canonical building model. Later wall endpoint edits are re-solved against active constraints before hosted openings are validated. Constraint changes and geometry edits pass through the immutable command/history layer, so undo/redo and browser-local autosave include them. The inspector offers one direction lock and one length lock per wall; it does not provide network constraints, solver diagnostics across connected walls, or room-topology propagation.

Stair edit validation also checks multi-flight topology: each consecutive flight pair must be joined by a unique intermediate landing at the cumulative riser index, and both flight endpoints must lie within the landing footprint expanded by half the stair width. This catches disconnected route data before it reaches rendering or persistence. It is not a full 3D accessibility, collision, structural or code-compliance solver.

Quarter-turn stair edits are renderer-independent geometry operations. The selected outgoing flight is rotated about the fixed intermediate landing centre; run length and riser metadata remain unchanged. The conservative axis-aligned upper-floor opening is expanded to contain the resulting flight footprints. This is intentionally not an exact polygon boolean opening and must not be interpreted as a stairwell fit, headroom, structural or code-compliance solver.

Canonical stair validation now checks that each flight's width-expanded plan footprint and each intermediate landing rectangle fit within the declared upper-floor opening envelope. This is a deterministic 2D containment check only; it does not calculate slab structure, exact polygonal void subtraction, headroom or building-code compliance.
When a canonical stair update increases width, the command layer expands the axis-aligned opening envelope around the resulting flight and landing footprints before validation. It never silently repairs a manually narrowed opening.

## Preliminary wall quantities

`calculateWallQuantityTakeoff` reports each wall's centreline length, thickness, height, gross prism volume, hosted opening deductions and net volume in cubic metres. It is deterministic and validates host references and dimensions. It is intentionally a preliminary per-wall run estimate: overlapping wall junctions may be counted more than once, and finishes, waste, lintels, reinforcement, mortar and procurement factors are excluded. It must not be treated as a certified BOQ.

## Wall finish-area schedule and opening validation

The preliminary wall takeoff also reports gross face area, hosted opening face deductions, net one-face area and both-face net area in square metres. It rejects hosted opening rectangles that overlap in both baseline and vertical intervals; edge-touching and vertically separated openings are permitted. The output remains a per-wall approximation: wall junction overlap, opening reveals/returns, material-specific finish sides, waste and applicable BOQ rules are not modelled.


## Deterministic room area schedule

`calculateRoomAreaSchedule` consumes authored canonical room polygons and reports net plan area and boundary perimeter per room and storey. Multiple disjoint outer regions are summed; hole areas are deducted and hole boundaries contribute to perimeter. Legacy single-boundary rooms remain supported. The function is renderer-independent and deterministic; it does not infer semantic rooms from wall topology or independently replace the canonical polygon validation pipeline. Reported area is geometric plan area, not a jurisdiction-specific statutory, carpet, built-up or saleable area calculation.


## Room schedule export boundary

The room schedule CSV adapter serializes the deterministic domain schedule without re-deriving geometry in the UI. It emits stable columns, locale-independent three-decimal values, RFC-style quoted text fields and an area-basis disclosure. Browser download is a presentation adapter; the domain schedule remains independently testable and authoritative for the exported values. The exported geometric area is not a jurisdiction-specific statutory, carpet, built-up or saleable area definition.

## Structural primitive domain foundation

The structural-model module defines renderer-neutral metric rectangular column, straight prismatic beam and rectangular foundation-envelope records. Its validator checks cross-kind ID uniqueness, storey references, finite placement/elevation, positive dimensions, supported foundation categories and non-degenerate beam baselines. Its quantity schedule derives deterministic prism volumes and stable sorted rows without mutating source geometry.

This module is deliberately isolated from BuildingModel at this stage: it is not persisted, editable in the UI, rendered, or included in project autosave. The foundation geometry is a simplified envelope, not footing design or soil contact analysis. The schedule is a geometric quantity estimate only. There are no member connections, load paths, material strengths, load combinations, reinforcement, stability checks, deflection checks or jurisdictional code checks. No structural safety or construction suitability may be inferred from these primitives.

## Canonical structural model integration

The optional structural field on BuildingModel preserves compatibility with existing saved projects and the demo fixture. The structural model stores metric rectangular columns, straight prismatic beams and rectangular foundation envelopes. Structural set/clear commands are atomic; their payloads are deep-cloned and inverse commands support undo/redo. Validation checks primitive geometry and storey references, prevents structural IDs from colliding with existing architectural IDs, and blocks deletion of referenced storeys.

Project schema version 1 accepts the optional structural member collections and validates their shape and geometry during restoration. The app autosaves these members through the same canonical project snapshot. The 2D plan shows column/foundation footprints and beam baselines; the 3D scene renders prism envelopes. Basic project-panel actions add starter members at the active storey's wall-bounds centre and remove them.

The current placement actions are scaffolding, not a complete structural editor: there is no pointer-based placement, snapping, member selection, dimension inspector, node/member connectivity, support conditions, load cases, materials, analysis, reinforcement or code-compliance validation. Foundation rectangles are envelopes only, not footing/raft structural designs or soil-contact models. Neither geometric validation nor quantity estimates indicate construction safety.

## Structural member inspector and quantity export

The project-panel inspector edits metric structural placement and dimensions through canonical structural set commands. Column fields include plan centre, rectangular section, height, base elevation and rotation; beam fields include both endpoints, width/depth and base elevation; foundation fields include plan centre, envelope dimensions, thickness, base elevation and rotation. Numeric drafts commit on blur; invalid model updates are rejected by the domain validator and the previous value is restored. Successful edits are undoable and autosaved.

The structural quantity CSV adapter serializes the deterministic primitive volume schedule as stable per-element rows plus a total, with locale-independent three-decimal formatting and escaped identifiers. It reports geometric envelope volume only, not unioned solids or a certified BOQ.

## Structural connectivity screening

`diagnoseStructuralConnectivity` is a renderer-independent, deterministic screening function. It checks whether each beam plan endpoint falls within an oriented column rectangle while the beam and column vertical intervals overlap within a configurable metric tolerance. It also checks whether each column footprint overlaps an oriented foundation envelope whose top elevation meets the column base elevation within that tolerance. Rotated rectangles use a separating-axis test; point-in-footprint checks use the same local axes. The default tolerance is 0.02 m and invalid negative/non-finite tolerances are rejected.

The UI presents diagnostics as geometric support-gap warnings. This is not a structural connectivity graph or analysis engine: it omits member nodes/offsets, rigid joints, load paths, supports/fixity, materials, stiffness, loads/combinations, force transfer, stability, deflection, soil bearing and code provisions. False positives and false negatives are possible because the current primitives are simplified envelopes. A clean result is not evidence of structural adequacy or construction safety.

## Multi-storey column continuity screening

The connectivity screen recognizes a column directly supported by a foundation envelope or by a lower column whose top elevation contacts the current column base and whose oriented plan footprint overlaps it within the configured tolerance. This avoids incorrectly treating every upper-storey column as unsupported merely because it has no direct foundation. It flags unsupported bases when neither geometric contact exists. The test is deliberately local and pairwise; it does not infer a complete structural frame, transfer forces, evaluate eccentricity/capacity, or validate detailing and code requirements.


## Structural placement interaction

The 2D plan editor supports click placement of columns and isolated foundation envelopes and two-point beam baselines. Placement uses the plan coordinate transform and existing wall-segment snap helper; all changes are committed through the canonical structural edit command, preserving validation, undo/redo and browser-local autosave. Default dimensions are conceptual placeholders. Selection feedback is currently lightweight; dedicated member drag editing, node/connection entities and engineering analysis are separate milestones.


## Structural plan selection and editing

Structural primitives can be selected and translated in the 2D plan. A drag previews a whole-member translation and commits a single canonical `structural.set` edit on pointer release. Beam endpoints are translated together, preserving baseline direction and length. The inspector edits plan coordinates and basic width/depth values and supports deletion. The canonical structural model validator remains authoritative; this interaction does not infer joints, supports or load paths. Grid/node/endpoint snapping and connected-member propagation are not yet implemented.


## Structural topology data

`StructuralModel` may contain optional `nodes`, `connections` and `supports`. Nodes carry storey, plan coordinates and elevation. Connections attach one member end to one node and label the idealized joint as rigid, pinned or semi-rigid. Supports constrain explicit translational/rotational degrees of freedom (`ux`, `uy`, `uz`, `rx`, `ry`, `rz`). Validation enforces referential integrity and 2D attachment coincidence but does not derive physical stiffness or solve structural response. These records are persisted and deep-cloned with the model.


## Interactive structural topology authoring

The plan editor can create nodes at beam start/end, column base/top and foundation centre, adding explicit connection records with a user-selected rigid/pinned/semi-rigid idealization. Nodes render as selectable plan markers. Their inspector edits connection type and can add/remove fixed, pinned or roller support presets represented by six boolean DOF restraints. Member deletion prunes dependent connections and orphaned nodes/supports. Moving a connected member is intentionally blocked rather than silently leaving dangling/misaligned topology. These controls do not provide physical connection design or analysis.


## Structural material and loading data

Members may optionally reference user-defined materials carrying SI density (kg/m³), elastic modulus (Pa), Poisson ratio and optional strength properties (Pa). Load cases contain global XYZ vectors: point force in N, distributed force in N/m (member target only), and moment in N·m. Combinations apply explicit scalar factors to load-case IDs. Validation enforces finite units-aware data and referential integrity, but values and factors are user inputs. The model does not infer self-weight, wind/seismic actions, design combinations or material code values and does not solve structural response.


## Materials and loads editor

`StructuralDataPanel` exposes user-defined SI material entry, member material assignment, categorized load-case creation, node force/moment entry, member distributed-force entry, and load-combination factor assembly. Values flow through `structural.set`, so domain validation, undo/redo and local project persistence remain authoritative. The panel deliberately provides no default code grades or load factors. It is an input editor only; there is no solver invocation or code design check.


## Analysis engine decision boundary

See `docs/ANALYSIS_ENGINE_EVALUATION.md`. Awatif 3.4.0 is the preferred MIT-licensed candidate for a contained linear-static 3D frame prototype, but is not yet integrated. A valid adapter requires explicit section properties, consistent centreline/joint elevations, shared node connectivity, load application semantics and independent benchmark tests. The platform must reject unsupported member/load types and report instability rather than masking it.


## Analytical section properties

`StructuralSection` stores explicit SI properties (A), (I_y), (I_z) and (J), plus user-provided source/provenance. Columns and beams may reference a section ID. The editor does not derive section properties from the visible width/depth envelopes because local-axis orientation and real section geometry must be authoritative. These values are ready for future frame-analysis mapping but are not currently consumed by a solver.


## Section properties and vertical connectivity

`StructuralSection` stores area (m²), second moments Iy/Iz (m⁴), torsional constant J (m⁴) and source text. Columns and beams may reference a section ID. These are explicit user-supplied values; the app does not derive section properties from envelope dimensions. Member-end topology validation compares plan position and elevation within 0.02 m. Column top connections may target a node on a different storey, but still must coincide in 3D. This is a modelling consistency check, not a load-path or structural adequacy check.


## Hosted opening schedule

`calculateOpeningSchedule` derives rows from `BuildingModel.openings` and their host walls. It reports opening rectangular area (width × height), sill/head heights, host/storey identity and aggregate door/window counts and areas. `openingScheduleToCsv` uses locale-independent three-decimal values, CSV escaping and an explicit `authored-hosted-opening-rectangle` basis. It does not infer door/window product specifications, frame/reveal deductions, glazing U-values, hardware or installation waste.


## Structural analysis readiness boundary

The `structural-analysis-readiness` domain adapter is a conservative preflight only. It delegates model integrity checks to `validateStructuralModel`, then requires explicit material and analytical section references, one node attachment for each beam/column end, rigid or pinned connection idealizations, explicit supports, and supported distributed-load targets. It sorts diagnostics deterministically and distinguishes blockers from warnings. It does not assemble or solve a stiffness system, infer material/section values, calculate support reactions or member forces, detect mechanisms, or establish structural adequacy. A support record is not a stability proof; a future solver must perform a numerical rank/mechanism check and be independently benchmarked before results can be exposed.


The structural analysis readiness preflight is surfaced in `StructuralDataPanel` beside material, section and load authoring. Blockers and warnings are visible to the user and are derived from the current canonical building levels and structural model on render. The gate blocks empty frame models, missing member data/end links, unsupported joint/load assumptions, and supports that are not attached to any frame-connected node. This remains a preflight contract only; it must not be presented as solver output or structural certification.


## Deterministic structural frame input adapter

`buildStructuralFrameInput` converts validated plan X / elevation / plan Z geometry to global X / Y / Z metres. It emits only beam/column nodes connected through explicit member-end connection IDs, maps user-supplied SI material/section properties, support restraints and global load records, and computes element lengths plus a deterministic provisional right-handed local basis. It rejects disconnected nodal loads and refuses pinned/semi-rigid connection labels because per-axis releases and rotational spring stiffness are not modelled. The adapter does not invoke a solver, merge coincident nodes, snap geometry, expand combinations, assemble stiffness, calculate response, detect mechanisms or establish structural adequacy. The exact solver must be independently checked against this coordinate/local-axis contract before integration. See `docs/STRUCTURAL_FRAME_INPUT_CONTRACT.md`.


## Integrated nested room topology and per-storey coverage

The room-topology adapter now feeds bounded faces through the nested-ring normalizer. It permits valid shared edges between adjacent faces, but continues to reject point contacts and touching/crossing nested rings. Even-odd nesting produces outer/hole regions and depth-two islands; this remains geometric classification only. Generated room labels do not infer room use or courtyard intent. If a storey has explicit `floorRegions`, extracted rooms are checked against that domain and uncovered/outside/overlap areas are returned. Room resolution now prefers authored rooms independently per storey and derives only storeys without authored rooms. No target floor boundary is inferred from walls or site bounds.


## Room coverage editor integration

The active-storey floor-region inspector now uses the domain-level `validateLevelRoomCoverage` API rather than validating only manually authored room records. This means a storey with no authored rooms can display coverage based on derived wall topology, while a partially authored multi-storey building still uses topology fallback only on un-authored levels. The panel labels its source and displays uncovered/outside/overlap area plus extraction diagnostics. It remains a planar geometry check against an explicitly authored floor domain, not a statutory area or compliance statement.


## Deterministic member self-weight generation

The structural data panel can create or refresh a reserved dead-load case for beam and column self-weight. For each frame member it uses the authored material density (kg/m³), analytical section area (m²) and gravity magnitude (m/s²) to calculate a uniform line load (N/m), applied in global negative Y. The default gravity is 9.80665 m/s² and remains editable. Stable load IDs make refresh deterministic; only the generated case is replaced, while other load cases are preserved. Generation requires valid material and section assignments for every beam/column and fails atomically otherwise. Foundation envelopes and non-frame building components are excluded. This is not a complete building dead-load generator, code-prescribed action model, load combination generator or analysis result.


## Stacked stair path disambiguation

`stairProgressAt` collects all valid stair candidates at a plan coordinate. When the camera floor elevation is supplied, candidates are sorted by absolute difference between the candidate stair elevation and camera elevation, then by stable stair ID/progress. `WalkthroughControls` supplies the current camera floor elevation (camera Y minus eye height) on each query. This avoids selecting a stair on another storey when separate stair connections overlap in plan. A regression test covers identical plan-space paths on ground→first and first→attic storeys. It does not replace 3D stair-solid collision or manual browser acceptance.


## Structural library lifecycle

The structural data panel supports editing existing material and analytical section properties in place, retaining their stable IDs so member assignments continue to reference the same records. Load cases can be renamed and recategorized while preserving their load vectors. Deletion is handled by pure immutable domain helpers: materials assigned to columns/beams/foundations, sections assigned to beams/columns, and load cases referenced by combinations are protected from deletion. Unused definitions and combinations can be removed. These are project-local user-authored libraries; no external catalogue values or jurisdiction-specific design properties are supplied or certified.


## Distributed frame-member loads

The structural readiness preflight and frame-input DTO support explicit distributed-force records on both beam and column members. The adapter preserves the global XYZ vector as authored and does not transform it into local axes or infer tributary loads. The deterministic member self-weight generator uses assigned material density, section area and explicit gravity to create global negative-Y line loads for beams and columns. Foundations and non-frame components remain outside this generator and frame formulation.


## Generated member self-weight refresh safety

The deterministic member self-weight helper uses a reserved `self-weight:<memberId>` load-ID namespace. Refresh replaces only records in that namespace, preserves other user-authored loads in the same generated dead-load case, and rejects malformed records that claim the reserved prefix. The UI explicitly communicates that other authored loads in the case are retained. This protects data during refresh; it does not validate load combinations or establish a complete building dead-load model.


## Structural frame DTO load-case semantics

`buildStructuralFrameInput` now carries nodal and member-targeted actions within their original load-case records and preserves load-combination IDs/factors as explicit, unexpanded data. The DTO no longer flattens member actions onto elements, which previously discarded their load-case identity. Global components remain global; no solver-specific local transformation or combination expansion is implied.


## Storey authoring and lifecycle

Storey metadata and lifecycle edits are part of the canonical building edit command system. The project explorer supports creating a storey above the current highest declared datum, editing name/base elevation/floor-to-floor metadata, and removing a truly empty storey. Elevation datums are unique within 1e-6 m; elevation changes revalidate every modeled stair before commit. Storey deletion is rejected while walls, rooms, floor domains, stairs, structural members or structural nodes reference it. The command history provides undo/redo. See `docs/STOREY_AUTHORING.md` for the full contract and limitations.


## Storey datum and structural geometry coupling

Structural member base elevations and structural node elevations are explicit model values, not live offsets derived from the owning storey. Until a coordinated propagation command updates member geometry, connected nodes and related constraints atomically, changing a storey datum while structural elements/nodes reference it is blocked in both UI and domain commands. Name and floor-to-floor metadata edits remain available and do not needlessly revalidate legacy stair geometry.


## Structural frame member orientation and end releases

The canonical frame-member model optionally stores `localAxisRollRadians` for beams and columns. The structural inspector presents this as degrees and converts at the UI boundary. The frame adapter constructs a deterministic right-handed base frame, then applies a right-handed rotation about local +X. Each structural connection may carry explicit local rotational release flags (`rx` torsion, `ry`/`rz` flexure). Missing release flags mean fully restrained rotations. A generic pinned label is never translated into an assumed release pattern; it requires explicit release flags. These DTO semantics are not yet verified against an integrated solver, and translational releases/semi-rigid spring stiffness remain unsupported.


## Coordinated storey datum propagation

A `level.update` elevation edit computes one datum delta and applies it in a single immutable command. Structural nodes on the edited level move by that delta; beams and foundations assigned to the level move their absolute base elevations. Columns move their base elevation and recompute their height against a connected top node, allowing a lower-storey datum to move while an upper-storey joint remains anchored. The complete candidate is revalidated before commit. A non-positive column height, invalid connection or stair-rise mismatch rejects the entire transaction. The inverse stores the exact prior structural model snapshot to guarantee exact undo rather than relying on floating-point inverse arithmetic. Architectural wall heights and plan geometry are not silently changed.


## Bulk storey reassignment

The `level.reassign` domain command moves explicitly selected walls, rooms, structural members and structural nodes from one existing storey to another. It shifts structural absolute elevations by the storey datum delta, preserves connected column top-node geometry by adjusting column height, and validates the entire resulting structural model before returning a new immutable snapshot. Partial structural moves that disconnect a beam endpoint or violate node/member elevation are rejected. Openings follow copied/moved host-wall IDs; stairs are excluded because their two-storey relationship needs a separate explicit policy. The command is implemented at the domain layer; bulk selection/preview UI is not yet present.


## Structural solver reference verification boundary

The experimental frame solver is checked against independently coded closed-form oracles and separately sourced beam-reference equations. The reference fixtures live in `docs/STRUCTURAL_REFERENCE_BENCHMARKS.md`; solver tests compare support reactions and member-end actions for selected simply supported and fixed-fixed uniform-load cases. The fixture assumptions explicitly map plan X/elevation Y/plan Z into global X/Y/Z and use SI units.

Reference fixtures are test-only. They do not participate in runtime calculations, do not generate design loads and do not establish structural adequacy. Independent comparison against a second solver, broader frame/portal/multi-storey benchmarks and qualified review remain separate gates.


## Room coverage multipolygon collection invariants (2026-11-12)

`validateRoomBoundaryCoverage` validates every ring before building polygon-set unions. A target floor domain and each individual room's region collection must not contain positive-area overlap between their member polygons. The validator compares the sum of the validated region areas with the area of their union and rejects an overlap larger than `max(tolerance.area, summedRegionArea × 1e-9)`. This prevents overlapping target regions from being double-counted and prevents overlapping subregions inside one room from being silently normalized away.

Regions that share an edge without overlapping area remain valid. A separate island region strictly contained by a parent region's hole also remains valid because the island occupies void area rather than parent material. Overlap between different room IDs is still reported by the existing `ROOM_OVERLAP` coverage diagnostic. The union geometry is used for target area, uncovered-area and outside-area calculations only after collection validation succeeds.

This is planar area/topology validation, not semantic room assignment, wall-thickness compensation or a building-code check. No new dependency was introduced; the existing pinned `polyclip-ts` polygon-set operation is reused.


## Finite-height joined wall collision (2026-11-13)

The wall collision snapshot is built from the opening-aware vertical bands returned by `buildWallOpeningVolume`. Before a snapshot is published, the geometry layer validates each band's polygon regions against the matching extruded solid metadata, checks layer order/contiguity and volume accounting, and calls `stitchWallOpeningVolume` to construct and validate the external edge-closed boundary. The snapshot copies and freezes the validated plan regions so a later edit cannot mutate an in-flight collision query.

`queryWallSolidCylinderCollision` models a vertically oriented circular cylinder with constant plan radius and finite height, translated linearly between two poses. For each wall band it solves the exact parameter interval in which the body's vertical interval overlaps that band's elevation interval, clips the plan path to that same parameter interval, and delegates continuous plan-space swept-disc testing to `queryWallRegionCollision`. This preserves joined L/T/cross regions, holes, hosted door voids and window sill/head material while avoiding collisions with wall bands wholly above or below the body.

The query is exact for this explicitly defined vertical-cylinder model against vertical prismatic wall bands, subject to the geometry tolerance contract. It is not a rounded capsule: cap taper, stair/handrail collision and arbitrary non-prismatic solids require separate geometry. Horizontal floor slabs, single-plane roofs and horizontal ceilings use separate finite-solid adapters. The query is integrated into the walkthrough controller through finite-height body sweeps across every storey's cached wall-solid model. No runtime dependency was added.


## Parametric storey slab thickness

`Level.slabThickness` is an optional positive metre value. The 3D floor slab uses the storey's explicit `floorRegions` (outer rings, courtyard holes and stair-opening voids) and extrudes them downward from the storey elevation by this thickness. When the field is absent, the renderer preserves the legacy 0.18 m display thickness; project schema version 1 remains backward-compatible. The storey properties panel edits the value through the canonical `level.update` command, so undo/redo and immutable project snapshots retain it. Storey duplication copies an explicitly authored thickness.

This is parametric architectural display geometry only. It does not calculate reinforcement, one-way/two-way action, punching shear, deflection, bearing, fire rating, waterproofing, construction joints, edge support or code compliance. Independent slab objects, local thickness zones, openings other than existing floor-region/stair voids, structural load transfer and qualified engineering review remain separate work.


## Parametric single-plane roofs

The optional `BuildingModel.roofs` collection stores stable-ID roof planes attached to a storey. Each roof has one or more explicit plan regions (outer rings plus holes), a plan origin, a storey-relative elevation offset, independent X/Z rise gradients and positive thickness measured normal to the top plane. The top elevation is evaluated as:

\[y = y_{level} + h_0 + s_x(x-x_0) + s_z(z-z_0)\]

The renderer derives a Three.js extrusion from each polygon region and maps extrusion depth along the plane's downward unit normal. Roof rings are validated before use; positive-area overlap between regions is rejected, while shared edges and islands nested inside explicit holes remain valid. Meshes are disposable views; the canonical roof parameters and polygon rings remain renderer-independent. Roof edits use immutable commands/history, version-1 local project persistence and storey duplication with ID remapping.

The initial footprint copies explicit `Level.floorRegions` when available. If absent, the UI uses a deterministic axis-aligned rectangle around the active storey's exterior-wall endpoints expanded by half the largest selected wall thickness; this is a convenience envelope, not a survey or eaves/setback calculation. The current roof is a single plane only. Plan-pointer footprint editing, gable/hip/multi-plane assemblies, ridges/valleys, roof openings, fascia/soffit, gutters, drainage, suspended ceiling/finish assemblies, multi-plane roof collision, structural framing/load transfer, wind/snow design, waterproofing and code validation remain outstanding. No compliance is inferred.


## Horizontal floor-slab collision

`buildFloorSlabCollisionModel` derives the same horizontal slab plan material used by the 3D floor renderer. An explicit `Level.floorRegions` collection is authoritative; when it is absent, the deterministic wall-endpoint envelope matches the renderer's fallback. A single/collinear wall set has no 2D slab footprint and yields no fallback slab rather than a zero-area solid. The slab top is the storey elevation and the underside is `elevation - slabThickness` (legacy display default 0.18 m).

The geometry adapter validates simple outer/hole rings, rejects positive-area overlap between authored regions while allowing shared edges, unions adjacent regions, and subtracts each destination-storey's axis-aligned stair opening bounds with the pinned `polyclip-ts` boolean engine. An opening must be fully contained in the floor domain; overlapping openings and openings that cut through an existing courtyard void are rejected. The resulting polygon-with-holes regions are extruded through `extrudeWallRegions`, which checks closed two-manifold edge incidence before the collision model is published.

`queryFloorSlabCylinderCollision` clips a finite-height vertical-cylinder sweep to the strict positive-overlap interval between the body span and the slab's vertical band, then uses continuous swept-disc collision against the canonical slab regions. Exact contact with the top face (standing on a floor) or underside (body immediately below a slab) is not penetration. Courtyard and stairwell holes remain traversable only when the complete circular plan footprint clears their boundaries.

The walkthrough checks every storey's slab model during each bounded movement substep, including while traversing stairs. Wall and slab models are cached by immutable `BuildingModel` identity; replacing a project snapshot rebuilds both. Invalid floor topology or stair-opening geometry fails closed. The renderer now consumes the same validated, boolean-subtracted regions so displayed stair openings and collision openings do not drift.

This floor-slab adapter covers horizontal storey slabs only. Separate adapters cover single-plane sloped roofs and horizontal ceiling solids. Stair treads/risers, landings, handrails, non-planar overhead solids and rounded capsule end-caps remain distinct geometry work; structural slab design, waterproofing, fire-egress and accessibility compliance are not inferred. Browser/device acceptance remains a separate release gate.


## Sloped roof solid collision (2026-11-15)

The walkthrough roof collision adapter reconstructs each canonical single-plane `RoofSurface` at its owning storey elevation. It validates outer/hole rings and cross-region overlap, triangulates each polygon-with-holes using the already-installed Three.js r179 `ShapeUtils.triangulateShape` (Earcut) API, verifies that summed triangle area equals the canonical plan area, and extrudes each triangle along the exact roof normal by the configured normal thickness. The six vertices of each resulting triangular prism are the support set of that convex solid.

For each movement substep, the controller's finite-height vertical cylinder is swept continuously along its 3D line segment. The swept body is the Minkowski sum of the vertical cylinder and the movement segment. A deterministic GJK support-mapping query tests that convex swept body against each convex triangular roof prism; it is not reduced to endpoint poses or fixed sampling. A plan/height AABB is used only as a conservative broad-phase rejection. The roof collision snapshot is cached by immutable `BuildingModel` identity and invalid/unsupported roof geometry fails closed.

The body is shrunk once by the explicit linear geometry tolerance before GJK so mere roof-face contact is treated as non-penetrating, matching the slab collision contract. GJK uses a smaller scale-aware numerical tolerance in a prism-centred local frame; it does not apply the contact margin a second time, and large plan translations do not inflate the numerical tolerance. The model supports disconnected regions, courtyard holes and nested islands represented as separate regions. Walkthrough rendering shows roof solids translucently so overhead collision geometry is not invisible.

Three.js is an existing declared dependency (`three@^0.179.1`); its r179 `ShapeUtils` implementation delegates to Earcut and is covered by the upstream MIT licence. No new package or copied third-party source was added. The collision model stores plain numeric vertices, not Three.js scene objects.

This is exact for the explicitly modelled single-plane, constant-normal-thickness triangular-prism roof solid and linearly swept vertical-cylinder body, subject to the declared tolerance and GJK's fail-closed iteration policy. The shared convex support-mapping core is also used for stair treads, risers, landings, circular handrails and posts. This roof-specific query does not cover horizontal ceilings (handled by the ceiling adapter), roof openings, gable/hip/multi-plane assemblies, landing-perimeter guards, arbitrary curved surfaces or rounded capsule end-caps. It is not a roof framing, drainage, wind/snow, waterproofing, structural or building-code check. Browser/device acceptance and large-model profiling remain outstanding.


## Stair tread, landing and guard-solid collision (2026-11-15)

Landing transfer openings are derived from the exact axis-aligned plan rectangles used by the lower, intermediate and upper landing boxes. Liang–Barsky clipping subtracts those intervals from each flight-side rail; post centres inside a landing rectangle are omitted. This prevents a rail from passing through the landing's walkable footprint. It does not add landing-perimeter guardrails.

The stair collision builder derives oriented tread and riser parallelepipeds, intermediate/end landing boxes, and finite circular handrail/post cylinders from the canonical StairConnection and storey elevations. Dimensions used by collision are exported as shared constants and consumed by StairMesh, so visual and collision envelopes do not drift through duplicated literals. Diagonal riser placement uses the full flight direction in X and Z.

All shapes use the shared deterministic convex support-mapping API. Boxes use three half-edge support vectors; rails and posts use exact analytic finite-cylinder support functions (the low-polygon Three.js cylinders remain visual approximations). The finite-height vertical controller cylinder is swept continuously against each convex solid with GJK and a conservative AABB broad phase. Models are cached by immutable BuildingModel identity; malformed stair geometry fails closed.

The current walkthrough uses an analytic stair-progress elevation path, not rigid-body step-up simulation. Therefore, while either endpoint of a movement substep is on a validated stair/landing path, that stair's treads, risers and landing solids are treated as walkable support surfaces; its rails and posts remain blocking. Outside the active path, all stair solids block. This avoids the controller colliding with the very treads it is meant to traverse, but is not a general-purpose physics solver.

Flight-side rails/posts and landing-perimeter guard rails/posts are produced by renderer-neutral segment builders shared by StairMesh and the collision model. Rails are clipped against the same axis-aligned lower, intermediate and upper landing footprints used by the landing solids; posts whose centres lie inside those footprints are omitted so the visible and collision stair paths have identical traversable connection gaps. Lower and upper landing perimeter rails are clipped at their connected floor-side flight corridors, extended through the end-landing footprint; intermediate landing rails are clipped only where actual flight corridors cross the perimeter, leaving unconnected edges guarded. This is geometric collision/rendering only; it does not establish a jurisdictional guard height, opening limit, load capacity or code-compliant stairwell-edge closure. Exact polygonal stairwell openings and horizontal ceiling/overhead clearance solids are implemented in the active stack; rounded capsule end-caps and browser/device acceptance remain outstanding. No handrail, guard, headroom, fire-egress, accessibility or building-code compliance is claimed; applicable standards and qualified review are required.


## Exact polygonal stairwell slab openings (2026-11-15)

The upper-storey slab cutout is now derived from the canonical stair geometry instead of subtracting the legacy axis-aligned openingBounds rectangle. The cutout is the boolean union of oriented flight-corridor polygons (including the rail-centreline side offset) and the lower, intermediate and upper landing rectangles used by the stair collision/rendering model. The shared buildStairOpeningFootprintRegions function validates the stair/storey rise and ensures every generated polygon remains inside the legacy bounds envelope.

The slab adapter unions those footprints with the existing polyclip-ts boolean engine, verifies the complete union is contained in the destination floor domain, rejects positive-area overlap with other stair openings, then subtracts the exact union before closed-solid extrusion. The renderer and walkthrough consume the same resulting slab regions. Diagonal stairs therefore no longer remove the unused corners of their axis-aligned bounding box. Legacy projects need no schema migration: openingBounds remains a validation envelope and old single-flight stairs are normalized by the existing fallback flight model.

This is exact for the currently authored straight flight corridors and axis-aligned landing boxes, subject to the declared geometry tolerance. It does not provide arbitrary user-authored polygonal void editing, multi-plane/curved stair geometry, ceiling/headroom collision or code validation. No stair, guard, fire-egress, accessibility or construction-code compliance is claimed.



## Parametric horizontal ceilings and overhead collision

`CeilingSurface` is a canonical, renderer-independent building element owned by one storey. Its `elevationOffset` is the visible soffit height above that storey's elevation datum; positive `thickness` extends upward from the soffit. Its plan footprint is a set of polygon regions with explicit holes, so disconnected ceiling areas, courtyards and service voids are represented without inventing geometry.

The walkthrough adapter maps the horizontal ceiling to the existing validated planar-prism pipeline with zero X/Z slope and a top-plane offset of `elevationOffset + thickness`. The existing Three.js r179 ShapeUtils/Earcut triangulation and convex swept-cylinder GJK query are reused. This keeps hole handling, triangle-area conservation, continuous sweeps, contact tolerance and immutable-snapshot caching consistent with sloped roofs. Invalid ceiling topology fails closed.

The 3D ceiling mesh is derived from the same canonical region rings, soffit datum and thickness. Commands deep-clone region rings, validate region simplicity and positive-area disjointness, preserve undo/redo, persist optional ceiling collections, remap ceiling IDs during storey duplication and prevent deletion of a storey that still owns a ceiling.

The controller's fixed finite-height vertical body is used as a geometric clearance envelope. This blocks movement that penetrates a ceiling during horizontal or vertical sweeps, including a stair climb beneath a low ceiling. It is not a statutory stair-headroom measurement, a rigid-body physics engine, or a fire/accessibility/code-compliance check. Ceiling finishes, suspended grids, service penetrations, arbitrary editable openings, acoustic/thermal performance and structural support design remain separate systems.


## Parametric ceiling service openings (2026-11-17)

`CeilingSurface.openings` stores stable-ID rectangular plan penetrations (centre, width, depth, rotation in radians). `buildCeilingPlanRegions` is the shared deterministic material-domain builder: it validates outer/hole rings, rejects positive-area footprint overlap, verifies each opening is fully contained in material, rejects positive-area opening overlap, and subtracts the opening union using the existing `polyclip-ts` boolean operations. It returns normalized, stably ordered plan regions.

Both `CeilingMesh` and `buildCeilingSolidCollisionModel` consume that exact normalized plan result. The renderer therefore does not independently approximate a cutout, and walkthrough collision cannot disagree with the visible opening. Domain edits are immutable `ceiling.update` snapshots; nested opening IDs are validated globally and remapped during storey duplication. Local project decoding validates the same boolean result before accepting persisted geometry. No dependency was added.

This increment models only rectangular geometric penetrations. It does not route services, specify sleeves/fire-stopping, validate fire/acoustic/structural performance, or establish code compliance. Arbitrary polygonal openings and pointer-driven drawing remain future work. CI and browser acceptance status are recorded in the implementation status and PR.


### Boolean-kernel dependency review

`polyclip-ts@0.16.8` is an existing exact-version direct dependency, upstreamed at `github.com/luizbarboza/polyclip-ts`, with an MIT license declaration. It is suitable for the current planar polygon-set operations, but external package-health data flags low/inactive maintenance. The application therefore isolates it behind the deterministic `buildCeilingPlanRegions` boundary and maintains project-owned topology/area/collision regressions; no source is vendored. Treat the maintenance status as a tracked dependency risk and review a maintained alternative before adding arbitrary free-form service penetrations or more complex CAD topology. [npm metadata](https://www.npmjs.com/package/polyclip-ts) · [Snyk package assessment](https://security.snyk.io/package/npm/polyclip-ts).


## Parametric hosted door leaves (2026-11-18)

A hosted door opening may optionally carry a DoorLeafSpec with hinge side (start/end), signed swing direction in the host wall's local vertical-axis convention, open angle in degrees (0 closed, 180 reversed), and positive leaf thickness. Legacy openings without this optional field remain traversable voids; windows cannot carry a door leaf.

buildDoorLeafCollisionModels derives an immutable world-space oriented box from the host wall baseline, storey elevation, opening dimensions and hinge/swing parameters. The same local-axis convention drives the 3D leaf mesh and 2D plan leaf line. Walkthrough collision sweeps the existing finite-height controller cylinder continuously against the oriented convex leaf via the project GJK support-mapping kernel. Wall material remains boolean-subtracted at the hosted opening, while the authored leaf is tested as a separate solid.

Door-leaf geometry is cached by immutable BuildingModel identity. Opening commands deep-clone nested leaf settings; validation, local persistence decoding and storey-independent IDs reject invalid hinge/swing values, angles outside 0–180 degrees, non-positive thickness, thickness greater than the host wall, and leaf metadata on windows. No dependency was added.

This is a geometric leaf panel only. Frames, hinges/hardware, thresholds, latching, door-frame tolerances, acoustic/fire ratings, egress widths and jurisdictional door compliance remain unimplemented and must not be inferred.

## Parametric hosted window assemblies

Hosted windows may optionally carry a fixed `WindowAssemblySpec` (frame width, frame depth and glazing thickness). `src/domain/window-assembly.ts` is the renderer-independent source for the four frame members, central glazing panel and oriented plan footprint. The plan editor and Three.js wall renderer consume these same derived dimensions. Assembly depth is constrained to the host wall thickness, and the remaining clear glazing aperture must stay positive. Door-leaf and window-assembly metadata are mutually exclusive.

The current walkthrough policy remains conservative: windows are not subtracted from the wall-solid collision volume, so the entire hosted window region remains opaque to navigation. The rendered glazing is not yet an operable/openable sash or a separately modelled impact-rated glass solid. This avoids a visual cut-out becoming a traversable hole until explicit window-operation and glazing-collision semantics are implemented.


## Joined-wall collision region-set validation (2026-11-19)

`validateWallRegionCollection` validates the complete polygon-region set once at the wall-collision snapshot boundary. It checks stable unique region IDs, each outer/hole ring and the stored region area, then compares the sum of individual material areas with the area of their polygon-set union. A positive-area overlap larger than `max(tolerance.area, summedMaterialArea × 1e-9)` is rejected before any collision snapshot is published.

Edge-adjacent regions remain valid because a shared boundary contributes no area. A disconnected island located inside a parent region's explicit hole also remains valid because it occupies void rather than parent material. This distinction preserves courtyard/nested-region semantics while preventing independently valid but overlapping regions from being treated as a valid joined wall set.

The boolean union runs only when `buildWallSolidCollisionModel` creates a new immutable snapshot. Per-frame movement queries continue using the validated frozen regions and do not repeat the collection union. The existing `polyclip-ts` dependency is reused; no dependency or copied third-party code was added.


## Numerical conditioning for planar geometry (2026-11-20)

- Signed ring area is evaluated relative to the first vertex, avoiding cancellation of large products when a small building footprint is stored in a large projected/georeferenced coordinate frame.
- Polygon boolean inputs for joined-wall region validation and room-boundary coverage are translated to a deterministic minimum-coordinate local origin before union/difference operations. Reported areas remain in square model units; no scale or unit conversion is applied.
- Segment-to-point distance and ray-crossing comparisons use segment-relative coordinates to avoid reconstructing large absolute coordinates during collision queries.
- The local origin is derived from the complete target/region set, so every geometry participating in one coverage comparison shares the same frame. Translation does not alter distances, areas, topology or canonical stored coordinates.
- These changes improve floating-point conditioning; they do not replace robust exact-predicate kernels or make arbitrary coordinate magnitudes safe. Input extent, finite-coordinate and tolerance validation remain required.


## Geometry tolerance contract

The shared `pointOnSegment` predicate evaluates the orientation determinant with an effective threshold of `max(areaTolerance, linearTolerance × segmentLength)`. This keeps units consistent: the determinant is in squared coordinate units, while the linear tolerance remains a physical perpendicular-distance allowance. The same predicate is used by segment-intersection classification, point-in-ring boundary detection and wall-network endpoint-on-baseline noding. A T-junction endpoint within the declared linear tolerance is represented by one shared graph node; an endpoint beyond tolerance remains disconnected. This is an extraction tolerance only: canonical authored wall coordinates are not rewritten, and editor snapping remains a separate UI operation.


## Finite-segment linear tolerance

The shared point-on-segment predicate uses Euclidean distance to the closest point on the finite segment, with projection clamped to the segment endpoints. Endpoint tolerance therefore forms circular caps; it is not an axis-aligned square around a vertex. The orientation determinant is only a dimensionally consistent early rejection, with the configured area tolerance retained as a conservative floor. Canonical coordinates are never snapped or rewritten by this predicate.


## Tolerance noding and source-coordinate preservation

Wall-network construction may select one existing endpoint as a deterministic representative when two finite-segment endpoints are within the declared Euclidean linear tolerance. The representative is applied only to the derived working graph; authored wall baseline coordinates remain unchanged. A snap is refused when it would collapse the working wall to the linear tolerance. This is topology noding, not a general editor snap or geometric repair facility.

## Local-origin conditioning for joined-wall panel unions (2026-11-24)

`unionWallOffsetPanels` now translates every validated offset panel into one deterministic minimum-coordinate local frame before the polygon boolean union. Region normalization, stable ring keys, and source-panel centroid attribution all operate in that same local frame. The returned outer and hole rings are translated back to canonical project coordinates only after attribution, while area and source IDs remain unchanged.

This closes a conditioning gap between the earlier room-coverage and collision-region validators (which already used a shared local origin) and the upstream wall-panel union. Large absolute/projected coordinates no longer needlessly enter the clipping kernel or the source-panel centroid average.

The translation cannot recover precision already lost while generating or storing world-coordinate panel vertices. Select a linear tolerance no smaller than the representable spacing at the largest absolute coordinate, and prefer project-local coordinates for fine detail. This is numerical conditioning, not arbitrary-precision geometry or survey accuracy.


## Shared nested-boundary tolerance predicate

`buildRegionsFromNestedRings` reuses the geometry core's `pointOnSegment` predicate when deciding whether a tolerance-classified endpoint touch belongs to an already shared edge. This keeps wall-network noding, strict hole clearance and nested-face adjacency on one physical linear-tolerance contract: a clamped Euclidean point-to-finite-segment distance with circular endpoint caps. A duplicated area-only orientation/bounding-box predicate is not used for adjacency decisions. Authored ring coordinates remain unchanged; the tolerance only governs classification.

## Unexpanded swept-wall clearance diagnostics (2026-11-26)

The wall-region collision query reports the physical Euclidean distance between the camera-centre sweep segment and each outer/hole boundary. A strict floating-point segment-crossing predicate returns zero only for an actual represented crossing, endpoint contact or collinear overlap; otherwise the shared clamped point-to-finite-segment distance supplies the minimum. The geometry tolerance is applied separately in the collision threshold (`distance <= radius + tolerance.linear`). Consequently, a tolerance-classified near contact may still be a collision while `minimumBoundaryDistance` remains the non-zero physical clearance. This diagnostic is based on JavaScript floating-point coordinates, not arbitrary-precision predicates.

## Oriented wall-shell edge validation

The post-opening wall boundary validator now checks orientation as well as undirected edge incidence. Every undirected shell edge must occur exactly twice: once in each direction. A pair of faces that both traverse a shared edge in the same direction is rejected even when its undirected incidence count is two and every vertex link appears locally cyclic.

This is a consistency check, not a proof that the shell is globally outward-oriented, self-intersection-free, or suitable for structural analysis. Geometric self-intersection and signed-volume/orientation checks remain separate validation work.


## Wall-shell component outward orientation

After edge-incidence, opposite-directed edge-use and vertex-link checks, the wall-shell validator now partitions faces into edge-connected components and computes a signed boundary volume for each component. Side quads are split into two oriented triangles; cap outer rings and hole rings are accumulated with their authored opposite winding, so courtyard voids subtract from the material volume while remaining part of the same connected boundary component.

The tetrahedral sum is evaluated relative to a deterministic component-local origin and accumulated with compensation. Each component must have a finite positive signed volume under the right-hand outward convention. This also prevents a disconnected inward-wound component from being hidden by the positive volume of another component. It is a floating-point orientation check, not a geometric self-intersection test or an arbitrary-precision proof.


## Wall-shell face self-intersection validation

After edge incidence, directed-edge consistency, vertex-link manifold checks and per-component outward signed-volume checks, `validateWallBoundaryShell` triangulates side quads and horizontal polygon-with-holes caps. Side quads use the same deterministic diagonal as signed-volume calculation; caps use the existing Three.js ShapeUtils/Earcut dependency with outer rings and holes normalized for triangulation and an area-preservation check. A sweep-and-prune AABB broad phase limits candidate pairs; triangle SAT checks face normals, edge cross-products and in-plane edge normals for transverse and coplanar overlap. Coordinates are translated to a pair-local origin for projection, and comparison allowance scales with local edge length rather than absolute world coordinates.

Pairs from the same source face and pairs sharing an exact vertex are excluded as expected local boundary contact. The check now covers non-adjacent side/side, cap/side and cap/cap triangle pairs, including disconnected component crossings and coplanar cap overlap. Non-local intersections between triangles sharing an exact vertex remain open, so this is not a complete mesh self-intersection proof. The result is a deterministic floating-point geometric diagnostic, not an arbitrary-precision or structural-compliance guarantee. No new dependency or copied third-party source was introduced; the existing MIT-licensed Three.js dependency is reused.


## CI toolchain and verification boundary

Application CI pins Node.js `22.23.5` and npm CLI `11.21.3` before dependency installation. The npm version is asserted in the workflow so a runner-image update cannot silently restore the npm 10.9.9 Arborist peer-resolution failure observed on 2026-12-01. CI then runs dependency audit, TypeScript typecheck, Vitest and the production build in that order. A green install or audit is not evidence that tests or the build passed; each stage is reported independently. Dependency graph reproducibility remains incomplete until a reviewed lockfile is committed and CI changes from `npm install` to `npm ci`.


## Cap triangulation validation boundary

Wall-shell cap triangulation is used only as a deterministic geometric validation representation. It does not replace the canonical polygon-with-holes cap data, alter rendered geometry or subtract courtyard voids from the authored model. Each cap is required to be horizontal at its declared elevation; triangulated area must match outer area minus hole areas within a scale-relative floating-point allowance. Independent mesh-oracle comparison and shared-vertex non-local intersection classification remain required.


## Strict TypeScript verification boundary

The application CI uses strict TypeScript with unused-local and unused-parameter checks enabled. Geometry helpers retain precise polygon-set return types, authored door openings use the canonical optional-leaf schema, and the walkthrough adapter passes the linear component of the shared geometry tolerance to the door-leaf query. These are compile-time/API-boundary corrections; they do not change authored geometry or collision policy.


## Adjacent-face contact exclusion

The cap-aware triangle pass receives the validated shell face-adjacency graph. Triangle pairs from source faces that share a topological shell edge are excluded as expected boundary contact, as are same-face triangulation pairs and exact shared-vertex pairs. This prevents a cap triangle from being reported as intersecting the side face that bounds it when cap triangulation and side-face segmentation differ. The trade-off is explicit: non-local intersections between triangles belonging to adjacent source faces are not classified by this incremental pass and remain part of the independent mesh-oracle/self-intersection work.


## T-junction endpoint projection under physical tolerance

When a wall endpoint is classified as touching the interior of another finite baseline within the declared linear tolerance, the derived wall graph uses the orthogonal projection onto that host baseline as the shared node. The branch's working endpoint is moved to that representative; authored source baselines remain immutable. Candidate projections are ordered by distance, coordinates and stable wall IDs so wall input order and endpoint direction do not change the result. Endpoint-cap contacts continue to use the existing deterministic endpoint representative, and points beyond tolerance are not welded. This prevents a tolerance-sized kink from propagating into offset panels and joined-wall collision geometry.


## T-junction branch panel side orientation

At a three-ray T node, the branch cap corners are now derived from the branch ray's own left normal. The join record is always stored relative to the ray pointing outward from the node; panel assembly performs the start/end reversal once when mapping that record to the baseline's local left/right sides. This keeps the branch panel winding simple for both edge endpoint directions and either host-baseline orientation. The host-face selection and unequal-thickness policy are unchanged.


## Regression expectation conventions for parametric geometry

- A closed door leaf at zero swing angle follows its host wall baseline in the wall's local direction, including vertical/rotated plan baselines.
- Undoing a removal restores the state immediately before removal; if the object had been edited before removal, the edited state is restored.
- Room coverage uncovered area is measured only over the explicit usable floor domain. A target hole is excluded from target area; an unassigned usable domain remains uncovered.
- Derived dimensions use numeric tolerances rather than exact binary floating-point equality.
- A body exactly touching a ceiling soffit is non-colliding under the existing open-contact policy; penetration into the solid is colliding.


## Automated verification evidence — 2026-12-02

On the final code-bearing geometry stack head (PR #301 head b90eb8b495e038d92e1f1f6b2748a637c9da727a), GitHub Actions run [#46809048672](https://github.com/codeforgeacademy28/spatial-home-studio/actions/runs/46809048672) completed successfully: dependency installation, audit, strict typecheck, 543/543 Vitest tests and production build (6.76 seconds). This is automated repository verification only; browser/device walkthrough acceptance and qualified engineering review remain separate.


## Nested room topology representation

Room coverage represents a courtyard or void as a hole on its containing region. Material islands inside that void are separate regions; those regions may themselves contain holes, allowing nested depth without introducing an ambiguous recursive ring type. The depth-two regression checks the outer material, an island ring within its courtyard, and an inner island within the island's void. This representation is a planar set model only: room identity/semantics remain explicit, and validation does not decide whether a region should be a room, corridor or exterior space.

## Nested room permutation invariants

Room coverage regressions vary cyclic ring start vertices, target region ordering, room ordering and a shared 1e9 coordinate translation. These transformations must not alter the planar material set or its area accounting. The tests retain explicit room IDs and compare coverage diagnostics; they do not infer room semantics or replace an independent geometry oracle.


## Independent room-area oracle

Nested-region coverage tests include a ring-local shoelace area calculation in the test suite. It independently derives outer-minus-hole material areas and their sum without calling the production polygon-boolean kernel. The oracle checks analytic fixture values and a large translated courtyard; it validates area accounting, not general polygon intersection or containment correctness.


## Independent room-area references

Room coverage regressions include a test-only local-frame shoelace oracle for a concave L-shaped floor domain partitioned into two rectangles. The oracle is separate from production polygon boolean/area helpers; it verifies analytic area accounting, not general polygon intersection correctness.


## Room coverage verification boundary

- Test-only local-frame shoelace references independently establish analytical area for concave L-shaped fixtures.
- A concave-notch regression distinguishes material assigned outside the target from uncovered target area and inter-room overlap.
- These analytical fixtures verify area accounting only; they are not a general independent polygon clipping, intersection, or containment implementation.

## Independent boundary-contact test oracle

Room coverage tests include a small test-only orientation/segment classifier to distinguish positive-length shared partition boundaries from proper transverse edge crossings. It is deliberately limited to exact integer-coordinate fixtures; it is not a replacement polygon clipping kernel and does not establish arbitrary floating-point robustness. Production coverage remains responsible for area, containment and tolerance policy.


## Boundary-contact oracle correction — 2026-12-09

The shared-partition fixture uses two collinear segments with positive-length overlap. A perpendicular segment crossing the interior is correctly classified as a proper crossing and must not be used as the shared-boundary negative case. The test-only predicate remains limited to exact-coordinate segment classification.


## Segment relation invariants

The shared `classifySegmentIntersection` primitive distinguishes `none`, endpoint/tolerance `touch`, proper `cross`, and positive-length collinear `overlap`. The relation is required to be invariant under swapping the two segments and reversing either segment's endpoints. The test-only permutation suite covers these transformations for exact crossings, endpoint contacts, collinear containment/partial overlap and near misses. This is a predicate contract, not a polygon clipping or wall-solid certification.


## Independent convex polygon overlap oracle — 2026-12-11

A test-only Sutherland–Hodgman clipper compares production room-coverage overlap area against an independently derived intersection for two convex, counter-clockwise triangles. The fixture's intersection is the right triangle with vertices (1,0), (4,0), (1,3), giving 4.5 square units. This oracle is intentionally restricted to convex clipping; it does not validate concave clipping, holes, arbitrary polygon sets or tolerance policy. No runtime geometry dependency is introduced.


## Independent convex coverage oracle extensions

The test-only convex clipping oracle now also covers containment without boundary crossings and edge-only adjacency. These fixtures distinguish positive-area overlap from zero-area shared boundaries. The oracle remains limited to convex CCW polygons; concave clipping, holes and tolerance-aware polygon-set differential checks remain open.


## Independent concave room-overlap oracle — 2026-12-13

A test-only analytic reference decomposes an orthogonal concave L-shaped room into two non-overlapping rectangles and intersects each with a clipping rectangle using interval arithmetic. The expected intersection is 1.25 square units. This checks the production room-overlap diagnostic without calling the production boolean kernel. The fixture is deliberately limited to this orthogonal decomposition; it is not a general concave clipping oracle and does not cover holes.


## Independent courtyard-hole overlap oracle — 2026-12-14

A test-only analytic reference decomposes a rectangular annulus into four disjoint rectangles and intersects each with a second rectangle using interval arithmetic. The fixture checks that only the portion inside annular material contributes to inter-room overlap (2 square units), while a separate island wholly inside the courtyard hole remains non-overlapping. This is a focused rectangular-hole reference, not a general polygon-with-holes clipping implementation. No runtime dependency or production geometry code is added.


## Non-rectangular courtyard oracle coverage

The room-coverage regression suite now includes an exact triangular courtyard hole with a separately assigned triangular island. The fixture derives its target area from the shoelace formula (100 − 18 + 0.5 = 82.5 square units) and repeats validation with reversed outer, hole and island winding. This is a test-only analytic fixture; it does not extend the production boolean algorithm or establish arbitrary polygon-with-hole clipping.


## Multi-region room coverage contract

A semantic room may own multiple disjoint polygon regions. Coverage validation must union those regions once, preserve holes as voids, and keep separately assigned islands as distinct room material. Regression fixtures cover a courtyard, an island in its void, and a disjoint annex assigned to the same semantic room. Input ordering must not change area diagnostics. This remains planar coverage validation, not semantic inference or wall-thickness compensation.


The room-coverage input contract requires counter-clockwise outer rings and clockwise holes. Equivalent-geometry invariance fixtures therefore rotate cyclic start vertices while preserving required winding; reversing winding is intentionally invalid input and must not be treated as accepted normalization.


## Triangular courtyard canonical winding and translation

The triangular courtyard fixture enforces the validator's canonical ring contract: material outer rings (including separately assigned islands) are counter-clockwise, while hole rings are clockwise. Metamorphic rotation changes only the cyclic start vertex and must not reverse winding. A 1e9 coordinate translation checks that the same 82.5-square-unit material set and coverage diagnostics are preserved. This is a regression contract for the existing planar representation, not a general arbitrary-polygon robustness proof.


## Geometry verification follow-up — 2026-12-18

The PR #330 CI run `49971377208` passed dependency installation and the dependency audit (zero reported vulnerabilities), then failed strict TypeScript before unit tests/build. The failure was limited to the test-only `signedArea` helper accepting mutable arrays while canonical `RoomCoverageRegion` rings are readonly. The helper now accepts a readonly array of readonly points; production geometry and canonical winding rules are unchanged. Full Vitest and production build must run on this child PR's final head.


## Non-orthogonal courtyard clipping regression — 2026-12-19

Added a deterministic triangular-hole fixture where a rectangular room crosses the diagonal courtyard boundary. An independent right-triangle area calculation establishes 2 square units of room material inside the void; the coverage validator must report this as outside-target area, not overlap. The fixture also checks target area 82 and room area 9. This is a focused differential case, not a general polygon-clipping proof. No production geometry or dependency changed.


## Seeded room-coverage partition regressions — 2026-12-20

Added deterministic test-only coverage fixtures for twelve stable permutations of a 3×3 rectangular room partition and a translated copy at 1e9 coordinates. Each case asserts exact target/union area and zero uncovered, outside and overlap diagnostics. The ordering mixer is integer-based and does not use Math.random. This checks ordering/translation invariance for rectangular partitions only; it is not arbitrary-polygon fuzzing and does not change production geometry or dependencies.


## Concave room-coverage oracle — 2026-12-21

A test-only independent fixture decomposes an L-shaped usable floor into two edge-adjacent rectangular room regions. The exact 7-unit partition verifies that a positive-length shared boundary does not create overlap. A control room in the concave notch must be reported as outside-target area, not inter-room overlap. These regressions validate the existing polygon-set adapter; they do not change production geometry or infer floor boundaries.
