import { readFileSync } from "node:fs";
import { beforeEach, describe, expect, it } from "vitest";
import type { House } from "../src/model";
import { runTool } from "./tools";

let house: House;

beforeEach(() => {
  house = JSON.parse(readFileSync(new URL("../public/house.json", import.meta.url), "utf8")) as House;
});

describe("MCP tools", () => {
  it("lists rooms and their areas", () => {
    const result = runTool(house, "list_rooms", { level: "ground" });
    expect(result.isError).toBeUndefined();
    expect(result.text).toContain("Living Room");
    expect(result.text).toContain("m²");
  });

  it("renames a room and returns a new model", () => {
    const result = runTool(house, "update_room", { id: "living", name: "Lounge" });
    expect(result.model).toBeDefined();
    expect(result.model!.rooms.find((room) => room.id === "living")!.name).toBe("Lounge");
    expect(house.rooms.find((room) => room.id === "living")!.name).toBe("Living Room");
  });

  it("adds a wall on a level", () => {
    const result = runTool(house, "add_wall", { level: "ground", x0: 0.23, x1: 4.4, z0: 2.6, z1: 2.72 });
    expect(result.isError).toBeUndefined();
    expect(result.model!.walls.some((wall) => wall.id.startsWith("wall-"))).toBe(true);
  });

  it("rejects a wall on a missing level", () => {
    const result = runTool(house, "add_wall", { level: "attic", x0: 0, x1: 1, z0: 0, z1: 0.2 });
    expect(result.isError).toBe(true);
    expect(result.model).toBeUndefined();
  });

  it("cuts an opening into a wall", () => {
    const result = runTool(house, "add_opening", {
      wallId: "g-part1",
      type: "door",
      from: 1,
      to: 1.9,
    });
    expect(result.isError).toBeUndefined();
    const wall = result.model!.walls.find((item) => item.id === "g-part1")!;
    expect(wall.openings).toHaveLength(1);
  });

  it("rejects an opening outside the wall span", () => {
    const result = runTool(house, "add_opening", {
      wallId: "g-part1",
      type: "door",
      from: 4,
      to: 5,
    });
    expect(result.isError).toBe(true);
    expect(result.text).toContain("must sit between");
  });

  it("rejects overlapping openings", () => {
    const result = runTool(house, "add_opening", { wallId: "g-part1", type: "door", from: 1, to: 2 });
    const second = runTool(result.model!, "add_opening", { wallId: "g-part1", type: "window", from: 1.5, to: 2.5 });
    expect(second.isError).toBe(true);
    expect(second.text).toContain("overlaps");
  });

  it("adds furniture in the room level", () => {
    const result = runTool(house, "add_furniture", {
      room: "living",
      type: "chair",
      x: 1,
      z: 1,
      w: 0.5,
      d: 0.5,
      h: 0.9,
    });
    expect(result.isError).toBeUndefined();
    const item = result.model!.furniture.find((entry) => entry.type === "chair" && entry.x === 1);
    expect(item?.level).toBe("ground");
  });

  it("reports a clean model and an area total", () => {
    expect(runTool(house, "validate_house").text).toBe("The model is valid.");
    expect(runTool(house, "room_areas").text).toContain("Total");
  });

  it("replaces the whole model from a blueprint", () => {
    const next: House = {
      version: 1,
      name: "Traced house",
      units: "m",
      plot: { x0: -1, x1: 9, z0: -1, z1: 5 },
      levels: [{ id: "ground", name: "Ground floor", elevation: -0.05, floor: 0.15, ceiling: 3.15 }],
      walls: [{ id: "w1", level: "ground", x0: 0, x1: 8, z0: 0, z1: 0.15 }],
      rooms: [{ id: "r1", level: "ground", name: "Living", rects: [[0, 8, 0.15, 4]], finish: "oak" }],
      furniture: [],
      stairs: [],
    };
    const result = runTool(house, "replace_house", { house: next });
    expect(result.isError).toBeUndefined();
    expect(result.model!.name).toBe("Traced house");
    expect(result.model!.walls).toHaveLength(1);
  });

  it("rejects a full model that breaks the rules", () => {
    const result = runTool(house, "replace_house", { house: { levels: [], walls: [], rooms: [], plot: {} } });
    expect(result.isError).toBe(true);
    expect(result.model).toBeUndefined();
  });

  it("exports csv with a header", () => {
    const result = runTool(house, "export_house", { format: "csv" });
    expect(result.text.split("\n")[0]).toBe("id,name,level,area_m2");
  });

  it("adds and removes a room, taking its furniture with it", () => {
    const added = runTool(house, "add_room", { level: "ground", name: "Pantry", x0: 0.3, x1: 1.5, z0: 0.3, z1: 1.5 });
    expect(added.isError).toBeUndefined();
    const roomId = added.model!.rooms.find((room) => room.name === "Pantry")!.id;
    const withFurniture = runTool(added.model!, "add_furniture", { room: roomId, type: "shower", x: 1, z: 1, w: 0.4, d: 0.4, h: 0.1 });
    const removed = runTool(withFurniture.model!, "remove_room", { id: roomId });
    expect(removed.isError).toBeUndefined();
    expect(removed.model!.rooms.some((room) => room.id === roomId)).toBe(false);
    expect(removed.model!.furniture.some((item) => item.room === roomId)).toBe(false);
  });

  it("adds a stair between two real levels and rejects an unknown one", () => {
    const added = runTool(house, "add_stair", { from: "ground", to: "first", x0: 7, x1: 9, z0: 1, z1: 5, shape: "L", turn: "right" });
    expect(added.isError).toBeUndefined();
    const stair = added.model!.stairs.find((item) => item.shape === "L")!;
    expect(stair).toMatchObject({ from: "ground", to: "first", turn: "right" });
    expect(stair.risers).toBeGreaterThan(2);

    const bad = runTool(house, "add_stair", { from: "ground", to: "attic", x0: 0, x1: 1, z0: 0, z1: 1 });
    expect(bad.isError).toBe(true);

    const removed = runTool(added.model!, "remove_stair", { id: stair.id });
    expect(removed.model!.stairs.some((item) => item.id === stair.id)).toBe(false);
  });

  it("sets and removes a roof, rejecting a bad type", () => {
    const added = runTool(house, "set_roof", { type: "hip", pitch: 28, overhang: 0.5 });
    expect(added.isError).toBeUndefined();
    expect(added.model!.roof).toMatchObject({ type: "hip", pitch: 28, overhang: 0.5 });

    const bad = runTool(house, "set_roof", { type: "dome" });
    expect(bad.isError).toBe(true);

    const removed = runTool(added.model!, "remove_roof");
    expect(removed.model!.roof).toBeUndefined();
  });
});
