/**
 * Shared types + tiny math / noise helpers for the ASCII world.
 * No dependencies, no DOM – safe to import anywhere.
 */

export type RGB = [number, number, number];

/** Every layer / emitter picks one of 4 scene colours, slot 4 is the site accent. */
export type HueSlot = 0 | 1 | 2 | 3 | 4;

export interface Grid {
  /** Visible cells. */
  cols: number;
  rows: number;
  /** Cell size in CSS px. */
  cw: number;
  ch: number;
  /** Font size in CSS px. */
  fs: number;
  /** World padding (in cells, per side) so parallax never shows an edge. */
  padC: number;
  padR: number;
  /** Layer-buffer pixels per cell (per axis). */
  os: number;
}

/** What a scene painter gets to work with. Everything is in CSS px. */
export interface World {
  W: number;
  H: number;
  cw: number;
  ch: number;
  /** The visible rectangle inside the padded world. */
  vx: number;
  vy: number;
  vw: number;
  vh: number;
  /** 1% of the design width (capped for very wide screens). */
  U: number;
  portrait: boolean;
  rnd: () => number;
}

export interface Emitter {
  /** World position in CSS px. */
  x: number;
  y: number;
  depth: number;
  hue: HueSlot;
  /** Footprint radius in cells. */
  r: number;
  /** Brightness (additive, may exceed 1 for a bloom). */
  lum: number;
  /** Soft glow sprite radius in CSS px (0 = none). */
  glow: number;
  tick?: (e: Emitter, t: number, w: World) => void;
}

export interface FogSpec {
  /** Vertical centre / height of the band, as a fraction of world height. */
  y: number;
  h: number;
  /** Peak opacity and brightness of the mist. */
  alpha: number;
  lum: number;
  /** Noise frequency in cells. */
  sx: number;
  sy: number;
  seed: number;
}

export interface PostSpec {
  /** Multiplicative luminance grain (0..1). */
  grain?: number;
  grainScale?: number;
  /** Light-facing edge highlight. */
  rim?: { dx: number; dy: number; k: number };
}

export interface LayerSpec {
  depth: number;
  hue: HueSlot;
  draw?: (g: CanvasRenderingContext2D, w: World) => void;
  fog?: FogSpec;
  post?: PostSpec;
  /** Horizontal drift in cells / second (fog layers wrap). */
  drift?: number;
  wrap?: boolean;
}

export interface SceneDef {
  id: string;
  name: string;
  /** Scroll progress (0‒1 across the whole home page) where this scene is centred. */
  at: number;
  palette: [RGB, RGB, RGB, RGB];
  /** Camera move per unit of scene progress. pan values are fractions of cols / rows. */
  cam: { zoom: number; panX: number; panY: number };
  build: (w: World) => { layers: LayerSpec[]; emitters: Emitter[] };
}

export interface BuiltLayer {
  /** Interleaved [premultiplied luminance, alpha] bytes. */
  data: Uint8Array;
  bw: number;
  bh: number;
  depth: number;
  hue: HueSlot;
  drift: number;
  wrap: boolean;
}

export interface BuiltScene {
  def: SceneDef;
  world: World;
  layers: BuiltLayer[];
  emitters: Emitter[];
}

/* ───────────────────────── math ───────────────────────── */

export const clamp = (v: number, a = 0, b = 1) => (v < a ? a : v > b ? b : v);
export const lerp = (a: number, b: number, t: number) => a + (b - a) * t;

export function smoothstep(e0: number, e1: number, x: number): number {
  if (e0 === e1) return x < e0 ? 0 : 1;
  const t = clamp((x - e0) / (e1 - e0));
  return t * t * (3 - 2 * t);
}

export function mulberry32(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Seeded 2-D value noise with optional horizontal period (for tileable fog). */
export function makeNoise(seed: number) {
  const rnd = mulberry32(seed * 7919 + 13);
  const N = 256;
  const val = new Float32Array(N);
  const perm = new Uint8Array(N * 2);
  for (let i = 0; i < N; i++) val[i] = rnd();
  const p = Array.from({ length: N }, (_, i) => i);
  for (let i = N - 1; i > 0; i--) {
    const j = Math.floor(rnd() * (i + 1));
    [p[i], p[j]] = [p[j], p[i]];
  }
  for (let i = 0; i < N * 2; i++) perm[i] = p[i & 255];

  const lat = (xi: number, yi: number) =>
    val[perm[(xi & 255) + perm[yi & 255]]];

  function n2(x: number, y: number, period = 0): number {
    const xf = Math.floor(x);
    const yf = Math.floor(y);
    const fx = x - xf;
    const fy = y - yf;
    const u = fx * fx * (3 - 2 * fx);
    const v = fy * fy * (3 - 2 * fy);
    let x0 = xf;
    let x1 = xf + 1;
    if (period > 0) {
      x0 = ((x0 % period) + period) % period;
      x1 = ((x1 % period) + period) % period;
    }
    const a = lat(x0, yf);
    const b = lat(x1, yf);
    const c = lat(x0, yf + 1);
    const d = lat(x1, yf + 1);
    return lerp(lerp(a, b, u), lerp(c, d, u), v);
  }

  function fbm(x: number, y: number, oct = 4, period = 0): number {
    let sum = 0;
    let amp = 0.5;
    let f = 1;
    let norm = 0;
    for (let o = 0; o < oct; o++) {
      sum += amp * n2(x * f, y * f, period > 0 ? period * f : 0);
      norm += amp;
      amp *= 0.5;
      f *= 2;
    }
    return sum / norm;
  }

  return { n2, fbm };
}
