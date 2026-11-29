"use client";

import { useEffect, useRef, useState } from "react";

/**
 * CoreBackground – fixed, full-viewport animated canvas for the Core page.
 *
 *   • Aurora  – three soft glows in the theme colour, drifting slowly. Their
 *               shade slides from light → dark as you scroll down the page.
 *   • Grid    – a fine dot grid that lights up near the glows and the mouse.
 *   • Embers  – a few tiny motes floating upwards (parallax on scroll).
 *
 * The colour comes from your `text-fg-brand` class, so it follows the active
 * house/theme automatically and eases to the new colour when it changes.
 * No other imports or files needed.
 */

type RGB = [number, number, number];
type Mote = {
  x: number;
  y: number;
  z: number;
  r: number;
  speed: number;
  phase: number;
};

const TAU = Math.PI * 2;
const BUCKETS = 8;
const WHITE: RGB = [255, 255, 255];
const BLACK: RGB = [0, 0, 0];
const FALLBACK_BRAND: RGB = [253, 190, 35];

const clamp01 = (n: number) => (n < 0 ? 0 : n > 1 ? 1 : n);
const mix = (a: RGB, b: RGB, t: number): RGB => [
  a[0] + (b[0] - a[0]) * t,
  a[1] + (b[1] - a[1]) * t,
  a[2] + (b[2] - a[2]) * t,
];
const rgba = (c: RGB, a: number) =>
  `rgba(${Math.round(c[0])},${Math.round(c[1])},${Math.round(c[2])},${a})`;
/** light / base / dark shades derived from the single brand colour */
const shades = (brand: RGB): RGB[] => [
  mix(brand, WHITE, 0.2),
  brand,
  mix(brand, BLACK, 0.22),
];

/** Anchor (0–1 of viewport), drift speed, parallax depth and strength of each glow */
const ORBS = [
  {
    ax: 0.18,
    ay: 0.14,
    fx: 0.00011,
    fy: 0.00008,
    px: 0.0,
    py: 1.3,
    depth: 0.5,
    alpha: 0.26,
  },
  {
    ax: 0.84,
    ay: 0.4,
    fx: 0.00008,
    fy: 0.00012,
    px: 2.1,
    py: 0.4,
    depth: 0.8,
    alpha: 0.18,
  },
  {
    ax: 0.38,
    ay: 0.95,
    fx: 0.0001,
    fy: 0.00007,
    px: 4.2,
    py: 2.2,
    depth: 1.1,
    alpha: 0.16,
  },
];

