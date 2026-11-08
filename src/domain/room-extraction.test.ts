import { describe, expect, it } from "vitest";
import { demoBuilding } from "./building";
import { extractRoomsFromWallTopology, resolveRoomSpaces } from "./room-extraction";

describe("wall-topology room extraction", () => {
  it("extracts the bounded rooms from each demo storey's wall graph", () => {
    const ground = extractRoomsFromWallTopology(demoBuilding, "ground");
    const first = extractRoomsFromWallTopology(demoBuilding, "first");
    expect(ground.valid).toBe(true);
    expect(first.valid).toBe(true);
    expect(ground.rooms).toHaveLength(2);
    expect(first.rooms).toHaveLength(2);
    expect(ground.rooms.map(room => room.levelId)).toEqual(["ground", "ground"]);
    expect(ground.rooms.map(room => room.boundary?.length)).toEqual([4, 4]);
  });

  it("uses stable generated IDs and output regardless of wall input order", () => {
    const reversed = { ...demoBuilding, walls: [...demoBuilding.walls].reverse(), rooms: [] };
    expect(resolveRoomSpaces({ ...demoBuilding, rooms: [] })).toEqual(resolveRoomSpaces(reversed));
  });

  it("derives spaces only when no authored spaces exist", () => {
    expect(resolveRoomSpaces(demoBuilding).map(room => room.id)).toEqual(demoBuilding.rooms.map(room => room.id));
    const derived = resolveRoomSpaces({ ...demoBuilding, rooms: [] });
    expect(derived).toHaveLength(4);
    expect(derived.every(room => room.id.startsWith("topology:"))).toBe(true);
  });

  it("rejects extraction for overlapping or degenerate wall networks", () => {
    const invalid = {
      ...demoBuilding,
      rooms: [],
      walls: [
        { ...demoBuilding.walls[0], id: "overlap-a", start: [0, 0] as const, end: [4, 0] as const },
        { ...demoBuilding.walls[1], id: "overlap-b", start: [2, 0] as const, end: [6, 0] as const },
      ],
    };
    const result = extractRoomsFromWallTopology(invalid, "ground");
    expect(result.valid).toBe(false);
    expect(result.rooms).toEqual([]);
    expect(result.issues.some(issue => issue.code === "OVERLAPPING_WALLS")).toBe(true);
  });
});
