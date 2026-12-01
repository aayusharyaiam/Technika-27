/**
 * AsciiEngine – turns layered "scene buffers" into a living ASCII painting.
 *
 * Why this is cheap enough for laptops + phones:
 *  • Scenes are painted ONCE into tiny luminance buffers (≈2 px per character cell).
 *    Nothing is decoded or streamed while scrolling – the old 234-frame sequence is gone.
 *  • Per frame we only bilinear-sample a handful of small typed arrays (parallax + zoom),
 *    add a few dynamic emitters (candles, wisps, snitch…) and quantise to glyph levels.
 *  • Drawing is batched: ONE fillText per (colour bucket × row), not one per character.
 *  • Idle frames are throttled, hidden tabs stop, and the grid coarsens by itself if a
 *    device can't keep up (quality ladder).
 */

import { SCENES, buildScene } from "./scenes";
import {
  clamp,
  lerp,
  makeNoise,
  mulberry32,
  smoothstep,
  type BuiltLayer,
  type BuiltScene,
  type Emitter,
  type Grid,
  type RGB,
  type SceneDef,
} from "./types";

export const SCENE_COUNT = SCENES.length;
export const SCENE_NAMES = SCENES.map((s) => s.name);

const FONT =
  '"JetBrains Mono", ui-monospace, SFMono-Regular, Menlo, Consolas, "Liberation Mono", "DejaVu Sans Mono", monospace';
const FONT_WEIGHT = 600;
const LEVELS = 22;
const HUES = 5; // 4 scene colours + site accent
const TIERS = 3;
const NB = HUES * TIERS;
const TIER_MULT = [0.5, 0.78, 1];
const DEFAULT_ACCENT: RGB = [240, 190, 104];
const OVERSAMPLE = 2;
const MAX_RIPPLES = 4;
const MAX_GLOWS = 22;

const LEVEL_LUT = new Uint8Array(1024);
const TIER_LUT = new Uint8Array(1024);
for (let i = 0; i < 1024; i++) {
  const v = i / 1023;
  LEVEL_LUT[i] =
    v < 0.03
      ? 0
      : 1 + Math.floor(Math.pow((v - 0.03) / 0.97, 0.68) * (LEVELS - 1.0001));
  TIER_LUT[i] = v < 0.2 ? 0 : v < 0.46 ? 1 : 2;
}

export interface EngineOptions {
  mobile: boolean;
  reducedMotion: boolean;
  accent?: RGB;
  onReady?: () => void;
}

interface Ripple {
  x: number;
  y: number;
  t0: number;
}

interface Cam {
  zoom: number;
  ox: number;
  oy: number;
}

const idle = (fn: () => void) => {
  const w = globalThis as unknown as {
    requestIdleCallback?: (cb: () => void, o?: { timeout: number }) => number;
  };
  if (typeof w.requestIdleCallback === "function")
    w.requestIdleCallback(fn, { timeout: 900 });
  else setTimeout(fn, 60);
};

export class AsciiEngine {
  private canvas: HTMLCanvasElement;
  private ctx: CanvasRenderingContext2D;
  private opts: EngineOptions;
  private grid!: Grid;
  private cssW = 0;
  private cssH = 0;
  private dpr = 1;
  private quality = 0;

  /* glyphs */
  private ramp = new Uint16Array(LEVELS);
  private rampFont = "";

  /* per-cell buffers */
  private lumA = new Float32Array(0);
  private lumB = new Float32Array(0);
  private hueA = new Uint8Array(0);
  private hueB = new Uint8Array(0);
  private buckets = new Uint16Array(0);
  private rowMin = new Int16Array(0);
  private rowMax = new Int16Array(0);
  private dissolve = new Float32Array(0);
  private grain = new Float32Array(0);
  private vig = new Float32Array(0);

  /* scenes */
  private scenes: (BuiltScene | null)[] = SCENES.map(() => null);
  private mids: number[] = [];
  private tws: number[] = [];

