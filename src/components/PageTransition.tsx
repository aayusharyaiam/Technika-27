"use client";

/**
 * PageTransition: dotted-logo page transition for the Next.js App Router.
 *
 * On a link click the screen fades to your background colour while thousands of
 * tiny dots gather into the logo. The route changes behind it. The logo stays up
 * until the new page has really loaded (fonts, images, and anything you mark as
 * loading), then the dots rush past the camera and the new page is revealed.
 * Logo only, no text.
 *
 * The logo follows the active house (from HouseProvider): /images/gryffindor.png,
 * /images/slytherin.png, /images/ravenclaw.png, /images/hufflepuff.png. The
 * "default" house uses the hufflepuff logo.
 *
 * Usage (app/layout.tsx, inside HouseProvider):
 *   import PageTransition from "@/components/PageTransition";
 *   <PageTransition />
 *
 * Every internal <Link>/<a> click is picked up automatically. Opt a link out
 * with data-no-transition. For code-driven navigation use:
 *   transitionNavigate("/about")      (brickNavigate still works as an alias)
 *
 * Pages that fetch data can keep the logo up until it arrives:
 *   useHoldTransition(isLoading);
 */

import { useEffect, useLayoutEffect, useRef } from "react";
import { usePathname, useRouter } from "next/navigation";
import { useHouse } from "@/components/house-provider";

/* ───────────────────────────── public API ───────────────────────────── */

export interface PageTransitionProps {
  /**
   * Logo image per house, e.g. { gryffindor: "/images/gryffindor.png" }.
   * A house with no entry uses /images/<house>.png.
   */
  logos?: Partial<Record<string, string>>;
  /** Logo for the "default" house, and the one used if a house logo fails to load. */
  fallback?: string;
  /** Colour of the screen the dots gather on. Match your site background. */
  background?: string;
  /** Shortest time the logo stays up, in ms. Default 550. */
  minShow?: number;
  /** Longest the logo waits for the new page to finish loading, in ms. Default 4000. */
  maxWait?: number;
  /** Dot size in px. Default 1. */
  dotSize?: number;
}

const NAVIGATE_EVENT = "page-transition:navigate";
const DEFAULT_LOGO = "/images/hufflepuff.png";

/** Which logo a house gets. "default" (and any house without a file) uses the fallback. */
export function logoForHouse(
  house: string,
  logos: Partial<Record<string, string>> = {},
  fallback: string = DEFAULT_LOGO,
): string {
  if (!house || house === "default") return logos.default ?? fallback;
  return logos[house] ?? `/images/${house}.png`;
}

/** Programmatic navigation that plays the transition. */
export function transitionNavigate(href: string) {
  if (typeof window === "undefined") return;
  window.dispatchEvent(new CustomEvent(NAVIGATE_EVENT, { detail: { href } }));
}
/** Old name, so existing imports keep working. */
export const brickNavigate = transitionNavigate;

let holds = 0;

/** Keep the logo up until the returned function is called. */
export function holdTransition(): () => void {
  holds++;
  let done = false;
  return () => {
    if (done) return;
    done = true;
    holds = Math.max(0, holds - 1);
  };
}

/** Hook form: the logo stays up while `loading` is true. */
export function useHoldTransition(loading: boolean): void {
  useEffect(() => {
    if (!loading) return;
    return holdTransition();
  }, [loading]);
}

/* ───────────────────────────── constants ───────────────────────────── */

type Config = {
  background: string;
  minShow: number;
  maxWait: number;
  dotSize: number;
  fallback: string;
};

const TAU = Math.PI * 2;
const CAM = 3.2; // camera distance, in logo-heights
const THICKNESS = 0.05; // logo slab depth, so it has an edge when it sways
const LIFT = 0.15; // pulls every dot's colour toward white (brighter)
const PIXEL_RATIO = 1; // raise to 2 for razor-sharp dots on retina (costs more CPU)
const MAX_DOTS = 16000;
const ENTER = 220; // ms for the screen to fade to the background colour
const EXIT = 420; // ms for the dots to rush out and the page to be revealed
const SETTLE = 80; // ms to let the new route render before checking it
const CHECK_EVERY = 100; // ms between "is the page loaded?" checks

