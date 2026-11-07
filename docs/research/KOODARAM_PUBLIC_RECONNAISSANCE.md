# Koodaram Builders — public competitive reconnaissance

**Research date:** 2026-11-07  
**Target resolution:** Provisional; see identity ambiguity below.  
**Purpose:** Identify publicly evidenced capabilities relevant to Spatial Home Studio without copying proprietary code, bypassing access controls, or inventing undocumented functionality.

## Executive finding

The strongest matching public profile is **Koodaram Builders and Interiors**, listed in Charummoodu/Alappuzha, Kerala. Its Homify profile says the firm uses virtual-reality technology so clients can visualize spaces before construction. It describes architectural design, customized interiors, renovations and commercial-space design.

This is evidence of a **VR-enabled design/presentation service**, not evidence that Koodaram owns or sells a standalone architectural-design software product. The public profile does not identify the software vendor, application name, input formats, authoring workflow, geometry engine, BIM support, or editing capabilities. It shows one listed project, not a software demo.

A separate LinkedIn result named **Koodaram .Net** describes a one-stop solution for building-construction needs in Ernakulam and links to koodaram.net. It may be a different business. Do not merge the two identities without confirmation.

At the time of this research, the Homify-listed domain koodarambuilders.in redirected to an unrelated destination that could not be inspected. This does not establish who controls the domain or why the redirect occurs.

**Conclusion:** There is not enough public evidence to reverse engineer a specific Koodaram software product. We can safely reproduce the broad, publicly described customer outcome—design visualization and immersive pre-construction review—but must first obtain a genuine product/demo artifact to map its actual workflow.

## Evidence ledger

| Claim | Evidence | Confidence / limit |
|---|---|---|
| Koodaram Builders and Interiors operates in the Charummoodu / Alappuzha area | Homify business profile | High for what the profile states; directory data may be stale |
| The firm offers architectural design and customized interiors | Homify profile description | High for the published claim |
| The firm says it uses VR to let clients visualize spaces before construction | Homify profile description | High for the published claim; no implementation details |
| A single interior dining-area project is listed | Homify profile | High for the page contents; not a representative product demo |
| A Koodaram .Net presence exists in Ernakulam and describes construction services | LinkedIn result | Separate identity not yet resolved |
| Koodaram has a proprietary interactive design application | No supporting public evidence found | **Unverified — do not assume** |

## Public sources

