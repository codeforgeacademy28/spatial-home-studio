"""Real PyNite regression for 12-DOF end-action mapping on a skew 3D member."""
import unittest

from test_worker import plan_fixture, _py_nite_rotation_degrees
from worker import execute_plan
from member_local_force_transform import member_local_end_actions_to_global


class SkewMemberEndActionIntegrationTests(unittest.TestCase):
    def test_skew_member_with_bending_actions_maps_all_four_local_blocks(self):
        try:
            from Pynite import FEModel3D  # noqa: F401
        except ImportError:
            self.skipTest("Pinned PyNiteFEA runtime is not installed")

        plan = plan_fixture()
        plan["nodes"] = [
            {"name": "base", "xM": 0.0, "yM": 0.0, "zM": 0.0},
            {"name": "tip", "xM": 2.0, "yM": 3.0, "zM": 6.0},
        ]
        member = plan["members"][0]
        member.update({
            "name": "skew-cantilever",
            "iNode": "base",
            "jNode": "tip",
            "lengthM": 7.0,
            "rotationDegrees": _py_nite_rotation_degrees(plan["nodes"][0], plan["nodes"][1], 0.37),
            "sourceLocalAxisRollRad": 0.37,
        })
        plan["supports"] = [{
            "supportId": "fixed-base",
            "sourceKind": "fixed",
            "nodeName": "base",
            "restraintMask": [True] * 6,
        }]
        plan["releases"] = [{"memberName": "skew-cantilever", "flags": [False] * 12}]
        plan["loads"] = [
            {"kind": "node-load", "sourceLoadId": "tip-fx", "sourceLoadCaseId": "LC1",
             "nodeName": "tip", "direction": "FX", "magnitude": 310.0, "caseName": "LC1"},
            {"kind": "node-load", "sourceLoadId": "tip-fy", "sourceLoadCaseId": "LC1",
             "nodeName": "tip", "direction": "FY", "magnitude": -470.0, "caseName": "LC1"},
            {"kind": "node-load", "sourceLoadId": "tip-fz", "sourceLoadCaseId": "LC1",
             "nodeName": "tip", "direction": "FZ", "magnitude": 690.0, "caseName": "LC1"},
        ]

        result = execute_plan(plan)
        output = result["members"][0]
        expected = member_local_end_actions_to_global(
            (0.0, 0.0, 0.0), (2.0, 3.0, 6.0),
            output["localEndActionsNAndNm"], member["rotationDegrees"],
        )
        actual = output["globalEndActionsNAndNm"]

        self.assertEqual(len(actual), 12)
        for index, (observed, transformed) in enumerate(zip(actual, expected)):
            with self.subTest(component=index):
                self.assertAlmostEqual(observed, transformed,
                                       delta=max(1e-7, abs(observed) * 1e-9))
        # The eccentric, non-collinear load must exercise nonzero transverse
        # force and moment channels; an identity/axial-only fixture is insufficient.
        self.assertTrue(any(abs(value) > 1e-6 for value in actual[1:6]))
        self.assertTrue(any(abs(value) > 1e-6 for value in actual[7:12]))


if __name__ == "__main__":
    unittest.main()
