# Architecture

## Layer boundaries

```
React application / tools / panels
            |
Viewport adapter (React Three Fiber / Three.js)
            |
Application services (commands, selection, history, persistence)
            |
Canonical building domain (IDs, levels, elements, relationships, units)
            |
Deterministic geometry core (predicates, topology, solids, quantities)
            |
Optional adapters (IFC, CAD, CAD kernel, analysis engines)
```

The canonical building model owns physical meaning. Meshes, buffers, helpers and scene objects are derived views and may be rebuilt at any time.

## Coordinate and unit contract

- Canonical length: metres.
- Plan coordinates: right-handed X/Z plane.
- Elevation: world Y.
- Three.js mapping: plan X → world X; plan Y → world Z; elevation → world Y.
- Angles: radians in algorithms; degrees only at UI boundaries.
- Every imported file declares source units and transform. No implicit scale guesses.
- Levels carry explicit elevation datums and floor-to-floor heights.

## Domain entities (target)

Building → Site → Levels → Spaces, walls, slabs, ceilings, roofs, hosted openings, stairs, railings, structural elements, MEP systems and component instances.

Every element has a stable ID, type, level/host references, physical parameters, material/specification references and provenance. Design options are versioned non-destructive alternatives.

## Geometry flow

1. Preserve source file and metadata.
2. Calibrate scale from a user-confirmed known dimension.
3. Parse into canonical primitives and record provenance/uncertainty.
4. Validate finite values, degeneracy, intersections and graph topology.
5. Resolve wall joins and boundaries using declared conventions/tolerances.
6. Generate room boundaries, slabs and true opening voids.
7. Generate stair geometry from explicit rise/run/width/landing data.
8. Validate invariants and emit diagnostics.
9. Derive render meshes, drawings and supported exchange representations.

## Current implementation

The initial app has a demo-only building fixture and a simple wall-prism renderer adapter. It is deliberately not yet the target domain schema or robust geometry pipeline. See implementation status for exact gates.

## Joined-wall collision

The deterministic geometry layer exposes `queryWallRegionCollision`, which accepts a plan-space movement segment, a circular footprint radius and validated boolean-unioned wall regions. It checks continuous segment-to-boundary distance and material containment, including hole boundaries, rather than testing each wall baseline independently. This avoids tunnelling and respects the wall union's shared L/T/cross footprint.

The primitive is renderer-independent and returns region IDs plus minimum centre-path boundary distance. Walkthrough integration remains a separate application concern: it must filter by vertical wall extent, evaluate hosted door/window openings at the current elevation and preserve stair transitions. A 2D plan collision query must not be presented as full 3D physical or code-compliance validation.


## Room coverage validation

`validateRoomBoundaryCoverage` in the deterministic geometry layer accepts an explicit target floor domain and room polygon sets. It uses polygon boolean union/difference to report uncovered area, room area outside the target and overlap between distinct rooms. It supports holes and multiple disjoint regions per room; nested islands are separate polygons within the multipolygon representation. Ring simplicity, winding, hole containment and intersection are validated before comparison.

The target boundary must come from an explicit, approved floor/slab model. The validator does not infer it from room labels or claim that a centreline-derived face set is complete. Storey-level extraction integration and semantic room classification remain outstanding.


The `validateWallNetworkRoomCoverage` adapter maps bounded `RoomBoundary` faces from `buildWallNetwork` into the generic validator and preserves the network's own diagnostics. The supplied target must share the extracted room faces' coordinate/boundary convention; no automatic half-wall-thickness offset is applied. An incomplete network that produces no room faces is reported as uncovered target area.


## Walkthrough collision integration

The walkthrough derives a deterministic `WallOpeningVolumeResult` per immutable building-model/storey pair. It builds the planar wall graph, offsets and unions wall panels, then applies only hosted door openings to vertical wall bands. At a movement candidate, the controller selects the band containing the camera eye elevation (using a solid adjacent band at an exact sill/head boundary) and calls `queryWallRegionCollision` with a zero-length swept-disc query. Windows are intentionally not subtracted. A failed wall-geometry build blocks movement; it never falls back to a permissive no-collision state.

The movement solver passes its current eye elevation while traversing stairs, so door passage is evaluated at the current vertical position. Geometry is cached by immutable `BuildingModel` object identity and storey. The current collision body is a plan-space disc and movement is advanced in bounded substeps; this is not yet a continuous 3D capsule or full stair/overhead collision system.


## Room topology and navigation

`extractRoomsFromWallTopology` builds the deterministic planar wall graph for a storey and normalizes bounded faces into candidate room spaces. `resolveRoomSpaces` preserves authored rooms per storey and derives topology-based rooms only for storeys without authored spaces. The room graph connects spaces through hosted door openings and represents exterior/unknown space for the walkthrough HUD.

Automatic extraction now normalizes disconnected nested wall-face rings into deterministic outer/hole regions. Adjacent room faces may share a wall edge; point-only contacts, crossings and nested rings touching their parent are rejected. The canonical room model supports multiple disjoint regions and holes, and point-in-room lookup treats hole interiors and boundaries as non-room space.

Each storey may carry an explicit `roomCoverageTarget` in the same plan-coordinate convention as its room boundaries. Extraction validates topology-derived rooms against that target; `validateLevelRoomCoverage` validates authored rooms when present and otherwise uses extracted rooms. A missing target is reported as not checked—never inferred from site bounds or wall extents. Centreline faces are not automatically offset for wall thickness, and nested-ring parity is geometric rather than semantic: courtyard-versus-independent-room meaning must be authored deliberately. This navigation graph is not a fire-egress or code-compliance validator.


## Nested boundary ring normalization

`buildRegionsFromNestedRings` builds a parent/child containment hierarchy from simple rings and applies even-odd fill: even-depth rings become polygon outers, their direct odd-depth children become holes, and depth-two islands become separate polygon regions. Input winding is normalized and disjoint outer regions are retained deterministically. By default, intersecting/touching rings and invalid rings are rejected. The wall-topology extractor opts into a narrow shared-edge mode that permits collinear adjacent-face boundaries only when the polygon interiors lie on opposite sides; point-only contacts, crossings, same-side overlaps and nested touching rings remain invalid.

This utility does not infer semantic intent for nested spaces. A nested loop may represent a courtyard void or an independently assigned room; that decision belongs to the canonical room model and must not be guessed from ring depth alone. Automatic extraction now uses this normalizer for candidate room regions, while semantic room assignment remains an explicit authoring decision.


## Building edit commands and history

`applyBuildingEdit` applies validated immutable wall, storey and hosted-opening commands and returns an inverse command. `BuildingEditHistory` provides atomic in-memory execute/undo/redo snapshots and clears the redo branch after a new edit. Commands reject duplicate IDs, degenerate wall geometry, invalid opening extents, removal of walls with hosted openings and removal of storeys still referenced by walls, rooms or stairs.

This is the domain transaction foundation for synchronized 2D/3D editing. It is not yet connected to UI tools, persistent project history, collaboration or conflict resolution; model snapshots are immutable-by-convention.
