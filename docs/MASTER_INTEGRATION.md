# Master Integration Branch Ledger

- Integration branch: `master`
- Starting point: `main` at `6507054e76ea1cb72b451395a5e116f26c8dec38`
- Purpose: isolated integration, conflict resolution, regression and end-to-end testing.
- Safety: do not merge this branch into `main` unless explicitly requested. Do not retarget, close, merge, rewrite or delete the original feature PRs or their source/sub-branches as part of this integration exercise.

## Integration rules

1. Preserve every original PR's base/head branch relationship and leave its PR open in its original state.
2. Integrate changes into `master` only. Use dependency order, not PR number order.
3. For each source PR, compare the current `master` with that PR's head and identify the incremental change. Do not blindly replay ancestor changes already integrated.
4. Before applying a PR, record its head SHA, base SHA, changed paths and dependency ancestry.
5. Apply the change to `master`, resolve conflicts deliberately, and inspect the resulting diff. Preserve original feature branches.
6. After each logical stack/workstream, run focused checks; after all integration, run the complete regression and end-to-end suites.
7. Track skipped, superseded, duplicate, closed-unmerged and conflicting PRs explicitly. Do not silently omit them.
8. If a PR's branch is missing or its diff cannot be isolated safely, stop that item and record the blocker rather than guessing.
9. Keep engineering calculations, geometry and BOQ explicitly preliminary and not construction-certified.

## Initial state

- [x] Create `master` from `main`.
- [x] Inventory open PR stack heads and base/head dependencies (initial inventory identified a primary 1763-commit lineage and a separate 168-commit capsule/roof/ceiling lineage; continue auditing omitted and superseded branches).
- [ ] Inventory closed-unmerged PRs and determine whether their work is superseded, still required or intentionally dropped.
- [ ] Build dependency-aware integration order.
- [x] Integrate primary accumulated lineage through integration PR #142 (`feature/generic-ifc-geometry-import` → `master`), merge commit `f2e254758ef8c01b3c560cc25d38bceca7f89ac2`; original PR #141 and source branch remain open/unchanged.
- [ ] Integrate parallel capsule/roof/ceiling lineage; integration PR #143 is open/draft and currently reports merge conflicts (`mergeable: false`). Resolve overlapping changes in 9 files before merging.
- [ ] Compare integrated tree against every source PR to detect omissions.
- [ ] Run focused and full regression suites.
- [ ] Reconcile `README.md`, implementation status, roadmap, changelog and future scope.
- [ ] Produce integration completion report.

## PR integration ledger

