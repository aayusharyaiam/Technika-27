"use client";

import {
  createContext,
  useContext,
  useEffect,
  useId,
  useMemo,
  useRef,
  useState,
  type CSSProperties,
  type ReactNode,
} from "react";
import Image from "next/image";
import { useReducedMotion } from "motion/react";
import {
  createFlameEngine,
  type FlameEngine,
  type FlameTone,
} from "./flame-engine";
import styles from "./goblet-backdrop.module.css";

export type { FlameTone } from "./flame-engine";

/* ──────────────────────────────────────────────────────────────────
   Flame mood: a tiny context so the cup, the flame and the hall's light
   all change together, without re-rendering the page that contains them.
   ────────────────────────────────────────────────────────────────── */

export interface FlameMood {
  tone: FlameTone;
  erupting: boolean;
  /** Index into the engine's SHAPES (calm, surge, ember, whirl). */
  variant: number;
}

/**
 * The flame's repertoire. It walks this list, spending 3 to 4 seconds on each
 * step, and morphs smoothly between them. Edit freely.
 */
export const FLAME_CYCLE: readonly FlameMood[] = [
  { tone: "blue", erupting: false, variant: 0 }, // calm spirit-fire
  { tone: "blue", erupting: false, variant: 3 }, // tight whirl
  { tone: "blue", erupting: true, variant: 1 }, // surge
  { tone: "red", erupting: true, variant: 2 }, // a name is chosen: the flame turns red
];

const PHASE_MS = { min: 3000, max: 4000 } as const;

const FlameContext = createContext<FlameMood | null>(null);

export function useFlameMood(): FlameMood | null {
  return useContext(FlameContext);
}

/**
 * Wrap a page in this and every GobletChalice / GobletBackdrop inside it
 * follows the same flame. Pass `override` to force a mood (for example while
 * the Cast button is hovered); the cycle keeps its place underneath.
 */
export function FlameProvider({
  children,
  override = null,
}: {
  children: ReactNode;
  override?: FlameMood | null;
}) {
  const reduced = useReducedMotion() === true;
  const [step, setStep] = useState(0);

  useEffect(() => {
    if (reduced) return;
    let timer: ReturnType<typeof setTimeout>;
    const schedule = () => {
      timer = setTimeout(
        () => {
          setStep((s) => (s + 1) % FLAME_CYCLE.length);
          schedule();
        },
        PHASE_MS.min + Math.random() * (PHASE_MS.max - PHASE_MS.min),
      );
    };
    schedule();
    return () => clearTimeout(timer);
  }, [reduced]);

  const base = FLAME_CYCLE[reduced ? 0 : step];
  const tone = override ? override.tone : base.tone;
  const erupting = override ? override.erupting : base.erupting;
  const variant = override ? override.variant : base.variant;
  const value = useMemo<FlameMood>(
    () => ({ tone, erupting, variant }),
    [tone, erupting, variant],
  );

  return (
    <FlameContext.Provider value={value}>{children}</FlameContext.Provider>
  );
}

/* ──────────────────────────────────────────────────────────────────
   The goblet: a gnarled wooden cup carved with a Gothic arcade, on a trunk
   stem and spreading roots. Pre-rendered from scripts/goblet, so the detail
   costs nothing per frame. Only the flame and its light are live.
   All layers share one 280 x 540 frame.
   ────────────────────────────────────────────────────────────────── */

const GOBLET_ART = { width: 672, height: 1296, unoptimized: true, draggable: false } as const;

