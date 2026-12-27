"""Isolated JSON-line execution adapter for the pinned PyNiteFEA 3.2.1 source.

The worker accepts only the deterministic SI model-plan format emitted by
src/domain/pynite-fea-3-2-1-model-plan.ts. It intentionally supports first-order
linear frame analysis only; it is not a design/code-checking engine.
"""
from __future__ import annotations

import json
import math
import numbers
import sys
from typing import Any, Callable

from global_equilibrium_audit import EquilibriumAuditInputError, audit_global_equilibrium

SOLVER_VERSION = "3.2.1"
SOURCE_REVISION = "88787712a4b0ff2269d266dbef75612e7f8802a9"
SOURCE_URL = "https://github.com/JWock82/Pynite/tree/88787712a4b0ff2269d266dbef75612e7f8802a9"
ANALYSIS_COMBINATION = "__SHS_SELECTED_ANALYSIS__"
NODE_DOF_NAMES = ("DX", "DY", "DZ", "RX", "RY", "RZ")
REACTION_NAMES = ("RxnFX", "RxnFY", "RxnFZ", "RxnMX", "RxnMY", "RxnMZ")


class WorkerError(ValueError):
    def __init__(self, code: str, message: str):
        super().__init__(message)
        self.code = code


def _finite(value: Any, label: str) -> float:
    if isinstance(value, bool) or not isinstance(value, (int, float)) or not math.isfinite(value):
        raise WorkerError("INVALID_NUMBER", label + " must be a finite number")
    return float(value)


def _id(value: Any, label: str) -> str:
    if not isinstance(value, str) or not value.strip():
        raise WorkerError("INVALID_ID", label + " must be a non-empty string")
    return value


def _unique(items: Any, label: str, name_key: str = "name") -> list[dict[str, Any]]:
    if not isinstance(items, list):
        raise WorkerError("INVALID_PLAN", label + " must be an array")
    seen: set[str] = set()
    result = []
    for item in items:
        if not isinstance(item, dict):
            raise WorkerError("INVALID_PLAN", label + " entries must be objects")
        name = _id(item.get(name_key), label + " name")
        if name in seen:
            raise WorkerError("DUPLICATE_ID", "Duplicate " + label + " name: " + name)
        seen.add(name)
        result.append(item)
    return result


def _dot(a: tuple[float, float, float], b: tuple[float, float, float]) -> float:
    return sum(a[index] * b[index] for index in range(3))


def _cross(a: tuple[float, float, float], b: tuple[float, float, float]) -> tuple[float, float, float]:
    return (a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0])


def _normalize(vector: tuple[float, float, float], label: str) -> tuple[float, float, float]:
    length = math.hypot(*vector)
    if not math.isfinite(length) or length <= 1e-12:
        raise WorkerError("INVALID_MEMBER_AXIS", label + " cannot be normalized")
    return (vector[0] / length, vector[1] / length, vector[2] / length)


