import * as THREE from "three";
import { OrbitControls } from "three/addons/controls/OrbitControls.js";
import { buildHouse, type BuiltHouse } from "./build";
import { Materials } from "./materials";
import { levelOf, roomArea, roomCentre, roomSize, type House, type Room } from "./model";
import { WalkController, type WalkState } from "./walk";

export type ViewName = "exterior" | "dollhouse" | "plan" | "walk";

interface CameraPose {
  position: THREE.Vector3;
  target: THREE.Vector3;
}

export interface StudioOptions {
  onSelectRoom: (room: Room | null) => void;
  onWalk: (state: WalkState | null) => void;
}

const PLAN_CENTRE = new THREE.Vector3(6, 0, 6.5);

/** Free geometry of a replaced model. Materials stay shared. */
function disposeGeometry(root: THREE.Object3D): void {
  root.traverse((child) => {
    const mesh = child as THREE.Mesh;
    if (mesh.geometry) mesh.geometry.dispose();
  });
}

export class Studio {
  readonly renderer: THREE.WebGLRenderer;
  readonly scene = new THREE.Scene();
  readonly camera: THREE.PerspectiveCamera;
  readonly controls: OrbitControls;
  readonly materials: Materials;

  house!: House;
  built!: BuiltHouse;
  walk!: WalkController;

  view: ViewName = "exterior";
  floorId = "ground";
  selectedRoom: string | null = null;
  /** Cut height in metres above the active floor. null means no cut. */
  cutAbove: number | null = null;
  private labelsOn = true;
  private furnitureOn = true;
  private sun = new THREE.DirectionalLight(0xfff2df, 2.6);
  private readonly sunTarget = new THREE.Vector3(6, 1, 6.5);
  private labelEls = new Map<string, HTMLDivElement>();
  private readonly labelLayer: HTMLElement;
  private readonly stage: HTMLElement;
  readonly options: StudioOptions;
  private readonly tmp = new THREE.Vector3();
  private tween: { from: CameraPose; to: CameraPose; start: number; ms: number } | null = null;
  private pointerStart = { x: 0, y: 0 };
  private readonly raycaster = new THREE.Raycaster();

  constructor(stage: HTMLElement, labelLayer: HTMLElement, options: StudioOptions) {
    this.stage = stage;
    this.labelLayer = labelLayer;
    this.options = options;

    this.renderer = new THREE.WebGLRenderer({ antialias: true, preserveDrawingBuffer: true });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    this.renderer.setSize(stage.clientWidth, stage.clientHeight);
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.05;
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.renderer.localClippingEnabled = true;
    stage.appendChild(this.renderer.domElement);

    this.materials = new Materials(this.renderer);

    this.scene.background = new THREE.Color(0xb9cfdf);
    this.scene.fog = new THREE.Fog(0xc4d6e2, 60, 190);

    this.camera = new THREE.PerspectiveCamera(45, stage.clientWidth / stage.clientHeight, 0.1, 600);
    this.camera.position.set(-12, 18, 33);

    this.controls = new OrbitControls(this.camera, this.renderer.domElement);
    this.controls.enableDamping = true;
    this.controls.dampingFactor = 0.08;
    this.controls.screenSpacePanning = true;
    this.controls.minDistance = 3;
    this.controls.maxDistance = 120;
    this.controls.maxPolarAngle = Math.PI * 0.49;
    this.controls.target.set(6, 3.6, 6.5);
    this.controls.addEventListener("start", () => (this.tween = null));

    this.lights();
    this.bindPicking();
    this.bindResize();
    this.setSun(15);

    const loop = () => {
      requestAnimationFrame(loop);
      this.step();
    };
    loop();
  }

  load(house: House): void {
    this.house = house;
    this.built = buildHouse(house, this.materials);
    this.scene.add(this.built.group);

    this.walk = new WalkController({
      camera: this.camera,
      dom: this.renderer.domElement,
      house,
      colliders: this.built.colliders,
      walkables: this.built.walkables,
      joystick: document.getElementById("joystick"),
      onChange: (state) => this.options.onWalk(state),
    });

    this.buildLabels("ground");
    this.setFloor("ground");
    this.focusSun();
    this.setView("exterior", true);
  }

