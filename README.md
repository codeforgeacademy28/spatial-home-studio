# Spatial Home Studio

> Deterministic blueprint-to-building design, editing and walkthrough platform.

Spatial Home Studio turns a calibrated 2D floor plan or an easy touch sketch into a complete, structured and editable multi-storey building. Users can inspect the building in 3D, change architectural components and finishes, compare design alternatives, and navigate the house in first person.

This repository is the clean implementation of the home-design product. It is separate from the earlier [spatial-platform-monorepo](https://github.com/codeforgeacademy28/spatial-platform-monorepo), which remains a reference implementation for blueprint upload, calibration, wall tracing and a single-floor spatial prototype.

## Product principles

- **Deterministic engineering, not AI-generated geometry.** The product's geometry, dimensions, topology and engineering checks are computed by explicit algorithms and validated inputs. No LLM or vision model is allowed to invent or calculate building geometry.
- **One source of truth.** A canonical, parametric building model owns semantics and dimensions. Three-dimensional meshes are derived render products, never the authoritative building data.
- **Touch-first simplicity, engineering-grade validation.** Drawing should feel effortless. The engine must still expose scale assumptions, constraints, uncertainty and unresolved ambiguity.
- **Editable by design.** Walls, floors, roofs, stairs, doors, windows, kitchens, bathrooms, furniture, fixtures, lights, pipes and wiring are separate identifiable elements with host/connection relationships.
- **Open interoperability.** CAD/BIM import and export must preserve element identity, geometry, units, properties and relationships to the extent supported by a documented exchange profile. Never promise universal or lossless compatibility without round-trip evidence.
- **Evidence before claims.** A feature is not complete because it renders once. It needs tests, acceptance evidence and a truthful implementation-status update.

## Primary user journey

1. Start from a sketch, image or supported CAD/BIM source.
2. Calibrate the drawing with a known real-world length or explicit dimensions.
3. Draw with touch/stylus; the constraint engine helps straighten, snap, close and validate geometry.
4. Review detected rooms, dimensions, openings and unresolved constraints.
5. Generate the complete multi-storey building model.
6. Select and edit architectural components, materials, furniture and design alternatives without damaging unrelated geometry.
7. Explore the building using a stable first-person controller with correct floor transitions, openings and collision boundaries.
8. Exchange the model with supported CAD/BIM tools and verify the result with representative fixtures.

AR/VR are later presentation clients for the same canonical building model. They must not be prerequisites for the core blueprint-to-building engine.

## Technology direction

Initial direction: **TypeScript + React + Three.js / React Three Fiber**, browser-first. Geometry and engineering packages remain framework- and renderer-independent. Advanced solid-kernel or native/WASM integrations will be introduced only after a measured proof of need and a license review.

See:
- [Architecture](docs/ARCHITECTURE.md)
- [Engineering rules and geometry contract](docs/ENGINEERING_RULES.md)
- [Roadmap](docs/ROADMAP.md)
- [Implementation status](docs/IMPLEMENTATION_STATUS.md)
- [Open-source references and license notes](docs/OPEN_SOURCE_REFERENCES.md)
- [Change and verification policy](docs/CHANGE_POLICY.md)
- [Architecture decision records](docs/adr/)

## Repository status

**Current state: documentation and engineering governance only.** The repository was empty at bootstrap. No application, geometry kernel, sketch editor, building model, 3D viewer, component library, first-person controller or CAD/BIM adapter is claimed as implemented here.

The previous monorepo contains useful reference code, but its single-floor schema and current geometry helpers are not treated as a complete multi-storey building engine. See the baseline assessment in [Implementation status](docs/IMPLEMENTATION_STATUS.md).

## Non-negotiable correctness conditions

- All canonical lengths are in metres; imports must declare and normalize source units.
- Geometry calculations must not depend on pixel coordinates after calibration.
- UI snapping tolerance, numerical predicate robustness, modelling tolerance and export tolerance are distinct concepts. No unexplained global tolerance.
- Degenerate, self-intersecting, non-manifold or unresolved geometry must be rejected or surfaced; never silently repaired into a different design.
- Every opening belongs to a host wall; every stair connects explicit levels and has validated geometry; every component has a stable identity.
- All renderer, picking, navigation, export and collision transforms must use shared tested coordinate adapters.
- Engineering diagnostics must distinguish topology/connectivity checks from physical simulation and code compliance.
- IFC support is a tested, versioned exchange profile, not a claim that every CAD application's full feature set is supported.

## Development

The application toolchain will be selected and pinned in the first implementation milestone. The repository currently has no runnable application. Do not add unverified dependency versions or claim a local build until the build has actually been run.

Every code-change milestone must update [Implementation status](docs/IMPLEMENTATION_STATUS.md) and [CHANGELOG](CHANGELOG.md), and must include the verification evidence required by [Change policy](docs/CHANGE_POLICY.md).

## Existing reference project

[spatial-platform-monorepo](https://github.com/codeforgeacademy28/spatial-platform-monorepo) is reference material only. Do not copy its current project schema wholesale: it models a project around walls/rooms and lacks the canonical building/storey/component relationships required for this product. Reuse individual algorithms only after reviewing assumptions, tests and limitations.
