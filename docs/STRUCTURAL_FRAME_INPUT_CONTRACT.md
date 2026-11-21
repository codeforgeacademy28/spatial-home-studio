# Structural Frame Input Contract

**Status:** deterministic adapter boundary only; no solver is invoked  
**Date:** 2026-11-10

## Coordinate and unit contract

The authored plan model uses two-dimensional plan coordinates plus elevation. The adapter maps them explicitly to solver global axes:

- Global X = authored plan X (m)
- Global Y = authored elevation (m)
- Global Z = authored plan Z (m)
- Forces = N, distributed forces = N/m, moments = N·m
- Elastic modulus = Pa, density = kg/m³, section area = m², inertias and torsion constant = m⁴

The adapter never snaps endpoints. It relies on the existing structural validator's 0.02 m attachment tolerance and emits no solver node for a node that is not connected to a beam or column.

## Element and local-axis contract

Every beam/column is mapped to a two-node frame element using explicit member-end connection IDs. Shared authored node IDs remain shared; the adapter does not merge coincident-but-distinct nodes. Element length is computed from the mapped 3D endpoints and must be non-zero.

A deterministic right-handed local basis is constructed from the member axis. The projected global-up vector defines local Y except for near-vertical members, where global X is used as the reference. This is a provisional convention only. It must be matched to the selected solver's local-axis and section-property conventions with rotated-member benchmarks before results can be trusted. No local-axis roll is user-editable yet.

## Explicitly unsupported semantics

- Pinned joint labels do not identify which rotational DOFs are released in 3D. The adapter blocks them rather than releasing all rotations or guessing.
- Semi-rigid joints lack rotational spring stiffness and are blocked.
- Foundation envelopes, slabs, walls, diaphragms, soil springs and shell elements are not mapped.
- Load combinations are carried through as their explicit authored factor records but are not expanded or interpreted by this DTO. Jurisdictional factors and combination semantics still require independent review.
- Nodal loads on disconnected/non-frame nodes are rejected.
- The frame-input adapter does not infer self-weight, wind/seismic actions, code factors or load transformations. A separate explicit member-only self-weight helper can create global negative-Y line loads for beam and column members from assigned density, section area and gravity; it excludes foundations and non-frame building components.

## Output boundary

`buildStructuralFrameInput` returns a deterministic DTO with nodes, supports, elements, material/section values, local axes, per-load-case nodal/member actions, unexpanded load-combination factors and warnings, or a sorted list of blocking diagnostics. It does not invoke Awatif or another solver, assemble a stiffness matrix, calculate displacements/reactions/member forces, test matrix rank, detect mechanisms, or establish code compliance.

## Required next gates

1. Add explicit user-controlled local-axis roll and per-axis end-release modelling.
2. Verify coordinate, sign, local-axis, load and support mapping against the exact pinned solver version.
3. Build closed-form axial bar, cantilever and simply-supported beam benchmarks.
4. Compare portal/multi-storey and rotated-frame cases against an independently maintained reference solver.
5. Implement singularity/mechanism detection and force/moment equilibrium residual reporting.
6. Obtain qualified structural-engineer review before any project-facing analysis result is enabled.


## Load-case identity preservation

Member distributed loads are stored on their originating `FrameInputLoadCase` under `memberLoads`, rather than flattened onto an element. Nodal actions remain under `nodalLoads`. Load combinations retain their authored ID, name and sorted factor references in `loadCombinations`. The adapter does not expand combinations, apply jurisdictional factors, or convert global loads into local element components. This prevents the DTO boundary from discarding case identity while keeping solver-specific load transformation outside the current implementation.