export function GobletChalice({
  compact = false,
  flameTone,
  erupting,
}: {
  compact?: boolean;
  /** Omit to follow the surrounding <FlameProvider>. */
  flameTone?: FlameTone;
  erupting?: boolean;
}) {
  const reduced = useReducedMotion() === true;
  const mood = useFlameMood();
  const id = `gc${useId().replace(/[^a-zA-Z0-9]/g, "")}`;
  const rootRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const engineRef = useRef<FlameEngine | null>(null);

  const tone: FlameTone = flameTone ?? mood?.tone ?? "blue";
  const surge = erupting ?? mood?.erupting ?? false;
  const variant = mood?.variant ?? 0;
  const stateRef = useRef({ tone, erupting: surge, variant });

  useEffect(() => {
    const canvas = canvasRef.current;
    const root = rootRef.current;
    if (!canvas || !root) return;
    const engine = createFlameEngine(canvas, root, () => stateRef.current);
    engineRef.current = engine;
    if (reduced) engine.renderStatic();
    else engine.start();
    return () => {
      engine.destroy();
      engineRef.current = null;
    };
  }, [reduced]);

  useEffect(() => {
    stateRef.current = { tone, erupting: surge, variant };
    if (reduced) engineRef.current?.renderStatic();
  }, [tone, surge, variant, reduced]);

  const ref = (name: string) => `url(#${id}-${name})`;
  const fire = (opacity: number): CSSProperties => ({
    stopColor: "rgb(var(--fire))",
    stopOpacity: opacity,
  });

  return (
    <div
      ref={rootRef}
      aria-hidden="true"
      className={`${styles.chalice} ${compact ? styles.chaliceCompact : ""}`}
    >
      <div className={styles.halo} data-flicker />
      <div className={styles.floor} data-flicker />

      {/* Age Line, far half. Plain strokes (no SVG filter) so it can pulse cheaply. */}
      <svg
        className={`${styles.layer} ${styles.ring}`}
        viewBox="0 0 280 540"
        fill="none"
      >
        <g style={{ color: "var(--brand)" }} strokeLinecap="round">
          <path
            d="M4 516 A136 19 0 0 1 276 516"
            stroke="currentColor"
            strokeWidth="11"
            opacity="0.14"
          />
          <path
            d="M4 516 A136 19 0 0 1 276 516"
            stroke="currentColor"
            strokeWidth="5"
            opacity="0.3"
          />
          <path
            d="M4 516 A136 19 0 0 1 276 516"
            stroke="currentColor"
            strokeWidth="1.6"
          />
        </g>
      </svg>

      {/* Far wall of the cup, behind the flame. */}
      <Image {...GOBLET_ART} alt="" src="/goblet/goblet-inside.webp" priority className={`${styles.layer} ${styles.art}`} />

      {/* Dynamic, back: the flame's light filling the cup. */}
      <svg
        data-flicker
        className={`${styles.layer} ${styles.glow}`}
        viewBox="0 0 280 540"
        fill="none"
      >
        <defs>
          <radialGradient id={`${id}-inner`} cx="0.5" cy="0.25" r="0.85">
            <stop offset="0" style={fire(1)} />
            <stop offset="0.55" style={fire(0.45)} />
            <stop offset="1" style={fire(0.12)} />
          </radialGradient>
        </defs>
        <ellipse cx="140" cy="215" rx="71" ry="12.2" fill={ref("inner")} />
      </svg>

      <canvas ref={canvasRef} className={styles.flame} />

      {/* Everything in front of the flame, then the flame's light on the carving. */}
      <Image {...GOBLET_ART} alt="" src="/goblet/goblet.webp" priority className={`${styles.layer} ${styles.art}`} />
      <div className={`${styles.layer} ${styles.glow} ${styles.firelight}`} data-flicker />

      {/* Age Line, near half. */}
      <svg
        className={`${styles.layer} ${styles.ring}`}
        viewBox="0 0 280 540"
        fill="none"
      >
        <g style={{ color: "var(--brand)" }} strokeLinecap="round">
          <path
            d="M4 516 A136 19 0 0 0 276 516"
            stroke="currentColor"
            strokeWidth="11"
            opacity="0.14"
          />
          <path
            d="M4 516 A136 19 0 0 0 276 516"
            stroke="currentColor"
            strokeWidth="5"
            opacity="0.3"
          />
          <path
            d="M4 516 A136 19 0 0 0 276 516"
            stroke="currentColor"
            strokeWidth="1.8"
          />
        </g>
      </svg>
    </div>
  );
}

/* ──────────────────────────────────────────────────────────────────
   Great Hall backdrop
   Floating candles, dust in the candlelight, leaded gothic windows, house
   banners. Pointer + scroll parallax is written straight to the DOM
   (no React state, no per-frame renders).
   ────────────────────────────────────────────────────────────────── */

