import * as THREE from "three";
import {
  DEFAULT_HEAD,
  DEFAULT_SILL,
  levelOf,
  roofFootprint,
  roofLevel,
  roomCentre,
  wallAxis,
  wallHeight,
  wallSpan,
  type House,
  type Room,
  type Wall,
} from "./model";
import type { Materials } from "./materials";
import { resolveRoof, roofSolid } from "./roof";
import { stairSteps } from "./stairs";

export interface Collider {
  x0: number;
  x1: number;
  z0: number;
  z1: number;
  y0: number;
  y1: number;
}

export interface RoomLabel {
  room: Room;
  x: number;
  y: number;
  z: number;
}

export interface BuiltHouse {
  group: THREE.Group;
  colliders: Collider[];
  walkables: THREE.Mesh[];
  pickables: THREE.Mesh[];
  labels: RoomLabel[];
  furnitureGroup: THREE.Group;
}

const FINISH: Record<string, string> = {
  oak: "wood",
  warm: "woodLight",
  marble: "marble",
  kitchen: "tileKitchen",
  bath: "tileBath",
  terrace: "terrace",
  grass: "grass",
  concrete: "concrete",
};

/** Collects quads into one buffer per material, so the house draws in few calls. */
class Batcher {
  private readonly buckets = new Map<string, { p: number[]; n: number[]; uv: number[]; i: number[] }>();

  private bucket(key: string) {
    let bucket = this.buckets.get(key);
    if (!bucket) {
      bucket = { p: [], n: [], uv: [], i: [] };
      this.buckets.set(key, bucket);
    }
    return bucket;
  }

  private quad(key: string, points: number[][], normal: number[]): void {
    const bucket = this.bucket(key);
    const base = bucket.p.length / 3;
    const [nx, ny, nz] = normal;
    const ax = Math.abs(nx);
    const ay = Math.abs(ny);
    const az = Math.abs(nz);
    for (const [x, y, z] of points) {
      bucket.p.push(x, y, z);
      bucket.n.push(nx, ny, nz);
      if (ay >= ax && ay >= az) bucket.uv.push(x, -z);
      else if (ax >= az) bucket.uv.push(nx > 0 ? -z : z, y);
      else bucket.uv.push(nz > 0 ? x : -x, y);
    }
    bucket.i.push(base, base + 1, base + 2, base, base + 2, base + 3);
  }

  box(x0: number, x1: number, y0: number, y1: number, z0: number, z1: number, key: string): void {
    if (x1 - x0 < 1e-5 || y1 - y0 < 1e-5 || z1 - z0 < 1e-5) return;
    this.quad(key, [[x0, y0, z1], [x1, y0, z1], [x1, y1, z1], [x0, y1, z1]], [0, 0, 1]);
    this.quad(key, [[x1, y0, z0], [x0, y0, z0], [x0, y1, z0], [x1, y1, z0]], [0, 0, -1]);
    this.quad(key, [[x1, y0, z1], [x1, y0, z0], [x1, y1, z0], [x1, y1, z1]], [1, 0, 0]);
    this.quad(key, [[x0, y0, z0], [x0, y0, z1], [x0, y1, z1], [x0, y1, z0]], [-1, 0, 0]);
    this.quad(key, [[x0, y1, z1], [x1, y1, z1], [x1, y1, z0], [x0, y1, z0]], [0, 1, 0]);
    this.quad(key, [[x0, y0, z0], [x1, y0, z0], [x1, y0, z1], [x0, y0, z1]], [0, -1, 0]);
  }

