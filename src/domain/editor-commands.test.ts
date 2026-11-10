import { describe, expect, it } from "vitest";
import { demoBuilding } from "./building";
import { BuildingEditHistory, applyBuildingEdit } from "./editor-commands";

describe("building edit commands", () => {
  it("adds, updates and removes walls with deterministic inverse commands", () => {
    const wall = { id: "new-wall", levelId: "ground", start: [1, 1] as const, end: [3, 1] as const, thickness: 0.15, height: 2.8, role: "internal" as const };
    const added = applyBuildingEdit(demoBuilding, { type: "wall.add", wall });
    expect(added.building.walls.some(item => item.id === wall.id)).toBe(true);
    const moved = applyBuildingEdit(added.building, {
      type: "wall.update", wallId: wall.id, patch: { end: [3, 2] },
    });
    expect(moved.building.walls.find(item => item.id === wall.id)?.end).toEqual([3, 2]);
    const restored = applyBuildingEdit(moved.building, moved.inverse);
    expect(restored.building.walls.find(item => item.id === wall.id)?.end).toEqual([3, 1]);
    const removed = applyBuildingEdit(restored.building, { type: "wall.remove", wallId: wall.id });
    expect(removed.building.walls.some(item => item.id === wall.id)).toBe(false);
  });

  it("protects hosted openings and referenced storeys from destructive edits", () => {
    expect(() => applyBuildingEdit(demoBuilding, {
      type: "wall.remove", wallId: "g-ext-1",
    })).toThrow(/hosted openings/);
    expect(() => applyBuildingEdit(demoBuilding, {
      type: "level.remove", levelId: "first",
    })).toThrow(/building elements reference it/);
  });

  it("validates dimensions, host bounds and duplicate IDs before changing the model", () => {
    const history = new BuildingEditHistory(demoBuilding);
    expect(() => history.execute({
      type: "wall.add",
      wall: { id: "bad", levelId: "ground", start: [0, 0], end: [0, 0], thickness: 0.1, height: 2, role: "internal" },
    })).toThrow(/non-degenerate geometry/);
    expect(history.snapshot).toBe(demoBuilding);
    expect(() => history.execute({
      type: "opening.add",
      opening: { id: "bad-opening", kind: "door", hostWallId: "g-ext-1", offset: 9.5, width: 2, sillHeight: 0, height: 2 },
    })).toThrow(/invalid dimensions/);
    expect(() => history.execute({
      type: "wall.add",
      wall: { ...demoBuilding.walls[0] },
    })).toThrow(/Duplicate wall ID/);
    expect(history.canUndo).toBe(false);
  });

  it("supports atomic undo/redo and clears redo after a new edit", () => {
    const history = new BuildingEditHistory(demoBuilding);
    const wall = { id: "history-wall", levelId: "ground", start: [1, 1] as const, end: [2, 1] as const, thickness: 0.1, height: 2.5, role: "internal" as const };
    history.execute({ type: "wall.add", wall });
    expect(history.canUndo).toBe(true);
    expect(history.canRedo).toBe(false);
    expect(history.undo().walls.some(item => item.id === wall.id)).toBe(false);
    expect(history.canRedo).toBe(true);
    expect(history.redo().walls.some(item => item.id === wall.id)).toBe(true);
    history.undo();
    history.execute({ type: "level.add", level: { id: "attic", name: "Attic", elevation: 6.2, floorToFloor: 2.8 } });
    expect(history.canRedo).toBe(false);
    expect(history.snapshot.levels.some(level => level.id === "attic")).toBe(true);
  });

  it("rejects overlapping hosted opening cuts without changing history", () => {
    const history = new BuildingEditHistory(demoBuilding);
    expect(() => history.execute({
      type: "opening.add",
      opening: { id: "overlap-window", kind: "window", hostWallId: "g-ext-1", offset: 4.4, width: 1, sillHeight: 0.8, height: 1.1 },
    })).toThrow(/overlaps opening g-door-main/);
    expect(history.snapshot).toBe(demoBuilding);
    expect(history.canUndo).toBe(false);
  });

  it("updates hosted opening dimensions with validation and undo/redo", () => {
    const history = new BuildingEditHistory(demoBuilding);
    history.execute({ type: "opening.update", openingId: "g-door-main", patch: { width: 0.8, offset: 4.1 } });
    expect(history.snapshot.openings.find(item => item.id === "g-door-main")).toMatchObject({ width: 0.8, offset: 4.1 });
    expect(() => history.execute({ type: "opening.update", openingId: "g-door-main", patch: { width: 20 } })).toThrow(/invalid dimensions/);
    expect(history.undo().openings.find(item => item.id === "g-door-main")).toMatchObject({ width: 0.9, offset: 4.2 });
    expect(history.redo().openings.find(item => item.id === "g-door-main")).toMatchObject({ width: 0.8, offset: 4.1 });
  });

  it("adds and removes hosted openings with undo support", () => {
    const history = new BuildingEditHistory(demoBuilding);
    const opening = { id: "new-door", kind: "door" as const, hostWallId: "g-ext-2", offset: 2, width: 0.8, sillHeight: 0, height: 2.1 };
    history.execute({ type: "opening.add", opening });
    expect(history.snapshot.openings.some(item => item.id === opening.id)).toBe(true);
    expect(history.undo().openings.some(item => item.id === opening.id)).toBe(false);
    expect(history.redo().openings.some(item => item.id === opening.id)).toBe(true);
  });

  it("rejects host-wall edits that would invalidate an existing opening", () => {
    const history = new BuildingEditHistory(demoBuilding);
    expect(() => history.execute({
      type: "wall.update",
      wallId: "g-ext-1",
      patch: { end: [4, 0] },
    })).toThrow(/Opening g-door-main has invalid dimensions/);
    expect(history.snapshot).toBe(demoBuilding);
  });

  it("restores exact collection order when undoing removals", () => {
    const history = new BuildingEditHistory(demoBuilding);
    const originalIds = demoBuilding.walls.map(wall => wall.id);
    const removedId = originalIds[1];
    history.execute({ type: "wall.remove", wallId: removedId });
    expect(history.undo().walls.map(wall => wall.id)).toEqual(originalIds);
    expect(history.redo().walls.map(wall => wall.id)).toEqual(originalIds.filter(id => id !== removedId));
  });

  it("snapshots mutable command input before retaining it for redo", () => {
    const history = new BuildingEditHistory(demoBuilding);
    const wall = { id: "stable-history-wall", levelId: "ground", start: [1, 1] as const, end: [2, 1] as const, thickness: 0.1, height: 2.5, role: "internal" as const };
    history.execute({ type: "wall.add", wall });
    wall.height = 9;
    history.undo();
    const redone = history.redo();
    expect(redone.walls.find(item => item.id === wall.id)?.height).toBe(2.5);
  });
});


