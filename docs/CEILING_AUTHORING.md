# Parametric ceiling authoring

## Canonical model

A ceiling belongs to one storey and stores:

- Stable element ID and name.
- One or more plan X/Z polygon regions.
- Explicit holes for courtyards, shafts or service voids.
- Soffit elevation offset above the owning storey datum.
- Positive thickness extending upward from the visible soffit.

All dimensions are metres. The visible lower face is at:

`worldY = storeyElevation + elevationOffset`

The upper face is at:

`worldY = storeyElevation + elevationOffset + thickness`

## Editing

Use the **Ceilings** inspector for the active storey to add a horizontal ceiling, rename it, change its soffit height or thickness, or remove it. The initial footprint uses the explicit storey floor regions; when those are absent, it uses a deterministic exterior-wall envelope fallback. The generated footprint is not inferred from room labels.

All changes use validated domain commands and participate in immutable undo/redo. Storey duplication copies ceiling regions and remaps IDs. A storey cannot be deleted while a ceiling references it. Optional ceiling collections are saved locally and older projects without ceilings remain readable.

## Geometry and walkthrough

The renderer extrudes each canonical polygon region to the configured thickness. The collision adapter uses the same region data and maps the ceiling into the existing horizontal triangular-prism geometry pipeline. It preserves holes/disconnected regions and continuously sweeps the finite-height vertical controller body against each ceiling on all storeys. Invalid topology or parameters fail closed.

The body is currently a fixed 1.6 m vertical cylinder. A stair climb under a low ceiling is blocked when the body would penetrate it; this is not a separate statutory headroom calculation.

## Explicit limitations

- Arbitrary pointer editing of ceiling polygons and openings is not yet implemented.
- Suspended grids, soffit drops, bulkheads, service penetrations, lights, ducts and finish/material assemblies are not modelled.
- Multi-plane and non-planar ceiling assemblies are not modelled.
- Acoustic, thermal, fire, moisture, structural support, fire-egress, accessibility and jurisdictional compliance are not validated.
- Browser/device acceptance and large-model profiling remain outstanding.

No new dependency was added. The implementation reuses the existing Three.js r179 ShapeUtils/Earcut triangulation and the validated roof-solid GJK support-mapping query.


## Verification status

Regression tests are authored for geometry, contact/penetration, continuous sweeps, holes, disconnected regions, invalid topology, cache invalidation, persistence, undo/redo and storey duplication. On 2026-11-16, GitHub Actions PR run #1771 failed before the first job step (`steps: null`); its log endpoint returned 404 `BlobNotFound`. Dependency installation, audit, typecheck, unit tests and production build have therefore not been verified on this branch. See `docs/IMPLEMENTATION_STATUS.md` for the exact blocker.


## Parametric rectangular service openings

A ceiling may carry an optional `openings` collection. Each opening has a stable ID/name, plan centre (X/Z metres), positive width/depth and a counter-clockwise plan rotation in radians. The inspector exposes centre, dimensions and rotation in degrees; edits participate in the existing immutable command history and local project persistence. Storey duplication prefixes both ceiling and nested opening IDs.

`buildCeilingPlanRegions` validates the source footprint and every rectangular opening, rejects openings outside ceiling material and positive-area overlap between openings, then subtracts the union with the existing `polyclip-ts` boolean engine. Edge-adjacent openings are allowed. The 3D renderer and finite-height collision adapter consume the same normalized result, so an opening is traversable only where its complete plan footprint clears the cutout. Invalid opening geometry fails closed.

The initial UI action searches a deterministic 5×5 set of candidate positions for a 0.3 m square service opening. Users can then edit its centre, width, depth and rotation. Arbitrary polygonal penetrations, pointer-based opening drawing, duct/pipe routing, sleeves, fire-stopping and coordination with actual MEP components remain outstanding. A geometric void is not a services or fire-compliance approval.


## PR #129 verification result — 2026-11-17

Final head `5c244a1886fad2cf7ec60eb88c4d81742f109b6d` triggered Actions run [#44016623846](https://github.com/codeforgeacademy28/spatial-home-studio/actions/runs/44016623846). The `verify` job failed before executing any step (`steps: []`); fetching its job log returned 404 `BlobNotFound`. A failed-job rerun was accepted but again had no steps. Dependency installation, audit, typecheck, tests and production build were not executed. No browser/device acceptance or local test run is claimed.


## Dependency provenance and suitability review — 2026-11-17

This increment adds no package and copies no third-party source. It reuses the repository's existing direct dependency `polyclip-ts@0.16.8` for planar union/intersection/difference. The npm package identifies upstream `github.com/luizbarboza/polyclip-ts` and declares MIT; Snyk also reports MIT and no direct known vulnerability, but flags upstream maintenance as inactive. That maintenance signal is a long-term suitability risk, not a reason to bypass geometric tests: the dependency remains behind `buildCeilingPlanRegions`, with regression coverage for area, containment, overlap and collision parity. Re-evaluate a maintained alternative or independently verified kernel before expanding into complex arbitrary openings. [Package metadata](https://www.npmjs.com/package/polyclip-ts) · [Maintenance/security signal](https://security.snyk.io/package/npm/polyclip-ts).
