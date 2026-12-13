/**
 * The blueprint editor: load a plan image, set the scale, trace rooms, walls,
 * doors, windows, stairs and furniture, then build the 3D house from the trace.
 */

import type { House } from "./model";
import {
  bpWallAxis,
  bpWallSpan,
  buildBlueprint,
  copyWallsFromBelow,
  distanceToWall,
  FURNITURE_DEFAULTS,
  FINISHES,
  newBlueprint,
  parseBlueprint,
  projectOnWall,
  ROOF_MATERIALS,
  WALL_MATERIALS,
  WALL_THICKNESS,
  type Blueprint,
  type BpLevel,
  type BpWall,
} from "./blueprint";
import type { RoofType } from "./model";
import type { Studio } from "./viewer";

const DOC_KEY = "shs.blueprint.v1";
const HOUSE_KEY = "shs.house.v1";
const GRID = 0.25;

type Tool = "pan" | "room" | "wall" | "stair" | "door" | "window" | "arch" | "furniture" | "erase" | "calibrate";

const TOOL_HINT: Record<Tool, string> = {
  pan: "Drag to move the plan. Wheel or pinch to zoom.",
  room: "Drag a rectangle over one room. Type a name in the room box first.",
  wall: "Drag along a wall line. It snaps to horizontal or vertical.",
  stair: "Drag a rectangle over the stair. It climbs to the level above.",
  door: "Click a wall to put a 0.9 m door on it.",
  window: "Click a wall to put a 1.2 m window on it.",
  arch: "Click a wall to put a wide opening on it.",
  furniture: "Pick a type, then click a room to place it.",
  erase: "Click a room, wall, opening, stair or item to remove it.",
  calibrate: "Drag along a length you know, then type that length in metres.",
};

function must<T extends Element>(selector: string): T {
  const node = document.querySelector<T>(selector);
  if (!node) throw new Error(`Missing element: ${selector}`);
  return node;
}

