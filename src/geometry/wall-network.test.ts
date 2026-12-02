import { describe, expect, it } from "vitest";
import { buildWallNetwork, type WallBaseline } from "./wall-network";

const tol = { linear: 1e-8, area: 1e-10 };
const wall = (id: string, ax: number, ay: number, bx: number, by: number): WallBaseline => ({
  id, a: { x: ax, y: ay }, b: { x: bx, y: by },
});

describe("wall network topology and bounded room extraction", () => {
  it("extracts one bounded face from a closed rectangular wall loop", () => {
    const result = buildWallNetwork([
      wall("south", 0, 0, 5, 0),
      wall("east", 5, 0, 5, 4),
      wall("north", 5, 4, 0, 4),
      wall("west", 0, 4, 0, 0),
    ], tol);
    expect(result.valid).toBe(true);
    expect(result.rooms).toHaveLength(1);
    expect(result.rooms[0].area).toBe(20);
    expect(result.rooms[0].wallIds).toEqual(["east", "north", "south", "west"]);
    expect(result.rooms[0].boundary).toHaveLength(4);
  });

  it("splits a T-junction at the exact endpoint-on-baseline intersection", () => {
    const result = buildWallNetwork([
      wall("bottom", 0, 0, 6, 0),
      wall("left", 0, 0, 0, 4),
      wall("top", 0, 4, 6, 4),
      wall("right", 6, 4, 6, 0),
      wall("partition", 3, 0, 3, 4),
    ], tol);
    expect(result.nodes.some(node => node.point.x === 3 && node.point.y === 0)).toBe(true);
    expect(result.edges.filter(edge => edge.wallId === "bottom")).toHaveLength(2);
    expect(result.rooms).toHaveLength(2);
    expect(result.rooms.map(room => room.area)).toEqual([12, 12]);
  });

  it("splits a proper crossing into a four-way graph node", () => {
    const result = buildWallNetwork([
      wall("horizontal", -2, 0, 2, 0),
      wall("vertical", 0, -2, 0, 2),
    ], tol);
    const centre = result.nodes.find(node => node.point.x === 0 && node.point.y === 0);
    expect(centre?.incidentWallIds).toEqual(["horizontal", "vertical"]);
    expect(result.edges).toHaveLength(4);
    expect(result.rooms).toHaveLength(0);
  });

  it("reports collinear overlap instead of silently merging walls", () => {
    const result = buildWallNetwork([
      wall("one", 0, 0, 4, 0),
      wall("two", 2, 0, 6, 0),
    ], tol);
    expect(result.valid).toBe(false);
    expect(result.issues.some(issue => issue.code === "OVERLAPPING_WALLS")).toBe(true);
    expect(result.rooms).toHaveLength(0);
  });

  it("reports dangling endpoints and rejects degenerate baselines", () => {
    const open = buildWallNetwork([wall("open", 0, 0, 2, 0)], tol);
    expect(open.issues.filter(issue => issue.code === "DANGLING_ENDPOINT")).toHaveLength(2);
    expect(open.valid).toBe(true);

    const invalid = buildWallNetwork([wall("bad", 1, 1, 1, 1)], tol);
    expect(invalid.valid).toBe(false);
    expect(invalid.issues.some(issue => issue.code === "DEGENERATE_WALL")).toBe(true);
  });

  it("is deterministic regardless of input wall order", () => {
    const input = [
      wall("a", 0, 0, 4, 0),
      wall("b", 4, 0, 4, 3),
      wall("c", 4, 3, 0, 3),
      wall("d", 0, 3, 0, 0),
    ];
    expect(buildWallNetwork(input, tol)).toEqual(buildWallNetwork([...input].reverse(), tol));
  });
});