  /** Replace the model, for example after the blueprint editor builds a house. */
  reload(house: House): void {
    this.house = house;
    if (this.built) {
      this.scene.remove(this.built.group);
      disposeGeometry(this.built.group);
    }
    this.built = buildHouse(house, this.materials);
    this.scene.add(this.built.group);
    this.built.furnitureGroup.visible = this.furnitureOn;
    this.walk.setHouse(house, this.built.colliders, this.built.walkables);
    this.focusSun();

    this.selectedRoom = null;
    this.floorId = house.levels[0]?.id ?? "ground";
    this.labelLayer.replaceChildren();
    this.labelEls.clear();
    this.buildLabels(this.floorId);
    this.options.onSelectRoom(null);
    this.setView(this.view === "walk" ? "exterior" : this.view, true);
  }

  // ------------------------------------------------------------------ views

  setView(view: ViewName, instant = false): void {
    this.view = view;
    document.body.dataset.view = view;

    if (view === "walk") {
      this.controls.enabled = false;
      this.materials.setCut(null);
      this.labelLayer.style.display = "none";
      this.walk.enter(this.floorId);
      return;
    }

    this.controls.enabled = true;
    this.labelLayer.style.display = this.labelsOn && view !== "exterior" ? "" : "none";
    this.walk.leave();
    this.options.onWalk(null);

    const level = levelOf(this.house, this.floorId);
    // Portrait screens need a wider shot to fit the whole footprint.
    const fit = Math.max(1, Math.min(1.8, 0.86 / Math.min(1, this.camera.aspect)));
    const centre = this.centre();
    const size = Math.max(this.house.plot.x1 - this.house.plot.x0, this.house.plot.z1 - this.house.plot.z0, 6);
    const zoom = Math.max(0.7, Math.min(2.4, size / 12));
    let pose: CameraPose;
    if (view === "exterior") {
      pose = {
        position: new THREE.Vector3(centre.x - 18 * zoom, level.floor + 3.6 + 14.4 * zoom, centre.z + 26.5 * zoom),
        target: new THREE.Vector3(centre.x, level.floor + 2.6, centre.z),
      };
      this.applyCut(null);
      this.cutAbove = null;
    } else if (view === "dollhouse") {
      const reach = fit * zoom;
      pose = {
        position: new THREE.Vector3(centre.x - 10.5 * reach, level.floor + 1.2 + 11.8 * reach, centre.z + 12.5 * reach),
        target: new THREE.Vector3(centre.x, level.floor + 1.2, centre.z),
      };
      this.applyCut(level.floor + 2.35);
      this.cutAbove = 2.35;
    } else {
      pose = {
        position: new THREE.Vector3(centre.x, level.floor + 21 * fit * zoom, centre.z + 0.1),
        target: new THREE.Vector3(centre.x, level.floor, centre.z),
      };
      this.applyCut(level.floor + 1.5);
      this.cutAbove = 1.5;
    }
    this.moveCamera(pose, instant);
  }

  setFloor(floorId: string): void {
    this.floorId = floorId;
    this.buildLabels(floorId);
    if (this.view === "walk") {
      this.walk.enter(floorId);
      return;
    }
    if (this.view !== "exterior") this.setView(this.view);
  }

  /** Set the cut height in metres above the active floor, or null for none. */
  setCut(height: number | null): void {
    if (this.view === "walk") return;
    this.cutAbove = height;
    this.applyCut(height === null ? null : levelOf(this.house, this.floorId).floor + height);
  }

  private applyCut(worldHeight: number | null): void {
    this.materials.setCut(worldHeight);
  }

  setSun(hours: number): void {
    const t = THREE.MathUtils.clamp((hours - 7) / 11.5, 0, 1);
    const azimuth = THREE.MathUtils.degToRad(-95 + 190 * t);
    const elevation = THREE.MathUtils.degToRad(10 + 55 * Math.sin(Math.PI * t));
    const distance = 45;
    this.sun.position.set(
      this.sunTarget.x + Math.sin(azimuth) * Math.cos(elevation) * distance,
      this.sunTarget.y + Math.sin(elevation) * distance,
      this.sunTarget.z + Math.cos(azimuth) * Math.cos(elevation) * distance,
    );
    this.sun.target.position.copy(this.sunTarget);
    this.sun.target.updateMatrixWorld();
    this.renderer.shadowMap.needsUpdate = true;
  }