export function initBlueprint(studio: Studio, onHouse: (house: House) => void): void {
  const dialog: HTMLDialogElement = must("#bp");
  const canvas: HTMLCanvasElement = must("#bp-canvas");
  const wrap: HTMLElement = must("#bp-canvas-wrap");

  const $ = <T extends HTMLElement>(selector: string): T => {
    const node = dialog.querySelector<T>(selector);
    if (!node) throw new Error(`Missing element: ${selector}`);
    return node;
  };

  const status = $("#bp-status");
  const hint = $("#bp-hint");
  const levelTabs = $("#bp-levels");
  const imageInput = $<HTMLInputElement>("#bp-image");
  const showImage = $<HTMLInputElement>("#bp-show-image");
  const roomName = $<HTMLInputElement>("#bp-room-name");
  const finish = $<HTMLSelectElement>("#bp-finish");
  const furniture = $<HTMLSelectElement>("#bp-furn");
  const snap = $<HTMLInputElement>("#bp-snap");
  const calLen = $<HTMLInputElement>("#bp-cal-len");
  const floorInput = $<HTMLInputElement>("#bp-floor");
  const ceilingInput = $<HTMLInputElement>("#bp-ceiling");
  const furnColor = $<HTMLInputElement>("#bp-furn-color");
  const wallOpts = $<HTMLElement>("#bp-wall-opts");
  const wallThickness = $<HTMLInputElement>("#bp-wall-thickness");
  const wallHeight = $<HTMLInputElement>("#bp-wall-height");
  const wallMaterial = $<HTMLSelectElement>("#bp-wall-material");
  const openingOpts = $<HTMLElement>("#bp-opening-opts");
  const openingSill = $<HTMLInputElement>("#bp-opening-sill");
  const openingHead = $<HTMLInputElement>("#bp-opening-head");
  const stairOpts = $<HTMLElement>("#bp-stair-opts");
  const stairShape = $<HTMLSelectElement>("#bp-stair-shape");
  const stairTurn = $<HTMLSelectElement>("#bp-stair-turn");
  const stairFlip = $<HTMLInputElement>("#bp-stair-flip");
  const stairRisers = $<HTMLInputElement>("#bp-stair-risers");
  const roofOn = $<HTMLInputElement>("#bp-roof-on");
  const roofType = $<HTMLSelectElement>("#bp-roof-type");
  const roofPitch = $<HTMLInputElement>("#bp-roof-pitch");
  const roofOverhang = $<HTMLInputElement>("#bp-roof-overhang");
  const roofParapet = $<HTMLInputElement>("#bp-roof-parapet");
  const roofMaterial = $<HTMLSelectElement>("#bp-roof-material");
  const context = canvas.getContext("2d");
  if (!context) throw new Error("Canvas 2D is not available");
  const ctx: CanvasRenderingContext2D = context;

  let doc: Blueprint = loadDoc();
  let levelIndex = 0;
  let tool: Tool = "room";
  const view = { zoom: 40, panX: 40, panY: 40 };
  const images = new Map<string, HTMLImageElement>();
  const history: string[] = [];
  let drag: { kind: "shape" | "pan" | "calibrate"; x: number; z: number; endX: number; endZ: number; clientX: number; clientY: number } | null = null;
  let pointerId: number | null = null;
  let showPlan = true;

  const level = (): BpLevel => doc.levels[levelIndex];
  const round = (value: number): number => Math.round(value * 100) / 100;
  const snapValue = (value: number): number => (snap.checked ? Math.round(value / GRID) * GRID : round(value));

  function loadDoc(): Blueprint {
    try {
      const text = localStorage.getItem(DOC_KEY);
      if (text) {
        const parsed = parseBlueprint(text);
        if (parsed) return parsed;
      }
    } catch {
      // Storage may be blocked; start with a clean plan.
    }
    return newBlueprint();
  }

  function saveDoc(): void {
    try {
      localStorage.setItem(DOC_KEY, JSON.stringify(doc));
    } catch {
      try {
        const slim = { ...doc, levels: doc.levels.map((item) => ({ ...item, image: undefined })) };
        localStorage.setItem(DOC_KEY, JSON.stringify(slim));
        say("Plan image is too large to keep. The shapes are saved.");
      } catch {
        say("Could not save the plan in this browser. Use Export JSON to keep it.");
      }
    }
  }

  function say(message: string): void {
    status.textContent = message;
  }

  function pushHistory(): void {
    history.push(JSON.stringify(doc));
    if (history.length > 40) history.shift();
  }

  function commit(): void {
    saveDoc();
    draw();
  }

  function imageFor(dataUrl: string): HTMLImageElement | null {
    const existing = images.get(dataUrl);
    if (existing) return existing.complete && existing.naturalWidth > 0 ? existing : null;
    const image = new Image();
    image.onload = () => draw();
    image.src = dataUrl;
    images.set(dataUrl, image);
    return null;
  }

  // ------------------------------------------------------------------ view
  function toWorld(event: PointerEvent): { x: number; z: number } {
    const rect = canvas.getBoundingClientRect();
    return {
      x: (event.clientX - rect.left - view.panX) / view.zoom,
      z: (event.clientY - rect.top - view.panY) / view.zoom,
    };
  }

  function toScreen(x: number, z: number): { x: number; y: number } {
    return { x: view.panX + x * view.zoom, y: view.panY + z * view.zoom };
  }

  function fit(): void {
    const current = level();
    const boxes: number[][] = [];
    if (current.image) boxes.push([current.image.x, current.image.x + current.image.width, current.image.z, current.image.z + current.image.height]);
    for (const room of current.rooms) boxes.push([room.x0, room.x1, room.z0, room.z1]);
    for (const wall of current.walls) {
      const [a0, a1] = bpWallSpan(wall);
      const mid = bpWallAxis(wall) === "x" ? wall.z0 : wall.x0;
      boxes.push([Math.min(a0, mid), Math.max(a1, mid + WALL_THICKNESS), Math.min(a0, mid), Math.max(a1, mid + WALL_THICKNESS)]);
    }
    const width = wrap.clientWidth;
    const height = wrap.clientHeight;
    if (!boxes.length) {
      view.zoom = Math.min(width, height) / 14;
      view.panX = width / 2 - 4 * view.zoom;
      view.panY = height / 2 - 5 * view.zoom;
      return;
    }
    const x0 = Math.min(...boxes.map((b) => b[0]));
    const x1 = Math.max(...boxes.map((b) => b[1]));
    const z0 = Math.min(...boxes.map((b) => b[2]));
    const z1 = Math.max(...boxes.map((b) => b[3]));
    view.zoom = Math.max(6, Math.min(width / Math.max(1, x1 - x0 + 2), height / Math.max(1, z1 - z0 + 2)) * 0.92);
    view.panX = width / 2 - ((x0 + x1) / 2) * view.zoom;
    view.panY = height / 2 - ((z0 + z1) / 2) * view.zoom;
  }

  function resize(): void {
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const width = Math.max(1, wrap.clientWidth);
    const height = Math.max(1, wrap.clientHeight);
    canvas.width = Math.round(width * dpr);
    canvas.height = Math.round(height * dpr);
    canvas.style.width = `${width}px`;
    canvas.style.height = `${height}px`;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    draw();
  }

  // ----------------------------------------------------------------- draw
  function draw(): void {
    const width = wrap.clientWidth;
    const height = wrap.clientHeight;
    if (!width || !height) return;
    const current = level();

    ctx.fillStyle = "#0b1017";
    ctx.fillRect(0, 0, width, height);

    const step = view.zoom * 0.5;
    if (step > 7) {
      ctx.strokeStyle = "rgba(255,255,255,0.05)";
      ctx.lineWidth = 1;
      ctx.beginPath();
      const x0 = Math.floor(-view.panX / view.zoom / 0.5) * 0.5;
      const z0 = Math.floor(-view.panY / view.zoom / 0.5) * 0.5;
      const x1 = x0 + width / view.zoom + 1;
      const z1 = z0 + height / view.zoom + 1;
      for (let x = x0; x < x1; x += 0.5) {
        const sx = Math.round(view.panX + x * view.zoom) + 0.5;
        ctx.moveTo(sx, 0);
        ctx.lineTo(sx, height);
      }
      for (let z = z0; z < z1; z += 0.5) {
        const sy = Math.round(view.panY + z * view.zoom) + 0.5;
        ctx.moveTo(0, sy);
        ctx.lineTo(width, sy);
      }
      ctx.stroke();
    }

    if (showPlan && current.image) {
      const image = imageFor(current.image.dataUrl);
      if (image) {
        const p = toScreen(current.image.x, current.image.z);
        ctx.globalAlpha = 0.55;
        ctx.drawImage(image, p.x, p.y, current.image.width * view.zoom, current.image.height * view.zoom);
        ctx.globalAlpha = 1;
        ctx.strokeStyle = "rgba(255,255,255,0.25)";
        ctx.lineWidth = 1;
        ctx.strokeRect(p.x, p.y, current.image.width * view.zoom, current.image.height * view.zoom);
      }
    }

    for (const room of current.rooms) {
      const a = toScreen(room.x0, room.z0);
      const w = (room.x1 - room.x0) * view.zoom;
      const h = (room.z1 - room.z0) * view.zoom;
      ctx.fillStyle = "rgba(242,184,75,0.14)";
      ctx.fillRect(a.x, a.y, w, h);
      ctx.strokeStyle = "rgba(242,184,75,0.75)";
      ctx.lineWidth = 1;
      ctx.strokeRect(a.x, a.y, w, h);
      if (view.zoom * Math.max(room.x1 - room.x0, room.z1 - room.z0) > 40) {
        ctx.fillStyle = "rgba(255,255,255,0.85)";
        ctx.font = "600 12px ui-sans-serif, system-ui, sans-serif";
        ctx.textAlign = "center";
        ctx.fillText(room.name, a.x + w / 2, a.y + h / 2);
      }
    }

    for (const stair of current.stairs) {
      const a = toScreen(stair.x0, stair.z0);
      ctx.fillStyle = "rgba(120,170,255,0.18)";
      ctx.fillRect(a.x, a.y, (stair.x1 - stair.x0) * view.zoom, (stair.z1 - stair.z0) * view.zoom);
      ctx.strokeStyle = "rgba(120,170,255,0.8)";
      ctx.setLineDash([6, 5]);
      ctx.strokeRect(a.x, a.y, (stair.x1 - stair.x0) * view.zoom, (stair.z1 - stair.z0) * view.zoom);
      ctx.setLineDash([]);
    }

    for (const wall of current.walls) {
      const [a0, a1] = bpWallSpan(wall);
      const mid = bpWallAxis(wall) === "x" ? (wall.z0 + wall.z1) / 2 : (wall.x0 + wall.x1) / 2;
      const start = bpWallAxis(wall) === "x" ? toScreen(a0, mid) : toScreen(mid, a0);
      const end = bpWallAxis(wall) === "x" ? toScreen(a1, mid) : toScreen(mid, a1);
      ctx.strokeStyle = "#e9edf2";
      ctx.lineWidth = Math.max(2, WALL_THICKNESS * view.zoom);
      ctx.lineCap = "butt";
      ctx.beginPath();
      ctx.moveTo(start.x, start.y);
      ctx.lineTo(end.x, end.y);
      ctx.stroke();
    }

    for (const opening of current.openings) {
      const wall = current.walls.find((item) => item.id === opening.wallId);
      if (!wall) continue;
      const horizontal = bpWallAxis(wall) === "x";
      const mid = horizontal ? (wall.z0 + wall.z1) / 2 : (wall.x0 + wall.x1) / 2;
      const from = opening.at - opening.width / 2;
      const to = opening.at + opening.width / 2;
      const start = horizontal ? toScreen(from, mid) : toScreen(mid, from);
      const end = horizontal ? toScreen(to, mid) : toScreen(mid, to);
      ctx.strokeStyle = opening.kind === "window" ? "#62b7ff" : opening.kind === "arch" ? "#c58bff" : "#6fe08a";
      ctx.lineWidth = Math.max(3, (WALL_THICKNESS + 0.1) * view.zoom);
      ctx.beginPath();
      ctx.moveTo(start.x, start.y);
      ctx.lineTo(end.x, end.y);
      ctx.stroke();
    }

    ctx.font = "500 11px ui-sans-serif, system-ui, sans-serif";
    ctx.textAlign = "center";
    for (const item of current.furniture) {
      const a = toScreen(item.x - item.w / 2, item.z - item.d / 2);
      ctx.fillStyle = "rgba(255,255,255,0.16)";
      ctx.fillRect(a.x, a.y, item.w * view.zoom, item.d * view.zoom);
      ctx.strokeStyle = "rgba(255,255,255,0.5)";
      ctx.lineWidth = 1;
      ctx.strokeRect(a.x, a.y, item.w * view.zoom, item.d * view.zoom);
      if (item.w * view.zoom > 34) {
        ctx.fillStyle = "rgba(255,255,255,0.8)";
        ctx.fillText(item.type, a.x + (item.w * view.zoom) / 2, a.y + (item.d * view.zoom) / 2 + 4);
      }
    }

    if (drag) {
      const a = toScreen(Math.min(drag.x, drag.endX), Math.min(drag.z, drag.endZ));
      const w = Math.abs(drag.endX - drag.x) * view.zoom;
      const h = Math.abs(drag.endZ - drag.z) * view.zoom;
      ctx.strokeStyle = drag.kind === "calibrate" ? "#ff8b6b" : "#f2b84b";
      ctx.lineWidth = 2;
      if (drag.kind === "shape") ctx.strokeRect(a.x, a.y, w, h);
      else {
        const start = toScreen(drag.x, drag.z);
        ctx.beginPath();
        ctx.moveTo(start.x, start.y);
        ctx.lineTo(a.x + w, a.y + h);
        ctx.stroke();
      }
    }
  }

  // -------------------------------------------------------------- actions
  function setLevel(index: number): void {
    levelIndex = Math.max(0, Math.min(doc.levels.length - 1, index));
    syncLevels();
    draw();
  }

  function syncLevels(): void {
    levelTabs.replaceChildren();
    doc.levels.forEach((item, index) => {
      const button = document.createElement("button");
      button.type = "button";
      button.textContent = item.name;
      button.setAttribute("aria-pressed", String(index === levelIndex));
      button.addEventListener("click", () => setLevel(index));
      levelTabs.appendChild(button);
    });
    const current = level();
    floorInput.value = String(current.floor);
    ceilingInput.value = String(current.ceiling);
    say(`${current.rooms.length} rooms · ${current.walls.length} walls · ${current.openings.length} openings · ${current.furniture.length} items`);
  }

  function setTool(next: Tool): void {
    tool = next;
    for (const button of dialog.querySelectorAll<HTMLButtonElement>("[data-tool]")) {
      button.setAttribute("aria-pressed", String(button.dataset.tool === next));
    }
    hint.textContent = TOOL_HINT[next];
    wallOpts.hidden = next !== "wall";
    openingOpts.hidden = next !== "door" && next !== "window" && next !== "arch";
    stairOpts.hidden = next !== "stair";
  }

  function nearestWall(x: number, z: number, reach = 1): { wall: BpWall; at: number } | null {
    let best: { wall: BpWall; at: number; distance: number } | null = null;
    for (const wall of level().walls) {
      const distance = distanceToWall(wall, x, z);
      if (distance > reach) continue;
      if (!best || distance < best.distance) best = { wall, at: projectOnWall(wall, x, z), distance };
    }
    return best ? { wall: best.wall, at: best.at } : null;
  }

  function addOpening(kind: "door" | "window" | "arch", x: number, z: number): void {
    const found = nearestWall(x, z, 1.2);
    if (!found) {
      say("No wall near that point. Draw the wall first.");
      return;
    }
    const [a0, a1] = bpWallSpan(found.wall);
    const width = Math.min(kind === "door" ? 0.9 : kind === "window" ? 1.2 : 1.5, a1 - a0 - 0.1);
    const at = Math.min(a1 - width / 2, Math.max(a0 + width / 2, found.at));
    const sill = Number(openingSill.value);
    const head = Number(openingHead.value);
    pushHistory();
    level().openings.push({
      id: `o${Date.now().toString(36)}${Math.round(at * 10)}`,
      kind,
      wallId: found.wall.id,
      at: round(at),
      width: round(width),
      ...(openingSill.value.trim() && Number.isFinite(sill) ? { sill } : {}),
      ...(openingHead.value.trim() && Number.isFinite(head) ? { head } : {}),
    });
    say(`${kind} added.`);
    commit();
  }

  function addFurniture(x: number, z: number): void {
    const type = furniture.value;
    const size = FURNITURE_DEFAULTS[type] ?? { w: 1, d: 0.6, h: 0.8 };
    pushHistory();
    level().furniture.push({
      id: `f${Date.now().toString(36)}`,
      type,
      x: round(x),
      z: round(z),
      w: size.w,
      d: size.d,
      h: size.h,
      rot: 0,
      color: furnColor.value,
    });
    say(`${type} placed.`);
    commit();
  }

  function eraseAt(x: number, z: number): void {
    const current = level();
    pushHistory();
    const item = current.furniture.findIndex((f) => Math.abs(f.x - x) <= f.w / 2 + 0.15 && Math.abs(f.z - z) <= f.d / 2 + 0.15);
    if (item >= 0) {
      current.furniture.splice(item, 1);
      say("Item removed.");
      commit();
      return;
    }
    const opening = current.openings.findIndex((o) => {
      const wall = current.walls.find((w) => w.id === o.wallId);
      if (!wall) return false;
      const horizontal = bpWallAxis(wall) === "x";
      const px = horizontal ? o.at : (wall.x0 + wall.x1) / 2;
      const pz = horizontal ? (wall.z0 + wall.z1) / 2 : o.at;
      return Math.hypot(px - x, pz - z) <= o.width / 2 + 0.3;
    });
    if (opening >= 0) {
      current.openings.splice(opening, 1);
      say("Opening removed.");
      commit();
      return;
    }
    const stair = current.stairs.findIndex((s) => x >= s.x0 && x <= s.x1 && z >= s.z0 && z <= s.z1);
    if (stair >= 0) {
      current.stairs.splice(stair, 1);
      say("Stair removed.");
      commit();
      return;
    }
    const room = current.rooms.findIndex((r) => x >= r.x0 && x <= r.x1 && z >= r.z0 && z <= r.z1);
    if (room >= 0) {
      const removed = current.rooms[room];
      current.rooms.splice(room, 1);
      say(`Room "${removed.name}" removed.`);
      commit();
      return;
    }
    const wall = nearestWall(x, z, Math.max(0.4, 8 / view.zoom));
    if (wall) {
      const id = wall.wall.id;
      current.walls = current.walls.filter((w) => w.id !== id);
      current.openings = current.openings.filter((o) => o.wallId !== id);
      say("Wall removed.");
      commit();
      return;
    }
    history.pop();
    say("Nothing under the pointer.");
  }

  function calibrate(x: number, z: number, endX: number, endZ: number): void {
    const target = Number(calLen.value);
    const length = Math.hypot(endX - x, endZ - z);
    const image = level().image;
    if (!image) {
      say("Add a plan image first, then calibrate.");
      return;
    }
    if (!Number.isFinite(target) || target <= 0) {
      say("Type the real length of the line in metres.");
      return;
    }
    if (length < 0.05) {
      say("Draw a longer line on the plan.");
      return;
    }
    const k = target / length;
    image.x = round(x + (image.x - x) * k);
    image.z = round(z + (image.z - z) * k);
    image.width = round(image.width * k);
    image.height = round(image.height * k);
    say(`Scale set: ${target} m along that line. Trace the walls now.`);
    setTool("wall");
    commit();
  }

  /** Read the roof controls and attach a roof to the plan, or remove it. */
  function syncRoof(): void {
    if (!roofOn.checked) {
      delete doc.roof;
      return;
    }
    const pitch = Number(roofPitch.value);
    const overhang = Number(roofOverhang.value);
    const parapet = Number(roofParapet.value);
    doc.roof = {
      type: roofType.value as RoofType,
      ...(Number.isFinite(pitch) ? { pitch } : {}),
      ...(Number.isFinite(overhang) ? { overhang } : {}),
      ...(roofType.value === "flat" && Number.isFinite(parapet) ? { parapet } : {}),
      ...(roofMaterial.value ? { material: roofMaterial.value } : {}),
    };
  }

  function build(): void {
    syncRoof();
    const result = buildBlueprint(doc);
    if (result.issues.length) {
      say(`Cannot build yet: ${result.issues.slice(0, 3).join(" · ")}`);
      return;
    }
    studio.reload(result.house);
    onHouse(result.house);
    try {
      localStorage.setItem(HOUSE_KEY, JSON.stringify(result.house));
    } catch {
      // Keep the model in memory when the browser refuses storage.
    }
    const note = result.warnings.length ? ` ${result.warnings[0]}` : "";
    say(`Built "${result.house.name}".${note}`);
    dialog.close();
    studio.setView("dollhouse");
  }

  function exportHouse(): void {
    syncRoof();
    const result = buildBlueprint(doc);
    if (result.issues.length) {
      say(`Fix these before you export: ${result.issues.slice(0, 3).join(" · ")}`);
      return;
    }
    const blob = new Blob([JSON.stringify(result.house, null, 2)], { type: "application/json" });
    const link = document.createElement("a");
    link.href = URL.createObjectURL(blob);
    link.download = "house.json";
    link.click();
    setTimeout(() => URL.revokeObjectURL(link.href), 2000);
    say("house.json downloaded.");
  }

  // -------------------------------------------------------------- pointer
  canvas.addEventListener("pointerdown", (event) => {
    canvas.setPointerCapture(event.pointerId);
    pointerId = event.pointerId;
    const point = toWorld(event);
    const panning = event.button === 1 || event.button === 2 || tool === "pan";

    if (panning) {
      drag = { kind: "pan", x: 0, z: 0, endX: 0, endZ: 0, clientX: event.clientX, clientY: event.clientY };
      return;
    }
    if (tool === "door" || tool === "window" || tool === "arch") {
      addOpening(tool, point.x, point.z);
      return;
    }
    if (tool === "furniture") {
      addFurniture(point.x, point.z);
      return;
    }
    if (tool === "erase") {
      eraseAt(point.x, point.z);
      return;
    }
    if (tool === "calibrate") {
      drag = { kind: "calibrate", x: point.x, z: point.z, endX: point.x, endZ: point.z, clientX: 0, clientY: 0 };
      return;
    }
    drag = {
      kind: "shape",
      x: snapValue(point.x),
      z: snapValue(point.z),
      endX: snapValue(point.x),
      endZ: snapValue(point.z),
      clientX: 0,
      clientY: 0,
    };
  });

  canvas.addEventListener("pointermove", (event) => {
    if (!drag) return;
    if (drag.kind === "pan") {
      view.panX += event.clientX - drag.clientX;
      view.panY += event.clientY - drag.clientY;
      drag.clientX = event.clientX;
      drag.clientY = event.clientY;
      draw();
      return;
    }
    const point = toWorld(event);
    if (drag.kind === "calibrate") {
      drag.endX = round(point.x);
      drag.endZ = round(point.z);
      hint.textContent = `${Math.hypot(drag.endX - drag.x, drag.endZ - drag.z).toFixed(2)} m drawn. Type the real length, then let go.`;
      draw();
      return;
    }
    if (tool === "wall") {
      const horizontal = Math.abs(point.x - drag.x) >= Math.abs(point.z - drag.z);
      drag.endX = horizontal ? snapValue(point.x) : drag.x;
      drag.endZ = horizontal ? drag.z : snapValue(point.z);
    } else {
      drag.endX = snapValue(point.x);
      drag.endZ = snapValue(point.z);
    }
    draw();
  });

  const finishDrag = (event: PointerEvent): void => {
    if (!drag || event.pointerId !== pointerId) return;
    const active = drag;
    drag = null;
    pointerId = null;
    if (active.kind === "pan") return;

    if (active.kind === "calibrate") {
      calibrate(active.x, active.z, active.endX, active.endZ);
      draw();
      return;
    }

    const [x0, x1] = [Math.min(active.x, active.endX), Math.max(active.x, active.endX)];
    const [z0, z1] = [Math.min(active.z, active.endZ), Math.max(active.z, active.endZ)];

    if (tool === "room") {
      if (x1 - x0 < 0.4 || z1 - z0 < 0.4) {
        say("Drag a bigger room.");
        draw();
        return;
      }
      pushHistory();
      level().rooms.push({
        id: `r${Date.now().toString(36)}`,
        name: roomName.value.trim() || "Room",
        x0: round(x0),
        x1: round(x1),
        z0: round(z0),
        z1: round(z1),
        finish: finish.value,
      });
      roomName.value = "";
      say(`Room added: ${(x1 - x0).toFixed(2)} × ${(z1 - z0).toFixed(2)} m.`);
      syncLevels();
      commit();
      return;
    }
    if (tool === "wall") {
      if (x1 - x0 < 0.2 && z1 - z0 < 0.2) {
        say("Drag along the wall line.");
        draw();
        return;
      }
      const thickness = Number(wallThickness.value);
      const height = Number(wallHeight.value);
      const extra: Partial<BpWall> = {
        ...(Number.isFinite(thickness) && thickness > 0 ? { thickness } : {}),
        ...(wallHeight.value.trim() && Number.isFinite(height) && height > 0.3 ? { height } : {}),
        ...(wallMaterial.value !== "paint" ? { material: wallMaterial.value } : {}),
      };
      const wall: BpWall =
        x1 - x0 >= z1 - z0
          ? { id: `w${Date.now().toString(36)}`, x0: round(x0), x1: round(x1), z0: round((z0 + z1) / 2), z1: round((z0 + z1) / 2), ...extra }
          : { id: `w${Date.now().toString(36)}`, x0: round((x0 + x1) / 2), x1: round((x0 + x1) / 2), z0: round(z0), z1: round(z1), ...extra };
      pushHistory();
      level().walls.push(wall);
      say(`Wall added: ${Math.max(x1 - x0, z1 - z0).toFixed(2)} m.`);
      syncLevels();
      commit();
      return;
    }
    if (tool === "stair") {
      if (x1 - x0 < 0.8 || z1 - z0 < 0.8) {
        say("Drag a bigger stair rectangle.");
        draw();
        return;
      }
      const risers = Number(stairRisers.value);
      pushHistory();
      level().stairs.push({
        id: `s${Date.now().toString(36)}`,
        x0: round(x0),
        x1: round(x1),
        z0: round(z0),
        z1: round(z1),
        ...(stairShape.value !== "straight" ? { shape: stairShape.value as "L" | "U" } : {}),
        ...(stairShape.value !== "straight" && stairTurn.value === "right" ? { turn: "right" as const } : {}),
        ...(stairFlip.checked ? { flip: true } : {}),
        ...(stairRisers.value.trim() && Number.isFinite(risers) ? { risers } : {}),
      });
      say("Stair added. It climbs to the level above.");
      syncLevels();
      commit();
    }
  };

  canvas.addEventListener("pointerup", finishDrag);
  canvas.addEventListener("pointercancel", finishDrag);
  canvas.addEventListener("contextmenu", (event) => event.preventDefault());
  canvas.addEventListener(
    "wheel",
    (event) => {
      event.preventDefault();
      const rect = canvas.getBoundingClientRect();
      const sx = event.clientX - rect.left;
      const sy = event.clientY - rect.top;
      const factor = Math.exp(-event.deltaY * 0.0015);
      const zoom = Math.max(6, Math.min(400, view.zoom * factor));
      const applied = zoom / view.zoom;
      view.panX = sx - (sx - view.panX) * applied;
      view.panY = sy - (sy - view.panY) * applied;
      view.zoom = zoom;
      draw();
    },
    { passive: false },
  );

  // ---------------------------------------------------------------- wiring
  for (const button of dialog.querySelectorAll<HTMLButtonElement>("[data-tool]")) {
    button.addEventListener("click", () => setTool(button.dataset.tool as Tool));
  }

  imageInput.addEventListener("change", () => {
    const file = imageInput.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      const dataUrl = String(reader.result ?? "");
      const probe = new Image();
      probe.onload = () => {
        const ratio = probe.naturalHeight / Math.max(1, probe.naturalWidth);
        pushHistory();
        level().image = { dataUrl, x: 0, z: 0, width: 10, height: round(10 * ratio) };
        images.set(dataUrl, probe);
        say("Plan placed at 10 m wide. Use Calibrate to set the real scale.");
        fit();
        commit();
      };
      probe.onerror = () => say("That image could not be read.");
      probe.src = dataUrl;
    };
    reader.readAsDataURL(file);
    imageInput.value = "";
  });

  showImage.addEventListener("change", () => {
    showPlan = showImage.checked;
    draw();
  });

  snap.addEventListener("change", () => draw());

  floorInput.addEventListener("change", () => {
    level().floor = Number(floorInput.value);
    say(`Floor level ${level().floor} m.`);
    commit();
  });
  ceilingInput.addEventListener("change", () => {
    level().ceiling = Number(ceilingInput.value);
    say(`Ceiling ${level().ceiling} m.`);
    commit();
  });

  $("#bp-undo").addEventListener("click", () => {
    const previous = history.pop();
    if (!previous) {
      say("Nothing to undo.");
      return;
    }
    const parsed = parseBlueprint(previous);
    if (!parsed) return;
    doc = parsed;
    levelIndex = Math.min(levelIndex, doc.levels.length - 1);
    syncLevels();
    commit();
  });

  $("#bp-add-level").addEventListener("click", () => {
    const top = doc.levels[doc.levels.length - 1];
    const floor = round(top.ceiling + 0.3);
    pushHistory();
    doc.levels.push({
      id: `level-${doc.levels.length + 1}`,
      name: `Level ${doc.levels.length + 1}`,
      floor,
      ceiling: round(floor + 3),
      rooms: [],
      walls: [],
      openings: [],
      furniture: [],
      stairs: [],
    });
    setLevel(doc.levels.length - 1);
    syncLevels();
    commit();
  });

  $("#bp-clear-level").addEventListener("click", () => {
    pushHistory();
    const current = level();
    current.rooms = [];
    current.walls = [];
    current.openings = [];
    current.furniture = [];
    current.stairs = [];
    say(`${current.name} cleared.`);
    syncLevels();
    commit();
  });

  $("#bp-clear-all").addEventListener("click", () => {
    pushHistory();
    doc = newBlueprint(doc.name);
    levelIndex = 0;
    syncLevels();
    fit();
    commit();
  });

  $("#bp-build").addEventListener("click", build);
  $("#bp-export").addEventListener("click", exportHouse);
  $("#bp-close").addEventListener("click", () => dialog.close());
  $("#bp-fit").addEventListener("click", () => {
    fit();
    draw();
  });

  const nameInput = $<HTMLInputElement>("#bp-name");
  nameInput.addEventListener("change", () => {
    doc.name = nameInput.value.trim() || "My house";
    saveDoc();
  });

  finish.replaceChildren();
  for (const value of FINISHES) {
    const option = document.createElement("option");
    option.value = value;
    option.textContent = value;
    finish.appendChild(option);
  }
  furniture.replaceChildren();
  for (const key of Object.keys(FURNITURE_DEFAULTS)) {
    const option = document.createElement("option");
    option.value = key;
    option.textContent = key;
    furniture.appendChild(option);
  }
  wallMaterial.replaceChildren();
  for (const value of WALL_MATERIALS) {
    const option = document.createElement("option");
    option.value = value;
    option.textContent = value;
    wallMaterial.appendChild(option);
  }
  roofMaterial.replaceChildren();
  for (const value of ROOF_MATERIALS) {
    const option = document.createElement("option");
    option.value = value;
    option.textContent = value;
    roofMaterial.appendChild(option);
  }

  roofOn.addEventListener("change", () => {
    roofType.disabled = roofPitch.disabled = roofOverhang.disabled = roofParapet.disabled = roofMaterial.disabled = !roofOn.checked;
  });
  roofType.disabled = roofPitch.disabled = roofOverhang.disabled = roofParapet.disabled = roofMaterial.disabled = true;

  $("#bp-copy-below").addEventListener("click", () => {
    let n = 0;
    pushHistory();
    const added = copyWallsFromBelow(doc, level().id, () => `${level().id}-copy${Date.now().toString(36)}${n++}`);
    if (added === 0) {
      history.pop();
      say("Nothing to copy, or this is the lowest level.");
      return;
    }
    say(`Copied ${added} wall${added === 1 ? "" : "s"} from the level below.`);
    syncLevels();
    commit();
  });

  window.addEventListener("keydown", (event) => {
    if (!dialog.open) return;
    if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === "z") {
      event.preventDefault();
      $("#bp-undo").click();
    }
  });

  new ResizeObserver(resize).observe(wrap);

  function loadRoofControls(): void {
    const roof = doc.roof;
    roofOn.checked = !!roof;
    roofType.value = roof?.type ?? "gable";
    roofPitch.value = String(roof?.pitch ?? 25);
    roofOverhang.value = String(roof?.overhang ?? 0.4);
    roofParapet.value = String(roof?.parapet ?? 0);
    roofMaterial.value = roof?.material ?? ROOF_MATERIALS[0];
    roofType.disabled = roofPitch.disabled = roofOverhang.disabled = roofParapet.disabled = roofMaterial.disabled = !roof;
  }

  document.querySelector("#bp-btn")?.addEventListener("click", () => {
    nameInput.value = doc.name;
    syncLevels();
    loadRoofControls();
    setTool(tool);
    dialog.showModal();
    requestAnimationFrame(() => {
      resize();
      fit();
      draw();
    });
  });

  $("#bp-sample").addEventListener("click", async () => {
    try {
      const response = await fetch("house.json", { cache: "no-cache" });
      const house = (await response.json()) as House;
      studio.reload(house);
      onHouse(house);
      localStorage.removeItem(HOUSE_KEY);
      say("Sample house loaded.");
      dialog.close();
    } catch {
      say("Could not load the sample house.");
    }
  });

  // Keep the dialog usable before the first open.
  syncLevels();
  setTool(tool);
}
