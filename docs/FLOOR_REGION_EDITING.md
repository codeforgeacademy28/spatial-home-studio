# Floor-region editing contract

Status: deterministic editing operations implemented; interactive controls remain a follow-up.

## Canonical meaning

A storey's `floorRegions` is an explicit collection of disconnected usable floor polygons. Each region has one outer ring and zero or more hole rings. A hole represents an intentional void such as a courtyard or service opening. Multiple outer regions represent disconnected floor islands, not an inferred connection.

## Editing operations

`src/editor/floor-region-editing.ts` provides immutable operations to:

- append a disconnected outer region;
- append a hole to an explicitly selected parent region;
- remove one hole by explicit region/hole index; and
- remove one disconnected region by explicit index.

Every operation returns detached nested arrays and leaves the input unchanged. Invalid indices fail before producing a result. Parent assignment is always explicit; the helper does not infer whether a nested ring is a courtyard, a separate room, or an island.

## Validation boundary

These helpers only transform the region collection. They do not certify polygon geometry. The resulting collection must still pass the canonical `level.update` edit command, which owns finite-coordinate, ring simplicity, winding, hole containment, overlap and model-invariant validation. A rejected edit must leave the canonical building snapshot and undo history unchanged.

The renderer consumes only validated canonical regions. Do not render an uncommitted preview as authoritative geometry, infer floor extent from wall centrelines, or treat a successful polygon operation as building-code or structural approval.

## Remaining work

- Add plan-editor controls for selecting a floor region, drawing/appending disconnected regions and drawing/removing courtyard holes.
- Add live floor-versus-room coverage diagnostics with actionable gap/overlap/outside-area feedback.
- Add browser pointer/touch acceptance and visual regression fixtures.
- Keep floor-region authoring distinct from semantic room assignment; nested boundaries require explicit user intent.
