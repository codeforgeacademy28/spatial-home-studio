import * as THREE from "three";

/** Dark colour for the inside of a sliced wall. */
const CAP = "vec3(0.19, 0.18, 0.17)";

function makeCanvas(size = 256): [HTMLCanvasElement, CanvasRenderingContext2D] {
  const canvas = document.createElement("canvas");
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("Canvas 2D is not available");
  return [canvas, ctx];
}

function noise(ctx: CanvasRenderingContext2D, size: number, alpha = 0.05): void {
  for (let i = 0; i < size * 14; i++) {
    const x = Math.random() * size;
    const y = Math.random() * size;
    ctx.fillStyle = `rgba(0,0,0,${Math.random() * alpha})`;
    ctx.fillRect(x, y, 1, 1);
  }
}

function paintTexture(colour: string): HTMLCanvasElement {
  const [canvas, ctx] = makeCanvas();
  ctx.fillStyle = colour;
  ctx.fillRect(0, 0, 256, 256);
  noise(ctx, 256, 0.035);
  return canvas;
}

function tileTexture(bg: string, grout: string, cells = 4): HTMLCanvasElement {
  const [canvas, ctx] = makeCanvas();
  ctx.fillStyle = grout;
  ctx.fillRect(0, 0, 256, 256);
  const step = 256 / cells;
  for (let y = 0; y < cells; y++) {
    for (let x = 0; x < cells; x++) {
      ctx.fillStyle = bg;
      ctx.fillRect(x * step + 2, y * step + 2, step - 4, step - 4);
      ctx.fillStyle = `rgba(255,255,255,${0.02 + Math.random() * 0.04})`;
      ctx.fillRect(x * step + 2, y * step + 2, step - 4, step - 4);
    }
  }
  return canvas;
}

function plankTexture(base: string, dark: string): HTMLCanvasElement {
  const [canvas, ctx] = makeCanvas();
  const rows = 8;
  const height = 256 / rows;
  for (let i = 0; i < rows; i++) {
    ctx.fillStyle = i % 2 ? base : dark;
    ctx.fillRect(0, i * height, 256, height - 1);
    const joint = (i % 3) * 84 + 30;
    ctx.fillStyle = "rgba(0,0,0,0.18)";
    ctx.fillRect(joint, i * height, 2, height);
    ctx.fillStyle = "rgba(0,0,0,0.08)";
    ctx.fillRect(0, i * height + height - 2, 256, 1);
  }
  ctx.strokeStyle = "rgba(0,0,0,0.05)";
  for (let i = 0; i < 90; i++) {
    const y = Math.random() * 256;
    ctx.beginPath();
    ctx.moveTo(0, y);
    ctx.bezierCurveTo(80, y + 4, 170, y - 4, 256, y);
    ctx.stroke();
  }
  return canvas;
}

function grassTexture(): HTMLCanvasElement {
  const [canvas, ctx] = makeCanvas();
  ctx.fillStyle = "#6f8f4e";
  ctx.fillRect(0, 0, 256, 256);
  for (let i = 0; i < 2400; i++) {
    ctx.fillStyle = Math.random() > 0.5 ? "rgba(52,80,38,0.5)" : "rgba(140,168,96,0.45)";
    ctx.fillRect(Math.random() * 256, Math.random() * 256, 2, 3);
  }
  return canvas;
}

export type MaterialKey =
  | "render"
  | "paint"
  | "concrete"
  | "wood"
  | "woodLight"
  | "marble"
  | "tileKitchen"
  | "tileBath"
  | "terrace"
  | "grass"
  | "asphalt"
  | "glass"
  | "metal"
  | "fabric"
  | "dark"
  | "stone"
  | "porcelain"
  | "roofTile"
  | "roofDark";

/**
 * Every texture is drawn in code on a canvas, so the app ships with no image
 * files. One texture unit is one metre; the repeat below sets the real size.
 */
export class Materials {
  readonly cutPlane = new THREE.Plane(new THREE.Vector3(0, -1, 0), 1000);
  private readonly cap = { value: 1 };
  private readonly map = new Map<MaterialKey, THREE.Material>();
  private readonly textures: THREE.Texture[] = [];
  private readonly tinted = new Map<string, THREE.Material>();

