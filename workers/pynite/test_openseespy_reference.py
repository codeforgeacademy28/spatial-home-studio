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
    def _compare_planar_frame(self, plan):
        """Run identical linear-elastic 2D frame data through both engines."""
        pynite_result = execute_plan(plan)
        ops.wipe()
        try:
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
            components = {"FX": 0, "FY": 1, "MZ": 2}
            for load in plan["loads"]:
                if load["kind"] != "node-load":
                    self.fail("OpenSees parity fixture currently accepts nodal loads only")
                factor = factors[load["caseName"]]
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

            pynite_nodes = {node["nodeId"]: node for node in pynite_result["nodes"]}
            supported = {support["nodeName"] for support in plan["supports"]}
            for name in nodes:
                expected = pynite_nodes[name]
                actual_displacement = ops.nodeDisp(tags[name])
                actual_reaction = ops.nodeReaction(tags[name])
                expected_displacement = (
                    expected["displacementsMAndRad"][0],
                    expected["displacementsMAndRad"][1],
                    expected["displacementsMAndRad"][5],
                )
                for actual_value, expected_value in zip(actual_displacement, expected_displacement):
                    self.assertAlmostEqual(
                        actual_value, expected_value,
                        delta=max(1e-11, abs(expected_value) * 3e-3),
                        msg=f"Displacement mismatch at node {name}",
                    )
                if name in supported:
                    expected_reaction = (
                        expected["reactionsNAndNm"][0],
                        expected["reactionsNAndNm"][1],
                        expected["reactionsNAndNm"][5],
                    )
                    for actual_value, expected_value in zip(actual_reaction, expected_reaction):
                        self.assertAlmostEqual(
                            actual_value, expected_value,
                            delta=max(1e-5, abs(expected_value) * 3e-3),
                            msg=f"Support reaction mismatch at node {name}",
                        )
        finally:
            # OpenSees uses process-global model state; always clear it even
            # when an assertion or solver call fails.
            ops.wipe()

    def test_one_bay_portal_frame_matches_pynite_displacements_and_reactions(self):
        self._compare_planar_frame(_portal_frame_plan())

    def test_two_storey_portal_frame_matches_pynite_displacements_and_reactions(self):
        self._compare_planar_frame(_portal_frame_plan(storeys=2, lateral_load=5000.0))


if __name__ == "__main__":
    unittest.main()
