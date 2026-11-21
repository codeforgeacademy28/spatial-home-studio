# IFC4 interoperability validation

The application currently emits a partial IFC4 model and supports two import paths:

- Native Spatial Home Studio round-trip: restores the embedded canonical model.
- Generic IFC4 import: conservatively imports metre-based storeys and vertical rectangular IfcWall swept solids. Unsupported elements are reported rather than fabricated.

## Independent schema and serialization validation

Install IfcOpenShell in a dedicated Python environment:

```bash
python -m pip install ifcopenshell
python scripts/validate-ifc4.py exported-model.ifc
```

The validator checks IFC4 schema identity, runs IfcOpenShell EXPRESS validation, writes the model again, reopens it, and reports selected entity counts. A zero-error result is required before claiming schema validation. This script has been added but has not been run against a generated project export in this increment.

## Current generic import boundary

Generic import currently requires SI metre project units and imports only storey hierarchy plus rectangular, vertical `IfcWall` swept solids. It does not yet import openings/fills, spaces, arbitrary wall profiles, mapped representations, boolean clipping, arbitrary placements with all IFC transform forms, structural elements, stairs, roofs, ceilings, materials, finishes or MEP. Storey floor-to-floor height is derived only from explicit adjacent storey elevations; otherwise it is set to zero with a warning. Review and complete imported data in the native editor before relying on it.

## Engineering status

Imported/exported geometry and quantities are preliminary design data. IFC schema validity does not establish structural adequacy, code compliance, construction readiness or quantity certification. Qualified discipline review and independent project validation remain required.
