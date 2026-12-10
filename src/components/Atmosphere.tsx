"use client";

/**
 * Atmosphere – the fixed, full-screen backdrop behind the whole home page.
 *
 * No 3D, no per-frame canvas work:
 *  • Cloud textures are baked ONCE (tileable fractal noise → a few small PNG blobs, during idle time)
 *    and used as CSS masks, so the clouds are plain GPU-composited layers sliding sideways.
 *  • Stars, embers and candles are a few dozen DOM nodes driven by CSS keyframes / transforms.
 *  • Every colour is mixed from the theme variables (--brand / --fg-brand), so switching house
 *    recolours the mist, the glow, the embers and the candle halos instantly.
 *
 * Mount once inside the stacking-context parent (`isolate`) of the page, inside <SceneProvider>.
 */

import { useEffect, useMemo, useState, type CSSProperties } from "react";
import { motion, useTransform } from "motion/react";
import { Depth, mulberry32, useScene, vh, vw } from "./home-motion";

/* ───────────────────────── theme helpers ───────────────────────── */

const BRAND = "var(--brand, #c9a24a)";
/** `pct`% of the house colour mixed into `base`. */
export const mix = (pct: number, base: string) =>
  `color-mix(in oklab, ${BRAND} ${pct}%, ${base})`;

/* ───────────────────────── mist textures (baked once) ───────────────────────── */

export interface MistSet {
  soft: string;
  wisp: string;
  veil: string;
}

/** Tileable (horizontally) fractal value-noise → white PNG whose ALPHA is the cloud shape. */
function bake(
  size: number,
  seed: number,
  cells: number,
  lo: number,
  hi: number,
): Promise<string> {
  const rand = mulberry32(seed);
  const OCT = 5;
  const lattices: Float32Array[] = [];
  const freqs: number[] = [];
  for (let o = 0; o < OCT; o++) {
    const f = cells * 2 ** o;
    const l = new Float32Array(f * f);
    for (let i = 0; i < l.length; i++) l[i] = rand();
    lattices.push(l);
    freqs.push(f);
  }
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = size;
  const g = canvas.getContext("2d");
  if (!g) return Promise.reject(new Error("no 2d context"));
  const img = g.createImageData(size, size);
  const smooth = (t: number) => t * t * (3 - 2 * t);

  for (let y = 0; y < size; y++) {
    // vertical envelope: the band fades out softly at its top and bottom edge
    const env = Math.pow(Math.sin((Math.PI * (y + 0.5)) / size), 0.75);
    for (let x = 0; x < size; x++) {
      let n = 0;
      let amp = 0.5;
      let norm = 0;
      for (let o = 0; o < OCT; o++) {
        const f = freqs[o];
        const L = lattices[o];
        const fx = (x / size) * f;
        const fy = (y / size) * f;
        const x0 = Math.floor(fx);
        const y0 = Math.floor(fy);
        const tx = smooth(fx - x0);
        const ty = smooth(fy - y0);
        const x1 = (x0 + 1) % f; // wrap → seamless tile
        const y1 = (y0 + 1) % f;
        const a = L[y0 * f + x0];
        const b = L[y0 * f + x1];
        const c = L[y1 * f + x0];
        const d = L[y1 * f + x1];
        const top = a + (b - a) * tx;
        const bot = c + (d - c) * tx;
        n += amp * (top + (bot - top) * ty);
        norm += amp;
        amp *= 0.5;
      }
      n /= norm;
      const t = Math.min(1, Math.max(0, (n - lo) / (hi - lo)));
      const alpha = t * t * (3 - 2 * t) * env;
      const i = (y * size + x) * 4;
      img.data[i] = img.data[i + 1] = img.data[i + 2] = 255;
      img.data[i + 3] = Math.round(alpha * 255);
    }
  }
  g.putImageData(img, 0, 0);
  return new Promise((resolve) =>
    canvas.toBlob(
      (blob) =>
        resolve(
          blob ? URL.createObjectURL(blob) : canvas.toDataURL("image/png"),
        ),
      "image/png",
    ),
  );
}