describe("storey authoring commands", () => {
  it("adds a storey at a distinct elevation and preserves add/undo/redo history", () => {
    const history = new BuildingEditHistory(demoBuilding);
    const attic = { id: "attic", name: "Attic", elevation: 6.2, floorToFloor: 2.7 };
    history.execute({ type: "level.add", level: attic });
    expect(history.snapshot.levels.at(-1)).toEqual(attic);
    expect(history.undo().levels.some(level => level.id === attic.id)).toBe(false);
    expect(history.redo().levels.at(-1)).toEqual(attic);
  });

  it("rejects duplicate or near-duplicate elevation datums atomically", () => {
    const history = new BuildingEditHistory(demoBuilding);
    expect(() => history.execute({
      type: "level.add",
      level: { id: "duplicate-ground", name: "Duplicate ground", elevation: 0.0000005, floorToFloor: 3 },
    })).toThrow(/elevation must be distinct/);
    expect(() => history.execute({
      type: "level.update", levelId: "ground", patch: { elevation: 3.2 },
    })).toThrow(/elevation must be distinct/);
    expect(history.snapshot).toBe(demoBuilding);
    expect(history.canUndo).toBe(false);
  });

  it("rejects elevation changes that invert or invalidate connected stairs", () => {
    const history = new BuildingEditHistory(demoBuilding);
    expect(() => history.execute({
      type: "level.update", levelId: "first", patch: { elevation: 4 },
    })).toThrow(/total riser rise must match/);
    expect(() => history.execute({
      type: "level.update", levelId: "ground", patch: { elevation: 3.3 },
    })).toThrow(/must connect two distinct storeys and ascend/);
    expect(history.snapshot).toBe(demoBuilding);
    expect(history.canUndo).toBe(false);
  });

  it("allows non-geometric storey metadata edits and restores them through history", () => {
    const history = new BuildingEditHistory(demoBuilding);
    history.execute({
      type: "level.update", levelId: "ground", patch: { name: "Lower level", floorToFloor: 3.4 },
    });
    expect(history.snapshot.levels[0]).toMatchObject({ name: "Lower level", floorToFloor: 3.4, elevation: 0 });
    expect(history.undo().levels[0]).toMatchObject({ name: "Ground floor", floorToFloor: 3.2, elevation: 0 });
    expect(history.redo().levels[0]).toMatchObject({ name: "Lower level", floorToFloor: 3.4, elevation: 0 });
  });

  it("removes only an empty storey and restores its original position on undo", () => {
    const history = new BuildingEditHistory(demoBuilding);
    const attic = { id: "attic", name: "Attic", elevation: 6.2, floorToFloor: 2.7 };
    history.execute({ type: "level.add", level: attic });
    history.execute({ type: "level.remove", levelId: attic.id });
    expect(history.snapshot.levels.some(level => level.id === attic.id)).toBe(false);
    expect(history.undo().levels.at(-1)).toEqual(attic);
    expect(() => history.execute({ type: "level.remove", levelId: "ground" })).toThrow(/building elements reference it/);
  });
});