const clamp = (v: number, a: number, b: number) => Math.min(b, Math.max(a, v));
const easeOutCubic = (t: number) => 1 - Math.pow(1 - t, 3);
const smooth = (t: number) => {
  const v = clamp(t, 0, 1);
  return v * v * (3 - 2 * v);
};
const prefersReducedMotion = () =>
  typeof window !== "undefined" &&
  window.matchMedia("(prefers-reduced-motion: reduce)").matches;

/* ───────────────────────────── particle engine ───────────────────────────── */

interface ParticleSet {
  cap: number; // dots allocated
  n: number; // dots in use this run
  aspect: number;
  fillRatio: number;
  hx: Float32Array;
  hy: Float32Array;
  hz: Float32Array; // home (logo shape)
  x: Float32Array;
  y: Float32Array;
  z: Float32Array; // current
  vx: Float32Array;
  vy: Float32Array;
  vz: Float32Array; // velocity per frame
  rate: Float32Array; // how fast each dot closes in on its home, per frame
  delay: Float32Array; // start delay, in frames
  cr: Float32Array;
  cg: Float32Array;
  cb: Float32Array; // colour
}

interface Frame {
  u8: Uint8ClampedArray;
  u32: Uint32Array;
  imageData: ImageData;
}

// Sample `count` dots from the logo's solid pixels.
function extractPoints(
  imageData: ImageData,
  count: number,
): ParticleSet | null {
  const { data, width, height } = imageData;
  const solid: number[] = [];
  let minX = width,
    maxX = 0,
    minY = height,
    maxY = 0;

  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const i = (y * width + x) * 4;
      if (data[i + 3] < 128) continue;
      const r = data[i],
        g = data[i + 1],
        b = data[i + 2];
      if (Math.max(r, g, b) - Math.min(r, g, b) < 50) continue; // skip white / grey
      solid.push(y * width + x);
      if (x < minX) minX = x;
      if (x > maxX) maxX = x;
      if (y < minY) minY = y;
      if (y > maxY) maxY = y;
    }
  }
  if (!solid.length) return null;

  const bw = maxX - minX + 1;
  const bh = maxY - minY + 1;
  const cx = (minX + maxX + 1) / 2;
  const cy = (minY + maxY + 1) / 2;
  const f = (n: number) => new Float32Array(n);

  const P: ParticleSet = {
    cap: count,
    n: count,
    aspect: bw / bh,
    fillRatio: solid.length / (bw * bh),
    hx: f(count),
    hy: f(count),
    hz: f(count),
    x: f(count),
    y: f(count),
    z: f(count),
    vx: f(count),
    vy: f(count),
    vz: f(count),
    rate: f(count),
    delay: f(count),
    cr: f(count),
    cg: f(count),
    cb: f(count),
  };

  for (let i = 0; i < count; i++) {
    const idx = solid[(Math.random() * solid.length) | 0];
    const px = idx % width;
    const py = (idx / width) | 0;
    P.hx[i] = (px + Math.random() - cx) / bh; // logo height = 1 unit
    P.hy[i] = (py + Math.random() - cy) / bh;
    P.hz[i] = (Math.random() - 0.5) * THICKNESS;
    P.rate[i] = 0.2 + Math.random() * 0.25;
    const o = idx * 4;
    const jitter = 0.8 + Math.random() * 0.45;
    const cr = Math.min(255, data[o] * jitter);
    const cg = Math.min(255, data[o + 1] * jitter);
    const cb = Math.min(255, data[o + 2] * jitter);
    P.cr[i] = cr + (255 - cr) * LIFT;
    P.cg[i] = cg + (255 - cg) * LIFT;
    P.cb[i] = cb + (255 - cb) * LIFT;
  }
  return P;
}