  /* state */
  private p = 0;
  private lastP = 0;
  private vel = 0;
  private tpx = 0;
  private tpy = 0;
  private px = 0;
  private py = 0;
  private mouseX = -1;
  private mouseY = -1;
  private spot = 0;
  private spotTarget = 0;
  private ripples: Ripple[] = [];
  private accent: RGB;
  private colors: string[] = new Array(NB).fill("#fff");
  private glows: { x: number; y: number; r: number; hue: number; a: number }[] =
    [];
  private camA: Cam = { zoom: 1, ox: 0, oy: 0 };
  private camE: Cam = { zoom: 1, ox: 0, oy: 0 };

  /* loop */
  private raf = 0;
  private running = false;
  private active = true;
  private lastNow = 0;
  private lastRender = 0;
  private activeUntil = 0;
  private introStart = -1;
  private grainOffset = 0;
  private grainStamp = 0;
  private frames = 0;
  private msEma = 0;
  private readyFired = false;
  private dirty = true;
  private warmPending = false;
  private buildMs = 0;
  private disposed = false;

  constructor(canvas: HTMLCanvasElement, opts: EngineOptions) {
    this.canvas = canvas;
    const ctx = canvas.getContext("2d", { alpha: true });
    if (!ctx) throw new Error("2D canvas unavailable");
    this.ctx = ctx;
    this.opts = opts;
    this.accent = opts.accent ?? DEFAULT_ACCENT;
    this.computeTimeline();
  }

  /* ───────────────────────── public API ───────────────────────── */

  setProgress(p: number) {
    const np = clamp(p);
    if (np !== this.p) {
      this.p = np;
      this.poke();
    }
  }

  setPointer(nx: number, ny: number, clientX: number, clientY: number) {
    this.tpx = clamp(nx, -1, 1);
    this.tpy = clamp(ny, -1, 1);
    this.mouseX = clientX;
    this.mouseY = clientY;
    this.spotTarget = 1;
    this.poke();
  }

  /** Gyroscope tilt (phones): moves the parallax without lighting a cursor spot. */
  setTilt(nx: number, ny: number) {
    this.tpx = clamp(nx, -1, 1);
    this.tpy = clamp(ny, -1, 1);
    this.poke();
  }

  pointerLeave() {
    this.spotTarget = 0;
    this.tpx = 0;
    this.tpy = 0;
    this.poke();
  }

  /** Click / tap: a ring of light travels through the characters. */
  burst(clientX: number, clientY: number) {
    if (this.opts.reducedMotion) return;
    if (this.ripples.length >= MAX_RIPPLES) this.ripples.shift();
    this.ripples.push({ x: clientX, y: clientY, t0: performance.now() });
    this.poke();
  }

  setAccent(rgb: RGB) {
    this.accent = rgb;
    this.poke();
  }

  setReducedMotion(v: boolean) {
    this.opts.reducedMotion = v;
    this.poke();
  }

  /** Pause / resume (e.g. when the canvas is scrolled out of use). */
  setActive(v: boolean) {
    if (v === this.active) return;
    this.active = v;
    if (v) this.poke();
  }

  resize(cssW: number, cssH: number, dpr: number) {
    cssW = Math.max(1, Math.round(cssW));
    cssH = Math.max(1, Math.round(cssH));
    if (
      cssW === this.cssW &&
      cssH === this.cssH &&
      dpr === this.dpr &&
      this.grid
    )
      return;
    this.cssW = cssW;
    this.cssH = cssH;
    this.dpr = dpr;
    this.regrid();
  }

  start() {
    if (this.running) return;
    this.running = true;
    this.poke();
  }

  stop() {
    this.running = false;
    if (this.raf) cancelAnimationFrame(this.raf);
    this.raf = 0;
  }

  dispose() {
    this.disposed = true;
    this.stop();
    this.scenes = SCENES.map(() => null);
  }

  /** One synchronous frame – used by start() and by test harnesses. */
  renderFrame(now: number) {
    this.render(now);
  }

  /* ───────────────────────── setup ───────────────────────── */

