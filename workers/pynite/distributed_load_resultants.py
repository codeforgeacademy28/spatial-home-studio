"""Exact resultants for linearly varying 3D member distributed forces.

Pure SI kernel; it does not call PyNite or claim a structural equilibrium pass.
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
        raise ValueError(f"{label} must contain exactly three global components")
    return tuple(_finite_real(component, f"{label}[{index}]")
                 for index, component in enumerate(value))


def integrate_linear_distributed_force(
    length_m: float,
    start_distance_m: float,
    end_distance_m: float,
    start_intensity_n_per_m: tuple[float, float, float],
    end_intensity_n_per_m: tuple[float, float, float],
) -> dict[str, tuple[float, float, float]]:
    """Integrate a linear global force intensity over a member interval.

    Intensities are global XYZ vectors in N/m evaluated at the supplied
    interval endpoints. Returns the global force resultant (N) and its
    first moment about the member i-end (N*m). The latter is integrated
    directly, so sign-changing or zero-resultant loads need no centroid.
    """
    length = _finite_real(length_m, "length_m")
    start = _finite_real(start_distance_m, "start_distance_m")
    end = _finite_real(end_distance_m, "end_distance_m")
    if length <= 0 or start < 0 or end > length or end <= start:
        raise ValueError("load interval must satisfy 0 <= start < end <= length")

    q0 = _vector3(start_intensity_n_per_m, "start_intensity_n_per_m")
    q1 = _vector3(end_intensity_n_per_m, "end_intensity_n_per_m")
    span = end - start
    resultant = tuple(span * (q0[i] + q1[i]) / 2.0 for i in range(3))
    first_moment = tuple(
        span * ((2.0 * start + end) * q0[i] +
                (start + 2.0 * end) * q1[i]) / 6.0
        for i in range(3)
    )
    if not all(math.isfinite(value) for value in (*resultant, *first_moment)):
        raise ValueError("integrated distributed-load result is non-finite")
    return {
        "resultantN": resultant,
        "firstMomentAboutIEndNm": first_moment,
    }
