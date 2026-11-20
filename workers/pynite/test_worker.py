import math
import unittest

from worker import (
    ANALYSIS_COMBINATION,
    SOURCE_REVISION,
    WorkerError,
    execute_plan,
    handle_request,
    validate_plan,
)


def plan_fixture():
    return {
        "solver": {"id": "PyNiteFEA", "version": "3.2.1", "sourceRevision": SOURCE_REVISION, "licenseExpression": "MIT", "sourceUrl": "https://github.com/JWock82/Pynite/tree/" + SOURCE_REVISION, "execution": "not-executed"},
        "sourceAnalysisSelection": {"kind": "load-combination", "id": "ULS"},
        "units": "SI",
        "nodes": [
            {"name": "n0", "xM": 0.0, "yM": 0.0, "zM": 0.0},
            {"name": "n1", "xM": 4.0, "yM": 0.0, "zM": 0.0},
        ],
        "materials": [{"name": "steel", "elasticModulusPa": 200e9, "shearModulusPa": 76.92307692307692e9,
                       "poissonRatio": 0.3, "densityKgPerM3": 7850.0, "rhoNPerM3": 76982.2025,
                       "source": "fixture", "yieldStrengthPa": 250e6}],
        "sections": [{"name": "section", "areaM2": 0.01, "inertiaYM4": 8e-6,
                      "inertiaZM4": 1.2e-5, "torsionalConstantM4": 2e-5, "source": "fixture"}],
        "members": [{"name": "beam", "iNode": "n0", "jNode": "n1", "materialName": "steel",
                     "sectionName": "section", "lengthM": 4.0, "rotationDegrees": 0.0,
                     "sourceKind": "beam", "sourceLocalAxisRollRad": 0.0,
                     "startConnection": {"id": "c0", "type": "rigid", "explicitReleases": {"rx": False, "ry": False, "rz": False}},
                     "endConnection": {"id": "c1", "type": "rigid", "explicitReleases": {"rx": False, "ry": False, "rz": False}}}],
        "supports": [{"supportId": "support-1", "sourceKind": "custom", "nodeName": "n0",
                      "restraintMask": [True, True, True, True, True, True]}],
        "releases": [{"memberName": "beam", "flags": [False, False, False, False, False, False,
                                                        False, False, False, False, False, False]}],
        "loads": [
            {"kind": "node-load", "sourceLoadId": "load-1", "sourceLoadCaseId": "LC1",
             "nodeName": "n1", "direction": "FY", "magnitude": -1000.0, "caseName": "LC1"},
            {"kind": "member-distributed-load", "sourceLoadId": "load-2", "sourceLoadCaseId": "LC1",
             "memberName": "beam", "direction": "FZ", "startIntensityNPerM": -100.0,
             "endIntensityNPerM": -200.0, "startDistanceM": 1.0, "endDistanceM": 3.0, "caseName": "LC1"},
        ],
        "loadCombination": {"name": ANALYSIS_COMBINATION, "factors": {"LC1": 1.5}},
        "analysis": {"method": "FEModel3D.analyze_linear", "log": False,
                     "checkStability": True, "checkStatics": True, "sparse": True},
    }


class FakeNode:
    def __init__(self):
        self.DX = {"__SHS_SELECTED_ANALYSIS__": 0.0}
        self.DY = {"__SHS_SELECTED_ANALYSIS__": -0.002}
        self.DZ = {"__SHS_SELECTED_ANALYSIS__": 0.0}
        self.RX = {"__SHS_SELECTED_ANALYSIS__": 0.0}
        self.RY = {"__SHS_SELECTED_ANALYSIS__": 0.0}
        self.RZ = {"__SHS_SELECTED_ANALYSIS__": 0.0}
        self.RxnFX = {}
        self.RxnFY = {"__SHS_SELECTED_ANALYSIS__": 1000.0}
        self.RxnFZ = {}
        self.RxnMX = {}
        self.RxnMY = {}
        self.RxnMZ = {}


