import {
  DEFAULT_HEAD,
  DEFAULT_SILL,
  levelOf,
  roomArea,
  roomsOfLevel,
  ROOF_TYPES,
  STAIR_SHAPES,
  wallHeight,
  wallSpan,
  type House,
  type Opening,
  type OpeningType,
  type RoofType,
} from "../src/model";
import { validateHouse } from "../src/model";

export const AGENT_GUIDE = `# Spatial Home Studio — agent guide

The house is one JSON file: public/house.json. Units are metres.
Axes: x runs left to right, z runs front (0, the street) to back (13), y is up.

Rules:
1. Read the model first with get_house or list_rooms.
2. Change one thing per call. Every tool validates the whole model before it saves.
3. Walls are axis-aligned boxes. The long axis is the wall's span, and every
   opening position is an absolute world coordinate on that span.
4. An opening must sit inside its host wall and must not overlap another opening
   on the same wall.
5. A room needs at least one rectangle. Furniture must name an existing room and
   its level must match that room's level.
6. A stair's "to" level must be higher than its "from" level. shape "L" or "U"
   bends the stair with one landing; it falls back to straight when the footprint
   is too small. Removing a stair does not reopen the floor hole over it.
7. A roof sits on one level's ceiling (the highest level with walls or rooms, by
   default) and covers that level's walls. flat is a slab, with a parapet height
   above 0 making it a walkable terrace; gable, hip and shed are pitched roofs
   with a pitch in degrees.
8. Never invent dimensions. If the user gives no size, ask, or say that the value
   is a concept and mark it in the room note.

Useful calls: validate_house after a batch, room_areas for an area schedule,
export_house for JSON or a CSV area table.

Building from a blueprint: read the plan, then send the whole model once with
replace_house. It takes levels, walls, rooms, openings, stairs and furniture in
the canonical shape. Keep walls axis-aligned and openings inside their wall.
The browser app shows the new model after a reload.`;

export interface ToolDefinition {
  name: string;
  description: string;
  inputSchema: {
    type: "object";
    properties: Record<string, { type: string; description: string }>;
    required?: string[];
  };
}

const n = (value: unknown, field: string): number => {
  const number = Number(value);
  if (!Number.isFinite(number)) throw new Error(`${field} must be a number.`);
  return number;
};
const s = (value: unknown, field: string): string => {
  if (typeof value !== "string" || !value.trim()) throw new Error(`${field} must be a non-empty string.`);
  return value.trim();
};

const clone = (house: House): House => structuredClone(house);

const uniqueId = (prefix: string, existing: { id: string }[]): string => {
  let index = existing.length + 1;
  while (existing.some((item) => item.id === `${prefix}-${index}`)) index++;
  return `${prefix}-${index}`;
};

export interface ToolOutcome {
  text: string;
  model?: House;
  isError?: boolean;
}

