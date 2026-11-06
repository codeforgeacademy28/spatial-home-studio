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