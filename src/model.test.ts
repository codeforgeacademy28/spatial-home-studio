import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { roomArea, roomsOfLevel, validateHouse, wallAxis, wallSpan, type House } from "./model";

const load = (): House => JSON.parse(readFileSync(new URL("../public/house.json", import.meta.url), "utf8")) as House;

describe("house model", () => {
  it("loads the shipped house without issues", () => {
    expect(validateHouse(load())).toEqual([]);
  });

  it("reads wall spans on the long axis", () => {
    const house = load();
    const wall = house.walls.find((item) => item.id === "g-wall-left")!;
    expect(wallAxis(wall)).toBe("z");
    expect(wallSpan(wall)).toEqual([0.23, 12.77]);
  });

  it("computes room area from every rectangle", () => {
    const room = load().rooms.find((item) => item.id === "living")!;
    expect(roomArea(room)).toBeCloseTo((4.4 - 0.23) * (5.2 - 0.23), 6);
  });

  it("groups rooms by level", () => {
    const house = load();
    expect(roomsOfLevel(house, "ground").length).toBe(7);
    expect(roomsOfLevel(house, "first").length).toBe(6);
  });

  it("rejects an opening that sticks out of its wall", () => {
    const house = load();
    house.walls[0].openings = [{ id: "bad", type: "door", from: 11, to: 13 }];
    expect(validateHouse(house).join(" ")).toContain("sticks out");
  });

  it("rejects an opening above the wall top", () => {
    const house = load();
    house.walls[0].openings = [{ id: "tall", type: "door", from: 1, to: 2, head: 5 }];
    expect(validateHouse(house).join(" ")).toContain("above the wall top");
  });

  it("rejects furniture in a missing room", () => {
    const house = load();
    house.furniture[0].room = "nope";
    expect(validateHouse(house).join(" ")).toContain("unknown room");
  });
});