describe("wall-network junctions within the declared linear tolerance", () => {
  it("nodes a near T-junction endpoint against a long host baseline", () => {
    const result = buildWallNetwork([
      wall("bottom", 0, 0, 6, 0),
      wall("left", 0, 0, 0, 4),
      wall("top", 0, 4, 6, 4),
      wall("right", 6, 4, 6, 0),
      wall("partition", 3, 5e-9, 3, 4),
    ], tol);
    const junction = result.nodes.find(node =>
      node.incidentWallIds.includes("bottom") && node.incidentWallIds.includes("partition"),
    );
    expect(junction).toBeDefined();
    expect(result.edges.filter(edge => edge.wallId === "bottom")).toHaveLength(2);
    expect(result.rooms).toHaveLength(2);
    for (const room of result.rooms) expect(room.area).toBeCloseTo(12, 6);
  });

  it("does not weld an endpoint beyond the declared linear tolerance", () => {
    const result = buildWallNetwork([
      wall("host", 0, 0, 10, 0),
      wall("branch", 5, 2e-8, 5, 2),
    ], tol);
    expect(result.nodes.some(node =>
      node.incidentWallIds.includes("host") && node.incidentWallIds.includes("branch"),
    )).toBe(false);
    expect(result.edges.filter(edge => edge.wallId === "host")).toHaveLength(1);
  });
});


describe("Euclidean endpoint tolerance in wall-network noding", () => {
  it("does not weld a diagonal endpoint whose radial distance exceeds tolerance", () => {
    const result = buildWallNetwork([
      wall("host", 0, 0, 10, 10),
      wall("branch", -0.8e-8, -0.8e-8, -0.8e-8, -1),
    ], tol);
    expect(result.nodes.some(node =>
      node.incidentWallIds.includes("host") && node.incidentWallIds.includes("branch"),
    )).toBe(false);
    expect(result.edges.filter(edge => edge.wallId === "host")).toHaveLength(1);
    expect(result.edges.filter(edge => edge.wallId === "branch")).toHaveLength(1);
  });

  it("welds a diagonal endpoint whose radial distance is within tolerance", () => {
    const result = buildWallNetwork([
      wall("host", 0, 0, 10, 10),
      wall("branch", -0.6e-8, -0.6e-8, -0.6e-8, -1),
    ], tol);
    expect(result.nodes.some(node =>
      node.incidentWallIds.includes("host") && node.incidentWallIds.includes("branch"),
    )).toBe(true);
  });
});


describe("endpoint-to-endpoint tolerance welding", () => {
  it("uses a deterministic graph endpoint when two diagonal endpoints are within radial tolerance", () => {
    const endpoint = { x: -0.6e-8, y: -0.6e-8 };
    const variants = [
      [
        wall("host", 0, 0, 10, 10),
        wall("branch", endpoint.x, endpoint.y, endpoint.x, -1),
      ],
      [
        wall("host", 10, 10, 0, 0),
        wall("branch", endpoint.x, -1, endpoint.x, endpoint.y),
      ],
      [
        wall("branch", endpoint.x, -1, endpoint.x, endpoint.y),
        wall("host", 10, 10, 0, 0),
      ],
    ];

    for (const input of variants) {
      const result = buildWallNetwork(input, tol);
      const junction = result.nodes.find(node =>
        node.incidentWallIds.includes("host") && node.incidentWallIds.includes("branch"),
      );
      expect(junction).toBeDefined();
      expect(junction?.point).toEqual(endpoint);
    }
  });
});


describe("interior T-junction endpoint projection", () => {
  it("snaps a near branch endpoint onto the host baseline independent of order and direction", () => {
    const variants = [
      [wall("host", 0, 0, 6, 0), wall("branch", 3, 5e-9, 3, 4)],
      [wall("host", 6, 0, 0, 0), wall("branch", 3, 4, 3, 5e-9)],
      [wall("branch", 3, 5e-9, 3, 4), wall("host", 0, 0, 6, 0)],
    ];
    for (const input of variants) {
      const result = buildWallNetwork(input, tol);
      const junction = result.nodes.find(node =>
        node.incidentWallIds.includes("host") && node.incidentWallIds.includes("branch"),
      );
      expect(junction?.point).toEqual({ x: 3, y: 0 });
      expect(result.edges.filter(edge => edge.wallId === "host")
        .every(edge => edge.start.y === 0 && edge.end.y === 0)).toBe(true);
      expect(result.edges.filter(edge => edge.wallId === "branch")
        .some(edge => edge.start.y === 0 || edge.end.y === 0)).toBe(true);
    }
  });
});
