"""Global resultant for a concentrated force on a straight 3D member.

Pure SI calculation. The force is already expressed in global XYZ; this
module deliberately does not infer or apply PyNite local-axis conventions.
"""
from __future__ import annotations

import math
import numbers
from typing import Any


def _finite_real(value: Any, label: str) -> float:
    if isinstance(value, bool) or not isinstance(value, numbers.Real):
        raise ValueError(f"{label} must be a finite real number")
    result = float(value)
    if not math.isfinite(result):
        raise ValueError(f"{label} must be a finite real number")
    return result


def _vector3(value: Any, label: str) -> tuple[float, float, float]:
    if not isinstance(value, (tuple, list)) or len(value) != 3:
        raise ValueError(f"{label} must contain exactly three components")
    return tuple(_finite_real(v, f"{label}[{i}]") for i, v in enumerate(value))


def member_point_force_resultant(
    i_node_xyz_m: tuple[float, float, float],
    j_node_xyz_m: tuple[float, float, float],
    distance_from_i_m: float,
    force_global_n: tuple[float, float, float],
) -> dict[str, tuple[float, float, float]]:
    """Return a point force and its moment about the member i-end.

    The member is straight from i to j. Distance is measured along its
    centreline from i, in metres. Force is a global XYZ vector in newtons.
    Returns its global application point (m), resultant (N), and
    r_from_i cross F moment (N*m). End positions are accepted inclusively.
    """
    i = _vector3(i_node_xyz_m, "i_node_xyz_m")
    j = _vector3(j_node_xyz_m, "j_node_xyz_m")
    force = _vector3(force_global_n, "force_global_n")
    distance = _finite_real(distance_from_i_m, "distance_from_i_m")
    delta = tuple(j[k] - i[k] for k in range(3))
    length = math.hypot(*delta)
    if not math.isfinite(length) or length <= 1e-12:
        raise ValueError("member length must be finite and greater than 1e-12 m")
    if distance < 0.0 or distance > length:
        raise ValueError("point-load distance must lie within the member")
    ratio = distance / length
    position = tuple(i[k] + ratio * delta[k] for k in range(3))
    arm = tuple(ratio * delta[k] for k in range(3))
    moment = (
        arm[1] * force[2] - arm[2] * force[1],
        arm[2] * force[0] - arm[0] * force[2],
        arm[0] * force[1] - arm[1] * force[0],
    )
    if not all(math.isfinite(v) for v in (*position, *moment)):
        raise ValueError("point-load resultant is non-finite")
    return {
        "applicationPointGlobalM": position,
        "resultantGlobalN": force,
        "momentAboutIEndGlobalNm": moment,
    }
