"""Independent global force/moment bookkeeping for a PyNite model plan."""
from __future__ import annotations
import math
import numbers
from typing import Any

class EquilibriumAuditInputError(ValueError):
    pass

def _n(value: Any, label: str) -> float:
    if isinstance(value, bool) or not isinstance(value, numbers.Real):
        raise EquilibriumAuditInputError(f"{label} must be a finite real number")
    result = float(value)
    if not math.isfinite(result):
        raise EquilibriumAuditInputError(f"{label} must be a finite real number")
    return result

def _v3(value: Any, label: str) -> tuple[float, float, float]:
    if not isinstance(value, (list, tuple)) or len(value) != 3:
        raise EquilibriumAuditInputError(f"{label} must contain three components")
    return tuple(_n(x, f"{label}[{i}]") for i, x in enumerate(value))

def _add(a, b):
    return tuple(a[i] + b[i] for i in range(3))

def _cross(a, b):
    return (a[1]*b[2]-a[2]*b[1], a[2]*b[0]-a[0]*b[2], a[0]*b[1]-a[1]*b[0])

def _axis(direction: str, magnitude: float):
    axes = {"FX": 0, "FY": 1, "FZ": 2}
    if direction not in axes:
        raise EquilibriumAuditInputError("member force direction must be global FX, FY or FZ")
    result = [0.0, 0.0, 0.0]
    result[axes[direction]] = magnitude
    return tuple(result)