class FakeMember:
    def f(self, combo):
        return [0.0] * 12

    def F(self, combo):
        return [0.0] * 12


class FakeModel:
    def __init__(self):
        self.calls = []
        self.nodes = {"n0": FakeNode(), "n1": FakeNode()}
        self.members = {"beam": FakeMember()}

    def __getattr__(self, name):
        if name in ("add_node", "add_material", "add_section", "add_member", "def_support",
                    "def_releases", "add_node_load", "add_member_pt_load", "add_member_dist_load",
                    "add_load_combo", "analyze_linear"):
            def record(*args, **kwargs):
                self.calls.append((name, args, kwargs))
            return record
        raise AttributeError(name)


class FailingModel(FakeModel):
    def analyze_linear(self, **kwargs):
        raise RuntimeError("intentional solver failure")


class WorkerTests(unittest.TestCase):
    def test_builds_model_and_returns_finite_results(self):
        model = FakeModel()
        result = execute_plan(plan_fixture(), lambda: model)
        self.assertEqual(result["status"], "completed")
        self.assertEqual(result["solver"]["sourceRevision"], SOURCE_REVISION)
        self.assertEqual(result["nodes"][1]["displacementsMAndRad"][1], -0.002)
        self.assertEqual(result["nodes"][0]["reactionsNAndNm"][1], 1000.0)
        self.assertEqual(len(result["members"][0]["localEndActionsNAndNm"]), 12)
        self.assertIn(("analyze_linear", (), {"log": False, "check_stability": True,
                                               "check_statics": True, "sparse": True}), model.calls)

    def test_passes_explicit_support_mask_and_releases_without_semantic_inference(self):
        model = FakeModel()
        execute_plan(plan_fixture(), lambda: model)
        support = next(call for call in model.calls if call[0] == "def_support")
        release = next(call for call in model.calls if call[0] == "def_releases")
        self.assertEqual(support[1], ("n0", True, True, True, True, True, True))
        self.assertEqual(len(release[1]), 13)

    def test_preserves_weight_density_and_load_combination(self):
        model = FakeModel()
        execute_plan(plan_fixture(), lambda: model)
        material = next(call for call in model.calls if call[0] == "add_material")
        combo = next(call for call in model.calls if call[0] == "add_load_combo")
        self.assertEqual(material[1][4], 76982.2025)
        self.assertEqual(combo[1][1], {"LC1": 1.5})

    def test_rejects_wrong_source_revision_before_model_construction(self):
        data = plan_fixture()
        data["solver"]["sourceRevision"] = "not-the-pinned-source"
        with self.assertRaises(WorkerError) as caught:
            validate_plan(data)
        self.assertEqual(caught.exception.code, "SOLVER_PIN_MISMATCH")

    def test_rejects_non_finite_and_out_of_range_member_loads(self):
        data = plan_fixture()
        data["loads"][0]["magnitude"] = float("nan")
        with self.assertRaises(WorkerError):
            validate_plan(data)
        data = plan_fixture()
        data["loads"][1]["endDistanceM"] = 5.0
        with self.assertRaises(WorkerError):
            validate_plan(data)

    def test_real_pynite_cantilever_matches_closed_form_tip_deflection_and_reaction(self):
        try:
            from Pynite import FEModel3D  # noqa: F401
        except ImportError:
            self.skipTest("Pinned PyNite source/runtime is not installed in this test environment")
        data = plan_fixture()
        data["loads"] = [{
            "kind": "node-load", "sourceLoadId": "tip-load", "sourceLoadCaseId": "LC1",
            "nodeName": "n1", "direction": "FY", "magnitude": -1000.0, "caseName": "LC1",
        }]
        data["loadCombination"]["factors"] = {"LC1": 1.5}
        result = execute_plan(data)
        tip = next(node for node in result["nodes"] if node["nodeId"] == "n1")
        root = next(node for node in result["nodes"] if node["nodeId"] == "n0")
        expected_deflection = -(1500.0 * 4.0**3) / (3.0 * 200e9 * 1.2e-5)
        self.assertAlmostEqual(tip["displacementsMAndRad"][1], expected_deflection, delta=abs(expected_deflection) * 1e-6)
        self.assertAlmostEqual(root["reactionsNAndNm"][1], 1500.0, delta=1e-6)
        self.assertAlmostEqual(root["reactionsNAndNm"][5], 6000.0, delta=1e-5)

    def test_real_pynite_axial_bar_matches_closed_form_extension_and_reaction(self):
        try:
            from Pynite import FEModel3D  # noqa: F401
        except ImportError:
            self.skipTest("Pinned PyNite source/runtime is not installed in this test environment")
        data = plan_fixture()
        data["loads"] = [{
            "kind": "node-load", "sourceLoadId": "axial-load", "sourceLoadCaseId": "LC1",
            "nodeName": "n1", "direction": "FX", "magnitude": 1000.0, "caseName": "LC1",
        }]
        result = execute_plan(data)
        tip = next(node for node in result["nodes"] if node["nodeId"] == "n1")
        root = next(node for node in result["nodes"] if node["nodeId"] == "n0")
        expected_extension = 1500.0 * 4.0 / (200e9 * 0.01)
        self.assertAlmostEqual(tip["displacementsMAndRad"][0], expected_extension, delta=expected_extension * 1e-6)
        self.assertAlmostEqual(root["reactionsNAndNm"][0], -1500.0, delta=1e-6)

    def test_real_pynite_inclined_member_matches_closed_form_axial_extension_and_global_reactions(self):
        try:
            from Pynite import FEModel3D  # noqa: F401
        except ImportError:
            self.skipTest("Pinned PyNite source/runtime is not installed in this test environment")
        data = plan_fixture()
        # A 3-4-5 member exercises a non-axis-aligned global-to-local transform.
        data["nodes"][1] = {"name": "n1", "xM": 3.0, "yM": 4.0, "zM": 0.0}
        data["members"][0]["lengthM"] = 5.0
        data["loads"] = [
            {"kind": "node-load", "sourceLoadId": "inclined-axial-load-x", "sourceLoadCaseId": "LC1",
             "nodeName": "n1", "direction": "FX", "magnitude": 600.0, "caseName": "LC1"},
            {"kind": "node-load", "sourceLoadId": "inclined-axial-load-y", "sourceLoadCaseId": "LC1",
             "nodeName": "n1", "direction": "FY", "magnitude": 800.0, "caseName": "LC1"},
        ]
        result = execute_plan(data)
        tip = next(node for node in result["nodes"] if node["nodeId"] == "n1")
        root = next(node for node in result["nodes"] if node["nodeId"] == "n0")
        expected_extension = 1500.0 * 5.0 / (200e9 * 0.01)
        self.assertAlmostEqual(tip["displacementsMAndRad"][0], 0.6 * expected_extension,
                               delta=expected_extension * 1e-6)
        self.assertAlmostEqual(tip["displacementsMAndRad"][1], 0.8 * expected_extension,
                               delta=expected_extension * 1e-6)
        self.assertAlmostEqual(root["reactionsNAndNm"][0], -900.0, delta=1e-5)
        self.assertAlmostEqual(root["reactionsNAndNm"][1], -1200.0, delta=1e-5)
        self.assertAlmostEqual(math.hypot(root["reactionsNAndNm"][0], root["reactionsNAndNm"][1]),
                               1500.0, delta=1e-5)

    def test_real_pynite_two_member_axial_chain_matches_closed_form_and_equilibrium(self):
        try:
            from Pynite import FEModel3D  # noqa: F401
        except ImportError:
            self.skipTest("Pinned PyNite source/runtime is not installed in this test environment")
        data = plan_fixture()
        data["nodes"] = [
            {"name": "n0", "xM": 0.0, "yM": 0.0, "zM": 0.0},
            {"name": "n1", "xM": 2.0, "yM": 0.0, "zM": 0.0},
            {"name": "n2", "xM": 4.0, "yM": 0.0, "zM": 0.0},
        ]
        first = dict(data["members"][0])
        first.update({"name": "bar-1", "jNode": "n1", "lengthM": 2.0})
        second = dict(data["members"][0])
        second.update({"name": "bar-2", "iNode": "n1", "jNode": "n2", "lengthM": 2.0,
                       "startConnection": {"id": "c1", "type": "rigid",
                                           "explicitReleases": {"rx": False, "ry": False, "rz": False}},
                       "endConnection": {"id": "c2", "type": "rigid",
                                         "explicitReleases": {"rx": False, "ry": False, "rz": False}}})
        data["members"] = [first, second]
        data["releases"] = [
            {"memberName": "bar-1", "flags": [False] * 12},
            {"memberName": "bar-2", "flags": [False] * 12},
        ]
        data["loads"] = [{
            "kind": "node-load", "sourceLoadId": "chain-axial-load", "sourceLoadCaseId": "LC1",
            "nodeName": "n2", "direction": "FX", "magnitude": 1000.0, "caseName": "LC1",
        }]
        result = execute_plan(data)
        middle = next(node for node in result["nodes"] if node["nodeId"] == "n1")
        tip = next(node for node in result["nodes"] if node["nodeId"] == "n2")
        root = next(node for node in result["nodes"] if node["nodeId"] == "n0")
        expected_middle = 1500.0 * 2.0 / (200e9 * 0.01)
        expected_tip = 1500.0 * 4.0 / (200e9 * 0.01)
        self.assertAlmostEqual(middle["displacementsMAndRad"][0], expected_middle,
                               delta=expected_middle * 1e-6)
        self.assertAlmostEqual(tip["displacementsMAndRad"][0], expected_tip,
                               delta=expected_tip * 1e-6)
        self.assertAlmostEqual(root["reactionsNAndNm"][0], -1500.0, delta=1e-5)
        self.assertEqual({member["memberId"] for member in result["members"]}, {"bar-1", "bar-2"})

    def test_real_pynite_uniform_member_load_matches_closed_form_cantilever(self):
        try:
            from Pynite import FEModel3D  # noqa: F401
        except ImportError:
            self.skipTest("Pinned PyNite source/runtime is not installed in this test environment")
        data = plan_fixture()
        data["loads"] = [{
            "kind": "member-distributed-load", "sourceLoadId": "uniform-load", "sourceLoadCaseId": "LC1",
            "memberName": "beam", "direction": "FY", "startIntensityNPerM": -100.0,
            "endIntensityNPerM": -100.0, "startDistanceM": 0.0, "endDistanceM": 4.0, "caseName": "LC1",
        }]
        result = execute_plan(data)
        tip = next(node for node in result["nodes"] if node["nodeId"] == "n1")
        root = next(node for node in result["nodes"] if node["nodeId"] == "n0")
        design_line_load = -150.0
        expected_deflection = design_line_load * 4.0**4 / (8.0 * 200e9 * 1.2e-5)
        self.assertAlmostEqual(tip["displacementsMAndRad"][1], expected_deflection, delta=abs(expected_deflection) * 1e-6)
        self.assertAlmostEqual(root["reactionsNAndNm"][1], -design_line_load * 4.0, delta=1e-5)
        self.assertAlmostEqual(root["reactionsNAndNm"][5], -design_line_load * 4.0**2 / 2.0, delta=1e-4)

    def test_real_pynite_member_point_load_matches_closed_form_tip_deflection(self):
        try:
            from Pynite import FEModel3D  # noqa: F401
        except ImportError:
            self.skipTest("Pinned PyNite source/runtime is not installed in this test environment")
        data = plan_fixture()
        data["loads"] = [{
            "kind": "member-point-load", "sourceLoadId": "midspan-load", "sourceLoadCaseId": "LC1",
            "memberName": "beam", "direction": "FY", "magnitudeN": -1000.0,
            "distanceFromStartM": 2.0, "caseName": "LC1",
        }]
        result = execute_plan(data)
        tip = next(node for node in result["nodes"] if node["nodeId"] == "n1")
        root = next(node for node in result["nodes"] if node["nodeId"] == "n0")
        applied_load = 1500.0
        a, length = 2.0, 4.0
        expected_deflection = -(applied_load * a**2 * (3.0 * length - a)) / (6.0 * 200e9 * 1.2e-5)
        self.assertAlmostEqual(tip["displacementsMAndRad"][1], expected_deflection, delta=abs(expected_deflection) * 1e-6)
        self.assertAlmostEqual(root["reactionsNAndNm"][1], applied_load, delta=1e-5)
        self.assertAlmostEqual(root["reactionsNAndNm"][5], applied_load * a, delta=1e-4)

    def test_real_pynite_cantilever_torsion_matches_closed_form_rotation(self):
        try:
            from Pynite import FEModel3D  # noqa: F401
        except ImportError:
            self.skipTest("Pinned PyNite source/runtime is not installed in this test environment")
        data = plan_fixture()
        data["loads"] = [{
            "kind": "node-load", "sourceLoadId": "tip-torque", "sourceLoadCaseId": "LC1",
            "nodeName": "n1", "direction": "MX", "magnitude": 1000.0, "caseName": "LC1",
        }]
        result = execute_plan(data)
        tip = next(node for node in result["nodes"] if node["nodeId"] == "n1")
        root = next(node for node in result["nodes"] if node["nodeId"] == "n0")
        expected_rotation = 1500.0 * 4.0 / (76.92307692307692e9 * 2e-5)
        self.assertAlmostEqual(tip["displacementsMAndRad"][3], expected_rotation, delta=expected_rotation * 1e-6)
        self.assertAlmostEqual(root["reactionsNAndNm"][3], -1500.0, delta=1e-5)

    def test_real_pynite_authored_roll_swaps_orthogonal_bending_stiffness(self):
        try:
            from Pynite import FEModel3D  # noqa: F401
        except ImportError:
            self.skipTest("Pinned PyNite source/runtime is not installed in this test environment")
        def solve(roll_degrees, roll_radians):
            data = plan_fixture()
            data["members"][0]["rotationDegrees"] = roll_degrees
            data["members"][0]["sourceLocalAxisRollRad"] = roll_radians
            data["loads"] = [{
                "kind": "node-load", "sourceLoadId": "tip-load", "sourceLoadCaseId": "LC1",
                "nodeName": "n1", "direction": "FY", "magnitude": -1000.0, "caseName": "LC1",
            }]
            result = execute_plan(data)
            return abs(next(node for node in result["nodes"] if node["nodeId"] == "n1")["displacementsMAndRad"][1])
        unrolled = solve(0.0, 0.0)
        rolled = solve(90.0, math.pi / 2.0)
        self.assertGreater(unrolled, 0.0)
        self.assertAlmostEqual(rolled / unrolled, 1.2e-5 / 8.0e-6, delta=1e-5)

    def test_allows_expanded_vector_components_and_rejects_duplicate_component_operations(self):
        data = plan_fixture()
        data["loads"] = [
            {"kind": "node-load", "sourceLoadId": "vector", "sourceLoadCaseId": "LC1",
             "nodeName": "n1", "direction": "FX", "magnitude": 100.0, "caseName": "LC1"},
            {"kind": "node-load", "sourceLoadId": "vector", "sourceLoadCaseId": "LC1",
             "nodeName": "n1", "direction": "FY", "magnitude": 200.0, "caseName": "LC1"},
        ]
        validate_plan(data)
        data["loads"].append(dict(data["loads"][0]))
        with self.assertRaises(WorkerError) as caught:
            validate_plan(data)
        self.assertEqual(caught.exception.code, "DUPLICATE_LOAD_OPERATION")

    def test_rejects_malformed_combination_with_structured_error(self):
        data = plan_fixture()
        data["loadCombination"] = None
        response = handle_request({"protocolVersion": 1, "plan": data}, lambda: FakeModel())
        self.assertEqual(response["error"]["code"], "INVALID_COMBINATION")
        self.assertNotIn("result", response)

    def test_rejects_duplicate_json_keys_and_nonstandard_numbers(self):
        from worker import _reject_json_constant, _unique_json_object
        with self.assertRaises(WorkerError):
            _unique_json_object([("protocolVersion", 1), ("protocolVersion", 1)])
        with self.assertRaises(WorkerError):
            _reject_json_constant("NaN")

    def test_recomputes_member_axis_rotation_from_geometry_and_authored_roll(self):
        data = plan_fixture()
        data["members"][0]["rotationDegrees"] = 10.0
        with self.assertRaises(WorkerError) as caught:
            validate_plan(data)
        self.assertEqual(caught.exception.code, "MEMBER_ROTATION_PROVENANCE_MISMATCH")
        data = plan_fixture()
        data["nodes"][1] = {"name": "n1", "xM": 0.0, "yM": 4.0, "zM": 0.0}
        data["members"][0]["rotationDegrees"] = 90.0
        data["members"][0]["lengthM"] = 4.0
        validate_plan(data)

    def test_rejects_duplicate_support_nodes_that_would_overwrite_masks(self):
        data = plan_fixture()
        data["supports"].append({
            "supportId": "support-2", "sourceKind": "custom", "nodeName": "n0",
            "restraintMask": [False, True, False, False, False, False],
        })
        with self.assertRaises(WorkerError) as caught:
            validate_plan(data)
        self.assertEqual(caught.exception.code, "DUPLICATE_NODE_SUPPORT")

    def test_release_mask_must_match_connection_provenance_and_rotation_only(self):
        data = plan_fixture()
        data["releases"][0]["flags"][3] = True
        with self.assertRaises(WorkerError) as caught:
            validate_plan(data)
        self.assertEqual(caught.exception.code, "RELEASE_PROVENANCE_MISMATCH")
        data = plan_fixture()
        data["releases"][0]["flags"][0] = True
        with self.assertRaises(WorkerError) as caught:
            validate_plan(data)
        self.assertEqual(caught.exception.code, "UNSUPPORTED_TRANSLATIONAL_RELEASE")
        data = plan_fixture()
        data["members"][0]["endConnection"]["type"] = "pinned"
        data["releases"][0]["flags"][9:12] = [True, True, True]
        validate_plan(data)

    def test_rejects_inconsistent_isotropic_modulus_and_member_length(self):
        data = plan_fixture()
        data["materials"][0]["shearModulusPa"] = 70e9
        with self.assertRaises(WorkerError) as caught:
            validate_plan(data)
        self.assertEqual(caught.exception.code, "MATERIAL_SHEAR_MISMATCH")
        data = plan_fixture()
        data["members"][0]["lengthM"] = 3.5
        with self.assertRaises(WorkerError) as caught:
            validate_plan(data)
        self.assertEqual(caught.exception.code, "MEMBER_LENGTH_MISMATCH")

    def test_json_protocol_returns_structured_errors_and_no_partial_result(self):
        response = handle_request({"protocolVersion": 1, "plan": {"solver": {}}}, lambda: FakeModel())
        self.assertEqual(response["error"]["code"], "SOLVER_PIN_MISMATCH")
        self.assertNotIn("result", response)

    def test_solver_exception_never_returns_partial_results(self):
        response = handle_request({"protocolVersion": 1, "plan": plan_fixture()}, lambda: FailingModel())
        self.assertEqual(response["error"]["code"], "SOLVER_EXECUTION_FAILED")
        self.assertNotIn("result", response)


if __name__ == "__main__":
    unittest.main()