function createEngine(
  canvas: HTMLCanvasElement,
  opts: { bg: string; getShades: () => RGB[]; reducedMotion: boolean },
) {
  const ctx = canvas.getContext("2d", { alpha: false });
  if (!ctx) return { start() {}, refresh() {}, destroy() {} };
  const c: CanvasRenderingContext2D = ctx;
  const reduced = opts.reducedMotion;

  let w = 0;
  let h = 0;
  let spacing = 32;
  let cols = 0;
  let rows = 0;
  let buckets = new Uint8Array(0);
  let motes: Mote[] = [];
  let cur: RGB[] | null = null;

  let running = false;
  let raf = 0;
  let last = 0;

  let scroll = window.scrollY;
  let scrollSmooth = scroll;
  let docMax = 1;
  const pointer = { x: 0, y: 0, tx: 0, ty: 0, a: 0, ta: 0 };

  const measureDoc = () => {
    docMax = Math.max(
      1,
      document.documentElement.scrollHeight - window.innerHeight,
    );
  };

  const resize = () => {
    const rect = canvas.getBoundingClientRect();
    const nw = Math.round(rect.width);
    const nh = Math.round(rect.height);
    // Mobile URL bars resize the viewport while scrolling – don't rebuild for that
    if (w !== 0 && nw === w && Math.abs(nh - h) < 120) return;

    w = nw;
    h = nh;
    // Cap the backing store (~4.2M px) so big / hi-dpi screens stay smooth
    const dpr = Math.max(
      1,
      Math.min(
        window.devicePixelRatio || 1,
        w < 700 ? 1.5 : 2,
        Math.sqrt(4.2e6 / (w * h)),
      ),
    );
    canvas.width = Math.round(w * dpr);
    canvas.height = Math.round(h * dpr);
    c.setTransform(dpr, 0, 0, dpr, 0, 0);

    spacing = w < 640 ? 26 : 32;
    cols = Math.ceil(w / spacing) + 2;
    rows = Math.ceil(h / spacing) + 2;
    buckets = new Uint8Array(cols * rows);

    const count = Math.max(14, Math.min(52, Math.round((w * h) / 26000)));
    motes = Array.from({ length: count }, () => ({
      x: Math.random(),
      y: Math.random(),
      z: 0.3 + Math.random() * 0.7,
      r: 0.6 + Math.random() * 1.1,
      speed: 0.004 + Math.random() * 0.01, // px per ms
      phase: Math.random() * TAU,
    }));

    measureDoc();
    if (!running) draw(0, 0);
  };

  function draw(t: number, dt: number) {
    if (!w || !h) return;

    scrollSmooth = reduced
      ? scroll
      : scrollSmooth + (scroll - scrollSmooth) * (1 - Math.exp(-dt / 140));

    // Colours: slide light→dark while scrolling, ease towards theme changes
    const [light, base, dark] = opts.getShades();
    const p = clamp01(scrollSmooth / docMax);
    const target: RGB[] = [
      mix(light, base, p),
      mix(base, dark, p),
      mix(dark, light, p),
    ];
    if (!cur || reduced) cur = target;
    else {
      const k = 1 - Math.exp(-dt / 300);
      cur = cur.map((col, i) => mix(col, target[i], k));
    }
    const accent = mix(cur[0], cur[1], 0.5);

    pointer.x += (pointer.tx - pointer.x) * (1 - Math.exp(-dt / 90));
    pointer.y += (pointer.ty - pointer.y) * (1 - Math.exp(-dt / 90));
    pointer.a += (pointer.ta - pointer.a) * (1 - Math.exp(-dt / 220));

    c.globalCompositeOperation = "source-over";
    c.fillStyle = opts.bg;
    c.fillRect(0, 0, w, h);
    c.globalCompositeOperation = "lighter";

    /* 1 — aurora */
    const radius = Math.max(w, h) * (w < 700 ? 0.8 : 0.55);
    const lights: { x: number; y: number; r2: number; w: number }[] = [];
    ORBS.forEach((o, i) => {
      const x = (o.ax + Math.sin(t * o.fx + o.px) * 0.1) * w;
      const y =
        (o.ay + Math.cos(t * o.fy + o.py) * 0.08) * h -
        scrollSmooth * 0.1 * o.depth;
      const g = c.createRadialGradient(x, y, 0, x, y, radius);
      g.addColorStop(0, rgba(cur![i], o.alpha));
      g.addColorStop(0.5, rgba(cur![i], o.alpha * 0.38));
      g.addColorStop(1, rgba(cur![i], 0));
      c.fillStyle = g;
      c.fillRect(0, 0, w, h);
      lights.push({ x, y, r2: radius * 0.7 * (radius * 0.7), w: 0.28 });
    });
    if (pointer.a > 0.01)
      lights.push({
        x: pointer.x,
        y: pointer.y,
        r2: 230 * 230,
        w: 1.1 * pointer.a,
      });

    /* 2 — dot grid, lit by the glows and the pointer */
    const yoff = (scrollSmooth * 0.3) % spacing;
    const xoff = (w % spacing) / 2;
    let n = 0;
    for (let i = 0; i < rows; i++) {
      const y = i * spacing - yoff;
      for (let j = 0; j < cols; j++) {
        const x = j * spacing + xoff;
        let g = 0;
        for (let l = 0; l < lights.length; l++) {
          const L = lights[l];
          const dx = x - L.x;
          const dy = y - L.y;
          const d2 = dx * dx + dy * dy;
          if (d2 < L.r2) {
            const f = 1 - d2 / L.r2;
            g += f * f * L.w;
          }
        }
        buckets[n++] =
          g < 0.02 ? 0 : Math.min(BUCKETS - 1, 1 + Math.floor(g * BUCKETS));
      }
    }
    const lit = mix(accent, WHITE, 0.35);
    for (let b = 0; b < BUCKETS; b++) {
      c.fillStyle =
        b === 0
          ? "rgba(255,255,255,0.055)"
          : rgba(lit, 0.08 + 0.6 * (b / (BUCKETS - 1)));
      const s = 1.2 + b * 0.11;
      for (let k = 0; k < n; k++) {
        if (buckets[k] !== b) continue;
        c.fillRect(
          (k % cols) * spacing + xoff - s / 2,
          Math.floor(k / cols) * spacing - yoff - s / 2,
          s,
          s,
        );
      }
    }

    /* 3 — embers */
    const moteColor = mix(accent, WHITE, 0.5);
    const span = h + 20;
    for (const m of motes) {
      if (dt > 0 && !reduced) {
        m.y -= (m.speed * m.z * dt) / h;
        if (m.y < -0.03) {
          m.y = 1.03;
          m.x = Math.random();
        }
      }
      const px = (m.x + Math.sin(t * 0.0003 + m.phase) * 0.015) * w;
      const py =
        ((((m.y * h - scrollSmooth * 0.22 * m.z) % span) + span) % span) - 10;
      const twinkle =
        (0.25 + 0.25 * Math.sin(t * 0.0012 * (0.5 + m.z) + m.phase)) *
        (0.4 + 0.6 * m.z);
      const r = m.r * (0.7 + 0.6 * m.z);
      c.fillStyle = rgba(moteColor, twinkle * 0.18);
      c.beginPath();
      c.arc(px, py, r * 3.2, 0, TAU);
      c.fill();
      c.fillStyle = rgba(moteColor, twinkle);
      c.beginPath();
      c.arc(px, py, r, 0, TAU);
      c.fill();
    }

    /* pointer spotlight */
    if (pointer.a > 0.01) {
      const g = c.createRadialGradient(
        pointer.x,
        pointer.y,
        0,
        pointer.x,
        pointer.y,
        260,
      );
      g.addColorStop(0, rgba(accent, 0.13 * pointer.a));
      g.addColorStop(1, rgba(accent, 0));
      c.fillStyle = g;
      c.fillRect(pointer.x - 260, pointer.y - 260, 520, 520);
    }

    c.globalCompositeOperation = "source-over";
  }

  const frame = (now: number) => {
    if (!running) return;
    const dt = last ? Math.min(64, now - last) : 16;
    last = now;
    draw(now, dt);
    raf = requestAnimationFrame(frame);
  };

  const onScroll = () => {
    scroll = window.scrollY;
    if (!running) draw(0, 0);
  };
  const onMove = (e: PointerEvent) => {
    if (e.pointerType === "touch") return;
    if (pointer.ta === 0) {
      pointer.x = e.clientX;
      pointer.y = e.clientY;
    }
    pointer.tx = e.clientX;
    pointer.ty = e.clientY;
    pointer.ta = 1;
  };
  const onLeave = () => {
    pointer.ta = 0;
  };

  const resizeObserver = new ResizeObserver(resize);
  resizeObserver.observe(canvas);
  const bodyObserver = new ResizeObserver(measureDoc);
  bodyObserver.observe(document.body);
  window.addEventListener("scroll", onScroll, { passive: true });
  window.addEventListener("pointermove", onMove, { passive: true });
  window.addEventListener("blur", onLeave);
  document.documentElement.addEventListener("pointerleave", onLeave);
  resize();

  return {
    start() {
      if (reduced) return draw(0, 0); // one still frame
      if (running) return;
      running = true;
      raf = requestAnimationFrame(frame);
    },
    /** redraw once (still mode) after the theme colour changed */
    refresh() {
      if (!running) draw(0, 0);
    },
    destroy() {
      running = false;
      cancelAnimationFrame(raf);
      resizeObserver.disconnect();
      bodyObserver.disconnect();
      window.removeEventListener("scroll", onScroll);
      window.removeEventListener("pointermove", onMove);
      window.removeEventListener("blur", onLeave);
      document.documentElement.removeEventListener("pointerleave", onLeave);
    },
  };
}