// Fresh dust cloud for each transition. halfWu / halfHu = half the screen in logo units.
function scatter(
  P: ParticleSet,
  formed: boolean,
  halfWu: number,
  halfHu: number,
): void {
  for (let i = 0; i < P.n; i++) {
    P.vx[i] = P.vy[i] = P.vz[i] = 0;
    if (formed) {
      P.x[i] = P.hx[i];
      P.y[i] = P.hy[i];
      P.z[i] = P.hz[i];
      P.delay[i] = 0;
      continue;
    }
    const a = Math.random() * TAU;
    let rr = 0.45 * Math.sqrt(-2 * Math.log(1 - Math.random())); // soft Gaussian cloud
    if (rr > 0.95) rr = Math.random() * 0.95;
    const z = (Math.random() * 2 - 1) * 1.2;
    const persp = CAM / (CAM - z);
    P.x[i] = (Math.cos(a) * rr * halfWu) / persp;
    P.y[i] = (Math.sin(a) * rr * halfHu) / persp;
    P.z[i] = z;
    P.delay[i] = Math.random() * 8; // frames, so dots stream in instead of arriving as one block
  }
}

// Every dot eases toward its home spot, rotated by the idle sway.
function gatherStep(P: ParticleSet, dtn: number, ry: number, rx: number): void {
  const cy = Math.cos(ry),
    sy = Math.sin(ry);
  const cx = Math.cos(rx),
    sx = Math.sin(rx);
  const inv = 1 / Math.max(dtn, 0.001);

  for (let i = 0; i < P.n; i++) {
    if (P.delay[i] > 0) {
      P.delay[i] -= dtn;
      P.vx[i] = P.vy[i] = P.vz[i] = 0;
      continue;
    }
    const hx = P.hx[i],
      hy = P.hy[i],
      hz = P.hz[i];
    const x1 = hx * cy + hz * sy;
    const z1 = -hx * sy + hz * cy;
    const tx = x1;
    const ty = hy * cx - z1 * sx;
    const tz = hy * sx + z1 * cx;

    const f = 1 - Math.pow(1 - P.rate[i], dtn); // frame-rate independent
    const dx = (tx - P.x[i]) * f;
    const dy = (ty - P.y[i]) * f;
    const dz = (tz - P.z[i]) * f;
    P.x[i] += dx;
    P.y[i] += dy;
    P.z[i] += dz;
    P.vx[i] = dx * inv;
    P.vy[i] = dy * inv;
    P.vz[i] = dz * inv; // used for the brightness flare
  }
}

// Exit: every dot rushes outward and toward the camera.
function burstOut(P: ParticleSet): void {
  for (let i = 0; i < P.n; i++) {
    const x = P.x[i],
      y = P.y[i];
    const d = Math.hypot(x, y);
    const a = Math.random() * TAU;
    const nx = d > 0.02 ? x / d : Math.cos(a);
    const ny = d > 0.02 ? y / d : Math.sin(a);
    const s = 0.05 + Math.random() * 0.2;
    P.vx[i] = nx * s;
    P.vy[i] = ny * s;
    P.vz[i] = 0.04 + Math.random() * 0.2;
    P.delay[i] = 0;
  }
}

function flyStep(P: ParticleSet, dtn: number): void {
  const g = Math.pow(1.025, dtn); // slight acceleration = rush
  for (let i = 0; i < P.n; i++) {
    const vx = P.vx[i] * g,
      vy = P.vy[i] * g,
      vz = P.vz[i] * g;
    P.vx[i] = vx;
    P.vy[i] = vy;
    P.vz[i] = vz;
    P.x[i] += vx * dtn;
    P.y[i] += vy * dtn;
    P.z[i] += vz * dtn;
  }
}

