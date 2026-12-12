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
- sourceFingerprint: ring-v1 plus a canonical JSON coordinate sequence with normalized winding and start vertex.
- roomId: semantic group ID. Multiple disjoint outer regions may share it.
- name: consistent display name for that semantic room ID.

The fingerprint is invariant to cyclic start vertex and winding, but exact vertex/segmentation changes intentionally invalidate it. This is conservative and prevents an old courtyard/room decision from silently applying to altered geometry.

## Editing and persistence

The plan editor supports assigning a candidate to a new semantic room or an existing topology-derived room. Assignments are immutable level edits and therefore participate in undo/redo and local project persistence. Stale assignments can be reassigned or cleared. Duplicated storeys start without assignments because their wall IDs and topology are remapped.

Authored RoomSpace records remain authoritative on a storey. The topology assignment workflow is used when that storey relies on wall-topology fallback; it does not silently merge authored and derived room sets.

## Validation boundary

Room coverage is checked only against an explicit usable floor domain. Unassigned candidates remain uncovered. This feature validates geometric topology and area allocation only; it does not establish fire-egress, occupancy, accessibility, construction-code or other regulatory compliance.
