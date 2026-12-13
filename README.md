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
- **Walk**: first person, WASD, drag to look, collisions, double-click to move, stairs to the first floor and the roof, phone joystick.
- **Levels**: ground floor, first floor and roof terrace.
- **Rooms**: list with area, labels in the scene, click to fly in, info card.
- **Plan map**: clickable plan of the active floor.
- **Sun** slider with live shadows, **wall cut** slider, labels and furniture toggles.
- **PNG** export of the current view, entry steps at the front door, and a hide-UI button for a full-screen look.
- No image files: every texture is drawn on a canvas in code.

## Build from your own blueprint

Press **Plan** in the top bar. The blueprint studio works on the plan image itself:

1. **Load the image** of one level (PNG, JPEG or WebP). It drops in at 10 m wide.
2. **Calibrate**: pick the tool, drag along a length you know, and type that length in
   metres. The image is scaled so the drawing is true size.
3. **Trace**: drag rooms, drag walls (they snap horizontal or vertical), click a wall for
   a door, window or arch, drag a rectangle for a stair, and place furniture from the
   list. Undo with the button or <kbd>Ctrl</kbd>+<kbd>Z</kbd>.
4. Set the floor and ceiling height of the level, and add more levels with **+ Level**.
   Each level keeps its own plan image and trace.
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
| `furniture` | box item at a centre point, linked to a room |
| `stairs` | footprint and riser count, from one level to the next |

A traced wall is a centre line. The builder gives it a 0.15 m thickness, so a room traced
from the inside of the walls gains no extra size.

Walls are split at every opening. The pieces above and below stay solid, so windows
and doors are real holes, not decals. Slabs come from the room rectangles, so a hole
in a floor is simply a floor with no room over it.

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
`add_wall`, `remove_wall`, `add_opening`, `remove_opening`, `add_furniture`, `remove_furniture`,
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
src/model.ts          types, level helpers, validation
src/materials.ts      canvas textures and clipped materials
src/build.ts          walls, slabs, stairs, furniture, site - geometry plus colliders
src/viewer.ts         renderer, views, section cut, picking, labels
src/walk.ts           first-person controller
src/ui.ts             panel, room list, plan map, shortcuts
src/blueprint.ts      blueprint document, tracing maths, trace to house conversion
src/blueprint-ui.ts   blueprint studio: image, scale, drawing tools, build
mcp/tools.ts          pure tool handlers, used by the server and the tests
mcp/server.ts         stdio transport
```

## Limits

This is a design viewer, not construction documentation. The model has no roof shape,
no services, no structure and no code checks. An imported plan still needs measured
dimensions; the app will not guess them.

Traced walls must be horizontal or vertical, because every wall in the model is an
aligned box. A diagonal wall in the image cannot be traced yet. Rooms are rectangles,
so an L-shaped room is drawn as two rectangles.
