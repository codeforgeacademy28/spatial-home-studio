import { describe, expect, it } from "vitest";
import { blueprintToHouse, buildBlueprint, emptyLevel, newBlueprint, parseBlueprint, type Blueprint } from "./blueprint";
import { validateHouse } from "./model";

/** A simple two-room plan with one door and one window. */
function sample(): Blueprint {
  const bp = newBlueprint("Test house");
  const ground = bp.levels[0];
  ground.rooms = [
    { id: "r1", name: "Living", x0: 0, x1: 5, z0: 0, z1: 4, finish: "oak" },
    { id: "r2", name: "Bedroom", x0: 5, x1: 9, z0: 0, z1: 4, finish: "warm" },
  ];
  ground.walls = [
    { id: "w1", x0: 0, x1: 9, z0: 0, z1: 0 },
    { id: "w2", x0: 0, x1: 9, z0: 4, z1: 4 },
    { id: "w3", x0: 5, x1: 5, z0: 0, z1: 4 },
  ];
  ground.openings = [
    { id: "o1", kind: "door", wallId: "w3", at: 2, width: 0.9 },
    { id: "o2", kind: "window", wallId: "w1", at: 2, width: 1.2 },
  ];
  ground.furniture = [{ id: "f1", type: "bed", x: 7, z: 2, w: 1.6, d: 2, h: 0.55 }];
  ground.stairs = [{ id: "s1", x0: 1, x1: 2.5, z0: 1, z1: 4 }];
  return bp;
}

describe("blueprint to house", () => {
  it("builds a valid house from a traced plan", () => {
    const { house, issues } = buildBlueprint(sample());
    expect(issues).toEqual([]);
    expect(validateHouse(house)).toEqual([]);
    expect(house.levels.map((level) => level.id)).toEqual(["ground", "first"]);
    expect(house.rooms).toHaveLength(2);
  });

  it("gives every centre line a real thickness", () => {
    const { house } = blueprintToHouse(sample());
    const wall = house.walls.find((item) => item.id === "ground-w1")!;
    expect(wall.z1 - wall.z0).toBeCloseTo(0.15, 6);
    expect(wall.x1 - wall.x0).toBeCloseTo(9, 6);
  });

  it("turns traced openings into doors and windows on the wall span", () => {
    const { house } = blueprintToHouse(sample());
    const wall = house.walls.find((item) => item.id === "ground-w3")!;
    expect(wall.openings?.[0]).toMatchObject({ type: "door", from: 1.55, to: 2.45 });
  });

  it("puts the stair on the level that holds it and climbs one level", () => {
    const { house } = blueprintToHouse(sample());
    expect(house.stairs).toHaveLength(1);
    expect(house.stairs[0]).toMatchObject({ from: "ground", to: "first" });
    expect(house.stairs[0].risers).toBeGreaterThan(2);
  });

  it("drops openings that would overlap", () => {
    const bp = sample();
    bp.levels[0].openings.push({ id: "o3", kind: "door", wallId: "w3", at: 2.4, width: 0.9 });
    const { house, warnings } = blueprintToHouse(bp);
    expect(warnings.join(" ")).toContain("overlap");
    expect(house.walls.find((item) => item.id === "ground-w3")?.openings).toHaveLength(1);
  });

  it("keeps furniture only on a level that has a room", () => {
    const bp = sample();
    bp.levels[1].furniture = [{ id: "f9", type: "bed", x: 1, z: 1, w: 1.6, d: 2, h: 0.5 }];
    const { warnings } = blueprintToHouse(bp);
    expect(warnings.join(" ")).toContain("needs a room");
  });

  it("adds the plot padding around the drawing", () => {
    const { house } = blueprintToHouse(sample());
    expect(house.plot.x0).toBeCloseTo(-1.4, 6);
    expect(house.plot.z1).toBeCloseTo(5.475, 6);
  });

  it("refuses a plan with no rooms", () => {
    const bp = newBlueprint("Empty");
    bp.levels = [emptyLevel("ground", "Ground floor", 0.15, 3.15)];
    bp.levels[0].walls = [{ id: "w1", x0: 0, x1: 4, z0: 0, z1: 0 }];
    expect(buildBlueprint(bp).issues.join(" ")).toContain("one room");
  });

  it("reads its own saved document back", () => {
    const bp = sample();
    expect(parseBlueprint(JSON.stringify(bp))?.levels[0].rooms).toHaveLength(2);
    expect(parseBlueprint("not json")).toBeNull();
    expect(parseBlueprint(JSON.stringify({ version: 2, levels: [] }))).toBeNull();
  });
});
