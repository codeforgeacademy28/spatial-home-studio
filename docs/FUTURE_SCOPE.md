# Future Scope and Completion Backlog

Last reconciled: 2026-11-21
Status: scope register for work remaining after the active PR stack is integrated into the `master` integration branch.

This document is deliberately separate from the active PR implementation ledger. A capability listed here may already exist in a newer stacked PR that has not yet been integrated into `master`. Reclassify each item after integration and code review; do not create duplicate work.

## 1. Blueprint and drawing ingestion

- [ ] PDF import, including multi-page selection, page rotation and declared page units.
- [ ] DWG/DXF import with explicit supported-version and entity coverage.
- [ ] Automatic dimension/text/scale detection with user confirmation and confidence/provenance reporting.
- [ ] Persistent source drawing assets, calibration points, transforms and source-to-model correspondence.
- [ ] Drawing-layer mapping, line-type interpretation, block handling and loss reports.
- [ ] Golden fixtures from real-world plans, skewed/scanned drawings and adversarial inputs.

## 2. Architectural authoring and canonical model

- [ ] Complete canonical parametric schema and relationships for walls, wall assemblies, slabs, ceilings, roofs, finishes, stairs/landings/guards, furniture, fixtures and hosted components.
- [ ] Rich material layers, specifications, assemblies, product metadata and provenance.
- [ ] Dimension annotations and connected/global constraint solving across wall networks; deterministic conflict resolution and topology preservation.
- [ ] Guided semantic room assignment from nested/disjoint boundaries, including user-authored courtyard-versus-room intent.
- [ ] Complete editing of multiple floor regions, holes, boundaries and room relationships with live diagnostics.
- [ ] Advanced stair routing: switchbacks, arbitrary turns, winders, exact rotated/polygonal slab openings and validated connections.
- [ ] Parametric component catalogue, placement, editing, replacement and compatibility constraints.
- [ ] Design alternatives/options with non-destructive comparison and controlled adoption.
- [ ] Robust schema migrations, cross-session edit history, collaboration and conflict resolution.

## 3. Geometry kernel and model integrity

- [ ] Broader arbitrary/curved profiles, non-rectangular and curved openings, junction boolean repair and generalized B-rep operations.
- [ ] Adversarial property-based, fuzz, metamorphic and golden geometry regression suites.
- [ ] Independent geometry review for wall shells, openings, roofs, stairs, slabs and component joins.
- [ ] Consistent topology, tolerances, units, coordinate transforms and provenance across every import/export path.
- [ ] Full 3D collision body/capsule, stair-edge, guard/handrail and overhead-solid/headroom checks where applicable.
- [ ] Large-coordinate, extreme-scale, malformed and degenerate geometry hardening.

## 4. Structural engineering

- [ ] Complete and independently verify the pinned PyNite worker runtime, deployment image and service lifecycle.
- [ ] Production job orchestration: durable queue, multi-worker claiming, idempotency/retries, retention/deletion, tenant quotas, rate limits, monitoring and operational recovery.
- [ ] Complete frontend job submission, authorization, status polling, cancellation and stale-result handling.
- [ ] Broader cross-engine numerical parity for multi-storey/member-load/release cases and full 3D bending/torsion.
- [ ] Qualified structural-engineer review of formulation, assumptions, solver mapping, benchmarks and result interpretation.
- [ ] Validated member capacity, buckling/P-Delta, serviceability, seismic/wind, durability, fire and jurisdiction-specific design workflows.
- [ ] Code/version provenance, load-combination rules, design assumptions and traceable calculation reports.
- [ ] Keep all calculations preliminary until the relevant independent validation and professional approval gates are satisfied.

## 5. Building services (MEP) and coordination

- [ ] Complete electrical circuits, distribution, loads, protection and cable sizing workflows.
- [ ] Plumbing, water supply, drainage, sanitary and pipe-sizing workflows.
- [ ] HVAC load, equipment selection, duct sizing and air-flow workflows.
- [ ] Deterministic routing, fittings, slopes, elevations, access/maintenance clearances and system connectivity.
- [ ] Cross-discipline clash detection, severity classification and resolution workflow.
- [ ] Discipline-specific schedules, quantities and reports with explicit assumptions.
- [ ] Applicable code checks only when rule sources, versions and validation are established.

## 6. Quantity surveying and BOQ

- [ ] Close the measurement matrix for all supported architectural, structural and MEP work items.
- [ ] Verify slab, foundation, reinforcement, formwork, excavation and earthwork quantities against independent hand-calculated fixtures.
- [ ] Define auditable measurement rules for openings, laps, bends, cover, wastage, working space, side batter, deductions and exclusions.
- [ ] Add material takeoff aggregation, specification mapping and traceable source references.
- [ ] Optional rate library, regional pricing, labor/plant, overheads, taxes and estimate versioning; never invent rates.
- [ ] Reconcile model quantities with drawing schedules and independent quantity-surveyor review.
- [ ] Keep all quantities preliminary until source inputs, measurement rules and professional review are established.

## 7. IFC, CAD and external interoperability

- [ ] Expand generic IFC import beyond currently supported rectangular swept solids and metre-based supported classes.
- [ ] Support/explicitly diagnose arbitrary profiles, mapped representations, boolean clipping, non-rectangular openings, slab/roof voids, material layer/profile/style sets, spaces, units and IFC4x3.
- [ ] Improve geometry/semantic round-trip fidelity and loss reports for unsupported entities and properties.
- [ ] Validate native exports and third-party IFC4 fixtures with IfcOpenShell and at least one independent BIM application.
- [ ] Expand DXF/DWG exchange and verify units, layers, blocks, dimensions, elevations and round-trip fidelity.
- [ ] Preserve stable IDs, property sets, material associations and source provenance where the format supports them.

## 8. Product experience, persistence and deployment

- [ ] Browser acceptance across supported desktop/tablet/mobile browsers and input modes.
- [ ] Visual regression and interaction acceptance for core 2D, 3D, structural, MEP and reporting workflows.
- [ ] Performance profiling, code splitting, large-model rendering, memory limits and responsiveness.
- [ ] Reliable project persistence, backup/restore, schema migration and cross-device synchronization.
- [ ] Authentication, project/tenant authorization, audit trail, secure backend configuration and secrets handling.
- [ ] Accessibility, keyboard navigation, error recovery, onboarding and usable empty/loading states.
- [ ] Production deployment, observability, backups, incident recovery and release/rollback procedures.
- [ ] User acceptance using representative complete residential projects.

## 9. Verification and release gates

- [ ] Clean dependency install and reproducible lockfile.
- [ ] Dependency/security audit with documented exceptions and license inventory.
- [ ] TypeScript typecheck, lint/format checks where configured, complete unit/integration tests and production build.
- [ ] Python worker/service tests and real pinned-runtime numerical benchmarks.
- [ ] IFC schema/EXPRESS validation, geometry comparison and third-party round-trip tests.
- [ ] Browser/device acceptance and visual regression.
- [ ] Full end-to-end acceptance: calibrated plan → editable canonical model → 2D/3D → engineering/MEP → quantities → IFC/CAD export/import.
- [ ] Release checklist, known-limitations register and qualified discipline sign-offs.

## Completion rule

A checkbox may be marked complete only when the implementation is present in the integrated branch, automated checks have executed successfully, required independent/manual acceptance evidence is recorded, and documentation matches the actual code. A workflow that did not start is **not verified**. Passing software tests does not certify engineering adequacy, statutory compliance or construction readiness.