  build(materials: Materials): THREE.Group {
    const group = new THREE.Group();
    for (const [key, bucket] of this.buckets) {
      if (!bucket.i.length) continue;
      const geometry = new THREE.BufferGeometry();
      geometry.setAttribute("position", new THREE.Float32BufferAttribute(bucket.p, 3));
      geometry.setAttribute("normal", new THREE.Float32BufferAttribute(bucket.n, 3));
      geometry.setAttribute("uv", new THREE.Float32BufferAttribute(bucket.uv, 2));
      geometry.setIndex(bucket.i);
      geometry.computeBoundingSphere();
      const mesh = new THREE.Mesh(geometry, materials.get(key));
      mesh.name = `batch:${key}`;
      mesh.castShadow = true;
      mesh.receiveShadow = true;
      group.add(mesh);
    }
    this.buckets.clear();
    return group;
  }
}

interface Context {
  house: House;
  materials: Materials;
  batch: Batcher;
  built: BuiltHouse;
}

function wallPiece(
  ctx: Context,
  wall: Wall,
  from: number,
  to: number,
  y0: number,
  y1: number,
  collider = true,
): void {
  const { batch, built } = ctx;
  const axis = wallAxis(wall);
  const x0 = axis === "x" ? from : wall.x0;
  const x1 = axis === "x" ? to : wall.x1;
  const z0 = axis === "z" ? from : wall.z0;
  const z1 = axis === "z" ? to : wall.z1;
  batch.box(x0, x1, y0, y1, z0, z1, wall.material ?? "paint");
  if (collider) built.colliders.push({ x0, x1, z0, z1, y0, y1 });
}

function buildWalls(ctx: Context): void {
  const { house, batch, built } = ctx;

  for (const wall of house.walls) {
    const level = levelOf(house, wall.level);
    const floor = level.floor;
    const top = floor + wallHeight(house, wall);
    const [a0, a1] = wallSpan(wall);
    const openings = [...(wall.openings ?? [])].sort((a, b) => a.from - b.from);
    let cursor = a0;

    for (const opening of openings) {
      if (opening.from > cursor) wallPiece(ctx, wall, cursor, opening.from, floor, top);

      const sill = floor + (opening.sill ?? DEFAULT_SILL[opening.type]);
      const head = floor + (opening.head ?? DEFAULT_HEAD[opening.type]);

      if (sill > floor + 1e-4) wallPiece(ctx, wall, opening.from, opening.to, floor, sill);
      if (head < top - 1e-4) wallPiece(ctx, wall, opening.from, opening.to, head, top);

      if (opening.type === "window") addWindow(ctx, wall, opening.from, opening.to, sill, head);
      if (opening.type === "door") addDoorLeaf(ctx, wall, opening.from, opening.to, floor, head);
      if (sill <= floor + 0.02) addThreshold(ctx, wall, opening.from, opening.to, floor);

      cursor = opening.to;
    }
    if (cursor < a1) wallPiece(ctx, wall, cursor, a1, floor, top);
  }

  built.group.add(batch.build(ctx.materials));
}

function addWindow(ctx: Context, wall: Wall, from: number, to: number, sill: number, head: number): void {
  const { batch } = ctx;
  const axis = wallAxis(wall);
  const middle = axis === "x" ? (wall.z0 + wall.z1) / 2 : (wall.x0 + wall.x1) / 2;
  const half = 0.04;
  const frame = 0.07;

  const put = (a0: number, a1: number, y0: number, y1: number, key: string, thickness = half) => {
    if (axis === "x") batch.box(a0, a1, y0, y1, middle - thickness, middle + thickness, key);
    else batch.box(middle - thickness, middle + thickness, y0, y1, a0, a1, key);
  };

  put(from, from + frame, sill, head, "metal");
  put(to - frame, to, sill, head, "metal");
  put(from, to, head - frame, head, "metal");
  put(from, to, sill, sill + frame, "metal");
  put(from + frame, to - frame, sill + frame, head - frame, "glass", 0.012);
}

