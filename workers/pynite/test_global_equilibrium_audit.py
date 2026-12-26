import math
import unittest
from global_equilibrium_audit import EquilibriumAuditInputError, audit_global_equilibrium

class GlobalEquilibriumAuditTests(unittest.TestCase):
    def test_nodal_force_and_reaction_moment_balance(self):
        result = audit_global_equilibrium(
            [{"name":"root","xM":0,"yM":0,"zM":0},{"name":"tip","xM":2,"yM":0,"zM":0}],
            [], [{"kind":"node-load","nodeName":"tip","caseName":"LC","direction":"FY","magnitude":-10}],
            {"LC":1}, [{"nodeName":"root","reactionsNAndNm":[0,10,0,0,0,20]}])
        self.assertEqual(result["residual"]["forceN"], (0,0,0))
        self.assertEqual(result["residual"]["momentAboutOriginNm"], (0,0,0))
    def test_member_point_force_uses_application_point(self):
        result = audit_global_equilibrium(
            [{"name":"i","xM":0,"yM":0,"zM":0},{"name":"j","xM":4,"yM":0,"zM":0}],
            [{"name":"m","iNode":"i","jNode":"j","lengthM":4}],
            [{"kind":"member-point-load","memberName":"m","caseName":"LC","direction":"FZ","magnitudeN":-10,"distanceFromStartM":1}],
            {"LC":1}, [{"nodeName":"i","reactionsNAndNm":[0,0,10,0,-10,0]}])
        self.assertEqual(result["residual"]["forceN"], (0,0,0))
        self.assertEqual(result["residual"]["momentAboutOriginNm"], (0,0,0))
    def test_partial_varying_distributed_load_force_and_first_moment(self):
        result = audit_global_equilibrium(
            [{"name":"i","xM":0,"yM":0,"zM":0},{"name":"j","xM":4,"yM":0,"zM":0}],
            [{"name":"m","iNode":"i","jNode":"j","lengthM":4}],
            [{"kind":"member-distributed-load","memberName":"m","caseName":"LC","direction":"FZ","startIntensityNPerM":-2,"endIntensityNPerM":-4,"startDistanceM":1,"endDistanceM":3}],
            {"LC":1}, [{"nodeName":"i","reactionsNAndNm":[0,0,6,0,-12.666666666666666,0]}])
        self.assertAlmostEqual(result["applied"]["forceN"][2], -6, places=12)
        self.assertAlmostEqual(result["applied"]["momentAboutOriginNm"][1], 12.666666666666666, places=12)
        self.assertAlmostEqual(result["residual"]["forceN"][2], 0, places=12)
        self.assertAlmostEqual(result["residual"]["momentAboutOriginNm"][1], 0, places=12)
    def test_combination_factor_is_applied_once(self):
        result = audit_global_equilibrium(
            [{"name":"n","xM":0,"yM":0,"zM":0}], [],
            [{"kind":"node-load","nodeName":"n","caseName":"LC","direction":"FX","magnitude":8}],
            {"LC":1.5}, [{"nodeName":"n","reactionsNAndNm":[-12,0,0,0,0,0]}])
        self.assertEqual(result["applied"]["forceN"], (12,0,0))
        self.assertEqual(result["residual"]["forceN"], (0,0,0))
    def test_rejects_incomplete_reactions_and_nonfinite_load(self):
        nodes=[{"name":"n","xM":0,"yM":0,"zM":0}]
        with self.assertRaises(EquilibriumAuditInputError):
            audit_global_equilibrium(nodes, [], [], {"LC":1}, [{"nodeName":"n","reactionsNAndNm":[0]*5}])
        with self.assertRaises(EquilibriumAuditInputError):
            audit_global_equilibrium(nodes, [], [{"kind":"node-load","nodeName":"n","caseName":"LC","direction":"FY","magnitude":math.inf}], {"LC":1}, [])
    def test_rejects_unknown_node_and_duplicate_reaction(self):
        nodes=[{"name":"n","xM":0,"yM":0,"zM":0}]
        with self.assertRaises(EquilibriumAuditInputError):
            audit_global_equilibrium(nodes, [], [{"kind":"node-load","nodeName":"missing","caseName":"LC","direction":"FX","magnitude":1}], {"LC":1}, [])
        reaction={"nodeName":"n","reactionsNAndNm":[0]*6}
        with self.assertRaises(EquilibriumAuditInputError):
            audit_global_equilibrium(nodes, [], [], {"LC":1}, [reaction,reaction])

if __name__ == "__main__":
    unittest.main()
