# Wall geometry pipeline

## Current deterministic pipeline

The geometry pipeline is layered and renderer-independent:

1. `buildWallNetwork` in `src/geometry/wall-network.ts` nodes baseline intersections, builds graph edges and extracts bounded simple room-face candidates.
2. `buildWallOffsetPanels` in `src/geometry/wall-offsets.ts` consumes that graph and canonical wall thicknesses to create two-sided plan offset panels.
3. `unionWallOffsetPanels` in `src/geometry/wall-regions.ts` boolean-unions panel footprints into non-overlapping plan regions and preserves room voids as holes.
4. `extrudeWallRegions` in `src/geometry/wall-solids.ts` extrudes each region into a closed prismatic shell with top/bottom caps and outer/inner vertical faces, validating that every shell edge has incidence two.
5. `buildWallOpeningVolume` in `src/geometry/wall-opening-volume.ts` partitions the operation at every wall base, wall top, opening sill and opening head; it subtracts hosted opening footprints only across their host-relative vertical intervals, then extrudes each active wall union into closed volume cells.
6. `buildWallSurfaces` in `src/geometry/wall-surfaces.ts` remains the opening-aware side-surface preview and reveal generator.
7. `stitchWallOpeningVolume` in `src/geometry/wall-volume-shell.ts` removes coincident internal caps, creates only exposed sill/head interface caps, subdivides side edges consistently across bands and verifies edge incidence two plus a single-cycle vertex link at every shell vertex.
8. The studio's opt-in Solid preview now triangulates those boundary faces for Three.js; the geometry core remains renderer-independent.
9. Three.js will consume derived faces only; it must not own dimensions, wall identity or topology.

All plan coordinates, thicknesses and elevations use metres. `WallElement.baseElevation`, when supplied, is an absolute world elevation; otherwise the associated storey's elevation is used. The volume operation's `baseElevation` and `topElevation` must equal the lowest wall base and highest wall top respectively. The graph's explicit `GeometryTolerance` governs baseline intersection classification. Wall offsetting uses a separate angular denominator guard and a miter reach limit; these are not interchangeable tolerances.

## Offset-panel contract

- Input is a validated `WallNetworkResult` plus canonical wall IDs and positive thicknesses.
- Each graph edge becomes a wall panel with four plan corners offset by half the source wall thickness.
- Split edges retain the source `wallId`, while `edgeId` uniquely identifies each panel.
- At each graph node, incident rays are sorted by angle. L/generic corners use deterministic miter joins; T junctions preserve the continuous host strip and terminate the branch on the host face; four-way crossings preserve both continuous strips so the shared footprint is connected.
- Near-parallel or over-limit joins use a deterministic midpoint/bevel fallback to avoid unbounded spikes.
- Junction diagnostics classify endpoint, L, T, cross, generic corner, straight and complex nodes.
- An invalid wall graph or missing/invalid thickness is rejected rather than silently repaired.

## Important current limitations

- The offset-panel stage intentionally emits individual overlapping wall panels; the downstream union/extrusion/shell stages create the volumetric boundary. Panels alone are not a final wall solid.
- Miter/bevel joins are a geometric footprint policy. They do not imply a structural connection or code-compliant detail.
- The wall graph currently rejects collinear overlaps rather than unioning them.
- Hosted door/window footprints are subtracted from their host wall material in plan and only between their host-relative sill/head elevations. Overlapping or unsupported/uncontained cuts are rejected; a decal or transparent plane is not an opening.
- Unioned plan regions can now be extruded into closed prismatic shells with top/bottom caps, inner/outer vertical faces and an exact edge-incidence-two closure check.
- Hosted door/window footprints are now subtracted from plan regions within their vertical intervals, producing genuine full-thickness voids. Each vertical band is extruded into individually closed cells.
- The layered cells can now be stitched into a single boundary face set with internal caps removed and exposed sill/head faces retained. Edge-incidence-two closure is checked after stitching; the edge and vertex-link checks are topology guards, not a structural or construction-code approval.
- With original offset panels supplied, openings are clipped only from their host wall's panels and can terminate at supported T/cross junction placements while preserving neighbouring walls. The footprint must remain fully contained in the host wall's own offset geometry; unsupported mitred-end placements are rejected. Per-wall base and top elevations are supported by partitioning at every wall start/end elevation; opening sill/head heights are relative to the host wall base.
- The demo app can display the unified opening-aware shell for both storeys in its opt-in Solid preview. It remains an experimental prototype, not a construction-certified deliverable.
- Openings that overlap on the same host wall are rejected. Opening spans are clipped across graph-split edges; jamb ownership is assigned only at the actual opening boundaries.
- The wall-network extractor now normalizes nested disconnected faces into outer/hole regions and accepts shared edges between adjacent room faces. Point-only contacts, crossings and nested touching rings remain invalid. The canonical room model can store multiple disjoint regions and holes; semantic assignment of nested voids remains an explicit authoring decision.
- The studio now has an opt-in surface-preview mode using the same deterministic core output. It is a diagnostic view only; the standard wall-box renderer remains the default.
- Browser/manual visual acceptance of the preview is still outstanding.

## Next engineering gates