interface CandleSpec {
  x: string;
  y: string;
  s: number;
  far: boolean;
  dur: number;
  delay: number;
  flicker: number;
}

const CANDLES: CandleSpec[] = [
  {
    x: "6%",
    y: "20%",
    s: 1.0,
    far: false,
    dur: 7.2,
    delay: -1.2,
    flicker: 2.3,
  },
  {
    x: "14%",
    y: "9%",
    s: 0.62,
    far: true,
    dur: 8.4,
    delay: -3.4,
    flicker: 1.9,
  },
  {
    x: "22%",
    y: "28%",
    s: 0.5,
    far: true,
    dur: 9.1,
    delay: -5.1,
    flicker: 2.6,
  },
  {
    x: "31%",
    y: "7%",
    s: 0.88,
    far: false,
    dur: 6.6,
    delay: -2.2,
    flicker: 2.1,
  },
  {
    x: "45%",
    y: "4%",
    s: 0.48,
    far: true,
    dur: 8.8,
    delay: -6.3,
    flicker: 1.7,
  },
  {
    x: "68%",
    y: "5%",
    s: 1.05,
    far: false,
    dur: 7.5,
    delay: -4.4,
    flicker: 2.0,
  },
  {
    x: "88%",
    y: "9%",
    s: 0.84,
    far: false,
    dur: 6.9,
    delay: -5.6,
    flicker: 1.8,
  },
  {
    x: "95%",
    y: "30%",
    s: 1.1,
    far: false,
    dur: 8.1,
    delay: -1.8,
    flicker: 2.2,
  },
  // Everything below is hidden on phones (see .candleExtra in the CSS).
  {
    x: "57%",
    y: "10%",
    s: 0.58,
    far: true,
    dur: 7.9,
    delay: -0.7,
    flicker: 2.4,
  },
  {
    x: "78%",
    y: "23%",
    s: 0.56,
    far: true,
    dur: 9.3,
    delay: -2.9,
    flicker: 2.7,
  },
  {
    x: "9%",
    y: "54%",
    s: 0.62,
    far: true,
    dur: 9.0,
    delay: -3.7,
    flicker: 2.5,
  },
  {
    x: "92%",
    y: "60%",
    s: 0.68,
    far: true,
    dur: 8.2,
    delay: -4.9,
    flicker: 1.9,
  },
  {
    x: "3%",
    y: "78%",
    s: 0.9,
    far: false,
    dur: 7.7,
    delay: -2.5,
    flicker: 2.3,
  },
  {
    x: "97%",
    y: "82%",
    s: 0.8,
    far: false,
    dur: 8.6,
    delay: -6.0,
    flicker: 2.0,
  },
];
const PHONE_CANDLES = 8;

const ARCHES = [0, 1, 2, 3, 4].map((i) => {
  const w = 190;
  const x = 90 + i * 280;
  const top = 150;
  return {
    outer: `M${x} 900 V${top + 110} Q${x} ${top + 18} ${x + w / 2} ${top} Q${x + w} ${top + 18} ${x + w} ${top + 110} V900 Z`,
    mullion: `M${x + w / 2} ${top + 70} V900 M${x + 18} ${top + 130} Q${x + w / 2} ${top + 60} ${x + w - 18} ${top + 130}`,
  };
});

function Candle({ c, extra }: { c: CandleSpec; extra: boolean }) {
  const vars = {
    "--x": c.x,
    "--y": c.y,
    "--s": c.s,
    "--dur": `${c.dur}s`,
    "--delay": `${c.delay}s`,
    "--flicker": `${c.flicker}s`,
  } as CSSProperties;
  return (
    <div
      className={`${styles.candle} ${c.far ? styles.candleFar : ""} ${extra ? styles.candleExtra : ""}`}
      style={vars}
    >
      <div className={styles.candleHalo} />
      <svg className={styles.candleSvg} viewBox="0 0 24 80">
        <path
          d="M6 28 H18 V76 Q18 79 15 79 H9 Q6 79 6 76 Z"
          fill="url(#gb-wax)"
        />
        <path
          d="M6 28 H11 V38 Q11 41 9 41 Q7 41 6.6 37 Z"
          fill="#fff6dc"
          opacity="0.55"
        />
        <ellipse cx="12" cy="28" rx="6" ry="2" fill="#f6ecd0" />
        <path
          d="M12 28 V22.5"
          stroke="#2a1a10"
          strokeWidth="1"
          strokeLinecap="round"
        />
      </svg>
      {/* Its own layer, so the lick is animated by the compositor instead of repainting. */}
      <svg className={`${styles.candleSvg} ${styles.candleFlame}`} viewBox="0 0 24 80">
          <path
            d="M12 4 C16.4 10 17.2 16 12 22.4 C6.8 16 7.6 10 12 4 Z"
            fill="url(#gb-flame)"
          />
          <path
            d="M12 12 C13.8 14.6 13.8 17.6 12 20.4 C10.2 17.6 10.2 14.6 12 12 Z"
            fill="#fffdf2"
            opacity="0.9"
          />
      </svg>
    </div>
  );
}