export const TOOLS: ToolDefinition[] = [
  {
    name: "get_house",
    description: "Return the whole canonical house model as JSON.",
    inputSchema: { type: "object", properties: {} },
  },
  {
    name: "list_rooms",
    description: "List rooms with id, name, level, size and area.",
    inputSchema: {
      type: "object",
      properties: { level: { type: "string", description: "Optional level id: ground, first or roof." } },
    },
  },
  {
    name: "get_room",
    description: "Return one room as JSON.",
    inputSchema: {
      type: "object",
      properties: { id: { type: "string", description: "Room id." } },
      required: ["id"],
    },
  },
  {
    name: "update_room",
    description: "Rename a room, change its floor finish or set its note.",
    inputSchema: {
      type: "object",
      properties: {
        id: { type: "string", description: "Room id." },
        name: { type: "string", description: "New name." },
        finish: { type: "string", description: "Finish key: oak, warm, marble, kitchen, bath, terrace, grass, concrete." },
        note: { type: "string", description: "Short description." },
      },
      required: ["id"],
    },
  },
  {
    name: "update_level",
    description: "Change a level floor or ceiling height in metres.",
    inputSchema: {
      type: "object",
      properties: {
        id: { type: "string", description: "Level id." },
        floor: { type: "number", description: "Finished floor height in metres." },
        ceiling: { type: "number", description: "Ceiling height in metres." },
      },
      required: ["id"],
    },
  },
  {
    name: "add_wall",
    description: "Add an axis-aligned wall to a level. The long side is the wall span.",
    inputSchema: {
      type: "object",
      properties: {
        level: { type: "string", description: "Level id." },
        x0: { type: "number", description: "Start x in metres." },
        x1: { type: "number", description: "End x in metres." },
        z0: { type: "number", description: "Start z in metres." },
        z1: { type: "number", description: "End z in metres." },
        material: { type: "string", description: "render, paint, concrete or glass." },
        height: { type: "number", description: "Wall height in metres. Default: ceiling - floor." },
      },
      required: ["level", "x0", "x1", "z0", "z1"],
    },
  },
  {
    name: "remove_wall",
    description: "Remove a wall and its openings.",
    inputSchema: {
      type: "object",
      properties: { id: { type: "string", description: "Wall id." } },
      required: ["id"],
    },
  },
  {
    name: "add_opening",
    description: "Cut a door, window or arch into a wall. Positions are absolute world coordinates on the wall span.",
    inputSchema: {
      type: "object",
      properties: {
        wallId: { type: "string", description: "Host wall id." },
        type: { type: "string", description: "door, window or arch." },
        from: { type: "number", description: "Start on the wall span, in metres." },
        to: { type: "number", description: "End on the wall span, in metres." },
        sill: { type: "number", description: "Sill height above the floor, in metres." },
        head: { type: "number", description: "Opening head above the floor, in metres." },
      },
      required: ["wallId", "type", "from", "to"],
    },
  },
  {
    name: "remove_opening",
    description: "Remove one opening from a wall.",
    inputSchema: {
      type: "object",
      properties: {
        wallId: { type: "string", description: "Host wall id." },
        openingId: { type: "string", description: "Opening id." },
      },
      required: ["wallId", "openingId"],
    },
  },
  {
    name: "add_room",
    description: "Add a rectangular room to a level.",
    inputSchema: {
      type: "object",
      properties: {
        level: { type: "string", description: "Level id." },
        name: { type: "string", description: "Room name." },
        x0: { type: "number", description: "Start x in metres." },
        x1: { type: "number", description: "End x in metres." },
        z0: { type: "number", description: "Start z in metres." },
        z1: { type: "number", description: "End z in metres." },
        finish: { type: "string", description: "Floor finish key: oak, warm, marble, kitchen, bath, terrace, grass, concrete." },
      },
      required: ["level", "name", "x0", "x1", "z0", "z1"],
    },
  },
  {
    name: "remove_room",
    description: "Remove a room. Furniture left pointing at it is removed too.",
    inputSchema: {
      type: "object",
      properties: { id: { type: "string", description: "Room id." } },
      required: ["id"],
    },
  },
  {
    name: "add_stair",
    description: "Add a stair footprint that climbs from one level to the level above it.",
    inputSchema: {
      type: "object",
      properties: {
        from: { type: "string", description: "Lower level id." },
        to: { type: "string", description: "Upper level id. Must be higher than the lower level." },
        x0: { type: "number", description: "Start x in metres." },
        x1: { type: "number", description: "End x in metres." },
        z0: { type: "number", description: "Start z in metres." },
        z1: { type: "number", description: "End z in metres." },
        shape: { type: "string", description: "straight (default), L or U. Falls back to straight when the footprint is too small to bend." },
        turn: { type: "string", description: "left (default) or right. Only used by an L stair." },
        flip: { type: "string", description: "'true' to climb from z0 toward z1 instead of the default z1 toward z0." },
        risers: { type: "number", description: "Number of risers. Default: about 18 cm each." },
      },
      required: ["from", "to", "x0", "x1", "z0", "z1"],
    },
  },
  {
    name: "remove_stair",
    description: "Remove a stair.",
    inputSchema: {
      type: "object",
      properties: { id: { type: "string", description: "Stair id." } },
      required: ["id"],
    },
  },
  {
    name: "set_roof",
    description: "Add or replace the roof over a level. Defaults to the highest level with walls or rooms.",
    inputSchema: {
      type: "object",
      properties: {
        type: { type: "string", description: "flat, gable, hip or shed." },
        level: { type: "string", description: "Level id the roof sits on. Default: the highest level in use." },
        pitch: { type: "number", description: "Slope in degrees, 3 to 60. Ignored for a flat roof." },
        overhang: { type: "number", description: "How far the roof reaches past the walls, in metres, 0 to 3." },
        parapet: { type: "number", description: "Flat roofs only: parapet height in metres, 0 to 2. Above 0 the roof is walkable." },
        ridge: { type: "string", description: "x or z: which way the ridge of a gable or hip roof runs. Default: along the longer side." },
        high: { type: "string", description: "Shed roofs only: the high side, x0, x1, z0 or z1. Default z1." },
        material: { type: "string", description: "roofTile, roofDark, metal or concrete." },
      },
      required: ["type"],
    },
  },
  {
    name: "remove_roof",
    description: "Remove the roof.",
    inputSchema: { type: "object", properties: {} },
  },
  {
    name: "add_furniture",
    description: "Place a furniture block in a room. The position is the centre.",
    inputSchema: {
      type: "object",
      properties: {
        room: { type: "string", description: "Room id." },
        type: { type: "string", description: "bed, sofa, chair, table, wardrobe, counter, fridge, wc, basin, shower, media, tank or planter." },
        x: { type: "number", description: "Centre x in metres." },
        z: { type: "number", description: "Centre z in metres." },
        w: { type: "number", description: "Width in metres." },
        d: { type: "number", description: "Depth in metres." },
        h: { type: "number", description: "Height in metres." },
      },
      required: ["room", "type", "x", "z", "w", "d", "h"],
    },
  },
  {
    name: "remove_furniture",
    description: "Remove one furniture item.",
    inputSchema: {
      type: "object",
      properties: { id: { type: "string", description: "Furniture id." } },
      required: ["id"],
    },
  },
  {
    name: "replace_house",
    description:
      "Replace the whole model in one call. Use it to build a house from a blueprint. The whole model is validated before it saves.",
    inputSchema: {
      type: "object",
      properties: {
        house: { type: "object", description: "Full house model: name, plot, levels, walls, rooms, furniture, stairs." },
      },
      required: ["house"],
    },
  },
  {
    name: "validate_house",
    description: "Run every model check and list the problems.",
    inputSchema: { type: "object", properties: {} },
  },
  {
    name: "room_areas",
    description: "Return the room area schedule with a total per level.",
    inputSchema: { type: "object", properties: {} },
  },
  {
    name: "export_house",
    description: "Export the house as JSON or as a CSV room-area table.",
    inputSchema: {
      type: "object",
      properties: { format: { type: "string", description: "json or csv." } },
      required: ["format"],
    },
  },
];

