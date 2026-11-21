#!/usr/bin/env python3
"""Compare two IFC files by GlobalId, semantic class and world-coordinate geometry.

This is intended for independent reference-model regression and exporter/importer
comparisons. It deliberately compares geometric bounds and extents rather than
triangle ordering, which may change during valid tessellation/serialization.
"""
from __future__ import annotations

import argparse
import json
import sys
from collections import Counter
from pathlib import Path

try:
    import ifcopenshell
    import ifcopenshell.geom
except ImportError as exc:
    raise SystemExit("Install scripts/ifc/requirements.txt before comparing IFC files") from exc


def signature(path: Path) -> dict[str, dict]:
    model = ifcopenshell.open(str(path))
    settings = ifcopenshell.geom.settings()
    settings.set(settings.USE_WORLD_COORDS, True)
    iterator = ifcopenshell.geom.iterator(settings, model, 1)
    products: dict[str, dict] = {}
    if iterator.initialize():
        while True:
            shape = iterator.get()
            entity = model.by_id(shape.id)
            guid = getattr(entity, "GlobalId", None)
            vertices = list(shape.geometry.verts)
            if guid and vertices and len(vertices) % 3 == 0:
                points = list(zip(vertices[0::3], vertices[1::3], vertices[2::3]))
                low = [min(point[i] for point in points) for i in range(3)]
                high = [max(point[i] for point in points) for i in range(3)]
                products[guid] = {
                    "ifcClass": entity.is_a(),
                    "bounds": low + high,
                    "dimensions": [high[i] - low[i] for i in range(3)],
                }
            if not iterator.next():
                break
    return products


def compare(reference: dict[str, dict], candidate: dict[str, dict], tolerance: float) -> dict:
    ref_ids, candidate_ids = set(reference), set(candidate)
    common = sorted(ref_ids & candidate_ids)
    differences = []
    max_delta = 0.0
    for guid in common:
        ref, got = reference[guid], candidate[guid]
        if ref["ifcClass"] != got["ifcClass"]:
            differences.append({"globalId": guid, "reason": "IFC_CLASS_MISMATCH",
                                "reference": ref["ifcClass"], "candidate": got["ifcClass"]})
            continue
        deltas = [abs(a - b) for a, b in zip(ref["bounds"], got["bounds"])]
        delta = max(deltas, default=0.0)
        max_delta = max(max_delta, delta)
        if delta > tolerance:
            differences.append({"globalId": guid, "reason": "GEOMETRY_BOUNDS_OUT_OF_TOLERANCE",
                                "maxAbsoluteDeltaM": delta,
                                "referenceBoundsM": ref["bounds"], "candidateBoundsM": got["bounds"]})
    return {
        "referenceGeometryProductCount": len(reference),
        "candidateGeometryProductCount": len(candidate),
        "matchedGeometryProductCount": len(common),
        "missingFromCandidate": sorted(ref_ids - candidate_ids),
        "unexpectedInCandidate": sorted(candidate_ids - ref_ids),
        "maxAbsoluteBoundsDeltaM": max_delta,
        "toleranceM": tolerance,
        "differences": differences,
        "passed": bool(reference) and bool(candidate) and ref_ids == candidate_ids and not differences,
    }


def main() -> int:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("reference_ifc", type=Path)
    parser.add_argument("candidate_ifc", type=Path)
    parser.add_argument("--tolerance-m", type=float, default=1e-4,
                        help="Maximum absolute world-coordinate bounds delta in metres (default: 0.1 mm)")
    args = parser.parse_args()
    if not args.reference_ifc.is_file() or not args.candidate_ifc.is_file():
        parser.error("Both IFC input files must exist")
    if args.tolerance_m < 0:
        parser.error("--tolerance-m must be non-negative")
    result = compare(signature(args.reference_ifc), signature(args.candidate_ifc), args.tolerance_m)
    print(json.dumps(result, indent=2, ensure_ascii=False))
    return 0 if result["passed"] else 1


if __name__ == "__main__":
    sys.exit(main())
