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
   Goblet geometry (viewBox 280 x 540). The cup follows the film prop:
   a wide ogive bowl, a short neck, a Gothic knop with pointed-arch niches
   and pinnacles, a bronze stem, and a lobed petal foot on a stone plinth.
   ────────────────────────────────────────────────────────────────── */

const BOWL =
  "M62 215 C60 272 90 320 121 337 L121 342 L159 342 L159 337 C190 320 220 272 218 215 A78 15 0 0 1 62 215 Z";
const NECK_CAP =
  "M113 340 H167 Q170 340 170 343 V350 Q170 353 167 353 H113 Q110 353 110 350 V343 Q110 340 113 340 Z";
const KNOP = "M104 352 H176 L181 364 V408 L176 420 H104 L99 408 V364 Z";
const PINNACLES =
  "M99 366 L104 334 L109 352 Z M117 354 L121 340 L125 352 Z M155 352 L159 340 L163 354 Z M171 352 L176 334 L181 366 Z";
const COLLAR = "M96 420 H184 Q187 425 184 430 H96 Q93 425 96 420 Z";
const STEM = "M121 430 H159 L162 450 H118 Z";
const NICHES = [108, 132, 156].map(
  (x) =>
    `M${x} 406 V380 Q${x} 369 ${x + 8} 364 Q${x + 16} 369 ${x + 16} 380 V406 Z`,
);

/** An ellipse whose edge scallops into petals. */
function lobedEllipse(
  cx: number,
  cy: number,
  rx: number,
  ry: number,
  lobes: number,
  depth: number,
): string {
  const n = 96;
  let d = "";
  for (let i = 0; i < n; i++) {
    const a = (i / n) * Math.PI * 2;
    const k = 1 + depth * Math.cos(a * lobes);
    const x = cx + Math.cos(a) * rx * k;
    const y = cy + Math.sin(a) * ry * k;
    d += `${i === 0 ? "M" : "L"}${x.toFixed(2)} ${y.toFixed(2)} `;
  }
  return `${d}Z`;
}

const FOOT_TIERS = [
  { cy: 478, rx: 90, ry: 13, th: 10, lobes: 10, depth: 0.065 },
  { cy: 463, rx: 66, ry: 10, th: 8, lobes: 10, depth: 0.06 },
  { cy: 452, rx: 46, ry: 8, th: 6, lobes: 10, depth: 0.05 },
].map((t) => ({
  ...t,
  top: lobedEllipse(140, t.cy, t.rx, t.ry, t.lobes, t.depth),
  sides: Array.from({ length: Math.ceil(t.th / 1.5) + 1 }, (_, k) =>
    lobedEllipse(
      140,
      t.cy + Math.min(t.th, k * 1.5),
      t.rx,
      t.ry,
      t.lobes,
      t.depth,
    ),
  ).reverse(),
}));

