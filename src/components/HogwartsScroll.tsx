"use client";

/**
 * HogwartsScroll – sticky canvas image-sequence.
 *
 * How it stays smooth (phones included):
 *  • Frames are fetched once as compressed blobs and decoded with
 *    createImageBitmap(), cropped + resized to the exact canvas size. Decoding
 *    happens off the main thread and drawing is a 1:1 blit – no decode or
 *    scaling inside drawImage().
 *  • Only a window of decoded frames around the scroll position is kept in RAM
 *    (budget in config.ts); everything else is evicted. 234 full-size <img>
 *    elements (the old approach) can't stay decoded on a phone.
 *  • The canvas is sized to what is actually visible (on portrait phones that
 *    is just the strip the image occupies) and never re-allocated when the
 *    mobile URL bar shows/hides.
 *  • One scroll-driven rAF loop (no springs, no React state per frame) updates
 *    the canvas and every overlay. It sleeps when nothing is changing.
 *  • No animated blur/drop-shadow/box-shadow on big layers while scrolling.
 */

import Link from "next/link";
import React, {
  useEffect,
  useRef,
  useState,
  useSyncExternalStore,
} from "react";
import {
  ArrowUpRight,
  Award,
  Building2,
  CalendarDays,
  Cpu,
  GraduationCap,
  Landmark,
  Sparkles,
  Trophy,
  Users,
} from "lucide-react";
import {
  CDN_BASE_URL,
  CDN_BASE_URL_MOBILE,
  FRAME_CONFIG,
  ANIMATION_CONFIG,
} from "@/lib/config";
import { setHomeIntroCompleted } from "@/lib/intro-state";
import { useMagic } from "@/components/experience";

const {
  COUNT: FRAME_COUNT,
  START_FRAME = 0,
  END_FRAME = FRAME_COUNT - 1,
  DPR_LIMIT,
  MOBILE_DPR_LIMIT,
  MAX_CANVAS_PIXELS,
  MOBILE_MAX_CANVAS_PIXELS,
  MOBILE_FRAME_STEP,
  DECODED_MEMORY_MB,
  MOBILE_DECODED_MEMORY_MB,
} = FRAME_CONFIG;
const { SMOOTHING_RATE } = ANIMATION_CONFIG;

/* ───────────────────────── small helpers ───────────────────────── */

function pad4(n: number): string {
  return String(n).padStart(4, "0");
}

function normalizeBase(raw: string): string {
  const base = raw.replace(/\/+$/, "");
  return base.startsWith("http") || base.startsWith("/") ? base : `/${base}`;
}

function clamp01(v: number): number {
  return v < 0 ? 0 : v > 1 ? 1 : v;
}

/** Piecewise-linear mapping, clamped at both ends (same as Motion's useTransform). */
function interp(
  x: number,
  xs: readonly number[],
  ys: readonly number[],
): number {
  const last = xs.length - 1;
  if (x <= xs[0]) return ys[0];
  if (x >= xs[last]) return ys[last];
  let i = 1;
  while (x > xs[i]) i++;
  const t = (x - xs[i - 1]) / (xs[i] - xs[i - 1]);
  return ys[i - 1] + (ys[i] - ys[i - 1]) * t;
}

/** Direct style writes that skip the DOM when the value hasn't changed. */
type StyleProp =
  | "opacity"
  | "transform"
  | "filter"
  | "visibility"
  | "pointer-events"
  | "border-radius"
  | "box-shadow";

const styleCache = new WeakMap<
  HTMLElement,
  Partial<Record<StyleProp, string>>
>();

function write(
  el: HTMLElement | null | undefined,
  prop: StyleProp,
  value: string,
): void {
  if (!el) return;
  let cache = styleCache.get(el);
  if (!cache) {
    cache = {};
    styleCache.set(el, cache);
  }
  if (cache[prop] === value) return;
  cache[prop] = value;
  el.style.setProperty(prop, value);
}

/* ───────────────────────── device profile ───────────────────────── */

interface Profile {
  mobile: boolean;
  step: number;
  dprCap: number;
  maxPixels: number;
  memoryBytes: number;
  fetchConcurrency: number;
  decodeConcurrency: number;
  smoothing: number;
  cardEffect: boolean;
}

function getProfile(): Profile {
  const MB = 1024 * 1024;
  const mobile = window.matchMedia(
    "(max-width: 767px), (pointer: coarse)",
  ).matches;

  if (mobile) {
    const deviceMemory =
      (navigator as Navigator & { deviceMemory?: number }).deviceMemory ?? 4;
    const budgetMb =
      deviceMemory <= 2
        ? MOBILE_DECODED_MEMORY_MB / 2
        : MOBILE_DECODED_MEMORY_MB;
    return {
      mobile: true,
      step: Math.max(1, MOBILE_FRAME_STEP),
      dprCap: MOBILE_DPR_LIMIT,
      maxPixels: MOBILE_MAX_CANVAS_PIXELS,
      memoryBytes: budgetMb * MB,
      fetchConcurrency: 4,
      decodeConcurrency: 2,
      smoothing: 0, // touch scrolling is already smooth – smoothing only adds lag
      cardEffect: false, // 3D tilt / rounded-corner mask is too heavy on phones
    };
  }

  return {
    mobile: false,
    step: 1,
    dprCap: DPR_LIMIT,
    maxPixels: MAX_CANVAS_PIXELS,
    memoryBytes: DECODED_MEMORY_MB * MB,
    fetchConcurrency: 6,
    decodeConcurrency: 3,
    smoothing: SMOOTHING_RATE,
    cardEffect: true,
  };
}

