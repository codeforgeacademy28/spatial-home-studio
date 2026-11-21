import { describe, expect, it } from "vitest";
import { demoBuilding } from "./building";
import { assignNestedBoundaryRingsToRooms, extractRoomsFromWallTopology, resolveRoomSpaces, validateBuildingLevelRoomCoverage, validateLevelRoomCoverage } from "./room-extraction";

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

  it("validates authored rooms against an explicit per-storey usable floor domain", () => {
    const building = {
      ...demoBuilding,
      levels: demoBuilding.levels.map(level => level.id === "ground"
        ? { ...level, floorRegions: [{
            outer: [[0, 0], [10, 0], [10, 8], [0, 8]] as const,
            holes: [],
          }] }
        : level),
    };
    const report = validateBuildingLevelRoomCoverage(building, "ground");
    expect(report.valid).toBe(true);
    expect(report.targetArea).toBeCloseTo(80);
    expect(report.assignedUnionArea).toBeCloseTo(80);
    expect(report.uncoveredArea).toBeCloseTo(0);
  });

  it("refuses to guess a storey's target boundary from wall or room bounds", () => {
    expect(() => validateBuildingLevelRoomCoverage(demoBuilding, "ground"))
      .toThrow(/no explicit usable floor boundary/);
    expect(() => validateBuildingLevelRoomCoverage(demoBuilding, "unknown"))
      .toThrow(/Unknown storey/);
  });

  it("reports uncovered area against the explicit target when one authored room is missing", () => {
    const building = {
      ...demoBuilding,
      levels: demoBuilding.levels.map(level => level.id === "ground"
        ? { ...level, floorRegions: [{
            outer: [[0, 0], [10, 0], [10, 8], [0, 8]] as const,
            holes: [],
          }] }
        : level),
      rooms: demoBuilding.rooms.filter(room => room.id !== "g-room-east"),
    };
    const report = validateBuildingLevelRoomCoverage(building, "ground");
    expect(report.valid).toBe(false);
    expect(report.uncoveredArea).toBeCloseTo(40);
    expect(report.issues.map(issue => issue.code)).toContain("UNCOVERED_AREA");
  });

  it("assigns nested islands explicitly and groups disjoint regions into one semantic room", () => {
    const rings = [
      { id: "outer-a", points: [{ x: 0, y: 0 }, { x: 10, y: 0 }, { x: 10, y: 10 }, { x: 0, y: 10 }] },
      { id: "courtyard-a", points: [{ x: 2, y: 2 }, { x: 2, y: 8 }, { x: 8, y: 8 }, { x: 8, y: 2 }] },
      { id: "island-a", points: [{ x: 4, y: 4 }, { x: 6, y: 4 }, { x: 6, y: 6 }, { x: 4, y: 6 }] },
      { id: "outer-b", points: [{ x: 20, y: 0 }, { x: 24, y: 0 }, { x: 24, y: 4 }, { x: 20, y: 4 }] },
    ];
    const rooms = assignNestedBoundaryRingsToRooms("ground", rings, {
      "outer-a": { roomId: "suite", name: "Suite" },
      "outer-b": { roomId: "suite", name: "Suite" },
      "island-a": { roomId: "garden-room", name: "Garden room" },
    });
    expect(rooms.map(room => room.id)).toEqual(["garden-room", "suite"]);
    const suite = rooms.find(room => room.id === "suite")!;
    expect(suite.regions).toHaveLength(2);
    expect(suite.regions?.[0].holes).toHaveLength(1);
    const islandRoom = rooms.find(room => room.id === "garden-room")!;
    expect(islandRoom.regions).toHaveLength(1);
    expect(islandRoom.regions?.[0].holes).toHaveLength(0);
  });

  it("requires explicit semantic assignment for every outer ring and rejects conflicting names", () => {
    const rings = [
      { id: "outer-a", points: [{ x: 0, y: 0 }, { x: 4, y: 0 }, { x: 4, y: 4 }, { x: 0, y: 4 }] },
      { id: "outer-b", points: [{ x: 8, y: 0 }, { x: 12, y: 0 }, { x: 12, y: 4 }, { x: 8, y: 4 }] },
    ];
    expect(() => assignNestedBoundaryRingsToRooms("ground", rings, {
      "outer-a": { roomId: "suite", name: "Suite" },
    })).toThrow(/Missing semantic room assignment/);
    expect(() => assignNestedBoundaryRingsToRooms("ground", rings, {
      "outer-a": { roomId: "suite", name: "Suite" },
      "outer-b": { roomId: "suite", name: "Annex" },
    })).toThrow(/Conflicting names/);
  });
});