  private computeTimeline() {
    const n = SCENES.length;
    this.mids = [];
    this.tws = [];
    for (let i = 0; i < n - 1; i++) {
      const gap = SCENES[i + 1].at - SCENES[i].at;
      this.mids.push(SCENES[i].at + gap / 2);
      this.tws.push(Math.min(0.07, gap * 0.42));
    }
  }

  private regrid() {
    const { cssW, cssH, dpr } = this;
    const mobile = this.opts.mobile;
    const q = [1, 1.24, 1.55][this.quality];
    let fs = mobile
      ? clamp(Math.round(cssW / 52), 7, 9)
      : clamp(Math.round(cssW / 150), 8, 11);
    fs = Math.max(7, Math.round(fs * q));

    const canvas = this.canvas;
    canvas.width = Math.round(cssW * dpr);
    canvas.height = Math.round(cssH * dpr);
    canvas.style.width = `${cssW}px`;
    canvas.style.height = `${cssH}px`;
    const ctx = this.ctx;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.font = `${FONT_WEIGHT} ${fs}px ${FONT}`;
    ctx.textBaseline = "alphabetic";
    ctx.textAlign = "left";
    (ctx as unknown as { fontKerning: string }).fontKerning = "none";

    const cw = ctx.measureText("M".repeat(64)).width / 64;
    const ch = Math.round(fs * 1.08);
    const cols = Math.ceil(cssW / cw);
    const rows = Math.ceil(cssH / ch);
    this.grid = {
      cols,
      rows,
      cw,
      ch,
      fs,
      padC: Math.ceil(cols * 0.14),
      padR: Math.ceil(rows * 0.14),
      os: OVERSAMPLE,
    };

    const cells = cols * rows;
    this.lumA = new Float32Array(cells);
    this.lumB = new Float32Array(cells);
    this.hueA = new Uint8Array(cells);
    this.hueB = new Uint8Array(cells);
    this.buckets = new Uint16Array(NB * cells);
    this.rowMin = new Int16Array(NB * rows);
    this.rowMax = new Int16Array(NB * rows);
    this.buildFields();
    this.buildRamp();

    // Buffers depend on the grid – drop and rebuild lazily.
    this.scenes = SCENES.map(() => null);
    this.dirty = true;
    this.poke();
  }

  /** Per-cell static fields: dissolve order, film grain, vignette. */
  private buildFields() {
    const { cols, rows } = this.grid;
    const cells = cols * rows;
    this.dissolve = new Float32Array(cells);
    this.grain = new Float32Array(cells);
    this.vig = new Float32Array(cells);
    const nz = makeNoise(77);
    const rnd = mulberry32(4242);
    let lo = 1;
    let hi = 0;
    for (let y = 0; y < rows; y++) {
      for (let x = 0; x < cols; x++) {
        const i = y * cols + x;
        const f = nz.fbm(x * 0.05, y * 0.085, 4);
        const d = 0.62 * f + 0.2 * rnd() + 0.18 * (y / rows);
        this.dissolve[i] = d;
        if (d < lo) lo = d;
        if (d > hi) hi = d;
        this.grain[i] = rnd();
        const nx = (x + 0.5) / cols - 0.5;
        const ny = (y + 0.5) / rows - 0.5;
        const r = Math.sqrt(nx * nx * 1.15 + ny * ny * 1.6);
        const v = 1 - smoothstep(0.34, 0.78, r) * 0.7;
        const top = smoothstep(0, 0.1, (y + 0.5) / rows) * 0.35 + 0.65;
        this.vig[i] = v * top;
      }
    }
    const span = Math.max(1e-6, hi - lo);
    for (let i = 0; i < cells; i++)
      this.dissolve[i] = (this.dissolve[i] - lo) / span;
  }