/** Floor strip under a door or arch, so no gap opens between two rooms. */
function addThreshold(ctx: Context, wall: Wall, from: number, to: number, floor: number): void {
  const axis = wallAxis(wall);
  const x0 = axis === "x" ? from : wall.x0;
  const x1 = axis === "x" ? to : wall.x1;
  const z0 = axis === "z" ? from : wall.z0;
  const z1 = axis === "z" ? to : wall.z1;

  const mesh = new THREE.Mesh(
    new THREE.BoxGeometry(x1 - x0, 0.02, z1 - z0),
    ctx.materials.get("stone"),
  );
  mesh.name = `threshold:${wall.id}:${from}`;
  mesh.position.set((x0 + x1) / 2, floor + 0.01, (z0 + z1) / 2);
  mesh.receiveShadow = true;
  ctx.built.group.add(mesh);
  ctx.built.walkables.push(mesh);
}

function addDoorLeaf(ctx: Context, wall: Wall, from: number, to: number, floor: number, head: number): void {
  const { batch, built } = ctx;
  const axis = wallAxis(wall);
  const width = to - from;
  const leaf = 0.04;
  const height = head - floor - 0.02;

  if (axis === "x") {
    const z = wall.z1 + width * 0.9;
    batch.box(from, from + leaf, floor, floor + height, wall.z1, z, "wood");
    built.colliders.push({ x0: from, x1: from + leaf, z0: wall.z1, z1: z, y0: floor, y1: floor + height });
  } else {
    const x = wall.x1 + width * 0.9;
    batch.box(wall.x1, x, floor, floor + height, from, from + leaf, "wood");
    built.colliders.push({ x0: wall.x1, x1: x, z0: from, z1: from + leaf, y0: floor, y1: floor + height });
  }
}

function buildRooms(ctx: Context): void {
  const { house, batch, built } = ctx;

  for (const room of house.rooms) {
    const level = levelOf(house, room.level);
    const finish = FINISH[room.finish] ?? "concrete";
    for (const [x0, x1, z0, z1] of room.rects) {
      batch.box(x0, x1, level.elevation, level.floor, z0, z1, "concrete");
      const mesh = new THREE.Mesh(
        new THREE.BoxGeometry(x1 - x0, 0.02, z1 - z0),
        ctx.materials.get(finish),
      );
      mesh.name = `floor:${room.id}`;
      mesh.position.set((x0 + x1) / 2, level.floor + 0.01, (z0 + z1) / 2);
      mesh.receiveShadow = true;
      mesh.userData.room = room.id;
      built.group.add(mesh);
      built.walkables.push(mesh);
      built.pickables.push(mesh);
    }
    const centre = roomCentre(room);
    built.labels.push({ room, x: centre.x, y: level.floor + 1.5, z: centre.z });
  }

  built.group.add(batch.build(ctx.materials));
}

function buildStairs(ctx: Context): void {
  const { house, batch, built } = ctx;

  for (const stair of house.stairs) {
    const lower = levelOf(house, stair.from);
    const upper = levelOf(house, stair.to);

    for (const block of stairSteps(stair, lower.floor, upper.floor)) {
      batch.box(block.x0, block.x1, lower.floor, block.top, block.z0, block.z1, "woodLight");
      const step = new THREE.Mesh(
        new THREE.BoxGeometry(block.x1 - block.x0, 0.02, block.z1 - block.z0),
        ctx.materials.get("woodLight"),
      );
      step.name = `step:${stair.id}:${block.index}`;
      step.position.set((block.x0 + block.x1) / 2, block.top, (block.z0 + block.z1) / 2);
      step.receiveShadow = true;
      step.userData.room = "stairhall";
      built.group.add(step);
      built.walkables.push(step);
    }
  }

  built.group.add(batch.build(ctx.materials));
}

