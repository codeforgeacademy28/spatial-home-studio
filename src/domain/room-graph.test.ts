import { describe, expect, it } from "vitest";
import { demoBuilding } from "./building";
import { buildRoomGraph, EXTERIOR_ROOM_ID, findRoomRoute, reachableRooms } from "./room-graph";

describe("deterministic room connectivity", () => {
  it("connects adjacent rooms only through explicit hosted internal doors", () => {
    const graph = buildRoomGraph(demoBuilding);
    expect(graph.connections.filter(edge => edge.kind === "door").map(edge => edge.id)).toEqual(["door:g-door-internal", "door:u-door-internal"]);
    expect(graph.adjacency.get("g-room-west")).toContain("g-room-east");
    expect(graph.adjacency.get("u-room-west")).toContain("u-room-east");
    expect(graph.connections).toContainEqual({ id: "exterior:g-door-main", fromRoomId: "g-room-east", toRoomId: EXTERIOR_ROOM_ID, kind: "exterior", elementId: "g-door-main" });
    expect(graph.adjacency.get("g-room-east")).toContain(EXTERIOR_ROOM_ID);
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
    expect(findRoomRoute(graph, "g-room-west", EXTERIOR_ROOM_ID)).toEqual(["g-room-west", "g-room-east", EXTERIOR_ROOM_ID]);
  });
});