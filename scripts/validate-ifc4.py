#!/usr/bin/env python3
"""Validate an IFC4 file with IfcOpenShell and perform a write/reopen round-trip.

Install: python -m pip install ifcopenshell
Usage:   python scripts/validate-ifc4.py path/to/model.ifc
"""
from __future__ import annotations

import json
import sys
import tempfile
from pathlib import Path

try:
    import ifcopenshell
    import ifcopenshell.validate
except ImportError as exc:
    raise SystemExit("IfcOpenShell is required: python -m pip install ifcopenshell") from exc


def validate(path: Path) -> dict[str, object]:
    model = ifcopenshell.open(str(path))
    schema = str(model.schema).upper()
    if schema != "IFC4":
        raise ValueError(f"Expected IFC4 schema, got {schema}")

    logger = ifcopenshell.validate.json_logger()
    ifcopenshell.validate.validate(model, logger, express_rules=True)
    statements = list(logger.statements)
    errors = [
        statement for statement in statements
        if str(statement.get("level", "")).lower() in {"error", "fatal"}
    ]

    with tempfile.TemporaryDirectory(prefix="shs-ifc4-") as directory:
        roundtrip_path = Path(directory) / "roundtrip.ifc"
        model.write(str(roundtrip_path))
        reopened = ifcopenshell.open(str(roundtrip_path))
        if str(reopened.schema).upper() != "IFC4":
            raise ValueError("IFC schema changed during write/reopen round-trip")
        reopened_counts = {
            entity: len(reopened.by_type(entity))
            for entity in ("IfcProject", "IfcBuildingStorey", "IfcWall", "IfcColumn", "IfcBeam",
                           "IfcSlab", "IfcStair", "IfcRoof", "IfcCableSegment", "IfcPipeSegment",
                           "IfcDuctSegment", "IfcDoor", "IfcWindow")
        }

    return {
        "file": str(path),
        "schema": schema,
        "entity_count": len(list(model)),
        "validation_statement_count": len(statements),
        "validation_error_count": len(errors),
        "validation_errors": errors[:50],
        "roundtrip_entity_counts": reopened_counts,
        "status": "PASS" if not errors else "FAIL",
    }


def main() -> int:
    if len(sys.argv) != 2:
        print("Usage: python scripts/validate-ifc4.py path/to/model.ifc", file=sys.stderr)
        return 2
    result = validate(Path(sys.argv[1]))
    print(json.dumps(result, indent=2, default=str))
    return 0 if result["status"] == "PASS" else 1


if __name__ == "__main__":
    raise SystemExit(main())