  setLabels(on: boolean): void {
    this.labelsOn = on;
    this.labelLayer.style.display = on && this.view !== "walk" && this.view !== "exterior" ? "" : "none";
  }

  setFurniture(on: boolean): void {
    this.furnitureOn = on;
    this.built.furnitureGroup.visible = on;
  }

  setAutoRotate(on: boolean): void {
    this.controls.autoRotate = on;
    this.controls.autoRotateSpeed = 0.6;
  }

  // ------------------------------------------------------------------ rooms

  selectRoom(roomId: string | null, fly = true): void {
    this.selectedRoom = roomId;
    for (const [id, el] of this.labelEls) el.classList.toggle("on", id === roomId);
    const room = roomId ? this.house.rooms.find((item) => item.id === roomId) ?? null : null;
    this.options.onSelectRoom(room);
    if (!room || !fly || this.view === "walk") return;

    const level = levelOf(this.house, room.level);
    if (room.level !== this.floorId) {
      this.floorId = room.level;
      this.buildLabels(room.level);
    }
    const centre = roomCentre(room);
    this.moveCamera(
      {
        position: new THREE.Vector3(centre.x - 5, level.floor + 6.5, centre.z + 6.5),
        target: new THREE.Vector3(centre.x, level.floor + 0.9, centre.z),
      },
      false,
    );
    this.applyCut(level.floor + 2.35);
    this.cutAbove = 2.35;
  }

  walkInto(roomId: string): void {
    const room = this.house.rooms.find((item) => item.id === roomId);
    if (!room) return;
    const centre = roomCentre(room);
    this.floorId = room.level;
    this.buildLabels(room.level);
    this.view = "walk";
    document.body.dataset.view = "walk";
    this.controls.enabled = false;
    this.materials.setCut(null);
    this.labelLayer.style.display = "none";
    this.walk.enter(room.level, centre.x, centre.z);
  }

  roomInfo(room: Room): { size: string; area: string; level: string } {
    return {
      size: roomSize(room),
      area: `${roomArea(room).toFixed(1)} m²`,
      level: levelOf(this.house, room.level).name,
    };
  }

  /** One-click camera angles for the exterior view. */
  setAngle(angle: string): void {
    if (this.view === "walk") this.setView("exterior");
    const level = levelOf(this.house, this.floorId);
    const centre = this.centre();
    const size = Math.max(this.house.plot.x1 - this.house.plot.x0, this.house.plot.z1 - this.house.plot.z0, 8);
    const y = level.floor + size * 0.75;
    const reach = size * 1.9;
    const target = new THREE.Vector3(centre.x, level.floor + 1.6, centre.z);
    const poses: Record<string, THREE.Vector3> = {
      front: new THREE.Vector3(centre.x, y, centre.z - reach),
      back: new THREE.Vector3(centre.x, y, centre.z + reach + 12),
      left: new THREE.Vector3(centre.x - reach, y, centre.z),
      right: new THREE.Vector3(centre.x + reach, y, centre.z),
      top: new THREE.Vector3(centre.x, level.floor + size * 3, centre.z + 0.1),
    };
    const position = poses[angle] ?? poses.front;
    this.moveCamera({ position, target }, false);
  }

  reset(): void {
    this.selectRoom(null, false);
    this.setView(this.view === "walk" ? "exterior" : this.view);
  }

  screenshot(): void {
    this.renderer.render(this.scene, this.camera);
    const link = document.createElement("a");
    link.download = `spatial-home-${this.view}.png`;
    link.href = this.renderer.domElement.toDataURL("image/png");
    link.click();
  }

  // ------------------------------------------------------------------ internals

  /** Keep the sun and its shadows over the plot. */
  private focusSun(): void {
    const centre = this.centre();
    this.sunTarget.set(centre.x, 1, centre.z);
    this.setSun(15);
  }

  /** Centre of the plot, so a new house frames itself. */
  private centre(): { x: number; z: number } {
    const { x0, x1, z0, z1 } = this.house.plot;
    return { x: (x0 + x1) / 2, z: (z0 + z1) / 2 };
  }