def audit_global_equilibrium(nodes: Any, members: Any, loads: Any,
                             load_factors: Any, node_reactions: Any) -> dict[str, Any]:
    """Sum authored loads and actual solver reactions about global origin.

    Units: coordinates m, forces N, distributed intensities N/m, moments N*m.
    Reaction order: FX,FY,FZ,MX,MY,MZ. No reaction is inferred or defaulted.
    """
    if not all(isinstance(x, list) for x in (nodes, members, loads, node_reactions)):
        raise EquilibriumAuditInputError("nodes, members, loads and node_reactions must be arrays")
    if not isinstance(load_factors, dict) or not load_factors:
        raise EquilibriumAuditInputError("load_factors must be a non-empty mapping")
    factors = {case: _n(value, f"factor {case}") for case, value in load_factors.items()}
    if any(not isinstance(case, str) or not case for case in factors):
        raise EquilibriumAuditInputError("load case IDs must be non-empty strings")
    node_pos = {}
    for node in nodes:
        if not isinstance(node, dict) or not isinstance(node.get("name"), str):
            raise EquilibriumAuditInputError("each node requires a name")
        name = node["name"]
        if name in node_pos:
            raise EquilibriumAuditInputError(f"duplicate node {name}")
        node_pos[name] = tuple(_n(node.get(k), f"{name}.{k}") for k in ("xM", "yM", "zM"))
    member_map = {}
    for member in members:
        if not isinstance(member, dict) or not isinstance(member.get("name"), str):
            raise EquilibriumAuditInputError("each member requires a name")
        name, ni, nj = member["name"], member.get("iNode"), member.get("jNode")
        if name in member_map or ni not in node_pos or nj not in node_pos:
            raise EquilibriumAuditInputError(f"duplicate member or unresolved endpoints: {name}")
        delta = tuple(node_pos[nj][i] - node_pos[ni][i] for i in range(3))
        length = math.hypot(*delta)
        declared = _n(member.get("lengthM"), f"{name}.lengthM")
        if length <= 1e-12 or abs(length-declared) > 1e-9*max(1.0, length):
            raise EquilibriumAuditInputError(f"member {name} has inconsistent length")
        member_map[name] = (ni, length)
    applied_f = (0.0, 0.0, 0.0)
    applied_m = (0.0, 0.0, 0.0)
    for index, load in enumerate(loads):
        if not isinstance(load, dict) or load.get("caseName") not in factors:
            raise EquilibriumAuditInputError(f"load {index} has no selected factor")
        factor = factors[load["caseName"]]
        kind = load.get("kind")
        if kind == "node-load":
            node = load.get("nodeName")
            if node not in node_pos:
                raise EquilibriumAuditInputError(f"load {index} has unknown node")
            magnitude = _n(load.get("magnitude"), f"load {index}.magnitude") * factor
            direction = load.get("direction")
            if direction in ("FX", "FY", "FZ"):
                force = _axis(direction, magnitude)
                moment = _cross(node_pos[node], force)
            elif direction in ("MX", "MY", "MZ"):
                axis = {"MX": 0, "MY": 1, "MZ": 2}[direction]
                m = [0.0, 0.0, 0.0]
                m[axis] = magnitude
                force, moment = (0.0, 0.0, 0.0), tuple(m)
            else:
                raise EquilibriumAuditInputError(f"load {index} has invalid nodal direction")
        elif kind == "member-point-load":
            member = member_map.get(load.get("memberName"))
            if member is None:
                raise EquilibriumAuditInputError(f"load {index} has unknown member")
            ni, length = member
            distance = _n(load.get("distanceFromStartM"), f"load {index}.distance")
            if distance < 0 or distance > length:
                raise EquilibriumAuditInputError(f"load {index} lies outside member")
            other = next(x for x in members if x["name"] == load["memberName"])["jNode"]
            ratio = distance / length
            position = tuple(node_pos[ni][i] + ratio*(node_pos[other][i]-node_pos[ni][i]) for i in range(3))
            magnitude = _n(load.get("magnitudeN"), f"load {index}.magnitudeN") * factor
            force = _axis(load.get("direction"), magnitude)
            moment = _cross(position, force)
        elif kind == "member-distributed-load":
            member = member_map.get(load.get("memberName"))
            if member is None:
                raise EquilibriumAuditInputError(f"load {index} has unknown member")
            ni, length = member
            start = _n(load.get("startDistanceM"), f"load {index}.start")
            end = _n(load.get("endDistanceM"), f"load {index}.end")
            if start < 0 or end > length or end <= start:
                raise EquilibriumAuditInputError(f"load {index} has invalid interval")
            q0 = _n(load.get("startIntensityNPerM"), f"load {index}.q0") * factor
            q1 = _n(load.get("endIntensityNPerM"), f"load {index}.q1") * factor
            axis = {"FX": 0, "FY": 1, "FZ": 2}.get(load.get("direction"))
            if axis is None:
                raise EquilibriumAuditInputError(f"load {index} has invalid global direction")
            span = end-start
            resultant = span*(q0+q1)/2
            first = span*((2*start+end)*q0+(start+2*end)*q1)/6
            fv, mv = [0.0]*3, [0.0]*3
            fv[axis], mv[axis] = resultant, first
            force = tuple(fv)
            moment = _add(_cross(node_pos[ni], force), tuple(mv))
        else:
            raise EquilibriumAuditInputError(f"load {index} has unsupported kind")
        applied_f, applied_m = _add(applied_f, force), _add(applied_m, moment)
    reaction_f, reaction_m = (0.0, 0.0, 0.0), (0.0, 0.0, 0.0)
    seen = set()
    for index, reaction in enumerate(node_reactions):
        if not isinstance(reaction, dict):
            raise EquilibriumAuditInputError(f"reaction {index} must be an object")
        name = reaction.get("nodeName")
        if name not in node_pos or name in seen:
            raise EquilibriumAuditInputError(f"reaction {index} has unknown or duplicate node")
        seen.add(name)
        values = reaction.get("reactionsNAndNm")
        if not isinstance(values, (list, tuple)) or len(values) != 6:
            raise EquilibriumAuditInputError(f"reaction {index} must contain six components")
        v = tuple(_n(x, f"reaction {index}[{i}]") for i, x in enumerate(values))
        force = v[:3]
        moment = _add(_cross(node_pos[name], force), v[3:])
        reaction_f, reaction_m = _add(reaction_f, force), _add(reaction_m, moment)
    residual_f, residual_m = _add(applied_f, reaction_f), _add(applied_m, reaction_m)
    if not all(math.isfinite(x) for x in (*residual_f, *residual_m)):
        raise EquilibriumAuditInputError("equilibrium residual is non-finite")
    return {
        "status": "computed-not-a-design-check",
        "momentReference": "global-origin",
        "units": {"force": "N", "moment": "N*m"},
        "applied": {"forceN": applied_f, "momentAboutOriginNm": applied_m},
        "supportReactions": {"forceN": reaction_f, "momentAboutOriginNm": reaction_m},
        "residual": {"forceN": residual_f, "momentAboutOriginNm": residual_m},
        "reactionNodeCount": len(seen),
        "limitations": ["Uses only explicitly supplied solver reactions.",
            "Member loads are interpreted as global uppercase FX/FY/FZ.",
            "Does not verify member-end actions, mechanisms, conditioning, stability or design adequacy.",
            "A small residual is not a safety or code-compliance determination."]
    }
