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
| #140 | `feature/ifc-discipline-import-boq-takeoffs` | `feature/pynite-reference-worker` | Integrated via #142 | Included in primary accumulated branch ancestry; original PR remains unchanged. | IFC/BOQ |
| #139 | `feature/pynite-reference-worker` | `feature/pynite-support-and-material-provenance` | Integrated via #142 | Included in primary accumulated branch ancestry; original PR remains unchanged. | PyNite worker |
| #138 | `feature/integrate-rounded-capsule-walkthrough` | `feature/rounded-capsule-walkthrough-sweep` | Blocked on conflict resolution | Integration PR #143 to master; 9 overlapping files require deliberate merge.
| #137 | `feature/rounded-capsule-walkthrough-sweep` | `feature/parametric-ceiling-solid-clearance` | Pending | Collision primitive |
| #136 | `feature/pynite-support-and-material-provenance` | `feature/pynite-source-provenance-envelope` | Integrated via #142 | Included in primary accumulated branch ancestry; original PR remains unchanged. | PyNite provenance |
| #135 | `feature/local-origin-robust-geometry` | `feature/validate-wall-collision-region-sets` | Pending | Geometry conditioning |
| #134 | `feature/pynite-source-provenance-envelope` | `feature/pynite-model-plan-preflight` | Integrated via #142 | Included in primary accumulated branch ancestry; original PR remains unchanged. | PyNite provenance |
| #133 | `feature/validate-wall-collision-region-sets` | `feature/parametric-window-frame-glazing` | Pending | Collision validation |
| #132 | `feature/parametric-window-frame-glazing` | `feature/parametric-door-leaf-swing-collision` | Pending | Window components |
| #131 | `feature/parametric-door-leaf-swing-collision` | `feature/parametric-ceiling-service-openings` | Pending | Door components |
| #130 | `feature/pynite-model-plan-preflight` | `feature/pynite-fea-3-2-1-input-mapping` | Integrated via #142 | Included in primary accumulated branch ancestry; original PR remains unchanged. | PyNite preflight |
| #129 | `feature/parametric-ceiling-service-openings` | `feature/parametric-ceiling-solid-clearance` | Pending | Ceiling openings |
| #128 | `feature/pynite-fea-3-2-1-input-mapping` | `feature/structural-solver-adapter-contract` | Integrated via #142 | Included in primary accumulated branch ancestry; original PR remains unchanged. | PyNite mapping |
| #127 | `feature/parametric-ceiling-solid-clearance` | `feature/exact-polygonal-stairwell-openings` | Pending | Ceiling/head clearance |
| #126 | `feature/structural-solver-adapter-contract` | `test/structural-diagonal-axial-reference` | Integrated via #142 | Included in primary accumulated branch ancestry; original PR remains unchanged. | Solver contract |
| #125 | `feature/exact-polygonal-stairwell-openings` | `feature/stair-landing-perimeter-guards` | Pending | Stairwell geometry |
| #124 | `feature/stair-landing-perimeter-guards` | `feature/stair-solid-walkthrough-collision` | Pending | Stair guards |
| #123 | `feature/stair-solid-walkthrough-collision` | `feature/walkthrough-sloped-roof-solid-collision` | Pending | Stair collision |
| #122 | `feature/walkthrough-sloped-roof-solid-collision` | `feature/walkthrough-floor-slab-collision-stacked` | Pending | Roof collision |
| #121 | `test/structural-diagonal-axial-reference` | `feature/structural-member-action-equilibrium` | Integrated via #142 | Included in primary accumulated branch ancestry; original PR remains unchanged. | Solver reference |
| #120 | `feature/walkthrough-floor-slab-collision-stacked` | `feature/parametric-single-plane-roof-authoring-rebased` | Pending | Slab collision |
| #119 | `feature/structural-member-action-equilibrium` | `test/structural-interior-point-load-oracle` | Integrated via #142 | Included in primary accumulated branch ancestry; original PR remains unchanged. | Member equilibrium |
| #118 | `feature/parametric-single-plane-roof-authoring-rebased` | `feature/parametric-storey-slab-thickness` | Pending | Roof authoring |
| #117 | `feature/parametric-storey-slab-thickness` | `feature/walkthrough-finite-height-collision-integration` | Pending | Slab thickness |
| #116 | `feature/walkthrough-finite-height-collision-integration` | `feature/wall-solid-cylinder-collision` | Pending | Walkthrough integration |
| #115 | `feature/wall-solid-cylinder-collision` | `test/room-coverage-region-disjointness` | Pending | Wall collision |
| #114 | `test/structural-interior-point-load-oracle` | `test/structural-midspan-point-load-reference` | Integrated via #142 | Included in primary accumulated branch ancestry; original PR remains unchanged. | Solver benchmark |
| #113 | `test/room-coverage-region-disjointness` | `test/structural-midspan-point-load-reference` | Pending | Room coverage |
| #112 | `test/structural-midspan-point-load-reference` | `test/structural-reference-benchmark-integration` | Integrated via #142 | Included in primary accumulated branch ancestry; original PR remains unchanged. | Solver benchmark |
| #111 | `test/structural-reference-benchmark-integration` | `feature/structural-analysis-audit-export` | Integrated via #142 | Included in primary accumulated branch ancestry; original PR remains unchanged. | Solver reference |
| #110 | `feature/structural-analysis-audit-export` | `feature/structural-analysis-result-export` | Integrated via #142 | Included in primary accumulated branch ancestry; original PR remains unchanged. | Audit export |
| #109 | `feature/structural-analysis-result-export` | `feature/structural-analysis-workflow` | Integrated via #142 | Included in primary accumulated branch ancestry; original PR remains unchanged. | Analysis export |
| #108 | `feature/structural-analysis-workflow` | `feature/linear-frame-load-combinations` | Integrated via #142 | Included in primary accumulated branch ancestry; original PR remains unchanged. | Analysis UI |
| #107 | `feature/linear-frame-load-combinations` | `feature/variable-member-loads` | Integrated via #142 | Included in primary accumulated branch ancestry; original PR remains unchanged. | Load combinations |
| #105 | `feature/variable-member-loads` | `feature/member-point-loads` | Integrated via #142 | Included in primary accumulated branch ancestry; original PR remains unchanged. | Variable loads |
| #104 | `feature/member-point-loads` | `feature/partial-span-frame-loads` | Integrated via #142 | Included in primary accumulated branch ancestry; original PR remains unchanged. | Point loads |
| #103 | `feature/partial-span-frame-loads` | `feature/verified-frame-condition-benchmarks` | Integrated via #142 | Included in primary accumulated branch ancestry; original PR remains unchanged. | Partial loads |
| #102 | `feature/frame-solver-benchmark-expansion` | `feature/verified-frame-condition-benchmarks` | Integrated via #142 | Included in primary accumulated branch ancestry; original PR remains unchanged. | Solver benchmarks |
| #101 | `feature/verified-frame-condition-benchmarks` | `feature/frame-solver-conditioning-diagnostics` | Integrated via #142 | Included in primary accumulated branch ancestry; original PR remains unchanged. | Conditioning |
| #100 | `feature/frame-solver-conditioning-diagnostics` | `feature/linear-static-3d-frame-solver` | Integrated via #142 | Included in primary accumulated branch ancestry; original PR remains unchanged. | Conditioning |
| #99 | `feature/linear-static-3d-frame-solver` | `feature/structural-stability-equilibrium-diagnostics` | Integrated via #142 | Included in primary accumulated branch ancestry; original PR remains unchanged. | Frame solver |
| #98 | `feature/structural-stability-equilibrium-diagnostics` | `feature/dxf-import-roundtrip-validation` | Integrated via #142 | Included in primary accumulated branch ancestry; original PR remains unchanged. | Structural diagnostics |
| #97 | `feature/dxf-import-roundtrip-validation` | `feature/deterministic-dxf-plan-export` | Integrated via #142 | Included in primary accumulated branch ancestry; original PR remains unchanged. | DXF import |
| #96 | `feature/deterministic-dxf-plan-export` | `feature/atomic-storey-duplication` | Integrated via #142 | Included in primary accumulated branch ancestry; original PR remains unchanged. | DXF export |
| #95 | `feature/atomic-storey-duplication` | `feature/bulk-storey-element-reassignment` | Integrated via #142 | Included in primary accumulated branch ancestry; original PR remains unchanged. | Storey duplication |
| #94 | `feature/bulk-storey-element-reassignment` | `feature/coordinated-storey-elevation-propagation` | Integrated via #142 | Included in primary accumulated branch ancestry; original PR remains unchanged. | Storey reassignment |
| #93 | `feature/coordinated-storey-elevation-propagation` | `test/closed-form-frame-benchmarks` | Integrated via #142 | Included in primary accumulated branch ancestry; original PR remains unchanged. | Storey geometry |
| #92 | `test/closed-form-frame-benchmarks` | `feature/explicit-3d-member-end-releases` | Integrated via #142 | Included in primary accumulated branch ancestry; original PR remains unchanged. | Solver benchmark |
| #91 | `feature/explicit-3d-member-end-releases` | `engineering/complete-platform-workstreams` | Integrated via #142 | Included in primary accumulated branch ancestry; original PR remains unchanged. | End releases |
| #90 | `engineering/complete-platform-workstreams` | `feature/storey-elevation-edit-safety` | Integrated via #142 | Included in primary accumulated branch ancestry; original PR remains unchanged. | Workstream plan |
| #89 | `feature/storey-elevation-edit-safety` | `docs/competitive-vr-reconnaissance-stacked` | Integrated via #142 | Included in primary accumulated branch ancestry; original PR remains unchanged. | Storey safety |
| #88 | `docs/competitive-vr-reconnaissance-stacked` | `fix/column-self-weight-readiness` | Integrated via #142 | Included in primary accumulated branch ancestry; original PR remains unchanged. | Storey/structural gaps |
| #86 | `fix/column-self-weight-readiness` | `feature/structural-library-management` | Integrated via #142 | Included in primary accumulated branch ancestry; original PR remains unchanged. | Self weight |
| #85 | `feature/structural-library-management` | `test/stacked-stair-overlap-regression` | Integrated via #142 | Included in primary accumulated branch ancestry; original PR remains unchanged. | Structural library |
| #84 | `test/stacked-stair-overlap-regression` | `feature/deterministic-structural-self-weight` | Integrated via #142 | Included in primary accumulated branch ancestry; original PR remains unchanged. | Stair regression |
| #83 | `feature/deterministic-structural-self-weight` | `feature/wall-volume-metamorphic-verification` | Integrated via #142 | Included in primary accumulated branch ancestry; original PR remains unchanged. | Self weight |
| #82 | `feature/wall-volume-metamorphic-verification` | `feature/room-coverage-ui-integration` | Integrated via #142 | Included in primary accumulated branch ancestry; original PR remains unchanged. | Geometry regression |
| #81 | `feature/room-coverage-ui-integration` | `feature/integrated-room-topology-coverage` | Integrated via #142 | Included in primary accumulated branch ancestry; original PR remains unchanged. | Coverage UI |
| #80 | `feature/integrated-room-topology-coverage` | `feature/structural-frame-input-contract` | Integrated via #142 | Included in primary accumulated branch ancestry; original PR remains unchanged. | Room coverage |
| #79 | `feature/structural-frame-input-contract` | `feature/structural-analysis-readiness-gate` | Integrated via #142 | Included in primary accumulated branch ancestry; original PR remains unchanged. | Frame input |
| #78 | `feature/structural-analysis-readiness-gate` | `feature/structural-section-properties` | Integrated via #142 | Included in primary accumulated branch ancestry; original PR remains unchanged. | Readiness |
| #77 | `feature/structural-section-properties` | `docs/structural-analysis-engine-evaluation` | Integrated via #142 | Included in primary accumulated branch ancestry; original PR remains unchanged. | Sections |
| #76 | `docs/structural-analysis-engine-evaluation` | `feature/structural-material-load-authoring-ui` | Integrated via #142 | Included in primary accumulated branch ancestry; original PR remains unchanged. | Engine evaluation |
| #75 | `feature/structural-material-load-authoring-ui` | `feature/structural-materials-and-load-cases` | Integrated via #142 | Included in primary accumulated branch ancestry; original PR remains unchanged. | Structural UI |
| #74 | `feature/structural-materials-and-load-cases` | `feature/interactive-structural-topology-authoring` | Integrated via #142 | Included in primary accumulated branch ancestry; original PR remains unchanged. | Materials/loads |
| #73 | `feature/interactive-structural-topology-authoring` | `feature/structural-nodes-connections-supports` | Integrated via #142 | Included in primary accumulated branch ancestry; original PR remains unchanged. | Topology authoring |
| #72 | `feature/structural-nodes-connections-supports` | `feature/structural-selection-and-drag-editing` | Integrated via #142 | Included in primary accumulated branch ancestry; original PR remains unchanged. | Nodes/supports |
| #71 | `feature/structural-selection-and-drag-editing` | `feature/structural-pointer-placement` | Integrated via #142 | Included in primary accumulated branch ancestry; original PR remains unchanged. | Structural editing |
| #70 | `feature/structural-pointer-placement` | `feature/vertical-column-continuity-checks` | Integrated via #142 | Included in primary accumulated branch ancestry; original PR remains unchanged. | Structural placement |
| #69 | `feature/vertical-column-continuity-checks` | `feature/structural-connectivity-diagnostics` | Integrated via #142 | Included in primary accumulated branch ancestry; original PR remains unchanged. | Column continuity |
| #68 | `feature/structural-connectivity-diagnostics` | `feature/structural-member-inspector-and-export` | Integrated via #142 | Included in primary accumulated branch ancestry; original PR remains unchanged. | Connectivity |
| #67 | `feature/structural-member-inspector-and-export` | `feature/structural-model-integration` | Integrated via #142 | Included in primary accumulated branch ancestry; original PR remains unchanged. | Member inspector |
| #66 | `feature/structural-model-integration` | `feature/deterministic-structural-primitives` | Integrated via #142 | Included in primary accumulated branch ancestry; original PR remains unchanged. | Structural model |
| #65 | `feature/deterministic-structural-primitives` | `feature/room-area-schedule-csv-export` | Integrated via #142 | Included in primary accumulated branch ancestry; original PR remains unchanged. | Structural primitives |
| #64 | `feature/room-area-schedule-csv-export` | `feature/deterministic-room-area-schedule` | Integrated via #142 | Included in primary accumulated branch ancestry; original PR remains unchanged. | Room schedule |
| #63 | `feature/deterministic-room-area-schedule` | `feature/wall-finish-area-and-opening-overlap-validation` | Integrated via #142 | Included in primary accumulated branch ancestry; original PR remains unchanged. | Room quantities |
| #62 | `feature/wall-finish-area-and-opening-overlap-validation` | `feature/deterministic-wall-quantity-takeoff` | Integrated via #142 | Included in primary accumulated branch ancestry; original PR remains unchanged. | Wall finish takeoff |
| #61 | `feature/deterministic-wall-quantity-takeoff` | `feature/stair-opening-envelope-validation` | Integrated via #142 | Included in primary accumulated branch ancestry; original PR remains unchanged. | Wall takeoff |
| #60 | `feature/stair-opening-envelope-validation` | `feature/turned-stair-flight-authoring` | Integrated via #142 | Included in primary accumulated branch ancestry; original PR remains unchanged. | Stair opening |
| #59 | `feature/turned-stair-flight-authoring` | `feature/stair-flight-topology-validation` | Integrated via #142 | Included in primary accumulated branch ancestry; original PR remains unchanged. | Turned stairs |
| #58 | `feature/stair-flight-topology-validation` | `feature/interactive-wall-constraints` | Integrated via #142 | Included in primary accumulated branch ancestry; original PR remains unchanged. | Stair topology |
| #57 | `feature/interactive-wall-constraints` | `feature/persistent-wall-constraints` | Integrated via #142 | Included in primary accumulated branch ancestry; original PR remains unchanged. | Wall constraints |
| #56 | `feature/persistent-wall-constraints` | `feature/local-project-autosave` | Integrated via #142 | Included in primary accumulated branch ancestry; original PR remains unchanged. | Persistent constraints |
| #53 | `feature/local-project-autosave` | `feature/intermediate-stair-landings` | Integrated via #142 | Included in primary accumulated branch ancestry; original PR remains unchanged. | Local persistence |
| #52 | `feature/intermediate-stair-landings` | `feature/orthogonal-wall-constraints` | Integrated via #142 | Included in primary accumulated branch ancestry; original PR remains unchanged. | Stair landings |
| #51 | `feature/orthogonal-wall-constraints` | `feature/angular-wall-dimension-editing` | Integrated via #142 | Included in primary accumulated branch ancestry; original PR remains unchanged. | Wall constraints |
| #50 | `feature/angular-wall-dimension-editing` | `feature/validated-stair-authoring` | Integrated via #142 | Included in primary accumulated branch ancestry; original PR remains unchanged. | Angular editing |
| #49 | `feature/validated-stair-authoring` | `feature/multi-region-floor-courtyard-authoring` | Integrated via #142 | Included in primary accumulated branch ancestry; original PR remains unchanged. | Stair authoring |
| #48 | `feature/multi-region-floor-courtyard-authoring` | `feature/floor-boundary-room-authoring` | Integrated via #142 | Included in primary accumulated branch ancestry; original PR remains unchanged. | Floor regions |
| #47 | `feature/floor-boundary-room-authoring` | `feature/drag-hosted-opening-placement` | Integrated via #142 | Included in primary accumulated branch ancestry; original PR remains unchanged. | Room authoring |
| #46 | `feature/drag-hosted-opening-placement` | `feature/blueprint-calibration-foundation` | Integrated via #142 | Included in primary accumulated branch ancestry; original PR remains unchanged. | Opening placement |
| #45 | `feature/blueprint-calibration-foundation` | `feature/interactive-plan-editor-foundation` | Integrated via #142 | Included in primary accumulated branch ancestry; original PR remains unchanged. | Blueprint calibration |
| #44 | `feature/interactive-plan-editor-foundation` | `feature/open-source-aec-adoption-architecture` | Integrated via #142 | Included in primary accumulated branch ancestry; original PR remains unchanged. | Plan editor |
| #43 | `feature/open-source-aec-adoption-architecture` | `feature/semantic-nested-room-assignment` | Integrated via #142 | Included in primary accumulated branch ancestry; original PR remains unchanged. | AEC adoption |
| #42 | `feature/semantic-nested-room-assignment` | `feature/room-space-multipolygon-model` | Integrated via #142 | Included in primary accumulated branch ancestry; original PR remains unchanged. | Room assignment |
| #41 | `feature/room-space-multipolygon-model` | `feature/building-edit-command-history` | Integrated via #142 | Included in primary accumulated branch ancestry; original PR remains unchanged. | Room model |
| #39 | `feature/building-edit-command-history` | `feature/nested-room-ring-normalization` | Integrated via #142 | Included in primary accumulated branch ancestry; original PR remains unchanged. | Edit history |
| #38 | `feature/nested-room-ring-normalization` | `feature/walkthrough-joined-wall-collision` | Integrated via #142 | Included in primary accumulated branch ancestry; original PR remains unchanged. | Ring normalization |
| #37 | `feature/walkthrough-joined-wall-collision` | `feature/room-boundary-coverage` | Integrated via #142 | Included in primary accumulated branch ancestry; original PR remains unchanged. | Walkthrough collision |

