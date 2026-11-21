# Cross-solver comparison and licensing decision

**Status: QA integration authored; numerical parity not yet executed.**

## Selected comparison engine

The PR adds an isolated CI-only comparison using **OpenSeesPy 3.8.0.0** and the immutable PyNiteFEA 3.2.1 source revision already pinned by the worker. The CI job uses Python 3.12 for OpenSeesPy and runs the same canonical one-bay elastic portal-frame fixture through both engines. It compares global nodal translations/rotations and support reactions within explicit numerical tolerances.

The test is deliberately separate from the worker's runtime and from the browser application. It is a verification oracle, not a runtime fallback or a product dependency.

## License and deployment boundary

OpenSeesPy's official documentation states that it is free for research, education and internal use, while commercial redistribution—including a commercial application or cloud service that imports OpenSeesPy—requires a separate license from the University of California. Therefore:

- [x] Keep OpenSeesPy in a separate CI-only job and do not import it from application or worker runtime code.
- [x] Pin the comparison package version in CI rather than installing an unbounded latest version.
- [ ] Before using OpenSeesPy in a shipped commercial product, hosted service, customer-accessible solver, or redistributed runtime, obtain and record the required written licensing permission.
- [ ] Review the exact OpenSeesPy binary/source notices and transitive dependencies as part of release compliance.

Official licensing statement: https://openseespydoc.readthedocs.io/en/latest/

## Alternatives considered

- **anaStruct 1.7.0** provides independent 2D frame/truss analysis and published analytical benchmark tests, but its published package metadata identifies GPL-3.0-or-later. It is not added to the product or CI dependency graph because the project's distribution/licensing compatibility has not been approved.
- OpenSeesPy is preferred for this isolated comparison because it is a separately maintained structural analysis engine and its official documentation expressly distinguishes internal use from commercial redistribution.

## Scope and limitations

The first parity fixture is a linear elastic, 2D, one-bay portal frame with nodal actions and fixed bases. Agreement on this fixture does not validate 3D behavior, releases, member loads, second-order analysis, design codes, capacity checks or general structural safety. Additional canonical models and independent engineering review remain required.

No successful OpenSeesPy/PyNite parity run is claimed until the new CI job executes and its logs and numerical outputs are reviewed.


## Expanded cross-engine fixture matrix (2026-11-20)

The OpenSeesPy test harness now uses a shared comparison routine with guaranteed `ops.wipe()` cleanup in a `finally` block. It compares both the one-bay portal and a two-storey portal fixture, checking every node's global in-plane translations/rotation and all supported-node reactions. The fixtures currently use nodal actions and fixed support conditions; member-load and release parity remain open.

**Execution remains pending.** The repository owner has identified exhausted monthly GitHub Actions quota as the likely reason jobs cannot start. Do not spend additional Actions attempts during the current quota period. Re-run the pinned PyNite and OpenSeesPy jobs after quota resets, then retain logs and inspect numerical residuals before marking parity verified.