def _py_nite_rotation_degrees(start: dict[str, Any], end: dict[str, Any], roll: float) -> float:
    """Mirror the pinned Member3D.T() basis and TS adapter's canonical-roll mapping."""
    delta = (end["xM"] - start["xM"], end["yM"] - start["yM"], end["zM"] - start["zM"])
    length = math.hypot(*delta)
    if not math.isfinite(length) or length <= 1e-9:
        raise WorkerError("INVALID_MEMBER_AXIS", "Member axis length must exceed 1e-9 m")
    x = _normalize(delta, "member local x")
    global_y = (0.0, 1.0, 0.0)
    reference = (0.0, 0.0, 1.0) if abs(_dot(x, global_y)) > 0.99 else global_y
    projection = _dot(reference, x)
    canonical_y = _normalize(tuple(reference[i] - projection * x[i] for i in range(3)), "canonical local y")
    canonical_z = _cross(x, canonical_y)
    cosine, sine = math.cos(roll), math.sin(roll)
    target_y = _normalize(tuple(cosine * canonical_y[i] + sine * canonical_z[i] for i in range(3)), "rolled local y")

    def close(a: float, b: float) -> bool:
        return a == b or abs(a - b) <= 1e-9 * max(abs(a), abs(b))

    if close(start["xM"], end["xM"]) and close(start["zM"], end["zM"]):
        py_y = (-1.0, 0.0, 0.0) if end["yM"] > start["yM"] else (1.0, 0.0, 0.0)
        py_z = (0.0, 0.0, 1.0)
    elif close(start["yM"], end["yM"]):
        py_y = (0.0, 1.0, 0.0)
        py_z = _normalize(_cross(x, py_y), "PyNite local z")
    else:
        planar = (delta[0], 0.0, delta[2])
        py_z = _normalize(_cross(planar, x) if end["yM"] > start["yM"] else _cross(x, planar), "PyNite local z")
        py_y = _normalize(_cross(py_z, x), "PyNite local y")

    cross_xy = _cross(x, py_y)
    basis_error = max(abs(_dot(x, py_y)), abs(_dot(x, py_z)), abs(_dot(py_y, py_z)),
                      abs(math.hypot(*py_y) - 1.0), abs(math.hypot(*py_z) - 1.0),
                      math.hypot(*(cross_xy[i] - py_z[i] for i in range(3))))
    if basis_error > 1e-8:
        raise WorkerError("UNSUPPORTED_MEMBER_AXIS_BASIS", "Pinned PyNite local-axis basis is not orthonormal within adapter tolerance")
    angle = math.atan2(_dot(py_z, target_y), _dot(py_y, target_y))
    angle = ((angle + math.pi) % (2 * math.pi)) - math.pi
    return 0.0 if abs(angle) < 1e-14 else angle * 180.0 / math.pi


