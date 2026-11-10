# CAD exchange contract

**Status:** deterministic metric DXF plan export and strict import of the emitted 2D subset are implemented. This is not a general-purpose DXF reader or BIM/IFC exchange.

## DXF export

The Plan DXF action exports ASCII DXF AC1015 with $INSUNITS=6 (metres), plan X/Z mapped to DXF X/Y, per-storey wall-centreline and opening-marker layers, room/floor closed polylines, deterministic ordering and provenance comments. Precision and maximum rounding error are validated.

## DXF import and round-trip comparison

The parseMetricDxf reader accepts only metric AC1015 drawings with HEADER and ENTITIES sections and LINE/LWPOLYLINE entities. It validates group-code framing, finite bounded coordinates, entity structure, polyline vertex counts/flags and declared units. Unsupported entities are rejected rather than dropped. The import reports source-building provenance when present and explicitly warns that stable element identity, Z/elevation, BIM relationships and non-planar geometry are not preserved.

The compareDxfGeometry utility compares entity count, kind, layer, polyline closure/vertex count and coordinates against a caller-declared metric tolerance. This supports deterministic exporter/importer regression fixtures; it does not prove interoperability with arbitrary CAD applications.

## IFC/BIM exchange remains open

- Select and pin a reviewed IFC library/schema and document licence and dependency provenance.
- Define canonical-to-IFC entity/property mapping, stable GUID policy and source element identity.
- Validate unit declarations, placements, precision, topology, materials, classifications and property sets.
- Add import/export/import fixtures for architecture, structure and MEP, plus explicit loss reports.
- Verify generated files in receiving CAD/BIM applications before claiming interoperability.

DXF/IFC output is not a construction drawing, surveyed record, engineering approval or code-compliance artifact.
