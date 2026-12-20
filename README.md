# Spatial Home Studio

A floor plan to interactive 3D house viewer, written in plain TypeScript with three.js.
The house is data, not a model file. One JSON file feeds the exterior, the dollhouse
cut-away, the plan view, the room list, the plan map and the walkthrough.

A local MCP server exposes the same data to AI agents, with validation on every edit.

## Run it

```bash
npm install
npm run dev      # http://localhost:5173
npm run build    # static site in dist/
npm test
```

## What you get

- **Exterior**: orbit, zoom, pan, camera angles.
- **Dollhouse**: section cut above the chosen floor, with a solid dark cap on cut walls.
- **Plan**: true top-down view of the chosen floor.
- **Walk**: first person, WASD, drag to look, collisions, phone joystick. Double-click a floor
  to walk there: the route goes around furniture and walls, through doorways, and up or down
  whichever stairs are needed, tread by tread, to reach another level.
- **Levels**: ground floor, first floor and roof terrace.
- **Rooms**: list with area, labels in the scene, click to fly in, info card.
- **Plan map**: clickable plan of the active floor.
- **Sun** slider with live shadows, **wall cut** slider, labels and furniture toggles.
- **PNG** export of the current view, entry steps at the front door, and a hide-UI button for a full-screen look.
- **Stairs**: straight, L-shaped or U-shaped, turning left or right, climbing either way, with
  a chosen riser count. The floor above is cut open over the stair automatically.
- **Roof**: flat (with an optional parapet, which becomes a walkable terrace), gable, hip or shed,
  with a chosen pitch, overhang, ridge direction and material.
- No image files: every texture is drawn on a canvas in code.

## Build from your own blueprint

Press **Plan** in the top bar. The blueprint studio works on the plan image itself:

1. **Load the image** of one level (PNG, JPEG or WebP). It drops in at 10 m wide.
2. **Calibrate**: pick the tool, drag along a length you know, and type that length in
   metres. The image is scaled so the drawing is true size.
3. **Trace**: drag rooms, drag walls (they snap horizontal or vertical, and can be given
   a thickness, height and material before you draw), click a wall for a door, window or
   arch (with an optional sill and head height), drag a rectangle for a stair (straight,
   L or U, turning either way, with a chosen riser count), and place furniture from the
   list in a colour of your choice. Undo with the button or <kbd>Ctrl</kbd>+<kbd>Z</kbd>.
4. Set the floor and ceiling height of the level, and add more levels with **+ Level**.
   **Copy walls from level below** starts the new level's walls lined up with the one
   under it. Each level keeps its own plan image and trace.
5. Turn on **Roof** to cover the highest level that has walls or rooms: choose flat, gable,
   hip or shed, and its pitch, overhang and material. A flat roof with a parapet becomes a
   walkable terrace in Walk mode.
5. **Build 3D house** checks the model, rebuilds the scene and saves it in this browser.
   The plan map, room list, floors and walkthrough all follow the new model.

**Export house.json** downloads the same model for the MCP server. **Load sample house**
brings back the shipped courtyard house.

The trace is saved in the browser as you work, so a reload keeps your plan.

## The model

`public/house.json` is the only source of geometry. Units are metres.

| Record | Meaning |
|---|---|
| `levels` | elevation, finished floor height, ceiling |
| `walls` | axis-aligned box, optional `height` and `material`, plus `openings` |
| `openings` | `door`, `window` or `arch`, with `from`/`to` on the wall span, `sill`, `head` |
| `rooms` | one or more rectangles, finish key, note |
| `furniture` | box item at a centre point, linked to a room, with an optional colour |
| `stairs` | footprint and riser count, from one level to the next; optionally L or U shaped |
| `roof` | optional: flat, gable, hip or shed over the top level |

A traced wall is a centre line. The builder gives it a 0.15 m thickness by default (each
wall can set its own), so a room traced from the inside of the walls gains no extra size.

Walls are split at every opening. The pieces above and below stay solid, so windows
and doors are real holes, not decals. Slabs come from the room rectangles, so a hole
in a floor is simply a floor with no room over it; tracing a stair automatically cuts
that hole out of whatever room sits above it.

An L or U stair keeps one landing and splits its risers between two flights at right
angles; both fall back to a straight run when the footprint is too small to bend.
A roof sits on one level's ceiling, covering that level's walls, with a slope that
passes through the wall top and continues out by the overhang; a flat roof with a
parapet is walkable, and the other three shapes are triangulated, not walkable.

Double-clicking a floor in Walk mode plans a route on an internal grid, through any
doorway and around any wall or furniture piece, pulls it straight where there is a
clear line of sight, and — if the destination is on another level — follows the real
stair tread by tread to get there.

## MCP server

```bash
npm run mcp
```

It speaks the Model Context Protocol over stdio and edits `public/house.json` in place.

```json
{
  "mcpServers": {
    "spatial-home-studio": {
      "command": "npx",
      "args": ["tsx", "mcp/server.ts"]
    }
  }
}
```

Tools: `get_house`, `replace_house`, `list_rooms`, `get_room`, `update_room`, `update_level`,
`add_wall`, `remove_wall`, `add_room`, `remove_room`, `add_opening`, `remove_opening`,
`add_stair`, `remove_stair`, `set_roof`, `remove_roof`, `add_furniture`, `remove_furniture`,
`validate_house`, `room_areas`, `export_house`.

`replace_house` takes one full model. An agent that can read a plan image can send the
whole house in one call, and the browser shows it after a reload.

Resources: `house://model` and `house://guide`.

Every write runs the whole model through `validateHouse` first. A bad edit is rejected
and the file is left alone. Reload the page after an agent edit.

## Files

```
index.html            shell: top bar, panel, dialogs
public/house.json     the canonical house
src/model.ts          types, level helpers, validation, soft design checks
src/stairs.ts         straight, L and U stair geometry
src/roof.ts           flat, gable, hip and shed roof geometry
src/path.ts           click-to-walk route planning, including stairs between levels
src/materials.ts      canvas textures, clipped materials, furniture tints
src/build.ts          walls, slabs, stairs, roof, furniture, site - geometry plus colliders
src/viewer.ts         renderer, views, section cut, picking, labels
src/walk.ts           first-person controller, click-to-walk
src/ui.ts             panel, room list, plan map, shortcuts
src/blueprint.ts      blueprint document, tracing maths, trace to house conversion
src/blueprint-ui.ts   blueprint studio: image, scale, drawing tools, build
mcp/tools.ts          pure tool handlers, used by the server and the tests
mcp/server.ts         stdio transport
```

## Limits

This is a design viewer, not construction documentation. The model has no services, no
structure and no building code checks beyond the soft comfort warnings in `checkHouse`
(steep stairs, a cramped tread, furniture outside its room, overlapping walls). An
imported plan still needs measured dimensions; the app will not guess them.

Roofs are rectangular: a roof's footprint is the bounding box of its level's walls or
rooms, not an L- or U-shaped outline. A hip roof turns its ridge to the longer side of
that footprint automatically.

Traced walls must be horizontal or vertical, because every wall in the model is an
aligned box. A diagonal wall in the image cannot be traced yet. Rooms are rectangles,
so an L-shaped room is drawn as two rectangles.