const tick = () => new Promise<void>((r) => window.setTimeout(r, 16));
let mistPromise: Promise<MistSet | null> | null = null;

function loadMist(): Promise<MistSet | null> {
  if (!mistPromise) {
    mistPromise = new Promise((resolve) => {
      const run = async () => {
        try {
          const size = window.innerWidth < 768 ? 192 : 256;
          const soft = await bake(size, 11, 3, 0.4, 0.7);
          await tick();
          const wisp = await bake(size, 29, 4, 0.48, 0.7);
          await tick();
          const veil = await bake(size, 47, 2, 0.36, 0.76);
          resolve({ soft, wisp, veil });
        } catch {
          resolve(null);
        }
      };
      if (typeof window.requestIdleCallback === "function") {
        window.requestIdleCallback(() => void run(), { timeout: 1500 });
      } else {
        window.setTimeout(() => void run(), 250);
      }
    });
  }
  return mistPromise;
}

export function useMist(): MistSet | null {
  const [set, setSet] = useState<MistSet | null>(null);
  useEffect(() => {
    let live = true;
    loadMist().then((s) => {
      if (live) setSet(s);
    });
    return () => {
      live = false;
    };
  }, []);
  return set;
}

/**
 * One band of drifting cloud. `color` fills the baked shape, so it can be any CSS colour / gradient
 * (use `mix()` to tint it with the house colour). Place it inside an `absolute` parent with `overflow-hidden`.
 */
export function MistLayer({
  tex,
  color,
  opacity,
  duration,
  reverse = false,
  className = "",
}: {
  tex?: string;
  color: string;
  opacity: number;
  /** seconds for one full screen-width of drift */
  duration: number;
  reverse?: boolean;
  className?: string;
}) {
  const style: CSSProperties = {
    background: color,
    opacity: tex ? opacity : 0,
    transition: "opacity 2.6s ease",
    animationDuration: `${duration}s`,
    animationDirection: reverse ? "reverse" : "normal",
    WebkitMaskImage: tex ? `url(${tex})` : undefined,
    maskImage: tex ? `url(${tex})` : undefined,
    WebkitMaskSize: "50% 100%",
    maskSize: "50% 100%",
    WebkitMaskRepeat: "repeat-x",
    maskRepeat: "repeat-x",
  };
  return (
    <div
      aria-hidden="true"
      className={`hx-mist pointer-events-none absolute left-0 w-[200%] ${className}`}
      style={style}
    />
  );
}

/* ───────────────────────── stars ───────────────────────── */

export function Stars() {
  const [a, b] = useMemo(() => {
    const r = mulberry32(7);
    const make = (n: number) =>
      Array.from({ length: n }, () => {
        const big = r() > 0.82 ? 1 : 0;
        const x = (r() * 100).toFixed(1);
        const y = (r() * 66).toFixed(1);
        const o = (0.3 + r() * 0.6).toFixed(2);
        return `${x}vw ${y}vh 0 ${big}px rgba(255,255,255,${o})`;
      }).join(",");
    return [make(64), make(38)];
  }, []);
  return (
    <>
      <div
        className="hx-twinkle-a absolute left-0 top-0 h-px w-px"
        style={{ boxShadow: a }}
      />
      <div
        className="hx-twinkle-b absolute left-0 top-0 h-px w-px"
        style={{ boxShadow: b }}
      />
    </>
  );
}

/* ───────────────────────── embers ───────────────────────── */

const EMBERS = Array.from({ length: 26 }, (_, i) => {
  const r = mulberry32(300 + i * 7);
  return {
    left: (3 + r() * 94).toFixed(1),
    size: (1.5 + r() * 2.4).toFixed(1),
    dur: (16 + r() * 18).toFixed(1),
    delay: (-r() * 30).toFixed(1),
    sway: ((r() - 0.5) * 120).toFixed(0),
    op: (0.35 + r() * 0.55).toFixed(2),
  };
});

