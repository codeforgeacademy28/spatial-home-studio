import importlib.util
import unittest
from pathlib import Path

MODULE_PATH = Path(__file__).with_name("compare_ifc_geometry.py")
SPEC = importlib.util.spec_from_file_location("compare_ifc_geometry", MODULE_PATH)
MODULE = importlib.util.module_from_spec(SPEC)
assert SPEC and SPEC.loader
SPEC.loader.exec_module(MODULE)


class GeometryComparisonTests(unittest.TestCase):
    def setUp(self):
        self.reference = {
            "guid-a": {"ifcClass": "IfcWall", "bounds": [0, 0, 0, 4, 0.2, 3]},
            "guid-b": {"ifcClass": "IfcSlab", "bounds": [0, 0, 3, 4, 4, 3.2]},
        }

    def test_accepts_world_bounds_within_tolerance(self):
        candidate = {
            "guid-a": {"ifcClass": "IfcWall", "bounds": [0, 0, 0, 4.00005, 0.2, 3]},
            "guid-b": self.reference["guid-b"],
        }
        result = MODULE.compare(self.reference, candidate, 0.0001)
        self.assertTrue(result["passed"])
        self.assertAlmostEqual(result["maxAbsoluteBoundsDeltaM"], 0.00005)

    def test_rejects_geometry_outside_tolerance(self):
        candidate = dict(self.reference)
        candidate["guid-a"] = {"ifcClass": "IfcWall", "bounds": [0, 0, 0, 4.01, 0.2, 3]}
        self.assertFalse(MODULE.compare(self.reference, candidate, 0.0001)["passed"])

    def test_rejects_missing_or_unexpected_products(self):
        candidate = {"guid-a": self.reference["guid-a"], "guid-c": self.reference["guid-b"]}
        result = MODULE.compare(self.reference, candidate, 0.001)
        self.assertFalse(result["passed"])
        self.assertEqual(result["missingFromCandidate"], ["guid-b"])
        self.assertEqual(result["unexpectedInCandidate"], ["guid-c"])

    def test_rejects_semantic_class_changes(self):
        candidate = dict(self.reference)
        candidate["guid-a"] = {"ifcClass": "IfcColumn", "bounds": self.reference["guid-a"]["bounds"]}
        self.assertFalse(MODULE.compare(self.reference, candidate, 0.001)["passed"])

    def test_fails_closed_when_no_geometry_exists(self):
        self.assertFalse(MODULE.compare({}, {}, 0.001)["passed"])


if __name__ == "__main__":
    unittest.main()