function furnitureParts(type: string, w: number, d: number, h: number): { x: number; y: number; z: number; w: number; h: number; d: number; key: string }[] {
  const parts: { x: number; y: number; z: number; w: number; h: number; d: number; key: string }[] = [];
  const add = (x: number, y: number, z: number, pw: number, ph: number, pd: number, key: string) =>
    parts.push({ x, y, z, w: pw, h: ph, d: pd, key });

  switch (type) {
    case "bed":
      add(0, h * 0.3, 0, w, h * 0.6, d, "wood");
      add(0, h * 0.6 + 0.11, 0, w - 0.06, 0.22, d - 0.1, "fabric");
      add(0, h / 2, -d / 2 + 0.05, w, h, 0.1, "wood");
      break;
    case "sofa":
      add(0, h * 0.45, 0, w, h * 0.5, d, "fabric");
      add(0, h * 0.75, -d / 2 + 0.12, w, h * 0.5, 0.24, "fabric");
      add(-w / 2 + 0.1, h * 0.65, 0, 0.2, h * 0.3, d, "fabric");
      add(w / 2 - 0.1, h * 0.65, 0, 0.2, h * 0.3, d, "fabric");
      break;
    case "chair":
      add(0, h * 0.45, 0, w, h * 0.1, d, "fabric");
      add(0, h * 0.7, -d / 2 + 0.05, w, h * 0.6, 0.08, "fabric");
      add(-w / 2 + 0.05, h * 0.22, -d / 2 + 0.05, 0.07, h * 0.45, 0.07, "wood");
      add(w / 2 - 0.05, h * 0.22, -d / 2 + 0.05, 0.07, h * 0.45, 0.07, "wood");
      add(-w / 2 + 0.05, h * 0.22, d / 2 - 0.05, 0.07, h * 0.45, 0.07, "wood");
      add(w / 2 - 0.05, h * 0.22, d / 2 - 0.05, 0.07, h * 0.45, 0.07, "wood");
      break;
    case "table":
      add(0, h - 0.03, 0, w, 0.06, d, "wood");
      add(-w / 2 + 0.06, (h - 0.06) / 2, -d / 2 + 0.06, 0.07, h - 0.06, 0.07, "wood");
      add(w / 2 - 0.06, (h - 0.06) / 2, -d / 2 + 0.06, 0.07, h - 0.06, 0.07, "wood");
      add(-w / 2 + 0.06, (h - 0.06) / 2, d / 2 - 0.06, 0.07, h - 0.06, 0.07, "wood");
      add(w / 2 - 0.06, (h - 0.06) / 2, d / 2 - 0.06, 0.07, h - 0.06, 0.07, "wood");
      break;
    case "wardrobe":
      add(0, h / 2, 0, w, h, d, "woodLight");
      add(w / 2 + 0.005, h / 2, 0, 0.02, h - 0.08, d - 0.06, "wood");
      break;
    case "counter":
      add(0, (h - 0.04) / 2, 0, w, h - 0.04, d, "woodLight");
      add(0, h - 0.02, 0, w + 0.02, 0.04, d + 0.02, "stone");
      break;
    case "fridge":
      add(0, h / 2, 0, w, h, d, "metal");
      break;
    case "wc":
      add(0, h * 0.25, 0.05, w, h * 0.5, d - 0.1, "porcelain");
      add(0, h * 0.7, -d / 2 + 0.1, w, h * 0.6, 0.2, "porcelain");
      break;
    case "basin":
      add(0, h - 0.08, 0, w, 0.12, d, "porcelain");
      add(0, h / 2 - 0.1, 0, 0.12, h - 0.2, 0.12, "porcelain");
      break;
    case "shower":
      add(0, 0.03, 0, w, 0.06, d, "porcelain");
      add(-w / 2 + 0.02, 1, d / 2 - 0.02, 0.02, 2, 0.02, "metal");
      break;
    case "media":
      add(0, h / 2, 0, w, h, d, "wood");
      add(0, h + 0.35, -0.05, w * 0.8, 0.7, 0.05, "dark");
      break;
    case "desk":
      add(0, h - 0.025, 0, w, 0.05, d, "wood");
      add(-w / 2 + 0.03, (h - 0.05) / 2, 0, 0.05, h - 0.05, d - 0.06, "wood");
      add(w / 2 - 0.03, (h - 0.05) / 2, 0, 0.05, h - 0.05, d - 0.06, "wood");
      add(0, h * 0.55, -d / 2 + 0.03, w - 0.1, h * 0.4, 0.03, "wood");
      break;
    case "bathtub":
      add(0, h / 2, 0, w, h, d, "porcelain");
      add(0, h + 0.002, 0, w - 0.16, 0.004, d - 0.16, "tileBath");
      break;
    case "bookcase":
      add(0, h / 2, 0, w, h, d, "woodLight");
      for (let i = 1; i <= 4; i++) add(0, (h * i) / 5, d / 2 + 0.003, w - 0.08, 0.03, 0.01, "wood");
      break;
    case "plant":
      add(0, h * 0.18, 0, w * 0.55, h * 0.36, d * 0.55, "terrace");
      add(0, h * 0.68, 0, w, h * 0.64, d, "grass");
      break;
    case "tank":
      add(0, h / 2, 0, w, h, d, "dark");
      break;
    case "planter":
      add(0, h / 2, 0, w, h, d, "terrace");
      add(0, h + 0.25, 0, w * 0.8, 0.5, d * 0.8, "grass");
      break;
    default:
      add(0, h / 2, 0, w, h, d, "wood");
  }
  return parts;
}

