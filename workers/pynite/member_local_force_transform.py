"""Pinned PyNite 3.2.1 member-local force direction transformation.

Mirrors Member3D.T() at the immutable source revision recorded by worker.py.
Only force directions Fx/Fy/Fz are handled; moments and member-end action
vectors require their own verified mapping contract.
"""
from __future__ import annotations

import math
import numbers
from typing import Any

Vector3 = tuple[float, float, float]


def _finite_real(value: Any, label: str) -> float:
    if isinstance(value, bool) or not isinstance(value, numbers.Real):
        raise ValueError(f"{label} must be a finite real number")
    result = float(value)
    if not math.isfinite(result):
        raise ValueError(f"{label} must be a finite real number")
    return result


def _vector3(value: Any, label: str) -> Vector3:
    if not isinstance(value, (tuple, list)) or len(value) != 3:
        raise ValueError(f"{label} must contain exactly three components")
    return tuple(_finite_real(v, f"{label}[{i}]") for i, v in enumerate(value))


def _dot(a: Vector3, b: Vector3) -> float:
    return sum(a[i] * b[i] for i in range(3))


def _cross(a: Vector3, b: Vector3) -> Vector3:
    return (a[1] * b[2] - a[2] * b[1],
            a[2] * b[0] - a[0] * b[2],
            a[0] * b[1] - a[1] * b[0])


def _normalize(value: Vector3, label: str) -> Vector3:
    length = math.hypot(*value)
    if not math.isfinite(length) or length <= 1e-12:
        raise ValueError(f"{label} cannot be normalized")
    return tuple(component / length for component in value)


def pynite_member_local_basis(
    i_node_xyz_m: Any,
    j_node_xyz_m: Any,
    rotation_degrees: Any = 0.0,
) -> tuple[Vector3, Vector3, Vector3]:
    """Return PyNite's local x/y/z unit axes expressed in global XYZ.

    This reproduces the pinned Member3D.T() vertical/horizontal/inclined
    reference-axis branches and Rodrigues roll rotation. Basis vectors are
    returned as rows (local axes expressed globally).
    """
    start = _vector3(i_node_xyz_m, "i_node_xyz_m")
    end = _vector3(j_node_xyz_m, "j_node_xyz_m")
    roll = _finite_real(rotation_degrees, "rotation_degrees")
    delta = tuple(end[i] - start[i] for i in range(3))
    length = math.hypot(*delta)
    if not math.isfinite(length) or length <= 1e-9:
        raise ValueError("member length must be finite and greater than 1e-9 m")
    x = _normalize(delta, "local x")

    if math.isclose(start[0], end[0]) and math.isclose(start[2], end[2]):
        y = (-1.0, 0.0, 0.0) if end[1] > start[1] else (1.0, 0.0, 0.0)
        z = (0.0, 0.0, 1.0)
    elif math.isclose(start[1], end[1]):
        y = (0.0, 1.0, 0.0)
        z = _normalize(_cross(x, y), "local z")
    else:
        projection = (delta[0], 0.0, delta[2])
        z = _normalize(
            _cross(projection, x) if end[1] > start[1] else _cross(x, projection),
            "local z",
        )
        y = _normalize(_cross(z, x), "local y")

    if roll != 0.0:
        theta = math.radians(roll)
        cosine, sine = math.cos(theta), math.sin(theta)

        def rodrigues(vector: Vector3) -> Vector3:
            axis_cross_vector = _cross(x, vector)
            axis_dot_vector = _dot(x, vector)
            return _normalize(tuple(
                vector[i] * cosine + axis_cross_vector[i] * sine
                + x[i] * axis_dot_vector * (1.0 - cosine)
                for i in range(3)
            ), "rolled local axis")

        y = rodrigues(y)
        z = rodrigues(z)

    # Fail closed if the copied source convention ever yields a malformed basis.
    error = max(
        abs(_dot(x, y)), abs(_dot(x, z)), abs(_dot(y, z)),
        abs(math.hypot(*x) - 1.0), abs(math.hypot(*y) - 1.0),
        abs(math.hypot(*z) - 1.0),
        math.hypot(*(a - b for a, b in zip(_cross(x, y), z))),
    )
    if error > 1e-8:
        raise ValueError("PyNite member-local basis is not orthonormal")
    return (x, y, z)


def member_local_force_to_global(
    i_node_xyz_m: Any,
    j_node_xyz_m: Any,
    direction: str,
    magnitude_n: Any,
    rotation_degrees: Any = 0.0,
) -> Vector3:
    """Map PyNite local Fx/Fy/Fz point-force magnitude (N) to global XYZ N."""
    axes = {"Fx": 0, "Fy": 1, "Fz": 2}
    if direction not in axes:
        raise ValueError("direction must be an exact PyNite local force axis: Fx, Fy or Fz")
    magnitude = _finite_real(magnitude_n, "magnitude_n")
    basis = pynite_member_local_basis(i_node_xyz_m, j_node_xyz_m, rotation_degrees)
    return tuple(magnitude * component for component in basis[axes[direction]])
