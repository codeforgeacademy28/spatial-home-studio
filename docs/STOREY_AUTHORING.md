# Storey authoring contract

**Status:** storey creation, atomic architectural duplication, structural elevation propagation and domain-level bulk reassignment are implemented. Bulk reassignment UI, structural-aware duplication, MEP/architectural elevation propagation, persistence across devices and browser/device acceptance remain outstanding.

## Workflow

- Use **Add a level** in the project explorer to create a blank storey above the highest declared storey datum plus its floor-to-floor metadata.\n- Use **Duplicate active storey** to copy its floor boundary, walls, rooms, hosted openings and wall constraints to a new storey at the next available elevation. IDs are remapped with a fresh prefix and the operation is one undoable transaction.
- Select a storey in the project explorer to make it active.
- Edit its name, absolute base elevation and floor-to-floor metadata in **Storey properties**.
- Delete a storey only after its walls, rooms, explicit floor regions, structural elements/nodes and connected stairs have been removed or reassigned. The editor does not silently cascade-delete references.
- All accepted changes use the canonical immutable building edit command and shared in-session undo/redo history.

## Deterministic validation

- Storey IDs and names must be non-empty; elevation and floor-to-floor values must be finite; floor-to-floor height must be positive.
- Storey elevation datums must be separated by more than 1e-6 m.
- Every existing stair is revalidated against candidate storey elevations before an elevation edit is committed. Stair direction and declared total riser rise must remain valid. Metadata-only name/floor-to-floor edits do not revalidate unrelated legacy stair geometry.
- A storey datum edit is an atomic coordinated structural transaction. Structural nodes on the edited storey move by the same elevation delta; beams and foundations assigned to the storey move their base elevations; columns move their base elevation and recompute height against an attached top node, preserving a top node on an adjacent storey. If the resulting column height is non-positive or any connection becomes invalid, the complete edit is rejected. The inverse command stores the exact prior structural snapshot so undo restores values without floating-point drift.
- A failed command leaves the building snapshot and undo/redo history unchanged.
- Removing a storey referenced by walls, rooms, explicit floor regions, stairs, structural members or structural nodes is rejected by the domain command; the UI disables removal while those references exist.

## Explicit limitations

- Floor-to-floor metadata does not automatically move neighboring storeys. Each absolute elevation remains explicit.
- Moving a storey datum does not move plan coordinates, change beam plan geometry, or infer missing geometry. Wall heights and architectural components remain unchanged; review these separately.
- Connected stairs are revalidated in the same transaction. If their authored rise no longer matches the updated storey separation, the datum edit is rejected until the stair is updated.
- Storey duplication currently copies architectural plan geometry, rooms, hosted openings and wall constraints only. It intentionally rejects a source storey containing structural members/nodes; it does not copy stairs, MEP systems, roofs, ceilings, finishes, furniture or quantities. Structural topology needs a dedicated remapping and connection policy before it can be duplicated safely.\n- The `level.reassign` command supports explicit domain-level reassignment of walls, rooms and connected structural members/nodes. A multi-select/preview UI, stairs, and MEP/architectural system propagation remain outstanding.\n- Level reordering, cloud persistence and cross-device history remain outstanding.
- Stair geometry validation is a model-consistency check only. It is not a jurisdictional stair, fire-egress, accessibility or structural compliance result.
- Browser/device interaction and visual acceptance remain outstanding. Construction use requires applicable sourced standards and qualified professional review.


## Bulk reassignment command

The domain command `level.reassign` requires explicit source/target storey IDs and explicit ID lists for walls, rooms, structural members and structural nodes. It shifts absolute structural elevations by the source-to-target datum delta, validates all member/node relationships before commit, and rejects partial moves that would disconnect frame members. Hosted openings follow their host walls by stable host ID. Stairs are intentionally not reassigned by this command; their cross-storey relationships require a separate explicit edit.


## Parametric floor slab thickness

- The active storey properties panel exposes **Floor slab thickness (m)**. The value is optional in the canonical `Level` model; when absent, the renderer preserves the legacy 0.18 m display thickness.
- The slab top face follows the storey's absolute elevation. Positive thickness extrudes downward from that datum.
- Thickness edits use `level.update`, are validated as finite and positive, persisted in the existing version-1 project envelope, and restored exactly by undo/redo.
- Duplicating a storey copies an explicitly authored slab thickness. A new/legacy storey without the field uses the 0.18 m default.
- Existing floor-region outer rings, disconnected regions, courtyard holes and stair openings remain the slab footprint/void source.
- This is a geometric display parameter, not structural slab sizing. Reinforcement, design loads, deflection, punching shear, bearing, edge support, waterproofing, fire rating and applicable-code validation remain outstanding and require qualified review.


## Parametric single-plane roof authoring

- The project explorer can add a single-plane roof to the active storey. It copies explicit `floorRegions` when present; otherwise it uses the exterior-wall endpoint envelope expanded by half the largest selected wall thickness.
- Roof height is storey-relative. The top plane is anchored at the roof origin and evaluated from X/Z rise gradients; thickness is measured along the plane normal.
- Multiple disjoint polygon regions and explicit holes are retained; positive-area overlap between separate regions is rejected, while shared edges and nested islands within holes remain valid. Roof parameters and footprint rings persist in the existing version-1 local project envelope and participate in immutable add/update/remove history.
- Storey duplication copies roof planes with remapped IDs; deleting a storey that still owns a roof is rejected.
- This increment provides a single planar roof display only. It does not provide pointer-based footprint editing, gable/hip/multi-plane assemblies, ridge/valley junctions, roof openings, drainage, framing, structural load transfer, wind/snow/waterproofing or code checks. Roofs are not included in walkthrough collision yet.


## Stair landing ownership and collision

Intermediate landings are authored as part of the canonical stair connection and are copied with the stair model. Their footprints participate in the shared renderer/collision guard-gap calculation. Storey and stair geometry validation checks the landing's elevation against its riser index and confirms its footprint fits within the authored stair opening. These are geometry consistency checks only; landing perimeter guards, stairwell-edge guard closures and code compliance remain separate work.
