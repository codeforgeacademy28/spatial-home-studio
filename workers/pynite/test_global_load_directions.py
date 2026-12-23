import math
import unittest

from global_load_directions import global_xyz_force_vector


class GlobalLoadDirectionTests(unittest.TestCase):
    def test_maps_each_global_axis(self):
        self.assertEqual(global_xyz_force_vector("FX", 12), (12.0, 0.0, 0.0))
        self.assertEqual(global_xyz_force_vector("FY", -3.5), (0.0, -3.5, 0.0))
        self.assertEqual(global_xyz_force_vector("FZ", 0), (0.0, 0.0, 0.0))

    def test_preserves_negative_and_fractional_magnitudes(self):
        self.assertEqual(global_xyz_force_vector("FZ", -0.125), (0.0, 0.0, -0.125))

    def test_rejects_local_lowercase_and_unknown_directions(self):
        for direction in ("Fx", "Fy", "Fz", "MX", "fx", "", None):
            with self.subTest(direction=direction), self.assertRaises(ValueError):
                global_xyz_force_vector(direction, 1)

    def test_rejects_boolean_non_real_and_non_finite_magnitudes(self):
        for value in (True, 1 + 0j, "2", math.nan, math.inf, -math.inf):
            with self.subTest(value=value), self.assertRaises(ValueError):
                global_xyz_force_vector("FX", value)


if __name__ == "__main__":
    unittest.main()