1. Add fuzz/metamorphic geometry tests and broader vertex-link fixtures for post-opening shells.
2. Extend opening containment and boolean tests to additional mitred-junction configurations without introducing implicit geometry repair.
3. Make the unified opening-aware shell the default 3D viewport representation after browser acceptance.
4. Run property/metamorphic tests, browser acceptance and CI on all supported runtimes.

This remains an engineering prototype. It is not construction-certified output.


## Joined-wall collision query

`queryWallRegionCollision` in `src/geometry/wall-region-collision.ts` evaluates a continuously swept circular plan footprint against the boolean-unioned `WallPlanRegion` material. It checks the complete movement segment against every outer and hole boundary, so fast movement cannot tunnel through a thin joined wall merely because both endpoints are clear. The region interior is blocking; a hole remains traversable only while the full swept radius clears its boundary. Results return sorted colliding region IDs and the minimum centre-path-to-boundary distance.

The query consumes already-unioned wall regions, not individual centreline capsules or overlapping offset panels. It therefore follows the same deterministic L/T/cross join policy as the wall-solid pipeline. The operation validates ring winding and simplicity, hole containment/non-intersection and area accounting before collision evaluation.

**Scope boundary:** this is a plan-view swept-disc primitive, not yet wired into the first-person controller. The caller must filter regions by vertical overlap and account for hosted door/window openings at the relevant elevation; the current wall-region type is a footprint, not a height/opening-aware navigation solid. It does not validate stairs, handrails, headroom, structural safety or building-code compliance.


## Room-boundary coverage validation

`validateRoomBoundaryCoverage` in `src/geometry/room-coverage.ts` compares the boolean union of room polygons with an explicitly supplied target floor/usable-area domain. It reports uncovered area, room area outside the target and overlap between distinct room IDs separately, each with square-metre area totals and an explicit area tolerance. A room may contain multiple disjoint regions; each region may contain holes. A nested island is represented as another region inside a containing hole, avoiding ambiguous ring-depth inference.

The validator checks ring simplicity, winding, strict hole containment, hole intersections and non-positive geometry before running deterministic polygon-set operations. It does not infer the target floor boundary, assign semantic room names, or prove that extracted room faces are architecturally correct. Connecting it to each storey's extracted wall topology and deriving the target domain from the approved floor/slab model remain integration work.


The `validateWallNetworkRoomCoverage` adapter accepts bounded `RoomBoundary` faces from `buildWallNetwork` and runs the same coverage checks against an explicit target. An open wall network that extracts no bounded faces therefore reports the uncovered target area rather than silently treating the empty room set as complete. The target and extracted centreline faces must use the same plan-coordinate convention; this adapter does not offset room rings for wall thickness.


## Walkthrough integration

The first-person controller now builds joined wall regions from each storey's wall baselines and thicknesses, subtracts only explicitly hosted doors through the existing vertical opening-volume operation, and queries the selected vertical layer at the camera eye elevation. Windows remain solid for navigation. The swept-disc query is used at each movement candidate; the immutable building-model snapshot is the cache key for derived geometry. Invalid wall topology or an unsupported opening fails closed rather than silently allowing passage.

This integrates exact joined 2D wall-footprint collision and door-height filtering into the current walkthrough. It is still a horizontal circular footprint sampled along bounded movement substeps, not a full 3D body capsule. Stair handrails, stair edges, overhead headroom and body-height clearance remain separate work.


## Nested room boundary rings

`buildRegionsFromNestedRings` converts an unordered collection of simple boundary rings into a deterministic multipolygon hierarchy. It detects parent containment, normalizes outer rings counter-clockwise and direct holes clockwise, and emits depth-two islands as separate polygon regions (with deeper holes attached to those islands). Disjoint outer rings remain separate regions. By default, ring intersections/touches, duplicate IDs and invalid simple rings are rejected. The wall extractor opts into a narrow shared-edge mode for adjacent faces whose interiors lie on opposite sides of a shared collinear edge; point-only contacts, crossings, same-side overlaps and nested touching rings remain invalid.

The even-odd nesting hierarchy is a geometric representation, not semantic interpretation: it cannot decide whether a nested region is a courtyard void or a separately assigned room. Automatic extraction now uses this normalization for candidate regions, but semantic room assignment remains an explicit authoring decision.


## Storey-level room topology and coverage integration

`extractRoomsFromWallTopology` now passes bounded face rings through `buildRegionsFromNestedRings` with shared-edge adjacency enabled. Adjacent rooms that share a partition edge remain separate regions; strictly nested disconnected loops become holes, with depth-two islands emitted as separate regions. Isolated point contacts, crossings, same-side shared boundaries and nested rings touching their parent are rejected.

`RoomSpace.regions` stores one or more plan polygon regions with outer and hole rings. The legacy single `boundary` and rectangular `bounds` forms remain supported. Room lookup treats hole interiors and hole boundaries as outside the room.

A storey can supply an explicit `roomCoverageTarget` in the same plan-coordinate convention. Extraction reports uncovered, outside and overlapping room area against that target. `validateLevelRoomCoverage` checks authored rooms first on the requested storey and falls back to extracted rooms only when that storey has no authored rooms. A missing target is not inferred. The current adapter does not compensate centreline faces for wall thickness and does not derive targets from a slab; those are separate model/geometry decisions.