describe("room and floor boundary edit commands", () => {
  it("adds, renames, removes and restores semantic rooms through undo/redo", () => {
    const history = new BuildingEditHistory(demoBuilding);
    const room = { id: "room-study", levelId: "ground", name: "Study", boundary: [[1, 1], [4, 1], [4, 3], [1, 3]] as const, regions: [{ outer: [[1, 1], [4, 1], [4, 3], [1, 3]] as const, holes: [] }] };
    history.execute({ type: "room.add", room });
    expect(history.snapshot.rooms.find(item => item.id === room.id)?.name).toBe("Study");
    history.execute({ type: "room.update", roomId: room.id, patch: { name: "Home office" } });
    expect(history.snapshot.rooms.find(item => item.id === room.id)?.name).toBe("Home office");
    expect(history.undo().rooms.find(item => item.id === room.id)?.name).toBe("Study");
    expect(history.redo().rooms.find(item => item.id === room.id)?.name).toBe("Home office");
    history.execute({ type: "room.remove", roomId: room.id });
    expect(history.snapshot.rooms.some(item => item.id === room.id)).toBe(false);
    expect(history.undo().rooms.find(item => item.id === room.id)?.name).toBe("Home office");
  });

  it("rejects duplicate, unnamed, unknown-level and self-intersecting room boundaries atomically", () => {
    const history = new BuildingEditHistory(demoBuilding);
    const room = { id: "room-invalid", levelId: "ground", name: "Invalid", boundary: [[0, 0], [2, 2], [0, 2], [2, 0]] as const };
    expect(() => history.execute({ type: "room.add", room })).toThrow();
    expect(() => history.execute({ type: "room.add", room: { ...room, boundary: [[0, 0], [2, 0], [2, 2], [0, 2]], name: " " } })).toThrow(/semantic name/);
    expect(() => history.execute({ type: "room.add", room: { ...room, boundary: [[0, 0], [2, 0], [2, 2], [0, 2]], levelId: "missing" } })).toThrow(/unknown storey/);
    expect(history.snapshot).toBe(demoBuilding);
    expect(history.canUndo).toBe(false);
  });

  it("updates explicit floor regions with undo/redo and rejects invalid polygons", () => {
    const history = new BuildingEditHistory(demoBuilding);
    const regions = [{ outer: [[0, 0], [10, 0], [10, 8], [0, 8]] as const, holes: [] }];
    history.execute({ type: "level.update", levelId: "ground", patch: { floorRegions: regions } });
    expect(history.snapshot.levels.find(level => level.id === "ground")?.floorRegions).toEqual(regions);
    expect(history.undo().levels.find(level => level.id === "ground")?.floorRegions).toBeUndefined();
    expect(history.redo().levels.find(level => level.id === "ground")?.floorRegions).toEqual(regions);
    expect(() => history.execute({ type: "level.update", levelId: "ground", patch: { floorRegions: [{ outer: [[0, 0], [2, 2], [0, 2], [2, 0]], holes: [] }] } })).toThrow();
  });
});


