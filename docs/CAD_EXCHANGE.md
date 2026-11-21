# CAD exchange contract

**Status:** deterministic 2D metric DXF plan export is implemented. IFC/BIM exchange, CAD import, round-trip comparison and structural/MEP object exchange remain outstanding.

## DXF plan export

The project toolbar action **Plan DXF** exports an ASCII DXF drawing using:

- DXF AC1015 format and `$INSUNITS=6` (metres); plan X/Z map to DXF X/Y.
- Six decimal places by default, with a 1e-6 m maximum rounding-error gate.
- Separate per-storey wall-centreline, door-marker and window-marker layers.
- Closed polylines for room boundaries, courtyard holes and explicit floor boundaries.
- Deterministic output ordering and provenance comments containing the source project ID/name, coordinate mapping, precision and export limitations.

The exporter rejects non-metre projects, malformed wall dimensions, missing opening hosts, out-of-bounds host-relative openings, invalid precision/tolerance and coordinates whose quantization exceeds the declared tolerance.

## Exchange limitations

- Walls are exported as **centrelines**, not thickness-aware wall solids or fabrication geometry.
- Door/window markers indicate host-baseline extents; they are not blocks, frames, hardware or elevation symbols.
- Room/floor boundaries are plan polylines; the file does not preserve semantic BIM relationships, materials, assemblies, storey elevations as 3D geometry, structural topology, MEP, roofs, ceilings or finishes.
- This is a one-way export. No DXF import, round-trip fidelity, IFC4/IFC4.3 mapping, IFC GUID policy, property-set mapping, schema validation or provenance chain is implemented.
- DXF export is not a construction drawing, surveyed record or code-compliance artifact. Verify units, coordinates, layers and geometry in the receiving CAD application before use.

## Required next gates

1. Add a validated 2D/3D interchange intermediate representation with explicit SI units and precision/tolerance policy.
2. Implement IFC export/import using a reviewed, pinned library and a supported IFC schema; document license and source provenance.
3. Map stable element IDs to IFC GlobalIds and preserve source IDs in traceable properties.
4. Add round-trip fixtures covering storeys, walls, openings, rooms, structural members, MEP and quantities.
5. Compare geometry after round-trip using explicit linear/angular/area tolerances and report unsupported/lost properties.
6. Perform receiving-application interoperability checks; do not claim compatibility from serialization tests alone.
