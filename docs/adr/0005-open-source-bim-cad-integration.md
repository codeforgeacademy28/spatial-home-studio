# ADR 0005: Open-source BIM, CAD and interoperability integration strategy

- Status: Accepted
- Date: 2026-11-09

## Context

Spatial Home Studio is a browser-first residential building authoring platform. The repository already uses React, TypeScript, Vite, Three.js and React Three Fiber, with an emerging deterministic building domain and geometry core. The product needs a path to professional BIM review, IFC exchange, CAD-quality solids, drawings, schedules and specialist engineering without fragmenting its model or adding multiple overlapping frameworks.

The review considered ThatOpen Components, web-ifc, OpenGeometry, Bonsai/IfcOpenShell, OpenPlan3D and OpenBIMStudio. See docs/OPEN_SOURCE_ADOPTION.md for the review register, source links, licence observations and gates.

## Decision

1. Keep React + TypeScript + Vite + Three.js / React Three Fiber as the browser product foundation.
2. Keep the canonical building document as the sole source of physical meaning and stable identity. Keep deterministic geometry independent of UI, renderer and import/export packages.
3. Use ThatOpen Components as the first candidate for an isolated BIM review/coordination proof-of-fit, not as a replacement application or domain model.
4. Use web-ifc as the first candidate for a loss-aware IFC adapter. Begin with read-only import; export is a later stage after explicit mappings and round-trip fixtures exist.
5. Evaluate OpenGeometry only in a time-boxed, isolated B-rep/WASM spike after reconciling the GitHub README's 3.0.0 API with the npm package version surfaced during review (2.0.18). Do not write 3.x integration code against an unpublished package API. Do not replace the existing pipeline unless measured correctness, determinism, browser performance and maintainability improve materially.
6. Use OpenPlan3D as a 2D/3D editor workflow reference. Use Bonsai/IfcOpenShell as an advanced OpenBIM workflow and interoperability reference or optional external toolchain. Do not transplant their application frameworks into this browser product.
7. Integrate all external capabilities through adapters with explicit coordinate/unit conversion, stable-ID mapping, provenance and loss/diagnostic reporting.

## Alternatives considered

- Replace the application with Unity or Blender/Bonsai: rejected because the current product target is a browser-first editor and these do not improve the canonical model boundary.
- Adopt all of ThatOpen, web-ifc and OpenGeometry immediately: rejected because it adds overlapping capabilities, version coupling, WASM/worker deployment and bundle risk before clean-install and browser baselines exist.
- Make external IFC or CAD meshes the source of truth: rejected because triangulated display geometry cannot preserve the full editable parametric/semantic building model.
- Continue with only hand-built rendering and no interoperability path: rejected because it would limit future BIM exchange and coordination.

## Proof-of-fit gates

- Exact package version, peer dependency ranges, SPDX licence and transitive dependency inventory recorded.
- Clean install, lockfile, typecheck, tests and production build pass.
- Vite serves all WASM and worker assets correctly with no CDN dependency or hidden network requirement.
- React Three Fiber and external renderer/resource lifecycles do not conflict; all resources are disposed correctly.
- Canonical SI units, Y-up world mapping, stable IDs and element properties round-trip through explicit adapters.
- Geometry fixtures cover wall junctions, openings, holes, nested regions, stairs and multiple storeys; deterministic results and diagnostics are compared with the existing implementation.
- Bundle size, memory, load time and mobile behavior are measured on representative devices.
- No external library's own validity result is treated as construction or code-compliance certification.

## Licensing and provenance

ThatOpen Components is MIT; web-ifc is MPL-2.0; OpenGeometry is MPL-2.0, but the npm package version surfaced during review (2.0.18) does not match the GitHub README's 3.0.0 API description and is an adoption blocker until release/source alignment is verified; OpenPlan3D is MIT. The IfcOpenShell repository contains LGPL-3.0 and GPL-3.0 components, so every selected subproject/file and its distribution obligations require individual review. OpenBIMStudio is listed as MIT in its repository, but its dependencies and any copied files still require inspection. Preserve all required notices. This ADR is not legal advice.

## Consequences

No runtime dependency is added by this decision. The editor, IFC adapter and geometry-kernel spike remain roadmap tasks. The project avoids framework duplication and preserves the ability to adopt a proven external kernel or BIM viewer later without surrendering canonical model ownership.