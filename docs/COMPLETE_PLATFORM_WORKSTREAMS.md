# Complete-platform engineering workstreams

**Status:** implementation contract and dependency plan; this document does not claim these capabilities are implemented.  
**Baseline:** PR #89 head `0fd8c87ab15718b2eb4ef1db53dec923baf022e1` (2026-11-10).  
**Change policy:** each vertical slice must include canonical model changes, migrations, validation, UI, regression tests, documentation and CI evidence. Keep the existing stacked PR chain intact; do not merge a downstream slice ahead of its base.

## Executive decision

The seven requested workstreams are coupled. The safe delivery order is:

1. Structural analytical semantics (member-end releases, local axes, section/material provenance).
2. Solver adapter and independent verification.
3. Storey operations and coordinated structural propagation.
4. Architectural/MEP systems and deterministic quantity schedules.
5. IFC/CAD exchange and round-trip validation.
6. Manufacturer-backed catalogues and shared-library versioning.
7. Browser, desktop and mobile acceptance.

Do not enable structural results for users until the solver verification gate in this document is satisfied. Do not call the platform construction-ready or code-compliant based on model validation, successful builds or a linear frame solve.

## 1. Explicit 3D member-end releases and local-axis orientation

### Canonical contract

- Extend each frame member with a deterministic local-axis orientation definition. Store user-controlled roll as a finite angle in radians about the member local x-axis; define and document the zero-roll reference vector and right-handed transformation.
- Define member-end release records independently for start/end (beam) and base/top (column). For a 3D Euler-Bernoulli frame element, rotational releases must be explicit about local axes y and z; torsional rotation about local x must be separately represented. Do not infer releases from a generic `pinned` label.
- Keep node support restraints in global XYZ/rotational DOFs. Member-end releases are local member DOFs; never conflate the two.
- Preserve legacy rigid connections through a versioned migration. A legacy pinned connection without explicit axis semantics must remain blocked from analysis until the user confirms the intended release axes.
- Reject unsupported translational releases, partial release combinations or semi-rigid behaviour unless the selected formulation explicitly supports them.
- UI must show local triad, roll angle, end label, released DOFs and a clear warning that analytical releases are not physical connection detailing.

### Required tests

- Right-handed orthonormal local basis for horizontal, vertical, near-vertical and arbitrary 3D members.
- Roll of 0, ±90° and arbitrary angles; deterministic sign and round-trip persistence.
- Each permitted release combination mapped to solver DOFs; unsupported combinations rejected.
- Coordinate rotation invariance and transformed section inertia checks.
- Migration fixtures for legacy rigid, pinned and semi-rigid records.

## 2. Structural solver and verification

### Candidate decision

The existing `docs/ANALYSIS_ENGINE_EVALUATION.md` identifies Awatif 3.4.0 (MIT) as a contained 3D linear-static frame prototype candidate, with OpenSees as an independent comparison/reference candidate. This is a candidate selection for a prototype, not a production approval. Reconfirm upstream revision, package integrity, licence and API before adding a dependency. Keep the solver behind a replaceable adapter and retain upstream notices if code is vendored.

### Adapter boundary

- Accept only validated 3D frame submodels with explicit shared nodes, material/section properties, local axes, end releases, supports, load application points, coordinate systems and load combinations.
- Reject shells, slabs, foundations/soil springs, diaphragms, non-linear effects, second-order/P-Delta, dynamic/seismic response and any unsupported load rather than silently simplifying them.
- Return displacement, reactions, member-end actions, solver status, stability diagnostics, force/moment equilibrium residuals, input hash, solver/version and warnings.
- Singular or ill-conditioned systems must produce a failed analysis with diagnostics; never return zero-filled or stale results.
- Keep analysis deterministic and non-AI. AI may summarize a completed result but cannot create or modify numerical inputs/results.

### Independent verification matrix

| Benchmark | Expected independent check |
|---|---|
| Axial bar | Closed-form axial displacement and end reactions |
| Cantilever | Closed-form tip displacement, rotation, shear and moment |
| Simply supported beam | Point-load and UDL reactions, shear, moment and deflection |
| Fixed-fixed beam | Closed-form end moments and midspan response |
| 2D portal | Hand equilibrium and independently solved frame response |
| 3D space frame | Rotated member and mixed-axis bending/torsion |
| End-release suite | Each supported local rotational release and released-end moment |
| Mechanism suite | Unrestrained rigid-body modes, internal mechanism and disconnected node |
| Multi-storey frame | Shared column continuity, storey offsets and global equilibrium |

For every fixture, store geometry, units, material/section inputs, boundary conditions, load cases, closed-form derivation/reference source, expected response, numerical tolerance and solver version. Compare a curated subset against OpenSees or another independently maintained solver. Test force and moment equilibrium globally and per connected component. Test mesh/coordinate invariance where mathematically applicable.

**Release gate:** all benchmarks pass within documented tolerances; singularity/mechanism tests fail safely; load transformations and local-axis conventions are reviewed by a structural engineer; the solver's exact licence and dependency tree are accepted. This is necessary but not sufficient for engineering use.

## 3. MEP, roof, ceiling, finishes and quantities

### Canonical domain slices