  /** Order printable glyphs by real ink coverage in the font we'll actually draw with. */
  private buildRamp() {
    const font = `${FONT_WEIGHT} 20px ${FONT}`;
    if (font === this.rampFont) return;
    this.rampFont = font;
    const c = document.createElement("canvas");
    c.width = 28;
    c.height = 28;
    const g = c.getContext("2d", { willReadFrequently: true });
    const chars =
      "`.'-,:;~_^\"!|/\\()<>[]{}+=*?irvnxzcuoeaswtlI1Jjfy7LTYFXVAKZ2345690QOCGUDPBRHEMNW&$%#@8";
    const cov: { ch: string; v: number }[] = [];
    if (g) {
      g.font = font;
      g.textBaseline = "top";
      g.fillStyle = "#fff";
      for (const ch of chars) {
        g.clearRect(0, 0, 28, 28);
        g.fillText(ch, 4, 2);
        const d = g.getImageData(0, 0, 28, 28).data;
        let s = 0;
        for (let i = 3; i < d.length; i += 4) s += d[i];
        cov.push({ ch, v: s });
      }
    }
    this.ramp[0] = 32;
    if (!cov.length) {
      const fallback = " .:-=+*#%@";
      for (let k = 1; k < LEVELS; k++)
        this.ramp[k] = fallback.charCodeAt(
          Math.min(
            fallback.length - 1,
            Math.round((k / (LEVELS - 1)) * (fallback.length - 1)),
          ),
        );
      return;
    }
    const max = Math.max(...cov.map((x) => x.v));
    const used = new Set<string>();
    for (let k = 1; k < LEVELS; k++) {
      const target = (k / (LEVELS - 1)) * max * 0.96;
      let best = cov[0];
      let bd = Infinity;
      for (const cand of cov) {
        if (used.has(cand.ch)) continue;
        const d = Math.abs(cand.v - target);
        if (d < bd) {
          bd = d;
          best = cand;
        }
      }
      used.add(best.ch);
      this.ramp[k] = best.ch.charCodeAt(0);
    }
  }

  private getScene(i: number): BuiltScene {
    let sc = this.scenes[i];
    if (!sc) {
      const t0 = performance.now();
      sc = buildScene(SCENES[i], this.grid, this.opts.mobile);
      this.scenes[i] = sc;
      this.buildMs += performance.now() - t0;
    }
    return sc;
  }

  /** Paint the remaining scenes one at a time while the browser is idle. */
  private warm() {
    if (this.warmPending || this.disposed || !this.grid) return;
    const next = this.scenes.findIndex((sc) => !sc);
    if (next < 0) return;
    const grid = this.grid;
    this.warmPending = true;
    idle(() => {
      this.warmPending = false;
      if (this.disposed || grid !== this.grid) return; // grid changed meanwhile
      if (!this.scenes[next]) this.getScene(next);
      this.warm();
    });
  }

  /* ───────────────────────── loop ───────────────────────── */

  private poke() {
    this.dirty = true;
    this.activeUntil = performance.now() + 700;
    this.kick();
  }

  private kick() {
    if (!this.running || !this.active || this.raf) return;
    this.raf = requestAnimationFrame(this.loop);
  }

  private loop = (now: number) => {
    this.raf = 0;
    if (!this.running || !this.active) return;

    const reduced = this.opts.reducedMotion;
    const hot =
      now < this.activeUntil || this.ripples.length > 0 || this.intro();
    const gap = hot
      ? this.opts.mobile
        ? 22
        : 0
      : 1000 / (this.opts.mobile ? 18 : 24);

    if (now - this.lastRender >= gap - 1) {
      if (!reduced || this.dirty || this.intro()) {
        this.lastRender = now;
        this.dirty = false;
        this.buildMs = 0;
        const t0 = performance.now();
        this.render(now);
        // frames that had to paint a scene say nothing about steady-state cost
        if (this.buildMs === 0) this.trackPerf(performance.now() - t0);
      }
    }
    // Reduced motion: only keep looping while something is actually animating.
    // (guard: regrid() inside render may already have queued the next frame)
    if ((!reduced || hot) && !this.raf)
      this.raf = requestAnimationFrame(this.loop);
  };

  private intro(): boolean {
    return this.introStart >= 0 && performance.now() - this.introStart < 2600;
  }

