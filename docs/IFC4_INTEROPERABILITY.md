# IFC4 interoperability validation

## Exported semantic and geometry coverage

The native IFC4 exporter emits the following discipline-aware IFC entities and representations from the canonical metre model:

| Native model | IFC4 semantics | Current representation / limits |
|---|---|---|
| Walls | `IfcWall` | Rectangular swept solids; hosted openings are represented separately |
| Doors/windows | `IfcOpeningElement`, `IfcDoor`, `IfcWindow` | Host void/fill relationships and rectangular swept solids |
| Columns/beams | `IfcColumn`, `IfcBeam` | Rectangular prism swept solids; section/material IDs retained as properties |
| Foundations | `IfcFooting` | Rectangular prism; this is geometry only, not geotechnical or structural design |
| Slabs | `IfcSlab` | Rectangular prism; openings, drops and reinforcement are not inferred |
| Stairs | `IfcStair`, `IfcStairFlight`, `IfcSlab` | Flight tread/riser top surfaces and authored landing top surfaces; no thickness, underside, stringer or handrail |
| Roofs | `IfcRoof` | Parametric flat/mono-pitch/gable tessellated surface; no layered assembly, thickness, fascia, gutter or framing |
| Ceilings | `IfcCovering` | Semantic entity and properties; no Body geometry yet |
| Routed MEP | `IfcCableSegment`, `IfcPipeSegment`, `IfcDuctSegment` | 3D route polyline; not a swept physical conduit/pipe/duct solid |
| MEP devices | Discipline-specific IFC classes (pump, valve, air terminal, sensor, alarm, outlet, etc.) | Semantic type and source properties; non-routed device Body geometry is not yet emitted |

The exporter preserves the full native model in a Spatial Home Studio property set for loss-aware native re-import. That payload is not a substitute for interoperable IFC product semantics.

## Import paths

- **Native Spatial Home Studio round-trip:** restores the embedded canonical model, including native parametric data.
- **Generic IFC4 STEP import:** maps metre-based storeys plus supported rectangular-profile swept solids for `IfcWall`, `IfcColumn`, `IfcBeam`, `IfcFooting` and axis-aligned `IfcSlab` into native editable primitives. It also maps flat/mono-pitch/symmetric-gable `IfcRoof` triangulated surfaces, aggregated `IfcStair`/`IfcStairFlight` tessellation with explicit native headroom metadata, and recognized routed/device MEP product semantics into native systems. Unsupported products are not silently approximated.
- **IfcOpenShell neutral manifest:** `scripts/ifc/import_ifc_manifest.py` extracts IFC product identity, IFC class, storey, inherited property sets and world-coordinate tessellated geometry. It is a read-only interchange manifest, not an editable native `BuildingModel`.

Generic native import currently supports rectangular swept solids with vertical or horizontal extrusion axes for walls, columns, beams (including rectangular section roll), footings and axis-aligned slabs; it supports triangulated flat, mono-pitch and symmetric-gable roof surfaces; and stair assemblies whose flights are aggregated, tessellated and carry reconcilable riser/run metadata plus an explicit `HeadroomM` property. Routed MEP polylines and known device IFC classes map to native MEP components; IFC Z-up coordinates are converted to the native viewer's Y-up coordinates, device insertion placements are preserved, and electrical/fluid/fire properties are retained when present. Imported slabs are rendered as explicit solid primitives and roofs preserve their absolute base elevation. Stair connections without explicit headroom are deliberately skipped because clearance cannot be safely invented. Arbitrary profiles, rotated slab footprints, mapped representations, boolean clipping, unsupported mesh types, openings/fills, spaces, full material association mapping, non-metre unit conversion and IFC4x3 remain unsupported. The neutral manifest remains the loss-aware fallback for unsupported external geometry.

## Independent schema and geometry round-trip validation

Install IfcOpenShell in a dedicated Python environment:

```bash
python -m pip install -r scripts/ifc/requirements.txt
python scripts/ifc/validate_ifc4.py exported-model.ifc
```

Add `--express-rules` for the slower EXPRESS WHERE-rule pass. The validator checks IFC4 schema identity and EXPRESS/basic validation, then writes and reopens the file and compares:

- IFC root GlobalIds;
- product class counts (semantic preservation);
- per-product world-coordinate geometry bounds rounded to 1 micrometre.

The geometry check deliberately compares bounds rather than triangle ordering, which serializers may legally reorder. This does not validate topology, face orientation, material assignment, parametric editability or engineering correctness. A zero-error result is required before claiming this external validation passed.

## BOQ measurement policy

The preliminary quantity schedule includes authored slab plan area/volume, structural foundation footprint/perimeter/volume and existing structural prism volumes. Reinforcement, formwork and earthwork quantities must be supplied as explicit, source-referenced construction takeoffs until bar schedules, formwork contact surfaces and excavation extents/working space/side slopes are modelled and validated. The application must not infer reinforcement ratios, concrete cover, laps, wastage, excavation depth or shoring assumptions.

Every exported BOQ line remains marked `PRELIMINARY_NOT_FOR_CONSTRUCTION`, carries measurement basis and source element IDs, and remains unpriced unless a rate with explicit source and observation date is supplied. No statutory measurement standard, labor, plant, tax, escalation or contractor overhead is assumed automatically.

## Engineering status

IFC schema validity and geometry-bound round-trip checks do not establish structural adequacy, code compliance, construction readiness or quantity certification. Engineering calculations and imported/exported quantities remain preliminary pending independent discipline validation and qualified professional review.


## Third-party reference-model regression

The `.github/workflows/ifc-interoperability.yml` workflow downloads the independent IFC4 `AC20-FZK-Haus.ifc` sample from the STEP Tools sample directory (the sample is identified there as an IFC4 Archicad 20 export associated with Karlsruhe Institute of Technology). It runs basic IfcOpenShell validation (normalizing severity labels case-insensitively) and a write/reopen comparison of product identity, IFC class counts and world-coordinate geometry bounds. The geometry check fails closed if the sample yields no tessellated products. The sample is fetched during CI and is not redistributed in this repository.

This external check validates the independent parser/serializer path. It does not imply that the native importer supports every representation present in the sample. Native import coverage is separately exercised by authored IFC STEP fixtures and remains limited to the mappings documented above. The workflow must complete successfully before third-party round-trip validation is claimed.