// Splat every dot into the pixel buffer, additively. Overlaps glow.
function render(
  P: ParticleSet,
  frame: Frame,
  W: number,
  H: number,
  S: number,
  dot: number,
  weight: number,
): void {
  const { u8, u32 } = frame;
  u32.fill(0);
  const halfW = W * 0.5,
    halfH = H * 0.5,
    halfDot = dot * 0.5;

  for (let i = 0; i < P.n; i++) {
    const dz = CAM - P.z[i];
    if (dz < 0.4) continue; // passed the camera
    const persp = CAM / dz;
    const fx = halfW + P.x[i] * S * persp - halfDot;
    const fy = halfH + P.y[i] * S * persp - halfDot;
    if (fx < 0 || fy < 0 || fx > W - dot || fy > H - dot) continue;
    const px = fx | 0;
    const py = fy | 0;

    const vx = P.vx[i],
      vy = P.vy[i],
      vz = P.vz[i];
    const speed = Math.sqrt(vx * vx + vy * vy + vz * vz);
    let shade = 1.1 + (persp - 1) * 1.5; // nearer = brighter
    shade = shade < 0.6 ? 0.6 : shade > 1.3 ? 1.3 : shade;
    const k = shade * weight * (1 + Math.min(speed * 14, 1) * 0.7); // moving dots flare up
    const r = P.cr[i] * k,
      g = P.cg[i] * k,
      b = P.cb[i] * k;

    for (let yy = 0; yy < dot; yy++) {
      let o = ((py + yy) * W + px) * 4;
      for (let xx = 0; xx < dot; xx++) {
        u8[o] += r;
        u8[o + 1] += g;
        u8[o + 2] += b;
        o += 4;
      }
    }
  }
}

// Turns the additive glow into real alpha, so the dots sit on the background colour.
function resolveAlpha(frame: Frame): void {
  const { u8, u32 } = frame;
  for (let i = 0; i < u32.length; i++) {
    if (u32[i] === 0) continue;
    const o = i * 4;
    const r = u8[o],
      g = u8[o + 1],
      b = u8[o + 2];
    const m = r > g ? (r > b ? r : b) : g > b ? g : b;
    if (m === 0) continue;
    const s = 255 / m;
    u8[o] = r * s;
    u8[o + 1] = g * s;
    u8[o + 2] = b * s;
    u8[o + 3] = m;
  }
}

/* ───────────────────────────── DOM engine ───────────────────────────── */

// Is the page behind the logo ready to be seen?
function pageIsReady(): boolean {
  if (holds > 0) return false; // a page asked us to wait
  if (document.fonts && document.fonts.status === "loading") return false;
  if (document.querySelector('[aria-busy="true"]')) return false;
  const vh = window.innerHeight;
  const imgs = document.images;
  for (let i = 0; i < imgs.length; i++) {
    const img = imgs[i];
    if (!img.currentSrc && !img.getAttribute("src")) continue;
    if (img.complete) continue;
    if (img.loading === "lazy") {
      const r = img.getBoundingClientRect();
      if (r.bottom < 0 || r.top > vh * 1.5) continue; // lazy and far off-screen: not needed yet
    }
    return false;
  }
  return true;
}

interface Engine {
  setSrc(src: string): void;
  start(href: string): boolean;
  pathChanged(): void;
  isActive(): boolean;
  destroy(): void;
}

