#!/usr/bin/env python3
"""Extract an arbitrary supported IFC model into a loss-aware neutral mesh manifest.

This is an interchange bridge, not a conversion into the Spatial Home Studio
parametric BuildingModel. It preserves IFC identity, type, storey, property sets,
and world-coordinate tessellation for later mapping/review.
"""
from __future__ import annotations

import argparse
import json
import os
import sys
from pathlib import Path
from typing import Any

try:
    import ifcopenshell
    import ifcopenshell.geom
    import ifcopenshell.util.element
except ImportError as exc:
    raise SystemExit("Install scripts/ifc/requirements.txt before importing IFC files") from exc


def main() -> int:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("input", type=Path)
    parser.add_argument("output", type=Path)
    parser.add_argument("--threads", type=int, default=max(1, (os.cpu_count() or 2) - 1))
    args = parser.parse_args()
    if not args.input.is_file():
        parser.error(f"IFC input does not exist: {args.input}")
    if not 1 <= args.threads <= 64:
        parser.error("--threads must be between 1 and 64")

    model = ifcopenshell.open(str(args.input))
    products = {product.id(): product for product in model.by_type("IfcProduct")}
    elements: dict[int, dict[str, Any]] = {}
    for step_id, product in products.items():
        containers = getattr(product, "ContainedInStructure", None) or []
        storey = containers[0].RelatingStructure if containers else None
        elements[step_id] = {
            "stepId": step_id,
            "globalId": getattr(product, "GlobalId", None),
            "ifcType": product.is_a(),
            "name": getattr(product, "Name", None),
            "description": getattr(product, "Description", None),
            "objectType": getattr(product, "ObjectType", None),
            "tag": getattr(product, "Tag", None),
            "storeyGlobalId": getattr(storey, "GlobalId", None) if storey else None,
            "storeyName": getattr(storey, "Name", None) if storey else None,
            "propertySets": ifcopenshell.util.element.get_psets(product, should_inherit=True),
            "geometry": None,
        }

    settings = ifcopenshell.geom.settings()
    settings.set(settings.USE_WORLD_COORDS, True)
    iterator = ifcopenshell.geom.iterator(settings, model, args.threads)
    geometry_count = 0
    if iterator.initialize():
        while True:
            shape = iterator.get()
            record = elements.get(shape.id)
            if record is not None:
                geometry = shape.geometry
                vertices = list(geometry.verts)
                faces = list(geometry.faces)
                if len(vertices) % 3 or len(faces) % 3:
                    raise RuntimeError(f"Malformed tessellation for IFC product #{shape.id}")
                record["geometry"] = {
                    "coordinateSystem": "IFC world coordinates; metres",
                    "verticesXYZ": vertices,
                    "triangleIndices": faces,
                    "materialIds": list(getattr(geometry, "material_ids", []) or []),
                }
                geometry_count += 1
            if not iterator.next():
                break

    manifest = {
        "format": "spatial-home-studio.ifc-mesh-manifest",
        "formatVersion": 1,
        "source": {
            "fileName": args.input.name,
            "schema": model.schema,
            "unitScaleToMetres": 1.0,
            "geometryEngine": "IfcOpenShell",
        },
        "summary": {
            "productCount": len(elements),
            "productsWithGeometry": geometry_count,
            "productsWithoutGeometry": len(elements) - geometry_count,
        },
        "products": list(elements.values()),
        "limitations": [
            "This manifest is a read-only IFC interchange representation, not a native parametric BuildingModel.",
            "Tessellated geometry is not converted into editable walls, structural members, systems or constraints.",
            "Property sets and source IFC GlobalIds are retained; unsupported semantics remain represented by their original IFC class.",
            "Review project units, placements, georeferencing, materials and object classifications before downstream use.",
        ],
    }
    args.output.parent.mkdir(parents=True, exist_ok=True)
    args.output.write_text(json.dumps(manifest, ensure_ascii=False, separators=(",", ":")), encoding="utf-8")
    print(json.dumps(manifest["summary"], indent=2))
    return 0


if __name__ == "__main__":
    sys.exit(main())