function buildFrameList(step: number): number[] {
  const list: number[] = [];
  for (let f = START_FRAME; f <= END_FRAME; f += step) list.push(f);
  if (list[list.length - 1] !== END_FRAME) list.push(END_FRAME);
  return list;
}

/* ───────────────────────── frame engine ───────────────────────── */
// <engine-start>

interface Layout {
  /** Canvas element size in CSS px. */
  cssW: number;
  cssH: number;
  /** Region of the source frame that is visible (source px). */
  sx: number;
  sy: number;
  sw: number;
  sh: number;
  /** Canvas backing store / decoded bitmap size (device px). */
  pw: number;
  ph: number;
}

/**
 * Decides how big the canvas is and which part of each frame it shows.
 *  - Landscape: canvas fills the box, frame is "cover"-cropped (same look as before).
 *  - Portrait:  canvas is only as tall as the frame at full width (the old code
 *    drew that strip in the middle of a huge, mostly empty canvas).
 * Pixel density is capped by DPR limit, by source resolution (no point having
 * more canvas pixels than the source has) and by a total pixel budget.
 */
function computeLayout(
  boxW: number,
  boxH: number,
  imgW: number,
  imgH: number,
  deviceDpr: number,
  dprCap: number,
  maxPixels: number,
): Layout {
  const cssW = boxW;
  const portrait = boxW < boxH;
  const cssH = portrait
    ? Math.max(1, Math.min(boxH, Math.round((boxW * imgH) / imgW)))
    : boxH;

  const cover = Math.max(cssW / imgW, cssH / imgH); // css px per source px
  const sw = Math.max(1, Math.min(imgW, Math.round(cssW / cover)));
  const sh = Math.max(1, Math.min(imgH, Math.round(cssH / cover)));
  const sx = Math.max(0, Math.round((imgW - sw) / 2));
  const sy = Math.max(0, Math.round((imgH - sh) / 2));

  let density = Math.min(deviceDpr || 1, dprCap, 1 / cover);
  const pixels = cssW * cssH * density * density;
  if (pixels > maxPixels) density *= Math.sqrt(maxPixels / pixels);

  return {
    cssW,
    cssH,
    sx,
    sy,
    sw,
    sh,
    pw: Math.max(1, Math.round(cssW * density)),
    ph: Math.max(1, Math.round(cssH * density)),
  };
}

function loadImage(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.decoding = "async";
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error("image failed to load"));
    img.src = src;
  });
}

interface FrameStoreOptions {
  frameCount: number;
  getSrc: (index: number) => string;
  fetchConcurrency: number;
  decodeConcurrency: number;
  memoryBudgetBytes: number;
  /** Called once with the natural size of the frames. */
  onSize: (width: number, height: number) => void;
  /** Called whenever a frame finished decoding. */
  onReady: (index: number) => void;
}

const MAX_FETCH_RETRIES = 2;
const MIN_CACHED_FRAMES = 16;
/** Frames behind the scroll direction are evicted this many times sooner. */
const BEHIND_WEIGHT = 2;

/**
 * Holds compressed frames (cheap) for the whole sequence and decoded bitmaps
 * (expensive) only for a window around the current frame.
 */
class FrameStore {
  private readonly opts: FrameStoreOptions;
  private readonly sources: (ImageBitmapSource | undefined)[];
  private readonly bitmaps: (ImageBitmap | undefined)[];
  private readonly retries: number[];
  private readonly fetching = new Set<number>();
  private readonly decoding = new Set<number>();
  private readonly fetchFailed = new Set<number>();
  private readonly decodeFailed = new Set<number>();
  private readonly abort = new AbortController();
  private bitmapCount = 0;
  private maxBitmaps = MIN_CACHED_FRAMES;
  private windowSize = 8;
  private focus = 0;
  private dir = 1;
  private version = 0;
  private layout: Layout | null = null;
  private sizeProbed = false;
  private preferImage = false;
  private resizeSupported: boolean | null = null;
  private scratch: HTMLCanvasElement | null = null;
  private disposed = false;

  constructor(opts: FrameStoreOptions) {
    this.opts = opts;
    this.sources = new Array(opts.frameCount);
    this.bitmaps = new Array(opts.frameCount);
    this.retries = new Array(opts.frameCount).fill(0);
  }

  start(): void {
    this.pump();
  }

  /** (Re)defines what decoded bitmaps look like. Drops all existing ones. */
  setLayout(layout: Layout): void {
    this.version++;
    this.layout = layout;
    this.releaseAll();
    this.decodeFailed.clear();

    const bytesPerFrame = layout.pw * layout.ph * 4;
    const fit = Math.floor(this.opts.memoryBudgetBytes / bytesPerFrame);
    this.maxBitmaps = Math.max(
      MIN_CACHED_FRAMES,
      Math.min(this.opts.frameCount, fit),
    );
    this.windowSize =
      this.maxBitmaps >= this.opts.frameCount
        ? this.opts.frameCount
        : Math.max(
            4,
            Math.floor((this.maxBitmaps - 1) / (1 + 1 / BEHIND_WEIGHT)),
          );
    this.pump();
  }

  /** Tells the store which frame the user is heading to. */
  setFocus(frame: number): void {
    const f = Math.max(0, Math.min(this.opts.frameCount - 1, frame));
    if (f === this.focus) return;
    this.dir = f > this.focus ? 1 : -1;
    this.focus = f;
    this.evict();
    this.pump();
  }