def validate_plan(plan: Any) -> dict[str, Any]:
    if not isinstance(plan, dict):
        raise WorkerError("INVALID_PLAN", "Request must contain a model-plan object")
    solver = plan.get("solver")
    if not isinstance(solver, dict) or solver.get("id") != "PyNiteFEA" or solver.get("version") != SOLVER_VERSION or solver.get("sourceRevision") != SOURCE_REVISION or solver.get("licenseExpression") != "MIT" or solver.get("sourceUrl") != SOURCE_URL or solver.get("execution") != "not-executed":
        raise WorkerError("SOLVER_PIN_MISMATCH", "Worker accepts only the not-yet-executed PyNiteFEA 3.2.1 MIT plan at the pinned immutable source revision")
    analysis = plan.get("analysis")
    if plan.get("units") != "SI" or not isinstance(analysis, dict) or analysis.get("method") != "FEModel3D.analyze_linear":
        raise WorkerError("UNSUPPORTED_ANALYSIS", "Only the pinned first-order linear SI frame-analysis plan is supported")
    if analysis.get("log") is not False or analysis.get("checkStability") is not True or analysis.get("checkStatics") is not True or analysis.get("sparse") is not True:
        raise WorkerError("UNSAFE_ANALYSIS_OPTIONS", "Stability/statics checks and sparse first-order analysis are mandatory")
    combination = plan.get("loadCombination")
    if not isinstance(combination, dict) or combination.get("name") != ANALYSIS_COMBINATION:
        raise WorkerError("INVALID_COMBINATION", "Unexpected or malformed internal analysis-combination definition")

    selection = plan.get("sourceAnalysisSelection")
    if not isinstance(selection, dict) or selection.get("kind") not in ("load-case", "load-combination"):
        raise WorkerError("INVALID_ANALYSIS_SELECTION", "Source analysis selection must be a load case or load combination")
    _id(selection.get("id"), "source analysis selection ID")
    nodes = _unique(plan.get("nodes"), "node")
    materials = _unique(plan.get("materials"), "material")
    sections = _unique(plan.get("sections"), "section")
    members = _unique(plan.get("members"), "member")
    if len(nodes) > 10000 or len(members) > 10000 or len(materials) > 1000 or len(sections) > 1000:
        raise WorkerError("MODEL_LIMIT_EXCEEDED", "Model exceeds the reference worker's configured entity limits")
    node_by_id = {item["name"]: item for item in nodes}
    node_ids = set(node_by_id)
    material_ids = {item["name"] for item in materials}
    section_ids = {item["name"] for item in sections}
    member_by_id = {item["name"]: item for item in members}
    member_ids = set(member_by_id)
    if not nodes or not members or not materials or not sections:
        raise WorkerError("EMPTY_FRAME", "A frame requires nodes, members, materials and sections")

    for node in nodes:
        for key in ("xM", "yM", "zM"):
            _finite(node.get(key), "node." + key)
    for material in materials:
        for key in ("elasticModulusPa", "shearModulusPa", "poissonRatio", "rhoNPerM3"):
            _finite(material.get(key), "material." + key)
        density = _finite(material.get("densityKgPerM3"), "material.densityKgPerM3")
        poisson = material["poissonRatio"]
        expected_shear = material["elasticModulusPa"] / (2.0 * (1.0 + poisson)) if -1.0 < poisson < 0.5 else float("nan")
        if material["elasticModulusPa"] <= 0 or material["shearModulusPa"] <= 0 or density <= 0 or material["rhoNPerM3"] <= 0 or not math.isfinite(expected_shear):
            raise WorkerError("INVALID_MATERIAL", "Material moduli/density or isotropic Poisson ratio are invalid")
        if abs(material["shearModulusPa"] - expected_shear) > 1e-9 * max(1.0, expected_shear):
            raise WorkerError("MATERIAL_SHEAR_MISMATCH", "Shear modulus must match E/[2(1+nu)] for the isotropic model")
        if abs(material["rhoNPerM3"] - density * 9.80665) > 1e-9 * max(1.0, material["rhoNPerM3"]):
            raise WorkerError("MATERIAL_DENSITY_MISMATCH", "PyNite rho must equal canonical mass density multiplied by standard gravity")
        for strength in ("yieldStrengthPa", "compressiveStrengthPa", "tensileStrengthPa"):
            if material.get(strength) is not None and _finite(material[strength], "material." + strength) < 0:
                raise WorkerError("INVALID_MATERIAL_STRENGTH", "Material strength metadata must be non-negative")
    for section in sections:
        for key in ("areaM2", "inertiaYM4", "inertiaZM4", "torsionalConstantM4"):
            if _finite(section.get(key), "section." + key) <= 0:
                raise WorkerError("INVALID_SECTION", "Section properties must be strictly positive")
    for member in members:
        if member.get("iNode") not in node_ids or member.get("jNode") not in node_ids or member.get("iNode") == member.get("jNode"):
            raise WorkerError("INVALID_MEMBER_NODES", "Member references missing or identical end nodes")
        if member.get("materialName") not in material_ids or member.get("sectionName") not in section_ids:
            raise WorkerError("INVALID_MEMBER_PROPERTY", "Member references a missing material or section")
        if member.get("sourceKind") not in ("beam", "column"):
            raise WorkerError("INVALID_MEMBER_KIND", "Member source kind must be beam or column")
        roll = _finite(member.get("sourceLocalAxisRollRad"), "member.sourceLocalAxisRollRad")
        rotation = _finite(member.get("rotationDegrees"), "member.rotationDegrees")
        expected_rotation = _py_nite_rotation_degrees(node_by_id[member["iNode"]], node_by_id[member["jNode"]], roll)
        angle_error = ((rotation - expected_rotation + 180.0) % 360.0) - 180.0
        if abs(angle_error) > 1e-8:
            raise WorkerError("MEMBER_ROTATION_PROVENANCE_MISMATCH", "PyNite rotation does not match member geometry and authored local-axis roll") 
        for end_name in ("startConnection", "endConnection"):
            connection = member.get(end_name)
            if not isinstance(connection, dict) or connection.get("type") not in ("rigid", "pinned"):
                raise WorkerError("INVALID_MEMBER_CONNECTION", "Member end connection metadata is malformed")
            _id(connection.get("id"), "member connection ID")
            explicit = connection.get("explicitReleases")
            if not isinstance(explicit, dict) or any(type(explicit.get(axis)) is not bool for axis in ("rx", "ry", "rz")):
                raise WorkerError("INVALID_MEMBER_CONNECTION", "Member end explicit rotational releases must contain rx, ry and rz booleans")
            if connection["type"] == "pinned" and not any(explicit[axis] for axis in ("rx", "ry", "rz")):
                raise WorkerError("PINNED_RELEASES_REQUIRED", "A pinned connection label does not infer a release pattern; author at least one rotational release explicitly")
        length = _finite(member.get("lengthM"), "member.lengthM")
        if length <= 0:
            raise WorkerError("INVALID_MEMBER_LENGTH", "Member length must be positive")
        start = node_by_id[member["iNode"]]
        end = node_by_id[member["jNode"]]
        geometric_length = math.sqrt(sum((end[axis] - start[axis]) ** 2 for axis in ("xM", "yM", "zM")))
        if abs(length - geometric_length) > 1e-9 * max(1.0, geometric_length):
            raise WorkerError("MEMBER_LENGTH_MISMATCH", "Serialized member length does not match its endpoint coordinates")

    supports = plan.get("supports")
    if not isinstance(supports, list) or len(supports) > 10000:
        raise WorkerError("INVALID_SUPPORTS", "Supports must be an array within the configured entity limit")
    support_ids: set[str] = set()
    supported_nodes: set[str] = set()
    for support in supports:
        if not isinstance(support, dict):
            raise WorkerError("INVALID_SUPPORT", "Support entries must be objects")
        sid = _id(support.get("supportId"), "support ID")
        if sid in support_ids:
            raise WorkerError("DUPLICATE_ID", "Duplicate support ID: " + sid)
        support_ids.add(sid)
        if support.get("nodeName") not in node_ids:
            raise WorkerError("INVALID_SUPPORT_NODE", "Support references a missing node")
        if support["nodeName"] in supported_nodes:
            raise WorkerError("DUPLICATE_NODE_SUPPORT", "PyNite def_support replaces rather than accumulates restraints; provide one combined mask per node")
        supported_nodes.add(support["nodeName"])
        if support.get("sourceKind") not in ("fixed", "pinned", "roller", "custom"):
            raise WorkerError("INVALID_SUPPORT_KIND", "Support semantic provenance kind is invalid")
        mask = support.get("restraintMask")
        if not isinstance(mask, list) or len(mask) != 6 or any(type(flag) is not bool for flag in mask):
            raise WorkerError("INVALID_SUPPORT_MASK", "Support restraint mask must contain six booleans")

    releases = plan.get("releases")
    if not isinstance(releases, list) or len(releases) != len(members):
        raise WorkerError("INVALID_RELEASES", "Every member must have exactly one explicit release definition")
    release_members: set[str] = set()
    for release in releases:
        if not isinstance(release, dict) or release.get("memberName") not in member_ids:
            raise WorkerError("INVALID_RELEASE_MEMBER", "Release references a missing member")
        if release["memberName"] in release_members:
            raise WorkerError("DUPLICATE_RELEASE", "Member release definition must be unique")
        release_members.add(release["memberName"])
        flags = release.get("flags")
        if not isinstance(flags, list) or len(flags) != 12 or any(type(flag) is not bool for flag in flags):
            raise WorkerError("INVALID_RELEASE_FLAGS", "Member release flags must contain twelve booleans")
        if any(flags[index] for index in (0, 1, 2, 6, 7, 8)):
            raise WorkerError("UNSUPPORTED_TRANSLATIONAL_RELEASE", "This frame adapter supports rotational member-end releases only")
        member = member_by_id[release["memberName"]]
        start_explicit = member["startConnection"]["explicitReleases"]
        end_explicit = member["endConnection"]["explicitReleases"]
        expected_flags = [
            False, False, False,
            start_explicit["rx"],
            start_explicit["ry"],
            start_explicit["rz"],
            False, False, False,
            end_explicit["rx"],
            end_explicit["ry"],
            end_explicit["rz"],
        ]
        if flags != expected_flags:
            raise WorkerError("RELEASE_PROVENANCE_MISMATCH", "Member release flags do not match the authored end-connection and explicit-release metadata")

    combination = plan.get("loadCombination")
    if not isinstance(combination, dict):
        raise WorkerError("INVALID_COMBINATION", "Load combination definition is missing")
    factors = combination.get("factors")
    if not isinstance(factors, dict) or not factors:
        raise WorkerError("INVALID_COMBINATION", "Load combination requires at least one case factor")
    for case, factor in factors.items():
        _id(case, "load case ID")
        if _finite(factor, "load combination factor") == 0:
            raise WorkerError("INVALID_COMBINATION", "Load combination factors must be non-zero")
    if selection["kind"] == "load-case" and (set(factors) != {selection["id"]} or factors[selection["id"]] != 1):
        raise WorkerError("ANALYSIS_SELECTION_MISMATCH", "Selected load-case plans must contain exactly that case with factor 1")

    loads = plan.get("loads")
    if not isinstance(loads, list):
        raise WorkerError("INVALID_LOADS", "Loads must be an array")
    if len(loads) > 50000:
        raise WorkerError("MODEL_LIMIT_EXCEEDED", "Load operation count exceeds the reference worker limit")
    seen_load_operations: set[tuple[str, str, str, str]] = set()
    for load in loads:
        if not isinstance(load, dict) or load.get("caseName") not in factors:
            raise WorkerError("INVALID_LOAD_CASE", "Every load must reference a selected load case")
        load_id = _id(load.get("sourceLoadId"), "source load ID")
        source_case_id = _id(load.get("sourceLoadCaseId"), "source load case ID")
        if source_case_id != load.get("caseName") or source_case_id not in factors:
            raise WorkerError("INVALID_LOAD_CASE", "Load source case and executed case must match a selected factor")
        kind = load.get("kind")
        target = load.get("nodeName") if kind == "node-load" else load.get("memberName")
        direction = load.get("direction")
        operation_key = (load_id, str(kind), str(target), str(direction))
        if operation_key in seen_load_operations:
            raise WorkerError("DUPLICATE_LOAD_OPERATION", "Duplicate component operation exists for the same source load, target and direction")
        seen_load_operations.add(operation_key)
        if kind == "node-load":
            if load.get("nodeName") not in node_ids or load.get("direction") not in ("FX", "FY", "FZ", "MX", "MY", "MZ"):
                raise WorkerError("INVALID_NODE_LOAD", "Node load target or direction is invalid")
            _finite(load.get("magnitude"), "node load magnitude")
        elif kind == "member-point-load":
            if load.get("memberName") not in member_ids or load.get("direction") not in ("FX", "FY", "FZ"):
                raise WorkerError("INVALID_MEMBER_POINT_LOAD", "Member point load target or direction is invalid")
            _finite(load.get("magnitudeN"), "member point load magnitude")
            distance = _finite(load.get("distanceFromStartM"), "member point load distance")
            member = member_by_id[load["memberName"]]
            if distance < 0 or distance > member["lengthM"]:
                raise WorkerError("INVALID_MEMBER_POINT_LOAD", "Point load must lie within its member")
        elif kind == "member-distributed-load":
            if load.get("memberName") not in member_ids or load.get("direction") not in ("FX", "FY", "FZ"):
                raise WorkerError("INVALID_MEMBER_DIST_LOAD", "Member distributed load target or direction is invalid")
            start = _finite(load.get("startDistanceM"), "distributed load start")
            end = _finite(load.get("endDistanceM"), "distributed load end")
            member = member_by_id[load["memberName"]]
            if start < 0 or end > member["lengthM"] or end <= start:
                raise WorkerError("INVALID_MEMBER_DIST_LOAD", "Distributed load interval must be positive and within the member")
            _finite(load.get("startIntensityNPerM"), "distributed load start intensity")
            _finite(load.get("endIntensityNPerM"), "distributed load end intensity")
        else:
            raise WorkerError("UNSUPPORTED_LOAD", "Unknown PyNite load operation: " + str(kind))
    return plan


