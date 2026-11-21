# IFC interchange and independent validation

## Dependencies and provenance

- **IfcOpenShell** is used as the external IFC parser, geometry engine and schema validator.
- Upstream: https://github.com/IfcOpenShell/IfcOpenShell
- License: LGPL-3.0-or-later for IfcOpenShell core and Python library. Review the exact distribution and transitive dependencies before bundling or redistributing.
- Install the optional tools with \`python -m pip install -r scripts/ifc/requirements.txt\`.

IfcOpenShell provides broad IFC2x3/IFC4/IFC4x3 parsing and IFC geometry processing. It is an external interoperability tool, not a replacement for the native deterministic building model.

## Validate exported IFC

Export an IFC4 file from Spatial Home Studio, then run:

\`\`\`bash
python scripts/ifc/validate_ifc4.py path/to/spatial-home-studio.ifc
\`\`\`

Add \`--express-rules\` for the slower EXPRESS WHERE-rule pass. The validator checks IFC schema errors and performs a write/re-open round trip, comparing schema, entity count and IFC GlobalIds. It does not prove geometric correctness, building-code compliance or construction suitability.

## Import arbitrary IFC files into a neutral manifest

\`\`\`bash
python scripts/ifc/import_ifc_manifest.py external-model.ifc external-model.shs-ifc.json
\`\`\`

The bridge extracts IFC product identity, class, name, storey, inherited property sets and tessellated world-coordinate geometry. It deliberately does not convert arbitrary IFC objects into editable Spatial Home Studio walls, beams, rooms or MEP systems. That semantic mapping requires an explicit, reviewed mapping layer.

## Verification status

These scripts are authored but have not yet been run against an exported project or a third-party IFC sample. Do not treat the current IFC exporter as schema-validated until this external check passes.


## Independent external IFC4 check

The repository workflow `.github/workflows/ifc-interoperability.yml` downloads the third-party `AC20-FZK-Haus.ifc` IFC4 reference model at CI runtime, installs IfcOpenShell, and runs `validate_ifc4.py` to check schema/basic validation and write/reopen identity, semantic-class and world-coordinate geometry-bound preservation. The model is not committed or redistributed. The workflow is currently authored; its first successful run is required before claiming external validation.


## Independent geometry comparison

Compare an independently authored IFC model with a candidate IFC export/import round-trip:

```bash
python scripts/ifc/compare_ifc_geometry.py reference.ifc candidate.ifc --tolerance-m 0.0001
```

The comparison requires matching geometric GlobalIds and IFC classes and checks each product's world-coordinate bounding box within the requested metre tolerance. Missing/unexpected products, semantic class changes, empty geometry, or bounds outside tolerance fail the command. This is a regression benchmark, not a topology, clash, material, or engineering validation.