describe("integrated nested room topology and per-storey coverage", () => {
  it("normalizes adjacent bounded room faces while preserving their shared wall edge", () => {
    const result = extractRoomsFromWallTopology({ ...demoBuilding, rooms: [] }, "ground");
    expect(result.valid).toBe(true);
    expect(result.rooms).toHaveLength(2);
    expect(result.rooms.every(room => room.regions?.length === 1)).toBe(true);
    expect(result.rooms.every(room => room.regions?.[0].holes.length === 0)).toBe(true);
  });

  it("derives a courtyard hole from nested wall loops and checks the explicit floor domain", () => {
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
    const target = [{
      outer: [[0, 0], [10, 0], [10, 10], [0, 10]] as const,
      holes: [[[3, 3], [3, 7], [7, 7], [7, 3]] as const],
    }];
    const building = {
      ...demoBuilding,
      levels: [{ ...demoBuilding.levels[0], floorRegions: target }],
      walls: [
        ...rectangleWalls("outer", 0, 0, 10, 10),
        ...rectangleWalls("courtyard", 3, 3, 7, 7),
      ],
      rooms: [],
      stairs: [],
      openings: [],
    };
    const result = extractRoomsFromWallTopology(building, "ground");
    expect(result.valid).toBe(true);
    expect(result.rooms).toHaveLength(1);
    expect(result.rooms[0].regions?.[0].holes).toHaveLength(1);
    expect(result.coverage?.targetArea).toBeCloseTo(84);
    expect(result.coverage?.uncoveredArea).toBeCloseTo(0);
  });

  it("derives rooms independently on storeys without authored spaces", () => {
    const partial = { ...demoBuilding, rooms: [demoBuilding.rooms[0]] };
    const rooms = resolveRoomSpaces(partial);
    expect(rooms.filter(room => room.levelId === "ground")).toEqual([demoBuilding.rooms[0]]);
    expect(rooms.filter(room => room.levelId === "first")).toHaveLength(2);
    expect(rooms.filter(room => room.levelId === "first").every(room => room.id.startsWith("topology:"))).toBe(true);
  });

  it("reports authored coverage and does not infer a missing floor domain", () => {
    const floorRegions = [{
      outer: [[0, 0], [10, 0], [10, 8], [0, 8]] as const,
      holes: [],
    }];
    const building = {
      ...demoBuilding,
      levels: demoBuilding.levels.map(level => level.id === "ground" ? { ...level, floorRegions } : level),
    };
    const result = validateLevelRoomCoverage(building, "ground");
    expect(result.source).toBe("authored");
    expect(result.valid).toBe(true);
    expect(result.coverage?.targetArea).toBeCloseTo(80);

    const notChecked = validateLevelRoomCoverage(demoBuilding, "ground");
    expect(notChecked.valid).toBeNull();
    expect(notChecked.coverage).toBeUndefined();
  });

  it("uses topology-derived rooms for a storey with no authored rooms when checking coverage", () => {
    const floorRegions = [{
      outer: [[0, 0], [8, 0], [8, 6], [0, 6]] as const,
      holes: [],
    }];
    const building = {
      ...demoBuilding,
      levels: demoBuilding.levels.map(level => level.id === "first" ? { ...level, floorRegions } : level),
      rooms: demoBuilding.rooms.filter(room => room.levelId === "ground"),
    };
    const result = validateLevelRoomCoverage(building, "first");
    expect(result.source).toBe("topology");
    expect(result.valid).toBe(true);
    expect(result.rooms).toHaveLength(2);
    expect(result.coverage?.uncoveredArea).toBeCloseTo(0);
  });
});