  constructor(renderer: THREE.WebGLRenderer) {
    const anisotropy = Math.min(8, renderer.capabilities.getMaxAnisotropy());
    const tex = (source: HTMLCanvasElement, repeat: number): THREE.Texture => {
      const texture = new THREE.CanvasTexture(source);
      texture.wrapS = texture.wrapT = THREE.RepeatWrapping;
      texture.colorSpace = THREE.SRGBColorSpace;
      texture.anisotropy = anisotropy;
      texture.repeat.set(repeat, repeat);
      this.textures.push(texture);
      return texture;
    };

    this.standard("render", { map: tex(paintTexture("#8b9884"), 0.5), roughness: 0.95 });
    this.standard("paint", { color: 0xece7dc, roughness: 0.95 });
    this.standard("concrete", { map: tex(paintTexture("#b3b0a9"), 0.4), roughness: 0.9 });
    this.standard("wood", { map: tex(plankTexture("#b08355", "#a1744a"), 0.45), roughness: 0.7 });
    this.standard("woodLight", { map: tex(plankTexture("#c9a878", "#bb9a6b"), 0.45), roughness: 0.7 });
    this.standard("marble", { map: tex(tileTexture("#eae8e2", "#cfccc4", 2), 0.5), roughness: 0.45 });
    this.standard("tileKitchen", { map: tex(tileTexture("#b8bcc0", "#9aa0a6", 4), 1), roughness: 0.6 });
    this.standard("tileBath", { map: tex(tileTexture("#dde3e6", "#bfc7cc", 4), 1), roughness: 0.55 });
    this.standard("terrace", { map: tex(tileTexture("#bf7a4d", "#a5653d", 3), 0.8), roughness: 0.8 });
    this.standard("grass", { map: tex(grassTexture(), 0.12), roughness: 1 });
    this.standard("asphalt", { map: tex(paintTexture("#4d525a"), 0.2), roughness: 1 });
    this.standard("metal", { color: 0x8d949c, roughness: 0.35, metalness: 0.65 });
    this.standard("fabric", { color: 0x7f8c7d, roughness: 1 });
    this.standard("dark", { color: 0x2b3037, roughness: 0.7 });
    this.standard("stone", { color: 0x6f7378, roughness: 0.6 });
    this.standard("porcelain", { color: 0xf6f7f5, roughness: 0.2 });
    this.standard("roofTile", { map: tex(tileTexture("#a65a40", "#8a4833", 5), 0.7), roughness: 0.85 });
    this.standard("roofDark", { color: 0x3b4047, roughness: 0.75 });

    const glass = new THREE.MeshPhysicalMaterial({
      color: 0xa9c9ff,
      transparent: true,
      opacity: 0.26,
      roughness: 0.08,
      metalness: 0,
      side: THREE.DoubleSide,
      depthWrite: false,
    });
    this.applyCut(glass, false);
    this.map.set("glass", glass);
  }

  get(key: string): THREE.Material {
    return this.map.get(key as MaterialKey) ?? this.map.get("paint")!;
  }

  /**
   * A copy of a material in another colour. It shares the section cut, so a
   * tinted sofa is sliced by the dollhouse view like everything else.
   */
  tint(key: string, hex: string): THREE.Material {
    const cacheKey = `${key}|${hex.toLowerCase()}`;
    const cached = this.tinted.get(cacheKey);
    if (cached) return cached;
    const base = this.get(key) as THREE.MeshStandardMaterial;
    const material = new THREE.MeshStandardMaterial({
      side: THREE.DoubleSide,
      map: base.map ?? null,
      color: new THREE.Color(hex),
      roughness: base.roughness ?? 0.8,
      metalness: base.metalness ?? 0,
    });
    this.applyCut(material, true);
    this.tinted.set(cacheKey, material);
    return material;
  }

  /** Set the section cut height. null removes the cut. */
  setCut(height: number | null): void {
    this.cutPlane.constant = height ?? 1e5;
    this.cap.value = height === null ? 0 : 1;
  }

  private standard(key: MaterialKey, options: THREE.MeshStandardMaterialParameters): void {
    const material = new THREE.MeshStandardMaterial({
      side: THREE.DoubleSide,
      ...options,
    });
    this.applyCut(material, true);
    this.map.set(key, material);
  }

  private applyCut(material: THREE.Material, cap: boolean): void {
    material.clippingPlanes = [this.cutPlane];
    material.clipShadows = true;
    if (!cap) return;
    material.onBeforeCompile = (shader) => {
      shader.uniforms.capOn = this.cap;
      shader.fragmentShader = `uniform float capOn;\n${shader.fragmentShader.replace(
        "#include <dithering_fragment>",
        `#include <dithering_fragment>\n  if (!gl_FrontFacing && capOn > 0.5) gl_FragColor = vec4(${CAP}, 1.0);`,
      )}`;
    };
    material.customProgramCacheKey = () => "section-cap";
  }
}