  private lights(): void {
    this.scene.add(new THREE.HemisphereLight(0xdcecff, 0x8a7f6a, 1.25));
    this.scene.add(new THREE.AmbientLight(0xffffff, 0.3));

    this.sun.castShadow = true;
    this.sun.shadow.intensity = 0.7;
    this.sun.shadow.mapSize.set(2048, 2048);
    const shadow = this.sun.shadow.camera;
    shadow.left = -22;
    shadow.right = 22;
    shadow.top = 22;
    shadow.bottom = -22;
    shadow.near = 1;
    shadow.far = 120;
    this.sun.shadow.bias = -0.0004;
    this.scene.add(this.sun, this.sun.target);
  }

  private moveCamera(pose: CameraPose, instant: boolean): void {
    if (instant) {
      this.camera.position.copy(pose.position);
      this.controls.target.copy(pose.target);
      this.controls.update();
      this.tween = null;
      return;
    }
    this.tween = {
      from: { position: this.camera.position.clone(), target: this.controls.target.clone() },
      to: { position: pose.position.clone(), target: pose.target.clone() },
      start: performance.now(),
      ms: 600,
    };
  }

  private step(): void {
    if (!this.built || !this.house) {
      this.renderer.render(this.scene, this.camera);
      return;
    }
    const now = performance.now();
    if (this.tween) {
      const t = Math.min(1, (now - this.tween.start) / this.tween.ms);
      const e = t < 0.5 ? 2 * t * t : 1 - Math.pow(-2 * t + 2, 2) / 2;
      this.camera.position.lerpVectors(this.tween.from.position, this.tween.to.position, e);
      this.controls.target.lerpVectors(this.tween.from.target, this.tween.to.target, e);
      if (t >= 1) this.tween = null;
    }

    if (this.view === "walk") this.walk.loop();
    else this.controls.update();

    this.renderer.render(this.scene, this.camera);
    this.updateLabels();
  }

  private buildLabels(levelId: string): void {
    this.labelLayer.replaceChildren();
    this.labelEls.clear();
    for (const label of this.built.labels) {
      if (label.room.level !== levelId) continue;
      const el = document.createElement("div");
      el.className = "label";
      el.textContent = label.room.name;
      el.addEventListener("click", () => this.selectRoom(label.room.id));
      this.labelLayer.appendChild(el);
      this.labelEls.set(label.room.id, el);
    }
  }

  private updateLabels(): void {
    if (!this.built || !this.labelsOn || this.view === "walk") return;
    const width = this.stage.clientWidth;
    const height = this.stage.clientHeight;
    const show = this.view === "dollhouse" || this.view === "plan";

    for (const label of this.built.labels) {
      const el = this.labelEls.get(label.room.id);
      if (!el) continue;
      if (!show) {
        el.style.display = "none";
        continue;
      }
      this.tmp.set(label.x, label.y, label.z).project(this.camera);
      const visible = this.tmp.z < 1;
      el.style.display = visible ? "" : "none";
      el.style.left = `${((this.tmp.x + 1) / 2) * width}px`;
      el.style.top = `${((1 - this.tmp.y) / 2) * height}px`;
      el.style.opacity = visible ? "1" : "0";
    }
  }

  private bindPicking(): void {
    const dom = this.renderer.domElement;
    dom.addEventListener("pointerdown", (event) => {
      this.pointerStart = { x: event.clientX, y: event.clientY };
    });
    dom.addEventListener("pointerup", (event) => {
      if (this.view === "walk") return;
      const distance = Math.hypot(event.clientX - this.pointerStart.x, event.clientY - this.pointerStart.y);
      if (distance > 6) return;

      const rect = dom.getBoundingClientRect();
      const pointer = new THREE.Vector2(
        ((event.clientX - rect.left) / rect.width) * 2 - 1,
        -((event.clientY - rect.top) / rect.height) * 2 + 1,
      );
      this.raycaster.setFromCamera(pointer, this.camera);
      const hits = this.raycaster.intersectObjects(this.built.pickables, false);
      const roomId = hits[0]?.object.userData.room as string | undefined;
      if (roomId) this.selectRoom(roomId);
    });
  }

  private bindResize(): void {
    const resize = () => {
      const width = this.stage.clientWidth;
      const height = this.stage.clientHeight;
      if (!width || !height) return;
      this.camera.aspect = width / height;
      this.camera.updateProjectionMatrix();
      this.renderer.setSize(width, height);
    };
    new ResizeObserver(resize).observe(this.stage);
    window.addEventListener("resize", resize);
  }
}

