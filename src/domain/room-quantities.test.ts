import { describe, expect, it } from "vitest";
import { demoBuilding } from "./building";
import { calculateRoomAreaSchedule } from "./room-quantities";

describe("deterministic room area schedule", () => {
  it("calculates authored room areas, perimeters and per-storey totals", () => {
    const result = calculateRoomAreaSchedule(demoBuilding);
    expect(result.totals.roomCount).toBe(4);
    expect(result.totals.floorArea).toBeCloseTo(10 * 8 + 8 * 6);
    expect(result.rows.find(row => row.roomId === "g-room-west")?.floorArea).toBeCloseTo(40);
    expect(result.rows.find(row => row.roomId === "g-room-west")?.boundaryPerimeter).toBeCloseTo(26);
    expect(result.levelTotals.find(row => row.levelId === "ground")?.floorArea).toBeCloseTo(80);
    expect(result.levelTotals.find(row => row.levelId === "first")?.floorArea).toBeCloseTo(48);
  });

  it("deducts courtyard holes while including their boundary in perimeter", () => {
    const building = {
      levels: demoBuilding.levels.slice(0, 1),
      rooms: [{
        id: "courtyard-room", levelId: "ground", name: "Courtyard room",
        regions: [{ outer: [[0, 0], [10, 0], [10, 10], [0, 10]] as const,
          holes: [[[2, 2], [2, 4], [4, 4], [4, 2]] as const] }],
      }],
    };
    const result = calculateRoomAreaSchedule(building);
    expect(result.rows[0].floorArea).toBeCloseTo(96);
    expect(result.rows[0].boundaryPerimeter).toBeCloseTo(48);
    expect(result.totals.holeCount).toBe(1);
  });

  it("supports disjoint regions and legacy single-boundary rooms", () => {
    const building = {
      levels: demoBuilding.levels.slice(0, 1),
      rooms: [
        { id: "multi", levelId: "ground", name: "Multi", regions: [
          { outer: [[0, 0], [2, 0], [2, 2], [0, 2]] as const, holes: [] },
          { outer: [[4, 0], [6, 0], [6, 2], [4, 2]] as const, holes: [] },
        ] },
        { id: "legacy", levelId: "ground", name: "Legacy", boundary: [[0, 4], [3, 4], [3, 6], [0, 6]] as const },
      ],
    };
    const result = calculateRoomAreaSchedule(building);
    expect(result.totals.floorArea).toBeCloseTo(14);
    expect(result.rows.find(row => row.roomId === "multi")?.regionCount).toBe(2);
  });

  it("rejects missing references, duplicate IDs and malformed or zero-area rings", () => {
    const level = demoBuilding.levels.slice(0, 1);
    const room = { id: "r", levelId: "ground", name: "Room", boundary: [[0, 0], [2, 0], [2, 2], [0, 2]] as const };
    expect(() => calculateRoomAreaSchedule({ levels: level, rooms: [{ ...room, levelId: "missing" }] })).toThrow(/unknown storey/);
    expect(() => calculateRoomAreaSchedule({ levels: level, rooms: [room, room] })).toThrow(/duplicate room ID/);
    expect(() => calculateRoomAreaSchedule({ levels: level, rooms: [{ ...room, boundary: [[0, 0], [1, 0]] as const }] })).toThrow(/three vertices/);
    expect(() => calculateRoomAreaSchedule({ levels: level, rooms: [{ ...room, boundary: [[0, 0], [1, 0], [2, 0]] as const }] })).toThrow(/positive area/);
    expect(() => calculateRoomAreaSchedule({ levels: level, rooms: [{ ...room, regions: [] }] })).toThrow(/at least one/);
  });
});
