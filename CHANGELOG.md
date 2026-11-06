# Changelog

## Unreleased — canonical building model

- Added a renderer-independent multi-storey building document schema with storeys, walls, hosted doors/windows and stair connections.
- Added deterministic model validation for identity, references, opening extents and supplied stair geometry.
- Added tests for valid models and invalid host/stair constraints.

## Unreleased — geometry primitives

- Added renderer-independent planar geometry operations for signed ring area, segment intersection classification, simple-ring validation and point-in-ring classification.
- Added explicit linear/area tolerance contracts and tests for crossing, touching, overlap, degeneracy, self-intersection and boundary cases.
- Updated implementation status to distinguish implemented geometry primitives from the larger wall-network and building-engine work still outstanding.

## 0.1.0 — 2026-11-07

- Established React, TypeScript and Vite application foundation.
- Added an interactive Three.js / React Three Fiber viewport.
- Added a two-level metre-based demo building fixture and wall-prism descriptor.
- Added explicit plan/world coordinate transforms with round-trip and yaw-convention tests.
- Added starter Vitest coverage for wall descriptors and coordinate transforms.
- Added architecture, engineering, roadmap, adoption and verification documentation.
- Build/typecheck/browser acceptance remain unverified in this environment.