## Earlier primary-stack PRs

| #36 | `feature/room-boundary-coverage` | `feature/joined-wall-region-collision-v2` | Integrated via #142 | Included in primary accumulated branch ancestry; original PR remains unchanged. |
| #35 | `feature/joined-wall-region-collision-v2` | `feature/per-wall-base-elevation-volume` | Integrated via #142 | Included in primary accumulated branch ancestry; original PR remains unchanged. |
| #29 | `feature/per-wall-base-elevation-volume` | `feature/per-wall-height-volume` | Integrated via #142 | Included in primary accumulated branch ancestry; original PR remains unchanged. |
| #14 | `feature/per-wall-height-volume` | `feature/opening-determinism` | Integrated via #142 | Included in primary accumulated branch ancestry; original PR remains unchanged. |
| #13 | `feature/opening-determinism` | `feature/opening-across-split` | Integrated via #142 | Included in primary accumulated branch ancestry; original PR remains unchanged. |
| #12 | `feature/opening-across-split` | `feature/junction-hosted-openings` | Integrated via #142 | Included in primary accumulated branch ancestry; original PR remains unchanged. |
| #11 | `feature/junction-hosted-openings` | `feature/wall-vertex-manifold` | Integrated via #142 | Included in primary accumulated branch ancestry; original PR remains unchanged. |
| #10 | `feature/wall-vertex-manifold` | `feature/wall-volume-shell` | Integrated via #142 | Included in primary accumulated branch ancestry; original PR remains unchanged. |
| #9 | `feature/wall-volume-shell` | `feature/wall-opening-volume` | Integrated via #142 | Included in primary accumulated branch ancestry; original PR remains unchanged. |
| #8 | `feature/wall-opening-volume` | `feature/wall-solid-extrusion` | Integrated via #142 | Included in primary accumulated branch ancestry; original PR remains unchanged. |
| #7 | `feature/wall-solid-extrusion` | `feature/wall-region-union` | Integrated via #142 | Included in primary accumulated branch ancestry; original PR remains unchanged. |
| #6 | `feature/wall-region-union` | `feature/wall-geometry-preview` | Integrated via #142 | Included in primary accumulated branch ancestry; original PR remains unchanged. |
| #5 | `feature/wall-geometry-preview` | `feature/wall-surfaces-openings` | Integrated via #142 | Included in primary accumulated branch ancestry; original PR remains unchanged. |
| #4 | `feature/wall-surfaces-openings` | `feature/wall-offset-joins` | Integrated via #142 | Included in primary accumulated branch ancestry; original PR remains unchanged. |
| #3 | `feature/wall-offset-joins` | `feature/wall-network-topology` | Integrated via #142 | Included in primary accumulated branch ancestry; original PR remains unchanged. |
| #2 | `feature/wall-network-topology` | `feature/geometry-primitives` | Integrated via #142 | Included in primary accumulated branch ancestry; original PR remains unchanged. |
| #1 | `feature/geometry-primitives` | `main` | Integrated via #142 | Included in primary accumulated branch ancestry; original PR remains unchanged. |

