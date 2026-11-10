# Open-source adoption register

Review date: 2026-11-07. A repository-level licence is not a substitute for reviewing bundled assets, dependencies, submodules and individual files.

## Evaluated references

| Project | Useful capability | Licence observed | Decision |
|---|---|---|---|
| [OpenPlan3D](https://github.com/laanlabs/openPlan3D) | 2D/3D floor-plan workflow, furniture catalogue, stairs, exports, walkthrough UX | MIT in repository LICENSE | Study interaction patterns and catalogue provenance. Do not wholesale copy its Svelte app into our React product. |
| [Pascal Editor](https://github.com/pascalorg/editor) | Modular scene architecture, parametric architectural editor, element hierarchy | MIT in repository LICENSE | Study data-driven node systems, editor tools and extension architecture. Selective code reuse only after file/dependency audit. |
| [OpenGeometry](https://github.com/OpenGeometry-io/OpenGeometry) | Browser CAD kernel, B-rep solids and Boolean operations | Repository licence file present; confirm exact terms for the version/package before dependency adoption | Prototype behind a geometry-kernel adapter; API and compatibility must be verified. |
| [OpenBIMStudio](https://github.com/amdghedy/openBIMstudio) | IFC-oriented authoring/coordination, validation, BCF and documentation workflows | MIT in repository LICENSE | Study workflows and standards integration; do not treat feature claims as verified engineering. |
| [web-ifc](https://github.com/ThatOpen/engine_web-ifc) | Browser IFC parsing | MPL-2.0 (verify package version at adoption) | Candidate for a later IFC adapter. |
| [Three.js](https://github.com/mrdoob/three.js) | Real-time 3D rendering | MIT | Adopted as rendering foundation through React Three Fiber. Not a CAD or engineering kernel. |
| [React Three Fiber](https://github.com/pmndrs/react-three-fiber) | React renderer for Three.js | MIT | Adopted for the viewport layer only. |
| [fast-check](https://github.com/dubzzz/fast-check) | Property-based testing | MIT | Candidate for geometry metamorphic tests. |

## Rules before copying or adding dependencies

1. Record exact repository URL, commit/tag, file paths, author/copyright and licence.
2. Inspect the exact source file and all transitive dependencies/assets being reused.
3. Preserve required copyright and licence notices.
4. Check maintenance, release cadence, API stability, browser/WASM support, bundle size and security advisories.
5. Add third-party notices and a focused adapter; avoid coupling canonical domain data to an external kernel.
6. Add tests that demonstrate our own required invariants. A dependency's test suite is not evidence that our building model is correct.

## Current reuse status

No source files from the evaluated external repositories have been copied into this repository in this milestone. The current application uses the declared npm dependencies for React, Three.js, React Three Fiber and Drei. A lockfile and full dependency licence inventory must be generated and reviewed on the first local install.

## 2026-11-09 review — residential authoring, browser BIM and CAD kernel

The review focused on capabilities that can strengthen a browser-first residential design product. Repository and package metadata were checked where available; feature descriptions are treated as project claims, not independent proof of engineering correctness.

| Project | Relevant capabilities | Licence observed | Decision for Spatial Home Studio |
|---|---|---|---|
| [ThatOpen Components](https://github.com/ThatOpen/engine_components) | Three.js BIM components for model loading/classification, clipping, measurements, highlighting, property inspection, drawings and coordination helpers | MIT repository | **Preferred integration candidate** for viewer/coordination features. Prototype only behind an isolated integration adapter; first verify the installed Three.js peer range and React Three Fiber lifecycle/renderer compatibility. Do not hand it ownership of canonical model data. |
| [web-ifc](https://github.com/ThatOpen/engine_web-ifc) | Browser WebAssembly IFC reader/writer and IFC property/geometry access | MPL-2.0 (package metadata) | **Preferred IFC adapter candidate** for import/export after the canonical schema and unit/provenance contract stabilize. Pin exact package/WASM assets, review MPL source-file obligations, and add round-trip fixtures. |
| [OpenGeometry](https://github.com/OpenGeometry-io/OpenGeometry) | Browser Rust/WASM B-rep kernel; solid primitives, extrude/sweep/revolve, Boolean operations, validation queries and STEP export | MPL-2.0 (current package/repository) | **Defer runtime adoption; investigate only in a spike after release alignment.** The GitHub README describes a 3.0.0 API, while the npm package search surfaced 2.0.18. Do not assume the 3.x source API is available from the published package. Resolve tag/package provenance and migration documentation first, then verify WASM asset delivery, Y-up/metre conversion, worker behavior, Boolean robustness and bundle cost against our fixtures. |
| [Bonsai / IfcOpenShell](https://bonsaibim.org/) | Mature reference for native IFC authoring, drawings, schedules, model coordination, scripting and specialist workflows | IfcOpenShell repository contains LGPL-3.0 and GPL-3.0 components; Blender/Bonsai distribution needs component-level review | **Reference / optional external toolchain**, not a browser runtime dependency. Useful for interoperability tests and advanced BIM workflows; do not copy GPL components or assume every subproject has one licence. |
| [OpenPlan3D](https://github.com/laanlabs/openPlan3D) | Browser 2D/3D plan authoring, snapping, doors/windows, stairs, room labels, furniture placement, project import/export and mobile capture handoff | MIT repository | **High-value product/UX reference** for the plan editor and component catalogue. Reuse patterns and fixtures selectively after file-level audit; do not transplant its Svelte application into our React product. |
| [OpenBIMStudio](https://github.com/amdghedy/openBIMstudio) | Browser-first IFC authoring/coordination, BCF, IDS, drawing and schedule workflows | MIT repository (verify exact revision and bundled dependencies before reuse) | **Workflow reference only**. Treat its own maturity and standards claims as unverified until reproduced with independent fixtures. |

### Product architecture decision

Keep four concerns separate:

1. **Canonical building document** — stable IDs, SI units, levels, spaces, element relationships, parameters, provenance and versioned design options. This remains our source of truth.
2. **Deterministic building geometry** — validated plan topology, wall/slab/opening/stair solids, collision and quantities. Geometry must remain reproducible and testable without React, Three.js, IFC libraries or AI.
3. **Editor and renderer** — 2D authoring tools issue validated domain commands; 3D meshes, drawings, selection and measurements are derived views. A user edit must update one canonical document and then refresh every view.
4. **Interoperability and specialist adapters** — IFC, STEP/CAD, BCF/IDS and analysis integrations translate to/from the canonical model with explicit loss reports. External formats and kernels never silently become the domain schema.

### Adoption sequence

1. Finish the 2D editor and connect it to the existing immutable command/history layer. Use OpenPlan3D as a workflow reference, not a dependency.
2. Add the browser BIM review layer by prototyping ThatOpen Components in a disposable integration branch. Check Three.js version compatibility, renderer ownership, resource disposal, event lifecycle, selection IDs, mobile performance and production bundle impact. Adopt only the components that pass.
3. Add IFC import as a read-only, loss-aware pipeline first: preserve source bytes/metadata, detect schema and units, map supported IFC entities to canonical entities, report unsupported/ambiguous entities, and never silently discard properties. Add export only after import mappings and round-trip fixtures are stable.
4. Run an isolated OpenGeometry 3.x spike against our existing wall/opening/stair fixtures. Compare validity, watertightness, deterministic output, error bounds, browser memory, worker behavior and load time with the current tested pipeline. Keep the current geometry engine unless the spike proves a material advantage.
5. Add drawings, schedules, quantities and BCF/IDS coordination as separate application capabilities; add structural/MEP/energy solvers only through specialist adapters with documented assumptions and independent validation.

### Explicit non-adoption decisions

- Do not replace Three.js / React Three Fiber with Unity, Blender or another renderer for the browser product.
- Do not import a complete external application or its UI framework into this codebase.
- Do not make a viewer's triangulated meshes the authoritative building model.
- Do not use an external B-rep kernel to bypass our domain validation, tolerance policy, stable IDs or geometry regression suite.
- Do not add multiple overlapping BIM frameworks at once.
- Do not claim IFC round-trip fidelity, code compliance or structural safety until the corresponding tests and professional review exist.

### Release and legal gates

Before a dependency is merged: pin exact version; inspect package metadata and all transitive dependencies; record SPDX licence and required notices; check advisories and maintenance; measure browser/WASM payload; verify Vite asset/worker loading; and run clean-install, typecheck, tests and production build. MPL-2.0 and LGPL/GPL components require review of the exact files and distribution model by the project owner/legal reviewer. This register is engineering guidance, not legal advice.

No external runtime dependency or source file was added in this review. The decisions above are evaluation outcomes; the integration spikes and product capabilities remain explicitly unimplemented until verified.


## Competitive presentation reconnaissance

See [`docs/research/KOODARAM_PUBLIC_RECONNAISSANCE.md`](research/KOODARAM_PUBLIC_RECONNAISSANCE.md) for evidence-led public research into Koodaram Builders and Interiors' publicly described VR presentation workflow, user-provided demonstration observations, explicit unknowns, and a clean-room study plan. This is research only: it does not establish a proprietary software product or justify copying source/assets.