  /** Exact bitmap for `index`, or the closest decoded one. */
  best(index: number): { bitmap: ImageBitmap; index: number } | null {
    const exact = this.bitmaps[index];
    if (exact) return { bitmap: exact, index };
    const n = this.opts.frameCount;
    for (let d = 1; d < n; d++) {
      const lo = index - d;
      const hi = index + d;
      const a = lo >= 0 ? this.bitmaps[lo] : undefined;
      if (a) return { bitmap: a, index: lo };
      const b = hi < n ? this.bitmaps[hi] : undefined;
      if (b) return { bitmap: b, index: hi };
      if (lo < 0 && hi >= n) break;
    }
    return null;
  }

  dispose(): void {
    this.disposed = true;
    this.abort.abort();
    this.releaseAll();
    this.sources.length = 0;
  }

  /* ── scheduling ── */

  private pump(): void {
    if (this.disposed) return;

    while (this.fetching.size < this.opts.fetchConcurrency) {
      const i = this.nextToFetch();
      if (i < 0) break;
      void this.fetchSource(i);
    }

    if (!this.layout) return;
    while (this.decoding.size < this.opts.decodeConcurrency) {
      const i = this.nextToDecode();
      if (i < 0) break;
      void this.decodeBitmap(i);
    }
  }

  private needsSource(i: number): boolean {
    return (
      !this.sources[i] && !this.fetching.has(i) && !this.fetchFailed.has(i)
    );
  }

  /** Nearest frame (to the focus) whose compressed data we don't have yet. */
  private nextToFetch(): number {
    const n = this.opts.frameCount;
    const f = this.focus;
    for (let d = 0; d < n; d++) {
      const a = f + this.dir * d;
      const b = f - this.dir * d;
      const aIn = a >= 0 && a < n;
      const bIn = b >= 0 && b < n;
      if (aIn && this.needsSource(a)) return a;
      if (d > 0 && bIn && this.needsSource(b)) return b;
      if (!aIn && !bIn) break;
    }
    return -1;
  }

  private wantsBitmap(i: number): boolean {
    return (
      i >= 0 &&
      i < this.opts.frameCount &&
      !!this.sources[i] &&
      !this.bitmaps[i] &&
      !this.decoding.has(i) &&
      !this.decodeFailed.has(i)
    );
  }

  /** Nearest frame inside the keep-window that still needs decoding. */
  private nextToDecode(): number {
    const f = this.focus;
    for (let c = 0; c <= this.windowSize; c++) {
      const ahead = f + this.dir * c;
      if (this.wantsBitmap(ahead)) return ahead;
      if (c > 0 && c % BEHIND_WEIGHT === 0) {
        const behind = f - this.dir * (c / BEHIND_WEIGHT);
        if (this.wantsBitmap(behind)) return behind;
      }
    }
    return -1;
  }

  /* ── network ── */

  private async loadSource(src: string): Promise<ImageBitmapSource> {
    if (this.preferImage) return loadImage(src);
    try {
      const res = await fetch(src, { signal: this.abort.signal });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      return await res.blob();
    } catch (err) {
      if (this.disposed) throw err;
      // Typically a cross-origin CDN without CORS headers: <img> still works.
      const img = await loadImage(src);
      // Remember it, so we don't pay for a doomed fetch() on every other frame.
      if (
        err instanceof TypeError &&
        new URL(src, location.href).origin !== location.origin
      ) {
        this.preferImage = true;
      }
      return img;
    }
  }

  private async fetchSource(i: number): Promise<void> {
    this.fetching.add(i);
    try {
      const source = await this.loadSource(this.opts.getSrc(i));
      if (this.disposed) return;
      this.sources[i] = source;
      if (!this.sizeProbed) this.probeSize(source);
    } catch {
      if (!this.disposed) this.scheduleRetry(i);
    } finally {
      this.fetching.delete(i);
      this.pump();
    }
  }

  private scheduleRetry(i: number): void {
    this.fetchFailed.add(i);
    if (this.retries[i] >= MAX_FETCH_RETRIES) return;
    this.retries[i]++;
    setTimeout(() => {
      this.fetchFailed.delete(i);
      this.pump();
    }, 1000 * this.retries[i]);
  }

  private probeSize(source: ImageBitmapSource): void {
    this.sizeProbed = true;
    createImageBitmap(source).then(
      (bmp) => {
        const { width, height } = bmp;
        bmp.close();
        if (!this.disposed) this.opts.onSize(width, height);
      },
      () => {
        this.sizeProbed = false; // try again with the next frame that arrives
      },
    );
  }

  /* ── decoding ── */

  private async decodeBitmap(i: number): Promise<void> {
    const source = this.sources[i];
    const layout = this.layout;
    if (!source || !layout) return;

    const version = this.version;
    this.decoding.add(i);
    let bitmap: ImageBitmap | null = null;
    try {
      bitmap = await this.makeBitmap(source, layout);
    } catch {
      this.decodeFailed.add(i);
    }
    this.decoding.delete(i);

    if (this.disposed || version !== this.version) {
      bitmap?.close(); // layout changed (or unmounted) while decoding
      this.pump();
      return;
    }
    if (bitmap) {
      this.bitmaps[i] = bitmap;
      this.bitmapCount++;
      this.evict();
      if (this.bitmaps[i]) this.opts.onReady(i);
    }
    this.pump();
  }

  /** Crop + resize while decoding, off the main thread. */
  private async makeBitmap(
    source: ImageBitmapSource,
    l: Layout,
  ): Promise<ImageBitmap> {
    if (this.resizeSupported !== false) {
      try {
        const bmp = await createImageBitmap(source, l.sx, l.sy, l.sw, l.sh, {
          resizeWidth: l.pw,
          resizeHeight: l.ph,
          resizeQuality: "medium",
        });
        if (bmp.width === l.pw && bmp.height === l.ph) {
          this.resizeSupported = true;
          return bmp;
        }
        bmp.close(); // browser ignored the resize options
      } catch {
        /* fall through to the canvas path */
      }
      this.resizeSupported = false;
    }

    const full = await createImageBitmap(source);
    return this.rescale(full, l);
  }

