"use client";

import { Fragment, useEffect, type CSSProperties, type ReactNode } from "react";
import { Caveat } from "next/font/google";
import {
  motion,
  useMotionValue,
  useReducedMotion,
  useScroll,
  useSpring,
  useTransform,
  type Variants,
} from "motion/react";

const hand = Caveat({
  subsets: ["latin"],
  display: "swap",
  variable: "--font-hand",
});

/* Maps the stage to the active house palette tokens in main.css. */
const THEME = {
  "--gold": "var(--fg-brand, #c9a04a)",
  "--gold-soft":
    "var(--brand-border, color-mix(in srgb, var(--brand, #c9a04a) 35%, transparent))",
  "--glow":
    "var(--brand-soft, color-mix(in srgb, var(--brand, #c9a04a) 18%, transparent))",
  "--ink": "#eadbc0",
  "--ink-head": "#faf2e1",
  "--wax": "color-mix(in srgb, var(--brand, #c9a04a) 28%, #6a0f12)",
} as CSSProperties;

const svg = (body: string, n: number) =>
  `url("data:image/svg+xml,${encodeURIComponent(
    `<svg xmlns='http://www.w3.org/2000/svg' width='${n}' height='${n}'>${body}</svg>`,
  )}")`;

const STARS = svg(
  `<g fill='#e2e8f0'><circle cx='40' cy='60' r='1.2' opacity='.65'/><circle cx='150' cy='310' r='.9' opacity='.5'/><circle cx='230' cy='120' r='1.4' opacity='.75'/><circle cx='320' cy='400' r='1' opacity='.55'/><circle cx='410' cy='90' r='.8' opacity='.5'/><circle cx='90' cy='430' r='1.1' opacity='.55'/><circle cx='350' cy='230' r='.9' opacity='.45'/><circle cx='460' cy='330' r='1.3' opacity='.65'/><circle cx='190' cy='20' r='.8' opacity='.45'/><circle cx='20' cy='220' r='1' opacity='.5'/></g>`,
  480,
);

/* ───────────────────────── torn outline ───────────────────────── */