export function Embers() {
  return (
    <>
      {EMBERS.map((e, i) => (
        <span
          key={i}
          className={`hx-ember absolute bottom-[-4vh] rounded-full ${i % 2 ? "max-md:hidden" : ""}`}
          style={
            {
              left: `${e.left}%`,
              width: `${e.size}px`,
              height: `${e.size}px`,
              animationDuration: `${e.dur}s`,
              animationDelay: `${e.delay}s`,
              "--sway": `${e.sway}px`,
              "--op": e.op,
              background:
                "color-mix(in oklab, var(--fg-brand, #ffcf70) 72%, #fff)",
              boxShadow: `0 0 8px 1px color-mix(in oklab, ${BRAND} 70%, transparent)`,
            } as CSSProperties
          }
        />
      ))}
    </>
  );
}

/* ───────────────────────── floating candles ───────────────────────── */

/** x: % across · y: 0‒1 start height · d: depth (1 = nearest) · m: also shown on phones */
const CANDLES = [
  { x: 6, y: 0.2, d: 1, m: true },
  { x: 14, y: 0.58, d: 0.55, m: false },
  { x: 22, y: 0.86, d: 0.38, m: false },
  { x: 78, y: 0.1, d: 0.45, m: false },
  { x: 88, y: 0.44, d: 0.95, m: true },
  { x: 95, y: 0.76, d: 0.6, m: true },
  { x: 10, y: 0.38, d: 0.4, m: true },
  { x: 92, y: 0.64, d: 0.8, m: false },
  { x: 30, y: 0.95, d: 0.32, m: false },
  { x: 70, y: 0.3, d: 0.34, m: false },
  { x: 3, y: 0.05, d: 0.7, m: true },
  { x: 84, y: 0.9, d: 0.5, m: true },
] as const;

const CANDLE_GLOW = `radial-gradient(circle, color-mix(in oklab, ${mix(45, "#ffb454")} 40%, transparent) 0%, transparent 62%)`;

function Candle({ c }: { c: (typeof CANDLES)[number] }) {
  const { scrollY, reduce } = useScene();
  const rate = 0.12 + 0.55 * c.d; // nearer candles slide past faster
  const y = useTransform(scrollY, (s) => {
    const h = vh() * 1.3;
    const v = (((c.y * h - (reduce ? 0 : s) * rate) % h) + h) % h;
    return v - vh() * 0.15;
  });
  return (
    <motion.div
      className={`absolute top-0 ${c.m ? "" : "max-md:hidden"}`}
      style={{
        y,
        left: `${c.x}%`,
        fontSize: `${7 + 9 * c.d}px`,
        opacity: 0.3 + 0.55 * c.d,
      }}
    >
      <div
        className="hx-bob relative"
        style={{
          animationDuration: `${6 + c.d * 3}s`,
          animationDelay: `${(-c.d * 7).toFixed(1)}s`,
        }}
      >
        <span
          className="absolute block rounded-full"
          style={{
            width: "9em",
            height: "9em",
            left: "-4.1em",
            top: "-5.4em",
            background: CANDLE_GLOW,
          }}
        />
        <span
          className="hx-flame absolute block"
          style={{
            width: "0.5em",
            height: "1.1em",
            left: "0.15em",
            top: "-1.2em",
            borderRadius: "50% 50% 50% 50% / 65% 65% 35% 35%",
            background:
              "radial-gradient(ellipse at 50% 75%, #fff8e1 0%, #ffd98a 40%, #ff9d3c 72%, transparent 100%)",
            boxShadow: "0 0 .6em .1em rgba(255,176,70,.6)",
          }}
        />
        <span
          className="absolute block"
          style={{
            width: "1px",
            height: ".22em",
            left: "0.4em",
            top: "-0.12em",
            background: "#2a1a10",
          }}
        />
        <span
          className="block"
          style={{
            width: "0.8em",
            height: "3.2em",
            borderRadius: ".25em .25em .1em .1em",
            background: "linear-gradient(90deg, #8f8a78, #ece4cf 45%, #bdb59d)",
            boxShadow: "inset 0 .35em .3em -.15em rgba(255,214,150,.55)",
          }}
        />
      </div>
    </motion.div>
  );
}