export default function CoreBackground({ bg = "#080808" }: { bg?: string }) {
  const probeRef = useRef<HTMLSpanElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const shadesRef = useRef<RGB[]>(shades(FALLBACK_BRAND));
  const engineRef = useRef<ReturnType<typeof createEngine> | null>(null);
  const [live, setLive] = useState(false);

  // Read the theme colour from `text-fg-brand` and keep it up to date when the
  // house/theme changes (HouseProvider flips data-house / data-theme on <html>).
  useEffect(() => {
    const probe = probeRef.current;
    if (!probe) return;
    const px = document.createElement("canvas");
    px.width = px.height = 1;
    const pctx = px.getContext("2d", { willReadFrequently: true });

    const read = () => {
      if (!pctx) return;
      // Drawing the computed colour to a 1px canvas converts oklch()/color-mix()/etc. to plain sRGB
      pctx.clearRect(0, 0, 1, 1);
      pctx.fillStyle = "#000";
      pctx.fillStyle = getComputedStyle(probe).color;
      pctx.fillRect(0, 0, 1, 1);
      const [r, g, b] = pctx.getImageData(0, 0, 1, 1).data;
      if (r + g + b === 0) return;
      shadesRef.current = shades([r, g, b]);
      engineRef.current?.refresh();
    };

    read();
    const observer = new MutationObserver(read);
    observer.observe(document.documentElement, {
      attributes: true,
      attributeFilter: ["data-house", "data-theme", "class", "style"],
    });
    return () => observer.disconnect();
  }, []);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const reducedMotion = window.matchMedia(
      "(prefers-reduced-motion: reduce)",
    ).matches;
    const engine = createEngine(canvas, {
      bg,
      getShades: () => shadesRef.current,
      reducedMotion,
    });
    engineRef.current = engine;
    engine.start();
    setLive(true);
    return () => {
      engine.destroy();
      engineRef.current = null;
    };
  }, [bg]);

  return (
    <div
      aria-hidden="true"
      className="pointer-events-none fixed inset-0 -z-10 overflow-hidden"
      style={{ backgroundColor: bg }}
    >
      {/* invisible probe: gives us the current value of your text-fg-brand colour */}
      <span ref={probeRef} className="absolute h-0 w-0 text-fg-brand" />

      <canvas
        ref={canvasRef}
        className={`block h-full w-full transition-opacity duration-[1400ms] ease-out motion-reduce:transition-none ${
          live ? "opacity-100" : "opacity-0"
        }`}
      />

      {/* soft vignette keeps text legible */}
      <div
        className="absolute inset-0"
        style={{
          background:
            "radial-gradient(ellipse 85% 75% at 50% 38%, transparent 38%, rgb(8 8 8 / 0.72) 100%)",
        }}
      />
    </div>
  );
}
