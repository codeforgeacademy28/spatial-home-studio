# IFC4 interoperability validation

## Exported semantic and geometry coverage

The native IFC4 exporter emits the following discipline-aware IFC entities and representations from the canonical metre model:

| Native model | IFC4 semantics | Current representation / limits |
|---|---|---|
| Walls | `IfcWall` | Rectangular swept solids; supported `IfcRelVoidsElement` rectangular openings and door/window fills map to native hosted openings |
| Doors/windows | `IfcOpeningElement`, `IfcDoor`, `IfcWindow` | Host void/fill relationships and rectangular swept solids |
| Columns/beams | `IfcColumn`, `IfcBeam` | Rectangular prism swept solids; direct `IfcMaterial` associations are retained as material IDs |
| Foundations | `IfcFooting` | Rectangular prism with direct material association when assigned; this is geometry only, not geotechnical or structural design |
| Slabs | `IfcSlab` | Rectangular prism; direct `IfcMaterial` association retained; openings, drops and reinforcement are not inferred |
| Stairs | `IfcStair`, `IfcStairFlight`, `IfcSlab` | Flight tread/riser top surfaces and authored landing top surfaces; no thickness, underside, stringer or handrail |
| Roofs | `IfcRoof` | Parametric flat/mono-pitch/gable triangulated or indexed-polygonal surface bounds; direct `IfcMaterial` association retained; no layered assembly, thickness, fascia, gutter or framing |
| Ceilings | `IfcCovering` | Semantic entity and properties; no Body geometry yet |
| Routed MEP | `IfcCableSegment`, `IfcPipeSegment`, `IfcDuctSegment` | 3D route polyline; not a swept physical conduit/pipe/duct solid |
| MEP devices | Discipline-specific IFC classes (pump, valve, air terminal, sensor, alarm, outlet, etc.) | Semantic type and source properties; non-routed device Body geometry is not yet emitted |

The exporter preserves the full native model in a Spatial Home Studio property set for loss-aware native re-import. That payload is not a substitute for interoperable IFC product semantics.

## Import paths

- **Native Spatial Home Studio round-trip:** restores the embedded canonical model, including native parametric data.
- **Generic IFC4 STEP import:** maps metre-based storeys plus supported rectangular-profile swept solids for `IfcWall`, `IfcColumn`, `IfcBeam`, `IfcFooting` and axis-aligned `IfcSlab` into native editable primitives. It also maps flat/mono-pitch/symmetric-gable `IfcRoof` triangulated surfaces, aggregated `IfcStair`/`IfcStairFlight` tessellation with explicit native headroom metadata, and recognized routed/device MEP product semantics into native systems. Unsupported products are not silently approximated.
- **IfcOpenShell neutral manifest:** `scripts/ifc/import_ifc_manifest.py` extracts IFC product identity, IFC class, storey, inherited property sets and world-coordinate tessellated geometry. It is a read-only interchange manifest, not an editable native `BuildingModel`.

Generic native import supports metre-based rectangular swept solids with vertical or horizontal extrusion axes for walls, columns, beams (including rectangular section roll), footings and axis-aligned slabs. It maps rectangular wall voids through `IfcRelVoidsElement` and door/window fills through `IfcRelFillsElement`, rejecting openings that do not fit their host. Direct `IfcMaterial` associations are retained on supported structural, slab and roof objects. Roof/stair mesh extraction accepts validated triangulated and indexed-polygonal face sets. Stair assemblies require aggregated flights, reconcilable riser/run metadata and explicit `HeadroomM`; otherwise unsafe or ambiguous stair connections are skipped. Routed MEP polylines and recognized devices map to native MEP components. IFC Z-up coordinates are converted to the native viewer's Y-up coordinates, device insertion placements are preserved, and electrical/fluid/fire properties are retained when present. Imported slabs are rendered as explicit solid primitives and roofs preserve their absolute base elevation. Arbitrary profiles, rotated slab footprints, mapped representations, boolean clipping, slab/roof voids, non-rectangular openings, material layer/profile sets/styles, spaces, non-metre unit conversion and IFC4x3 remain unsupported. The neutral manifest remains the loss-aware fallback for unsupported external geometry.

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

