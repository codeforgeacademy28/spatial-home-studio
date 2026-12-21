import unittest

from distributed_load_resultants import integrate_linear_distributed_force


class DistributedLoadResultantTests(unittest.TestCase):
    def test_partial_uniform_global_y_load(self):
        result = integrate_linear_distributed_force(4.0, 1.0, 3.0,
                                                    (0.0, -10.0, 0.0),
                                                    (0.0, -10.0, 0.0))
        self.assertEqual(result["resultantN"], (0.0, -20.0, 0.0))
        self.assertEqual(result["firstMomentAboutIEndNm"], (0.0, -40.0, 0.0))

    def test_partial_triangular_load(self):
        result = integrate_linear_distributed_force(4.0, 1.0, 3.0,
                                                    (0.0, 0.0, 0.0),
                                                    (0.0, 12.0, 0.0))
        self.assertEqual(result["resultantN"], (0.0, 12.0, 0.0))
        self.assertAlmostEqual(result["firstMomentAboutIEndNm"][1], 28.0)

    def test_sign_changing_load_keeps_first_moment_without_centroid(self):
        result = integrate_linear_distributed_force(2.0, 0.0, 2.0,
                                                    (0.0, 4.0, 0.0),
                                                    (0.0, -4.0, 0.0))
        self.assertEqual(result["resultantN"], (0.0, 0.0, 0.0))
        self.assertAlmostEqual(result["firstMomentAboutIEndNm"][1], -8.0 / 3.0)

    def test_rotated_global_components_are_integrated_independently(self):
        result = integrate_linear_distributed_force(3.0, 0.5, 2.5,
                                                    (2.0, -1.0, 4.0),
                                                    (6.0, 3.0, -2.0))
        self.assertEqual(result["resultantN"], (8.0, 2.0, 2.0))
        # Directly integrate s*q(s) over [0.5, 2.5] for each component.
        # q(s) is linear between the two supplied endpoint intensities.
        expected_first_moment = (34.0 / 3.0, 10.0 / 3.0, 5.0 / 3.0)
        for actual, expected in zip(result["firstMomentAboutIEndNm"], expected_first_moment):
            self.assertAlmostEqual(actual, expected, places=12)

    def test_rejects_invalid_intervals_and_non_real_values(self):
        for args in (
            (0.0, 0.0, 1.0, (0, 0, 0), (0, 0, 0)),
            (2.0, 1.0, 1.0, (0, 0, 0), (0, 0, 0)),
            (2.0, 0.0, 3.0, (0, 0, 0), (0, 0, 0)),
            (2.0, 0.0, 1.0, (True, 0, 0), (0, 0, 0)),
            (2.0, 0.0, 1.0, (complex(1, 0), 0, 0), (0, 0, 0)),
        ):
            with self.subTest(args=args), self.assertRaises(ValueError):
                integrate_linear_distributed_force(*args)


if __name__ == "__main__":
    unittest.main()
