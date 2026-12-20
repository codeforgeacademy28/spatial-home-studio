import * as THREE from "three";
import type { Collider } from "./build";
import { levelOf, roomContains, type House, type Room } from "./model";
import { PathGrid, planRoute, type Point } from "./path";

const EYE = 1.62;
const RADIUS = 0.28;
const SPEED = 2.6;
const RUN = 2;
const STEP_UP = 0.3;

export interface WalkState {
  levelName: string;
  roomName: string;
  x: number;
  z: number;
}

interface WalkOptions {
  camera: THREE.PerspectiveCamera;
  dom: HTMLElement;
  house: House;
  colliders: Collider[];
  walkables: THREE.Mesh[];
  joystick: HTMLElement | null;
  onChange: (state: WalkState) => void;
}

/**
 * First-person walk: drag to look, WASD / arrows to move, Shift to run.
 * Floor height comes from a downward ray on the walkable meshes, so the stair
 * works like the real thing. Double-click a floor to walk there along a planned
 * route, through doorways and up or down the stairs.
 */
export class WalkController {
  enabled = false;
  private readonly options: WalkOptions;
  private yaw = 0;
  private pitch = -0.05;
  private feet = 0.45;
  private pos = new THREE.Vector2(6, 11);
  private readonly keys = new Set<string>();
  private readonly joy = new THREE.Vector2();
  private readonly ray = new THREE.Raycaster();
  private readonly down = new THREE.Vector3(0, -1, 0);
  private dragging = false;
  private moved = 0;
  private lastX = 0;
  private lastY = 0;
  private pointerId: number | null = null;
  private joyId: number | null = null;
  private last = performance.now();
  /** Click-to-walk: the waypoints still to reach, or null when walking freely. */
  private route: Point[] | null = null;
  private routeIndex = 0;
  private readonly grids = new Map<string, PathGrid>();

  constructor(options: WalkOptions) {
    this.options = options;
    this.bind();
  }

  /** Swap in a new model after a rebuild, without losing the walk bindings. */
  setHouse(house: House, colliders: Collider[], walkables: THREE.Mesh[]): void {
    this.options.house = house;
    this.options.colliders = colliders;
    this.options.walkables = walkables;
    this.grids.clear();
    this.route = null;
  }

  /** Put the visitor into a level, in the middle of a room when one is given. */
  enter(levelId: string, x?: number, z?: number): void {
    const level = levelOf(this.options.house, levelId);
    this.pos.set(x ?? 6, z ?? 11);
    this.feet = level.floor;
    this.yaw = 0;
    this.pitch = -0.05;
    this.enabled = true;
    this.settle();
    this.last = performance.now();
    this.update(0);
  }

  leave(): void {
    this.enabled = false;
    this.route = null;
    this.keys.clear();
    this.joy.set(0, 0);
  }

  private settle(): void {
    const hit = this.rayDown(this.pos.x, this.feet + 1.2, this.pos.y, 4);
    if (hit !== null) this.feet = hit;
  }

  private rayDown(x: number, y: number, z: number, far: number): number | null {
    this.ray.set(new THREE.Vector3(x, y, z), this.down);
    this.ray.far = far;
    const hits = this.ray.intersectObjects(this.options.walkables, false);
    return hits.length ? hits[0].point.y : null;
  }

  private blocked(x: number, z: number, feet = this.feet): boolean {
    const low = feet + 0.3;
    const high = feet + 1.5;
    for (const c of this.options.colliders) {
      if (c.y1 < low || c.y0 > high) continue;
      const cx = Math.max(c.x0, Math.min(x, c.x1));
      const cz = Math.max(c.z0, Math.min(z, c.z1));
      const dx = x - cx;
      const dz = z - cz;
      if (dx * dx + dz * dz < RADIUS * RADIUS) return true;
    }
    return false;
  }

  /** Whether a person could stand at this spot on a level: nothing in the way and a floor underfoot. */
  private standable(levelId: string, x: number, z: number): boolean {
    const house = this.options.house;
    const level = levelOf(house, levelId);
    if (this.blocked(x, z, level.floor)) return false;
    const floor = this.rayDown(x, level.floor + 1, z, 1.8);
    if (floor === null) return false;
    const lowest = house.levels.every((other) => other.floor >= level.floor - 1e-6);
    return floor <= level.floor + 0.35 && floor >= level.floor - (lowest ? 0.6 : 0.25);
  }