  /** If frames are consistently slow, coarsen the grid (two steps max). */
  private trackPerf(ms: number) {
    this.frames++;
    ms = Math.min(ms, 40);
    this.msEma = this.msEma ? this.msEma * 0.92 + ms * 0.08 : ms;
    if (this.frames < 80 || this.quality >= 2) return;
    const budget = this.opts.mobile ? 11 : 13;
    if (this.msEma > budget) {
      this.quality++;
      this.frames = 0;
      this.msEma = 0;
      this.regrid();
    }
  }

  /* ───────────────────────── frame ───────────────────────── */

  private locate(p: number): { a: number; b: number; m: number } {
    const n = SCENES.length;
    for (let i = 0; i < n - 1; i++) {
      const mid = this.mids[i];
      const tw = this.tws[i];
      if (p < mid - tw) return { a: i, b: i, m: 0 };
      if (p <= mid + tw)
        return { a: i, b: i + 1, m: smoothstep(mid - tw, mid + tw, p) };
    }
    return { a: n - 1, b: n - 1, m: 0 };
  }

  private sceneS(i: number, p: number): number {
    const start = i === 0 ? 0 : this.mids[i - 1];
    const end = i === SCENES.length - 1 ? 1 : this.mids[i];
    return (p - start) / Math.max(1e-6, end - start);
  }

  private camInto(out: Cam, def: SceneDef, depth: number, s: number) {
    const { cols, rows } = this.grid;
    const k = 0.15 + 0.85 * depth;
    out.zoom = Math.max(0.95, 1.05 + def.cam.zoom * k * s);
    const par = depth - 0.3;
    out.ox = -this.px * cols * 0.03 * par + def.cam.panX * k * s * cols;
    out.oy = -this.py * rows * 0.022 * par + def.cam.panY * k * s * rows;
  }

