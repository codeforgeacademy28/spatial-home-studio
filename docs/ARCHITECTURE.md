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

The current app still uses an explicit demo-only building fixture, but its renderer adapters now include legacy wall prisms, deterministic opening-aware wall boundary shells, and an experimental first-person preview. The walkthrough reads the same selected storey and coordinate contract; its current movement bounds are demo extents only and are not room/collision geometry. The target canonical schema, authoring commands, persistence and validated navigation are not complete. See implementation status for exact gates.

## Walkthrough collision adapter
The first-person preview consumes the same `demoBuilding` wall/opening/level data as the model viewport. A renderer-independent navigation adapter derives storey bounds and tests a camera disc against finite oriented rectangular wall footprints derived from each baseline and thickness, including finite-end contact. Only explicit hosted door intervals are traversable (including the newly modeled internal demo doors); windows remain obstacles. Movement is substepped to reduce tunnelling. If a diagonal step is blocked, the solver attempts its X and Z components independently to permit deterministic sliding along an unobstructed wall. This is exact against each individual rectangular wall footprint but does not yet resolve joined offset/boolean wall junction solids or arbitrary non-rectangular wall geometry. The demo now supplies an explicit straight stair flight; the navigation adapter interpolates camera elevation along its plan path and hands off the active storey at each endpoint. The demo renders upper/lower landing pads, an upper-storey stairwell opening and guardrails/handrails, and validates basic rise/width/dimension consistency. Multi-flight stair authoring, physical rail/headroom/edge collision, room graph navigation, exterior egress and validated egress remain incomplete.
\n\n## Room connectivity\nThe demo domain now includes explicit room-space bounds. `buildRoomGraph` derives undirected adjacency only from hosted internal door intervals that resolve to a room on each side, plus modeled stair endpoints that resolve to rooms on their respective storeys. `reachableRooms` and `findRoomRoute` provide deterministic breadth-first reachability and shortest route queries. This is a demo-fixture adapter: general polygonal room extraction from wall topology, exterior egress and accessibility validation are not implemented.\n\n\n## Exterior navigation boundary\nThe demo model declares a bounded ground-level site rectangle. The walkthrough may leave the building only where a hosted exterior door interval interrupts the exterior wall footprint; all other exterior wall material remains collidable. The room graph represents outside as a dedicated exterior node. This supports a demo path to the outside only; it is not an egress, fire, accessibility or code-compliance solver.\n
## Multi-flight stair navigation
Stair connections may contain ordered straight flights and intermediate landings. Each flight declares its plan endpoints, riser count, tread depth and riser height; each landing declares its plan footprint, elevation and cumulative riser index. The navigation adapter resolves the nearest valid flight or landing, derives cumulative progress/elevation and hands the active storey over only at the connection endpoints. The demo is a two-flight U-shaped switchback; arbitrary parametric stair authoring, winders, curved flights, physical edge/rail/headroom collision and code checks remain incomplete.
## Stairwell envelope and motion
The stair connection owns its opening bounds. The upper-storey slab adapter derives its extruded hole from that canonical rectangle, and stair validation checks that each flight's rail envelope and each landing footprint fit within it. The supplied headroom value is checked as a model constraint but is not a substitute for an overhead-solid intersection test. First-person movement uses damped target velocity for smoother acceleration/deceleration and scales head-bob with actual speed.
## Polygonal room lookup and live location
Room spaces can declare boundary rings in canonical X/Z plan coordinates. The room graph resolves door sides and stair endpoints using point-in-polygon lookup, including concave boundaries; axis-aligned bounds remain a fallback. The first-person adapter updates the current room/exterior ID as the camera crosses openings and stair landings, and the HUD displays the resolved space. The demo's room polygons are still authored fixtures; automatic face extraction from the wall network and general polygon-hole support remain incomplete.
## Generic storeys
Storey IDs are no longer restricted to ground/first. Walkthrough spawn discovery selects a collision-free point from room-space candidates or a bounded deterministic grid. Per-storey floor slabs are derived from that level's wall extents, and stairwell voids are subtracted from the storey reached by each stair connection. The demo currently declares two levels; an additional-storey fixture test exercises the generic navigation contract.
## Walkthrough rendering context
First-person mode renders all declared storeys rather than hiding the destination floor while climbing. It uses the deterministic opening-aware wall boundary shell meshes so visible door/window omissions correspond to the hosted-opening navigation rules. The wall shell remains an experimental presentation adapter; it is not a certified construction solid.
## Stair tread motion profile
Within each flight, camera elevation is held approximately level over most of each tread and eased through the final portion of the riser transition. This is a deterministic navigation comfort profile, not a physical gait or accessibility simulation.

## Automatic room extraction adapter
When a building has no authored `RoomSpace` records, `resolveRoomSpaces` derives bounded simple room faces from each level's canonical wall-centreline network. It reuses the deterministic planar graph's crossing/T-junction noding, overlap diagnostics and simple-ring validation. The room graph and walkthrough HUD use this fallback; explicit authored spaces take precedence. This is not yet a proof of complete room coverage against offset wall solids, and does not support room holes, nested rings, curved wall baselines or semantic room classification.


## Stacked stair path resolution
Multiple stair connections may legitimately reuse the same plan coordinates on different storeys. `stairProgressAt` therefore gathers every valid flight/landing candidate and, when supplied, resolves the candidate nearest the camera's current elevation. This prevents a lower-storey stair from capturing navigation while the camera is on an upper storey. Deterministic tie-breaking is by stair ID and normalized progress. The elevation is a navigation disambiguator, not a replacement for full 3D stair-solid collision.