/* ──────────────────────────────────────────────────────────────────
   Dust in the candlelight. Pure CSS: three layers of motes drift upward at
   different speeds. Each layer is 200% of the screen tall and holds its motes
   twice (once per half), so sliding it up by exactly 50% loops seamlessly.
   The browser's compositor does all the work; JavaScript does nothing per frame.
   ────────────────────────────────────────────────────────────────── */

const frac = (v: number) => v - Math.floor(v);

const MOTE_LANES = [
  { n: 14, dur: 74, breathe: 7, size: 1.7, alpha: 0.5 },
  { n: 12, dur: 54, breathe: 5.5, size: 2.5, alpha: 0.6 },
  { n: 9, dur: 40, breathe: 6.5, size: 3.5, alpha: 0.7 },
].map((lane, l) => ({
  ...lane,
  dots: Array.from({ length: lane.n }, (_, i) => ({
    x: frac(i * 0.61803 + l * 0.37) * 100,
    y: frac(i * 0.75488 + l * 0.21) * 50,
    cool: (i + l) % 4 === 0,
  })),
}));

function Motes() {
  return (
    <>
      {MOTE_LANES.map((lane, l) => (
        <div
          key={l}
          className={styles.moteLane}
          style={
            {
              "--dur": `${lane.dur}s`,
              "--breathe": `${lane.breathe}s`,
              "--r": `${lane.size}px`,
              "--a": lane.alpha,
            } as CSSProperties
          }
        >
          {[0, 50].flatMap((offset) =>
            lane.dots.map((d, i) => (
              <span
                key={`${offset}-${i}`}
                className={`${styles.mote} ${d.cool ? styles.moteCool : ""}`}
                style={{ left: `${d.x}%`, top: `${d.y + offset}%` }}
              />
            )),
          )}
        </div>
      ))}
    </>
  );
}