/** Which material of each item takes the colour the person chose. */
const TINT_TARGET: Record<string, string[]> = {
  bed: ["fabric"],
  sofa: ["fabric"],
  chair: ["fabric"],
  table: ["wood"],
  wardrobe: ["woodLight"],
  counter: ["woodLight"],
  fridge: ["metal"],
  wc: ["porcelain"],
  basin: ["porcelain"],
  shower: ["porcelain"],
  bathtub: ["porcelain"],
  media: ["wood"],
  desk: ["wood"],
  bookcase: ["woodLight"],
  tank: ["dark"],
  planter: ["terrace"],
  plant: ["grass"],
};

function buildFurniture(ctx: Context): void {
  const { house, built } = ctx;
  const group = new THREE.Group();
  group.name = "furniture";

  for (const item of house.furniture) {
    const level = levelOf(house, item.level);
    const itemGroup = new THREE.Group();
    itemGroup.name = `furniture:${item.id}`;
    itemGroup.position.set(item.x, level.floor, item.z);
    if (item.rot) itemGroup.rotation.y = item.rot;

    const targets = TINT_TARGET[item.type] ?? ["wood"];
    for (const part of furnitureParts(item.type, item.w, item.d, item.h)) {
      const material = item.color && targets.includes(part.key) ? ctx.materials.tint(part.key, item.color) : ctx.materials.get(part.key);
      const mesh = new THREE.Mesh(new THREE.BoxGeometry(part.w, part.h, part.d), material);
      mesh.position.set(part.x, part.y, part.z);
      mesh.castShadow = true;
      mesh.receiveShadow = true;
      mesh.userData.room = item.room;
      itemGroup.add(mesh);
      built.pickables.push(mesh);
    }

    group.add(itemGroup);
    built.colliders.push({
      x0: item.x - item.w / 2,
      x1: item.x + item.w / 2,
      z0: item.z - item.d / 2,
      z1: item.z + item.d / 2,
      y0: level.floor,
      y1: level.floor + item.h,
    });
  }

  built.furnitureGroup = group;
  built.group.add(group);
}