def _vector(value: Any, label: str, expected: int) -> list[float]:
    try:
        flattened = value.reshape(-1).tolist() if hasattr(value, "reshape") else list(value)
        if any(isinstance(component, bool) or not isinstance(component, numbers.Real)
               for component in flattened):
            raise WorkerError("INVALID_SOLVER_RESULT", label + " contains a non-real numeric component")
        values = [float(component) for component in flattened]
    except WorkerError:
        raise
    except (TypeError, ValueError, OverflowError):
        raise WorkerError("INVALID_SOLVER_RESULT", label + " is not a numeric vector")
    if len(values) != expected or not all(math.isfinite(item) for item in values):
        raise WorkerError("INVALID_SOLVER_RESULT", label + " has invalid dimensions or non-finite values")
    return values


def execute_plan(plan: Any, model_factory: Callable[[], Any] | None = None) -> dict[str, Any]:
    """Execute one plan. model_factory is injectable solely for deterministic boundary tests."""
    plan = validate_plan(plan)
    if model_factory is None:
        try:
            from Pynite import FEModel3D
        except ImportError as error:
            raise WorkerError("PYNITE_RUNTIME_MISSING", "Pinned PyNiteFEA 3.2.1 runtime is not installed") from error
        model_factory = FEModel3D
    model = model_factory()

    for node in plan["nodes"]:
        model.add_node(node["name"], node["xM"], node["yM"], node["zM"])
    for material in plan["materials"]:
        model.add_material(material["name"], material["elasticModulusPa"], material["shearModulusPa"],
                           material["poissonRatio"], material["rhoNPerM3"], material.get("yieldStrengthPa"))
    for section in plan["sections"]:
        model.add_section(section["name"], section["areaM2"], section["inertiaYM4"],
                          section["inertiaZM4"], section["torsionalConstantM4"])
    for member in plan["members"]:
        model.add_member(member["name"], member["iNode"], member["jNode"], member["materialName"],
                         member["sectionName"], rotation=member["rotationDegrees"])
    for support in plan["supports"]:
        model.def_support(support["nodeName"], *support["restraintMask"])
    for release in plan["releases"]:
        model.def_releases(release["memberName"], *release["flags"])
    for load in plan["loads"]:
        if load["kind"] == "node-load":
            model.add_node_load(load["nodeName"], load["direction"], load["magnitude"], load["caseName"])
        elif load["kind"] == "member-point-load":
            model.add_member_pt_load(load["memberName"], load["direction"], load["magnitudeN"],
                                     load["distanceFromStartM"], load["caseName"])
        else:
            model.add_member_dist_load(load["memberName"], load["direction"], load["startIntensityNPerM"],
                                       load["endIntensityNPerM"], load["startDistanceM"],
                                       load["endDistanceM"], load["caseName"])
    model.add_load_combo(plan["loadCombination"]["name"], dict(plan["loadCombination"]["factors"]))
    model.analyze_linear(log=False, check_stability=True, check_statics=True, sparse=True)

    combo = plan["loadCombination"]["name"]
    node_results = []
    for node in plan["nodes"]:
        result_node = model.nodes[node["name"]]
        displacements = [_finite(result_node.__getattribute__(key)[combo], "node displacement") for key in NODE_DOF_NAMES]
        reactions = []
        for key in REACTION_NAMES:
            reactions.append(_finite(getattr(result_node, key).get(combo, 0.0), "support reaction"))
        node_results.append({"nodeId": node["name"], "displacementsMAndRad": displacements, "reactionsNAndNm": reactions})
    member_results = []
    for member in plan["members"]:
        result_member = model.members[member["name"]]
        local_end = _vector(result_member.f(combo), "local member end actions", 12)
        global_end = _vector(result_member.F(combo), "global member end actions", 12)
        member_results.append({"memberId": member["name"], "localEndActionsNAndNm": local_end, "globalEndActionsNAndNm": global_end})

    node_results_by_id = {item["nodeId"]: item for item in node_results}
    support_node_names = sorted({support["nodeName"] for support in plan["supports"]})
    support_reactions = [
        {"nodeName": name, "reactionsNAndNm": node_results_by_id[name]["reactionsNAndNm"]}
        for name in support_node_names
    ]
    try:
        equilibrium_audit = audit_global_equilibrium(
            plan["nodes"], plan["members"], plan["loads"],
            plan["loadCombination"]["factors"], support_reactions,
        )
    except EquilibriumAuditInputError as error:
        raise WorkerError("EQUILIBRIUM_AUDIT_INPUT_INVALID", str(error)) from error

    return {
        "status": "completed",
        "solver": {"id": "PyNiteFEA", "version": SOLVER_VERSION, "sourceRevision": SOURCE_REVISION,
                   "licenseExpression": "MIT", "sourceUrl": SOURCE_URL},
        "analysis": plan["sourceAnalysisSelection"],
        "units": "SI",
        "resultDofOrder": ["ux-m", "uy-m", "uz-m", "rx-rad", "ry-rad", "rz-rad"],
        "memberEndActionOrder": ["fxi-N", "fyi-N", "fzi-N", "mxi-Nm", "myi-Nm", "mzi-Nm",
                                 "fxj-N", "fyj-N", "fzj-N", "mxj-Nm", "myj-Nm", "mzj-Nm"],
        "nodes": node_results,
        "members": member_results,
        "verification": {
            "solverStabilityCheckRequested": True,
            "solverStaticsCheckRequested": True,
            "globalEquilibriumAudit": equilibrium_audit,
            "independentBenchmarkVerified": False,
            "designCodeCheckPerformed": False,
        },
    }