  private render(now: number) {
    const g = this.grid;
    if (!g) return;
    const { cols, rows, cw, ch } = g;
    const cells = cols * rows;
    const animate = !this.opts.reducedMotion;
    const t = animate ? now / 1000 : 0;
    const dt = clamp((now - this.lastNow) / 1000, 0.001, 0.1);
    this.lastNow = now;
    if (this.introStart < 0) this.introStart = performance.now();

    /* input smoothing */
    const kp = 1 - Math.exp(-dt * 4.2);
    const driftX = animate
      ? Math.sin(t * 0.11) * 0.3 + Math.sin(t * 0.047 + 1.3) * 0.16
      : 0;
    const driftY = animate ? Math.cos(t * 0.083) * 0.2 : 0;
    const tx = this.opts.reducedMotion ? 0 : this.tpx + driftX;
    const ty = this.opts.reducedMotion ? 0 : this.tpy + driftY;
    this.px += (tx - this.px) * kp;
    this.py += (ty - this.py) * kp;
    this.spot += (this.spotTarget - this.spot) * (1 - Math.exp(-dt * 5));
    const dv = Math.abs(this.p - this.lastP) / dt;
    this.lastP = this.p;
    this.vel += (clamp(dv * 14) - this.vel) * (1 - Math.exp(-dt * 6));

    /* which scenes */
    const { a, b, m } = this.locate(this.p);
    const scA = this.getScene(a);
    const transitioning = b !== a && m > 0.0005;
    const scB = transitioning ? this.getScene(b) : null;

    this.glows.length = 0;
    this.composite(scA, this.sceneS(a, this.p), t, this.lumA, this.hueA, 1 - m);
    if (scB)
      this.composite(scB, this.sceneS(b, this.p), t, this.lumB, this.hueB, m);

    /* palette (blended during a transition) */
    const palA = scA.def.palette;
    const palB = (scB ?? scA).def.palette;
    const pm = scB ? m : 0;
    this.updateColors(palA, palB, pm);

    /* grain refresh ~11 Hz */
    if (animate && now - this.grainStamp > 90) {
      this.grainStamp = now;
      this.grainOffset = (Math.random() * cells) | 0;
    }
    const grainAmp = 0.035 + this.vel * 0.09;

    /* intro bloom */
    const introT = clamp((performance.now() - this.introStart) / 2300);
    const band = 0.2;
    const introTT = introT * (1 + 2 * band) - band;
    const dissolveTT = m * (1 + 2 * band) - band;

    /* ripples */
    const ripples = this.ripples;
    for (let i = ripples.length - 1; i >= 0; i--)
      if (now - ripples[i].t0 > 1900) ripples.splice(i, 1);
    const spotR = this.opts.mobile ? 9 : 13;
    const mcx = this.mouseX / cw;
    const mcy = this.mouseY / ch;
    const aspect = ch / cw;

    /* final per-cell pass → buckets */
    const buckets = this.buckets;
    buckets.fill(32);
    this.rowMin.fill(32767);
    this.rowMax.fill(-1);
    const ramp = this.ramp;
    const dis = this.dissolve;
    const grainArr = this.grain;
    const vig = this.vig;
    const hueA = this.hueA;
    const hueB = this.hueB;
    const lumA = this.lumA;
    const lumB = this.lumB;
    const rowMin = this.rowMin;
    const rowMax = this.rowMax;
    const spotOn = this.spot > 0.01 && !this.opts.reducedMotion;

    for (let cy = 0; cy < rows; cy++) {
      for (let cx = 0; cx < cols; cx++) {
        const i = cy * cols + cx;
        let L = lumA[i];
        let H = hueA[i];
        let jitter = 0;

        if (scB) {
          const mc = smoothstep(dis[i] - band, dis[i] + band, dissolveTT);
          L = L * (1 - mc) + lumB[i] * mc;
          if (mc > 0.5) H = hueB[i];
          const edge = 1 - Math.abs(2 * mc - 1);
          jitter = edge * 0.12;
        }

        // film grain – paints the "dither" look and keeps it alive
        const gi = i + this.grainOffset;
        const gn = grainArr[gi >= cells ? gi - cells : gi] - 0.5;
        L += gn * (grainAmp + jitter) * (0.35 + L);

        // cursor "lumos"
        if (spotOn) {
          const dx = cx + 0.5 - mcx;
          const dy = (cy + 0.5 - mcy) * aspect;
          const d2 = dx * dx + dy * dy;
          const r2 = spotR * spotR;
          if (d2 < r2) {
            const f = 1 - d2 / r2;
            const add = f * f * 0.34 * this.spot;
            L += add;
            if (add > 0.16 && L > 0.2) H = 4;
          }
        }

        // click ripples
        for (let r = 0; r < ripples.length; r++) {
          const rp = ripples[r];
          const age = (now - rp.t0) / 1000;
          const rad = age * 34;
          const dx = cx + 0.5 - rp.x / cw;
          const dy = (cy + 0.5 - rp.y / ch) * aspect;
          const d = Math.sqrt(dx * dx + dy * dy);
          const w = (d - rad) / 2.4;
          if (w > -3 && w < 3) {
            const amp = Math.exp(-w * w) * Math.max(0, 1 - age / 1.9) * 0.62;
            L += amp;
            if (amp > 0.2) H = 4;
          }
        }

        // opening bloom + vignette
        if (introT < 1) L *= smoothstep(dis[i] - band, dis[i] + band, introTT);
        L *= vig[i];

        if (L <= 0.02) continue;
        const vi = L > 1 ? 1023 : (L * 1023) | 0;
        const lv = LEVEL_LUT[vi];
        if (lv === 0) continue;
        const bi = H * TIERS + TIER_LUT[vi];
        buckets[bi * cells + i] = ramp[lv];
        const rIdx = bi * rows + cy;
        if (cx < rowMin[rIdx]) rowMin[rIdx] = cx;
        if (cx > rowMax[rIdx]) rowMax[rIdx] = cx;
      }
    }

    /* draw */
    const ctx = this.ctx;
    ctx.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
    ctx.clearRect(0, 0, this.cssW, this.cssH);
    ctx.globalCompositeOperation = "source-over";
    ctx.font = `${FONT_WEIGHT} ${g.fs}px ${FONT}`;
    ctx.textBaseline = "alphabetic";
    const baseline = Math.round(ch * 0.82);

    // soft light first, glyphs on top
    if (this.glows.length) {
      ctx.globalCompositeOperation = "lighter";
      for (let k = 0; k < this.glows.length; k++) {
        const gl = this.glows[k];
        const c = this.slotColor(gl.hue, palA, palB, pm);
        const grd = ctx.createRadialGradient(gl.x, gl.y, 0, gl.x, gl.y, gl.r);
        grd.addColorStop(
          0,
          `rgba(${c[0]},${c[1]},${c[2]},${(gl.a * 0.3).toFixed(3)})`,
        );
        grd.addColorStop(
          0.45,
          `rgba(${c[0]},${c[1]},${c[2]},${(gl.a * 0.09).toFixed(3)})`,
        );
        grd.addColorStop(1, `rgba(${c[0]},${c[1]},${c[2]},0)`);
        ctx.fillStyle = grd;
        ctx.fillRect(gl.x - gl.r, gl.y - gl.r, gl.r * 2, gl.r * 2);
      }
      ctx.globalCompositeOperation = "source-over";
    }

    for (let bi = 0; bi < NB; bi++) {
      let styled = false;
      const base = bi * cells;
      for (let cy = 0; cy < rows; cy++) {
        const rIdx = bi * rows + cy;
        const lo = rowMin[rIdx];
        const hi = rowMax[rIdx];
        if (hi < lo) continue;
        if (!styled) {
          ctx.fillStyle = this.colors[bi];
          styled = true;
        }
        const start = base + cy * cols + lo;
        const seg = buckets.subarray(start, start + (hi - lo + 1));
        ctx.fillText(
          String.fromCharCode.apply(null, seg as unknown as number[]),
          lo * cw,
          cy * ch + baseline,
        );
      }
    }

    if (!this.readyFired) {
      this.readyFired = true;
      this.opts.onReady?.();
    }
    if (!this.warmPending) this.warm();
  }

