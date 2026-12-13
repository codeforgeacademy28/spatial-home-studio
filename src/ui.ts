import type { Studio } from "./viewer";
import { levelName, levelOf, roomsOfLevel, roomArea, type House, type Room } from "./model";

const $ = <T extends HTMLElement>(selector: string): T => {
  const el = document.querySelector<T>(selector);
  if (!el) throw new Error(`Missing element: ${selector}`);
  return el;
};

export function initUI(studio: Studio, initialHouse: House): { refresh: (next: House) => void } {
  let house = initialHouse;
  const roomList = $("#room-list");
  const minimap = $("#minimap");
  const info = $("#info");
  const cut = $<HTMLInputElement>("#cut");
  const cutVal = $("#cut-val");
  const sun = $<HTMLInputElement>("#sun");
  const sunVal = $("#sun-val");
  const walkHud = $("#walk-hud");
  const walkLevel = $("#walk-level");
  const walkRoom = $("#walk-room");
  const help = $<HTMLDialogElement>("#help");
  const agent = $<HTMLDialogElement>("#agent");

  const tagline = () => {
    const count = house.levels.length;
    const levels = count === 1 ? "1 level" : `${count} levels`;
    $("#tagline").textContent = `${house.name} · ${(house.plot.x1 - house.plot.x0).toFixed(1)} × ${(house.plot.z1 - house.plot.z0).toFixed(1)} m · ${levels}`;
  };
  tagline();

  const panelToggle = $<HTMLButtonElement>("#panel-toggle");
  panelToggle.addEventListener("click", () => {
    const open = document.body.classList.toggle("panel-open");
    panelToggle.setAttribute("aria-expanded", String(open));
  });

  // ---------------------------------------------------------------- views
  const viewButtons = [...document.querySelectorAll<HTMLButtonElement>("[data-view]")];
  for (const button of viewButtons) {
    button.addEventListener("click", () => {
      studio.setView(button.dataset.view as "exterior" | "dollhouse" | "plan" | "walk");
      syncViews();
    });
  }
  function syncViews(): void {
    for (const button of viewButtons) {
      button.setAttribute("aria-pressed", String(button.dataset.view === studio.view));
    }
    walkHud.hidden = studio.view !== "walk";
    if (studio.view !== "walk") {
      const value = studio.cutAbove ?? 10;
      cut.value = String(Math.min(10, Math.max(0, value)));
      cutVal.textContent = value >= 10 ? "Full house" : `${value.toFixed(1)} m`;
    }
  }

  // --------------------------------------------------------------- floors
  const floorsEl = $("#floors");
  let floorButtons: HTMLButtonElement[] = [];
  function buildFloorButtons(): void {
    floorsEl.replaceChildren();
    floorButtons = house.levels.map((level) => {
      const button = document.createElement("button");
      button.type = "button";
      button.dataset.floor = level.id;
      button.textContent = level.name.replace(/\s*floor$/i, "") || level.name;
      button.setAttribute("aria-pressed", "false");
      button.addEventListener("click", () => {
        studio.setFloor(level.id);
        syncFloor();
      });
      floorsEl.appendChild(button);
      return button;
    });
    floorsEl.style.gridTemplateColumns = `repeat(${Math.max(1, Math.min(4, house.levels.length))}, 1fr)`;
  }
  function syncFloor(): void {
    for (const button of floorButtons) {
      button.setAttribute("aria-pressed", String(button.dataset.floor === studio.floorId));
    }
    fillRooms();
    drawMinimap();
  }

  // ---------------------------------------------------------------- rooms
  function fillRooms(): void {
    roomList.replaceChildren();
    const rooms = roomsOfLevel(house, studio.floorId);
    for (const room of rooms) {
      const button = document.createElement("button");
      button.type = "button";
      button.className = "room-btn";
      button.setAttribute("aria-pressed", String(room.id === studio.selectedRoom));
      const name = document.createElement("b");
      name.textContent = room.name;
      const size = document.createElement("span");
      size.textContent = `${roomArea(room).toFixed(1)} m²`;
      button.append(name, size);
      button.addEventListener("click", () => {
        studio.selectRoom(room.id);
        fillRooms();
      });
      roomList.appendChild(button);
    }
  }

  function drawMinimap(): void {
    const { x0, x1, z0, z1 } = house.plot;
    const width = x1 - x0;
    const depth = z1 - z0;
    minimap.replaceChildren();
    const svg = document.createElementNS("http://www.w3.org/2000/svg", "svg");
    svg.setAttribute("viewBox", `${x0 - 0.4} ${z0 - 0.4} ${width + 0.8} ${depth + 0.8}`);
    svg.setAttribute("role", "img");
    svg.setAttribute("aria-label", `Plan of the ${levelName(house, studio.floorId)}`);

    const plot = document.createElementNS(svg.namespaceURI, "rect");
    plot.setAttribute("x", String(x0));
    plot.setAttribute("y", String(z0));
    plot.setAttribute("width", String(width));
    plot.setAttribute("height", String(depth));
    plot.setAttribute("fill", "rgba(255,255,255,0.03)");
    plot.setAttribute("stroke", "rgba(255,255,255,0.25)");
    plot.setAttribute("stroke-width", "0.06");
    svg.appendChild(plot);

    const level = levelOf(house, studio.floorId);
    for (const room of roomsOfLevel(house, studio.floorId)) {
      for (const [rx0, rx1, rz0, rz1] of room.rects) {
        const rect = document.createElementNS(svg.namespaceURI, "rect");
        rect.setAttribute("x", String(rx0));
        rect.setAttribute("y", String(rz0));
        rect.setAttribute("width", String(rx1 - rx0));
        rect.setAttribute("height", String(rz1 - rz0));
        rect.setAttribute("rx", "0.05");
        rect.setAttribute("class", `m-room${room.id === studio.selectedRoom ? " sel" : ""}`);
        rect.addEventListener("click", () => {
          studio.selectRoom(room.id);
          fillRooms();
          drawMinimap();
        });
        const title = document.createElementNS(svg.namespaceURI, "title");
        title.textContent = `${room.name} · ${roomArea(room).toFixed(1)} m²`;
        rect.appendChild(title);
        svg.appendChild(rect);
      }
    }

    for (const stair of house.stairs) {
      if (stair.to !== studio.floorId) continue;
      const hole = document.createElementNS(svg.namespaceURI, "rect");
      hole.setAttribute("x", String(stair.x0));
      hole.setAttribute("y", String(stair.z0));
      hole.setAttribute("width", String(stair.x1 - stair.x0));
      hole.setAttribute("height", String(stair.z1 - stair.z0));
      hole.setAttribute("class", "m-stair");
      svg.appendChild(hole);
    }

    const fin = document.createElementNS(svg.namespaceURI, "text");
    fin.setAttribute("x", String(x0));
    fin.setAttribute("y", String(z1 + 0.9));
    fin.setAttribute("fill", "rgba(255,255,255,0.55)");
    fin.setAttribute("font-size", "0.55");
    fin.textContent = level.name;
    svg.appendChild(fin);

    minimap.appendChild(svg);
  }

  // -------------------------------------------------------------- sliders
  cut.addEventListener("input", () => {
    cutVal.textContent = `${Number(cut.value).toFixed(1)} m`;
    studio.setCut(Number(cut.value));
  });

  sun.addEventListener("input", () => {
    const hours = Number(sun.value);
    const h = Math.floor(hours);
    const m = Math.round((hours - h) * 60);
    sunVal.textContent = `${((h + 11) % 12) + 1}:${String(m).padStart(2, "0")} ${h < 12 ? "AM" : "PM"}`;
    studio.setSun(hours);
  });

  // -------------------------------------------------------------- toggles
  $("#t-labels").addEventListener("change", (event) => {
    studio.setLabels((event.target as HTMLInputElement).checked);
  });
  $("#t-furniture").addEventListener("change", (event) => {
    studio.setFurniture((event.target as HTMLInputElement).checked);
  });
  $("#t-rotate").addEventListener("change", (event) => {
    studio.setAutoRotate((event.target as HTMLInputElement).checked);
  });

  for (const button of document.querySelectorAll<HTMLButtonElement>("[data-angle]")) {
    button.addEventListener("click", () => studio.setAngle(button.dataset.angle ?? "front"));
  }

  $("#reset-btn").addEventListener("click", () => {
    studio.reset();
    syncViews();
    fillRooms();
    drawMinimap();
  });

  // ----------------------------------------------------------- room info
  let selected: Room | null = null;
  studio.options.onSelectRoom = (room) => {
    selected = room;
    info.hidden = !room;
    if (!room) return;
    const meta = studio.roomInfo(room);
    $("#info-name").textContent = room.name;
    $("#info-level").textContent = meta.level;
    $("#info-size").textContent = meta.size;
    $("#info-area").textContent = meta.area;
    $("#info-finish").textContent = room.finish;
    $("#info-note").textContent = room.note ?? "";
    fillRooms();
    drawMinimap();
  };

  $("#info-close").addEventListener("click", () => studio.selectRoom(null, false));
  $("#info-walk").addEventListener("click", () => {
    if (!selected) return;
    studio.walkInto(selected.id);
    syncViews();
  });

  // -------------------------------------------------------------- walk HUD
  studio.options.onWalk = (state) => {
    if (!state) return;
    walkLevel.textContent = state.levelName;
    walkRoom.textContent = state.roomName;
  };
  $("#walk-exit").addEventListener("click", () => {
    studio.setView("exterior");
    syncViews();
  });

  // --------------------------------------------------------------- dialogs
  $("#help-btn").addEventListener("click", () => help.showModal());
  $("#agent-btn").addEventListener("click", () => agent.showModal());
  $("#shot-btn").addEventListener("click", () => studio.screenshot());

  const uiBtn = $("#ui-btn");
  uiBtn.addEventListener("click", () => {
    const hidden = document.body.classList.toggle("chrome-hidden");
    uiBtn.setAttribute("aria-pressed", String(hidden));
  });

  window.addEventListener("keydown", (event) => {
    if (event.target instanceof HTMLInputElement || event.target instanceof HTMLTextAreaElement) return;
    const key = event.key.toLowerCase();
    if (key === "1") { studio.setView("exterior"); syncViews(); }
    if (key === "2") { studio.setView("dollhouse"); syncViews(); }
    if (key === "3") { studio.setView("plan"); syncViews(); }
    if (key === "4") { studio.setView("walk"); syncViews(); }
    const labelBox = $<HTMLInputElement>("#t-labels");
    const furnitureBox = $<HTMLInputElement>("#t-furniture");
    const rotateBox = $<HTMLInputElement>("#t-rotate");
    if (key === "l") { labelBox.checked = !labelBox.checked; studio.setLabels(labelBox.checked); }
    if (key === "f") { furnitureBox.checked = !furnitureBox.checked; studio.setFurniture(furnitureBox.checked); }
    if (key === "r") { rotateBox.checked = !rotateBox.checked; studio.setAutoRotate(rotateBox.checked); }
    if (key === "escape" && studio.view === "walk") {
      studio.setView("exterior");
      syncViews();
    }
    if (event.key === "PageUp" || event.key === "PageDown") {
      const ids = house.levels.map((level) => level.id);
      const index = ids.indexOf(studio.floorId);
      const next = event.key === "PageUp" ? Math.min(ids.length - 1, index + 1) : Math.max(0, index - 1);
      studio.setFloor(ids[next]);
      syncFloor();
    }
  });

  if (window.matchMedia("(pointer: coarse)").matches) document.body.classList.add("touch");

  // ---------------------------------------------------------- rebuild view
  function refresh(next: House): void {
    house = next;
    tagline();
    buildFloorButtons();
    selected = null;
    info.hidden = true;
    studio.setView("dollhouse");
    syncViews();
    syncFloor();
    fillRooms();
    drawMinimap();
  }

  // ------------------------------------------------------------------ init
  studio.setView("exterior", true);
  buildFloorButtons();
  syncViews();
  syncFloor();
  fillRooms();
  drawMinimap();

  return { refresh };
}