function createEngine(
  canvas: HTMLCanvasElement,
  cfg: { current: Config },
  push: (href: string) => void,
  initialSrc: string,
): Engine {
  const ctx = canvas.getContext("2d");
  if (!ctx) {
    return {
      setSrc() {},
      start: () => false,
      pathChanged() {},
      isActive: () => false,
      destroy() {},
    };
  }

  let destroyed = false;
  let P: ParticleSet | null = null;
  let frame: Frame | null = null;
  let phase: "idle" | "enter" | "hold" | "exit" = "idle";
  let W = 1,
    H = 1,
    S = 1,
    dot = 1,
    weight = 1;
  let startedAt = 0,
    phaseStart = 0,
    last = 0,
    raf = 0,
    clock = 0;
  let pushedAt = 0,
    readyAt = 0,
    lastCheck = 0;
  let href: string | null = null;
  let pushed = false,
    routeReady = false,
    loaded = false;
  const rot = { y: 0, x: 0 };

  /* ----- load a logo and turn it into dots (ahead of time) ----- */

  let wantedSrc = "";
  let nextP: ParticleSet | null = null; // a new logo that arrived while a transition was playing

  function load(src: string) {
    wantedSrc = src;
    const img = new Image();
    img.crossOrigin = "anonymous";
    img.onload = () => {
      if (destroyed || src !== wantedSrc) return; // a newer logo was requested meanwhile
      const isMobile = window.innerWidth < 768;
      const scale = Math.min(
        1,
        (isMobile ? 480 : 900) / Math.max(img.naturalWidth, img.naturalHeight),
      );
      const off = document.createElement("canvas");
      off.width = Math.max(1, Math.round(img.naturalWidth * scale));
      off.height = Math.max(1, Math.round(img.naturalHeight * scale));
      const octx = off.getContext("2d", { willReadFrequently: true });
      if (!octx) return;
      octx.drawImage(img, 0, 0, off.width, off.height);
      const built = extractPoints(
        octx.getImageData(0, 0, off.width, off.height),
        isMobile ? 2000 : MAX_DOTS,
      );
      if (!built) return;
      if (phase === "idle") P = built;
      else nextP = built; // swapped in when the current transition ends
    };
    img.onerror = () => {
      if (destroyed || src !== wantedSrc) return;
      const fb = cfg.current.fallback;
      if (src !== fb) {
        console.warn(`PageTransition: could not load "${src}", using "${fb}"`);
        load(fb);
      } else {
        console.warn(`PageTransition: could not load "${src}"`);
      }
    };
    img.src = src;
  }
  load(initialSrc);

  /* ----- scroll lock while the overlay is up ----- */

  const stopScroll = (e: Event) => {
    if (e.cancelable) e.preventDefault();
  };
  const lock = (on: boolean) => {
    if (on) {
      window.addEventListener("wheel", stopScroll, { passive: false });
      window.addEventListener("touchmove", stopScroll, { passive: false });
    } else {
      window.removeEventListener("wheel", stopScroll);
      window.removeEventListener("touchmove", stopScroll);
    }
  };

  /* ----- setup for a run ----- */

  function prepare(formed: boolean): boolean {
    if (!P) return false;
    canvas.style.display = "block";
    const r = canvas.getBoundingClientRect();
    W = Math.max(1, Math.round((r.width || window.innerWidth) * PIXEL_RATIO));
    H = Math.max(1, Math.round((r.height || window.innerHeight) * PIXEL_RATIO));
    canvas.width = W;
    canvas.height = H;
    const imageData = ctx!.createImageData(W, H);
    frame = {
      u8: imageData.data,
      u32: new Uint32Array(imageData.data.buffer),
      imageData,
    };

    const isMobile = window.innerWidth < 768;
    const dotCap = isMobile ? 2000 : MAX_DOTS;
    const minDots = isMobile ? 1000 : 3500;
    dot = Math.max(
      isMobile ? 1.5 : 1,
      Math.round(cfg.current.dotSize * PIXEL_RATIO),
    );
    S = Math.min((W * 0.5) / P.aspect, H * 0.36); // logo is about 36% of the screen height
    const logoPx = P.fillRatio * P.aspect * S * S;
    P.n = Math.min(
      P.cap,
      Math.round(clamp((0.22 * logoPx) / (dot * dot), minDots, dotCap)),
    );
    const coverage = (P.n * dot * dot) / Math.max(1, logoPx);
    weight = Math.min(1, Math.max(0.14, (isMobile ? 1.08 : 0.86) / coverage));

    scatter(P, formed, W / (2 * S), H / (2 * S));
    rot.y = rot.x = 0;
    clock = 0;
    lock(true);
    return true;
  }

  function drawFrame() {
    if (!P || !frame) return;
    render(P, frame, W, H, S, dot, weight);
    resolveAlpha(frame);
    ctx!.putImageData(frame.imageData, 0, 0);
  }

  function finish() {
    phase = "idle";
    cancelAnimationFrame(raf);
    raf = 0;
    ctx!.clearRect(0, 0, canvas.width, canvas.height);
    canvas.style.display = "none";
    canvas.style.opacity = "0";
    lock(false);
    href = null;
    if (nextP) {
      P = nextP;
      nextP = null;
    }
  }

  function startExit(ts: number) {
    phase = "exit";
    phaseStart = ts;
    if (P) burstOut(P);
  }

  /* ----- main loop ----- */

  function tick(ts: number) {
    raf = 0;
    if (phase === "idle" || !P) return;
    const dtn = clamp((ts - last) / 16.667, 0, 3); // 1 = one 60fps frame
    last = ts;
    clock += dtn;
    const el = ts - phaseStart;

    if (phase === "enter") {
      canvas.style.opacity = String(easeOutCubic(clamp(el / ENTER, 0, 1)));
      if (el >= ENTER) {
        phase = "hold";
        phaseStart = ts;
        if (href && !pushed) {
          pushed = true;
          pushedAt = ts;
          push(href); // the screen is opaque now, so the route can change behind it
        }
      }
    } else if (phase === "hold") {
      canvas.style.opacity = "1";
      const waited = ts - pushedAt;
      if (ts - lastCheck >= CHECK_EVERY) {
        lastCheck = ts;
        loaded = routeReady && ts >= readyAt + SETTLE && pageIsReady();
      }
      const shownLongEnough = ts - startedAt >= cfg.current.minShow;
      if (
        (routeReady && shownLongEnough && loaded) ||
        waited >= cfg.current.maxWait
      ) {
        startExit(ts);
      }
    } else {
      canvas.style.opacity = String(1 - smooth(el / EXIT));
      if (el >= EXIT) {
        finish();
        return;
      }
    }

    if (phase === "exit") {
      flyStep(P, dtn);
    } else {
      rot.y = Math.sin(clock * 0.05) * 0.14; // gentle sway while waiting
      rot.x = Math.sin(clock * 0.037) * 0.05;
      gatherStep(P, dtn, rot.y, rot.x);
    }
    drawFrame();
    raf = requestAnimationFrame(tick);
  }

  /* ----- public ----- */

  return {
    setSrc(src) {
      if (src !== wantedSrc) load(src);
    },
    start(h) {
      if (phase !== "idle" || !prepare(false)) return false;
      href = h;
      pushed = false;
      routeReady = false;
      loaded = false;
      phase = "enter";
      phaseStart = startedAt = last = performance.now();
      canvas.style.opacity = "0";
      drawFrame();
      raf = requestAnimationFrame(tick);
      return true;
    },
    /** The route changed: our own push landed, or something else navigated (back button, router.push). */
    pathChanged() {
      const now = performance.now();
      if (phase === "hold" && pushed) {
        routeReady = true;
        readyAt = now;
      } else if (phase === "idle" && !prefersReducedMotion() && prepare(true)) {
        // navigation we didn't start: cover the screen at once, then wait for the page and reveal it
        href = null;
        pushed = true;
        pushedAt = readyAt = lastCheck = now;
        routeReady = true;
        loaded = false;
        startedAt = now - cfg.current.minShow + 250; // show the logo for about 250ms
        phase = "hold";
        phaseStart = last = now;
        canvas.style.opacity = "1";
        drawFrame();
        raf = requestAnimationFrame(tick);
      }
    },
    isActive: () => phase !== "idle",
    destroy() {
      destroyed = true;
      cancelAnimationFrame(raf);
      lock(false);
      phase = "idle";
      canvas.style.display = "none";
    },
  };
}