The preliminary quantity schedule includes authored slab plan area/volume, structural foundation footprint/perimeter/volume and existing structural prism volumes. Reinforcement may be measured from explicit bar-schedule rows containing bar mark, diameter, straight length, bend count, separately stated bend allowance, quantity, explicit mass per metre and source reference. The resulting cut length and mass are deterministic schedule quantities, not a reinforcement design; cover, anchorage, laps, hooks and wastage are included only when explicitly represented in the supplied lengths/allowances. Other reinforcement, formwork and earthwork quantities remain source-referenced takeoffs. Wall two-face formwork deducts hosted rectangular openings, and reveal formwork counts two jambs plus the head while explicitly excluding the sill. Excavation quantities use explicit surveyed bottom plan bounds and cut elevations. Optional per-side working-space allowance and horizontal-to-vertical side batter are explicit inputs; the volume is integrated with the prismoidal formula for linearly varying rectangular sections. Defaults are zero working space and vertical sides. Shoring, swell, disposal/haulage and groundwater control are excluded unless separately measured. The application must not infer reinforcement ratios, cover, laps, excavation depth or shoring assumptions.

Every exported BOQ line remains marked `PRELIMINARY_NOT_FOR_CONSTRUCTION` and `PRELIMINARY_NOT_VALIDATED`, carries measurement basis and source element IDs, and remains unpriced unless a rate with explicit source and observation date is supplied. BOQ, structural quantity, linear-frame analysis, room-area and opening-schedule CSVs include preliminary status/disclaimer metadata; DXF provenance comments and IFC product property sets carry the same engineering/geometry status. The editor displays the status persistently and beside the relevant panels. No statutory measurement standard, labor, plant, tax, escalation or contractor overhead is assumed automatically.

## Engineering status

IFC schema validity and geometry-bound round-trip checks do not establish structural adequacy, code compliance, construction readiness or quantity certification. All imported, generated and exported geometry, engineering calculations and quantities are explicitly marked `PRELIMINARY_NOT_VALIDATED` and `PRELIMINARY_NOT_FOR_CONSTRUCTION`. They are not construction-certified and are not evidence of structural adequacy, safety or statutory/code compliance. Independent discipline validation and qualified professional review are mandatory before design, procurement or construction use.


## Third-party reference-model regression

The `.github/workflows/ifc-interoperability.yml` workflow downloads the independent IFC4 `AC20-FZK-Haus.ifc` sample from the STEP Tools sample directory (the sample is identified there as an IFC4 Archicad 20 export associated with Karlsruhe Institute of Technology). It runs basic IfcOpenShell validation (normalizing severity labels case-insensitively) and a write/reopen comparison of product identity, IFC class counts and world-coordinate geometry bounds. The geometry check fails closed if the sample yields no tessellated products. The sample is fetched during CI and is not redistributed in this repository.

This external check validates the independent parser/serializer path. It does not imply that the native importer supports every representation present in the sample. Native import coverage is separately exercised by authored IFC STEP fixtures and remains limited to the mappings documented above. The workflow must complete successfully before third-party round-trip validation is claimed.


## Independent geometry comparison and regression benchmarks

Use `scripts/ifc/compare_ifc_geometry.py reference.ifc candidate.ifc` to compare independently produced IFC files by GlobalId, IFC class and world-coordinate bounds. The default tolerance is 0.1 mm and can be changed with `--tolerance-m`. Missing/unexpected geometry products and semantic class changes fail the comparison. The comparator is deliberately not a topology or solid-validity proof. Its pure comparison logic has regression tests under `scripts/ifc/test_compare_ifc_geometry.py`, run by the interoperability workflow.

Generic import fixtures also exercise an external-style IFC4 wall void/fill, direct material association, and indexed polygonal face-set roof representation. Native geometry mapping remains intentionally narrow: unsupported representation items are warned/skipped rather than replaced by bounding-box approximations.
