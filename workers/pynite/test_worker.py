import json
import math
import unittest

import numpy as np

from worker import (
    ANALYSIS_COMBINATION,
    SOURCE_REVISION,
    WorkerError,
    execute_plan,
    handle_request,
    validate_plan,
    _py_nite_rotation_degrees,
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
    def test_worker_embeds_independent_global_equilibrium_audit_without_safety_verdict(self):
        result = execute_plan(plan_fixture(), lambda: FakeModel())
        audit = result["verification"]["globalEquilibriumAudit"]
        self.assertEqual(audit["status"], "computed-not-a-design-check")
        self.assertEqual(audit["reactionNodeCount"], 1)
        self.assertEqual(len(audit["residual"]["forceN"]), 3)
        self.assertEqual(len(audit["residual"]["momentAboutOriginNm"]), 3)
        self.assertFalse(result["verification"]["independentBenchmarkVerified"])
        self.assertFalse(result["verification"]["designCodeCheckPerformed"])
        self.assertNotIn("safe", audit)
    def test_rejects_non_finite_solver_displacement_without_returning_partial_results(self):
        model = FakeModel()
        model.nodes["n1"].DY["__SHS_SELECTED_ANALYSIS__"] = float("nan")
        response = handle_request({"protocolVersion": 1, "plan": plan_fixture()}, lambda: model)
        self.assertEqual(response["protocolVersion"], 1)
        self.assertEqual(response["error"]["code"], "INVALID_NUMBER")
        self.assertNotIn("result", response)

    def test_rejects_non_finite_reactions_and_member_actions_without_partial_results(self):
        class NonFiniteLocalMember(FakeMember):
            def f(self, combo):
                values = [0.0] * 12
                values[3] = float("nan")
                return values

        class NonFiniteGlobalMember(FakeMember):
            def F(self, combo):
                values = [0.0] * 12
                values[9] = float("inf")
                return values

        cases = []
        reaction_model = FakeModel()
        reaction_model.nodes["n0"].RxnFY["__SHS_SELECTED_ANALYSIS__"] = float("nan")
        cases.append(("reaction", reaction_model, "INVALID_NUMBER"))

        local_model = FakeModel()
        local_model.members["beam"] = NonFiniteLocalMember()
        cases.append(("local member action", local_model, "INVALID_SOLVER_RESULT"))

        global_model = FakeModel()
        global_model.members["beam"] = NonFiniteGlobalMember()
        cases.append(("global member action", global_model, "INVALID_SOLVER_RESULT"))

        for label, model, expected_code in cases:
            with self.subTest(channel=label):
                response = handle_request({"protocolVersion": 1, "plan": plan_fixture()}, lambda: model)
                self.assertEqual(response["error"]["code"], expected_code)
                self.assertNotIn("result", response)

    def test_rejects_boolean_and_string_member_action_components_without_partial_results(self):
        class CoercibleNonNumericMember(FakeMember):
            def __init__(self, component):
                self.component = component

            def f(self, combo):
                values = [0.0] * 12
                values[4] = self.component
                return values

        for label, component in (("boolean", True), ("numeric string", "1.25")):
            with self.subTest(component=label):
                model = FakeModel()
                model.members["beam"] = CoercibleNonNumericMember(component)
                response = handle_request({"protocolVersion": 1, "plan": plan_fixture()}, lambda: model)
                self.assertEqual(response["error"]["code"], "INVALID_SOLVER_RESULT")
                self.assertNotIn("result", response)

    def test_rejects_numpy_boolean_and_complex_member_action_components(self):
        class NonRealMember(FakeMember):
            def __init__(self, component):
                self.component = component

            def f(self, combo):
                values = [0.0] * 12
                values[4] = self.component
                return values

        # NumPy scalar types must not bypass the strict Python numeric boundary.
        # numpy.bool_ is not a Python bool, and complex values are not real forces.
        cases = [
            ("numpy boolean", np.bool_(True)),
            ("complex scalar", complex(1.0, 0.0)),
            ("numpy complex scalar", np.complex128(1.0 + 0.0j)),
        ]
        for label, component in cases:
            with self.subTest(component=label):
                model = FakeModel()
                model.members["beam"] = NonRealMember(component)
                response = handle_request(
                    {"protocolVersion": 1, "plan": plan_fixture()},
                    lambda: model,
                )
                self.assertEqual(response["error"]["code"], "INVALID_SOLVER_RESULT")
                self.assertNotIn("result", response)

    def test_accepts_finite_real_numpy_member_action_scalars(self):
        class RealNumpyMember(FakeMember):
            def f(self, combo):
                values = [0.0] * 12
                values[3] = np.float64(1.25)
                values[4] = np.float32(-2.5)
                values[5] = np.int64(3)
                return values

        model = FakeModel()
        model.members["beam"] = RealNumpyMember()
        result = execute_plan(plan_fixture(), lambda: model)
        actions = result["members"][0]["localEndActionsNAndNm"]
        self.assertEqual(actions[3:6], [1.25, -2.5, 3.0])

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

    def test_pinned_connection_passes_only_the_authored_release_flags_to_pynite(self):
        data = plan_fixture()
        data["members"][0]["endConnection"]["type"] = "pinned"
        data["members"][0]["endConnection"]["explicitReleases"]["ry"] = True
        data["releases"][0]["flags"][10] = True
        model = FakeModel()
        execute_plan(data, lambda: model)
        release = next(call for call in model.calls if call[0] == "def_releases")
        self.assertEqual(release[1][1:], tuple(data["releases"][0]["flags"]))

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

    def test_real_pynite_partial_span_linearly_varying_load_matches_closed_form_cantilever(self):
        try:
            from Pynite import FEModel3D  # noqa: F401
        except ImportError:
            self.skipTest("Pinned PyNite source/runtime is not installed in this test environment")

        data = plan_fixture()
        # The 1.5 combination factor produces q(x) = -500*x N/m on 1 <= x <= 3.
        # The load is zero outside that interval; distances are measured from the
        # member i-end in metres, and intensities are global FY in N/m.
        data["loads"] = [{
            "kind": "member-distributed-load",
            "sourceLoadId": "partial-linear-varying-load",
            "sourceLoadCaseId": "LC1",
            "memberName": "beam",
            "direction": "FY",
            "startIntensityNPerM": -500.0 / 1.5,
            "endIntensityNPerM": -1500.0 / 1.5,
            "startDistanceM": 1.0,
            "endDistanceM": 3.0,
            "caseName": "LC1",
        }]

        result = execute_plan(data)
        tip = next(node for node in result["nodes"] if node["nodeId"] == "n1")
        root = next(node for node in result["nodes"] if node["nodeId"] == "n0")

        elastic_modulus = 200e9
        second_moment = 1.2e-5
        flexural_rigidity = elastic_modulus * second_moment

        # Independent integration of q(x) = -500*x over [1, 3]:
        # W = integral(q dx) = -2,000 N
        # M_root = integral(x*q dx) = -13,000/3 N m
        # theta_tip = integral(q*x^2 dx)/(2EI) = -10,000/(2EI) rad
        # v_tip = integral(q*x^2*(3L-x) dx)/(6EI)
        #        = -47,900/(3EI) m, for L = 4 m.
        expected_vertical_reaction = 2000.0
        expected_root_moment = 13000.0 / 3.0
        expected_tip_rotation = -10000.0 / (2.0 * flexural_rigidity)
        expected_tip_deflection = -47900.0 / (3.0 * flexural_rigidity)

        self.assertAlmostEqual(
            tip["displacementsMAndRad"][1],
            expected_tip_deflection,
            delta=abs(expected_tip_deflection) * 1e-6,
        )
        self.assertAlmostEqual(
            tip["displacementsMAndRad"][5],
            expected_tip_rotation,
            delta=abs(expected_tip_rotation) * 1e-6,
        )
        self.assertAlmostEqual(
            root["reactionsNAndNm"][1],
            expected_vertical_reaction,
            delta=1e-5,
        )
        self.assertAlmostEqual(
            root["reactionsNAndNm"][5],
            expected_root_moment,
            delta=1e-4,
        )

        # Check force and moment equilibrium independently of PyNite's statics flag.
        applied_vertical_resultant = -2000.0
        applied_moment_about_root = -(13000.0 / 3.0)
        self.assertAlmostEqual(
            root["reactionsNAndNm"][1] + applied_vertical_resultant,
            0.0,
            delta=1e-5,
        )
        self.assertAlmostEqual(
            root["reactionsNAndNm"][5] + applied_moment_about_root,
            0.0,
            delta=1e-4,
        )

    def test_real_pynite_simply_supported_beam_uniform_load_matches_closed_form(self):
        try:
            from Pynite import FEModel3D  # noqa: F401
        except ImportError:
            self.skipTest("Pinned PyNite source/runtime is not installed in this test environment")

        data = plan_fixture()
        length = 4.0
        segment_length = length / 2.0
        data["nodes"] = [
            {"name": "n0", "xM": 0.0, "yM": 0.0, "zM": 0.0},
            {"name": "nm", "xM": segment_length, "yM": 0.0, "zM": 0.0},
            {"name": "n1", "xM": length, "yM": 0.0, "zM": 0.0},
        ]

        template = data["members"][0]

        def segment(name, start_node, end_node):
            member = dict(template)
            member.update({
                "name": name,
                "iNode": start_node,
                "jNode": end_node,
                "lengthM": segment_length,
                "startConnection": {
                    **template["startConnection"],
                    "id": name + "-start",
                },
                "endConnection": {
                    **template["endConnection"],
                    "id": name + "-end",
                },
            })
            return member

        data["members"] = [
            segment("beam-left", "n0", "nm"),
            segment("beam-right", "nm", "n1"),
        ]
        # Pin/roller translations represent a simply supported span. RX is
        # restrained only at the left support to remove the otherwise free
        # rigid-body torsion mode; it does not restrain in-plane beam bending.
        data["supports"] = [
            {
                "supportId": "pin-left",
                "sourceKind": "custom",
                "nodeName": "n0",
                "restraintMask": [True, True, True, True, False, False],
            },
            {
                "supportId": "roller-right",
                "sourceKind": "custom",
                "nodeName": "n1",
                "restraintMask": [False, True, True, False, False, False],
            },
        ]
        data["releases"] = [
            {"memberName": member["name"], "flags": [False] * 12}
            for member in data["members"]
        ]
        authored_intensity = -1000.0
        data["loads"] = [
            {
                "kind": "member-distributed-load",
                "sourceLoadId": "simply-supported-left-udl",
                "sourceLoadCaseId": "LC1",
                "memberName": member["name"],
                "direction": "FY",
                "startIntensityNPerM": authored_intensity,
                "endIntensityNPerM": authored_intensity,
                "startDistanceM": 0.0,
                "endDistanceM": segment_length,
                "caseName": "LC1",
            }
            for member in data["members"]
        ]
        # plan_fixture's authored combination factor is 1.5.
        result = execute_plan(data)
        actual_intensity = abs(authored_intensity) * 1.5
        elastic_modulus = 200e9
        inertia_about_local_z = 1.2e-5
        expected_reaction = actual_intensity * length / 2.0
        expected_midspan_moment = actual_intensity * length**2 / 8.0
        expected_midspan_deflection = (
            -5.0 * actual_intensity * length**4
            / (384.0 * elastic_modulus * inertia_about_local_z)
        )

        nodes = {node["nodeId"]: node for node in result["nodes"]}
        left = nodes["n0"]
        middle = nodes["nm"]
        right = nodes["n1"]
        self.assertAlmostEqual(
            middle["displacementsMAndRad"][1],
            expected_midspan_deflection,
            delta=abs(expected_midspan_deflection) * 1e-6,
        )
        self.assertAlmostEqual(left["reactionsNAndNm"][1], expected_reaction, delta=1e-5)
        self.assertAlmostEqual(right["reactionsNAndNm"][1], expected_reaction, delta=1e-5)
        self.assertAlmostEqual(left["displacementsMAndRad"][1], 0.0, delta=1e-10)
        self.assertAlmostEqual(right["displacementsMAndRad"][1], 0.0, delta=1e-10)
        self.assertAlmostEqual(middle["displacementsMAndRad"][5], 0.0, delta=1e-8)

        members = {member["memberId"]: member for member in result["members"]}
        self.assertAlmostEqual(members["beam-left"]["localEndActionsNAndNm"][5], 0.0, delta=1e-5)
        self.assertAlmostEqual(members["beam-right"]["localEndActionsNAndNm"][11], 0.0, delta=1e-5)

        self.assertAlmostEqual(
            left["reactionsNAndNm"][1] + right["reactionsNAndNm"][1],
            actual_intensity * length,
            delta=1e-5,
        )
        self.assertAlmostEqual(
            right["reactionsNAndNm"][1] * length
            - actual_intensity * length * (length / 2.0),
            0.0,
            delta=1e-4,
        )
        reconstructed_midspan_moment = (
            left["reactionsNAndNm"][1] * (length / 2.0)
            - actual_intensity * (length / 2.0) ** 2 / 2.0
        )
        self.assertAlmostEqual(
            reconstructed_midspan_moment,
            expected_midspan_moment,
            delta=1e-4,
        )

    def test_real_pynite_simply_supported_beam_midspan_point_load_matches_closed_form(self):
        try:
            from Pynite import FEModel3D  # noqa: F401
        except ImportError:
            self.skipTest("Pinned PyNite source/runtime is not installed in this test environment")

        data = plan_fixture()
        length = 4.0
        segment_length = length / 2.0
        data["nodes"] = [
            {"name": "n0", "xM": 0.0, "yM": 0.0, "zM": 0.0},
            {"name": "nm", "xM": segment_length, "yM": 0.0, "zM": 0.0},
            {"name": "n1", "xM": length, "yM": 0.0, "zM": 0.0},
        ]

        template = data["members"][0]

        def segment(name, start_node, end_node):
            member = dict(template)
            member.update({
                "name": name,
                "iNode": start_node,
                "jNode": end_node,
                "lengthM": segment_length,
                "startConnection": {
                    **template["startConnection"],
                    "id": name + "-start",
                },
                "endConnection": {
                    **template["endConnection"],
                    "id": name + "-end",
                },
            })
            return member

        data["members"] = [
            segment("beam-left", "n0", "nm"),
            segment("beam-right", "nm", "n1"),
        ]
        # Pin/roller translations create a simply supported in-plane beam.
        # RX is restrained only at the left support to remove the free
        # rigid-body torsion mode; both support RZ rotations remain released.
        data["supports"] = [
            {
                "supportId": "pin-left",
                "sourceKind": "custom",
                "nodeName": "n0",
                "restraintMask": [True, True, True, True, False, False],
            },
            {
                "supportId": "roller-right",
                "sourceKind": "custom",
                "nodeName": "n1",
                "restraintMask": [False, True, True, False, False, False],
            },
        ]
        data["releases"] = [
            {"memberName": member["name"], "flags": [False] * 12}
            for member in data["members"]
        ]
        authored_load = -2000.0 / 1.5
        data["loads"] = [{
            "kind": "node-load",
            "sourceLoadId": "simply-supported-midspan-point-load",
            "sourceLoadCaseId": "LC1",
            "nodeName": "nm",
            "direction": "FY",
            "magnitude": authored_load,
            "caseName": "LC1",
        }]

        result = execute_plan(data)
        design_load = abs(authored_load) * 1.5
        elastic_modulus = 200e9
        inertia_about_local_z = 1.2e-5
        expected_reaction = design_load / 2.0
        expected_midspan_moment = design_load * length / 4.0
        expected_midspan_deflection = (
            -design_load * length**3
            / (48.0 * elastic_modulus * inertia_about_local_z)
        )

        nodes = {node["nodeId"]: node for node in result["nodes"]}
        left = nodes["n0"]
        middle = nodes["nm"]
        right = nodes["n1"]
        self.assertAlmostEqual(
            middle["displacementsMAndRad"][1],
            expected_midspan_deflection,
            delta=abs(expected_midspan_deflection) * 1e-6,
        )
        self.assertAlmostEqual(middle["displacementsMAndRad"][5], 0.0, delta=1e-8)
        self.assertAlmostEqual(left["reactionsNAndNm"][1], expected_reaction, delta=1e-5)
        self.assertAlmostEqual(right["reactionsNAndNm"][1], expected_reaction, delta=1e-5)
        self.assertAlmostEqual(left["displacementsMAndRad"][1], 0.0, delta=1e-10)
        self.assertAlmostEqual(right["displacementsMAndRad"][1], 0.0, delta=1e-10)

        members = {member["memberId"]: member for member in result["members"]}
        self.assertAlmostEqual(members["beam-left"]["localEndActionsNAndNm"][5], 0.0, delta=1e-5)
        self.assertAlmostEqual(members["beam-right"]["localEndActionsNAndNm"][11], 0.0, delta=1e-5)
        self.assertAlmostEqual(
            abs(members["beam-left"]["localEndActionsNAndNm"][11]),
            expected_midspan_moment,
            delta=1e-4,
        )
        self.assertAlmostEqual(
            abs(members["beam-right"]["localEndActionsNAndNm"][5]),
            expected_midspan_moment,
            delta=1e-4,
        )

        self.assertAlmostEqual(
            left["reactionsNAndNm"][1] + right["reactionsNAndNm"][1],
            design_load,
            delta=1e-5,
        )
        self.assertAlmostEqual(
            right["reactionsNAndNm"][1] * length - design_load * (length / 2.0),
            0.0,
            delta=1e-4,
        )
        self.assertAlmostEqual(
            left["reactionsNAndNm"][1] * (length / 2.0),
            expected_midspan_moment,
            delta=1e-4,
        )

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

    def test_real_pynite_spatial_cantilever_matches_both_bending_axes_and_torsion(self):
        try:
            from Pynite import FEModel3D  # noqa: F401
        except ImportError:
            self.skipTest("Pinned PyNite source/runtime is not installed in this test environment")
        data = plan_fixture()
        data["loads"] = [
            {"kind": "node-load", "sourceLoadId": "tip-y", "sourceLoadCaseId": "LC1",
             "nodeName": "n1", "direction": "FY", "magnitude": -1000.0, "caseName": "LC1"},
            {"kind": "node-load", "sourceLoadId": "tip-z", "sourceLoadCaseId": "LC1",
             "nodeName": "n1", "direction": "FZ", "magnitude": -1000.0, "caseName": "LC1"},
            {"kind": "node-load", "sourceLoadId": "tip-torque", "sourceLoadCaseId": "LC1",
             "nodeName": "n1", "direction": "MX", "magnitude": 1000.0, "caseName": "LC1"},
        ]
        result = execute_plan(data)
        tip = next(node for node in result["nodes"] if node["nodeId"] == "n1")
        root = next(node for node in result["nodes"] if node["nodeId"] == "n0")
        length = 4.0
        applied = 1500.0
        expected_y = -(applied * length**3) / (3.0 * 200e9 * 1.2e-5)
        expected_z = -(applied * length**3) / (3.0 * 200e9 * 8e-6)
        expected_rx = applied * length / (76.92307692307692e9 * 2e-5)
        self.assertAlmostEqual(tip["displacementsMAndRad"][1], expected_y, delta=abs(expected_y) * 1e-6)
        self.assertAlmostEqual(tip["displacementsMAndRad"][2], expected_z, delta=abs(expected_z) * 1e-6)
        self.assertAlmostEqual(tip["displacementsMAndRad"][3], expected_rx, delta=expected_rx * 1e-6)
        self.assertAlmostEqual(root["reactionsNAndNm"][1], applied, delta=1e-5)
        self.assertAlmostEqual(root["reactionsNAndNm"][2], applied, delta=1e-5)
        self.assertAlmostEqual(root["reactionsNAndNm"][3], -applied, delta=1e-5)
        self.assertAlmostEqual(root["reactionsNAndNm"][4], -applied * length, delta=1e-4)
        self.assertAlmostEqual(root["reactionsNAndNm"][5], applied * length, delta=1e-4)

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
        data["members"][0]["endConnection"]["explicitReleases"]["ry"] = True
        data["releases"][0]["flags"][10] = True
        validate_plan(data)

        data["releases"][0]["flags"][9:12] = [True, True, True]
        with self.assertRaises(WorkerError) as caught:
            validate_plan(data)
        self.assertEqual(caught.exception.code, "RELEASE_PROVENANCE_MISMATCH")

    def test_rejects_pinned_connection_without_explicit_rotational_release(self):
        data = plan_fixture()
        data["members"][0]["endConnection"]["type"] = "pinned"
        with self.assertRaises(WorkerError) as caught:
            validate_plan(data)
        self.assertEqual(caught.exception.code, "PINNED_RELEASES_REQUIRED")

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


def _planar_frame_reference(plan):
    """Independent 2D Euler-Bernoulli frame oracle; DOFs are global ux, uy, rz."""
    import numpy as np

    nodes = {node["name"]: node for node in plan["nodes"]}
    node_names = list(nodes)
    dof_index = {name: index * 3 for index, name in enumerate(node_names)}
    size = len(node_names) * 3
    stiffness = np.zeros((size, size), dtype=float)
    force = np.zeros(size, dtype=float)
    restrained = set()

    for support in plan["supports"]:
        offset = dof_index[support["nodeName"]]
        for dof, fixed in zip((0, 1, 2), (support["restraintMask"][0],
                                          support["restraintMask"][1],
                                          support["restraintMask"][5])):
            if fixed:
                restrained.add(offset + dof)

    factor = plan["loadCombination"]["factors"]
    for load in plan["loads"]:
        if load["kind"] != "node-load":
            raise AssertionError("Reference fixture intentionally contains nodal loads only")
        component = {"FX": 0, "FY": 1, "MZ": 2}[load["direction"]]
        force[dof_index[load["nodeName"]] + component] += load["magnitude"] * factor[load["caseName"]]

    for member in plan["members"]:
        start, end = nodes[member["iNode"]], nodes[member["jNode"]]
        dx, dy = end["xM"] - start["xM"], end["yM"] - start["yM"]
        length = math.hypot(dx, dy)
        c, s = dx / length, dy / length
        material = next(item for item in plan["materials"] if item["name"] == member["materialName"])
        section = next(item for item in plan["sections"] if item["name"] == member["sectionName"])
        ea, ei = material["elasticModulusPa"] * section["areaM2"], material["elasticModulusPa"] * section["inertiaZM4"]
        l2, l3 = length * length, length * length * length
        local = np.array([
            [ea / length, 0, 0, -ea / length, 0, 0],
            [0, 12 * ei / l3, 6 * ei / l2, 0, -12 * ei / l3, 6 * ei / l2],
            [0, 6 * ei / l2, 4 * ei / length, 0, -6 * ei / l2, 2 * ei / length],
            [-ea / length, 0, 0, ea / length, 0, 0],
            [0, -12 * ei / l3, -6 * ei / l2, 0, 12 * ei / l3, -6 * ei / l2],
            [0, 6 * ei / l2, 2 * ei / length, 0, -6 * ei / l2, 4 * ei / length],
        ], dtype=float)
        transform = np.zeros((6, 6), dtype=float)
        for offset in (0, 3):
            transform[offset:offset + 3, offset:offset + 3] = [
                [c, s, 0], [-s, c, 0], [0, 0, 1]
            ]
        global_element = transform.T @ local @ transform
        indices = [dof_index[member["iNode"]] + i for i in range(3)] + [
            dof_index[member["jNode"]] + i for i in range(3)
        ]
        for row, global_row in enumerate(indices):
            for column, global_column in enumerate(indices):
                stiffness[global_row, global_column] += global_element[row, column]

    free = [index for index in range(size) if index not in restrained]
    displacement = np.zeros(size, dtype=float)
    displacement[free] = np.linalg.solve(stiffness[np.ix_(free, free)], force[free])
    reaction = stiffness @ displacement - force
    return {
        name: displacement[offset:offset + 3]
        for name, offset in dof_index.items()
    }, {
        name: reaction[offset:offset + 3]
        for name, offset in dof_index.items()
    }


def _portal_frame_plan(storeys=1, partial_release=False, lateral_load=0.0):
    data = plan_fixture()
    data["sections"][0]["inertiaYM4"] = data["sections"][0]["inertiaZM4"]
    data["nodes"] = []
    for level in range(storeys + 1):
        for side, x in (("L", 0.0), ("R", 4.0)):
            data["nodes"].append({"name": f"{side}{level}", "xM": x, "yM": 3.0 * level, "zM": 0.0})
    data["members"] = []
    for level in range(storeys):
        for side in ("L", "R"):
            data["members"].append({
                "name": f"column-{side}-{level + 1}", "iNode": f"{side}{level}",
                "jNode": f"{side}{level + 1}", "materialName": "steel", "sectionName": "section",
                "lengthM": 3.0, "rotationDegrees": 90.0, "sourceKind": "column",
                "sourceLocalAxisRollRad": 0.0,
                "startConnection": {"id": f"{side}{level}-start", "type": "rigid",
                                    "explicitReleases": {"rx": False, "ry": False, "rz": False}},
                "endConnection": {"id": f"{side}{level + 1}-end", "type": "rigid",
                                  "explicitReleases": {"rx": False, "ry": False, "rz": False}},
            })
        data["members"].append({
            "name": f"beam-{level + 1}", "iNode": f"L{level + 1}", "jNode": f"R{level + 1}",
            "materialName": "steel", "sectionName": "section", "lengthM": 4.0,
            "rotationDegrees": 0.0, "sourceKind": "beam", "sourceLocalAxisRollRad": 0.0,
            "startConnection": {"id": f"beam-{level + 1}-start", "type": "rigid",
                                "explicitReleases": {"rx": False, "ry": False, "rz": False}},
            "endConnection": {"id": f"beam-{level + 1}-end", "type": "rigid",
                              "explicitReleases": {"rx": False, "ry": False, "rz": False}},
        })
    data["supports"] = [
        {"supportId": "base-left", "sourceKind": "fixed", "nodeName": "L0",
         "restraintMask": [True] * 6},
        {"supportId": "base-right", "sourceKind": "fixed", "nodeName": "R0",
         "restraintMask": [True] * 6},
    ]
    data["releases"] = [{"memberName": member["name"], "flags": [False] * 12}
                        for member in data["members"]]
    if partial_release:
        beam = next(member for member in data["members"] if member["name"] == "beam-1")
        beam["endConnection"]["explicitReleases"]["rz"] = True
        release = next(item for item in data["releases"] if item["memberName"] == "beam-1")
        release["flags"][11] = True
    data["loads"] = [{
        "kind": "node-load", "sourceLoadId": "frame-vertical-load", "sourceLoadCaseId": "LC1",
        "nodeName": f"R{storeys}", "direction": "FY", "magnitude": -10000.0, "caseName": "LC1",
    }]
    if lateral_load:
        data["loads"].append({
            "kind": "node-load", "sourceLoadId": "frame-lateral-load", "sourceLoadCaseId": "LC1",
            "nodeName": f"R{storeys}", "direction": "FX", "magnitude": lateral_load, "caseName": "LC1",
        })
    return data


class FrameValidationTests(unittest.TestCase):
    def _require_pynite(self):
        try:
            from Pynite import FEModel3D  # noqa: F401
        except ImportError:
            self.skipTest("Pinned PyNite source/runtime is not installed in this test environment")

    def _assert_planar_results_match_reference(self, plan, result, relative_tolerance=2e-3):
        reference_displacements, reference_reactions = _planar_frame_reference(plan)
        actual_nodes = {node["nodeId"]: node for node in result["nodes"]}
        for node_name, expected in reference_displacements.items():
            actual = actual_nodes[node_name]["displacementsMAndRad"]
            for actual_component, expected_component in zip((actual[0], actual[1], actual[5]), expected):
                self.assertAlmostEqual(actual_component, expected_component,
                                       delta=max(1e-12, abs(expected_component) * relative_tolerance))
        for support in plan["supports"]:
            actual = actual_nodes[support["nodeName"]]["reactionsNAndNm"]
            expected = reference_reactions[support["nodeName"]]
            for actual_component, expected_component in zip((actual[0], actual[1], actual[5]), expected):
                self.assertAlmostEqual(actual_component, expected_component,
                                       delta=max(1e-5, abs(expected_component) * relative_tolerance))

    def test_real_pynite_one_bay_portal_frame_matches_independent_2d_stiffness_reference(self):
        self._require_pynite()
        plan = _portal_frame_plan()
        result = execute_plan(plan)
        self._assert_planar_results_match_reference(plan, result)
        self.assertEqual(len(result["members"]), 3)
        self.assertGreater(abs(next(node for node in result["nodes"] if node["nodeId"] == "R1")
                               ["displacementsMAndRad"][1]), 0.0)
        # With nodal-only loading, each member's recovered local end forces
        # must balance; the torsional end moments must also be self-equilibrated.
        plan_members = {member["name"]: member for member in plan["members"]}
        for member in result["members"]:
            actions = member["localEndActionsNAndNm"]
            source = plan_members[member["memberId"]]
            length = source["lengthM"]
            for start_index, end_index in ((0, 6), (1, 7), (2, 8), (3, 9)):
                self.assertAlmostEqual(actions[start_index] + actions[end_index], 0.0, delta=1e-4)
            # Sum moments about the member start, including the end-force
            # lever arm r x F_j in the local coordinate system.
            self.assertAlmostEqual(actions[4] + actions[10] - length * actions[8], 0.0, delta=1e-4)
            self.assertAlmostEqual(actions[5] + actions[11] + length * actions[7], 0.0, delta=1e-4)

    def test_real_pynite_two_storey_frame_matches_independent_2d_stiffness_reference(self):
        self._require_pynite()
        plan = _portal_frame_plan(storeys=2, lateral_load=5000.0)
        result = execute_plan(plan)
        self._assert_planar_results_match_reference(plan, result, relative_tolerance=3e-3)
        self.assertEqual(len(result["members"]), 6)
        self.assertGreater(abs(next(node for node in result["nodes"] if node["nodeId"] == "R2")
                               ["displacementsMAndRad"][0]), 0.0)

    def test_real_pynite_partial_beam_end_release_has_zero_released_end_moment(self):
        self._require_pynite()
        plan = _portal_frame_plan(partial_release=True)
        result = execute_plan(plan)
        beam = next(member for member in result["members"] if member["memberId"] == "beam-1")
        self.assertAlmostEqual(beam["localEndActionsNAndNm"][11], 0.0, delta=1e-5)
        self.assertTrue(all(math.isfinite(value) for value in beam["localEndActionsNAndNm"]))
        self.assertEqual(len(beam["localEndActionsNAndNm"]), 12)

    def test_real_pynite_unrestrained_frame_fails_closed_on_instability(self):
        self._require_pynite()
        plan = _portal_frame_plan()
        plan["supports"] = []
        response = handle_request({"protocolVersion": 1, "plan": plan})
        self.assertIn(response.get("error", {}).get("code"),
                      ("SOLVER_EXECUTION_FAILED", "INVALID_SOLVER_RESULT"))
        self.assertNotIn("result", response)


    def test_real_pynite_portal_frame_with_pinned_bases_and_released_beam_is_rejected_as_a_mechanism(self):
        self._require_pynite()
        plan = _portal_frame_plan(lateral_load=5000.0)
        for support in plan["supports"]:
            support["restraintMask"] = [True, True, True, False, False, False]
        beam = next(member for member in plan["members"] if member["name"] == "beam-1")
        beam["startConnection"]["explicitReleases"]["rz"] = True
        beam["endConnection"]["explicitReleases"]["rz"] = True
        release = next(item for item in plan["releases"] if item["memberName"] == "beam-1")
        release["flags"][5] = True
        release["flags"][11] = True
        response = handle_request({"protocolVersion": 1, "plan": plan})
        self.assertIn(response.get("error", {}).get("code"),
                      ("SOLVER_EXECUTION_FAILED", "INVALID_SOLVER_RESULT"))
        self.assertNotIn("result", response)

    def test_real_pynite_three_dimensional_skew_member_axial_response_matches_closed_form(self):
        self._require_pynite()
        plan = plan_fixture()
        plan["nodes"] = [
            {"name": "base", "xM": 0.0, "yM": 0.0, "zM": 0.0},
            {"name": "tip", "xM": 2.0, "yM": 3.0, "zM": 6.0},
        ]
        length = 7.0
        direction = (2.0 / 7.0, 3.0 / 7.0, 6.0 / 7.0)
        member = plan["members"][0]
        member.update({
            "name": "spatial-skew-member", "iNode": "base", "jNode": "tip",
            "lengthM": length,
            "rotationDegrees": _py_nite_rotation_degrees(plan["nodes"][0], plan["nodes"][1], 0.0),
        })
        plan["supports"] = [{
            "supportId": "spatial-fixed-base", "sourceKind": "fixed",
            "nodeName": "base", "restraintMask": [True] * 6,
        }]
        plan["releases"] = [{"memberName": member["name"], "flags": [False] * 12}]
        axial_load = 1500.0
        plan["loads"] = [
            {"kind": "node-load", "sourceLoadId": "spatial-x", "sourceLoadCaseId": "LC1",
             "nodeName": "tip", "direction": "FX", "magnitude": 1000.0 * direction[0], "caseName": "LC1"},
            {"kind": "node-load", "sourceLoadId": "spatial-y", "sourceLoadCaseId": "LC1",
             "nodeName": "tip", "direction": "FY", "magnitude": 1000.0 * direction[1], "caseName": "LC1"},
            {"kind": "node-load", "sourceLoadId": "spatial-z", "sourceLoadCaseId": "LC1",
             "nodeName": "tip", "direction": "FZ", "magnitude": 1000.0 * direction[2], "caseName": "LC1"},
        ]
        result = execute_plan(plan)
        tip = next(node for node in result["nodes"] if node["nodeId"] == "tip")
        root = next(node for node in result["nodes"] if node["nodeId"] == "base")
        extension = axial_load * length / (200e9 * 0.01)
        for index, component in enumerate(direction):
            self.assertAlmostEqual(tip["displacementsMAndRad"][index], extension * component,
                                   delta=extension * 1e-6)
            self.assertAlmostEqual(root["reactionsNAndNm"][index], -axial_load * component, delta=1e-5)
        projected_displacement = sum(tip["displacementsMAndRad"][i] * direction[i] for i in range(3))
        self.assertAlmostEqual(projected_displacement, extension, delta=extension * 1e-6)

    def test_real_pynite_portal_frame_release_permutations_have_zero_released_end_moments(self):
        self._require_pynite()
        cases = (
            ("start-rz", (5,), ()),
            ("end-rz", (), (11,)),
            ("both-rz", (5,), (11,)),
        )
        for label, start_indices, end_indices in cases:
            with self.subTest(release_case=label):
                plan = _portal_frame_plan()
                beam = next(member for member in plan["members"] if member["name"] == "beam-1")
                release = next(item for item in plan["releases"] if item["memberName"] == "beam-1")
                for index in start_indices:
                    beam["startConnection"]["explicitReleases"]["rz"] = True
                    release["flags"][index] = True
                for index in end_indices:
                    beam["endConnection"]["explicitReleases"]["rz"] = True
                    release["flags"][index] = True
                result = execute_plan(plan)
                actual = next(member for member in result["members"] if member["memberId"] == "beam-1")
                actions = actual["localEndActionsNAndNm"]
                for index in start_indices + end_indices:
                    self.assertAlmostEqual(actions[index], 0.0, delta=1e-5)
                self.assertTrue(all(math.isfinite(value) for value in actions))

    def test_real_pynite_uniform_load_mesh_refinement_is_consistent_with_closed_form_tip_deflection(self):
        self._require_pynite()
        length, intensity = 4.0, -1000.0
        expected = 1.5 * intensity * length**4 / (8.0 * 200e9 * 1.2e-5)
        errors = []
        for element_count in (1, 2, 4, 8):
            with self.subTest(element_count=element_count):
                plan = plan_fixture()
                plan["nodes"] = [
                    {"name": f"n{index}", "xM": length * index / element_count,
                     "yM": 0.0, "zM": 0.0}
                    for index in range(element_count + 1)
                ]
                template = plan["members"][0]
                plan["members"] = []
                plan["releases"] = []
                plan["loads"] = []
                segment = length / element_count
                for index in range(element_count):
                    member_name = f"beam-{index}"
                    member = dict(template)
                    member.update({
                        "name": member_name, "iNode": f"n{index}", "jNode": f"n{index + 1}",
                        "lengthM": segment, "rotationDegrees": 0.0,
                        "startConnection": {"id": f"{member_name}-start", "type": "rigid",
                                            "explicitReleases": {"rx": False, "ry": False, "rz": False}},
                        "endConnection": {"id": f"{member_name}-end", "type": "rigid",
                                          "explicitReleases": {"rx": False, "ry": False, "rz": False}},
                    })
                    plan["members"].append(member)
                    plan["releases"].append({"memberName": member_name, "flags": [False] * 12})
                    plan["loads"].append({
                        "kind": "member-distributed-load", "sourceLoadId": f"uniform-{index}",
                        "sourceLoadCaseId": "LC1", "memberName": member_name, "direction": "FY",
                        "startIntensityNPerM": intensity, "endIntensityNPerM": intensity,
                        "startDistanceM": 0.0, "endDistanceM": segment, "caseName": "LC1",
                    })
                plan["supports"] = [{
                    "supportId": "fixed-root", "sourceKind": "fixed", "nodeName": "n0",
                    "restraintMask": [True] * 6,
                }]
                result = execute_plan(plan)
                tip = next(node for node in result["nodes"] if node["nodeId"] == f"n{element_count}")
                measured = tip["displacementsMAndRad"][1]
                error = abs(measured - expected) / abs(expected)
                errors.append(error)
                self.assertLess(error, 2e-5)
        self.assertTrue(all(later <= earlier + 1e-10 for earlier, later in zip(errors, errors[1:])),
                        f"Mesh refinement should not worsen analytical error: {errors}")


    def test_real_pynite_full_span_triangular_load_matches_closed_form_cantilever(self):
        self._require_pynite()
        data = plan_fixture()
        # The 1.5 combination factor scales the LC1 endpoint intensity:
        # -1000 N/m * 1.5 = -1500 N/m at the free j-end.
        # The load is zero at the fixed i-end and varies linearly over 4 m.
        data["loads"] = [{
            "kind": "member-distributed-load", "sourceLoadId": "full-span-triangular-load",
            "sourceLoadCaseId": "LC1", "memberName": "beam", "direction": "FY",
            "startIntensityNPerM": 0.0, "endIntensityNPerM": -1000.0,
            "startDistanceM": 0.0, "endDistanceM": 4.0, "caseName": "LC1",
        }]
        result = execute_plan(data)
        tip = next(node for node in result["nodes"] if node["nodeId"] == "n1")
        root = next(node for node in result["nodes"] if node["nodeId"] == "n0")
        length, end_intensity = 4.0, -1500.0
        ei = 200e9 * 1.2e-5

        # q(x)=q_L*x/L: W=q_L*L/2; M_root=q_L*L^2/3;
        # theta_tip=q_L*L^3/(8EI); v_tip=11*q_L*L^4/(120EI).
        expected_reaction = -end_intensity * length / 2.0
        expected_root_moment = -end_intensity * length**2 / 3.0
        expected_rotation = end_intensity * length**3 / (8.0 * ei)
        expected_deflection = 11.0 * end_intensity * length**4 / (120.0 * ei)

        self.assertAlmostEqual(tip["displacementsMAndRad"][1], expected_deflection,
                               delta=abs(expected_deflection) * 1e-6)
        self.assertAlmostEqual(tip["displacementsMAndRad"][5], expected_rotation,
                               delta=abs(expected_rotation) * 1e-6)
        self.assertAlmostEqual(root["reactionsNAndNm"][1], expected_reaction, delta=1e-5)
        self.assertAlmostEqual(root["reactionsNAndNm"][5], expected_root_moment, delta=1e-4)
        self.assertAlmostEqual(root["reactionsNAndNm"][1] + end_intensity * length / 2.0,
                               0.0, delta=1e-5)
        self.assertAlmostEqual(root["reactionsNAndNm"][5] + end_intensity * length**2 / 3.0,
                               0.0, delta=1e-4)


    def test_worker_rejects_member_local_direction_outside_global_load_contract(self):
        self._require_pynite()
        plan = plan_fixture()
        plan["loads"] = [{
            "kind": "member-distributed-load", "sourceLoadId": "local-direction-out-of-contract",
            "sourceLoadCaseId": "LC1", "memberName": "beam", "direction": "Fy",
            "startIntensityNPerM": 0.0, "endIntensityNPerM": -1000.0 / 1.5,
            "startDistanceM": 0.0, "endDistanceM": 4.0, "caseName": "LC1",
        }]
        with self.assertRaises(WorkerError) as raised:
            validate_plan(plan)
        self.assertEqual(raised.exception.code, "INVALID_MEMBER_DIST_LOAD")



class DirectPyNiteLoadAxisTests(unittest.TestCase):
    def _solve(self, direction):
        try:
            from Pynite import FEModel3D
        except ImportError:
            self.skipTest("Pinned PyNite source/runtime is not installed in this test environment")
        model = FEModel3D()
        model.add_node("i", 0.0, 0.0, 0.0)
        model.add_node("j", 4.0, 0.0, 0.0)
        model.add_material("steel", 200e9, 76.92307692307692e9, 0.3, 76982.2025, 250e6)
        model.add_section("section", 0.01, 8e-6, 1.2e-5, 2e-5)
        model.add_member("beam", "i", "j", "steel", "section", rotation=0.0)
        model.def_support("i", True, True, True, True, True, True)
        model.add_member_dist_load("beam", direction, 0.0, -1500.0, 0.0, 4.0, "LC1")
        model.add_load_combo("ULS", {"LC1": 1.0})
        model.analyze_linear(log=False, check_stability=True, check_statics=True, sparse=True)
        node = model.nodes["j"]
        member = model.members["beam"]
        return {
            "displacements": [float(getattr(node, name)["ULS"]) for name in ("DX", "DY", "DZ", "RX", "RY", "RZ")],
            "local_actions": [float(value) for value in np.asarray(member.f("ULS"), dtype=float).reshape(-1)],
            "global_actions": [float(value) for value in np.asarray(member.F("ULS"), dtype=float).reshape(-1)],
        }

    def test_direct_pynite_global_and_local_y_triangular_loads_are_component_equivalent(self):
        # Bypass only SHS protocol validation; both models use the pinned FEModel3D API.
        global_result = self._solve("FY")
        local_result = self._solve("Fy")
        for key in ("displacements", "local_actions", "global_actions"):
            self.assertEqual(len(global_result[key]), len(local_result[key]))
            for global_value, local_value in zip(global_result[key], local_result[key]):
                self.assertAlmostEqual(global_value, local_value,
                                       delta=max(1e-10, abs(global_value) * 1e-8),
                                       msg=f"{key} differs for global FY and local Fy")


    def test_member_distributed_load_is_authored_once_and_combination_factor_is_applied_by_solver(self):
        data = plan_fixture()
        data["loads"] = [{
            "kind": "member-distributed-load",
            "sourceLoadId": "combination-scaling-contract",
            "sourceLoadCaseId": "LC1",
            "memberName": "beam",
            "direction": "FY",
            "startIntensityNPerM": -1000.0,
            "endIntensityNPerM": -1500.0,
            "startDistanceM": 0.0,
            "endDistanceM": 4.0,
            "caseName": "LC1",
        }]
        model = FakeModel()
        execute_plan(data, lambda: model)

        distributed = next(call for call in model.calls if call[0] == "add_member_dist_load")
        combination = next(call for call in model.calls if call[0] == "add_load_combo")
        self.assertEqual(distributed[1], ("beam", "FY", -1000.0, -1500.0, 0.0, 4.0, "LC1"))
        self.assertEqual(combination[1], (ANALYSIS_COMBINATION, {"LC1": 1.5}))
        # The adapter forwards characteristic load-case intensities unchanged;
        # it must not pre-scale them and then apply the same combination factor again.

if __name__ == "__main__":
    unittest.main()