/* ───────────────────────────── component ───────────────────────────── */

const useIsoLayoutEffect =
  typeof window !== "undefined" ? useLayoutEffect : useEffect;

export default function PageTransition({
  logos,
  fallback = DEFAULT_LOGO,
  background = "#070707",
  minShow = 550,
  maxWait = 4000,
  dotSize = 1,
}: PageTransitionProps) {
  const router = useRouter();
  const pathname = usePathname();
  const { house } = useHouse();
  const src = logoForHouse(String(house), logos, fallback);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const engineRef = useRef<Engine | null>(null);
  const prevPath = useRef(pathname);
  const cfgRef = useRef<Config>({
    background,
    minShow,
    maxWait,
    dotSize,
    fallback,
  });
  const routerRef = useRef(router);

  useEffect(() => {
    cfgRef.current = { background, minShow, maxWait, dotSize, fallback };
  }, [background, minShow, maxWait, dotSize, fallback]);

  useEffect(() => {
    routerRef.current = router;
  }, [router]);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    cfgRef.current = { background, minShow, maxWait, dotSize, fallback };
    const engine = createEngine(
      canvas,
      cfgRef,
      (href) => routerRef.current.push(href),
      src,
    );
    engineRef.current = engine;

    const begin = (href: string) => {
      const target = new URL(href, window.location.href);
      if (
        prefersReducedMotion() ||
        target.pathname === window.location.pathname
      ) {
        routerRef.current.push(href);
        return;
      }
      routerRef.current.prefetch(href); // start fetching the next page right away
      if (!engine.start(href)) routerRef.current.push(href); // logo not loaded yet: just navigate
    };

    const onClick = (e: MouseEvent) => {
      if (
        e.defaultPrevented ||
        e.button !== 0 ||
        e.metaKey ||
        e.ctrlKey ||
        e.shiftKey ||
        e.altKey
      )
        return;
      const el = (e.target as Element | null)?.closest?.("a[href]");
      if (!(el instanceof HTMLAnchorElement)) return;
      if (
        (el.target && el.target !== "_self") ||
        el.hasAttribute("download") ||
        el.hasAttribute("data-no-transition")
      )
        return;
      let url: URL;
      try {
        url = new URL(el.href, window.location.href);
      } catch {
        return;
      }
      if (url.origin !== window.location.origin) return;
      if (url.pathname === window.location.pathname) return; // hash / query only
      if (prefersReducedMotion()) return;
      // preventDefault is enough: next/link skips its own navigation when the event is already handled
      e.preventDefault();
      if (engine.isActive()) return;
      begin(url.pathname + url.search + url.hash);
    };

    const onNavigate = (e: Event) => {
      const d = (e as CustomEvent<{ href: string }>).detail;
      if (d?.href) begin(d.href);
    };

    document.addEventListener("click", onClick, true);
    window.addEventListener(NAVIGATE_EVENT, onNavigate);
    return () => {
      document.removeEventListener("click", onClick, true);
      window.removeEventListener(NAVIGATE_EVENT, onNavigate);
      engine.destroy();
      engineRef.current = null;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // The house changed: load that house's logo (swapped in between transitions).
  useEffect(() => {
    engineRef.current?.setSrc(src);
  }, [src]);

  // Runs before paint, so the logo is already up when a new route commits.
  useIsoLayoutEffect(() => {
    if (prevPath.current === pathname) return;
    prevPath.current = pathname;
    engineRef.current?.pathChanged();
  }, [pathname]);

  return (
    <canvas
      ref={canvasRef}
      aria-hidden="true"
      style={{
        position: "fixed",
        inset: 0,
        width: "100%",
        height: "100%",
        zIndex: 9999,
        display: "none",
        touchAction: "none",
        background,
      }}
    />
  );
}
