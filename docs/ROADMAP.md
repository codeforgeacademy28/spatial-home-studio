# Product roadmap

## Stage 0 — Product foundation
- [x] Establish browser-first architecture direction.
- [x] Create an interactive two-level 3D concept workspace.
- [x] Record open-source references and adoption rules.
- [ ] Pin dependencies and run first clean install/build/typecheck.
- [ ] Add geometry test harness and CI.

## Stage 1 — Canonical building model
- [ ] Building, site, storeys, levels and elevation datums.
- [ ] Spaces, wall baselines, wall types and material layers.
- [ ] Hosted doors/windows, slabs, ceilings and roofs.
- [ ] Stair flights, landings, rise/run and floor connectivity.
- [ ] Stable IDs, units, provenance and schema migrations.

## Stage 2 — Deterministic geometry core
- [x] Initial centreline offsets and deterministic shared-endpoint L/T/cross join foundation (not yet fully noded or manifold).
- [ ] Robust predicates, scale-aware tolerances and topology diagnostics.
- [ ] Interior segment intersection detection and graph noding.
- [ ] Unified wall boundary topology, vertical faces and watertight solid generation.
- [ ] Real opening subtraction and watertight solid generation.
- [ ] Room boundary extraction with holes and multiple polygons.
- [ ] Property/metamorphic tests and golden fixtures; execute in CI.

## Stage 3 — Design studio
- [ ] 2D plan editor with calibration, constraints, dimensions and undo/redo.
- [ ] Synchronized multi-storey 3D editor.
- [ ] Parametric component catalogue and material system.
- [ ] Design alternatives and non-destructive history.
- [ ] First-person walkthrough with tested transforms, stairs and collision.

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