/** Roof over the top level: a walkable slab for flat roofs, triangles for pitched ones. */
function buildRoof(ctx: Context): void {
  const { house, batch, built } = ctx;
  const roof = house.roof;
  if (!roof) return;
  const level = roofLevel(house, roof);
  const rect = roofFootprint(house, roof);
  if (!level || !rect) return;

  const resolved = resolveRoof(roof, rect);
  const baseY = level.ceiling;
  const [x0, x1, z0, z1] = rect;
  const ov = resolved.overhang;

  if (resolved.type === "flat") {
    const top = baseY + resolved.slab;
    batch.box(x0 - ov, x1 + ov, baseY, top, z0 - ov, z1 + ov, resolved.material);

    const deck = new THREE.Mesh(
      new THREE.BoxGeometry(x1 - x0 + 2 * ov, 0.02, z1 - z0 + 2 * ov),
      ctx.materials.get(resolved.parapet > 0 ? "terrace" : resolved.material),
    );
    deck.name = "roof:deck";
    deck.position.set((x0 + x1) / 2, top + 0.01, (z0 + z1) / 2);
    deck.receiveShadow = true;
    built.group.add(deck);
    built.walkables.push(deck);

    if (resolved.parapet > 0) {
      const t = 0.15;
      const ax0 = x0 - ov;
      const ax1 = x1 + ov;
      const az0 = z0 - ov;
      const az1 = z1 + ov;
      const y1 = top + resolved.parapet;
      const edges: [number, number, number, number][] = [
        [ax0, ax1, az0, az0 + t],
        [ax0, ax1, az1 - t, az1],
        [ax0, ax0 + t, az0 + t, az1 - t],
        [ax1 - t, ax1, az0 + t, az1 - t],
      ];
      for (const [ex0, ex1, ez0, ez1] of edges) {
        batch.box(ex0, ex1, top, y1, ez0, ez1, "paint");
        built.colliders.push({ x0: ex0, x1: ex1, z0: ez0, z1: ez1, y0: top, y1 });
      }
    }
    built.group.add(batch.build(ctx.materials));
    return;
  }

  const solid = roofSolid(resolved, rect, baseY);
  const positions = new Float32Array(solid.positions);
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute("position", new THREE.BufferAttribute(positions, 3));
  geometry.computeVertexNormals();
  const normals = geometry.getAttribute("normal");
  const uv = new Float32Array((positions.length / 3) * 2);
  for (let i = 0; i < positions.length / 3; i++) {
    const x = positions[i * 3];
    const y = positions[i * 3 + 1];
    const z = positions[i * 3 + 2];
    const nx = Math.abs(normals.getX(i));
    const ny = Math.abs(normals.getY(i));
    const nz = Math.abs(normals.getZ(i));
    if (ny > 0.3) uv.set([x, z], i * 2);
    else if (nx > nz) uv.set([z, y], i * 2);
    else uv.set([x, y], i * 2);
  }
  geometry.setAttribute("uv", new THREE.BufferAttribute(uv, 2));
  geometry.computeBoundingSphere();

  const mesh = new THREE.Mesh(geometry, ctx.materials.get(resolved.material));
  mesh.name = "roof";
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  built.group.add(mesh);
}

/** Which side of a boundary wall faces the street, or null for an inside wall. */
function outsideSide(house: House, wall: Wall): { axis: "x" | "z"; sign: number } | null {
  const { x0, x1, z0, z1 } = house.plot;
  const tol = 0.05;
  if (Math.abs(wall.z0 - z0) < tol) return { axis: "z", sign: -1 };
  if (Math.abs(wall.z1 - z1) < tol) return { axis: "z", sign: 1 };
  if (Math.abs(wall.x0 - x0) < tol) return { axis: "x", sign: -1 };
  if (Math.abs(wall.x1 - x1) < tol) return { axis: "x", sign: 1 };
  return null;
}

/**
 * Entry steps at every outside door on the ground floor, so the floor height is
 * reached in short rises and walk mode can climb into the house.
 */
