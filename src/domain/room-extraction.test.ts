import { describe, expect, it } from "vitest";
import { demoBuilding, type BuildingModel } from "./building";
import { extractRoomsFromWallTopology, resolveRoomSpaces, validateLevelRoomCoverage } from "./room-extraction";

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
  it("normalizes nested disconnected wall loops into a courtyard hole and validates its explicit target", () => {
    const rectangleWalls = (prefix: string, left: number, bottom: number, right: number, top: number) => {
      const points = [[left, bottom], [right, bottom], [right, top], [left, top]] as const;
      return points.map((start, index) => ({
        ...demoBuilding.walls[0],
        id: `${prefix}-${index + 1}`,
        levelId: "ground",
        start,
        end: points[(index + 1) % points.length],
      }));
    };
    const building: BuildingModel = {
      ...demoBuilding,
      levels: [{
        ...demoBuilding.levels[0],
        roomCoverageTarget: [{
          outer: [[0, 0], [10, 0], [10, 10], [0, 10]],
          holes: [[[3, 3], [3, 7], [7, 7], [7, 3]]],
        }],
      }],
      walls: [
        ...rectangleWalls("outer", 0, 0, 10, 10),
        ...rectangleWalls("courtyard", 3, 3, 7, 7),
      ],
      openings: [],
      stairs: [],
      rooms: [],
    };
    const result = extractRoomsFromWallTopology(building, "ground");
    expect(result.valid).toBe(true);
    expect(result.rooms).toHaveLength(1);
    expect(result.rooms[0].regions?.[0].holes).toHaveLength(1);
    expect(result.coverage?.targetArea).toBeCloseTo(84);
    expect(result.coverage?.uncoveredArea).toBeCloseTo(0);
  });

  it("checks authored room coverage per storey and does not infer missing floor targets", () => {
    const incomplete = {
      ...demoBuilding,
      rooms: demoBuilding.rooms.filter(room => room.id !== "g-room-east"),
    };
    const report = validateLevelRoomCoverage(incomplete, "ground");
    expect(report.source).toBe("authored");
    expect(report.valid).toBe(false);
    expect(report.coverage?.uncoveredArea).toBeCloseTo(40);

    const withoutTarget = {
      ...demoBuilding,
      levels: demoBuilding.levels.map(level => ({ ...level, roomCoverageTarget: undefined })),
    };
    expect(validateLevelRoomCoverage(withoutTarget, "ground").valid).toBeNull();
  });

  it("derives missing storeys independently when authored rooms exist on another storey", () => {
    const partial = { ...demoBuilding, rooms: [demoBuilding.rooms[0]] };
    const rooms = resolveRoomSpaces(partial);
    expect(rooms.filter(room => room.levelId === "ground")).toHaveLength(1);
    expect(rooms.filter(room => room.levelId === "first")).toHaveLength(2);
  });

});