- Roofs: parametric roof planes, ridges/valleys/eaves, pitch, overhangs, openings, drainage edges and storey/space relationships.
- Ceilings: boundary, elevation, slope, type, finish build-up, voids and service zones.
- Finishes: typed assemblies with ordered layers, thickness, material/specification, application face, waste factor and source.
- MEP: separate typed systems for electrical circuits/devices/conduits, water supply, sanitary drainage/vents, stormwater, HVAC supply/return/exhaust and equipment. Store system connectivity, sizes, slopes/flows/ratings, units and provenance. Geometry must be deterministic and independently validated.
- Quantities: derive from canonical geometry and assembly rules, not rendered meshes. Include gross/net area, volume, lengths, counts, openings deductions, layer-specific quantities, waste assumptions and exclusions. Avoid double counting at junctions.
- Each schedule row must retain stable source element IDs, calculation method/version, units, precision, assumptions and warnings. CSV export is a delivery format, not the source of truth.

### Validation

- Topology/connectivity, valid endpoints, system separation, slope direction, diameter/size ranges, clashes and clearance checks.
- Roof plane intersection and watertightness fixtures; ceiling boundary/void coverage; finish area/volume fixtures.
- MEP checks are deterministic geometric/design-rule checks only; no electrical, hydraulic, fire or HVAC compliance claim without jurisdiction-specific rules and professional review.
- BOQ must identify exclusions such as reinforcement, excavation, temporary works, wastage, labour, taxes and market rates unless explicitly modelled.

## 4. IFC/CAD exchange

- Implement IFC through a versioned adapter (initial target IFC4) with an explicit mapping table from canonical objects to IFC entities, units, placements, storeys, materials, classifications and property sets.
- Prefer a read-only import milestone first; preserve source file hash, schema, declared units, conversion factors, authoring application and import diagnostics.
- Export only supported canonical entities. Produce a loss report for unsupported entities, properties, relationships and geometry; never silently discard them.
- Add metre/mm/foot conversion fixtures, precision/rounding policy, coordinate-origin and axis-convention tests, stable GUID mapping, invalid/unknown-unit rejection, duplicate-ID handling and import-export-import round trips.
- CAD/DXF/DWG are separate adapters with explicit layer/block/linework mapping. Do not claim native DWG support without a licensed, tested parser/exporter.
- Validate geometry tolerances and topology after round trips; retain source provenance and mapping version in project metadata.

## 5. Manufacturer-backed structural catalogues and shared-library versioning

- Separate manufacturer-published product data from user-defined sections/materials. A catalogue record must include manufacturer, product designation, region/standard, publication/revision date, source URL or document ID, source checksum, units, property definitions and verification status.
- Never fabricate product values or infer section properties from visual dimensions. Preserve original manufacturer units and a normalized SI representation with conversion audit.
- Add immutable catalogue releases and semantic versioning. Projects pin the exact catalogue release and item revision used; updates create new versions and never mutate historical project inputs.
- Shared libraries require stable IDs, owner/tenant scope, permissions, optimistic concurrency, audit log, import/export package signatures/checksums and conflict resolution.
- User-created records remain clearly distinguished from manufacturer-verified records. A source link alone is not verification; catalogue ingestion requires provenance and review.

## 6. Storey duplication, bulk reassignment and coordinated elevation propagation

- Add a single atomic command that duplicates a storey with an explicit ID remapping table for walls, openings, rooms, floor regions, stairs where applicable, structural members, nodes, connections, supports and load references.
- Duplicating a storey must not duplicate cross-storey stairs blindly. Require explicit policy for connected stairs and upper/lower relationships.
- Add preview-first bulk reassignment with source/target storeys, selected element classes, dependency summary and collision/validation report. Commit all changes atomically or none.
- Elevation propagation must calculate one delta and apply it consistently to all dependent absolute elevations, including structural member base elevations, structural node elevations, stair flights/landings and other elevation-bearing components. Rebuild/validate connected member ends and cross-storey constraints before commit.
- Never move plan coordinates or change member dimensions as a side effect of a datum edit. Any dependent object that cannot be propagated must block the transaction with a precise diagnostic.
- Inverse commands must restore every affected record exactly; tests must verify failure leaves snapshot and undo/redo history unchanged.

## 7. Browser, desktop and mobile acceptance

### Automated browser suite

Add a real browser runner (Playwright or equivalent) with pinned browser versions and CI artifacts. Cover clean project creation/open/save/restore, multi-storey editing, structural selection, pointer placement/drag/snapping, undo/redo, import/export, quantity reports, walkthrough and error recovery. Use deterministic fixtures and stable selectors; assert console/page errors and failed network requests.

### Manual acceptance matrix

| Environment | Required checks |
|---|---|
| Desktop Chromium | Mouse, keyboard, high-DPI, large project, resize, WebGL context loss/recovery |
| Desktop Firefox | Core editing, rendering, file import/export, keyboard navigation |
| Desktop Safari | Rendering, pointer/touchpad interactions, file APIs, persistence |
| iOS Safari | Touch placement/selection, pinch/zoom, panels, file import/export, memory/performance |
| Android Chrome | Touch interactions, WebGL/GPU limits, viewport changes, file handling |
| Tablet | Stylus/touch precision, split panels, landscape/portrait, walkthrough |

Record exact OS/device/browser versions, viewport/DPR, test fixture, steps, expected/actual result, screenshots/video, severity and retest status. A CI build is not device acceptance. Do not mark the platform accepted until the matrix is completed on actual devices.

## Delivery and safety gates

- Keep each workstream in a separate stacked PR with a narrow diff and an explicit dependency base.
- Every PR updates implementation status, roadmap, changelog, architecture/ADR where decisions change, tests and acceptance evidence.
- No merge until all ancestor PRs are merged or deliberately reconciled, CI is green, review threads are resolved and acceptance gates are satisfied.
- No construction-ready, safe, approved or code-compliant claims without jurisdiction-specific sourced rules and qualified professional sign-off.
- This plan itself is documentation only. It does not implement the features or substitute for code, tests, independent engineering verification or device acceptance.