// seeded PRNG: the tear is identical on server and client, so no hydration mismatch
function rng(seed: number) {
  return () => {
    seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// 1D fractal noise: big slow wander plus finer and finer roughness
function fbm(rand: () => number, octaves = 6) {
  const lat = Array.from({ length: octaves }, (_, o) =>
    Array.from({ length: 3 * 2 ** o + 2 }, () => rand()),
  );
  return (u: number) => {
    let s = 0;
    let n = 0;
    lat.forEach((l, o) => {
      const x = u * 3 * 2 ** o;
      const i = Math.floor(x);
      const t = x - i;
      const k = t * t * (3 - 2 * t);
      const a = 0.6 ** o;
      s += (l[i] * (1 - k) + l[i + 1] * k) * a;
      n += a;
    });
    return s / n;
  };
}

// one ripped edge as depths in 0..amp: wandering line + a few abrupt rips + fibre roughness
function edge(n: number, amp: number, rand: () => number): number[] {
  const f = fbm(rand);
  const rips = Array.from({ length: 3 + Math.floor(rand() * 3) }, () => ({
    c: 0.08 + rand() * 0.84,
    w: 0.025 + rand() * 0.07,
    h: 0.4 + rand() * 0.5,
    s: rand() < 0.5 ? 1 : -1,
  }));
  return Array.from({ length: n + 1 }, (_, i) => {
    const u = i / n;
    let v = (f(u) - 0.3) * 1.6;
    for (const r of rips) {
      const t = (u - r.c) * r.s;
      if (t >= 0) v += r.h * Math.exp(-t / r.w);
    }
    v += (rand() - 0.5) * 0.3;
    return Math.min(1, Math.max(0, v)) * amp;
  });
}

// ax = side tear depth (% of width), ay = top/bottom tear depth (% of height)
function tornPolygon(
  seed: number,
  ax: number,
  ay: number,
  nx: number,
  ny: number,
) {
  const r = rng(seed);
  const top = edge(nx, ay, r);
  const right = edge(ny, ax, r);
  const bottom = edge(nx, ay, r);
  const left = edge(ny, ax, r);
  const k = () => 0.35 + r() * 0.65; // slightly different corner each time
  const TL = [ax * k(), ay * k()];
  const TR = [100 - ax * k(), ay * k()];
  const BR = [100 - ax * k(), 100 - ay * k()];
  const BL = [ax * k(), 100 - ay * k()];
  const j = (n: number) => (r() - 0.5) * (100 / n) * 0.4;
  const pts: number[][] = [TL];
  for (let i = 1; i < nx; i++)
    pts.push([TL[0] + (TR[0] - TL[0]) * (i / nx) + j(nx), top[i]]);
  pts.push(TR);
  for (let i = 1; i < ny; i++)
    pts.push([100 - right[i], TR[1] + (BR[1] - TR[1]) * (i / ny) + j(ny)]);
  pts.push(BR);
  for (let i = 1; i < nx; i++)
    pts.push([BR[0] - (BR[0] - BL[0]) * (i / nx) + j(nx), 100 - bottom[i]]);
  pts.push(BL);
  for (let i = 1; i < ny; i++)
    pts.push([left[i], BL[1] - (BL[1] - TL[1]) * (i / ny) + j(ny)]);
  return `polygon(${pts.map(([x, y]) => `${x.toFixed(2)}% ${y.toFixed(2)}%`).join(",")})`;
}

// the one and only edge: no rim, no border, the page simply ends where it is torn
const TORN = tornPolygon(29, 2.4, 5, 150, 70);

// Lightweight dark brownish parchment gradients (no heavy SVG turbulence shaders).
const PAPER_LAYERS: [string, string][] = [
  // edge darkening vignette
  [
    "radial-gradient(ellipse at center, transparent 54%, rgba(20,10,4,.36) 100%)",
    "100% 100%",
  ],
  // two soft, slightly slanted folds
  [
    "linear-gradient(99deg, transparent 28.5%, rgba(18,8,2,.06) 29.6%, rgba(18,8,2,.18) 30.4%, rgba(18,8,2,.05) 31.8%, transparent 33.5%)",
    "100% 100%",
  ],
  [
    "linear-gradient(7deg, transparent 55%, rgba(18,8,2,.05) 56.2%, rgba(18,8,2,.16) 57%, rgba(18,8,2,.05) 58.4%, transparent 60%)",
    "100% 100%",
  ],
  // subtle aged coffee ring & tea stains
  [
    "radial-gradient(circle 46px at 85% 86%, transparent 35px, rgba(36,18,6,.26) 38px, rgba(36,18,6,.08) 44px, transparent 46px)",
    "100% 100%",
  ],
  [
    "radial-gradient(ellipse 24% 16% at 17% 26%, rgba(44,22,8,.22), transparent)",
    "100% 100%",
  ],
  [
    "radial-gradient(ellipse 20% 20% at 78% 18%, rgba(44,22,8,.18), transparent)",
    "100% 100%",
  ],
  // dark brownish paper base (balanced mid-dark aged chestnut brown)
  [
    "radial-gradient(ellipse at 50% 42%, #6e5235 0%, #5b4229 56%, #45301c 100%)",
    "100% 100%",
  ],
];

const PAPER: CSSProperties = {
  clipPath: TORN,
  backgroundColor: "#5b4229",
  backgroundImage: PAPER_LAYERS.map((l) => l[0]).join(","),
  backgroundSize: PAPER_LAYERS.map((l) => l[1]).join(","),
};

// subtle charred vignette along the edges without turbulence filter overhead
const BURN: CSSProperties = {
  background:
    "radial-gradient(ellipse at center, transparent 52%, rgba(28,14,5,.38) 82%, rgba(16,8,3,.65) 100%)",
};

// plain dark shadow that follows the torn outline (no glow, nothing light around the page)
const SHADOW: CSSProperties = {
  filter:
    "drop-shadow(0 18px 22px rgba(0,0,0,.6)) drop-shadow(0 2px 2px rgba(0,0,0,.45))",
};

const inView = { once: true, margin: "0px 0px -8% 0px" } as const;

/* ---------- Ambient background: 2 star layers (scroll) + glow (mouse, desktop only) ---------- */
function Ambient() {
  const still = useReducedMotion();
  const mx = useMotionValue(0);
  const my = useMotionValue(0);
  const sx = useSpring(mx, { stiffness: 40, damping: 18 });
  const sy = useSpring(my, { stiffness: 40, damping: 18 });
  const { scrollYProgress } = useScroll();
  const nearY = useTransform(scrollYProgress, [0, 1], ["0%", "-12%"]);
  const farY = useTransform(scrollYProgress, [0, 1], ["0%", "-5%"]);
  const nearX = useTransform(sx, (v) => v * -16);
  const glowX = useTransform(sx, (v) => v * 50);
  const glowY = useTransform(sy, (v) => v * 50);

  useEffect(() => {
    if (still || !matchMedia("(pointer: fine)").matches) return;
    const move = (e: PointerEvent) => {
      mx.set(e.clientX / innerWidth - 0.5);
      my.set(e.clientY / innerHeight - 0.5);
    };
    addEventListener("pointermove", move, { passive: true });
    return () => removeEventListener("pointermove", move);
  }, [still, mx, my]);

  return (
    <div
      aria-hidden
      className="pointer-events-none fixed inset-0 -z-10 overflow-hidden bg-[#07060a]"
    >
      <motion.div
        className="absolute -inset-x-[10%] -inset-y-[15%] opacity-40 will-change-transform"
        style={{
          backgroundImage: STARS,
          backgroundSize: "760px",
          y: still ? 0 : farY,
        }}
      />
      <motion.div
        className="absolute -inset-x-[10%] -inset-y-[15%] opacity-70 will-change-transform"
        style={{
          backgroundImage: STARS,
          y: still ? 0 : nearY,
          x: still ? 0 : nearX,
        }}
      />
      <motion.div
        className="absolute -left-[20vmax] -top-[25vmax] h-[70vmax] w-[70vmax] rounded-full will-change-transform"
        style={{
          background: "radial-gradient(closest-side, var(--glow), transparent)",
          x: still ? 0 : glowX,
          y: still ? 0 : glowY,
        }}
      />
      <div
        className="absolute inset-0"
        style={{
          background:
            "radial-gradient(ellipse at center, transparent 40%, rgba(0,0,0,.65) 100%)",
        }}
      />
    </div>
  );
}

/* ---------- Hogwarts night: moon, owls, castle on the cliff, drifting fog, forest edge. Pure SVG/CSS, no images ---------- */
const CSS_BG = `@keyframes drift{to{transform:translateX(-50%)}}@keyframes fly{to{transform:translateX(120vw)}}@keyframes lit{0%,100%{opacity:.6}40%{opacity:1}70%{opacity:.75}}.drift{animation:drift linear infinite}.fly{animation:fly linear infinite}.lit{animation:lit 5s ease-in-out infinite}@media (prefers-reduced-motion:reduce){.drift,.fly,.lit{animation:none}}`;
const WIDE = "relative left-1/2 block w-[max(100%,820px)] -translate-x-1/2";
const fog = (
  bottom: string,
  h: string,
  dur: string,
  a: number,
): CSSProperties => ({
  bottom,
  height: h,
  animationDuration: dur,
  backgroundSize: "50% 100%",
  backgroundRepeat: "repeat-x",
  backgroundImage: `radial-gradient(ellipse 60% 50% at 50% 60%, rgba(200,215,240,${a}), transparent 70%)`,
});

function Mist() {
  const still = useReducedMotion();
  const mx = useMotionValue(0);
  const sx = useSpring(mx, { stiffness: 30, damping: 20 });
  const { scrollYProgress } = useScroll();
  const skyY = useTransform(scrollYProgress, [0, 1], ["0vh", "-3vh"]);
  const farY = useTransform(scrollYProgress, [0, 1], ["0vh", "-2vh"]);
  const castleY = useTransform(scrollYProgress, [0, 1], ["0vh", "-4vh"]);
  const treeY = useTransform(scrollYProgress, [0, 1], ["0vh", "-6vh"]);
  const moonX = useTransform(sx, (v) => v * 10);
  const farX = useTransform(sx, (v) => v * -8);
  const castleX = useTransform(sx, (v) => v * -16);
  const treeX = useTransform(sx, (v) => v * -28);

  useEffect(() => {
    if (still || !matchMedia("(pointer: fine)").matches) return;
    const move = (e: PointerEvent) => mx.set(e.clientX / innerWidth - 0.5);
    addEventListener("pointermove", move, { passive: true });
    return () => removeEventListener("pointermove", move);
  }, [still, mx]);

  const p = (x: unknown, y: unknown) =>
    (still ? {} : { x, y }) as CSSProperties;
  const tree =
    "0,300 0,110 16,165 26,95 46,185 60,120 82,205 100,160 124,245 150,300";

  return (
    <div
      aria-hidden
      className="pointer-events-none fixed inset-0 -z-10 overflow-hidden"
      style={{
        background:
          "linear-gradient(180deg,#03060c 0%,#09121f 50%,#122238 80%, color-mix(in srgb, var(--gold) 16%, #16273f) 100%)",
      }}
    >
      <style>{CSS_BG}</style>

      {/* moon + owls crossing it */}
      <motion.div className="absolute inset-0" style={p(moonX, skyY)}>
        <div
          className="absolute right-[12%] top-[9%] h-16 w-16 rounded-full sm:h-24 sm:w-24"
          style={{
            background:
              "radial-gradient(circle at 35% 35%, #fff, #dfe9fb 55%, #b8c8e6)",
            boxShadow:
              "0 0 60px 20px rgba(190,210,255,.25), 0 0 180px 70px rgba(150,180,240,.12)",
          }}
        />
        {[
          { top: "11%", dur: "70s", delay: "-18s", w: 26 },
          { top: "16%", dur: "95s", delay: "-60s", w: 18 },
        ].map((o) => (
          <svg
            key={o.top}
            viewBox="0 0 24 10"
            className="fly absolute"
            style={{
              top: o.top,
              left: "-10vw",
              width: o.w,
              animationDuration: o.dur,
              animationDelay: o.delay,
            }}
          >
            <path
              d="M0 2Q6-1 12 6Q18-1 24 2Q18 3 12 9Q6 3 0 2Z"
              fill="#05080d"
            />
          </svg>
        ))}
      </motion.div>

      {/* far hills */}
      <motion.div
        className="absolute inset-x-0 -bottom-[6vh]"
        style={p(farX, farY)}
      >
        <svg viewBox="0 0 1200 300" className={WIDE}>
          <path
            d="M0 300V170Q150 110 300 160T600 150T900 140T1200 170V300Z"
            fill="#0c1624"
          />
        </svg>
      </motion.div>

      <div
        className="drift absolute left-0 w-[200%]"
        style={fog("16vh", "26vh", "120s", 0.14)}
      />

      {/* castle, cliff and viaduct */}
      <motion.div
        className="absolute inset-x-0 -bottom-[6vh]"
        style={p(castleX, castleY)}
      >
        <svg viewBox="0 0 1200 400" className={WIDE}>
          <g fill="#060b13">
            <path d="M250 400L330 318H900L1000 400Z" />
            <rect x="0" y="330" width="400" height="14" />
            <path d="M40 344h22v56H40zM120 344h22v56h-22zM200 344h22v56h-22zM280 344h22v56h-22zM360 344h22v56h-22z" />
            <rect x="300" y="300" width="600" height="100" />
            <rect x="430" y="215" width="110" height="185" />
            <rect x="660" y="235" width="90" height="165" />
            <rect x="472" y="165" width="40" height="235" />
            <polygon points="466,165 492,92 518,165" />
            <rect x="574" y="125" width="52" height="275" />
            <polygon points="568,125 600,28 632,125" />
            <rect x="690" y="175" width="44" height="225" />
            <polygon points="684,175 712,102 740,175" />
            <rect x="378" y="245" width="38" height="155" />
            <polygon points="372,245 397,190 422,245" />
            <rect x="790" y="235" width="42" height="165" />
            <polygon points="784,235 811,176 838,235" />
            <rect x="540" y="190" width="22" height="40" />
            <polygon points="536,190 551,158 566,190" />
          </g>
          <g className="lit" style={{ fill: "var(--gold)" }}>
            {[
              [590, 170],
              [606, 170],
              [590, 230],
              [606, 230],
              [484, 210],
              [702, 215],
              [396, 280],
              [810, 270],
              [500, 330],
              [560, 330],
              [640, 340],
              [720, 330],
              [547, 205],
              [450, 260],
            ].map(([x, y]) => (
              <rect key={`${x}${y}`} x={x} y={y} width="5" height="8" />
            ))}
          </g>
        </svg>
      </motion.div>

      <div
        className="drift absolute left-0 w-[200%]"
        style={fog("-2vh", "22vh", "80s", 0.2)}
      />

      {/* forbidden forest edge */}
      <motion.div
        className="absolute inset-x-0 -bottom-[8vh] flex justify-between"
        style={p(treeX, treeY)}
      >
        <svg viewBox="0 0 200 300" className="h-[38vh] w-auto">
          <polygon points={tree} fill="#03060a" />
        </svg>
        <svg viewBox="0 0 200 300" className="h-[38vh] w-auto -scale-x-100">
          <polygon points={tree} fill="#03060a" />
        </svg>
      </motion.div>

      <div
        className="absolute inset-0"
        style={{
          background:
            "radial-gradient(ellipse at center, transparent 45%, rgba(0,0,0,.6) 100%)",
        }}
      />
    </div>
  );
}

export function Stage({
  children,
  mist = false,
}: {
  children: ReactNode;
  mist?: boolean;
}) {
  return (
    <div
      className={`${hand.variable} relative isolate min-h-screen text-zinc-100`}
      style={THEME}
    >
      {mist ? <Mist /> : <Ambient />}
      {children}
    </div>
  );
}

/* ---------- Handwriting reveal: each word is wiped in left-to-right, fast stagger ---------- */
const wordV: Variants = {
  hidden: { clipPath: "inset(-25% 100% -25% 0%)", opacity: 0 },
  show: {
    clipPath: "inset(-25% -8% -25% -8%)",
    opacity: 1,
    transition: { duration: 0.26, ease: "easeOut" },
  },
};

export function Ink({
  as = "p",
  children,
  className,
  delay = 0,
  speed = 0.025,
}: {
  as?: "h1" | "h2" | "p" | "span";
  children: string;
  className?: string;
  delay?: number;
  speed?: number;
}) {
  const reduce = useReducedMotion();
  const M = motion[as] as typeof motion.p;
  if (reduce) {
    const T = as;
    return <T className={className}>{children}</T>;
  }
  return (
    <M
      className={className}
      initial="hidden"
      whileInView="show"
      viewport={inView}
      variants={{
        hidden: {},
        show: { transition: { staggerChildren: speed, delayChildren: delay } },
      }}
    >
      {children.split(" ").map((w, i) => (
        <Fragment key={i}>
          {i > 0 && " "}
          <motion.span variants={wordV} className="inline-block">
            {w}
          </motion.span>
        </Fragment>
      ))}
    </M>
  );
}

/* ---------- Plain fade-up (used sparingly) ---------- */
export function Rise({
  children,
  className,
  delay = 0,
}: {
  children: ReactNode;
  className?: string;
  delay?: number;
}) {
  return (
    <motion.div
      className={className}
      initial={{ opacity: 0, y: 16 }}
      whileInView={{ opacity: 1, y: 0 }}
      viewport={inView}
      transition={{ duration: 0.5, delay, ease: "easeOut" }}
    >
      {children}
    </motion.div>
  );
}

/* ---------- Torn parchment sheet ----------
 * One torn outline, nothing around it:
 *   shadow → plain dark drop-shadow that follows the tear
 *   paper  → aged page: grain, tea stains, soft folds, coffee ring, patchy scorched edge
 * Everything is static after the reveal (no scroll or pointer work).
 * `className` styles the paper (padding, text colour, alignment); `wrapperClassName` is for layout
 * (margins, max-width) and lands on the outer element.
 */
export function Sheet({
  children,
  className = "",
  wrapperClassName = "",
}: {
  children: ReactNode;
  className?: string;
  wrapperClassName?: string;
}) {
  const reduce = useReducedMotion();
  return (
    <motion.div
      className={`relative ${wrapperClassName}`}
      initial={reduce ? false : { opacity: 0, y: 28, scale: 0.985 }}
      whileInView={{ opacity: 1, y: 0, scale: 1 }}
      viewport={inView}
      transition={{ duration: 0.8, ease: [0.22, 1, 0.36, 1] }}
    >
      <div style={SHADOW}>
        <div style={PAPER} className={`relative isolate ${className}`}>
          <span
            aria-hidden
            className="pointer-events-none absolute inset-0 -z-10"
            style={BURN}
          />
          {children}
        </div>
      </div>
    </motion.div>
  );
}
