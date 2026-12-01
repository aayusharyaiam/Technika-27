/**
 * Procedural textures – no downloads. Everything is painted once to a canvas (colour + height),
 * is tileable, and is built lazily so the first scene is on screen quickly.
 */
import * as THREE from "three";
import { clamp, hash2, makeNoise, smooth } from "./util";

export interface TexSet {
  map: THREE.CanvasTexture;
  bump: THREE.CanvasTexture;
}

const mix = (a: number, b: number, t: number) => a + (b - a) * t;

function finish(t: THREE.CanvasTexture, srgb: boolean) {
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.anisotropy = 8;
  if (srgb) t.colorSpace = THREE.SRGBColorSpace;
  t.needsUpdate = true;
  return t;
}

/** fn returns [r,g,b (0-255), height (0-255)]. */
function paint(
  size: number,
  fn: (x: number, y: number, u: number, v: number) => [number, number, number, number],
): TexSet {
  const cc = document.createElement("canvas");
  const hc = document.createElement("canvas");
  cc.width = cc.height = hc.width = hc.height = size;
  const cg = cc.getContext("2d")!;
  const hg = hc.getContext("2d")!;
  const ci = cg.createImageData(size, size);
  const hi = hg.createImageData(size, size);
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const [r, g, b, h] = fn(x, y, (x + 0.5) / size, (y + 0.5) / size);
      const i = (y * size + x) * 4;
      ci.data[i] = r;
      ci.data[i + 1] = g;
      ci.data[i + 2] = b;
      ci.data[i + 3] = 255;
      hi.data[i] = hi.data[i + 1] = hi.data[i + 2] = h;
      hi.data[i + 3] = 255;
    }
  }
  cg.putImageData(ci, 0, 0);
  hg.putImageData(hi, 0, 0);
  return { map: finish(new THREE.CanvasTexture(cc), true), bump: finish(new THREE.CanvasTexture(hc), false) };
}

/* 4 blocks × 8 courses per tile, mossy, with mortar */
function stoneTex(size: number): TexSet {
  const nz = makeNoise(11);
  const rows = 8;
  const cols = 4;
  return paint(size, (_x, _y, u, v) => {
    const rv = v * rows;
    const row = Math.floor(rv);
    const cu = u * cols + (row % 2) * 0.5;
    const col = Math.floor(cu);
    const fu = cu - col;
    const fv = rv - row;
    const edge = Math.min(fu, 1 - fu, fv, 1 - fv);
    const mortar = 1 - smooth(0.025, 0.085, edge);
    const tone = hash2((col + cols) % cols, row);
    const n = nz.fbm(u * 16, v * 16, 4, 16);
    const f = nz.fbm(u * 64, v * 64, 2, 64);
    const moss = smooth(0.54, 0.74, nz.fbm(u * 6 + 3, v * 6, 3, 6)) * 0.7;
    const l = (0.5 + 0.7 * n + 0.22 * (tone - 0.5) + 0.25 * (f - 0.5)) * (1 - mortar * 0.6);
    const r = mix(112 * l, 58 * l, moss);
    const g = mix(116 * l, 92 * l, moss);
    const b = mix(126 * l, 56 * l, moss);
    return [r, g, b, 255 * clamp((1 - mortar) * 0.65 + n * 0.35)];
  });
}

function rockTex(size: number): TexSet {
  const nz = makeNoise(21);
  return paint(size, (_x, _y, u, v) => {
    const n = nz.fbm(u * 10, v * 10, 5, 10);
    const st = nz.fbm(u * 3, v * 18, 3, 3, 18);
    const crack = 1 - smooth(0, 0.05, Math.abs(nz.fbm(u * 8 + 9, v * 8, 3, 8) - 0.5));
    const l = 0.35 + 0.6 * n + 0.25 * (st - 0.5) - crack * 0.35;
    return [118 * l, 120 * l, 128 * l, 255 * clamp(n * 0.7 + st * 0.3 - crack * 0.5 + 0.2)];
  });
}

function barkTex(size: number): TexSet {
  const nz = makeNoise(31);
  return paint(size, (_x, _y, u, v) => {
    const n = nz.fbm(u * 14, v * 3, 4, 14, 3);
    const ridge = 1 - Math.abs(n * 2 - 1);
    const fine = nz.fbm(u * 48, v * 8, 2, 48, 8);
    const l = 0.35 + 0.8 * ridge * (0.7 + 0.5 * fine);
    const moss = smooth(0.6, 0.78, nz.fbm(u * 5 + 7, v * 3, 3, 5, 3));
    return [mix(58 * l, 40 * l, moss), mix(44 * l, 70 * l, moss), mix(34 * l, 36 * l, moss), 255 * clamp(ridge)];
  });
}

function grassTex(size: number): TexSet {
  const nz = makeNoise(41);
  return paint(size, (x, y, u, v) => {
    const n = nz.fbm(u * 24, v * 24, 4, 24);
    const f = nz.fbm(u * 96, v * 96, 2, 96);
    const blade = hash2(x * 0.7, y * 1.3) > 0.9 ? 1.25 : 1;
    const l = (0.55 + 0.7 * n) * (0.8 + 0.4 * f) * blade;
    return [34 * l, 64 * l, 24 * l, 255 * clamp(f * 0.6 + n * 0.4)];
  });
}