  /* ───────────────────────── compositing ───────────────────────── */

  private composite(
    sc: BuiltScene,
    s: number,
    t: number,
    L: Float32Array,
    H: Uint8Array,
    weight: number,
  ) {
    L.fill(0);
    H.fill(0);
    for (let k = 0; k < sc.layers.length; k++) {
      const layer = sc.layers[k];
      this.camInto(this.camA, sc.def, layer.depth, s);
      this.sampleLayer(layer, this.camA, t, L, H);
    }
    this.applyEmitters(sc, s, t, weight, L, H);
  }

  private sampleLayer(
    layer: BuiltLayer,
    cam: Cam,
    t: number,
    L: Float32Array,
    H: Uint8Array,
  ) {
    const { cols, rows, os } = this.grid;
    const { data, bw, bh, wrap, hue } = layer;
    const zoom = cam.zoom;
    const step = os / zoom;
    const bx0 =
      bw / 2 +
      ((0.5 - cols / 2 - cam.ox) / zoom) * os -
      0.5 +
      (layer.drift ? layer.drift * t * os : 0);
    const maxX = bw - 1.001;
    const maxY = bh - 1.001;
    const inv = 1 / 255;
    let i = 0;
    for (let cy = 0; cy < rows; cy++) {
      let by = bh / 2 + ((cy + 0.5 - rows / 2 - cam.oy) / zoom) * os - 0.5;
      if (by < 0) by = 0;
      else if (by > maxY) by = maxY;
      const iy = by | 0;
      const fy = by - iy;
      const row0 = iy * bw;
      const row1 = row0 + bw;
      let bx = bx0;
      for (let cx = 0; cx < cols; cx++, i++, bx += step) {
        let x = bx;
        let ix: number;
        let ix1: number;
        if (wrap) {
          x -= Math.floor(x / bw) * bw;
          ix = x | 0;
          ix1 = ix + 1 === bw ? 0 : ix + 1;
        } else {
          if (x < 0) x = 0;
          else if (x > maxX) x = maxX;
          ix = x | 0;
          ix1 = ix + 1;
        }
        const fx = x - ix;
        const a00 = (row0 + ix) << 1;
        const a10 = (row0 + ix1) << 1;
        const a01 = (row1 + ix) << 1;
        const a11 = (row1 + ix1) << 1;
        const w11 = fx * fy;
        const w10 = fx - w11;
        const w01 = fy - w11;
        const w00 = 1 - fx - fy + w11;
        const a =
          (data[a00 + 1] * w00 +
            data[a10 + 1] * w10 +
            data[a01 + 1] * w01 +
            data[a11 + 1] * w11) *
          inv;
        if (a < 0.004) continue;
        const pm =
          (data[a00] * w00 +
            data[a10] * w10 +
            data[a01] * w01 +
            data[a11] * w11) *
          inv;
        L[i] = L[i] * (1 - a) + pm;
        if (a > 0.42) H[i] = hue;
      }
    }
  }