| PR | Original head branch | Original base branch | Integration status | Notes |
|---|---|---|---|---|
| #141 | `feature/generic-ifc-geometry-import` | `feature/ifc-discipline-import-boq-takeoffs` | Integrated via #142 | Source PR #141 remains open/draft; integration PR #142 merged into master.
| #140 | `feature/ifc-discipline-import-boq-takeoffs` | `feature/pynite-reference-worker` | Pending | IFC/BOQ |
| #139 | `feature/pynite-reference-worker` | `feature/pynite-support-and-material-provenance` | Pending | PyNite worker |
| #138 | `feature/integrate-rounded-capsule-walkthrough` | `feature/rounded-capsule-walkthrough-sweep` | Blocked on conflict resolution | Integration PR #143 to master; 9 overlapping files require deliberate merge.
| #137 | `feature/rounded-capsule-walkthrough-sweep` | `feature/parametric-ceiling-solid-clearance` | Pending | Collision primitive |
| #136 | `feature/pynite-support-and-material-provenance` | `feature/pynite-source-provenance-envelope` | Pending | PyNite provenance |
| #135 | `feature/local-origin-robust-geometry` | `feature/validate-wall-collision-region-sets` | Pending | Geometry conditioning |
| #134 | `feature/pynite-source-provenance-envelope` | `feature/pynite-model-plan-preflight` | Pending | PyNite provenance |
| #133 | `feature/validate-wall-collision-region-sets` | `feature/parametric-window-frame-glazing` | Pending | Collision validation |
| #132 | `feature/parametric-window-frame-glazing` | `feature/parametric-door-leaf-swing-collision` | Pending | Window components |
| #131 | `feature/parametric-door-leaf-swing-collision` | `feature/parametric-ceiling-service-openings` | Pending | Door components |
| #130 | `feature/pynite-model-plan-preflight` | `feature/pynite-fea-3-2-1-input-mapping` | Pending | PyNite preflight |
| #129 | `feature/parametric-ceiling-service-openings` | `feature/parametric-ceiling-solid-clearance` | Pending | Ceiling openings |
| #128 | `feature/pynite-fea-3-2-1-input-mapping` | `feature/structural-solver-adapter-contract` | Pending | PyNite mapping |
| #127 | `feature/parametric-ceiling-solid-clearance` | `feature/exact-polygonal-stairwell-openings` | Pending | Ceiling/head clearance |
| #126 | `feature/structural-solver-adapter-contract` | `test/structural-diagonal-axial-reference` | Pending | Solver contract |
| #125 | `feature/exact-polygonal-stairwell-openings` | `feature/stair-landing-perimeter-guards` | Pending | Stairwell geometry |
| #124 | `feature/stair-landing-perimeter-guards` | `feature/stair-solid-walkthrough-collision` | Pending | Stair guards |
| #123 | `feature/stair-solid-walkthrough-collision` | `feature/walkthrough-sloped-roof-solid-collision` | Pending | Stair collision |
| #122 | `feature/walkthrough-sloped-roof-solid-collision` | `feature/walkthrough-floor-slab-collision-stacked` | Pending | Roof collision |
| #121 | `test/structural-diagonal-axial-reference` | `feature/structural-member-action-equilibrium` | Pending | Solver reference |
| #120 | `feature/walkthrough-floor-slab-collision-stacked` | `feature/parametric-single-plane-roof-authoring-rebased` | Pending | Slab collision |
| #119 | `feature/structural-member-action-equilibrium` | `test/structural-interior-point-load-oracle` | Pending | Member equilibrium |
| #118 | `feature/parametric-single-plane-roof-authoring-rebased` | `feature/parametric-storey-slab-thickness` | Pending | Roof authoring |
| #117 | `feature/parametric-storey-slab-thickness` | `feature/walkthrough-finite-height-collision-integration` | Pending | Slab thickness |
| #116 | `feature/walkthrough-finite-height-collision-integration` | `feature/wall-solid-cylinder-collision` | Pending | Walkthrough integration |
| #115 | `feature/wall-solid-cylinder-collision` | `test/room-coverage-region-disjointness` | Pending | Wall collision |
| #114 | `test/structural-interior-point-load-oracle` | `test/structural-midspan-point-load-reference` | Pending | Solver benchmark |
| #113 | `test/room-coverage-region-disjointness` | `test/structural-midspan-point-load-reference` | Pending | Room coverage |
| #112 | `test/structural-midspan-point-load-reference` | `test/structural-reference-benchmark-integration` | Pending | Solver benchmark |
| #111 | `test/structural-reference-benchmark-integration` | `feature/structural-analysis-audit-export` | Pending | Solver reference |
| #110 | `feature/structural-analysis-audit-export` | `feature/structural-analysis-result-export` | Pending | Audit export |
| #109 | `feature/structural-analysis-result-export` | `feature/structural-analysis-workflow` | Pending | Analysis export |
| #108 | `feature/structural-analysis-workflow` | `feature/linear-frame-load-combinations` | Pending | Analysis UI |
| #107 | `feature/linear-frame-load-combinations` | `feature/variable-member-loads` | Pending | Load combinations |
| #105 | `feature/variable-member-loads` | `feature/member-point-loads` | Pending | Variable loads |
| #104 | `feature/member-point-loads` | `feature/partial-span-frame-loads` | Pending | Point loads |
| #103 | `feature/partial-span-frame-loads` | `feature/verified-frame-condition-benchmarks` | Pending | Partial loads |
| #102 | `feature/frame-solver-benchmark-expansion` | `feature/verified-frame-condition-benchmarks` | Pending | Solver benchmarks |
| #101 | `feature/verified-frame-condition-benchmarks` | `feature/frame-solver-conditioning-diagnostics` | Pending | Conditioning |
| #100 | `feature/frame-solver-conditioning-diagnostics` | `feature/linear-static-3d-frame-solver` | Pending | Conditioning |
| #99 | `feature/linear-static-3d-frame-solver` | `feature/structural-stability-equilibrium-diagnostics` | Pending | Frame solver |
| #98 | `feature/structural-stability-equilibrium-diagnostics` | `feature/dxf-import-roundtrip-validation` | Pending | Structural diagnostics |
| #97 | `feature/dxf-import-roundtrip-validation` | `feature/deterministic-dxf-plan-export` | Pending | DXF import |
| #96 | `feature/deterministic-dxf-plan-export` | `feature/atomic-storey-duplication` | Pending | DXF export |
| #95 | `feature/atomic-storey-duplication` | `feature/bulk-storey-element-reassignment` | Pending | Storey duplication |
| #94 | `feature/bulk-storey-element-reassignment` | `feature/coordinated-storey-elevation-propagation` | Pending | Storey reassignment |
| #93 | `feature/coordinated-storey-elevation-propagation` | `test/closed-form-frame-benchmarks` | Pending | Storey geometry |
| #92 | `test/closed-form-frame-benchmarks` | `feature/explicit-3d-member-end-releases` | Pending | Solver benchmark |
| #91 | `feature/explicit-3d-member-end-releases` | `engineering/complete-platform-workstreams` | Pending | End releases |
| #90 | `engineering/complete-platform-workstreams` | `feature/storey-elevation-edit-safety` | Pending | Workstream plan |
| #89 | `feature/storey-elevation-edit-safety` | `docs/competitive-vr-reconnaissance-stacked` | Pending | Storey safety |
| #88 | `docs/competitive-vr-reconnaissance-stacked` | `fix/column-self-weight-readiness` | Pending | Storey/structural gaps |
| #86 | `fix/column-self-weight-readiness` | `feature/structural-library-management` | Pending | Self weight |
| #85 | `feature/structural-library-management` | `test/stacked-stair-overlap-regression` | Pending | Structural library |
| #84 | `test/stacked-stair-overlap-regression` | `feature/deterministic-structural-self-weight` | Pending | Stair regression |
| #83 | `feature/deterministic-structural-self-weight` | `feature/wall-volume-metamorphic-verification` | Pending | Self weight |
| #82 | `feature/wall-volume-metamorphic-verification` | `feature/room-coverage-ui-integration` | Pending | Geometry regression |
| #81 | `feature/room-coverage-ui-integration` | `feature/integrated-room-topology-coverage` | Pending | Coverage UI |
| #80 | `feature/integrated-room-topology-coverage` | `feature/structural-frame-input-contract` | Pending | Room coverage |
| #79 | `feature/structural-frame-input-contract` | `feature/structural-analysis-readiness-gate` | Pending | Frame input |
| #78 | `feature/structural-analysis-readiness-gate` | `feature/structural-section-properties` | Pending | Readiness |
| #77 | `feature/structural-section-properties` | `docs/structural-analysis-engine-evaluation` | Pending | Sections |
| #76 | `docs/structural-analysis-engine-evaluation` | `feature/structural-material-load-authoring-ui` | Pending | Engine evaluation |
| #75 | `feature/structural-material-load-authoring-ui` | `feature/structural-materials-and-load-cases` | Pending | Structural UI |
| #74 | `feature/structural-materials-and-load-cases` | `feature/interactive-structural-topology-authoring` | Pending | Materials/loads |
| #73 | `feature/interactive-structural-topology-authoring` | `feature/structural-nodes-connections-supports` | Pending | Topology authoring |
| #72 | `feature/structural-nodes-connections-supports` | `feature/structural-selection-and-drag-editing` | Pending | Nodes/supports |
| #71 | `feature/structural-selection-and-drag-editing` | `feature/structural-pointer-placement` | Pending | Structural editing |
| #70 | `feature/structural-pointer-placement` | `feature/vertical-column-continuity-checks` | Pending | Structural placement |
| #69 | `feature/vertical-column-continuity-checks` | `feature/structural-connectivity-diagnostics` | Pending | Column continuity |
| #68 | `feature/structural-connectivity-diagnostics` | `feature/structural-member-inspector-and-export` | Pending | Connectivity |
| #67 | `feature/structural-member-inspector-and-export` | `feature/structural-model-integration` | Pending | Member inspector |
| #66 | `feature/structural-model-integration` | `feature/deterministic-structural-primitives` | Pending | Structural model |
| #65 | `feature/deterministic-structural-primitives` | `feature/room-area-schedule-csv-export` | Pending | Structural primitives |
| #64 | `feature/room-area-schedule-csv-export` | `feature/deterministic-room-area-schedule` | Pending | Room schedule |
| #63 | `feature/deterministic-room-area-schedule` | `feature/wall-finish-area-and-opening-overlap-validation` | Pending | Room quantities |
| #62 | `feature/wall-finish-area-and-opening-overlap-validation` | `feature/deterministic-wall-quantity-takeoff` | Pending | Wall finish takeoff |
| #61 | `feature/deterministic-wall-quantity-takeoff` | `feature/stair-opening-envelope-validation` | Pending | Wall takeoff |
| #60 | `feature/stair-opening-envelope-validation` | `feature/turned-stair-flight-authoring` | Pending | Stair opening |
| #59 | `feature/turned-stair-flight-authoring` | `feature/stair-flight-topology-validation` | Pending | Turned stairs |
| #58 | `feature/stair-flight-topology-validation` | `feature/interactive-wall-constraints` | Pending | Stair topology |
| #57 | `feature/interactive-wall-constraints` | `feature/persistent-wall-constraints` | Pending | Wall constraints |
| #56 | `feature/persistent-wall-constraints` | `feature/local-project-autosave` | Pending | Persistent constraints |
| #53 | `feature/local-project-autosave` | `feature/intermediate-stair-landings` | Pending | Local persistence |
| #52 | `feature/intermediate-stair-landings` | `feature/orthogonal-wall-constraints` | Pending | Stair landings |
| #51 | `feature/orthogonal-wall-constraints` | `feature/angular-wall-dimension-editing` | Pending | Wall constraints |
| #50 | `feature/angular-wall-dimension-editing` | `feature/validated-stair-authoring` | Pending | Angular editing |
| #49 | `feature/validated-stair-authoring` | `feature/multi-region-floor-courtyard-authoring` | Pending | Stair authoring |
| #48 | `feature/multi-region-floor-courtyard-authoring` | `feature/floor-boundary-room-authoring` | Pending | Floor regions |
| #47 | `feature/floor-boundary-room-authoring` | `feature/drag-hosted-opening-placement` | Pending | Room authoring |
| #46 | `feature/drag-hosted-opening-placement` | `feature/blueprint-calibration-foundation` | Pending | Opening placement |
| #45 | `feature/blueprint-calibration-foundation` | `feature/interactive-plan-editor-foundation` | Pending | Blueprint calibration |
| #44 | `feature/interactive-plan-editor-foundation` | `feature/open-source-aec-adoption-architecture` | Pending | Plan editor |
| #43 | `feature/open-source-aec-adoption-architecture` | `feature/semantic-nested-room-assignment` | Pending | AEC adoption |
| #42 | `feature/semantic-nested-room-assignment` | `feature/room-space-multipolygon-model` | Pending | Room assignment |
| #41 | `feature/room-space-multipolygon-model` | `feature/building-edit-command-history` | Pending | Room model |
| #39 | `feature/building-edit-command-history` | `feature/nested-room-ring-normalization` | Pending | Edit history |
| #38 | `feature/nested-room-ring-normalization` | `feature/walkthrough-joined-wall-collision` | Pending | Ring normalization |
| #37 | `feature/walkthrough-joined-wall-collision` | `feature/room-boundary-coverage` | Pending | Walkthrough collision |

