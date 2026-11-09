import { describe, expect, it } from "vitest";
import { demoBuilding } from "./building";
import { buildRoomGraph, EXTERIOR_ROOM_ID, findRoomRoute, pointInRoom, reachableRooms, roomContainingPoint } from "./room-graph";

describe("deterministic room connectivity", () => {
  it("supports concave room polygons instead of relying only on rectangular bounds", () => {
    const lRoom = { id: "l-room", levelId: "ground" as const, name: "L-shaped room", boundary: [[0, 0], [4, 0], [4, 1], [1, 1], [1, 4], [0, 4]] as const };
    expect(pointInRoom(0.5, 3, lRoom)).toBe(true);
    expect(pointInRoom(3, 3, lRoom)).toBe(false);
    expect(roomContainingPoint(0.5, 3, "ground", [lRoom])?.id).toBe("l-room");
  });
  it("resolves room identity on the selected storey when plan coordinates overlap", () => {
    expect(roomContainingPoint(7, 4, "ground", demoBuilding.rooms)?.id).toBe("g-room-east");
    expect(roomContainingPoint(7, 4, "first", demoBuilding.rooms)?.id).toBe("u-room-east");
  });

  it("connects adjacent rooms only through explicit hosted internal doors", () => {
    const graph = buildRoomGraph(demoBuilding);
    expect(graph.connections.filter(edge => edge.kind === "door").map(edge => edge.id)).toEqual(["door:g-door-internal", "door:u-door-internal"]);
    expect(graph.adjacency.get("g-room-west")).toContain("g-room-east");
    expect(graph.adjacency.get("u-room-west")).toContain("u-room-east");
    expect(graph.connections).toContainEqual({ id: "exterior:g-door-main", fromRoomId: "g-room-west", toRoomId: EXTERIOR_ROOM_ID, kind: "exterior", elementId: "g-door-main" });
    expect(graph.adjacency.get("g-room-west")).toContain(EXTERIOR_ROOM_ID);
  });

  it("connects the two storeys through the modeled stair flight", () => {
    const graph = buildRoomGraph(demoBuilding);
    expect(graph.connections).toContainEqual({ id: "stair:g-stair-main", fromRoomId: "g-room-east", toRoomId: "u-room-east", kind: "stair", elementId: "g-stair-main" });
  });

  it("computes deterministic reachability across doors and stairs", () => {
    const graph = buildRoomGraph(demoBuilding);
    expect(reachableRooms(graph, "g-room-west")).toEqual(["exterior", "g-room-east", "g-room-west", "u-room-east", "u-room-west"]);
    expect(reachableRooms(graph, "missing-room")).toEqual([]);
    expect(findRoomRoute(graph, "g-room-west", "u-room-west")).toEqual(["g-room-west", "g-room-east", "u-room-east", "u-room-west"]);
    expect(findRoomRoute(graph, "g-room-west", "missing-room")).toBeNull();
    expect(findRoomRoute(graph, "g-room-west", EXTERIOR_ROOM_ID)).toEqual(["g-room-west", EXTERIOR_ROOM_ID]);
  });
  it("respects holes and multiple disjoint regions in one room", () => {
    const multiRegionRoom = {
      id: "courtyard-house",
      levelId: "ground",
      name: "Courtyard house",
      regions: [
        {
          outer: [[0, 0], [4, 0], [4, 4], [0, 4]],
          holes: [[[1, 1], [1, 3], [3, 3], [3, 1]]],
        },
        {
          outer: [[5, 0], [7, 0], [7, 2], [5, 2]],
          holes: [],
        },
      ] as const,
    };
    expect(pointInRoom(0.5, 0.5, multiRegionRoom)).toBe(true);
    expect(pointInRoom(2, 2, multiRegionRoom)).toBe(false);
    expect(pointInRoom(1, 2, multiRegionRoom)).toBe(false);
    expect(pointInRoom(6, 1, multiRegionRoom)).toBe(true);
    expect(pointInRoom(4.5, 1, multiRegionRoom)).toBe(false);
  });

});