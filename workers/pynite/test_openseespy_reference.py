"""Optional cross-engine regression against OpenSeesPy.

OpenSeesPy is used only as an isolated CI comparison engine. It is not imported
by the application or worker runtime. Commercial redistribution/deployment
requires separate licensing review and permission from the rights holder.
"""
import unittest

try:
    import openseespy.opensees as ops
except ImportError:
    ops = None

from worker import execute_plan
from test_worker import _portal_frame_plan


@unittest.skipIf(ops is None, "OpenSeesPy is installed only in the cross-engine CI job")
class OpenSeesParityTests(unittest.TestCase):
    def test_one_bay_portal_frame_matches_pynite_displacements_and_reactions(self):
        plan = _portal_frame_plan()
        pynite_result = execute_plan(plan)

        ops.wipe()
        ops.model("basic", "-ndm", 2, "-ndf", 3)
        nodes = {node["name"]: node for node in plan["nodes"]}
        tags = {name: index + 1 for index, name in enumerate(nodes)}
        for name, node in nodes.items():
            ops.node(tags[name], node["xM"], node["yM"])
        for support in plan["supports"]:
            mask = support["restraintMask"]
            ops.fix(tags[support["nodeName"]], int(mask[0]), int(mask[1]), int(mask[5]))

        material = plan["materials"][0]
        section = plan["sections"][0]
        ops.geomTransf("Linear", 1)
        for index, member in enumerate(plan["members"], start=1):
            ops.element(
                "elasticBeamColumn", index, tags[member["iNode"]], tags[member["jNode"]],
                section["areaM2"], material["elasticModulusPa"],
                section["inertiaZM4"], 1,
            )

        ops.timeSeries("Linear", 1)
        ops.pattern("Plain", 1, 1)
        factors = plan["loadCombination"]["factors"]
        for load in plan["loads"]:
            factor = factors[load["caseName"]]
            components = {"FX": 0, "FY": 1, "MZ": 2}
            vector = [0.0, 0.0, 0.0]
            vector[components[load["direction"]]] = load["magnitude"] * factor
            ops.load(tags[load["nodeName"]], *vector)

        ops.system("BandGeneral")
        ops.numberer("RCM")
        ops.constraints("Plain")
        ops.integrator("LoadControl", 1.0)
        ops.algorithm("Linear")
        ops.analysis("Static")
        self.assertEqual(ops.analyze(1), 0, "OpenSees reference analysis did not converge")
        ops.reactions()

        open_nodes = {}
        for name, tag in tags.items():
            open_nodes[name] = {
                "displacement": ops.nodeDisp(tag),
                "reaction": ops.nodeReaction(tag),
            }
        pynite_nodes = {node["nodeId"]: node for node in pynite_result["nodes"]}
        for name in nodes:
            expected = pynite_nodes[name]
            actual = open_nodes[name]
            for actual_value, expected_value in zip(
                actual["displacement"],
                (expected["displacementsMAndRad"][0],
                 expected["displacementsMAndRad"][1],
                 expected["displacementsMAndRad"][5]),
            ):
                self.assertAlmostEqual(actual_value, expected_value,
                                       delta=max(1e-11, abs(expected_value) * 3e-3))
            if name in {support["nodeName"] for support in plan["supports"]}:
                for actual_value, expected_value in zip(
                    actual["reaction"],
                    (expected["reactionsNAndNm"][0],
                     expected["reactionsNAndNm"][1],
                     expected["reactionsNAndNm"][5]),
                ):
                    self.assertAlmostEqual(actual_value, expected_value,
                                           delta=max(1e-5, abs(expected_value) * 3e-3))
        ops.wipe()


if __name__ == "__main__":
    unittest.main()
