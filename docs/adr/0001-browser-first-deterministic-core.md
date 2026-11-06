# ADR 0001: Browser-first studio with a deterministic domain core

- Status: Accepted
- Date: 2026-11-07

## Context

The product needs an approachable browser workflow, live 3D feedback and a future path to multi-storey building design and construction information. The existing spatial monorepo already uses TypeScript and Three.js, but its current building model is not a complete multi-level architectural schema.

## Decision

- Use React + TypeScript + Vite for the application.
- Use Three.js through React Three Fiber for rendering and viewport interaction.
- Keep the canonical building model and geometry algorithms independent of React, Three.js and UI state.
- Store physical dimensions in SI units and make coordinate transforms explicit.
- Evaluate CAD/BIM kernels behind adapters; do not make an external renderer or kernel the source of truth.
- Keep geometry/engineering deterministic and testable. AI may assist documentation or user interaction later, but must not invent dimensions or perform safety-critical calculations.

## Consequences

- Browser deployment remains practical on static hosting for the client-only milestones.
- Rendering can be replaced without rewriting the domain model.
- Advanced B-rep, IFC and physical analysis require separate proof-of-fit and licence reviews.
- The initial viewport is a concept fixture, not construction-ready output.