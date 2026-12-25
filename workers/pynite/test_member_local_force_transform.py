import math
import unittest

from member_local_force_transform import (
    member_local_distributed_force_to_global,
    member_local_force_to_global,
    pynite_member_local_basis,
)


class PyNiteLocalForceTransformTests(unittest.TestCase):
    def assertVectorAlmostEqual(self, actual, expected, places=12):
        for a, e in zip(actual, expected):
            self.assertAlmostEqual(a, e, places=places)

    def test_horizontal_member_uses_pynite_global_y_reference(self):
        basis = pynite_member_local_basis((0, 0, 0), (4, 0, 0))
        self.assertVectorAlmostEqual(basis[0], (1, 0, 0))
        self.assertVectorAlmostEqual(basis[1], (0, 1, 0))
        self.assertVectorAlmostEqual(basis[2], (0, 0, 1))
        self.assertVectorAlmostEqual(
            member_local_force_to_global((0, 0, 0), (4, 0, 0), "Fy", -10),
            (0, -10, 0),
        )

    def test_vertical_member_uses_pynite_vertical_member_convention(self):
        basis = pynite_member_local_basis((0, 0, 0), (0, 3, 0))
        self.assertVectorAlmostEqual(basis[0], (0, 1, 0))
        self.assertVectorAlmostEqual(basis[1], (-1, 0, 0))
        self.assertVectorAlmostEqual(basis[2], (0, 0, 1))
        self.assertVectorAlmostEqual(
            member_local_force_to_global((0, 0, 0), (0, 3, 0), "Fy", 5),
            (-5, 0, 0),
        )

    def test_inclined_member_basis_is_orthonormal_and_right_handed(self):
        x, y, z = pynite_member_local_basis((1, 2, 3), (2, 4, 5))
        for axis in (x, y, z):
            self.assertAlmostEqual(math.hypot(*axis), 1.0, places=12)
        self.assertAlmostEqual(sum(x[i] * y[i] for i in range(3)), 0.0, places=12)
        self.assertAlmostEqual(sum(x[i] * z[i] for i in range(3)), 0.0, places=12)
        cross_xy = (x[1]*y[2]-x[2]*y[1], x[2]*y[0]-x[0]*y[2], x[0]*y[1]-x[1]*y[0])
        self.assertVectorAlmostEqual(cross_xy, z)

    def test_roll_uses_rodrigues_rotation_about_local_x(self):
        vector = member_local_force_to_global(
            (0, 0, 0), (2, 0, 0), "Fy", 7, rotation_degrees=90
        )
        self.assertVectorAlmostEqual(vector, (0, 0, 7))

    def test_translated_geometry_does_not_change_direction(self):
        origin = member_local_force_to_global((0, 0, 0), (0, 0, 2), "Fz", 3)
        translated = member_local_force_to_global((10, -4, 8), (10, -4, 10), "Fz", 3)
        self.assertVectorAlmostEqual(origin, translated)

    def test_rejects_invalid_geometry_direction_and_numeric_values(self):
        for args in (
            ((0, 0, 0), (0, 0, 0), "Fx", 1, 0),
            ((0, 0, 0), (1, 0, 0), "FX", 1, 0),
            ((0, 0, 0), (1, 0, 0), "Fy", True, 0),
            ((0, 0, 0), (1, 0, 0), "Fz", math.inf, 0),
            ((0, 0, 0), (1, 0, 0), "Fx", 1, math.nan),
            ((0, 0, 0), (1, 0, 0), "Fx", 1, 1 + 0j),
        ):
            with self.subTest(args=args), self.assertRaises(ValueError):
                member_local_force_to_global(*args)

    def test_transforms_both_endpoints_for_rolled_horizontal_member(self):
        result = member_local_distributed_force_to_global(
            (0, 0, 0), (4, 0, 0),
            (0, -2, 3), (0, -4, 5),
            rotation_degrees=90,
        )
        self.assertVectorAlmostEqual(result["startIntensityGlobalNPerM"], (0, -3, -2))
        self.assertVectorAlmostEqual(result["endIntensityGlobalNPerM"], (0, -5, -4))

    def test_transforms_inclined_member_endpoint_vectors_without_changing_end_order(self):
        result = member_local_distributed_force_to_global(
            (0, 0, 0), (0, 3, 0),
            (2, 0, 0), (4, 0, 0),
        )
        self.assertVectorAlmostEqual(result["startIntensityGlobalNPerM"], (0, 2, 0))
        self.assertVectorAlmostEqual(result["endIntensityGlobalNPerM"], (0, 4, 0))

    def test_rejects_invalid_distributed_intensity_components(self):
        for start, end in (
            ((1, 2), (1, 2, 3)),
            ((1, True, 3), (1, 2, 3)),
            ((1, 2, math.inf), (1, 2, 3)),
            ((1, 2, 3), (1, 2, 1 + 0j)),
        ):
            with self.subTest(start=start, end=end), self.assertRaises(ValueError):
                member_local_distributed_force_to_global(
                    (0, 0, 0), (1, 0, 0), start, end
                )


if __name__ == "__main__":
    unittest.main()