function buildEntrances(ctx: Context): void {
  const { house, built } = ctx;
  const ground = house.levels[0];
  const depth = 0.35;
  const steps = Math.max(2, Math.round(ground.floor / 0.16));

  for (const wall of house.walls) {
    if (wall.level !== ground.id) continue;
    const side = outsideSide(house, wall);
    if (!side) continue;
    const outside = side.axis === "z" ? (side.sign < 0 ? wall.z0 : wall.z1) : side.sign < 0 ? wall.x0 : wall.x1;

    for (const opening of wall.openings ?? []) {
      if (opening.type !== "door") continue;
      const width = opening.to - opening.from + 0.3;

      for (let k = 1; k < steps; k++) {
        const top = (ground.floor * (steps - k)) / steps;
        const inner = outside + side.sign * (k - 1) * depth;
        const outer = outside + side.sign * k * depth;
        const x0 = side.axis === "z" ? opening.from - 0.15 : Math.min(inner, outer);
        const x1 = side.axis === "z" ? opening.to + 0.15 : Math.max(inner, outer);
        const z0 = side.axis === "z" ? Math.min(inner, outer) : opening.from - 0.15;
        const z1 = side.axis === "z" ? Math.max(inner, outer) : opening.to + 0.15;
        void width;

        const mesh = new THREE.Mesh(new THREE.BoxGeometry(x1 - x0, top, z1 - z0), ctx.materials.get("stone"));
        mesh.name = `entry-step:${opening.id}:${k}`;
        mesh.position.set((x0 + x1) / 2, top / 2, (z0 + z1) / 2);
        mesh.castShadow = true;
        mesh.receiveShadow = true;
        built.group.add(mesh);
        built.walkables.push(mesh);
      }
    }
  }
}

function buildSite(ctx: Context): void {
  const { house, batch, built, materials } = ctx;
  const { x0, x1, z0, z1 } = house.plot;
  const centreX = (x0 + x1) / 2;
  const centreZ = (z0 + z1) / 2;
  const reach = Math.max(x1 - x0, z1 - z0) + 28;

  batch.box(x0 - 14, x1 + 14, -0.3, 0.02, z0 - 14, z1 + 14, "grass");
  batch.box(x0 - 14, x1 + 14, -0.3, 0.05, z0 - 5.2, z0 - 0.4, "asphalt");
  batch.box(x0 - 14, x1 + 14, -0.3, 0.14, z0 - 0.4, z0, "concrete");

  const ground = new THREE.Mesh(new THREE.PlaneGeometry(reach, reach), materials.get("grass"));
  ground.rotation.x = -Math.PI / 2;
  ground.position.set(centreX, 0.021, centreZ);
  ground.receiveShadow = true;
  ground.name = "ground";
  built.group.add(ground);
  built.walkables.push(ground);

  const tree = (x: number, z: number, scale: number) => {
    const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.12 * scale, 0.16 * scale, 1.8 * scale, 8), materials.get("wood"));
    trunk.position.set(x, 0.9 * scale, z);
    trunk.castShadow = true;
    const crown = new THREE.Mesh(new THREE.SphereGeometry(1.1 * scale, 12, 10), materials.get("grass"));
    crown.position.set(x, 2.4 * scale, z);
    crown.castShadow = true;
    built.group.add(trunk, crown);
  };

  tree(x0 - 2.6, z0 + 3, 1);
  tree(x1 + 2.4, z0 + 5, 1.1);
  tree(x0 - 2, z1 - 2.5, 0.9);

  const path = new THREE.Mesh(new THREE.BoxGeometry(2, 0.04, 6), materials.get("stone"));
  path.position.set(centreX, 0.04, z0 - 2.6);
  path.receiveShadow = true;
  built.group.add(path);

  built.group.add(batch.build(materials));
}

export function buildHouse(house: House, materials: Materials): BuiltHouse {
  const built: BuiltHouse = {
    group: new THREE.Group(),
    colliders: [],
    walkables: [],
    pickables: [],
    labels: [],
    furnitureGroup: new THREE.Group(),
  };
  built.group.name = "house";

  const ctx: Context = { house, materials, batch: new Batcher(), built };
  buildWalls(ctx);
  buildRooms(ctx);
  buildStairs(ctx);
  buildRoof(ctx);
  buildFurniture(ctx);
  buildEntrances(ctx);
  buildSite(ctx);

  return built;
}
