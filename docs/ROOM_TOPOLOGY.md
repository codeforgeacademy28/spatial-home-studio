# Room topology and semantic assignment

## Geometry versus meaning

A planar ring-containment hierarchy is geometric only. It cannot decide whether an inner loop represents a courtyard void, a separately occupied room, a lightwell or another semantic space. The editor must never infer that decision from ring depth alone.

## Extraction contract

1. Build a deterministic noded wall graph for one storey.
2. Extract bounded simple faces and normalize shared-edge/nested relationships.
3. If there are no nested rings, generic placeholder spaces may be generated for navigation.
4. If any nested ring exists, return even-depth outer-region candidates. Do not publish them as semantic rooms until every candidate has an explicit current assignment.
5. Keep direct odd-depth children as holes of their parent region. A depth-two island is a separate candidate and requires its own assignment.
6. Compare every assignment fingerprint before applying it. Missing, changed or orphaned assignments remain visible and invalidate topology-derived coverage.

## Assignment record

Each Level.roomTopologyAssignments entry contains:

- sourceRingId: stable ID emitted by the bounded wall-face extractor.
- sourceFingerprint: `region-v2`, containing the canonical outer-ring fingerprint plus a sorted list of every direct-hole fingerprint.
- roomId: semantic group ID. Multiple disjoint outer regions may share it.
- name: consistent display name for that semantic room ID.

The `region-v2` fingerprint is invariant to cyclic start vertex, winding and hole-list ordering. It includes the outer ring and every direct hole, so moving, adding or removing a courtyard/lightwell boundary invalidates the old semantic decision even when the outer perimeter is unchanged. Exact coordinates and segmentation remain significant. Legacy `ring-v1` records remain readable for project compatibility, but are treated as stale for nested candidates and must be explicitly reassigned.

## Editing and persistence

The plan editor supports assigning a candidate to a new semantic room or an existing topology-derived room. Assignments are immutable level edits and therefore participate in undo/redo and local project persistence. Stale assignments can be reassigned or cleared. Duplicated storeys start without assignments because their wall IDs and topology are remapped.

Authored RoomSpace records remain authoritative on a storey. The topology assignment workflow is used when that storey relies on wall-topology fallback; it does not silently merge authored and derived room sets.

## Validation boundary

Room coverage is checked only against an explicit usable floor domain. Unassigned candidates remain uncovered. This feature validates geometric topology and area allocation only; it does not establish fire-egress, occupancy, accessibility, construction-code or other regulatory compliance.


## Boundary clearance tolerance

Strict hole containment uses the shared point-on-segment predicate. Its final test is Euclidean distance to the closest point on each finite parent-ring segment, including circular endpoint caps. A hole boundary within the configured physical linear tolerance of its parent outer ring is treated as touching and rejected; a vertex whose X and Y offsets are each below tolerance but whose radial distance exceeds tolerance is not incorrectly classified as boundary. The tolerance is an explicit geometry input, not a hidden editor snap distance.


Wall-network endpoint-to-endpoint touches within the Euclidean linear tolerance are represented by one deterministic endpoint in the derived graph. The source wall baselines remain unchanged; ambiguous snaps that would collapse a short segment are not applied. This does not perform transitive fuzzy clustering or automatic repair of arbitrary near-coincident networks.


## Shared-edge tolerance consistency

When `allowSharedBoundaries` is enabled, a touch is accepted only when its common endpoint belongs to a collinear shared edge and the two face interiors are on opposite sides. The endpoint-on-edge check uses the shared Euclidean `pointOnSegment` predicate from `primitives.ts`; it does not use a second area-only determinant or an axis-aligned expanded box. Diagonal shared boundaries therefore use the same radial physical tolerance as wall-network junctions and strict room-hole clearance. A diagonal near-miss whose individual X/Y offsets are below tolerance but whose Euclidean distance exceeds it remains rejected.
