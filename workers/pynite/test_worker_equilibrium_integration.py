"""Real-engine integration checks for the worker's independent global equilibrium audit."""
import unittest

from test_worker import plan_fixture
from worker import execute_plan
from member_local_force_transform import member_local_end_actions_to_global


class WorkerGlobalEquilibriumIntegrationTests(unittest.TestCase):
    def _require_pynite(self):
        try:
            from Pynite import FEModel3D  # noqa: F401
        except ImportError:
            self.skipTest("Pinned PyNiteFEA runtime is not installed")

    def test_actual_member_global_end_actions_equal_transformed_local_actions(self):
        self._require_pynite()
        plan = plan_fixture()
        result = execute_plan(plan)
        member = plan["members"][0]
        nodes = {node["name"]: node for node in plan["nodes"]}
        output = result["members"][0]
        expected = member_local_end_actions_to_global(
            (nodes[member["iNode"]]["xM"], nodes[member["iNode"]]["yM"], nodes[member["iNode"]]["zM"]),
            (nodes[member["jNode"]]["xM"], nodes[member["jNode"]]["yM"], nodes[member["jNode"]]["zM"]),
            output["localEndActionsNAndNm"],
            member["rotationDegrees"],
        )
        actual = output["globalEndActionsNAndNm"]
        self.assertEqual(len(actual), 12)
        for index, (observed, transformed) in enumerate(zip(actual, expected)):
            with self.subTest(component=index):
                self.assertAlmostEqual(observed, transformed, delta=1e-7)

    def test_actual_solver_reactions_balance_nodal_and_partial_distributed_loads(self):
        self._require_pynite()
        result = execute_plan(plan_fixture())
        audit = result["verification"]["globalEquilibriumAudit"]

        self.assertEqual(audit["status"], "computed-not-a-design-check")
        self.assertEqual(audit["momentReference"], "global-origin")
        self.assertEqual(audit["reactionNodeCount"], 1)
        self.assertEqual(audit["units"], {"force": "N", "moment": "N*m"})

        # This fixture combines an eccentric nodal force and a partial-span,
        # linearly varying member load in a different global direction.
        # Expected balance is checked against actual PyNite reactions, not
        # synthetic reactions or the worker's own applied-load totals.
        for component in audit["residual"]["forceN"]:
            self.assertAlmostEqual(component, 0.0, delta=1e-5)
        for component in audit["residual"]["momentAboutOriginNm"]:
            self.assertAlmostEqual(component, 0.0, delta=1e-4)

        self.assertFalse(result["verification"]["independentBenchmarkVerified"])
        self.assertFalse(result["verification"]["designCodeCheckPerformed"])
        self.assertNotIn("safe", audit)


if __name__ == "__main__":
    unittest.main()