function commit(model: House, text: string): ToolOutcome {
  const issues = validateHouse(model);
  if (issues.length) {
    return { isError: true, text: `Rejected, nothing was saved.\n- ${issues.join("\n- ")}` };
  }
  return { model, text };
}

function findRoom(house: House, id: string) {
  const room = house.rooms.find((item) => item.id === id);
  if (!room) throw new Error(`Unknown room: ${id}`);
  return room;
}

function findWall(house: House, id: string) {
  const wall = house.walls.find((item) => item.id === id);
  if (!wall) throw new Error(`Unknown wall: ${id}`);
  return wall;
}

export function runTool(house: House, name: string, args: Record<string, unknown> = {}): ToolOutcome {
  try {
    switch (name) {
      case "get_house":
        return { text: JSON.stringify(house, null, 2) };

      case "list_rooms": {
        const level = typeof args.level === "string" ? args.level : undefined;
        const rooms = level ? roomsOfLevel(house, level) : house.rooms;
        const lines = rooms.map((room) => {
          const [x0, x1, z0, z1] = room.rects[0];
          return `${room.id} | ${room.name} | ${room.level} | ${(x1 - x0).toFixed(1)} × ${(z1 - z0).toFixed(1)} m | ${roomArea(room).toFixed(1)} m²`;
        });
        return { text: lines.length ? lines.join("\n") : "No rooms on that level." };
      }

      case "get_room": {
        const room = findRoom(house, s(args.id, "id"));
        return { text: JSON.stringify(room, null, 2) };
      }

      case "update_room": {
        const next = clone(house);
        const room = findRoom(next, s(args.id, "id"));
        if (typeof args.name === "string") room.name = s(args.name, "name");
        if (typeof args.finish === "string") room.finish = s(args.finish, "finish");
        if (typeof args.note === "string") room.note = args.note;
        return commit(next, `Updated room ${room.id}: ${room.name}.`);
      }

      case "update_level": {
        const next = clone(house);
        const level = levelOf(next, s(args.id, "id"));
        if (args.floor !== undefined) level.floor = n(args.floor, "floor");
        if (args.ceiling !== undefined) level.ceiling = n(args.ceiling, "ceiling");
        return commit(next, `Updated ${level.name}: floor ${level.floor} m, ceiling ${level.ceiling} m.`);
      }

      case "add_wall": {
        const next = clone(house);
        const level = s(args.level, "level");
        levelOf(next, level);
        const wall = {
          id: uniqueId("wall", next.walls),
          level,
          x0: n(args.x0, "x0"),
          x1: n(args.x1, "x1"),
          z0: n(args.z0, "z0"),
          z1: n(args.z1, "z1"),
          material: typeof args.material === "string" ? args.material : "paint",
          height: args.height === undefined ? undefined : n(args.height, "height"),
          openings: [],
        };
        next.walls.push(wall);
        return commit(next, `Added wall ${wall.id} on ${level}.`);
      }

      case "add_room": {
        const next = clone(house);
        const level = s(args.level, "level");
        levelOf(next, level);
        const room = {
          id: uniqueId("room", next.rooms),
          level,
          name: s(args.name, "name"),
          rects: [[n(args.x0, "x0"), n(args.x1, "x1"), n(args.z0, "z0"), n(args.z1, "z1")]],
          finish: typeof args.finish === "string" ? args.finish : "oak",
        };
        next.rooms.push(room);
        return commit(next, `Added room ${room.id}: ${room.name} on ${level}.`);
      }

      case "remove_room": {
        const next = clone(house);
        const id = s(args.id, "id");
        findRoom(next, id);
        next.rooms = next.rooms.filter((room) => room.id !== id);
        next.furniture = next.furniture.filter((item) => item.room !== id);
        return commit(next, `Removed room ${id}.`);
      }

      case "add_stair": {
        const next = clone(house);
        const from = s(args.from, "from");
        const to = s(args.to, "to");
        levelOf(next, from);
        levelOf(next, to);
        const shape = typeof args.shape === "string" ? args.shape : undefined;
        if (shape && shape !== "straight" && !STAIR_SHAPES.includes(shape as "L" | "U")) throw new Error("shape must be straight, L or U.");
        const stair = {
          id: uniqueId("stair", next.stairs),
          from,
          to,
          x0: n(args.x0, "x0"),
          x1: n(args.x1, "x1"),
          z0: n(args.z0, "z0"),
          z1: n(args.z1, "z1"),
          risers: args.risers === undefined ? Math.max(3, Math.round((levelOf(next, to).floor - levelOf(next, from).floor) / 0.18)) : Math.round(n(args.risers, "risers")),
          ...(shape && shape !== "straight" ? { shape: shape as "L" | "U" } : {}),
          ...(args.turn === "right" ? { turn: "right" as const } : {}),
          ...(args.flip === "true" || args.flip === true ? { flip: true } : {}),
        };
        next.stairs.push(stair);
        return commit(next, `Added stair ${stair.id} from ${from} to ${to}.`);
      }

      case "remove_stair": {
        const next = clone(house);
        const id = s(args.id, "id");
        if (!next.stairs.some((stair) => stair.id === id)) throw new Error(`Unknown stair: ${id}`);
        next.stairs = next.stairs.filter((stair) => stair.id !== id);
        return commit(next, `Removed stair ${id}.`);
      }

      case "set_roof": {
        const next = clone(house);
        const type = s(args.type, "type") as RoofType;
        if (!ROOF_TYPES.includes(type)) throw new Error("type must be flat, gable, hip or shed.");
        if (typeof args.level === "string") levelOf(next, args.level);
        next.roof = {
          type,
          ...(typeof args.level === "string" ? { level: args.level } : {}),
          ...(args.pitch !== undefined ? { pitch: n(args.pitch, "pitch") } : {}),
          ...(args.overhang !== undefined ? { overhang: n(args.overhang, "overhang") } : {}),
          ...(args.parapet !== undefined ? { parapet: n(args.parapet, "parapet") } : {}),
          ...(args.ridge === "x" || args.ridge === "z" ? { ridge: args.ridge } : {}),
          ...(typeof args.high === "string" ? { high: args.high as "x0" | "x1" | "z0" | "z1" } : {}),
          ...(typeof args.material === "string" ? { material: args.material } : {}),
        };
        return commit(next, `Set a ${type} roof.`);
      }

      case "remove_roof": {
        const next = clone(house);
        delete next.roof;
        return commit(next, "Removed the roof.");
      }

      case "remove_wall": {
        const next = clone(house);
        const id = s(args.id, "id");
        findWall(next, id);
        next.walls = next.walls.filter((wall) => wall.id !== id);
        return commit(next, `Removed wall ${id}.`);
      }

      case "add_opening": {
        const next = clone(house);
        const wall = findWall(next, s(args.wallId, "wallId"));
        const type = s(args.type, "type") as OpeningType;
        if (!["door", "window", "arch"].includes(type)) throw new Error("type must be door, window or arch.");
        const opening: Opening = {
          id: uniqueId(`${wall.id}-opening`, wall.openings ?? []),
          type,
          from: n(args.from, "from"),
          to: n(args.to, "to"),
          sill: args.sill === undefined ? DEFAULT_SILL[type] : n(args.sill, "sill"),
          head: args.head === undefined ? DEFAULT_HEAD[type] : n(args.head, "head"),
        };
        const [spanStart, spanEnd] = wallSpan(wall);
        if (opening.from < spanStart || opening.to > spanEnd) {
          throw new Error(`Opening must sit between ${spanStart} and ${spanEnd} on wall ${wall.id}.`);
        }
        const head = opening.head ?? DEFAULT_HEAD[type];
        if (head > wallHeight(next, wall)) {
          throw new Error(`Head is above the wall top (${wallHeight(next, wall)} m).`);
        }
        wall.openings = [...(wall.openings ?? []), opening];
        return commit(next, `Added ${type} ${opening.id} to ${wall.id}.`);
      }

      case "remove_opening": {
        const next = clone(house);
        const wall = findWall(next, s(args.wallId, "wallId"));
        const openingId = s(args.openingId, "openingId");
        const before = wall.openings?.length ?? 0;
        wall.openings = (wall.openings ?? []).filter((opening) => opening.id !== openingId);
        if (wall.openings.length === before) throw new Error(`Opening ${openingId} is not on wall ${wall.id}.`);
        return commit(next, `Removed opening ${openingId} from ${wall.id}.`);
      }

      case "add_furniture": {
        const next = clone(house);
        const room = findRoom(next, s(args.room, "room"));
        const item = {
          id: uniqueId("item", next.furniture),
          level: room.level,
          room: room.id,
          type: s(args.type, "type"),
          x: n(args.x, "x"),
          z: n(args.z, "z"),
          w: n(args.w, "w"),
          d: n(args.d, "d"),
          h: n(args.h, "h"),
        };
        next.furniture.push(item);
        return commit(next, `Added ${item.type} ${item.id} in ${room.name}.`);
      }

      case "remove_furniture": {
        const next = clone(house);
        const id = s(args.id, "id");
        if (!next.furniture.some((item) => item.id === id)) throw new Error(`Unknown furniture: ${id}`);
        next.furniture = next.furniture.filter((item) => item.id !== id);
        return commit(next, `Removed furniture ${id}.`);
      }

      case "replace_house": {
        if (!args.house || typeof args.house !== "object") throw new Error("house must be a JSON object.");
        const model = structuredClone(args.house) as House;
        for (const key of ["levels", "walls", "rooms"] as const) {
          if (!Array.isArray(model[key])) throw new Error(`house.${key} must be an array.`);
        }
        model.version = 1;
        model.units = "m";
        model.furniture = Array.isArray(model.furniture) ? model.furniture : [];
        model.stairs = Array.isArray(model.stairs) ? model.stairs : [];
        if (typeof model.name !== "string" || !model.name.trim()) model.name = "House";
        if (!model.plot || typeof model.plot !== "object") throw new Error("house.plot is required.");
        return commit(
          model,
          `Replaced the model: ${model.levels.length} levels, ${model.walls.length} walls, ${model.rooms.length} rooms, ${model.furniture.length} items.`,
        );
      }

      case "validate_house": {
        const issues = validateHouse(house);
        return { text: issues.length ? `Problems:\n- ${issues.join("\n- ")}` : "The model is valid." };
      }

      case "room_areas": {
        const lines: string[] = [];
        let total = 0;
        for (const level of house.levels) {
          const rooms = roomsOfLevel(house, level.id);
          if (!rooms.length) continue;
          const sum = rooms.reduce((value, room) => value + roomArea(room), 0);
          total += sum;
          lines.push(`## ${level.name} — ${sum.toFixed(1)} m²`);
          for (const room of rooms) lines.push(`${room.id} | ${room.name} | ${roomArea(room).toFixed(1)} m²`);
        }
        lines.push(`Total — ${total.toFixed(1)} m²`);
        return { text: lines.join("\n") };
      }

      case "export_house": {
        const format = s(args.format, "format");
        if (format === "json") return { text: JSON.stringify(house, null, 2) };
        if (format !== "csv") throw new Error("format must be json or csv.");
        const rows = ["id,name,level,area_m2"];
        for (const room of house.rooms) rows.push(`${room.id},${JSON.stringify(room.name)},${room.level},${roomArea(room).toFixed(3)}`);
        return { text: rows.join("\n") };
      }

      default:
        throw new Error(`Unknown tool: ${name}`);
    }
  } catch (error) {
    return { isError: true, text: error instanceof Error ? error.message : String(error) };
  }
}