1. Homify — [Koodaram Builders and Interiors](https://www.homify.in/professionals/9793592/koodaram-builders-and-interiors). Business description, services, VR claim, listed project, and linked domain.
2. Link Connect — [Koodaram Builders and Interiors business card](https://card.linkconnect.in/koodaram-builders-and-interiors). Business identity, contact details and service categories; not a software specification.
3. LinkedIn — [Koodaram .Net](https://in.linkedin.com/in/koodaram). A separate Koodaram listing in Ernakulam; identity relationship is unknown.

## What can be inferred for our product — and what cannot

### Publicly evidenced customer outcome

- A client should be able to understand and experience a proposed space before it is built.
- VR is used as a presentation/visualization medium.
- Architectural and interior design services are part of the stated offering.

### Not evidenced

- Blueprint/PDF/image import or automatic plan tracing.
- Automatic conversion of 2D plans into editable 3D geometry.
- Multi-storey editing, stairs, wall topology or structural modelling.
- Live wall/room edits, parametric constraints or design alternatives.
- Door/window void generation or BIM/IFC interoperability.
- Material/lighting configurators, pricing, quantity take-off or cost estimation.
- Browser delivery versus a desktop app, headset support, or mobile controls.
- Any proprietary algorithm, source code, database schema or technical stack.

These must remain unknown until supported by a demo, screenshots, documentation, or an authorized test account.

## Clean-room reverse-engineering plan

We can conduct a **black-box functional study** of an authorized demo, then independently implement compatible user-facing workflows. We will not extract private source code, bypass authentication/licensing, scrape private endpoints, defeat DRM, or copy protected assets.

1. **Identify the actual product:** confirm the business, product/vendor name, demo URL and whether the user has permission to access it.
2. **Capture the observable workflow:** record screen/video of project creation, plan import, drawing/editing, floors, components, materials, walkthrough/VR, save/export and sharing.
3. **Build an evidence matrix:** for every observed action, record inputs, outputs, visible constraints, error handling, units, snapping, persistence and latency. Mark unknowns explicitly.
4. **Measure geometry:** use known dimensions and repeatable test plans to compare lengths, wall thicknesses, opening positions, floor elevations and model scale. Never infer accuracy from appearance alone.
5. **Map feature parity:** classify each feature as verified, partially observed, inferred or unknown; prioritize the features that align with Spatial Home Studio.
6. **Implement independently:** preserve our deterministic geometry kernel and domain model. Reproduce outcomes and useful interaction patterns, not proprietary code or branding.
7. **Regression-test:** create fixtures from authorized observations, compare numerical geometry and verify editing/undo/save/reload behavior.
8. **Document provenance:** keep screenshots/video references, observation date, permission basis, test dimensions, decisions and implementation links.

## Initial feature-parity checklist

- [ ] Project setup and site/building dimensions
- [ ] Import or trace a 2D floor plan
- [ ] Editable wall/room geometry
- [ ] Multi-storey building and vertical circulation
- [ ] Doors, windows and genuine openings
- [ ] Interior components and furniture
- [ ] Material and lighting changes
- [ ] Live 3D review while editing
- [ ] First-person walkthrough
- [ ] VR/headset presentation
- [ ] Save, reopen, share and export
- [ ] Measurement and geometry validation

Every item is currently **unknown for Koodaram's implementation** unless the cited public evidence above says otherwise. This checklist is a study plan, not a claim that Koodaram provides these features.

## Next evidence required

The most useful input is a screen recording of the actual software being used, ideally showing one project from opening the plan through editing and VR/walkthrough. Screenshots of the menus and any product name/vendor page are also useful. Please ensure you have permission to share the recording and avoid including client personal information.

Once available, we can produce a timestamped feature map and implement the highest-value independent equivalent in Spatial Home Studio.


## User-provided field demonstration review (2026-11-07)

A user-provided 63.8-second vertical recording was reviewed locally. The recording itself is not copied into this repository; this section records observations only.

### Timestamped observations

| Approx. time | Directly visible evidence | What it supports | What remains unknown |
|---|---|---|---|
| 0–10 s | Building under construction and an on-site presenter | A design/presentation activity is happening at a real project site | Whether the presenter is the software author, architect or contractor |
| 12–16 s | A tablet is shown to several people; subtitles refer to a developed 3D design being presented to a client | Tablet-based client presentation of a 3D design | Whether the tablet app authors/edits the model or only views it |
| 23–25 s | Tablet display shows a furnished interior scene; the view changes during touch interaction | Interactive viewing of an interior visualization on a tablet | Whether changes are camera navigation, scene switching, configuration or model edits |
| 33–39 s | A standalone white VR headset is fitted to a participant at the site | Head-mounted immersive presentation is part of the demonstrated experience | Exact headset model, runtime, tracking mode, controller support and app identity |
| 42–48 s | Full-screen interior walkthrough imagery: arched openings, furniture, patterned flooring, wall finishes, lighting, ceiling treatment and decor | High-detail interior visualization and a navigable-looking viewpoint sequence | Whether this is real-time 3D, a pre-rendered 360 panorama, or a sequence of renders |
| 50–57 s | A headset wearer gestures and points while standing inside the unfinished building | Participants are interacting physically during the immersive demonstration | Whether gestures control navigation, selection, placement, measurement or anything else |
| 62–64 s | A separate dark abstract graphic appears at the end | Likely an outro/brand visual | No product name or vendor can be identified from this frame |

### Evidence-based interpretation

The recording strengthens the evidence for a **tablet + VR client-presentation workflow** beyond the earlier directory-profile claim. It visibly demonstrates:
- a 3D interior presentation on a tablet;
- touch interaction with the displayed view;
- a standalone head-mounted VR experience at the construction site;
- a detailed furnished interior visualization.

The recording does **not** visibly establish:
- automatic blueprint-to-3D conversion;
- direct editing of wall/room geometry on the tablet;
- parametric or multi-storey authoring;
- live synchronization between tablet and headset;
- spatial anchoring or mixed-reality alignment of the virtual model to the unfinished physical building;
- real-time rendering versus pre-rendered panorama/video;
- structural/MEP design, engineering calculations, BIM or construction validation;
- the product name, vendor, software stack or ownership.

Do not label this as augmented reality or spatially anchored mixed reality based on the footage alone. The headset is visible, but the virtual content as seen by the wearer is not captured. The interior footage may be a navigable 3D scene or a panorama; additional direct screen capture is needed to distinguish them.

### Updated clean-room test plan

Request an authorized screen recording or demo that captures:
1. The application name, vendor/about screen and platform/device.
2. Opening or importing the source floor plan and any scale calibration.
3. Creating or editing a wall, room, door, window and furniture item.
4. Changing a dimension/material and observing whether geometry updates live.
5. Switching floors and navigating stairs, if supported.
6. Saving, closing and reopening the project.
7. Launching VR and showing the headset view or mirrored display.
8. Testing whether tablet changes synchronize into VR without re-exporting.
9. Establishing whether the headset scene is a 360 panorama, real-time 3D, or spatially anchored mixed reality.

Use known dimensions and repeatable inputs for any accuracy claims. Preserve this as observational research only; do not infer hidden capabilities from the marketing/demo presentation.