export function GobletBackdrop({ flameTone }: { flameTone?: FlameTone }) {
  const reduced = useReducedMotion() === true;
  const mood = useFlameMood();
  const tone: FlameTone = flameTone ?? mood?.tone ?? "blue";
  const farRef = useRef<HTMLDivElement>(null);
  const nearRef = useRef<HTMLDivElement>(null);

  /* Parallax: far and near candle layers drift against pointer and scroll. */
  useEffect(() => {
    if (reduced) return;
    const far = farRef.current;
    const near = nearRef.current;
    if (!far || !near) return;
    const fine = window.matchMedia("(pointer: fine)").matches;
    let tx = 0;
    let ty = 0;
    let cx = 0;
    let cy = 0;
    let sy = window.scrollY;
    let raf = 0;

    const tick = () => {
      raf = 0;
      cx += (tx - cx) * 0.08;
      cy += (ty - cy) * 0.08;
      far.style.transform = `translate3d(${(-cx * 10).toFixed(2)}px, ${(cy * 8 - Math.min(sy * 0.06, 65)).toFixed(2)}px, 0)`;
      near.style.transform = `translate3d(${(-cx * 22).toFixed(2)}px, ${(cy * 16 - Math.min(sy * 0.14, 140)).toFixed(2)}px, 0)`;
      if (Math.abs(tx - cx) > 0.002 || Math.abs(ty - cy) > 0.002) {
        raf = requestAnimationFrame(tick);
      }
    };
    const kick = () => {
      if (!raf) raf = requestAnimationFrame(tick);
    };
    const onMove = (e: PointerEvent) => {
      if (e.pointerType !== "mouse") return;
      tx = (e.clientX / window.innerWidth - 0.5) * 2;
      ty = (e.clientY / window.innerHeight - 0.5) * 2;
      kick();
    };
    const onScroll = () => {
      sy = window.scrollY;
      kick();
    };

    if (fine) window.addEventListener("pointermove", onMove, { passive: true });
    window.addEventListener("scroll", onScroll, { passive: true });
    kick();
    return () => {
      if (fine) window.removeEventListener("pointermove", onMove);
      window.removeEventListener("scroll", onScroll);
      if (raf) cancelAnimationFrame(raf);
    };
  }, [reduced]);

  const farCandles = CANDLES.map((c, i) => ({ c, i })).filter(({ c }) => c.far);
  const nearCandles = CANDLES.map((c, i) => ({ c, i })).filter(
    ({ c }) => !c.far,
  );
  const toneClass =
    tone === "pink" ? styles.tonePink : tone === "red" ? styles.toneRed : "";

  return (
    <div aria-hidden="true" className={`${styles.backdrop} ${toneClass}`}>
      <svg
        width="0"
        height="0"
        style={{ position: "absolute" }}
        focusable="false"
      >
        <defs>
          <linearGradient id="gb-wax" x1="0" y1="0" x2="1" y2="0">
            <stop offset="0" stopColor="#bfae86" />
            <stop offset="0.35" stopColor="#f6ecd0" />
            <stop offset="1" stopColor="#a8956a" />
          </linearGradient>
          <linearGradient id="gb-flame" x1="0" y1="1" x2="0" y2="0">
            <stop offset="0" stopColor="#ff8a1e" />
            <stop offset="0.55" stopColor="#ffc552" />
            <stop offset="1" stopColor="#fff1b8" />
          </linearGradient>
          <linearGradient id="gb-moon" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0" stopColor="#9db4ff" stopOpacity="0.1" />
            <stop offset="1" stopColor="#9db4ff" stopOpacity="0" />
          </linearGradient>
          {/* Leaded diamond panes, as in the Great Hall's windows. */}
          <pattern
            id="gb-lattice"
            width="30"
            height="30"
            patternUnits="userSpaceOnUse"
            patternTransform="rotate(45)"
          >
            <path
              d="M0 0 H30 M0 0 V30"
              stroke="rgba(170,190,230,0.07)"
              strokeWidth="1.2"
            />
          </pattern>
        </defs>
      </svg>

      <div className={styles.washBlue} />
      <div className={styles.washRed} />
      <div className={styles.washPink} />
      <div className={styles.houseWash} />

      <svg
        className={styles.arches}
        viewBox="0 0 1440 900"
        preserveAspectRatio="xMidYMax slice"
      >
        {ARCHES.map((a, i) => (
          <g key={i}>
            <path
              d={a.outer}
              fill="url(#gb-moon)"
              stroke="rgba(148,163,184,0.07)"
              strokeWidth="2"
            />
            <path d={a.outer} fill="url(#gb-lattice)" />
            <path
              d={a.mullion}
              fill="none"
              stroke="rgba(148,163,184,0.06)"
              strokeWidth="1.5"
            />
          </g>
        ))}
      </svg>

      <div ref={farRef} className={styles.parallax}>
        {farCandles.map(({ c, i }) => (
          <Candle key={i} c={c} extra={i >= PHONE_CANDLES} />
        ))}
      </div>

      <Motes />

      <div ref={nearRef} className={styles.parallax}>
        {nearCandles.map(({ c, i }) => (
          <Candle key={i} c={c} extra={i >= PHONE_CANDLES} />
        ))}
      </div>

      <div className={`${styles.banner} ${styles.bannerLeft}`}>
        <div className={styles.bannerRod} />
        <div className={styles.bannerCloth} />
      </div>
      <div className={`${styles.banner} ${styles.bannerRight}`}>
        <div className={styles.bannerRod} />
        <div className={styles.bannerCloth} />
      </div>

      <div className={styles.vignette} />
    </div>
  );
}