  /** Fallback for browsers that ignore createImageBitmap resize options. */
  private rescale(full: ImageBitmap, l: Layout): Promise<ImageBitmap> {
    const canvas = (this.scratch ??= document.createElement("canvas"));
    if (canvas.width !== l.pw || canvas.height !== l.ph) {
      canvas.width = l.pw;
      canvas.height = l.ph;
    }
    const g = canvas.getContext("2d");
    if (!g) {
      full.close();
      return Promise.reject(new Error("2d context unavailable"));
    }
    g.imageSmoothingQuality = "high";
    g.drawImage(full, l.sx, l.sy, l.sw, l.sh, 0, 0, l.pw, l.ph);
    full.close();
    // createImageBitmap snapshots the canvas synchronously, so sharing the
    // scratch canvas between concurrent decodes is safe.
    return createImageBitmap(canvas);
  }

  /* ── memory ── */

  /** Drops the frames furthest from where the user is heading. */
  private evict(): void {
    if (this.bitmapCount <= this.maxBitmaps) return;
    const f = this.focus;
    const dir = this.dir;
    const cost = (i: number) => {
      const d = i - f;
      return d * dir >= 0 ? Math.abs(d) : Math.abs(d) * BEHIND_WEIGHT;
    };
    const held: number[] = [];
    for (let i = 0; i < this.bitmaps.length; i++) {
      if (this.bitmaps[i]) held.push(i);
    }
    held.sort((a, b) => cost(b) - cost(a));
    const excess = this.bitmapCount - this.maxBitmaps;
    for (let k = 0; k < excess; k++) this.release(held[k]);
  }

  private release(i: number): void {
    const bmp = this.bitmaps[i];
    if (!bmp) return;
    bmp.close();
    this.bitmaps[i] = undefined;
    this.bitmapCount--;
  }

  private releaseAll(): void {
    for (let i = 0; i < this.bitmaps.length; i++) this.release(i);
  }
}

// <engine-end>

/* ───────────────────────── content ───────────────────────── */

const TIMELINE_DAYS = [
  {
    day: "Day 0",
    subtitle: "Arrival & Onboarding",
    summary: "Check-in, kits & campus walkthrough",
  },
  {
    day: "Day 1",
    subtitle: "The Opening",
    summary: "Inauguration, 24-hr hackathon & expos",
  },
  {
    day: "Day 2",
    subtitle: "The Arena",
    summary: "Robotics, coding, e-sports & pro nights",
  },
  {
    day: "Day 3",
    subtitle: "The Finale",
    summary: "Finals, awards & closing pro show",
  },
] as const;

const EVENT_STATS = [
  { value: "30+", label: "Events", icon: Trophy },
  { value: "1000+", label: "Participants", icon: Users },
  { value: "10+", label: "Colleges", icon: GraduationCap },
] as const;

const BIT_PILLARS = [
  { label: "BIT Legacy", icon: Landmark },
  { label: "BIT Mesra Excellence", icon: Award },
  { label: "Modern Campus", icon: Building2 },
  { label: "Innovation & Growth", icon: Cpu },
] as const;

/** Scroll ranges (0‒1 progress through the pinned section) for each chapter. */
const PANELS = [
  // 1. Event timeline
  {
    fadeAt: [0.08, 0.14, 0.29, 0.36],
    fadeTo: [0, 1, 1, 0],
    slideAt: [0.08, 0.14, 0.36],
    slideTo: [26, 0, -22],
  },
  // 2. About event
  {
    fadeAt: [0.44, 0.51, 0.61, 0.68],
    fadeTo: [0, 1, 1, 0],
    slideAt: [0.44, 0.51, 0.68],
    slideTo: [26, 0, -22],
  },
  // 3. About BIT Patna
  {
    fadeAt: [0.78, 0.86, 1],
    fadeTo: [0, 1, 1],
    slideAt: [0.78, 0.86, 1],
    slideTo: [26, 0, 0],
  },
] as const;

const DAY_FADE_AT = [
  [0.1, 0.14, 0.33],
  [0.15, 0.19, 0.33],
  [0.2, 0.24, 0.33],
  [0.25, 0.29, 0.33],
] as const;
const DAY_FADE_TO = [0.4, 1, 1] as const;
const SPINE_AT = [0.11, 0.31] as const;
const SPINE_TO = [0, 1] as const;
const BAR_AT = [0, 0.008, 0.992, 1] as const;
const BAR_TO = [0, 1, 1, 0] as const;

/* ───────────────────────── component ───────────────────────── */

export interface HogwartsScrollProps {
  children?: React.ReactNode;
  className?: string;
  trackHeight?: string;
  /**
   * Render the lightweight <MobileHogwartsJourney /> on phones instead of the
   * canvas sequence. Off by default – the canvas version now runs on phones.
   */
  mobileFallback?: boolean;
}

function subscribeViewport(callback: () => void) {
  const mq = window.matchMedia("(max-width: 767px)");
  mq.addEventListener("change", callback);
  return () => mq.removeEventListener("change", callback);
}

function getViewportSnapshot(): "mobile" | "desktop" {
  return window.matchMedia("(max-width: 767px)").matches ? "mobile" : "desktop";
}

