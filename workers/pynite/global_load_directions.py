"""Map PyNite uppercase global force directions to global XYZ vectors.

The caller owns the physical unit (N for point loads, N/m for line loads).
Lowercase/local PyNite directions are intentionally rejected.
"""
from __future__ import annotations

import math
import numbers
from typing import Any


_GLOBAL_AXES = {"FX": 0, "FY": 1, "FZ": 2}


def global_xyz_force_vector(direction: str, magnitude: Any) -> tuple[float, float, float]:
    """Return a global XYZ vector with one nonzero component.

    PyNite's uppercase FX/FY/FZ directions denote model-global axes. This
    function does not rotate local Fx/Fy/Fz directions and never guesses.
    Magnitude units are preserved by convention: N or N/m, as supplied by
    the calling adapter.
    """
    if direction not in _GLOBAL_AXES:
        raise ValueError("direction must be an uppercase global PyNite force axis: FX, FY or FZ")
    if isinstance(magnitude, bool) or not isinstance(magnitude, numbers.Real):
        raise ValueError("magnitude must be a finite real number")
    value = float(magnitude)
    if not math.isfinite(value):
        raise ValueError("magnitude must be a finite real number")
    vector = [0.0, 0.0, 0.0]
    vector[_GLOBAL_AXES[direction]] = value
    return (vector[0], vector[1], vector[2])