  private applyEmitters(
    sc: BuiltScene,
    s: number,
    t: number,
    weight: number,
    L: Float32Array,
    H: Uint8Array,
  ) {
    const { cols, rows, cw, ch } = this.grid;
    const aspect = ch / cw;
    const w = sc.world;
    const cam = this.camE;
    const list: Emitter[] = sc.emitters;
    for (let k = 0; k < list.length; k++) {
      const e = list[k];
      if (e.tick) e.tick(e, t, w);
      if (e.lum <= 0.01) continue;
      this.camInto(cam, sc.def, e.depth, s);
      const sx = cols / 2 + cam.ox + ((e.x - w.W / 2) / cw) * cam.zoom;
      const sy = rows / 2 + cam.oy + ((e.y - w.H / 2) / ch) * cam.zoom;
      const r = Math.max(0.6, e.r * (0.7 + 0.3 * cam.zoom));
      const ry = r / aspect;
      if (sx < -r || sx > cols + r || sy < -ry || sy > rows + ry) continue;
      const x0 = Math.max(0, Math.floor(sx - r));
      const x1 = Math.min(cols - 1, Math.ceil(sx + r));
      const y0 = Math.max(0, Math.floor(sy - ry));
      const y1 = Math.min(rows - 1, Math.ceil(sy + ry));
      const r2 = r * r;
      for (let y = y0; y <= y1; y++) {
        const dy = (y + 0.5 - sy) * aspect;
        for (let x = x0; x <= x1; x++) {
          const dx = x + 0.5 - sx;
          const d2 = dx * dx + dy * dy;
          if (d2 >= r2) continue;
          let f = 1 - d2 / r2;
          f *= f;
          const v = e.lum * f * weight;
          const i = y * cols + x;
          L[i] += v;
          if (v > 0.2) H[i] = e.hue;
        }
      }
      if (e.glow > 0 && this.glows.length < MAX_GLOWS && weight > 0.02) {
        this.glows.push({
          x: sx * cw,
          y: sy * ch,
          r: e.glow * cam.zoom,
          hue: e.hue,
          a: clamp(e.lum * weight, 0, 1.2),
        });
      }
    }
  }

  /* ───────────────────────── colour ───────────────────────── */

  private slotColor(
    slot: number,
    a: SceneDef["palette"],
    b: SceneDef["palette"],
    m: number,
  ): RGB {
    if (slot >= 4) return this.accent;
    const ca = a[slot];
    const cb = b[slot];
    return [
      Math.round(lerp(ca[0], cb[0], m)),
      Math.round(lerp(ca[1], cb[1], m)),
      Math.round(lerp(ca[2], cb[2], m)),
    ];
  }

  private updateColors(
    a: SceneDef["palette"],
    b: SceneDef["palette"],
    m: number,
  ) {
    for (let slot = 0; slot < HUES; slot++) {
      const c = this.slotColor(slot, a, b, m);
      for (let tier = 0; tier < TIERS; tier++) {
        const mult = TIER_MULT[tier];
        let r = c[0] * mult;
        let g = c[1] * mult;
        let bl = c[2] * mult;
        if (tier === 2) {
          r += (255 - r) * 0.16;
          g += (255 - g) * 0.16;
          bl += (255 - bl) * 0.16;
        }
        this.colors[slot * TIERS + tier] = `rgb(${r | 0},${g | 0},${bl | 0})`;
      }
    }
  }
}
