"""Independent handedness and cross-product invariants for member basis rotations."""
import math
import unittest

from member_local_force_transform import pynite_member_local_basis


def _cross(a, b):
    return (a[1] * b[2] - a[2] * b[1],
            a[2] * b[0] - a[0] * b[2],
            a[0] * b[1] - a[1] * b[0])


def _dot(a, b):
    return sum(a[i] * b[i] for i in range(3))


def _to_global(basis, vector):
    return tuple(sum(vector[i] * basis[i][j] for i in range(3)) for j in range(3))


class MemberBasisHandednessTests(unittest.TestCase):
    def test_basis_is_proper_rotation_not_reflection(self):
        cases = (
            ((0, 0, 0), (2, 3, 6), 0.37),
            ((0, 0, 0), (0, 4, 0), -0.61),
            ((-1, 2, .5), (4, 5, 7.5), -0.43),
        )
        for start, end, roll in cases:
            with self.subTest(start=start, end=end, roll=roll):
                x, y, z = pynite_member_local_basis(start, end, math.degrees(roll))
                # Right-handed orthonormal basis: x cross y = z.
                error = math.sqrt(sum((a - b) ** 2 for a, b in zip(_cross(x, y), z)))
                self.assertLessEqual(error, 1e-10)
                determinant = _dot(x, _cross(y, z))
                self.assertAlmostEqual(determinant, 1.0, delta=1e-10)

    def test_rotation_preserves_cross_product_equivariance(self):
        cases = (
            ((0, 0, 0), (2, 3, 6), 0.37),
            ((1, -2, 4), (1, 5, 4), -0.61),
            ((-1, 2, .5), (4, 2, .5), 1.2),
        )
        a = (2.0, -3.0, 5.0)
        b = (-7.0, 11.0, 13.0)
        for start, end, roll in cases:
            with self.subTest(start=start, end=end, roll=roll):
                basis = pynite_member_local_basis(start, end, math.degrees(roll))
                rotated_cross = _to_global(basis, _cross(a, b))
                cross_rotated = _cross(_to_global(basis, a), _to_global(basis, b))
                for actual, expected in zip(rotated_cross, cross_rotated):
                    self.assertAlmostEqual(actual, expected, delta=1e-10)


if __name__ == "__main__":
    unittest.main()