function Candles() {
  return (
    <div
      className="absolute inset-0"
      style={{
        WebkitMaskImage:
          "linear-gradient(to bottom, transparent 0, #000 12%, #000 88%, transparent 100%)",
        maskImage:
          "linear-gradient(to bottom, transparent 0, #000 12%, #000 88%, transparent 100%)",
      }}
    >
      {CANDLES.map((c, i) => (
        <Candle key={i} c={c} />
      ))}
    </div>
  );
}

/* ───────────────────────── wand light (desktop only) ───────────────────────── */

function Lumos() {
  const { px, py, fine, reduce } = useScene();
  const x = useTransform(px, (v) => ((v + 1) / 2) * vw() - 320);
  const y = useTransform(py, (v) => ((v + 1) / 2) * vh() - 320);
  if (!fine || reduce) return null;
  return (
    <motion.div
      className="absolute left-0 top-0 h-[640px] w-[640px] rounded-full"
      style={{
        x,
        y,
        background: `radial-gradient(circle, color-mix(in oklab, ${BRAND} 17%, transparent) 0%, transparent 62%)`,
      }}
    />
  );
}

/* ───────────────────────── the backdrop ───────────────────────── */

export function Atmosphere() {
  const mist = useMist();
  const { progress } = useScene();
  // the horizon glow climbs as the story goes on
  const bloomY = useTransform(progress, [0, 0.55, 1], ["0%", "-22%", "-10%"]);
  const bloomOpacity = useTransform(progress, [0, 0.12, 1], [0.4, 0.85, 1]);

  return (
    <div
      aria-hidden="true"
      className="pointer-events-none fixed inset-x-0 top-0 -z-10 h-[100lvh] overflow-hidden bg-[#04050b]"
    >
      {/* night sky, warmed by the house colour towards the horizon */}
      <div
        className="absolute inset-0"
        style={{
          background: `linear-gradient(180deg, #02030a 0%, #060918 40%, ${mix(14, "#070a18")} 100%)`,
        }}
      />
      <motion.div
        className="absolute inset-x-[-20%] bottom-[-35%] h-[95%]"
        style={{
          y: bloomY,
          opacity: bloomOpacity,
          background: `radial-gradient(ellipse 60% 55% at 50% 100%, color-mix(in oklab, ${BRAND} 34%, transparent), transparent 70%)`,
        }}
      />

      <Stars />

      {/* three depths of drifting cloud */}
      <Depth span={0.04} className="absolute inset-0">
        <MistLayer
          tex={mist?.soft}
          className="top-[4%] h-[52%]"
          color={mix(42, "#242c4a")}
          opacity={0.5}
          duration={260}
        />
      </Depth>
      <Depth span={0.09} className="absolute inset-0 max-md:hidden">
        <MistLayer
          tex={mist?.wisp}
          className="top-[32%] h-[46%]"
          color={mix(14, "#9fb0d8")}
          opacity={0.3}
          duration={180}
          reverse
        />
      </Depth>
      <Depth span={0.16} className="absolute inset-0">
        <MistLayer
          tex={mist?.veil}
          className="bottom-[-6%] h-[56%]"
          color={mix(22, "#c7d2ee")}
          opacity={0.26}
          duration={125}
        />
      </Depth>

      <Embers />
      <Candles />
      <Lumos />

      {/* keeps the edges dark so copy always reads */}
      <div
        className="absolute inset-0"
        style={{
          background:
            "radial-gradient(ellipse at 50% 45%, transparent 35%, rgba(2,3,8,.75) 100%)",
        }}
      />
    </div>
  );
}

export default Atmosphere;