const PLINTH_SIDE = "M28 498 V516 A112 16 0 0 0 252 516 V498 Z";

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
      <div className={styles.halo} />
      <div className={styles.floor} />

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

      {/* Static art, back: the far rim and the cup's interior. Never repainted. */}
      <svg
        className={`${styles.layer} ${styles.art}`}
        viewBox="0 0 280 540"
        fill="none"
      >
        <defs>
          <linearGradient
            id={`${id}-rim`}
            x1="62"
            y1="0"
            x2="218"
            y2="0"
            gradientUnits="userSpaceOnUse"
          >
            <stop offset="0" stopColor="#23251c" />
            <stop offset="0.3" stopColor="#6a6b58" />
            <stop offset="0.62" stopColor="#7d7e69" />
            <stop offset="1" stopColor="#1f2018" />
          </linearGradient>
        </defs>
        <ellipse
          cx="140"
          cy="215"
          rx="78"
          ry="15"
          fill={ref("rim")}
          stroke="#0c0d09"
          strokeWidth="1.2"
        />
        <ellipse cx="140" cy="215" rx="71" ry="12.2" fill="#04060a" />
      </svg>

      {/* Dynamic, back: the flame's light filling the cup. */}
      <svg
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

      {/* Static art, front: everything below the lip. Filters here run once. */}
      <svg
        className={`${styles.layer} ${styles.art}`}
        viewBox="0 0 280 540"
        fill="none"
      >
        <defs>
          {/* Pitted, weathered cast stone for the bowl. */}
          <filter
            id={`${id}-stone`}
            x="0"
            y="0"
            width="100%"
            height="100%"
            colorInterpolationFilters="sRGB"
          >
            <feTurbulence
              type="fractalNoise"
              baseFrequency="0.05"
              numOctaves="2"
              seed="3"
              result="warp"
            />
            <feDisplacementMap
              in="SourceGraphic"
              in2="warp"
              scale="3.5"
              xChannelSelector="R"
              yChannelSelector="G"
              result="rough"
            />
            <feTurbulence
              type="fractalNoise"
              baseFrequency="0.9"
              numOctaves="4"
              seed="7"
              result="pits"
            />
            <feDiffuseLighting
              in="pits"
              surfaceScale="1.9"
              diffuseConstant="1.05"
              lightingColor="#f2eee2"
              result="lit"
            >
              <feDistantLight azimuth="235" elevation="50" />
            </feDiffuseLighting>
            <feComposite
              in="rough"
              in2="lit"
              operator="arithmetic"
              k1="1.0"
              k2="0"
              k3="0"
              k4="0"
              result="shaded"
            />
            <feTurbulence
              type="fractalNoise"
              baseFrequency="0.018 0.03"
              numOctaves="3"
              seed="11"
              result="mott"
            />
            <feColorMatrix
              in="mott"
              type="matrix"
              values="0 0 0 0 0.09  0 0 0 0 0.11  0 0 0 0 0.06  0 0 0 -2.4 1.3"
              result="blotch"
            />
            <feComposite
              in="blotch"
              in2="shaded"
              operator="over"
              result="patina"
            />
            <feComposite in="patina" in2="rough" operator="in" />
          </filter>
          {/* Warm tooled bronze for the knop, stem and foot. */}
          <filter
            id={`${id}-bronze`}
            x="0"
            y="0"
            width="100%"
            height="100%"
            colorInterpolationFilters="sRGB"
          >
            <feTurbulence
              type="fractalNoise"
              baseFrequency="0.04"
              numOctaves="2"
              seed="9"
              result="warp"
            />
            <feDisplacementMap
              in="SourceGraphic"
              in2="warp"
              scale="2.4"
              xChannelSelector="R"
              yChannelSelector="G"
              result="rough"
            />
            <feTurbulence
              type="fractalNoise"
              baseFrequency="0.42"
              numOctaves="3"
              seed="5"
              result="pits"
            />
            <feDiffuseLighting
              in="pits"
              surfaceScale="1.5"
              diffuseConstant="1.0"
              lightingColor="#f4ead4"
              result="lit"
            >
              <feDistantLight azimuth="235" elevation="52" />
            </feDiffuseLighting>
            <feComposite
              in="rough"
              in2="lit"
              operator="arithmetic"
              k1="1.0"
              k2="0"
              k3="0"
              k4="0"
              result="shaded"
            />
            <feTurbulence
              type="fractalNoise"
              baseFrequency="0.03 0.05"
              numOctaves="3"
              seed="17"
              result="mott"
            />
            <feColorMatrix
              in="mott"
              type="matrix"
              values="0 0 0 0 0.12  0 0 0 0 0.08  0 0 0 0 0.03  0 0 0 -2.2 1.2"
              result="blotch"
            />
            <feComposite
              in="blotch"
              in2="shaded"
              operator="over"
              result="patina"
            />
            <feComposite in="patina" in2="rough" operator="in" />
          </filter>
          <filter
            id={`${id}-granite`}
            x="0"
            y="0"
            width="100%"
            height="100%"
            colorInterpolationFilters="sRGB"
          >
            <feTurbulence
              type="fractalNoise"
              baseFrequency="0.8"
              numOctaves="3"
              seed="3"
              result="pits"
            />
            <feDiffuseLighting
              in="pits"
              surfaceScale="1.4"
              diffuseConstant="1.0"
              lightingColor="#dfe8f5"
              result="lit"
            >
              <feDistantLight azimuth="235" elevation="55" />
            </feDiffuseLighting>
            <feComposite
              in="SourceGraphic"
              in2="lit"
              operator="arithmetic"
              k1="1.1"
              k2="0"
              k3="0"
              k4="0"
              result="shaded"
            />
            <feComposite in="shaded" in2="SourceAlpha" operator="in" />
          </filter>
          <filter
            id={`${id}-soft`}
            x="-30%"
            y="-300%"
            width="160%"
            height="700%"
          >
            <feGaussianBlur stdDeviation="4" />
          </filter>

          <linearGradient
            id={`${id}-bowl`}
            x1="60"
            y1="0"
            x2="220"
            y2="0"
            gradientUnits="userSpaceOnUse"
          >
            <stop offset="0" stopColor="#191a14" />
            <stop offset="0.18" stopColor="#403f30" />
            <stop offset="0.42" stopColor="#6f6a54" />
            <stop offset="0.64" stopColor="#5b5744" />
            <stop offset="0.86" stopColor="#2f2e22" />
            <stop offset="1" stopColor="#11110b" />
          </linearGradient>
          <linearGradient
            id={`${id}-bowl-fall`}
            x1="0"
            y1="215"
            x2="0"
            y2="342"
            gradientUnits="userSpaceOnUse"
          >
            <stop offset="0" stopColor="#000" stopOpacity="0" />
            <stop offset="0.7" stopColor="#000" stopOpacity="0.25" />
            <stop offset="1" stopColor="#000" stopOpacity="0.6" />
          </linearGradient>
          <linearGradient
            id={`${id}-bronze-h`}
            x1="96"
            y1="0"
            x2="184"
            y2="0"
            gradientUnits="userSpaceOnUse"
          >
            <stop offset="0" stopColor="#241a0e" />
            <stop offset="0.3" stopColor="#74592f" />
            <stop offset="0.55" stopColor="#5a4623" />
            <stop offset="1" stopColor="#1a1208" />
          </linearGradient>
          <linearGradient
            id={`${id}-foot`}
            x1="50"
            y1="0"
            x2="230"
            y2="0"
            gradientUnits="userSpaceOnUse"
          >
            <stop offset="0" stopColor="#21170b" />
            <stop offset="0.35" stopColor="#6a5129" />
            <stop offset="0.6" stopColor="#58441f" />
            <stop offset="1" stopColor="#190f06" />
          </linearGradient>
          <linearGradient
            id={`${id}-foot-side`}
            x1="50"
            y1="0"
            x2="230"
            y2="0"
            gradientUnits="userSpaceOnUse"
          >
            <stop offset="0" stopColor="#180f06" />
            <stop offset="0.4" stopColor="#4b3819" />
            <stop offset="1" stopColor="#120b04" />
          </linearGradient>
          <linearGradient
            id={`${id}-plinth`}
            x1="28"
            y1="0"
            x2="252"
            y2="0"
            gradientUnits="userSpaceOnUse"
          >
            <stop offset="0" stopColor="#0e1119" />
            <stop offset="0.4" stopColor="#2c3344" />
            <stop offset="1" stopColor="#0a0c12" />
          </linearGradient>
          <linearGradient
            id={`${id}-plinth-top`}
            x1="0"
            y1="482"
            x2="0"
            y2="514"
            gradientUnits="userSpaceOnUse"
          >
            <stop offset="0" stopColor="#4a546b" />
            <stop offset="1" stopColor="#1b2030" />
          </linearGradient>
        </defs>

        {/* Plinth and the contact shadow under the foot. */}
        <g filter={ref("granite")}>
          <path d={PLINTH_SIDE} fill={ref("plinth")} />
          <ellipse
            cx="140"
            cy="498"
            rx="112"
            ry="16"
            fill={ref("plinth-top")}
          />
        </g>
        <ellipse
          cx="140"
          cy="498"
          rx="112"
          ry="16"
          stroke="rgba(190,205,235,0.3)"
          strokeWidth="1"
        />
        <ellipse
          cx="140"
          cy="499"
          rx="98"
          ry="11"
          fill="#000"
          opacity="0.6"
          filter={ref("soft")}
        />

        {/* Petal foot, lowest tier first. Side walls are stacked copies of the outline. */}
        <g filter={ref("bronze")}>
          {FOOT_TIERS.map((t, i) => (
            <g key={i}>
              {t.sides.map((d, k) => (
                <path key={k} d={d} fill={ref("foot-side")} />
              ))}
              <path d={t.top} fill={ref("foot")} />
              <path d={t.top} stroke="rgba(0,0,0,0.5)" strokeWidth="1" />
            </g>
          ))}
        </g>

        {/* Stem, collar, knop. */}
        <g filter={ref("bronze")}>
          <path d={STEM} fill={ref("bronze-h")} />
          <path
            d="M121 438 H159 M120 444 H160"
            stroke="rgba(0,0,0,0.55)"
            strokeWidth="1.6"
          />
          <path d={COLLAR} fill={ref("bronze-h")} />
          <path d={PINNACLES} fill={ref("bronze-h")} />
          <path d={KNOP} fill={ref("bronze-h")} />
          <path
            d="M99 362 H181 M99 412 H181 M128 366 V408 M152 366 V408"
            stroke="rgba(0,0,0,0.6)"
            strokeWidth="1.8"
          />
          {NICHES.map((d, i) => (
            <g key={i}>
              <path d={d} fill="#150f07" />
              <path d={d} stroke="rgba(255,226,170,0.32)" strokeWidth="1" />
              <path
                d={`M${108 + i * 24 + 8} 366 V406`}
                stroke="rgba(255,226,170,0.16)"
                strokeWidth="1"
              />
            </g>
          ))}
          <path d={NECK_CAP} fill={ref("bronze-h")} />
        </g>

        {/* The bowl. */}
        <g filter={ref("stone")}>
          <path d={BOWL} fill={ref("bowl")} />
          <path d={BOWL} fill={ref("bowl-fall")} />
          <path
            d="M63 229 Q140 247 217 229"
            stroke="rgba(0,0,0,0.5)"
            strokeWidth="2.4"
          />
          <path
            d="M63 232 Q140 250 217 232"
            stroke="rgba(255,255,255,0.1)"
            strokeWidth="1"
          />
        </g>
        <path d={BOWL} stroke="#0b0c08" strokeWidth="1.3" />
      </svg>

      {/* Dynamic, front: the flame's light on the metal and stone. */}
      <svg
        className={`${styles.layer} ${styles.glow}`}
        viewBox="0 0 280 540"
        fill="none"
      >
        <defs>
          <clipPath id={`${id}-sil`}>
            <path d={BOWL} />
            <path d={KNOP} />
            <path d={COLLAR} />
            <path d={STEM} />
            <path d={NECK_CAP} />
            {FOOT_TIERS.map((t, i) => (
              <path key={i} d={t.top} />
            ))}
            <ellipse cx="140" cy="498" rx="112" ry="16" />
          </clipPath>
          <radialGradient
            id={`${id}-fall`}
            cx="140"
            cy="215"
            r="310"
            gradientUnits="userSpaceOnUse"
          >
            <stop offset="0" style={fire(0.42)} />
            <stop offset="0.24" style={fire(0.18)} />
            <stop offset="0.6" style={fire(0.05)} />
            <stop offset="1" style={fire(0)} />
          </radialGradient>
        </defs>
        <g clipPath={ref("sil")}>
          <rect x="0" y="150" width="280" height="390" fill={ref("fall")} />
        </g>
        <path
          d="M63 216 A77 14 0 0 0 217 216"
          style={{ stroke: "rgb(var(--fire))" }}
          strokeWidth="2"
          strokeLinecap="round"
        />
      </svg>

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
        <g className={styles.candleFlame}>
          <path
            d="M12 4 C16.4 10 17.2 16 12 22.4 C6.8 16 7.6 10 12 4 Z"
            fill="url(#gb-flame)"
          />
          <path
            d="M12 12 C13.8 14.6 13.8 17.6 12 20.4 C10.2 17.6 10.2 14.6 12 12 Z"
            fill="#fffdf2"
            opacity="0.9"
          />
        </g>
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