function groundTex(size: number): TexSet {
  const nz = makeNoise(51);
  return paint(size, (x, y, u, v) => {
    const n = nz.fbm(u * 20, v * 20, 4, 20);
    const patch = smooth(0.48, 0.66, nz.fbm(u * 7 + 2, v * 7, 3, 7));
    const leaf = hash2(x * 1.7, y * 2.3) > 0.985 ? 1 : 0;
    const l = 0.45 + 0.9 * n;
    const r = mix(52 * l, 34 * l, patch) + leaf * 60;
    const g = mix(40 * l, 58 * l, patch) + leaf * 22;
    const b = mix(30 * l, 32 * l, patch);
    return [r, g, b, 255 * clamp(n)];
  });
}

function woodTex(size: number): TexSet {
  const nz = makeNoise(61);
  return paint(size, (_x, _y, u, v) => {
    const row = Math.floor(v * 4);
    const fv = v * 4 - row;
    const seam = smooth(0.46, 0.5, Math.abs(fv - 0.5));
    const tone = hash2(row, 3);
    const grain = nz.fbm(u * 4, v * 64, 3, 4, 64);
    const l = (0.55 + 0.8 * grain) * (0.8 + 0.4 * tone) * (1 - seam * 0.55);
    return [98 * l, 64 * l, 38 * l, 255 * clamp(grain * (1 - seam))];
  });
}

function slateTex(size: number): TexSet {
  const nz = makeNoise(71);
  const rows = 10;
  const cols = 6;
  return paint(size, (_x, _y, u, v) => {
    const rv = v * rows;
    const row = Math.floor(rv);
    const cu = u * cols + (row % 2) * 0.5;
    const col = Math.floor(cu);
    const fu = cu - col;
    const fv = rv - row;
    const edge = Math.min(fu, 1 - fu, fv * 2, 1 - fv);
    const gap = 1 - smooth(0.02, 0.09, edge);
    const tone = hash2((col + cols) % cols, row + 5);
    const n = nz.fbm(u * 20, v * 20, 3, 20);
    const l = (0.6 + 0.5 * tone + 0.35 * n) * (1 - gap * 0.6) * (0.75 + 0.25 * fv);
    return [58 * l, 66 * l, 82 * l, 255 * clamp(1 - gap)];
  });
}

/** Tileable soft fbm in the red channel – used by the fog / mist planes. Linear data. */
function cloudTex(size: number): THREE.CanvasTexture {
  const nz = makeNoise(81);
  const c = document.createElement("canvas");
  c.width = c.height = size;
  const g = c.getContext("2d")!;
  const im = g.createImageData(size, size);
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const v = nz.fbm((x / size) * 5, (y / size) * 5, 5, 5) * 255;
      const i = (y * size + x) * 4;
      im.data[i] = im.data[i + 1] = im.data[i + 2] = v;
      im.data[i + 3] = 255;
    }
  }
  g.putImageData(im, 0, 0);
  return finish(new THREE.CanvasTexture(c), false);
}

function bannerTex(a: string, b: string): THREE.CanvasTexture {
  const c = document.createElement("canvas");
  c.width = 128;
  c.height = 320;
  const g = c.getContext("2d")!;
  const gr = g.createLinearGradient(0, 0, 0, 320);
  gr.addColorStop(0, a);
  gr.addColorStop(1, "#0a0608");
  g.fillStyle = gr;
  g.fillRect(0, 0, 128, 320);
  g.fillStyle = b;
  g.fillRect(0, 0, 128, 14);
  g.fillRect(0, 298, 128, 8);
  g.fillRect(58, 14, 12, 284);
  g.beginPath();
  g.arc(64, 118, 36, 0, Math.PI * 2);
  g.lineWidth = 7;
  g.strokeStyle = b;
  g.stroke();
  g.beginPath();
  g.moveTo(64, 92);
  g.lineTo(84, 132);
  g.lineTo(44, 132);
  g.closePath();
  g.fillStyle = b;
  g.fill();
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

/** Lazy, memoised texture library. */
export class Textures {
  private m = new Map<string, unknown>();
  constructor(readonly size: number) {}
  private memo<T>(k: string, f: () => T): T {
    if (!this.m.has(k)) this.m.set(k, f());
    return this.m.get(k) as T;
  }
  get stone() {
    return this.memo("stone", () => stoneTex(this.size));
  }
  get rock() {
    return this.memo("rock", () => rockTex(this.size));
  }
  get bark() {
    return this.memo("bark", () => barkTex(this.size));
  }
  get grass() {
    return this.memo("grass", () => grassTex(this.size));
  }
  get ground() {
    return this.memo("ground", () => groundTex(this.size));
  }
  get wood() {
    return this.memo("wood", () => woodTex(this.size));
  }
  get slate() {
    return this.memo("slate", () => slateTex(this.size));
  }
  get cloud() {
    return this.memo("cloud", () => cloudTex(256));
  }
  banner(a: string, b: string) {
    return this.memo(`banner:${a}${b}`, () => bannerTex(a, b));
  }
  dispose() {
    for (const v of this.m.values()) {
      const s = v as Partial<TexSet> & { dispose?: () => void };
      if (s.map) s.map.dispose();
      if (s.bump) s.bump.dispose();
      if (s.dispose) s.dispose();
    }
    this.m.clear();
  }
}