def handle_request(request: Any, model_factory: Callable[[], Any] | None = None) -> dict[str, Any]:
    try:
        if not isinstance(request, dict) or request.get("protocolVersion") != 1:
            raise WorkerError("PROTOCOL_VERSION_UNSUPPORTED", "Request protocolVersion must equal 1")
        return {"protocolVersion": 1, "result": execute_plan(request.get("plan"), model_factory)}
    except WorkerError as error:
        return {"protocolVersion": 1, "error": {"code": error.code, "message": str(error)}}
    except Exception as error:  # Solver exceptions fail closed; never return partial results.
        return {"protocolVersion": 1, "error": {"code": "SOLVER_EXECUTION_FAILED", "message": str(error)}}


def _reject_json_constant(value: str) -> None:
    raise WorkerError("INVALID_JSON_NUMBER", "Non-standard JSON numeric constant is not allowed: " + value)


def _unique_json_object(pairs: list[tuple[str, Any]]) -> dict[str, Any]:
    result: dict[str, Any] = {}
    for key, value in pairs:
        if key in result:
            raise WorkerError("DUPLICATE_JSON_KEY", "Duplicate JSON object key: " + key)
        result[key] = value
    return result


def main() -> None:
    while True:
        raw = sys.stdin.readline(25 * 1024 * 1024 + 1)
        if not raw:
            break
        try:
            if len(raw) > 25 * 1024 * 1024:
                raise WorkerError("REQUEST_TOO_LARGE", "JSON-line request exceeds the 25 MiB worker limit")
            request = json.loads(raw, parse_constant=_reject_json_constant, object_pairs_hook=_unique_json_object)
            response = handle_request(request)
        except WorkerError as error:
            response = {"protocolVersion": 1, "error": {"code": error.code, "message": str(error)}}
        except Exception as error:
            response = {"protocolVersion": 1, "error": {"code": "INVALID_JSON", "message": str(error)}}
        sys.stdout.write(json.dumps(response, allow_nan=False, separators=(",", ":")) + "\n")
        sys.stdout.flush()


if __name__ == "__main__":
    main()