  private nearestLevel(y: number) {
    const levels = this.options.house.levels;
    let best = levels[0];
    for (const level of levels) if (Math.abs(level.floor - y) < Math.abs(best.floor - y)) best = level;
    return best;
  }

  /**
   * Plan a walk to a point and start it. Returns false when no route exists,
   * so the caller can fall back to a direct move.
   */
  goTo(x: number, z: number, y: number): boolean {
    const house = this.options.house;
    const pad = 1;
    const bounds = { minX: house.plot.x0 - pad, maxX: house.plot.x1 + pad, minZ: house.plot.z0 - pad, maxZ: house.plot.z1 + pad };
    const route = planRoute({
      house,
      bounds,
      startLevel: this.levelAt(this.feet).id,
      start: { x: this.pos.x, z: this.pos.y },
      goalLevel: this.nearestLevel(y).id,
      goal: { x, z },
      isOpen: (levelId, px, pz) => this.standable(levelId, px, pz),
      grids: this.grids,
    });
    if (!route || route.length < 2) return false;
    this.route = route;
    this.routeIndex = 1;
    return true;
  }

  /** Stop a click-to-walk in progress. */
  stop(): void {
    this.route = null;
  }

  get walking(): boolean {
    return this.route !== null;
  }

  private follow(dt: number): void {
    const route = this.route;
    if (!route) return;
    const target = route[this.routeIndex];
    const dx = target.x - this.pos.x;
    const dz = target.z - this.pos.y;
    const distance = Math.hypot(dx, dz);
    const step = SPEED * 1.1 * dt;

    if (distance > 1e-4 && !this.dragging) {
      const heading = Math.atan2(-dx, -dz);
      let turn = heading - this.yaw;
      turn = Math.atan2(Math.sin(turn), Math.cos(turn));
      const limit = 4 * dt;
      this.yaw += Math.max(-limit, Math.min(limit, turn));
      this.pitch += (-0.05 - this.pitch) * Math.min(1, dt * 3);
    }

    if (distance <= step) {
      this.pos.set(target.x, target.z);
      this.routeIndex++;
      if (this.routeIndex >= route.length) this.route = null;
    } else {
      this.pos.x += (dx / distance) * step;
      this.pos.y += (dz / distance) * step;
    }

    const floor = this.rayDown(this.pos.x, this.feet + 0.9, this.pos.y, 2.4);
    if (floor !== null && floor <= this.feet + STEP_UP && floor >= this.feet - 0.5) this.feet = floor;
    this.emit();
  }

  private levelAt(feet: number) {
    const levels = this.options.house.levels;
    let best = levels[0];
    for (const level of levels) if (Math.abs(level.floor - feet) < Math.abs(best.floor - feet)) best = level;
    return best;
  }

  private roomAt(feet: number, x: number, z: number): Room | null {
    const level = this.levelAt(feet);
    return this.options.house.rooms.find((room) => room.level === level.id && roomContains(room, x, z)) ?? null;
  }

  private emit(): void {
    const level = this.levelAt(this.feet);
    const room = this.roomAt(this.feet, this.pos.x, this.pos.y);
    this.options.onChange({
      levelName: level.name,
      roomName: room?.name ?? "Outside",
      x: this.pos.x,
      z: this.pos.y,
    });
  }

  update(dt: number): void {
    if (!this.enabled) return;
    const camera = this.options.camera;

    const forward = (this.keys.has("w") || this.keys.has("arrowup") ? 1 : 0) - (this.keys.has("s") || this.keys.has("arrowdown") ? 1 : 0);
    const strafe = (this.keys.has("d") || this.keys.has("arrowright") ? 1 : 0) - (this.keys.has("a") || this.keys.has("arrowleft") ? 1 : 0);
    let mx = strafe + this.joy.x;
    let mz = forward - this.joy.y;
    const length = Math.hypot(mx, mz);
    if (length > 1) {
      mx /= length;
      mz /= length;
    }

    if ((mx !== 0 || mz !== 0) && this.route) this.route = null;
    if (this.route) this.follow(dt);

    if (mx !== 0 || mz !== 0) {
      const speed = SPEED * (this.keys.has("shift") ? RUN : 1) * dt;
      const sin = Math.sin(this.yaw);
      const cos = Math.cos(this.yaw);
      // The camera looks down -z when yaw is 0.
      const dx = (mx * cos - mz * sin) * speed;
      const dz = (-mz * cos - mx * sin) * speed;

      if (!this.blocked(this.pos.x + dx, this.pos.y)) this.pos.x += dx;
      if (!this.blocked(this.pos.x, this.pos.y + dz)) this.pos.y += dz;

      const floor = this.rayDown(this.pos.x, this.feet + 0.9, this.pos.y, 2.4);
      if (floor !== null) {
        if (floor <= this.feet + STEP_UP && floor >= this.feet - 0.5) this.feet = floor;
      }
      this.emit();
    }

    camera.position.set(this.pos.x, this.feet + EYE, this.pos.y);
    camera.rotation.set(this.pitch, this.yaw, 0, "YXZ");
  }

