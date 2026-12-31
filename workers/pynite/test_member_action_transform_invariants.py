"""Pure mathematical invariants for the pinned PyNite 12-DOF action map."""
import math
import unittest

from member_local_force_transform import (
    member_local_end_actions_to_global,
    pynite_member_local_basis,
)


def _dot(a, b):
    return sum(x * y for x, y in zip(a, b))


def _global_to_local(basis, global_actions):
    local = []
    for offset in (0, 3, 6, 9):
        vector = global_actions[offset:offset + 3]
        local.extend(_dot(axis, vector) for axis in basis)
    return tuple(local)


class MemberActionTransformInvariantTests(unittest.TestCase):
    def test_basis_is_orthonormal_for_skew_vertical_and_horizontal_members(self):
        cases = (
            ((0.0, 0.0, 0.0), (2.0, 3.0, 6.0), 0.37),
            ((1.0, -2.0, 4.0), (1.0, 5.0, 4.0), -0.61),
            ((-1.0, 2.0, 0.5), (4.0, 2.0, 0.5), 1.2),
            ((0.0, 0.0, 0.0), (3.0, -4.0, 2.0), 0.0),
        )
        for start, end, roll in cases:
            with self.subTest(start=start, end=end, roll=roll):
                axes = pynite_member_local_basis(start, end, math.degrees(roll))
                for axis in axes:
                    self.assertAlmostEqual(_dot(axis, axis), 1.0, places=12)
                self.assertAlmostEqual(_dot(axes[0], axes[1]), 0.0, places=12)
                self.assertAlmostEqual(_dot(axes[0], axes[2]), 0.0, places=12)
                self.assertAlmostEqual(_dot(axes[1], axes[2]), 0.0, places=12)

    def test_twelve_component_map_preserves_each_force_and_moment_vector_norm(self):
        start, end, roll = (0.0, 0.0, 0.0), (2.0, 3.0, 6.0), 0.37
        local = (11.0, -7.0, 5.0, 2.5, -3.5, 8.0,
                 -13.0, 17.0, 19.0, -23.0, 29.0, -31.0)
        global_actions = member_local_end_actions_to_global(
            start, end, local, math.degrees(roll)
        )
        for offset in (0, 3, 6, 9):
            with self.subTest(block=offset):
                self.assertAlmostEqual(
                    _dot(local[offset:offset + 3], local[offset:offset + 3]),
                    _dot(global_actions[offset:offset + 3],
                         global_actions[offset:offset + 3]),
                    delta=1e-10,
                )

    def test_local_global_local_round_trip_recovers_all_twelve_components(self):
        start, end, roll = (-1.0, 2.0, 0.5), (4.0, 5.0, 7.5), -0.43
        local = (1.25, -2.5, 3.75, -4.0, 5.5, -6.25,
                 7.0, -8.5, 9.25, 10.0, -11.5, 12.75)
        basis = pynite_member_local_basis(start, end, math.degrees(roll))
        global_actions = member_local_end_actions_to_global(
            start, end, local, math.degrees(roll)
        )
        recovered = _global_to_local(basis, global_actions)
        for index, (expected, actual) in enumerate(zip(local, recovered)):
            with self.subTest(component=index):
                self.assertAlmostEqual(actual, expected, delta=1e-10)

    def test_invalid_or_degenerate_geometry_is_rejected(self):
        with self.assertRaises(ValueError):
            member_local_end_actions_to_global(
                (0.0, 0.0, 0.0), (0.0, 0.0, 0.0), (0.0,) * 12
            )
        with self.assertRaises(ValueError):
            member_local_end_actions_to_global(
                (0.0, 0.0, 0.0), (1.0, 0.0, 0.0), (0.0,) * 11
            )


if __name__ == "__main__":
    unittest.main()
