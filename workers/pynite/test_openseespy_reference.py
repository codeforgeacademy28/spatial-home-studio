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
from test_worker import _portal_frame_plan, plan_fixture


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

    def test_spatial_cantilever_biaxial_bending_and_torsion_matches_opensees_3d(self):
        """Independent 3D parity for both bending axes and Saint-Venant torsion."""
        plan = plan_fixture()
        plan["nodes"] = [
            {"name": "n0", "xM": 0.0, "yM": 0.0, "zM": 0.0},
            {"name": "n1", "xM": 4.0, "yM": 0.0, "zM": 0.0},
        ]
        plan["sections"][0].update({
            "areaM2": 0.02,
            "inertiaYM4": 8.0e-5,
            "inertiaZM4": 1.2e-4,
            "torsionalConstantM4": 5.0e-5,
        })
        plan["members"] = [dict(plan["members"][0], name="spatial-cantilever", lengthM=4.0,
                                rotationDegrees=0.0)]
        plan["supports"] = [{
            "supportId": "fixed-base", "sourceKind": "fixed", "nodeName": "n0",
            "restraintMask": [True] * 6,
        }]
        plan["releases"] = [{"memberName": "spatial-cantilever", "flags": [False] * 12}]
        plan["loads"] = [
            {"kind": "node-load", "sourceLoadId": "tip-fy", "sourceLoadCaseId": "LC1",
             "nodeName": "n1", "direction": "FY", "magnitude": -1200.0, "caseName": "LC1"},
            {"kind": "node-load", "sourceLoadId": "tip-fz", "sourceLoadCaseId": "LC1",
             "nodeName": "n1", "direction": "FZ", "magnitude": 850.0, "caseName": "LC1"},
            {"kind": "node-load", "sourceLoadId": "tip-mx", "sourceLoadCaseId": "LC1",
             "nodeName": "n1", "direction": "MX", "magnitude": 420.0, "caseName": "LC1"},
        ]
        plan["loadCombination"]["factors"] = {"LC1": 1.5}
        pynite_result = execute_plan(plan)
        ops.wipe()
        try:
            ops.model("basic", "-ndm", 3, "-ndf", 6)
            ops.node(1, 0.0, 0.0, 0.0)
            ops.node(2, 4.0, 0.0, 0.0)
            ops.fix(1, 1, 1, 1, 1, 1, 1)
            material = plan["materials"][0]
            section = plan["sections"][0]
            ops.geomTransf("Linear", 1, 0.0, 0.0, 1.0)
            ops.element(
                "elasticBeamColumn", 1, 1, 2,
                section["areaM2"], material["elasticModulusPa"], material["shearModulusPa"],
                section["torsionalConstantM4"], section["inertiaYM4"], section["inertiaZM4"], 1,
            )
            ops.timeSeries("Linear", 1)
            ops.pattern("Plain", 1, 1)
            factor = plan["loadCombination"]["factors"]["LC1"]
            ops.load(2, 0.0, -1200.0 * factor, 850.0 * factor, 420.0 * factor, 0.0, 0.0)
            ops.system("BandGeneral")
            ops.numberer("RCM")
            ops.constraints("Plain")
            ops.integrator("LoadControl", 1.0)
            ops.algorithm("Linear")
            ops.analysis("Static")
            self.assertEqual(ops.analyze(1), 0, "OpenSees 3D reference analysis did not converge")
            ops.reactions()
            pynite_tip = next(node for node in pynite_result["nodes"] if node["nodeId"] == "n1")
            pynite_root = next(node for node in pynite_result["nodes"] if node["nodeId"] == "n0")
            for index, actual in enumerate(ops.nodeDisp(2)):
                expected = pynite_tip["displacementsMAndRad"][index]
                self.assertAlmostEqual(actual, expected, delta=max(1e-10, abs(expected) * 2e-2),
                                       msg=f"3D tip DOF {index} differs between PyNite and OpenSees")
            for index, actual in enumerate(ops.nodeReaction(1)):
                expected = pynite_root["reactionsNAndNm"][index]
                self.assertAlmostEqual(actual, expected, delta=max(1e-4, abs(expected) * 1e-3),
                                       msg=f"3D support reaction DOF {index} differs between PyNite and OpenSees")
            self.assertGreater(abs(pynite_tip["displacementsMAndRad"][3]), 0.0,
                               "torsional rotation must be present in the 3D fixture")
            self.assertGreater(abs(pynite_tip["displacementsMAndRad"][1]), 0.0,
                               "local-y bending displacement must be present")
            self.assertGreater(abs(pynite_tip["displacementsMAndRad"][2]), 0.0,
                               "local-z bending displacement must be present")
        finally:
            ops.wipe()

    def test_spatial_cantilever_biaxial_bending_and_torsion_matches_opensees_3d(self):
        """Independent 3D parity for both bending axes and Saint-Venant torsion."""
        plan = plan_fixture()
        plan["nodes"] = [
            {"name": "n0", "xM": 0.0, "yM": 0.0, "zM": 0.0},
            {"name": "n1", "xM": 4.0, "yM": 0.0, "zM": 0.0},
        ]
        plan["sections"][0].update({
            "areaM2": 0.02, "inertiaYM4": 8.0e-5,
            "inertiaZM4": 1.2e-4, "torsionalConstantM4": 5.0e-5,
        })
        plan["members"] = [dict(plan["members"][0], name="spatial-cantilever", lengthM=4.0,
                                rotationDegrees=0.0)]
        plan["supports"] = [{
            "supportId": "fixed-base", "sourceKind": "fixed", "nodeName": "n0",
            "restraintMask": [True] * 6,
        }]
        plan["releases"] = [{"memberName": "spatial-cantilever", "flags": [False] * 12}]
        plan["loads"] = [
            {"kind": "node-load", "sourceLoadId": "tip-fy", "sourceLoadCaseId": "LC1",
             "nodeName": "n1", "direction": "FY", "magnitude": -1200.0, "caseName": "LC1"},
            {"kind": "node-load", "sourceLoadId": "tip-fz", "sourceLoadCaseId": "LC1",
             "nodeName": "n1", "direction": "FZ", "magnitude": 850.0, "caseName": "LC1"},
            {"kind": "node-load", "sourceLoadId": "tip-mx", "sourceLoadCaseId": "LC1",
             "nodeName": "n1", "direction": "MX", "magnitude": 420.0, "caseName": "LC1"},
        ]
        plan["loadCombination"]["factors"] = {"LC1": 1.5}
        pynite_result = execute_plan(plan)
        ops.wipe()
        try:
            ops.model("basic", "-ndm", 3, "-ndf", 6)
            ops.node(1, 0.0, 0.0, 0.0)
            ops.node(2, 4.0, 0.0, 0.0)
            ops.fix(1, 1, 1, 1, 1, 1, 1)
            material, section = plan["materials"][0], plan["sections"][0]
            # For a member along global +X, this vector establishes local +Y=global +Y and +Z=global +Z.
            ops.geomTransf("Linear", 1, 0.0, 0.0, 1.0)
            ops.element(
                "elasticBeamColumn", 1, 1, 2,
                section["areaM2"], material["elasticModulusPa"], material["shearModulusPa"],
                section["torsionalConstantM4"], section["inertiaYM4"], section["inertiaZM4"], 1,
            )
            ops.timeSeries("Linear", 1)
            ops.pattern("Plain", 1, 1)
            factor = plan["loadCombination"]["factors"]["LC1"]
            ops.load(2, 0.0, -1200.0 * factor, 850.0 * factor, 420.0 * factor, 0.0, 0.0)
            ops.system("BandGeneral")
            ops.numberer("RCM")
            ops.constraints("Plain")
            ops.integrator("LoadControl", 1.0)
            ops.algorithm("Linear")
            ops.analysis("Static")
            self.assertEqual(ops.analyze(1), 0, "OpenSees 3D reference analysis did not converge")
            ops.reactions()
            pynite_tip = next(node for node in pynite_result["nodes"] if node["nodeId"] == "n1")
            pynite_root = next(node for node in pynite_result["nodes"] if node["nodeId"] == "n0")
            for index, actual in enumerate(ops.nodeDisp(2)):
                expected = pynite_tip["displacementsMAndRad"][index]
                self.assertAlmostEqual(actual, expected, delta=max(1e-10, abs(expected) * 5e-3),
                                       msg=f"3D tip DOF {index} differs between PyNite and OpenSees")
            for index, actual in enumerate(ops.nodeReaction(1)):
                expected = pynite_root["reactionsNAndNm"][index]
                self.assertAlmostEqual(actual, expected, delta=max(1e-4, abs(expected) * 5e-3),
                                       msg=f"3D support reaction DOF {index} differs between PyNite and OpenSees")
            self.assertGreater(abs(pynite_tip["displacementsMAndRad"][3]), 0.0,
                               "torsional rotation must be present in the 3D fixture")
            self.assertGreater(abs(pynite_tip["displacementsMAndRad"][1]), 0.0,
                               "local-y bending displacement must be present")
            self.assertGreater(abs(pynite_tip["displacementsMAndRad"][2]), 0.0,
                               "local-z bending displacement must be present")
        finally:
            ops.wipe()


if __name__ == "__main__":
    unittest.main()
