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
