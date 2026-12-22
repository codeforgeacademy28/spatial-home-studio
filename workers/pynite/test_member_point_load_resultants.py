import unittest

from member_point_load_resultants import member_point_force_resultant


class MemberPointLoadResultantTests(unittest.TestCase):
    def test_interior_vertical_force_on_horizontal_member(self):
        result = member_point_force_resultant((0, 0, 0), (4, 0, 0), 2,
                                              (0, -10, 0))
        self.assertEqual(result["applicationPointGlobalM"], (2, 0, 0))
        self.assertEqual(result["resultantGlobalN"], (0, -10, 0))
        self.assertEqual(result["momentAboutIEndGlobalNm"], (0, 0, -20))

    def test_force_at_i_end_has_zero_i_end_moment(self):
        result = member_point_force_resultant((1, 2, 3), (1, 5, 7), 0,
                                              (8, -2, 4))
        self.assertEqual(result["applicationPointGlobalM"], (1, 2, 3))
        self.assertEqual(result["momentAboutIEndGlobalNm"], (0, 0, 0))

    def test_force_at_j_end_uses_actual_three_dimensional_arm(self):
        result = member_point_force_resultant((0, 0, 0), (1, 2, 2), 3,
                                              (2, -1, 4))
        self.assertEqual(result["applicationPointGlobalM"], (1, 2, 2))
        self.assertEqual(result["momentAboutIEndGlobalNm"], (10, 0, -5))

    def test_translated_member_reports_global_application_point(self):
        result = member_point_force_resultant((10, 1, -2), (14, 1, -2), 1,
                                              (0, 0, 6))
        self.assertEqual(result["applicationPointGlobalM"], (11, 1, -2))
        self.assertEqual(result["momentAboutIEndGlobalNm"], (0, -6, 0))

    def test_rejects_invalid_geometry_distance_and_non_real_values(self):
        invalid = (
            ((0, 0, 0), (0, 0, 0), 0, (1, 0, 0)),
            ((0, 0, 0), (1, 0, 0), -0.1, (1, 0, 0)),
            ((0, 0, 0), (1, 0, 0), 1.1, (1, 0, 0)),
            ((0, 0, 0), (1, 0, 0), 0.5, (True, 0, 0)),
            ((0, 0, 0), (1, 0, 0), 0.5, (complex(1, 0), 0, 0)),
        )
        for args in invalid:
            with self.subTest(args=args), self.assertRaises(ValueError):
                member_point_force_resultant(*args)


if __name__ == "__main__":
    unittest.main()
