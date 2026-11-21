#!/usr/bin/env python3
"""Validate IFC4 schema and compare product geometry through an IfcOpenShell round trip.

Geometry comparison is deliberately based on per-product world-coordinate bounds,
not triangle ordering, because serializers may legally reorder tessellation indices.
This is an interchange regression check, not proof of design correctness.
"""
from __future__ import annotations

import argparse
import json
import sys
import tempfile
from collections import Counter
from pathlib import Path

try:
    import ifcopenshell
    import ifcopenshell.geom
    import ifcopenshell.validate
except ImportError as exc:
    raise SystemExit("Install scripts/ifc/requirements.txt before validating IFC files") from exc


def geometry_signature(model) -> dict[str, list[float]]:
    settings = ifcopenshell.geom.settings()
    settings.set(settings.USE_WORLD_COORDS, True)
    iterator = ifcopenshell.geom.iterator(settings, model, 1)
    signature: dict[str, list[float]] = {}
    if iterator.initialize():
        while True:
            shape = iterator.get()
            product = model.by_id(shape.id)
            global_id = getattr(product, "GlobalId", None)
            vertices = list(shape.geometry.verts)
            if global_id and vertices and len(vertices) % 3 == 0:
                xyz = list(zip(vertices[0::3], vertices[1::3], vertices[2::3]))
                bounds = [
                    min(p[0] for p in xyz), min(p[1] for p in xyz), min(p[2] for p in xyz),
                    max(p[0] for p in xyz), max(p[1] for p in xyz), max(p[2] for p in xyz),
                ]
                signature[global_id] = [round(value, 6) for value in bounds]
            if not iterator.next():
                break
    return signature


def compare_geometry(reference: dict[str, list[float]], candidate: dict[str, list[float]], tolerance_m: float = 1e-4) -> dict:
    reference_ids, candidate_ids = set(reference), set(candidate)
    common = sorted(reference_ids & candidate_ids)
    differences = []
    max_delta = 0.0
    for global_id in common:
        deltas = [abs(a - b) for a, b in zip(reference[global_id], candidate[global_id])]
        delta = max(deltas, default=0.0)
        max_delta = max(max_delta, delta)
        if delta > tolerance_m:
            differences.append({"globalId": global_id, "maxAbsoluteDeltaM": delta,
                                "referenceBoundsM": reference[global_id], "candidateBoundsM": candidate[global_id]})
    return {
        "matchedProductCount": len(common),
        "missingFromCandidate": sorted(reference_ids - candidate_ids),
        "unexpectedInCandidate": sorted(candidate_ids - reference_ids),
        "maxAbsoluteBoundsDeltaM": max_delta,
        "toleranceM": tolerance_m,
        "differences": differences,
        "passed": bool(reference) and bool(candidate) and reference_ids == candidate_ids and not differences,
    }


def snapshot(model) -> dict:
    products = model.by_type("IfcProduct")
    roots = [entity for entity in model.by_type("IfcRoot") if getattr(entity, "GlobalId", None)]
    return {
        "schema": model.schema,
        "entityCount": len(list(model)),
        "globalIds": sorted(entity.GlobalId for entity in roots),
        "productClassCounts": dict(sorted(Counter(entity.is_a() for entity in products).items())),
        "geometryBoundsByGlobalId": geometry_signature(model),
    }


def validate(path: Path, express_rules: bool) -> dict:
    model = ifcopenshell.open(str(path))
    basic = ifcopenshell.validate.json_logger()
    ifcopenshell.validate.validate(model, basic)
    errors = [entry for entry in basic.statements if str(entry.get("level", "")).upper() == "ERROR"]
    express_errors: list[dict] = []
    if express_rules and not errors:
        express = ifcopenshell.validate.json_logger()
        ifcopenshell.validate.validate(model, express, express_rules=True)
        express_errors = [entry for entry in express.statements if str(entry.get("level", "")).upper() == "ERROR"]

    before = snapshot(model)
    with tempfile.TemporaryDirectory(prefix="shs-ifc-roundtrip-") as directory:
        roundtrip_path = Path(directory) / "roundtrip.ifc"
        model.write(str(roundtrip_path))
        reopened = ifcopenshell.open(str(roundtrip_path))
        after = snapshot(reopened)

    identity_ok = (
        before["schema"] == after["schema"]
        and before["globalIds"] == after["globalIds"]
        and before["productClassCounts"] == after["productClassCounts"]
    )
    geometry_before = before["geometryBoundsByGlobalId"]
    geometry_after = after["geometryBoundsByGlobalId"]
    geometry_comparison = compare_geometry(geometry_before, geometry_after)
    geometry_ok = geometry_comparison["passed"]
    return {
        "schema": model.schema,
        "basicValidationErrors": errors,
        "expressValidationErrors": express_errors,
        "roundtrip": {
            "before": before,
            "after": after,
            "identityAndSemanticsPassed": identity_ok,
            "geometryProductCountBefore": len(geometry_before),
            "geometryProductCountAfter": len(geometry_after),
            "geometryBoundsPassed": geometry_ok,
            "geometryComparison": geometry_comparison,
            "passed": identity_ok and geometry_ok,
        },
        "passed": model.schema == "IFC4" and not errors and not express_errors and identity_ok and geometry_ok,
    }


def main() -> int:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("ifc_file", type=Path)
    parser.add_argument("--express-rules", action="store_true", help="Also evaluate EXPRESS WHERE rules; this may be much slower.")
    args = parser.parse_args()
    if not args.ifc_file.is_file():
        parser.error(f"IFC input does not exist: {args.ifc_file}")
    result = validate(args.ifc_file, args.express_rules)
    print(json.dumps(result, indent=2, ensure_ascii=False))
    return 0 if result["passed"] else 1


if __name__ == "__main__":
    sys.exit(main())
