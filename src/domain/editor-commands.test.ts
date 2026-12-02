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

  it("duplicates a storey with remapped architectural IDs, hosted openings and constraints atomically", () => {
    const source = {
      ...demoBuilding,
      wallConstraints: [{ id: "ground-horizontal", wallId: "g-int-1", kind: "horizontal" as const }],
    };
    const history = new BuildingEditHistory(source);
    history.execute({
      type: "level.duplicate",
      sourceLevelId: "ground",
      duplicateLevel: { id: "ground-copy", name: "Ground copy", elevation: 6.2, floorToFloor: 3.2 },
      idPrefix: "copy-",
    });
    expect(history.snapshot.levels.some(item => item.id === "ground-copy")).toBe(true);
    expect(history.snapshot.walls.filter(item => item.levelId === "ground-copy")).toHaveLength(5);
    expect(history.snapshot.rooms.filter(item => item.levelId === "ground-copy")).toHaveLength(2);
    expect(history.snapshot.openings.filter(item => item.hostWallId.startsWith("copy-"))).toHaveLength(3);
    expect(history.snapshot.wallConstraints?.find(item => item.id === "copy-ground-horizontal")?.wallId).toBe("copy-g-int-1");
    expect(new Set([...history.snapshot.walls, ...history.snapshot.rooms, ...history.snapshot.openings].map(item => item.id)).size)
      .toBe(history.snapshot.walls.length + history.snapshot.rooms.length + history.snapshot.openings.length);
    history.undo();
    expect(history.snapshot.levels.some(item => item.id === "ground-copy")).toBe(false);
    expect(history.snapshot.walls.some(item => item.id.startsWith("copy-"))).toBe(false);
    history.redo();
    expect(history.snapshot.levels.some(item => item.id === "ground-copy")).toBe(true);
  });

  it("rejects storey duplication when source structural topology would be silently omitted", () => {
    const source = {
      ...demoBuilding,
      structural: {
        columns: [{ id: "ground-column", levelId: "ground", center: [1, 1] as const, width: 0.3, depth: 0.3, height: 3, baseElevation: 0 }],
        beams: [], foundations: [],
      },
    };
    const history = new BuildingEditHistory(source);
    expect(() => history.execute({
      type: "level.duplicate",
      sourceLevelId: "ground",
      duplicateLevel: { id: "ground-copy", name: "Ground copy", elevation: 6.2, floorToFloor: 3.2 },
      idPrefix: "copy-",
    })).toThrow(/structural members or nodes/);
    expect(history.snapshot).toBe(source);
    expect(history.canUndo).toBe(false);
  });

  it("rejects duplicate storey ID prefixes that collide with existing element IDs", () => {
    const source = {
      ...demoBuilding,
      walls: [...demoBuilding.walls, {
        id: "copy-g-ext-1", levelId: "first", start: [1, 1] as const, end: [2, 1] as const,
        thickness: 0.1, height: 2.5, role: "internal" as const,
      }],
    };
    expect(() => applyBuildingEdit(source, {
      type: "level.duplicate",
      sourceLevelId: "ground",
      duplicateLevel: { id: "ground-copy", name: "Ground copy", elevation: 6.2, floorToFloor: 3.2 },
      idPrefix: "copy-",
    })).toThrow(/ID collision/);
  });

  it("bulk-reassigns walls, rooms and connected structural elements between storeys atomically", () => {
    const building = {
      ...demoBuilding,
      stairs: [],
      structural: {
        columns: [{ id: "column-move", levelId: "ground", center: [5, 5] as const, width: 0.3, depth: 0.3, height: 3, baseElevation: 0 }],
        beams: [{ id: "beam-move", levelId: "ground", start: [0, 0] as const, end: [2, 0] as const, width: 0.2, depth: 0.3, baseElevation: 0 }],
        foundations: [],
        nodes: [
          { id: "beam-start", levelId: "ground", position: [0, 0] as const, elevation: 0 },
          { id: "beam-end", levelId: "ground", position: [2, 0] as const, elevation: 0 },
        ],
        connections: [
          { id: "beam-start-link", nodeId: "beam-start", memberKind: "beam" as const, memberId: "beam-move", memberEnd: "start" as const, type: "rigid" as const },
          { id: "beam-end-link", nodeId: "beam-end", memberKind: "beam" as const, memberId: "beam-move", memberEnd: "end" as const, type: "rigid" as const },
        ],
      },
    };
    const history = new BuildingEditHistory(building);
    history.execute({
      type: "level.reassign",
      sourceLevelId: "ground",
      targetLevelId: "first",
      wallIds: ["g-int-1"],
      roomIds: ["g-room-west"],
      structuralMemberIds: ["column-move", "beam-move"],
      structuralNodeIds: ["beam-start", "beam-end"],
    });
    expect(history.snapshot.walls.find(item => item.id === "g-int-1")?.levelId).toBe("first");
    expect(history.snapshot.rooms.find(item => item.id === "g-room-west")?.levelId).toBe("first");
    expect(history.snapshot.structural?.columns[0]).toMatchObject({ levelId: "first", baseElevation: 3.2 });
    expect(history.snapshot.structural?.beams[0]).toMatchObject({ levelId: "first", baseElevation: 3.2 });
    expect(history.snapshot.structural?.nodes?.every(node => node.levelId === "first" && node.elevation === 3.2)).toBe(true);
    history.undo();
    expect(history.snapshot.walls.find(item => item.id === "g-int-1")?.levelId).toBe("ground");
    expect(history.snapshot.rooms.find(item => item.id === "g-room-west")?.levelId).toBe("ground");
    expect(history.snapshot.structural?.columns[0]).toMatchObject({ levelId: "ground", baseElevation: 0 });
    expect(history.snapshot.structural?.beams[0]).toMatchObject({ levelId: "ground", baseElevation: 0 });
    expect(history.snapshot.structural?.nodes?.every(node => node.levelId === "ground" && node.elevation === 0)).toBe(true);
    history.redo();
    expect(history.snapshot.structural?.beams[0].baseElevation).toBe(3.2);
  });

  it("rejects bulk reassignment when connected structural nodes are omitted", () => {
    const building = {
      ...demoBuilding,
      stairs: [],
      structural: {
        columns: [], foundations: [],
        beams: [{ id: "beam-move", levelId: "ground", start: [0, 0] as const, end: [2, 0] as const, width: 0.2, depth: 0.3, baseElevation: 0 }],
        nodes: [{ id: "start", levelId: "ground", position: [0, 0] as const, elevation: 0 }, { id: "end", levelId: "ground", position: [2, 0] as const, elevation: 0 }],
        connections: [
          { id: "start-link", nodeId: "start", memberKind: "beam" as const, memberId: "beam-move", memberEnd: "start" as const, type: "rigid" as const },
          { id: "end-link", nodeId: "end", memberKind: "beam" as const, memberId: "beam-move", memberEnd: "end" as const, type: "rigid" as const },
        ],
      },
    };
    const history = new BuildingEditHistory(building);
    expect(() => history.execute({
      type: "level.reassign", sourceLevelId: "ground", targetLevelId: "first",
      wallIds: [], roomIds: [], structuralMemberIds: ["beam-move"], structuralNodeIds: [],
    })).toThrow(/CONNECTION_LEVEL_MISMATCH|CONNECTION_ELEVATION_MISMATCH/);
    expect(history.snapshot).toBe(building);
    expect(history.canUndo).toBe(false);
  });

  it("propagates storey elevation changes through structural members and nodes atomically", () => {
    const building = {
      ...demoBuilding,
      stairs: [],
      structural: {
        columns: [{ id: "column-between-levels", levelId: "ground", center: [0, 0] as const, width: 0.3, depth: 0.3, height: 3.2, baseElevation: 0 }],
        beams: [{ id: "ground-beam", levelId: "ground", start: [0, 1] as const, end: [2, 1] as const, width: 0.2, depth: 0.3, baseElevation: 0 }],
        foundations: [{ id: "ground-footing", levelId: "ground", kind: "isolated" as const, center: [0, 0] as const, width: 1, depth: 1, thickness: 0.4, baseElevation: -0.4 }],
        nodes: [
          { id: "column-base", levelId: "ground", position: [0, 0] as const, elevation: 0 },
          { id: "column-top", levelId: "first", position: [0, 0] as const, elevation: 3.2 },
          { id: "beam-start", levelId: "ground", position: [0, 1] as const, elevation: 0 },
          { id: "beam-end", levelId: "ground", position: [2, 1] as const, elevation: 0 },
        ],
        connections: [
          { id: "column-base-link", nodeId: "column-base", memberKind: "column" as const, memberId: "column-between-levels", memberEnd: "base" as const, type: "rigid" as const },
          { id: "column-top-link", nodeId: "column-top", memberKind: "column" as const, memberId: "column-between-levels", memberEnd: "top" as const, type: "rigid" as const },
          { id: "beam-start-link", nodeId: "beam-start", memberKind: "beam" as const, memberId: "ground-beam", memberEnd: "start" as const, type: "rigid" as const },
          { id: "beam-end-link", nodeId: "beam-end", memberKind: "beam" as const, memberId: "ground-beam", memberEnd: "end" as const, type: "rigid" as const },
        ],
      },
    };
    const originalStructural = JSON.stringify(building.structural);
    const history = new BuildingEditHistory(building);
    history.execute({ type: "level.update", levelId: "ground", patch: { elevation: 0.2 } });
    expect(history.snapshot.structural?.columns[0]).toMatchObject({ baseElevation: 0.2, height: 3 });
    expect(history.snapshot.structural?.beams[0].baseElevation).toBe(0.2);
    expect(history.snapshot.structural?.foundations[0].baseElevation).toBeCloseTo(-0.2);
    expect(history.snapshot.structural?.nodes?.find(node => node.id === "column-base")?.elevation).toBe(0.2);
    expect(history.snapshot.structural?.nodes?.find(node => node.id === "column-top")?.elevation).toBe(3.2);
    expect(history.undo().structural && JSON.stringify(history.snapshot.structural)).toBe(originalStructural);
    expect(JSON.stringify(history.redo().structural)).not.toBe(originalStructural);
  });

  it("rejects elevation propagation that would invert a connected column without changing history", () => {
    const building = {
      ...demoBuilding,
      stairs: [],
      structural: {
        columns: [{ id: "short-column", levelId: "ground", center: [0, 0] as const, width: 0.3, depth: 0.3, height: 3.2, baseElevation: 0 }],
        beams: [], foundations: [],
        nodes: [
          { id: "base", levelId: "ground", position: [0, 0] as const, elevation: 0 },
          { id: "top", levelId: "first", position: [0, 0] as const, elevation: 3.2 },
        ],
        connections: [
          { id: "base-link", nodeId: "base", memberKind: "column" as const, memberId: "short-column", memberEnd: "base" as const, type: "rigid" as const },
          { id: "top-link", nodeId: "top", memberKind: "column" as const, memberId: "short-column", memberEnd: "top" as const, type: "rigid" as const },
        ],
      },
    };
    const history = new BuildingEditHistory(building);
    expect(() => history.execute({ type: "level.update", levelId: "ground", patch: { elevation: 4 } }))
      .toThrow(/non-positive/);
    expect(history.snapshot).toBe(building);
    expect(history.canUndo).toBe(false);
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

  it("deep-clones parametric door-leaf edits and validates swing limits atomically", () => {
    const openingId = "g-door-main";
    const history = new BuildingEditHistory(demoBuilding);
    const first = { hingeSide: "start" as const, swingDirection: "positive" as const, openAngleDegrees: 0, thickness: 0.04 };
    history.execute({ type: "opening.update", openingId, patch: { doorLeaf: first } });
    const saved = history.snapshot.openings.find(item => item.id === openingId)!.doorLeaf!;
    expect(saved).toEqual(first);
    expect(saved).not.toBe(first);

    const opened = { ...first, openAngleDegrees: 90 };
    history.execute({ type: "opening.update", openingId, patch: { doorLeaf: opened } });
    expect(history.undo().openings.find(item => item.id === openingId)?.doorLeaf).toEqual(first);
    expect(history.redo().openings.find(item => item.id === openingId)?.doorLeaf).toEqual(opened);

    const beforeInvalid = history.snapshot;
    expect(() => history.execute({
      type: "opening.update",
      openingId,
      patch: { doorLeaf: { ...opened, openAngleDegrees: 181 } },
    })).toThrow(/Door leaf/);
    expect(history.snapshot).toBe(beforeInvalid);
    expect(() => history.execute({
      type: "opening.update",
      openingId: "g-window-north",
      patch: { doorLeaf: first },
    })).toThrow(/Door leaf/);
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
    expect(updated.building.stairs.find(item => item.id === stair.id)!.openingBounds[0]).toBeLessThan(stair.openingBounds[0]);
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

  it("rejects a slab opening that clips a flight footprint", () => {
    expect(() => applyBuildingEdit(demoBuilding, {
      type: "stair.add",
      stair: { ...stair, id: "clipped-opening", openingBounds: [5.7, 2.2, 7.45, 5.7] },
    })).toThrow(/opening does not contain flight 1 footprint/);
  });

  it("requires every adjacent flight pair to meet a unique, correctly indexed landing", () => {
    expect(() => applyBuildingEdit(demoBuilding, {
      type: "stair.add", stair: { ...stair, id: "missing-landing", landings: [] },
    })).toThrow(/requires a landing between flights/);
    expect(() => applyBuildingEdit(demoBuilding, {
      type: "stair.add", stair: { ...stair, id: "disconnected-landing", landings: [{ ...stair.landings![0], center: [20, 20] }], openingBounds: [0, 0, 25, 25] },
    })).toThrow(/does not connect to landing/);
    expect(() => applyBuildingEdit(demoBuilding, {
      type: "stair.add", stair: { ...stair, id: "orphan-landing", landings: [...stair.landings!, { ...stair.landings![0], riserIndex: 4 }] },
    })).toThrow(/unconnected intermediate landing/);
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


describe("persistent wall constraint commands", () => {
  it("adds, updates, undoes and redoes constraints atomically", () => {
    const history = new BuildingEditHistory(demoBuilding);
    history.execute({ type: "wallConstraint.add", constraint: { id: "g-ext-horizontal", wallId: "g-ext-2", kind: "horizontal" } });
    expect(history.snapshot.wallConstraints).toEqual([{ id: "g-ext-horizontal", wallId: "g-ext-2", kind: "horizontal" }]);
    history.execute({ type: "wallConstraint.update", constraintId: "g-ext-horizontal", patch: { kind: "angle", value: 15 } });
    expect(history.snapshot.wallConstraints?.[0]).toMatchObject({ kind: "angle", value: 15 });
    expect(history.undo().wallConstraints?.[0]).toMatchObject({ kind: "horizontal" });
    expect(history.redo().wallConstraints?.[0]).toMatchObject({ kind: "angle", value: 15 });
    expect(history.undo().wallConstraints?.length).toBe(1);
    expect(history.execute({ type: "wallConstraint.remove", constraintId: "g-ext-horizontal" }).wallConstraints).toEqual([]);
    expect(history.undo().wallConstraints?.[0].id).toBe("g-ext-horizontal");
  });

  it("rejects conflicting constraints and prevents deleting referenced walls", () => {
    const history = new BuildingEditHistory(demoBuilding);
    history.execute({ type: "wallConstraint.add", constraint: { id: "h", wallId: "g-ext-2", kind: "horizontal" } });
    expect(() => history.execute({ type: "wallConstraint.add", constraint: { id: "v", wallId: "g-ext-2", kind: "vertical" } })).toThrow(/conflicting direction/);
    expect(() => history.execute({ type: "wall.remove", wallId: "g-ext-2" })).toThrow(/wall constraints/);
    expect(history.snapshot.wallConstraints).toHaveLength(1);
    expect(history.canUndo).toBe(true);
  });
});


describe("constraint-driven geometry edits", () => {
  it("applies persistent angle and length constraints to canonical wall geometry", () => {
    const history = new BuildingEditHistory(demoBuilding);
    const wall = demoBuilding.walls.find(item => item.id === "g-int-1")!;
    history.execute({ type: "wallConstraint.add", constraint: { id: "angle-lock", wallId: wall.id, kind: "angle", value: 45 } });
    history.execute({ type: "wallConstraint.add", constraint: { id: "length-lock", wallId: wall.id, kind: "length", value: 6 } });
    const constrained = history.snapshot.walls.find(item => item.id === wall.id)!;
    expect(constrained.start).toEqual(wall.start);
    expect(Math.hypot(constrained.end[0] - constrained.start[0], constrained.end[1] - constrained.start[1])).toBeCloseTo(6);
    expect(Math.atan2(constrained.end[1] - constrained.start[1], constrained.end[0] - constrained.start[0]) * 180 / Math.PI).toBeCloseTo(45);

    history.execute({ type: "wall.update", wallId: wall.id, patch: { end: [20, 20] } });
    const afterEdit = history.snapshot.walls.find(item => item.id === wall.id)!;
    expect(Math.hypot(afterEdit.end[0] - afterEdit.start[0], afterEdit.end[1] - afterEdit.start[1])).toBeCloseTo(6);
    expect(Math.atan2(afterEdit.end[1] - afterEdit.start[1], afterEdit.end[0] - afterEdit.start[0]) * 180 / Math.PI).toBeCloseTo(45);
    expect(history.undo().walls.find(item => item.id === wall.id)?.end).toEqual(constrained.end);
  });
});


describe("canonical structural model edits", () => {
  const model = {
    columns: [{ id: "struct-column-1", levelId: "ground", center: [1, 1] as const, width: 0.3, depth: 0.3, height: 3, baseElevation: 0 }],
    beams: [{ id: "struct-beam-1", levelId: "ground", start: [1, 1] as const, end: [4, 1] as const, width: 0.25, depth: 0.45, baseElevation: 2.5 }],
    foundations: [{ id: "struct-foundation-1", levelId: "ground", kind: "isolated" as const, center: [1, 1] as const, width: 1.2, depth: 1.2, thickness: 0.4, baseElevation: -0.4 }],
  };

  it("sets, clears, undoes and redoes the structural model immutably", () => {
    const history = new BuildingEditHistory(demoBuilding);
    history.execute({ type: "structural.set", model });
    expect(history.snapshot.structural).toEqual(model);
    expect(history.snapshot.structural?.columns[0]).not.toBe(model.columns[0]);
    history.undo();
    expect(history.snapshot.structural).toBeUndefined();
    history.redo();
    expect(history.snapshot.structural).toEqual(model);
    history.execute({ type: "structural.clear" });
    expect(history.snapshot.structural).toBeUndefined();
    history.undo();
    expect(history.snapshot.structural).toEqual(model);
  });

  it("rejects invalid structural geometry and IDs that collide with architectural elements", () => {
    const history = new BuildingEditHistory(demoBuilding);
    expect(() => history.execute({ type: "structural.set", model: { ...model, columns: [{ ...model.columns[0], width: 0 }] } })).toThrow(/INVALID_COLUMN_GEOMETRY/);
    expect(() => history.execute({ type: "structural.set", model: { ...model, beams: [{ ...model.beams[0], id: "g-ext-1" }] } })).toThrow(/conflicts with an existing building element/);
    expect(history.snapshot.structural).toBeUndefined();
  });

  it("prevents deleting a storey referenced by a structural member", () => {
    const history = new BuildingEditHistory({ ...demoBuilding, structural: model });
    expect(() => history.execute({ type: "level.remove", levelId: "ground" })).toThrow(/structural elements reference it/);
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

  it("rejects elevation changes that invalidate connected stairs", () => {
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

  it("removes only a truly empty storey and restores its original position on undo", () => {
    const history = new BuildingEditHistory(demoBuilding);
    const attic = { id: "attic", name: "Attic", elevation: 6.2, floorToFloor: 2.7 };
    history.execute({ type: "level.add", level: attic });
    history.execute({ type: "level.remove", levelId: attic.id });
    expect(history.snapshot.levels.some(level => level.id === attic.id)).toBe(false);
    expect(history.undo().levels.at(-1)).toEqual(attic);
    expect(() => history.execute({ type: "level.remove", levelId: "ground" })).toThrow(/building elements reference it/);
  });

  it("prevents deleting a storey that still owns an explicit floor boundary", () => {
    const level = { id: "empty-boundary", name: "Boundary only", elevation: 6.2, floorToFloor: 2.8,
      floorRegions: [{ outer: [[0, 0], [2, 0], [2, 2], [0, 2]] as const, holes: [] }] };
    const history = new BuildingEditHistory({ ...demoBuilding, levels: [...demoBuilding.levels, level] });
    expect(() => history.execute({ type: "level.remove", levelId: level.id })).toThrow(/building elements reference it/);
  });
  it("prevents deleting a storey with standalone structural nodes", () => {
    const attic = { id: "attic", name: "Attic", elevation: 6.2, floorToFloor: 2.8 };
    const structural = { columns: [], beams: [], foundations: [], nodes: [
      { id: "attic-node", levelId: "attic", position: [1, 1] as const, elevation: 6.2 },
    ] };
    const history = new BuildingEditHistory({ ...demoBuilding, levels: [...demoBuilding.levels, attic], structural });
    expect(() => history.execute({ type: "level.remove", levelId: "attic" })).toThrow(/structural elements reference it/);
  });

  it("allows metadata-only edits without revalidating unrelated legacy stair geometry", () => {
    const invalidStair = { ...demoBuilding.stairs[0], riserHeight: demoBuilding.stairs[0].riserHeight * 1.1 };
    const building = { ...demoBuilding, stairs: [invalidStair] };
    const history = new BuildingEditHistory(building);
    history.execute({ type: "level.update", levelId: "ground", patch: { name: "Lower floor" } });
    expect(history.snapshot.levels[0].name).toBe("Lower floor");
  });

  it("propagates storey elevation changes to standalone structural geometry", () => {
    const structural = {
      columns: [{ id: "column-ground", levelId: "ground", center: [0, 0] as const, width: 0.3, depth: 0.3, height: 3, baseElevation: 0 }],
      beams: [], foundations: [],
      nodes: [{ id: "ground-node", levelId: "ground", position: [0, 0] as const, elevation: 0 }],
    };
    const history = new BuildingEditHistory({ ...demoBuilding, stairs: [], structural });
    history.execute({ type: "level.update", levelId: "ground", patch: { elevation: 0.2 } });
    expect(history.snapshot.levels[0].elevation).toBe(0.2);
    expect(history.snapshot.structural?.columns[0].baseElevation).toBe(0.2);
    expect(history.snapshot.structural?.nodes?.[0].elevation).toBe(0.2);
  });

});

describe("parametric storey slab thickness", () => {
  it("updates slab thickness and restores the exact legacy value through undo and redo", () => {
    const history = new BuildingEditHistory(demoBuilding);
    history.execute({ type: "level.update", levelId: "ground", patch: { slabThickness: 0.24 } });
    expect(history.snapshot.levels[0].slabThickness).toBe(0.24);

    expect(history.undo().levels[0].slabThickness).toBeUndefined();
    expect(history.redo().levels[0].slabThickness).toBe(0.24);
  });

  it("rejects non-positive and non-finite slab thickness without changing history", () => {
    const history = new BuildingEditHistory(demoBuilding);
    for (const slabThickness of [0, -0.1, Number.NaN, Number.POSITIVE_INFINITY]) {
      expect(() => history.execute({
        type: "level.update",
        levelId: "ground",
        patch: { slabThickness },
      })).toThrow(/slab thickness/);
    }
    expect(history.snapshot).toBe(demoBuilding);
    expect(history.canUndo).toBe(false);
  });
});


describe("parametric roof authoring commands", () => {
  const roof = {
    id: "roof-main",
    levelId: "ground",
    name: "Main roof",
    regions: [{ outer: [[0, 0], [8, 0], [8, 6], [0, 6]] as const, holes: [[[2, 2], [2, 4], [4, 4], [4, 2]] as const] }],
    origin: [4, 3] as const,
    elevationOffset: 3,
    slopeX: 0.05,
    slopeZ: 0.12,
    thickness: 0.18,
  };

  it("adds, edits, removes and restores a roof through immutable undo/redo history", () => {
    const history = new BuildingEditHistory(demoBuilding);
    history.execute({ type: "roof.add", roof });
    expect(history.snapshot.roofs?.[0]).toEqual(roof);
    expect(history.snapshot.roofs?.[0]).not.toBe(roof);

    history.execute({ type: "roof.update", roofId: roof.id, patch: { slopeZ: 0.2, elevationOffset: 3.1 } });
    expect(history.snapshot.roofs?.[0]).toMatchObject({ slopeZ: 0.2, elevationOffset: 3.1 });
    expect(history.undo().roofs?.[0]).toEqual(roof);
    expect(history.redo().roofs?.[0]).toMatchObject({ slopeZ: 0.2, elevationOffset: 3.1 });

    history.execute({ type: "roof.remove", roofId: roof.id });
    expect(history.snapshot.roofs).toEqual([]);
    expect(history.undo().roofs?.[0]).toMatchObject({ id: roof.id, regions: roof.regions });
  });

  it("rejects invalid roof dimensions, regions, references and cross-element IDs atomically", () => {
    const history = new BuildingEditHistory(demoBuilding);
    for (const invalid of [
      { ...roof, thickness: 0 },
      { ...roof, slopeX: Number.NaN },
      { ...roof, levelId: "missing-level" },
      { ...roof, id: "g-ext-1" },
      { ...roof, regions: [{ outer: [[0, 0], [2, 2], [0, 2], [2, 0]] as const, holes: [] }] },
      { ...roof, regions: [
        { outer: [[0, 0], [5, 0], [5, 5], [0, 5]] as const, holes: [] },
        { outer: [[4, 4], [8, 4], [8, 8], [4, 8]] as const, holes: [] },
      ] },
    ]) {
      expect(() => history.execute({ type: "roof.add", roof: invalid })).toThrow();
    }
    expect(history.snapshot).toBe(demoBuilding);
    expect(history.canUndo).toBe(false);
  });

  it("allows adjacent regions and nested islands inside explicit holes", () => {
    const adjacent = {
      ...roof,
      id: "roof-adjacent",
      regions: [
        { outer: [[0, 0], [4, 0], [4, 6], [0, 6]] as const, holes: [] },
        { outer: [[4, 0], [8, 0], [8, 6], [4, 6]] as const, holes: [] },
      ],
    };
    expect(applyBuildingEdit(demoBuilding, { type: "roof.add", roof: adjacent }).building.roofs).toHaveLength(1);

    const nestedIsland = {
      ...roof,
      id: "roof-nested-island",
      regions: [
        { outer: [[0, 0], [8, 0], [8, 8], [0, 8]] as const, holes: [[[2, 2], [2, 6], [6, 6], [6, 2]] as const] },
        { outer: [[3, 3], [5, 3], [5, 5], [3, 5]] as const, holes: [] },
      ],
    };
    expect(applyBuildingEdit(demoBuilding, { type: "roof.add", roof: nestedIsland }).building.roofs).toHaveLength(1);
  });

  it("duplicates roof geometry with a remapped ID and storey reference, then undoes it atomically", () => {
    const history = new BuildingEditHistory({ ...demoBuilding, roofs: [roof] });
    history.execute({
      type: "level.duplicate",
      sourceLevelId: "ground",
      duplicateLevel: { id: "ground-copy", name: "Ground copy", elevation: 6.2, floorToFloor: 3.2 },
      idPrefix: "copy-",
    });
    expect(history.snapshot.roofs).toHaveLength(2);
    expect(history.snapshot.roofs?.[1]).toMatchObject({ id: "copy-roof-main", levelId: "ground-copy", regions: roof.regions });
    expect(history.undo().roofs).toEqual([roof]);
    expect(history.redo().roofs).toHaveLength(2);
  });

  it("prevents deleting a storey that still owns a roof", () => {
    const history = new BuildingEditHistory(demoBuilding);
    history.execute({ type: "level.add", level: { id: "attic", name: "Attic", elevation: 6.2, floorToFloor: 2.5 } });
    history.execute({ type: "roof.add", roof: { ...roof, id: "attic-roof", levelId: "attic" } });
    expect(() => history.execute({ type: "level.remove", levelId: "attic" })).toThrow(/building elements reference it/);
    expect(history.snapshot.roofs?.[0].id).toBe("attic-roof");
  });
});



describe("parametric ceiling authoring commands", () => {
  const ceiling = {
    id: "ceiling-main",
    levelId: "ground",
    name: "Main ceiling",
    regions: [
      { outer: [[0, 0], [8, 0], [8, 6], [0, 6]] as const, holes: [[[2, 2], [2, 4], [4, 4], [4, 2]] as const] },
      { outer: [[2.5, 2.5], [3.5, 2.5], [3.5, 3.5], [2.5, 3.5]] as const, holes: [] },
    ],
    elevationOffset: 2.7,
    thickness: 0.15,
  };

  it("adds, edits, removes and restores a ceiling through immutable undo/redo history", () => {
    const history = new BuildingEditHistory(demoBuilding);
    history.execute({ type: "ceiling.add", ceiling });
    expect(history.snapshot.ceilings?.[0]).toEqual(ceiling);
    expect(history.snapshot.ceilings?.[0]).not.toBe(ceiling);

    history.execute({ type: "ceiling.update", ceilingId: ceiling.id, patch: { elevationOffset: 2.8, thickness: 0.18 } });
    expect(history.snapshot.ceilings?.[0]).toMatchObject({ elevationOffset: 2.8, thickness: 0.18 });
    expect(history.undo().ceilings?.[0]).toEqual(ceiling);
    expect(history.redo().ceilings?.[0]).toMatchObject({ elevationOffset: 2.8, thickness: 0.18 });

    history.execute({ type: "ceiling.remove", ceilingId: ceiling.id });
    expect(history.snapshot.ceilings).toEqual([]);
    expect(history.undo().ceilings?.[0]).toMatchObject({ elevationOffset: 2.8, thickness: 0.18 });
  });

  it("preserves parametric service openings through immutable edits and undo/redo", () => {
    const history = new BuildingEditHistory(demoBuilding);
    const opening = {
      id: "ceiling-opening-main",
      name: "Duct penetration",
      center: [6, 3] as const,
      width: 0.6,
      depth: 0.4,
      rotationRad: Math.PI / 4,
    };
    history.execute({ type: "ceiling.add", ceiling: { ...ceiling, openings: [opening] } });
    expect(history.snapshot.ceilings?.[0].openings).toEqual([opening]);
    expect(history.snapshot.ceilings?.[0].openings?.[0].center).not.toBe(opening.center);

    const resized = { ...opening, width: 0.8 };
    history.execute({ type: "ceiling.update", ceilingId: ceiling.id, patch: { openings: [resized] } });
    expect(history.snapshot.ceilings?.[0].openings).toEqual([resized]);
    expect(history.undo().ceilings?.[0].openings).toEqual([opening]);
    expect(history.redo().ceilings?.[0].openings).toEqual([resized]);

    history.execute({ type: "ceiling.update", ceilingId: ceiling.id, patch: { openings: [] } });
    expect(history.snapshot.ceilings?.[0].openings).toEqual([]);
    expect(history.undo().ceilings?.[0].openings).toEqual([resized]);
  });

  it("rejects invalid ceiling dimensions, regions, references and cross-element IDs atomically", () => {
    const history = new BuildingEditHistory(demoBuilding);
    for (const invalid of [
      { ...ceiling, thickness: 0 },
      { ...ceiling, elevationOffset: Number.NaN },
      { ...ceiling, levelId: "missing-level" },
      { ...ceiling, id: "g-ext-1" },
      { ...ceiling, regions: [{ outer: [[0, 0], [2, 2], [0, 2], [2, 0]] as const, holes: [] }] },
      { ...ceiling, regions: [
        { outer: [[0, 0], [5, 0], [5, 5], [0, 5]] as const, holes: [] },
        { outer: [[4, 4], [8, 4], [8, 8], [4, 8]] as const, holes: [] },
      ] },
    ]) {
      expect(() => history.execute({ type: "ceiling.add", ceiling: invalid })).toThrow();
    }
    expect(history.snapshot).toBe(demoBuilding);
    expect(history.canUndo).toBe(false);
  });

  it("remaps nested service-opening IDs when duplicating a storey", () => {
    const opening = {
      id: "ceiling-opening-main", name: "Service opening",
      center: [6, 3] as const, width: 0.6, depth: 0.4, rotationRad: 0,
    };
    const sourceCeiling = { ...ceiling, openings: [opening] };
    const history = new BuildingEditHistory({ ...demoBuilding, ceilings: [sourceCeiling] });
    history.execute({
      type: "level.duplicate",
      sourceLevelId: "ground",
      duplicateLevel: { id: "ground-copy", name: "Ground copy", elevation: 6.2, floorToFloor: 3.2 },
      idPrefix: "copy-",
    });
    expect(history.snapshot.ceilings?.[1].openings).toEqual([
      { ...opening, id: "copy-ceiling-opening-main" },
    ]);
    expect(history.undo().ceilings).toEqual([sourceCeiling]);
    expect(history.redo().ceilings?.[1].openings?.[0].id).toBe("copy-ceiling-opening-main");
  });

  it("duplicates ceiling regions with remapped IDs and protects storey deletion", () => {
    const history = new BuildingEditHistory({ ...demoBuilding, ceilings: [ceiling] });
    history.execute({
      type: "level.duplicate",
      sourceLevelId: "ground",
      duplicateLevel: { id: "ground-copy", name: "Ground copy", elevation: 6.2, floorToFloor: 3.2 },
      idPrefix: "copy-",
    });
    expect(history.snapshot.ceilings).toHaveLength(2);
    expect(history.snapshot.ceilings?.[1]).toMatchObject({
      id: "copy-ceiling-main",
      levelId: "ground-copy",
      regions: ceiling.regions,
    });
    expect(history.undo().ceilings).toEqual([ceiling]);
    expect(history.redo().ceilings).toHaveLength(2);
    expect(() => history.execute({ type: "level.remove", levelId: "ground-copy" })).toThrow(/building elements reference it/);
  });
});

describe("parametric window assembly edit history", () => {
  const windowAssembly = { frameWidth: 0.05, frameDepth: 0.06, glazingThickness: 0.006 };

  it("adds, undoes and redoes nested frame/glazing metadata without losing the prior state", () => {
    const opening = demoBuilding.openings.find(item => item.id === "g-window-north")!;
    const updated = applyBuildingEdit(demoBuilding, {
      type: "opening.update", openingId: opening.id, patch: { windowAssembly },
    });
    expect(updated.building.openings.find(item => item.id === opening.id)?.windowAssembly).toEqual(windowAssembly);
    const undone = applyBuildingEdit(updated.building, updated.inverse);
    expect(undone.building.openings.find(item => item.id === opening.id)?.windowAssembly).toBeUndefined();
    const redone = applyBuildingEdit(undone.building, undone.inverse);
    expect(redone.building.openings.find(item => item.id === opening.id)?.windowAssembly).toEqual(windowAssembly);
  });

  it("rejects invalid or door-incompatible window assembly edits atomically", () => {
    const opening = demoBuilding.openings.find(item => item.id === "g-window-north")!;
    expect(() => applyBuildingEdit(demoBuilding, {
      type: "opening.update", openingId: opening.id,
      patch: { windowAssembly: { ...windowAssembly, frameDepth: 0.5 } },
    })).toThrow(/window frame\/glazing assembly/i);
    const door = demoBuilding.openings.find(item => item.kind === "door")!;
    expect(() => applyBuildingEdit(demoBuilding, {
      type: "opening.update", openingId: door.id, patch: { windowAssembly },
    })).toThrow(/window frame\/glazing assembly/i);
  });
});

describe("nested room-topology assignment edit history", () => {
  const assignment = {
    sourceRingId: "ring:outer",
    sourceFingerprint: "ring-v1:[[0,0],[4,0],[4,4],[0,4]]",
    roomId: "courtyard-suite",
    name: "Courtyard suite",
  };

  it("deep-clones, validates and restores assignments through level update undo/redo", () => {
    const history = new BuildingEditHistory(demoBuilding);
    history.execute({
      type: "level.update",
      levelId: "ground",
      patch: { roomTopologyAssignments: [assignment] },
    });
    expect(history.snapshot.levels.find(level => level.id === "ground")?.roomTopologyAssignments).toEqual([assignment]);
    history.undo();
    expect(history.snapshot.levels.find(level => level.id === "ground")?.roomTopologyAssignments).toBeUndefined();
    history.redo();
    expect(history.snapshot.levels.find(level => level.id === "ground")?.roomTopologyAssignments).toEqual([assignment]);
    expect(() => history.execute({
      type: "level.update",
      levelId: "ground",
      patch: { roomTopologyAssignments: [assignment, assignment] },
    })).toThrow(/duplicate room-topology source ring/i);
  });

  it("does not copy source-ring assignments when duplicating a storey with remapped wall IDs", () => {
    const source = {
      ...demoBuilding,
      levels: demoBuilding.levels.map(level => level.id === "ground"
        ? { ...level, roomTopologyAssignments: [assignment] }
        : level),
    };
    const result = applyBuildingEdit(source, {
      type: "level.duplicate",
      sourceLevelId: "ground",
      duplicateLevel: {
        id: "ground-copy",
        name: "Ground copy",
        elevation: 6.2,
        floorToFloor: 3.2,
        roomTopologyAssignments: [assignment],
      },
      idPrefix: "copy-",
    });
    expect(result.building.levels.find(level => level.id === "ground-copy")?.roomTopologyAssignments).toBeUndefined();
  });
});


describe("region-v2 nested room assignment history", () => {
  it("accepts complete-region fingerprints and preserves them through undo/redo", () => {
    const assignment = {
      sourceRingId: "ring:outer",
      sourceFingerprint: 'region-v2:{"outer":"ring-v1:[]","holes":[]}',
      roomId: "main", name: "Main",
    };
    const history = new BuildingEditHistory(demoBuilding);
    history.execute({ type: "level.update", levelId: "ground", patch: { roomTopologyAssignments: [assignment] } });
    expect(history.snapshot.levels.find(level => level.id === "ground")?.roomTopologyAssignments).toEqual([assignment]);
    history.undo();
    history.redo();
    expect(history.snapshot.levels.find(level => level.id === "ground")?.roomTopologyAssignments).toEqual([assignment]);
  });
});
