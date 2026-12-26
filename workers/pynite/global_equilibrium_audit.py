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

def _add(a, b):
    return tuple(a[i] + b[i] for i in range(3))

def _cross(a, b):
    return (a[1]*b[2]-a[2]*b[1], a[2]*b[0]-a[0]*b[2], a[0]*b[1]-a[1]*b[0])

def _axis(direction: str, magnitude: float):
    axes = {"FX": 0, "FY": 1, "FZ": 2}
    if direction not in axes:
        raise EquilibriumAuditInputError("member force direction must be global FX, FY or FZ")
    values = [0.0, 0.0, 0.0]
    values[axes[direction]] = magnitude
    return tuple(values)

def audit_global_equilibrium(nodes: Any, members: Any, loads: Any,
                             load_factors: Any, node_reactions: Any) -> dict[str, Any]:
    """Sum authored loads and actual solver reactions about global origin.

    Coordinates/member lengths m; forces N; distributed intensity N/m;
    moments N*m. Reaction order FX,FY,FZ,MX,MY,MZ. No reaction is inferred.
    """
    if not all(isinstance(x, list) for x in (nodes, members, loads, node_reactions)):
        raise EquilibriumAuditInputError("nodes, members, loads and node_reactions must be arrays")
    if not isinstance(load_factors, dict) or not load_factors:
        raise EquilibriumAuditInputError("load_factors must be a non-empty mapping")
    factors = {}
    for case, value in load_factors.items():
        if not isinstance(case, str) or not case:
            raise EquilibriumAuditInputError("load case IDs must be non-empty strings")
        factors[case] = _n(value, f"factor {case}")
    positions = {}
    for node in nodes:
        if not isinstance(node, dict) or not isinstance(node.get("name"), str):
            raise EquilibriumAuditInputError("each node requires a name")
        name = node["name"]
        if name in positions:
            raise EquilibriumAuditInputError(f"duplicate node {name}")
        positions[name] = tuple(_n(node.get(k), f"{name}.{k}") for k in ("xM","yM","zM"))
    member_map = {}
    for member in members:
        if not isinstance(member, dict) or not isinstance(member.get("name"), str):
            raise EquilibriumAuditInputError("each member requires a name")
        name, ni, nj = member["name"], member.get("iNode"), member.get("jNode")
        if name in member_map or ni not in positions or nj not in positions:
            raise EquilibriumAuditInputError(f"duplicate member or unresolved endpoints: {name}")
        delta = tuple(positions[nj][i]-positions[ni][i] for i in range(3))
        length = math.hypot(*delta)
        declared = _n(member.get("lengthM"), f"{name}.lengthM")
        if length <= 1e-12 or abs(length-declared) > 1e-9*max(1.0,length):
            raise EquilibriumAuditInputError(f"member {name} has inconsistent length")
        member_map[name] = (ni, nj, length, delta)
    applied_f = applied_m = (0.0,0.0,0.0)
    for index, load in enumerate(loads):
        if not isinstance(load,dict) or load.get("caseName") not in factors:
            raise EquilibriumAuditInputError(f"load {index} has no selected factor")
        factor, kind = factors[load["caseName"]], load.get("kind")
        if kind == "node-load":
            name = load.get("nodeName")
            if name not in positions:
                raise EquilibriumAuditInputError(f"load {index} has unknown node")
            mag = _n(load.get("magnitude"),f"load {index}.magnitude")*factor
            direction = load.get("direction")
            if direction in ("FX","FY","FZ"):
                force = _axis(direction,mag)
                moment = _cross(positions[name],force)
            elif direction in ("MX","MY","MZ"):
                v=[0.0]*3; v[{"MX":0,"MY":1,"MZ":2}[direction]]=mag
                force,moment=(0.0,0.0,0.0),tuple(v)
            else:
                raise EquilibriumAuditInputError(f"load {index} has invalid nodal direction")
        elif kind == "member-point-load":
            member=member_map.get(load.get("memberName"))
            if member is None: raise EquilibriumAuditInputError(f"load {index} has unknown member")
            ni,nj,length,delta=member
            distance=_n(load.get("distanceFromStartM"),f"load {index}.distance")
            if distance<0 or distance>length: raise EquilibriumAuditInputError(f"load {index} lies outside member")
            ratio=distance/length
            point=tuple(positions[ni][i]+ratio*delta[i] for i in range(3))
            mag=_n(load.get("magnitudeN"),f"load {index}.magnitudeN")*factor
            force=_axis(load.get("direction"),mag); moment=_cross(point,force)
        elif kind == "member-distributed-load":
            member=member_map.get(load.get("memberName"))
            if member is None: raise EquilibriumAuditInputError(f"load {index} has unknown member")
            ni,nj,length,delta=member
            a=_n(load.get("startDistanceM"),f"load {index}.start")
            b=_n(load.get("endDistanceM"),f"load {index}.end")
            if a<0 or b>length or b<=a: raise EquilibriumAuditInputError(f"load {index} has invalid interval")
            q0=_n(load.get("startIntensityNPerM"),f"load {index}.q0")*factor
            q1=_n(load.get("endIntensityNPerM"),f"load {index}.q1")*factor
            direction=load.get("direction")
            if direction not in ("FX","FY","FZ"): raise EquilibriumAuditInputError(f"load {index} has invalid global direction")
            span=b-a
            resultant=span*(q0+q1)/2
            first=span*((2*a+b)*q0+(a+2*b)*q1)/6
            force=_axis(direction,resultant)
            unit=tuple(component/length for component in delta)
            moment_about_i=_cross(unit,_axis(direction,first))
            moment=_add(_cross(positions[ni],force),moment_about_i)
        else:
            raise EquilibriumAuditInputError(f"load {index} has unsupported kind")
        applied_f,applied_m=_add(applied_f,force),_add(applied_m,moment)
    reaction_f=reaction_m=(0.0,0.0,0.0)
    seen=set()
    for index,reaction in enumerate(node_reactions):
        if not isinstance(reaction,dict): raise EquilibriumAuditInputError(f"reaction {index} must be an object")
        name=reaction.get("nodeName")
        if name not in positions or name in seen: raise EquilibriumAuditInputError(f"reaction {index} has unknown or duplicate node")
        seen.add(name); values=reaction.get("reactionsNAndNm")
        if not isinstance(values,(list,tuple)) or len(values)!=6: raise EquilibriumAuditInputError(f"reaction {index} must contain six components")
        v=tuple(_n(x,f"reaction {index}[{i}]") for i,x in enumerate(values))
        reaction_f=_add(reaction_f,v[:3])
        reaction_m=_add(reaction_m,_add(_cross(positions[name],v[:3]),v[3:]))
    rf,rm=_add(applied_f,reaction_f),_add(applied_m,reaction_m)
    if not all(math.isfinite(x) for x in (*rf,*rm)): raise EquilibriumAuditInputError("equilibrium residual is non-finite")
    return {"status":"computed-not-a-design-check","momentReference":"global-origin",
        "units":{"force":"N","moment":"N*m"},
        "applied":{"forceN":applied_f,"momentAboutOriginNm":applied_m},
        "supportReactions":{"forceN":reaction_f,"momentAboutOriginNm":reaction_m},
        "residual":{"forceN":rf,"momentAboutOriginNm":rm},"reactionNodeCount":len(seen),
        "limitations":["Uses only explicitly supplied solver reactions.",
        "Member loads are interpreted as global uppercase FX/FY/FZ.",
        "Does not verify member-end actions, mechanisms, conditioning, stability or design adequacy.",
        "A small residual is not a safety or code-compliance determination."]}
