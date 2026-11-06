# Changelog

## Unreleased — deterministic wall geometry foundation

- Added a renderer-independent wall-network module for two-sided centreline offsets and deterministic endpoint mitres.
- Added endpoint junction classification for L, T, cross, straight, generic corner and complex nodes.
- Added input validation and deterministic tests for offsets, joins, ordering and invalid geometry.
- Documented current limitations and the remaining topology, wall-face, opening and room-boundary gates.
- Tests, typecheck and production build have not yet been executed in this environment.

## 0.1.0 — 2026-11-07

- Established React, TypeScript and Vite application foundation.
- Added an interactive Three.js / React Three Fiber viewport.
- Added a two-level metre-based demo building fixture and wall-prism descriptor.
- Added explicit plan/world coordinate transforms with round-trip and yaw-convention tests.
- Added starter Vitest coverage for wall descriptors and coordinate transforms.
- Added studio workspace UI with level explorer and property panel.
- Added architecture, engineering, roadmap, adoption and verification documentation.
- Build/typecheck/browser acceptance remain unverified in this environment.
