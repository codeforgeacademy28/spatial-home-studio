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
- **Generic IFC4 STEP import:** currently maps metre-based storeys and vertical rectangular `IfcWall` swept solids into editable native storeys/walls. Unsupported products are not silently approximated.
- **IfcOpenShell neutral manifest:** `scripts/ifc/import_ifc_manifest.py` extracts IFC product identity, IFC class, storey, inherited property sets and world-coordinate tessellated geometry. It is a read-only interchange manifest, not an editable native `BuildingModel`.

Generic native import still needs explicit, tested semantic/geometry mapping for openings and fills, spaces, `IfcColumn`, `IfcBeam`, `IfcFooting`, `IfcSlab`, stair assemblies/flights, roof/covering assemblies, materials and MEP product classes. Arbitrary profiles, mapped representations, boolean clipping, full placement chains, non-metre unit conversion and IFC4x3 remain unsupported. The neutral manifest is the loss-aware holding path while these mappings are implemented.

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