function getServerViewportSnapshot(): "unknown" {
  return "unknown";
}

export function HogwartsScroll({
  children,
  className = "",
  trackHeight = "h-[640vh]",
  mobileFallback = false,
}: HogwartsScrollProps) {
  const viewportMode = useSyncExternalStore(
    subscribeViewport,
    getViewportSnapshot,
    getServerViewportSnapshot,
  );

  return (
    <CanvasHogwartsScroll className={className} trackHeight={trackHeight}>
      {children}
    </CanvasHogwartsScroll>
  );
}

function CanvasHogwartsScroll({
  children,
  className = "",
  trackHeight = "h-[640vh]",
}: HogwartsScrollProps) {
  const sectionRef = useRef<HTMLElement | null>(null);
  const stickyRef = useRef<HTMLDivElement | null>(null);
  const cardRef = useRef<HTMLDivElement | null>(null);
  const glowRef = useRef<HTMLDivElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const barRef = useRef<HTMLDivElement | null>(null);
  const timelineRef = useRef<HTMLDivElement | null>(null);
  const aboutRef = useRef<HTMLDivElement | null>(null);
  const bitRef = useRef<HTMLDivElement | null>(null);
  const spineFillRef = useRef<HTMLDivElement | null>(null);
  const dayRefs = useRef<(HTMLDivElement | null)[]>([]);

  const [loaded, setLoaded] = useState(false);
  const [activeDayIndex, setActiveDayIndex] = useState(0);
  const { setReady } = useMagic();
  const setReadyRef = useRef(setReady);
  useEffect(() => {
    setReadyRef.current = setReady;
  }, [setReady]);

  useEffect(() => {
    const section = sectionRef.current;
    const sticky = stickyRef.current;
    const canvas = canvasRef.current;
    const ctx = canvas?.getContext("2d", { alpha: false });
    if (!section || !sticky || !canvas || !ctx) return;

    const profile = getProfile();
    const frameList = buildFrameList(profile.step);
    const frameCount = frameList.length;
    const maxIdx = frameCount - 1;
    const base = normalizeBase(
      profile.mobile ? CDN_BASE_URL_MOBILE : CDN_BASE_URL,
    );

    const panels = [timelineRef.current, aboutRef.current, bitRef.current];
    const card = cardRef.current;
    const glow = glowRef.current;
    const bar = barRef.current;
    if (profile.cardEffect && card) card.style.willChange = "transform";

    let raf = 0;
    let lastTs = 0;
    let ySmooth = window.scrollY;
    let box = { w: 0, h: 0 };
    let stickyH = 0;
    let imgSize: { w: number; h: number } | null = null;
    let layout: Layout | null = null;
    let lastFrame = -1;
    let lastDrawn = -1;
    let lastExact = false;
    let lastDay = 0;
    let firstFrame = false;
    let readySignaled = false;
    let resizeTimer = 0;

    const signalReady = () => {
      if (readySignaled) return;
      readySignaled = true;
      setReadyRef.current(true);
      setHomeIntroCompleted(true);
    };
    // Same safety net as before: never block the intro on slow networks.
    const readyTimer = window.setTimeout(signalReady, 1200);
    const loadedTimer = window.setTimeout(() => setLoaded(true), 6000);

    /* canvas size / crop – only touches the canvas when something changed */
    const applyLayout = () => {
      if (!imgSize || !box.w || !box.h) return;
      const next = computeLayout(
        box.w,
        box.h,
        imgSize.w,
        imgSize.h,
        window.devicePixelRatio || 1,
        profile.dprCap,
        profile.maxPixels,
      );
      if (
        layout &&
        layout.pw === next.pw &&
        layout.ph === next.ph &&
        layout.cssW === next.cssW &&
        layout.cssH === next.cssH &&
        layout.sx === next.sx &&
        layout.sy === next.sy
      ) {
        return;
      }
      layout = next;
      canvas.width = next.pw;
      canvas.height = next.ph;
      canvas.style.width = `${next.cssW}px`;
      canvas.style.height = `${next.cssH}px`;
      lastDrawn = -1;
      lastExact = false;
      store.setLayout(next);
      schedule();
    };

    /* the one and only per-frame routine */
    const tick = (ts: number) => {
      raf = 0;
      const dt = lastTs ? Math.min((ts - lastTs) / 1000, 0.1) : 1 / 60;
      lastTs = ts;

      // Read first, write after – no layout thrash.
      const vh = window.innerHeight;
      const scrollY = window.scrollY;
      const rect = section.getBoundingClientRect();
      const docTop = rect.top + scrollY;

      // Far away from the viewport: nothing to paint.
      if (rect.bottom < -vh || rect.top > vh * 2) {
        ySmooth = scrollY;
        lastTs = 0;
        return;
      }

      // Optional desktop smoothing (frame-rate independent). Touch: none.
      if (profile.smoothing > 0) {
        const k = 1 - Math.exp(-profile.smoothing * dt);
        ySmooth += (scrollY - ySmooth) * k;
        if (Math.abs(scrollY - ySmooth) < 0.25) ySmooth = scrollY;
      } else {
        ySmooth = scrollY;
      }

      const top = docTop - ySmooth;
      const distance = Math.max(1, rect.height - stickyH);
      const p = clamp01(-top / distance); // what the user sees
      const target = clamp01(-rect.top / distance); // where scroll really is

      // Decode around where the user is *going*, draw where smoothing *is*.
      store.setFocus(Math.round(target * maxIdx));

      /* canvas */
      const frame = Math.round(p * maxIdx);
      if (frame !== lastFrame || !lastExact) {
        lastFrame = frame;
        const best = store.best(frame);
        if (best) {
          if (layout && best.index !== lastDrawn) {
            ctx.drawImage(best.bitmap, 0, 0, canvas.width, canvas.height);
            lastDrawn = best.index;
          }
          lastExact = best.index === frame;
        } else {
          lastExact = false;
        }
      }

      /* progress bar */
      write(bar, "transform", `scaleX(${p.toFixed(4)})`);
      const barOpacity = interp(p, BAR_AT, BAR_TO);
      write(bar, "opacity", barOpacity.toFixed(3));
      write(bar, "visibility", barOpacity > 0.002 ? "visible" : "hidden");

      /* 3D card entry / exit (desktop only) */
      if (profile.cardEffect) {
        const entry = clamp01(1 - top / (vh * 0.92));
        const exit = clamp01((vh - (top + rect.height)) / (vh * 0.92));
        const lift = Math.max(1 - entry, exit);
        if (lift < 0.001) {
          write(card, "transform", "none");
          write(card, "border-radius", "0px");
          write(card, "box-shadow", "none");
          write(glow, "opacity", "0");
          write(glow, "visibility", "hidden");
        } else {
          const rotate = (1 - entry) * 8.5 - exit * 8.5;
          const y = (1 - entry) * 20 - exit * 20;
          const scale = 1 - lift * 0.13;
          const radius = `${(lift * 32).toFixed(2)}px`;
          write(
            card,
            "transform",
            `perspective(1200px) translate3d(0, ${y.toFixed(2)}px, 0) rotateX(${rotate.toFixed(3)}deg) scale(${scale.toFixed(4)})`,
          );
          write(card, "border-radius", radius);
          write(card, "box-shadow", "0 30px 90px rgba(0,0,0,0.85)");
          write(glow, "border-radius", radius);
          write(glow, "opacity", Math.min(1, lift * 1.25).toFixed(3));
          write(glow, "visibility", "visible");
        }
      }

      /* story chapters: opacity + translate only (blur on desktop, cheap there) */
      for (let k = 0; k < PANELS.length; k++) {
        const cfg = PANELS[k];
        const el = panels[k];
        const o = interp(p, cfg.fadeAt, cfg.fadeTo);
        const y = interp(p, cfg.slideAt, cfg.slideTo);
        write(el, "opacity", o.toFixed(3));
        write(el, "transform", `translate3d(0, ${y.toFixed(1)}px, 0)`);
        write(el, "visibility", o > 0.002 ? "visible" : "hidden");
        write(el, "pointer-events", o > 0.5 ? "auto" : "none");
        if (!profile.mobile) {
          const blur = Math.round((1 - o) * 16) / 2; // 0‒8px in 0.5px steps
          write(el, "filter", blur > 0 ? `blur(${blur}px)` : "none");
        }
      }

      /* timeline details */
      for (let d = 0; d < DAY_FADE_AT.length; d++) {
        write(
          dayRefs.current[d],
          "opacity",
          interp(p, DAY_FADE_AT[d], DAY_FADE_TO).toFixed(3),
        );
      }
      write(
        spineFillRef.current,
        "transform",
        `scaleY(${interp(p, SPINE_AT, SPINE_TO).toFixed(4)})`,
      );
      const day = p < 0.15 ? 0 : p < 0.21 ? 1 : p < 0.27 ? 2 : 3;
      if (day !== lastDay) {
        lastDay = day;
        setActiveDayIndex(day);
      }

      // Keep looping only while smoothing is still catching up.
      if (ySmooth !== scrollY) schedule();
      else lastTs = 0;
    };

    const schedule = () => {
      if (!raf) raf = requestAnimationFrame(tick);
    };

    /* frames */
    const store = new FrameStore({
      frameCount,
      getSrc: (i) => `${base}/${pad4(frameList[i] + 1)}.webp`,
      fetchConcurrency: profile.fetchConcurrency,
      decodeConcurrency: profile.decodeConcurrency,
      memoryBudgetBytes: profile.memoryBytes,
      onSize: (w, h) => {
        imgSize = { w, h };
        applyLayout();
      },
      onReady: () => {
        if (!firstFrame) {
          firstFrame = true;
          window.clearTimeout(readyTimer);
          window.clearTimeout(loadedTimer);
          signalReady();
          setLoaded(true);
        }
        if (!lastExact) schedule();
      },
    });

    /* sizing: observe the pinned box, ignore everything else.
       The box is 100svh, so the mobile URL bar showing/hiding never fires this. */
    const measure = () => {
      box = { w: sticky.clientWidth, h: sticky.clientHeight };
      stickyH = box.h;
    };
    measure();
    const ro = new ResizeObserver(() => {
      measure();
      window.clearTimeout(resizeTimer);
      resizeTimer = window.setTimeout(applyLayout, layout ? 150 : 0);
      schedule();
    });
    ro.observe(sticky);

    window.addEventListener("scroll", schedule, { passive: true });
    store.start();
    schedule();

    return () => {
      window.removeEventListener("scroll", schedule);
      ro.disconnect();
      cancelAnimationFrame(raf);
      window.clearTimeout(resizeTimer);
      window.clearTimeout(readyTimer);
      window.clearTimeout(loadedTimer);
      store.dispose();
    };
  }, []);

  return (
    <section
      ref={sectionRef}
      className={`relative my-16 w-full bg-[#080808] sm:my-24 lg:my-28 ${trackHeight} ${className}`}
      data-hogwarts-scroll="true"
    >
      {/* Fixed top scroll progress indicator above navbar (z-[60] > z-50) */}
      <div
        ref={barRef}
        aria-hidden="true"
        className="pointer-events-none invisible fixed inset-x-0 top-0 z-[60] h-[2px] origin-left bg-brand opacity-0 shadow-[0_0_8px_var(--brand)]"
      />

      {/* Navigation anchors mapped to scroll depths */}
      <div
        id="journey"
        aria-hidden="true"
        className="pointer-events-none absolute top-[2%] left-0 h-px w-px"
      />
      <div
        id="timeline"
        aria-hidden="true"
        className="pointer-events-none absolute top-[12%] left-0 h-px w-px"
      />
      <div
        id="about"
        aria-hidden="true"
        className="pointer-events-none absolute top-[54%] left-0 h-px w-px"
      />
      <div
        id="campus"
        aria-hidden="true"
        className="pointer-events-none absolute top-[82%] left-0 h-px w-px"
      />
      <div
        id="sponsors"
        aria-hidden="true"
        className="pointer-events-none absolute top-[92%] left-0 h-px w-px"
      />

      {/* Sticky viewport. 100svh (not dvh) so the mobile URL bar can't resize it mid-scroll. */}
      <div
        ref={stickyRef}
        className="sticky top-0 left-0 h-[100svh] w-full overflow-hidden"
        style={{ perspective: "1200px" }}
      >
        <div
          ref={cardRef}
          className="relative h-full w-full overflow-hidden bg-[#080808]"
        >
          {/* Glowing border, only visible during the desktop 3D tilt */}
          <div
            ref={glowRef}
            aria-hidden="true"
            className="pointer-events-none invisible absolute inset-0 z-30 border-2 border-brand opacity-0 shadow-glow-brand"
          />

          {/* The canvas is centred and sized by JS (strip on portrait phones, full box on desktop) */}
          <div className="relative flex h-full w-full items-center justify-center">
            <canvas
              ref={canvasRef}
              aria-hidden="true"
              className="wizarding-canvas block h-full w-full shrink-0"
            />
          </div>

          {/* Seamless top/bottom melt vignette on portrait mobile + soft edge vignette on desktop */}
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-0 bg-[linear-gradient(to_bottom,#080808_0%,rgba(8,8,8,0.68)_25%,transparent_38%,transparent_62%,rgba(8,8,8,0.72)_75%,#080808_100%)] md:bg-[radial-gradient(ellipse_at_center,rgba(8,8,8,0.06)_25%,rgba(8,8,8,0.42)_72%,rgba(8,8,8,0.78)_100%)]"
          />

          {!loaded && (
            <div className="pointer-events-none absolute inset-0 flex items-center justify-center">
              <span className="font-orbiter text-xs uppercase tracking-[0.25em] text-fg-brand">
                Opening the castle gates…
              </span>
            </div>
          )}

          {/* ================= 3 COMPACT EDGE-PLACED STORY CHAPTERS ================= */}
          <div className="pointer-events-none absolute inset-0 z-20 mx-auto max-w-7xl px-5 sm:px-10 lg:px-14">
            {/* 1. EVENT TIMELINE (Upper-right night sky on desktop; bottom gap on mobile) */}
            <div className="pointer-events-none absolute inset-0 flex items-end justify-start px-5 pb-7 md:items-start md:justify-end md:px-10 md:pt-24 md:pb-0 lg:px-14">
              <div
                ref={timelineRef}
                className="invisible w-full max-w-[290px] opacity-0 [text-shadow:0_3px_18px_rgba(0,0,0,0.95)] sm:max-w-[320px]"
                style={{ willChange: "transform, opacity" }}
              >
                <div className="mb-3.5 border-b border-white/15 pb-2.5">
                  <span className="font-orbiter inline-flex items-center gap-1.5 text-[10px] font-semibold uppercase tracking-[0.22em] text-fg-brand">
                    <CalendarDays size={11} /> 01 / Event Timeline
                  </span>
                  <h2 className="mt-1 font-serif text-xl font-normal leading-tight text-zinc-100 sm:text-2xl">
                    Four days of{" "}
                    <em className="italic text-fg-brand">Technika.</em>
                  </h2>
                </div>

                {/* Vertical scroll-filled spine + compact Day 0..3 list */}
                <div className="relative flex gap-3.5">
                  <div
                    aria-hidden="true"
                    className="relative flex w-3 shrink-0 flex-col items-center py-0.5"
                  >
                    <div className="relative h-full w-[2px] overflow-hidden rounded-full bg-white/20">
                      <div
                        ref={spineFillRef}
                        className="h-full w-full origin-top rounded-full bg-brand shadow-[0_0_12px_var(--brand)]"
                      />
                    </div>
                  </div>

                  <div className="flex flex-1 flex-col gap-2.5">
                    {TIMELINE_DAYS.map((item, idx) => {
                      const isReached = idx <= activeDayIndex;
                      return (
                        <div
                          key={item.day}
                          ref={(node: HTMLDivElement | null) => {
                            dayRefs.current[idx] = node;
                          }}
                          className={`border-b pb-2 opacity-40 last:border-b-0 last:pb-0 transition-colors duration-300 ${
                            isReached ? "border-brand/40" : "border-white/10"
                          }`}
                        >
                          <div className="flex items-center justify-between gap-2">
                            <span className="font-orbiter text-[10px] font-semibold uppercase tracking-[0.18em] text-fg-brand">
                              {item.day} · {item.subtitle}
                            </span>
                            <span
                              className={`h-1.5 w-1.5 shrink-0 rounded-full transition-colors duration-300 ${
                                idx === activeDayIndex
                                  ? "bg-brand shadow-[0_0_8px_var(--brand)]"
                                  : isReached
                                    ? "bg-brand/75"
                                    : "bg-white/25"
                              }`}
                            />
                          </div>
                          <p className="mt-0.5 text-[11px] leading-snug text-zinc-200/90">
                            {item.summary}
                          </p>
                        </div>
                      );
                    })}
                  </div>
                </div>

                <Link
                  href="/timeline"
                  className="font-orbiter mt-3 inline-flex items-center gap-1 text-[10px] font-semibold uppercase tracking-[0.18em] text-fg-brand hover:underline"
                >
                  Full Schedule <ArrowUpRight size={11} />
                </Link>
              </div>
            </div>

            {/* 2. ABOUT EVENT (Left shadowed edge on desktop; bottom gap on mobile) */}
            <div className="pointer-events-none absolute inset-0 flex items-end justify-start px-5 pb-8 md:items-center md:px-10 md:pt-10 md:pb-0 lg:px-14">
              <div
                ref={aboutRef}
                className="invisible w-full max-w-[290px] text-left opacity-0 [text-shadow:0_3px_18px_rgba(0,0,0,0.95)] sm:max-w-[330px]"
                style={{ willChange: "transform, opacity" }}
              >
                <span className="font-orbiter inline-flex items-center gap-1.5 text-[10px] font-semibold uppercase tracking-[0.22em] text-fg-brand">
                  <Sparkles size={11} /> 02 / About Event
                </span>
                <h2 className="mt-1 font-serif text-xl font-normal leading-snug text-zinc-100 sm:text-2xl lg:text-[28px]">
                  Annual Tech Fest of{" "}
                  <em className="italic text-fg-brand">BIT Patna.</em>
                </h2>

                <p className="mt-2.5 text-xs leading-relaxed text-zinc-200/90 sm:text-[13px]">
                  BIT Patna&apos;s flagship festival celebrating innovation and
                  hands-on engineering through hackathons, robotics, workshops,
                  and industry talks.
                </p>

                {/* 30+ Events · 1000+ Participants · 10+ Colleges */}
                <div className="mt-4 grid grid-cols-3 divide-x divide-white/15 border-t border-white/15 pt-3.5">
                  {EVENT_STATS.map(({ value, label, icon: Icon }) => (
                    <div key={label} className="pr-2 first:pl-0 pl-2">
                      <div className="inline-flex items-center gap-1 font-serif text-lg font-bold text-fg-brand sm:text-2xl">
                        <Icon size={13} className="hidden shrink-0 sm:inline" />
                        <span>{value}</span>
                      </div>
                      <span className="font-orbiter mt-0.5 block text-[9px] uppercase tracking-[0.16em] text-zinc-200 sm:text-[10px]">
                        {label}
                      </span>
                    </div>
                  ))}
                </div>
              </div>
            </div>

            {/* 3. ABOUT BIT PATNA (Bottom-right dark mist) */}
            <div className="pointer-events-none absolute inset-0 flex items-end justify-end px-5 pb-8 sm:px-10 sm:pb-14 lg:px-14">
              <div
                ref={bitRef}
                className="invisible w-full max-w-[290px] text-right opacity-0 [text-shadow:0_3px_18px_rgba(0,0,0,0.95)] sm:max-w-[340px]"
                style={{ willChange: "transform, opacity" }}
              >
                <span className="font-orbiter inline-flex items-center justify-end gap-1.5 text-[10px] font-semibold uppercase tracking-[0.22em] text-fg-brand">
                  <Landmark size={11} /> 03 / About BIT Patna
                </span>
                <h2 className="mt-1 font-serif text-xl font-normal leading-snug text-zinc-100 sm:text-2xl lg:text-[28px]">
                  BIT Patna <em className="italic text-fg-brand">Campus</em>
                </h2>

                <p className="mt-2.5 text-xs leading-relaxed text-zinc-200/90 sm:text-[13px]">
                  An extension of BIT Mesra fostering technical excellence,
                  research culture, and holistic student growth in Eastern
                  India.
                </p>

                {/* BIT Legacy · BIT Mesra Excellence · Modern Campus · Innovation & Growth */}
                <div className="mt-4 grid grid-cols-2 gap-x-4 gap-y-2 border-t border-white/15 pt-3.5 text-right">
                  {BIT_PILLARS.map(({ label, icon: Icon }) => (
                    <div
                      key={label}
                      className="flex items-center justify-end gap-1.5"
                    >
                      <span className="font-orbiter text-[10px] font-medium text-zinc-100 sm:text-[11px]">
                        {label}
                      </span>
                      <Icon size={12} className="shrink-0 text-fg-brand" />
                    </div>
                  ))}
                </div>

                <div className="mt-4 flex flex-wrap items-center justify-end gap-4">
                  <Link
                    href="/contact"
                    className="font-orbiter inline-flex items-center gap-1 text-[11px] font-medium text-fg-brand hover:underline"
                  >
                    <span>Connect</span>
                    <ArrowUpRight size={12} />
                  </Link>
                  <Link
                    href="/registrations"
                    className="font-orbiter inline-flex items-center gap-1.5 rounded-full bg-brand px-4 py-2 text-[10px] font-semibold uppercase tracking-[0.16em] text-brand-on shadow-glow-brand transition-colors hover:bg-brand-hover"
                  >
                    <span>Explore Events</span>
                    <ArrowUpRight size={12} />
                  </Link>
                </div>
              </div>
            </div>
          </div>

          {children && (
            <div className="pointer-events-auto relative z-20 w-full">
              {children}
            </div>
          )}
        </div>
      </div>
    </section>
  );
}

export default HogwartsScroll;
