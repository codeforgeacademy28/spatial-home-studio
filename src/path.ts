/**
 * Route planning for click-to-walk.
 *
 * Each level gets a lazy grid: a cell is tested only when the search reaches
 * it, so a short walk costs a short search. A* runs on the grid with eight
 * directions and no corner cutting, then the path is pulled straight wherever
 * the line of sight is clear.
 *
 * Between levels the route follows the stair itself, step by step, so the
 * visitor climbs the real stair and does not teleport.
 */

import { levelOf, type House } from "./model";
import { stairSteps } from "./stairs";

export interface Point {
  x: number;
  z: number;
}

export interface Bounds {
  minX: number;
  maxX: number;
  minZ: number;
  maxZ: number;
}

export const CELL = 0.15;

export class PathGrid {
  readonly cols: number;
  readonly rows: number;
  /** 0 not tested yet, 1 open, 2 blocked. */
  private readonly state: Uint8Array;

  constructor(
    readonly bounds: Bounds,
    readonly cell: number,
    private readonly test: (x: number, z: number) => boolean,
  ) {
    this.cols = Math.max(1, Math.ceil((bounds.maxX - bounds.minX) / cell));
    this.rows = Math.max(1, Math.ceil((bounds.maxZ - bounds.minZ) / cell));
    this.state = new Uint8Array(this.cols * this.rows);
  }

  col(x: number): number {
    return Math.floor((x - this.bounds.minX) / this.cell);
  }

  row(z: number): number {
    return Math.floor((z - this.bounds.minZ) / this.cell);
  }

  centre(col: number, row: number): Point {
    return { x: this.bounds.minX + (col + 0.5) * this.cell, z: this.bounds.minZ + (row + 0.5) * this.cell };
  }

  inside(col: number, row: number): boolean {
    return col >= 0 && row >= 0 && col < this.cols && row < this.rows;
  }

  open(col: number, row: number): boolean {
    if (!this.inside(col, row)) return false;
    const index = row * this.cols + col;
    let value = this.state[index];
    if (value === 0) {
      const p = this.centre(col, row);
      value = this.test(p.x, p.z) ? 1 : 2;
      this.state[index] = value;
    }
    return value === 1;
  }

  /** The nearest open cell to a point, searched in growing rings. */
  nearestOpen(point: Point, reach: number): { col: number; row: number } | null {
    const c0 = this.col(point.x);
    const r0 = this.row(point.z);
    const rings = Math.ceil(reach / this.cell);
    if (this.open(c0, r0)) return { col: c0, row: r0 };
    for (let ring = 1; ring <= rings; ring++) {
      let best: { col: number; row: number; d: number } | null = null;
      for (let dc = -ring; dc <= ring; dc++) {
        for (let dr = -ring; dr <= ring; dr++) {
          if (Math.max(Math.abs(dc), Math.abs(dr)) !== ring) continue;
          if (!this.open(c0 + dc, r0 + dr)) continue;
          const d = dc * dc + dr * dr;
          if (!best || d < best.d) best = { col: c0 + dc, row: r0 + dr, d };
        }
      }
      if (best) return { col: best.col, row: best.row };
    }
    return null;
  }

  /** True when every cell along the straight line between two points is open. */
  clear(a: Point, b: Point): boolean {
    const length = Math.hypot(b.x - a.x, b.z - a.z);
    const steps = Math.max(1, Math.ceil(length / (this.cell * 0.5)));
    for (let i = 0; i <= steps; i++) {
      const t = i / steps;
      if (!this.open(this.col(a.x + (b.x - a.x) * t), this.row(a.z + (b.z - a.z) * t))) return false;
    }
    return true;
  }
}

class MinHeap {
  private readonly items: { key: number; f: number }[] = [];

  get size(): number {
    return this.items.length;
  }

  push(key: number, f: number): void {
    const items = this.items;
    items.push({ key, f });
    let i = items.length - 1;
    while (i > 0) {
      const parent = (i - 1) >> 1;
      if (items[parent].f <= items[i].f) break;
      [items[parent], items[i]] = [items[i], items[parent]];
      i = parent;
    }
  }

  pop(): number {
    const items = this.items;
    const top = items[0];
    const last = items.pop()!;
    if (items.length) {
      items[0] = last;
      let i = 0;
      for (;;) {
        const l = i * 2 + 1;
        const r = l + 1;
        let m = i;
        if (l < items.length && items[l].f < items[m].f) m = l;
        if (r < items.length && items[r].f < items[m].f) m = r;
        if (m === i) break;
        [items[m], items[i]] = [items[i], items[m]];
        i = m;
      }
    }
    return top.key;
  }
}