## Integration PRs

- [PR #142 — primary feature stack into master](https://github.com/codeforgeacademy28/spatial-home-studio/pull/142): merged; merge commit `f2e254758ef8c01b3c560cc25d38bceca7f89ac2`.
- [PR #143 — capsule/roof/ceiling stack into master](https://github.com/codeforgeacademy28/spatial-home-studio/pull/143): open draft; merge conflicts remain. Overlapping files: `CHANGELOG.md`, `docs/IMPLEMENTATION_STATUS.md`, `docs/ROADMAP.md`, `src/App.tsx`, `src/domain/building.ts`, `src/domain/editor-commands.test.ts`, `src/domain/editor-commands.ts`, `src/domain/project-storage.test.ts`, `src/domain/project-storage.ts`.

## Excluded/closed-unmerged candidates to audit separately

PRs #106, #87, #55, #54, #40, #34, #33, #31, #30, #28, #27, #26, #25, #24, #23, #22, #21, #20, #19, #18, #17, #16 and #15 were returned as closed but not merged in the initial repository inventory. Their work must be compared against the open stack and current `main`; integrate only changes not already superseded or represented elsewhere. Record the decision for each.

## Status vocabulary

- **Pending** — not yet applied to `master`.
- **Integrated** — source change is present and diff has been reconciled.
- **Conflict-resolved** — conflict resolution is committed and reviewed.
- **Verified** — required focused checks passed with logs/evidence.
- **Blocked** — unable to safely integrate or verify; reason recorded.
- **Superseded** — another PR contains the same or newer implementation; evidence recorded.