## Integration PRs

**Integration method:** the primary stacked lineage was integrated as one aggregate merge commit through PR #142, rather than attempting to replay every ancestor commit/PR independently. This avoids duplicating ancestor history. Original source PRs remain open and retain their base/head branches. This is a merge-based integration, not literal per-commit cherry-picking.

- [PR #142 — primary feature stack into master](https://github.com/codeforgeacademy28/spatial-home-studio/pull/142): merged; merge commit `f2e254758ef8c01b3c560cc25d38bceca7f89ac2`.
- [PR #143 — capsule/roof/ceiling stack into master](https://github.com/codeforgeacademy28/spatial-home-studio/pull/143): open draft; merge conflicts remain. Overlapping files: `CHANGELOG.md`, `docs/IMPLEMENTATION_STATUS.md`, `docs/ROADMAP.md`, `src/App.tsx`, `src/domain/building.ts`, `src/domain/editor-commands.test.ts`, `src/domain/editor-commands.ts`, `src/domain/project-storage.test.ts`, `src/domain/project-storage.ts`.

## Content-completeness pass (1xx series, 2026-12-12)

All fetched source branches are ancestors of `master`. To find content that ancestry merges may have dropped, each branch tree was compared with `master`: `git diff --name-status master <branch>` must not report files that exist only on the branch.

- Restored `src/geometry/walls.ts` + test (`feat/deterministic-wall-offsets`).
- Restored `src/domain/structural-solver-adapter.ts` + test and `docs/STRUCTURAL_SOLVER_ADAPTER.md` (`feature/awatif-linear-static-adapter-boundary`).
- Restored `docs/ROOM_TOPOLOGY.md` (`feature/explicit-nested-room-assignment`, newest of the two copies).
- Superseded, not restored: `src/analysis/**` and `third_party/awatif` (`feature/frame-analysis-prototype`). That prototype needs the `mathjs` runtime dependency that `docs/LINEAR_FRAME_SOLVER.md` rejected; the in-repository linear frame solver and the PyNite worker replace it.
- All other fetched branches report no files that exist only on the branch, so their content is present in `master`.

## Excluded/closed-unmerged candidates to audit separately

PRs #106, #87, #55, #54, #40, #34, #33, #31, #30, #28, #27, #26, #25, #24, #23, #22, #21, #20, #19, #18, #17, #16 and #15 were returned as closed but not merged in the initial repository inventory. Their work must be compared against the open stack and current `main`; integrate only changes not already superseded or represented elsewhere. Record the decision for each.

## Status vocabulary

- **Pending** — not yet applied to `master`.
- **Integrated** — source change is present and diff has been reconciled.
- **Conflict-resolved** — conflict resolution is committed and reviewed.
- **Verified** — required focused checks passed with logs/evidence.
- **Blocked** — unable to safely integrate or verify; reason recorded.
- **Superseded** — another PR contains the same or newer implementation; evidence recorded.