  private bind(): void {
    const { dom, joystick } = this.options;

    dom.addEventListener("pointerdown", (event) => {
      if (!this.enabled) return;
      this.dragging = true;
      this.pointerId = event.pointerId;
      this.lastX = event.clientX;
      this.lastY = event.clientY;
      this.moved = 0;
      dom.setPointerCapture?.(event.pointerId);
    });

    dom.addEventListener("pointermove", (event) => {
      if (!this.enabled || !this.dragging || event.pointerId !== this.pointerId) return;
      const dx = event.clientX - this.lastX;
      const dy = event.clientY - this.lastY;
      this.lastX = event.clientX;
      this.lastY = event.clientY;
      this.moved += Math.abs(dx) + Math.abs(dy);
      const scale = event.pointerType === "touch" ? 0.006 : 0.004;
      this.yaw -= dx * scale;
      this.pitch = THREE.MathUtils.clamp(this.pitch - dy * scale, -1.2, 1.2);
    });

    const up = (event: PointerEvent) => {
      if (event.pointerId !== this.pointerId) return;
      this.dragging = false;
      this.pointerId = null;
    };
    dom.addEventListener("pointerup", up);
    dom.addEventListener("pointercancel", up);

    // Double-click a floor to go there, when the spot is clear.
    dom.addEventListener("dblclick", (event) => {
      if (!this.enabled) return;
      const rect = dom.getBoundingClientRect();
      const pointer = new THREE.Vector2(
        ((event.clientX - rect.left) / rect.width) * 2 - 1,
        -((event.clientY - rect.top) / rect.height) * 2 + 1,
      );
      this.ray.setFromCamera(pointer, this.options.camera);
      this.ray.far = 40;
      const hit = this.ray.intersectObjects(this.options.walkables, false)[0];
      if (!hit) return;
      if (this.goTo(hit.point.x, hit.point.z, hit.point.y)) return;
      // No route found: move straight there when the spot is clear and on this floor.
      if (hit.point.y > this.feet + 4 || hit.point.y < this.feet - 4) return;
      if (this.blocked(hit.point.x, hit.point.z)) return;
      this.pos.set(hit.point.x, hit.point.z);
      this.feet = hit.point.y;
      this.settle();
      this.emit();
    });

    window.addEventListener("keydown", (event) => {
      if (!this.enabled) return;
      if (event.target instanceof HTMLInputElement || event.target instanceof HTMLTextAreaElement) return;
      this.keys.add(event.key.toLowerCase());
    });
    window.addEventListener("keyup", (event) => this.keys.delete(event.key.toLowerCase()));

    if (joystick) {
      const knob = joystick.querySelector<HTMLElement>(".joy-knob");
      const move = (event: PointerEvent) => {
        if (event.pointerId !== this.joyId) return;
        const rect = joystick.getBoundingClientRect();
        const cx = rect.left + rect.width / 2;
        const cy = rect.top + rect.height / 2;
        const dx = (event.clientX - cx) / (rect.width / 2);
        const dy = (event.clientY - cy) / (rect.height / 2);
        const length = Math.hypot(dx, dy);
        const scale = length > 1 ? 1 / length : 1;
        this.joy.set(dx * scale, dy * scale);
        if (knob) knob.style.transform = `translate(${dx * scale * 28}px, ${dy * scale * 28}px)`;
      };
      const end = (event: PointerEvent) => {
        if (event.pointerId !== this.joyId) return;
        this.joyId = null;
        this.joy.set(0, 0);
        if (knob) knob.style.transform = "";
      };
      joystick.addEventListener("pointerdown", (event) => {
        this.joyId = event.pointerId;
        joystick.setPointerCapture?.(event.pointerId);
        move(event);
      });
      joystick.addEventListener("pointermove", move);
      joystick.addEventListener("pointerup", end);
      joystick.addEventListener("pointercancel", end);
    }
  }

  loop(): void {
    if (!this.enabled) return;
    const now = performance.now();
    const dt = Math.min(0.05, (now - this.last) / 1000);
    this.last = now;
    this.update(dt);
  }
}
