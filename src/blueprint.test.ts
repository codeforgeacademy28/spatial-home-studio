import { describe, expect, it } from "vitest";
import { blueprintToHouse, buildBlueprint, copyWallsFromBelow, cutStairOpenings, emptyLevel, newBlueprint, parseBlueprint, subtractRect, type Blueprint } from "./blueprint";
import { roofLevel, validateHouse } from "./model";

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

describe("blueprint options reach the 3D model", () => {
  it("keeps wall thickness, height and material", () => {
    const bp = sample();
    bp.levels[0].walls[0] = { ...bp.levels[0].walls[0], thickness: 0.3, height: 2.4, material: "render" };
    const { house } = blueprintToHouse(bp);
    const wall = house.walls.find((item) => item.id === "ground-w1")!;
    expect(wall.z1 - wall.z0).toBeCloseTo(0.3, 6);
    expect(wall.height).toBe(2.4);
    expect(wall.material).toBe("render");
    expect(validateHouse(house)).toEqual([]);
  });

  it("keeps opening sill and head, and refuses a head above the wall", () => {
    const bp = sample();
    bp.levels[0].openings[1] = { ...bp.levels[0].openings[1], sill: 0.4, head: 2.0 };
    const { house } = blueprintToHouse(bp);
    expect(house.walls.find((item) => item.id === "ground-w1")!.openings?.[0]).toMatchObject({ type: "window", sill: 0.4, head: 2 });

    bp.levels[0].openings[1].head = 9;
    const bad = buildBlueprint(bp);
    expect(bad.issues.join(" ")).toContain("above the wall top");
  });

  it("keeps stair direction, shape, turn and riser count", () => {
    const bp = sample();
    bp.levels[0].stairs[0] = { ...bp.levels[0].stairs[0], x1: 3.4, shape: "L", turn: "right", flip: true, risers: 16 };
    const { house } = blueprintToHouse(bp);
    expect(house.stairs[0]).toMatchObject({ shape: "L", turn: "right", flip: true, risers: 16 });
    expect(validateHouse(house)).toEqual([]);
  });

  it("leaves a plain stair plain", () => {
    const { house } = blueprintToHouse(sample());
    expect(house.stairs[0].flip).toBeUndefined();
    expect(house.stairs[0].shape).toBeUndefined();
  });

  it("keeps a valid furniture colour and drops a bad one", () => {
    const bp = sample();
    bp.levels[0].furniture.push({ id: "f2", type: "sofa", x: 2, z: 2, w: 2, d: 0.9, h: 0.8, color: "#aa3322" });
    bp.levels[0].furniture.push({ id: "f3", type: "sofa", x: 3, z: 2, w: 2, d: 0.9, h: 0.8, color: "red; drop table" });
    const { house } = blueprintToHouse(bp);
    expect(house.furniture.find((item) => item.color === "#aa3322")).toBeDefined();
    expect(house.furniture.filter((item) => item.color).length).toBe(1);
  });

  it("carries a roof to the house and ignores a bad one", () => {
    const bp = sample();
    bp.roof = { type: "gable", pitch: 30, overhang: 0.5 };
    const { house } = blueprintToHouse(bp);
    expect(house.roof).toMatchObject({ type: "gable", pitch: 30 });
    expect(validateHouse(house)).toEqual([]);
    // The unused first floor is skipped: the roof lands on the ground floor ceiling.
    expect(roofLevel(house, house.roof!)!.id).toBe("ground");

    const text = JSON.stringify({ ...sample(), roof: { type: "dome" } });
    expect(parseBlueprint(text)!.roof).toBeUndefined();
  });

  it("reports comfort problems as warnings, not as blockers", () => {
    const bp = sample();
    bp.levels[0].stairs[0] = { ...bp.levels[0].stairs[0], risers: 8 };
    const result = buildBlueprint(bp);
    expect(result.issues).toEqual([]);
    expect(result.warnings.join(" ")).toContain("steep");
  });

  it("copies walls from the level below once, without openings", () => {
    const bp = sample();
    let n = 0;
    const added = copyWallsFromBelow(bp, "first", () => `copy${n++}`);
    expect(added).toBe(3);
    expect(bp.levels[1].walls.map((wall) => wall.x1)).toEqual([9, 9, 5]);
    expect(bp.levels[1].openings).toEqual([]);
    expect(copyWallsFromBelow(bp, "first", () => `again${n++}`)).toBe(0);
    expect(copyWallsFromBelow(bp, "ground", () => "x")).toBe(0);
  });
});

describe("stair openings", () => {
  it("subtracts a hole from a rectangle without losing area", () => {
    const rect = [0, 10, 0, 8];
    const hole = [7, 9.4, 5.3, 7.6];
    const parts = subtractRect(rect, hole);
    const area = (r: number[]) => (r[1] - r[0]) * (r[3] - r[2]);
    expect(parts.reduce((sum, r) => sum + area(r), 0)).toBeCloseTo(80 - 2.4 * 2.3, 9);
    expect(subtractRect(rect, [20, 21, 0, 1])).toEqual([rect]);
    // A hole that covers a corner leaves two pieces.
    expect(subtractRect(rect, [8, 12, 6, 10])).toHaveLength(2);
  });

  it("leaves no room over the stair on the level above", () => {
    const bp = sample();
    bp.levels[0].stairs[0] = { id: "s1", x0: 1, x1: 2.5, z0: 1, z1: 3.8 };
    bp.levels[1].rooms = [{ id: "up", name: "Landing", x0: 0, x1: 9, z0: 0, z1: 4, finish: "warm" }];
    bp.levels[1].walls = [{ id: "u1", x0: 0, x1: 9, z0: 0, z1: 0 }];
    const { house, warnings, issues } = buildBlueprint(bp);
    expect(issues).toEqual([]);
    const up = house.rooms.find((room) => room.id === "up")!;
    for (const [x0, x1, z0, z1] of up.rects) {
      const w = Math.min(x1, 2.5) - Math.max(x0, 1);
      const d = Math.min(z1, 3.8) - Math.max(z0, 1);
      expect(w > 1e-6 && d > 1e-6).toBe(false);
    }
    expect(warnings.join(" ")).not.toContain("run into a ceiling");
    // The biggest piece comes first, so the label sits in the main part of the room.
    const areas = up.rects.map(([x0, x1, z0, z1]) => (x1 - x0) * (z1 - z0));
    expect(areas[0]).toBe(Math.max(...areas));
  });

  it("does not touch rooms on other levels", () => {
    const bp = sample();
    const { house } = blueprintToHouse(bp);
    const ground = house.rooms.filter((room) => room.level === "ground");
    expect(ground.every((room) => room.rects.length === 1)).toBe(true);
    const copy = structuredClone(house.rooms);
    cutStairOpenings(house.rooms, []);
    expect(house.rooms).toEqual(copy);
  });
});