describe("validated stair edit commands", () => {
  const stair = { ...demoBuilding.stairs[0], id: "stair-editable" };

  it("adds, updates and removes a stair with reversible immutable commands", () => {
    const added = applyBuildingEdit(demoBuilding, { type: "stair.add", stair });
    expect(added.building.stairs.some(item => item.id === stair.id)).toBe(true);
    const updated = applyBuildingEdit(added.building, {
      type: "stair.update", stairId: stair.id, patch: { width: 1.35 },
    });
    expect(updated.building.stairs.find(item => item.id === stair.id)?.width).toBe(1.35);
    const restored = applyBuildingEdit(updated.building, updated.inverse);
    expect(restored.building.stairs.find(item => item.id === stair.id)?.width).toBe(stair.width);
    const removed = applyBuildingEdit(restored.building, { type: "stair.remove", stairId: stair.id });
    expect(removed.building.stairs.some(item => item.id === stair.id)).toBe(false);
  });

  it("deep-clones stair flights, landings and opening bounds", () => {
    const source = { ...stair, flights: stair.flights!.map(flight => ({ ...flight, start: [...flight.start] as [number, number] })), landings: stair.landings!.map(landing => ({ ...landing, center: [...landing.center] as [number, number] })) };
    const result = applyBuildingEdit(demoBuilding, { type: "stair.add", stair: source });
    expect(result.building.stairs[result.building.stairs.length - 1]).not.toBe(source);
    expect(result.building.stairs[result.building.stairs.length - 1]!.flights).not.toBe(source.flights);
    expect(result.building.stairs.at(-1)!.landings).not.toBe(source.landings);
    expect(result.building.stairs.at(-1)!.openingBounds).not.toBe(source.openingBounds);
  });

  it("rejects invalid level references, non-ascending connections and mismatched total rise", () => {
    expect(() => applyBuildingEdit(demoBuilding, { type: "stair.add", stair: { ...stair, id: "bad-level", toLevelId: "missing" } })).toThrow(/unknown storey/);
    expect(() => applyBuildingEdit(demoBuilding, { type: "stair.add", stair: { ...stair, id: "same-level", toLevelId: stair.fromLevelId } })).toThrow(/distinct storeys/);
    expect(() => applyBuildingEdit(demoBuilding, { type: "stair.add", stair: { ...stair, id: "bad-rise", riserHeight: 0.18 } })).toThrow(/elevation difference/);
  });

  it("rejects undersized flight runs and invalid landing dimensions atomically", () => {
    const shortFlight = stair.flights!.map((flight, index) => index === 0 ? { ...flight, end: [flight.start[0], flight.start[1] + 0.1] as [number, number] } : flight);
    expect(() => applyBuildingEdit(demoBuilding, { type: "stair.add", stair: { ...stair, id: "short-run", flights: shortFlight } })).toThrow(/invalid run/);
    const invalidLanding = stair.landings!.map((landing, index) => index === 0 ? { ...landing, width: 0 } : landing);
    expect(() => applyBuildingEdit(demoBuilding, { type: "stair.add", stair: { ...stair, id: "bad-landing", landings: invalidLanding } })).toThrow(/landing/);
  });

  it("includes stair add/update/remove in undo and redo history", () => {
    const history = new BuildingEditHistory(demoBuilding);
    history.execute({ type: "stair.add", stair });
    expect(history.snapshot.stairs.some(item => item.id === stair.id)).toBe(true);
    history.undo();
    expect(history.snapshot.stairs.some(item => item.id === stair.id)).toBe(false);
    history.redo();
    expect(history.snapshot.stairs.some(item => item.id === stair.id)).toBe(true);
    history.execute({ type: "stair.remove", stairId: stair.id });
    expect(history.snapshot.stairs.some(item => item.id === stair.id)).toBe(false);
    history.undo();
    expect(history.snapshot.stairs.some(item => item.id === stair.id)).toBe(true);
  });
});
