#!/usr/bin/env python3
"""Validate IFC schema and perform an IfcOpenShell write/re-open round trip."""
from __future__ import annotations

import argparse
import json
import sys
import tempfile
from pathlib import Path

try:
    import ifcopenshell
    import ifcopenshell.validate
except ImportError as exc:
    raise SystemExit("Install scripts/ifc/requirements.txt before validating IFC files") from exc


def validate(path: Path, express_rules: bool) -> dict:
    model = ifcopenshell.open(str(path))
    basic = ifcopenshell.validate.json_logger()
    ifcopenshell.validate.validate(model, basic)
    errors = [entry for entry in basic.statements if entry.get("level") == "ERROR"]
    express_errors: list[dict] = []
    if express_rules and not errors:
        express = ifcopenshell.validate.json_logger()
        ifcopenshell.validate.validate(model, express, express_rules=True)
        express_errors = [entry for entry in express.statements if entry.get("level") == "ERROR"]

    before = {
        "schema": model.schema,
        "entityCount": len(list(model)),
        "globalIds": sorted(
            entity.GlobalId for entity in model.by_type("IfcRoot")
            if getattr(entity, "GlobalId", None)
        ),
    }
    with tempfile.TemporaryDirectory(prefix="shs-ifc-roundtrip-") as directory:
        roundtrip_path = Path(directory) / "roundtrip.ifc"
        model.write(str(roundtrip_path))
        reopened = ifcopenshell.open(str(roundtrip_path))
        after = {
            "schema": reopened.schema,
            "entityCount": len(list(reopened)),
            "globalIds": sorted(
                entity.GlobalId for entity in reopened.by_type("IfcRoot")
                if getattr(entity, "GlobalId", None)
            ),
        }

    roundtrip_ok = before == after
    return {
        "schema": model.schema,
        "basicValidationErrors": errors,
        "expressValidationErrors": express_errors,
        "roundtrip": {"before": before, "after": after, "passed": roundtrip_ok},
        "passed": model.schema == "IFC4" and not errors and not express_errors and roundtrip_ok,
    }


def main() -> int:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("ifc_file", type=Path)
    parser.add_argument("--express-rules", action="store_true", help="Also evaluate EXPRESS WHERE rules; this may be much slower.")
    args = parser.parse_args()
    if not args.ifc_file.is_file():
        parser.error(f"IFC file does not exist: {args.ifc_file}")
    result = validate(args.ifc_file, args.express_rules)
    print(json.dumps(result, indent=2, ensure_ascii=False))
    return 0 if result["passed"] else 1


if __name__ == "__main__":
    sys.exit(main())
