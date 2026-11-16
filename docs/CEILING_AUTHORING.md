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