/** A* between two points on one grid. Returns waypoints, or null when there is no way. */
export function findPath(grid: PathGrid, from: Point, to: Point, reach = 1.2): Point[] | null {
  const start = grid.nearestOpen(from, reach);
  const goal = grid.nearestOpen(to, reach);
  if (!start || !goal) return null;

  const cols = grid.cols;
  const startKey = start.row * cols + start.col;
  const goalKey = goal.row * cols + goal.col;
  const cost = new Map<number, number>([[startKey, 0]]);
  const parent = new Map<number, number>();
  const closed = new Set<number>();
  const heap = new MinHeap();
  const octile = (c: number, r: number) => {
    const dx = Math.abs(c - goal.col);
    const dz = Math.abs(r - goal.row);
    return Math.max(dx, dz) + (Math.SQRT2 - 1) * Math.min(dx, dz);
  };
  heap.push(startKey, octile(start.col, start.row));

  let found = false;
  let guard = 0;
  while (heap.size > 0 && guard++ < 200000) {
    const key = heap.pop();
    if (closed.has(key)) continue;
    closed.add(key);
    if (key === goalKey) {
      found = true;
      break;
    }
    const c = key % cols;
    const r = (key - c) / cols;
    const base = cost.get(key)!;
    for (let dc = -1; dc <= 1; dc++) {
      for (let dr = -1; dr <= 1; dr++) {
        if (dc === 0 && dr === 0) continue;
        const nc = c + dc;
        const nr = r + dr;
        if (!grid.open(nc, nr)) continue;
        if (dc !== 0 && dr !== 0 && (!grid.open(c + dc, r) || !grid.open(c, r + dr))) continue;
        const next = nr * cols + nc;
        if (closed.has(next)) continue;
        const total = base + (dc !== 0 && dr !== 0 ? Math.SQRT2 : 1);
        if (total < (cost.get(next) ?? Infinity)) {
          cost.set(next, total);
          parent.set(next, key);
          heap.push(next, total + octile(nc, nr));
        }
      }
    }
  }
  if (!found) return null;

  const cells: Point[] = [];
  for (let key: number | undefined = goalKey; key !== undefined; key = parent.get(key)) {
    const c = key % cols;
    cells.push(grid.centre(c, (key - c) / cols));
  }
  cells.reverse();

  // Exact ends when the ends themselves are open, so the walker arrives where they clicked.
  const path: Point[] = cells;
  if (grid.open(grid.col(from.x), grid.row(from.z))) path[0] = { ...from };
  if (grid.open(grid.col(to.x), grid.row(to.z))) path[path.length - 1] = { ...to };

  // Pull the path straight wherever the line of sight is clear.
  const pulled: Point[] = [path[0]];
  let anchor = 0;
  while (anchor < path.length - 1) {
    let far = path.length - 1;
    while (far > anchor + 1 && !grid.clear(path[anchor], path[far])) far--;
    pulled.push(path[far]);
    anchor = far;
  }
  return pulled;
}

export interface RouteInput {
  house: House;
  bounds: Bounds;
  startLevel: string;
  start: Point;
  goalLevel: string;
  goal: Point;
  /** Whether a person can stand at this point on this level. */
  isOpen: (levelId: string, x: number, z: number) => boolean;
  cell?: number;
  /** Reuse grids between calls, keyed by level id. */
  grids?: Map<string, PathGrid>;
}

interface Hop {
  stairId: string;
  up: boolean;
  next: string;
}

/** Shortest list of stairs to take from one level to another, or null. */
export function levelHops(house: House, from: string, to: string): Hop[] | null {
  if (from === to) return [];
  const queue: { level: string; hops: Hop[] }[] = [{ level: from, hops: [] }];
  const seen = new Set<string>([from]);
  while (queue.length) {
    const { level, hops } = queue.shift()!;
    for (const stair of house.stairs) {
      let next: string | null = null;
      let up = true;
      if (stair.from === level) next = stair.to;
      else if (stair.to === level) {
        next = stair.from;
        up = false;
      }
      if (!next || seen.has(next)) continue;
      const path = [...hops, { stairId: stair.id, up, next }];
      if (next === to) return path;
      seen.add(next);
      queue.push({ level: next, hops: path });
    }
  }
  return null;
}

/** Waypoints along a stair, one per tread, from the foot to the top or back. */
export function stairWaypoints(house: House, stairId: string, up: boolean): Point[] {
  const stair = house.stairs.find((item) => item.id === stairId);
  if (!stair) return [];
  const lower = levelOf(house, stair.from);
  const upper = levelOf(house, stair.to);
  const points = stairSteps(stair, lower.floor, upper.floor).map((step) => ({ x: (step.x0 + step.x1) / 2, z: (step.z0 + step.z1) / 2 }));
  return up ? points : points.reverse();
}

/**
 * A full route from one place to another, across levels if needed.
 * The first point is the start and the last is the goal. Returns null when
 * the goal cannot be reached.
 */
export function planRoute(input: RouteInput): Point[] | null {
  const { house, bounds, startLevel, goalLevel } = input;
  const cell = input.cell ?? CELL;
  const grids = input.grids ?? new Map<string, PathGrid>();
  const gridFor = (levelId: string): PathGrid => {
    let grid = grids.get(levelId);
    if (!grid) {
      grid = new PathGrid(bounds, cell, (x, z) => input.isOpen(levelId, x, z));
      grids.set(levelId, grid);
    }
    return grid;
  };

  const hops = levelHops(house, startLevel, goalLevel);
  if (!hops) return null;

  const route: Point[] = [];
  const append = (points: Point[]) => {
    for (const point of points) {
      const last = route[route.length - 1];
      if (!last || Math.hypot(last.x - point.x, last.z - point.z) > 1e-6) route.push(point);
    }
  };

  let level = startLevel;
  let at = input.start;
  for (const hop of hops) {
    const steps = stairWaypoints(house, hop.stairId, hop.up);
    if (steps.length === 0) return null;
    const walk = findPath(gridFor(level), at, steps[0]);
    if (!walk) return null;
    append(walk);
    append(steps);
    level = hop.next;
    at = steps[steps.length - 1];
  }

  const last = findPath(gridFor(level), at, input.goal);
  if (!last) return null;
  append(last);
  return route;
}
