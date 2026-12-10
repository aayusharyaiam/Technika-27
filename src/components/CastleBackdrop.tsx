"use client";

/**
 * CastleBackdrop – the fixed GPU-composited backdrop for the home page.
 *
 *  ARRIVAL    On load the castle wakes up: dark cloud parts and the sky, moon, hills, castle, cliff
 *             and lake rise out of it one after another, then the windows light up one by one.
 *  CASTLE     The Hogwarts scenery cut into depth layers (sky → hills → right castle → left castle →
 *             cliff → shore) with the WebGL <HogwartsLake /> in front, moon and drifting cloud.
 *             Pointer parallax moves every layer by depth; scrolling pushes the camera in.
 *  ATMOSPHERE Scrolling past the hero, a dark cloud veil eases smoothly into the classic night
 *             backdrop below the castle: deep house-tinted sky, rising horizon bloom, twinkling
 *             stars, drifting mist layers and rising embers (no owls, no candles, no cursor glow).
 */

import {
  useEffect,
  useMemo,
  useRef,
  useState,
  type CSSProperties,
  type Ref,
} from "react";
import {
  animate,
  motion,
  useMotionValue,
  useMotionValueEvent,
  useReducedMotion,
  useScroll,
  useSpring,
  useTransform,
  type MotionValue,
} from "motion/react";
import { Embers, MistLayer, Stars, mix, useMist } from "./Atmosphere";
import { useTechnikaShell } from "./dynamic-loading/shell";
import { Depth } from "./home-motion";
import HogwartsLake from "./HogwartsLake";

/* ───────────────────────── scene data (generated from your images) ───────────────────────── */

const SCENE = "/images/scene";

/** Castle cut-outs: bounding box as fractions of the 16:9 stage + pixel widths for srcSet. */
const LAYERS = {
  hills: {
    x: 0.59375,
    y: 0.28681,
    w: 0.40625,
    h: 0.42431,
    pw: 1040,
    ph: 611,
    pw1: 520,
  },
  hillL: {
    x: 0.0,
    y: 0.58611,
    w: 0.15313,
    h: 0.25833,
    pw: 392,
    ph: 372,
    pw1: 196,
  },
  castleR: {
    x: 0.46289,
    y: 0.21389,
    w: 0.36445,
    h: 0.46875,
    pw: 933,
    ph: 675,
    pw1: 466,
  },
  castleL: {
    x: 0.09453,
    y: 0.06528,
    w: 0.43281,
    h: 0.60486,
    pw: 1108,
    ph: 871,
    pw1: 554,
  },
  cliff: {
    x: 0.10195,
    y: 0.50347,
    w: 0.43438,
    h: 0.40069,
    pw: 1112,
    ph: 577,
    pw1: 556,
  },
  shore: {
    x: 0.46289,
    y: 0.56528,
    w: 0.53711,
    h: 0.33889,
    pw: 1375,
    ph: 488,
    pw1: 687,
  },
  sky: {
    x: 0,
    y: 0,
    w: 1,
    h: 1,
    pw: 2560,
    ph: 1440,
    pw1: 1280,
  },
} as const;
type LayerName = keyof typeof LAYERS;

/** Window / lantern lights split out of the castle layers: [layer, x, y, w, h, atlasX, atlasY, atlasW, atlasH]. */
const LIGHTS = [
  ["castleL", 0.41155, 0.32147, 0.24458, 0.37428, 0, 0, 271, 326],
  ["castleR", 0.07824, 0.57778, 0.48017, 0.27111, 273, 0, 448, 183],
  ["castleR", 0.2926, 0.33333, 0.23687, 0.19704, 723, 0, 221, 133],
  ["castleL", 0.52617, 0.30999, 0.0361, 0.13892, 946, 0, 40, 121],
  ["cliff", 0.47392, 0.30503, 0.04766, 0.15771, 0, 328, 53, 91],
  ["castleL", 0.2843, 0.6349, 0.08755, 0.09874, 55, 328, 97, 86],
  ["castleL", 0.25542, 0.78186, 0.09928, 0.09759, 154, 328, 110, 85],
  ["cliff", 0.2545, 0.08666, 0.08273, 0.14731, 266, 328, 92, 85],
  ["castleL", 0.89079, 0.78875, 0.06498, 0.08955, 360, 328, 72, 78],
  ["castleL", 0.45397, 0.21355, 0.05325, 0.08266, 434, 328, 59, 72],
  ["castleL", 0.62004, 0.6946, 0.09477, 0.07807, 495, 328, 105, 68],
  ["castleR", 0.12111, 0.51704, 0.04502, 0.08296, 602, 328, 42, 56],
  ["castleL", 0.73736, 0.58209, 0.02347, 0.0597, 646, 328, 26, 52],
  ["castleL", 0.56949, 0.2147, 0.05596, 0.05741, 674, 328, 62, 50],
  ["castleL", 0.80596, 0.56716, 0.08032, 0.05626, 738, 328, 89, 49],
  ["castleL", 0.56679, 0.59013, 0.08664, 0.05626, 829, 328, 96, 49],
  ["castleL", 0.49368, 0.92882, 0.02978, 0.05626, 927, 328, 33, 49],
  ["castleR", 0.01822, 0.42074, 0.02358, 0.06519, 962, 328, 22, 44],
  ["castleR", 0.44051, 0.56889, 0.05788, 0.05481, 0, 421, 54, 37],
  ["castleL", 0.21931, 0.70494, 0.02437, 0.03674, 56, 421, 27, 32],
  ["castleR", 0.38585, 0.17185, 0.06324, 0.04593, 85, 421, 59, 31],
  ["castleR", 0.73848, 0.55111, 0.04502, 0.03704, 146, 421, 42, 25],
  ["castleR", 0.63344, 0.60593, 0.04073, 0.03556, 190, 421, 38, 24],
  ["castleR", 0.72669, 0.75704, 0.06538, 0.03407, 230, 421, 61, 23],
  ["cliff", 0.28957, 0.79723, 0.05576, 0.03466, 293, 421, 62, 20],
  ["cliff", 0.3777, 0.80069, 0.01349, 0.02773, 357, 421, 15, 16],
  ["cliff", 0.40108, 0.66378, 0.01079, 0.0208, 374, 421, 12, 12],
  ["shore", 0.33818, 0.1127, 0.00873, 0.02459, 388, 421, 12, 12],
  ["castleL", 0.07671, 0.73938, 0.00993, 0.01263, 402, 421, 11, 11],
  ["castleL", 0.42058, 0.93111, 0.00903, 0.01148, 415, 421, 10, 10],
  ["cliff", 0.40378, 0.31023, 0.00899, 0.01733, 427, 421, 10, 10],
  ["cliff", 0.4946, 0.83362, 0.01259, 0.01386, 439, 421, 14, 8],
] as const;
const ATLAS = { w: 1024, h: 460 } as const;

/** Where the camera flies to as you scroll (the glowing arched window of the east wing). */
const FOCAL = { x: 0.6, y: 0.5 };
/** The wallpaper's moon position (we paint our own moon there). */
const MOON = { x: 0.559, y: 0.2705, d: 0.034 };

/** The transition, in scroll progress (0 – 1 across the hero's track). */
const T = {
  extOut: [0.28, 0.88] as const, // slow, gradual castle dissolve across the track
  skyIn: [0.26, 0.9] as const, // night sky gradually emerges as timeline reaches view
};

/* ───────────────────────── helpers ───────────────────────── */

const clamp = (v: number, a = 0, b = 1) => Math.min(b, Math.max(a, v));
const win = (a: number, b: number, v: number) => clamp((v - a) / (b - a));
const smooth = (a: number, b: number, v: number) => {
  const t = win(a, b, v);
  return t * t * (3 - 2 * t);
};
const ease = (t: number) =>
  t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2;
/** ≈ the hero text's cubic-bezier(.16,1,.3,1): fast out, long soft landing */
const outQuart = (t: number) => 1 - Math.pow(1 - t, 4);
const pct = (n: number) => `${(n * 100).toFixed(3)}%`;
const vis = (o: number) => (o < 0.004 ? "hidden" : "visible");

type Ctx = {
  mx: MotionValue<number>; // pointer / idle sway −1…1 (smoothed)
  my: MotionValue<number>;
  p: MotionValue<number>; // 0…1 through the hero's scroll track (spring-smoothed)
  reveal: MotionValue<number>; // 0…1, time-driven arrival animation
  sw: MotionValue<number>; // exterior stage size in px
  sh: MotionValue<number>;
  k: MotionValue<number>; // 1, or 0 for reduced motion
};

/** Exterior depth: pointer parallax, scroll push-in, and the staged arrival (rise + fade). */
function useExt(
  ctx: Ctx,
  depth: number,
  zoom: number,
  sink: number,
  rv: readonly [number, number],
) {
  const e = useTransform(ctx.reveal, (v: number) =>
    outQuart(win(rv[0], rv[1], v)),
  );
  const amp = 0.0035 + 0.0305 * depth;
  const x = useTransform(
    [ctx.mx, ctx.sw, ctx.k],
    ([m, w, k]: number[]) => -m * w * amp * k,
  );
  const y = useTransform(
    [ctx.my, ctx.sh, ctx.p, ctx.k, e],
    ([m, h, pr, k, r]: number[]) =>
      -m * h * amp * 0.55 * k +
      ease(clamp(pr / 0.85)) * depth * h * sink * (0.3 + 0.7 * k) +
      (1 - r) * h * 0.032,
  );
  const scale = useTransform(
    [ctx.p, ctx.k, e],
    ([pr, k, r]: number[]) =>
      (1 + zoom * (0.3 + 0.7 * k) * ease(clamp(pr / 0.85))) *
      (1 + (1 - r) * 0.035),
  );
  return { x, y, scale, opacity: e };
}

/* ───────────────────────── exterior ───────────────────────── */

const RV = {
  sky: [0, 0.26],
  moon: [0.1, 0.42],
  hillL: [0.16, 0.46],
  hills: [0.2, 0.5],
  castleR: [0.28, 0.58],
  castleL: [0.36, 0.66],
  lake: [0.4, 0.72],
  cliff: [0.48, 0.76],
  shore: [0.54, 0.82],
  bank: [0.62, 1],
} as const;

function Zone({ z, i }: { z: (typeof LIGHTS)[number]; i: number }) {
  const [, x, y, w, h, ax, ay, aw, ah] = z;
  const delay = (
    ((i * 0.6180339) % 1) * 1.9 +
    (z[0] === "castleL" ? 0 : z[0] === "castleR" ? 0.25 : 0.5)
  ).toFixed(2);
  return (
    <i
      className="cb-lit absolute block"
      style={
        {
          left: pct(x),
          top: pct(y),
          width: pct(w),
          height: pct(h),
          backgroundImage: `url(${SCENE}/lights.webp)`,
          backgroundRepeat: "no-repeat",
          backgroundSize: `${(ATAS_W / aw) * 100}% ${(ATAS_H / ah) * 100}%`,
          backgroundPosition: `${aw >= ATAS_W ? 0 : (ax / (ATAS_W - aw)) * 100}% ${ah >= ATAS_H ? 0 : (ay / (ATAS_H - ah)) * 100}%`,
          "--d": `${delay}s`,
        } as CSSProperties
      }
    />
  );
}
const ATAS_W = ATLAS.w;
const ATAS_H = ATLAS.h;

function Layer({
  name,
  depth,
  zoom,
  ctx,
  rv,
  critical,
}: {
  name: LayerName;
  depth: number;
  zoom: number;
  ctx: Ctx;
  rv: readonly [number, number];
  critical?: boolean;
}) {
  const b = LAYERS[name];
  const t = useExt(ctx, depth, zoom, 0.05, rv);
  const ox = ((FOCAL.x - b.x) / b.w) * 100;
  const oy = ((FOCAL.y - b.y) / b.h) * 100;
  const hi = `${SCENE}/${name}-2560.webp`;
  const lo = `${SCENE}/${name}-1280.webp`;
  return (
    <motion.div
      className="absolute will-change-transform"
      style={{
        left: pct(b.x),
        top: pct(b.y),
        width: pct(b.w),
        height: pct(b.h),
        ...t,
        transformOrigin: `${ox}% ${oy}%`,
      }}
    >
      {name === "sky" && (
        <>
          {/* tall phone screens show more sky than the photo has: continue its top edge upward */}
          <div
            className="absolute left-0 w-full"
            style={{
              bottom: "91%",
              height: "99%",
              backgroundImage: `url(${SCENE}/sky-top.webp)`,
              backgroundSize: "100% 100%",
            }}
          />
          <div
            className="absolute left-0 w-full"
            style={{
              bottom: "91%",
              height: "99%",
              background:
                "linear-gradient(to top, transparent 8%, #04050b 92%)",
            }}
          />
        </>
      )}
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img
        src={hi}
        srcSet={`${lo} ${b.pw1}w, ${hi} ${b.pw}w`}
        sizes={`calc(max(100vw, min(177.78lvh, 200vw)) * 1.07 * ${b.w})`}
        alt=""
        draggable={false}
        decoding="async"
        data-critical={critical ? "" : undefined}
        className="block h-full w-full select-none"
        style={
          name === "sky"
            ? {
                WebkitMaskImage:
                  "linear-gradient(to bottom, transparent 0, #000 9%)",
                maskImage: "linear-gradient(to bottom, transparent 0, #000 9%)",
              }
            : undefined
        }
      />
      {LIGHTS.map((z, i) =>
        z[0] === name ? <Zone key={i} z={z} i={i} /> : null,
      )}
    </motion.div>
  );
}

/** A tileable cloud strip that drifts forever (CSS keyframes: compositor only, no JS). */
function Drift({
  src,
  seconds,
  reverse = false,
}: {
  src: string;
  seconds: number;
  reverse?: boolean;
}) {
  return (
    <div
      className="cb-anim absolute inset-y-0 left-0 flex w-[200%] will-change-transform"
      style={{
        animation: `cb-drift ${seconds}s linear infinite${reverse ? " reverse" : ""}`,
      }}
    >
      {[0, 1].map((i) => (
        // eslint-disable-next-line @next/next/no-img-element
        <img
          key={i}
          src={src}
          alt=""
          draggable={false}
          decoding="async"
          className="h-full w-1/2 select-none object-fill"
        />
      ))}
    </div>
  );
}

/** Ambient dark cloud that lives between two photo layers, so spires cross in front of / behind it. */
function Bank({
  src,
  top,
  ratio,
  depth,
  seconds,
  opacity,
  reverse,
  ctx,
}: {
  src: string;
  top: number;
  ratio: number;
  depth: number;
  seconds: number;
  opacity: number;
  reverse?: boolean;
  ctx: Ctx;
}) {
  const t = useExt(ctx, depth, 0.05, 0.03, RV.bank);
  const o = useTransform(t.opacity, (v: number) => v * opacity);
  return (
    <motion.div
      className="pointer-events-none absolute will-change-transform"
      style={{
        left: "-8%",
        width: "116%",
        top: pct(top),
        aspectRatio: `${ratio} / 1`,
        x: t.x,
        y: t.y,
        scale: t.scale,
        opacity: o,
      }}
    >
      <Drift src={src} seconds={seconds} reverse={reverse} />
    </motion.div>
  );
}

/** Our own moon: a lit, cratered sphere with layered bloom. */
function Moon({ ctx }: { ctx: Ctx }) {
  const t = useExt(ctx, 0.015, 0.1, 0.01, RV.moon);
  const grow = useTransform(
    ctx.reveal,
    (v: number) => 0.78 + 0.22 * outQuart(win(0.1, 0.5, v)),
  );
  const scale = useTransform([t.scale, grow], ([a, b]: number[]) => a * b);
  const at = {
    left: pct(MOON.x),
    top: pct(MOON.y),
    transform: "translate(-50%, -50%)",
  } as const;
  return (
    <motion.div
      className="pointer-events-none absolute inset-0 will-change-transform"
      style={{
        x: t.x,
        y: t.y,
        opacity: t.opacity,
        scale,
        transformOrigin: `${MOON.x * 100}% ${MOON.y * 100}%`,
      }}
    >
      <div
        className="cb-anim absolute aspect-square rounded-full"
        style={{
          ...at,
          width: "46%",
          animation: "cb-breathe 9s ease-in-out infinite",
          background:
            "radial-gradient(circle, rgba(170,225,235,.30) 0%, rgba(120,190,210,.14) 28%, transparent 62%)",
        }}
      />
      <div
        className="cb-anim absolute aspect-square rounded-full"
        style={{
          ...at,
          width: "15%",
          animation: "cb-breathe 6.5s ease-in-out -2s infinite",
          background:
            "radial-gradient(circle, rgba(220,242,247,.62) 0%, rgba(190,228,238,.24) 36%, transparent 70%)",
        }}
      />
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img
        src={`${SCENE}/moon.webp`}
        alt=""
        draggable={false}
        decoding="async"
        className="absolute aspect-square select-none rounded-full"
        style={{
          ...at,
          width: pct(MOON.d),
          boxShadow:
            "0 0 34px 8px rgba(225,240,245,.55), 0 0 110px 36px rgba(150,205,225,.26)",
        }}
      />
      <div
        className="absolute aspect-square rounded-full"
        style={{
          ...at,
          width: "7%",
          background:
            "radial-gradient(circle, rgba(255,250,240,.50) 0%, rgba(255,250,240,.12) 40%, transparent 70%)",
        }}
      />
    </motion.div>
  );
}

/** The lake: <HogwartsLake /> composed into the stage in front of the castle, behind the cliff. */
function Lake({
  ctx,
  paused,
  lakeRef,
}: {
  ctx: Ctx;
  paused: boolean;
  lakeRef: Ref<HTMLDivElement>;
}) {
  const e = useTransform(ctx.reveal, (v: number) =>
    outQuart(win(RV.lake[0], RV.lake[1], v)),
  );
  const scale = useTransform(
    ctx.p,
    (pr: number) => 1 + 0.5 * ease(clamp(pr / 0.85)),
  );
  const pointer = useMemo(() => ({ x: ctx.mx, y: ctx.my }), [ctx.mx, ctx.my]);
  return (
    <motion.div
      ref={lakeRef}
      className="pointer-events-none absolute inset-x-0 will-change-transform"
      style={{
        top: "79%",
        height: "30%",
        scale,
        opacity: e,
        transformOrigin: "60% 0%",
      }}
    >
      <HogwartsLake
        className="absolute inset-0"
        height="100%"
        bare
        moonX={MOON.x}
        progress={ctx.p}
        pointer={pointer}
        paused={paused}
      />
    </motion.div>
  );
}

function Exterior({
  ctx,
  paused,
  lakeRef,
}: {
  ctx: Ctx;
  paused: boolean;
  lakeRef: Ref<HTMLDivElement>;
}) {
  const opacity = useTransform(ctx.p, [T.extOut[0], T.extOut[1]], [1, 0]);
  const visibility = useTransform(opacity, vis);
  return (
    <motion.div className="absolute inset-0" style={{ opacity, visibility }}>
      <Layer ctx={ctx} name="sky" depth={0} zoom={0.08} rv={RV.sky} critical />
      <Moon ctx={ctx} />
      <Bank
        ctx={ctx}
        src={`${SCENE}/cloud-wisp.webp`}
        top={0.05}
        ratio={4.8}
        depth={0.04}
        seconds={240}
        opacity={0.6}
      />
      <Layer ctx={ctx} name="hillL" depth={0.06} zoom={0.12} rv={RV.hillL} />
      <Layer ctx={ctx} name="hills" depth={0.1} zoom={0.16} rv={RV.hills} />
      <Layer
        ctx={ctx}
        name="castleR"
        depth={0.26}
        zoom={0.3}
        rv={RV.castleR}
        critical
      />
      <Bank
        ctx={ctx}
        src={`${SCENE}/cloud-puff.webp`}
        top={0.2}
        ratio={4}
        depth={0.3}
        seconds={170}
        opacity={0.34}
        reverse
      />
      <Layer
        ctx={ctx}
        name="castleL"
        depth={0.36}
        zoom={0.42}
        rv={RV.castleL}
        critical
      />
      <Lake ctx={ctx} paused={paused} lakeRef={lakeRef} />
      <Layer
        ctx={ctx}
        name="cliff"
        depth={0.62}
        zoom={0.75}
        rv={RV.cliff}
        critical
      />
      <Bank
        ctx={ctx}
        src={`${SCENE}/cloud-dense.webp`}
        top={0.54}
        ratio={3.43}
        depth={0.68}
        seconds={130}
        opacity={0.2}
      />
      <Layer ctx={ctx} name="shore" depth={0.8} zoom={1.1} rv={RV.shore} />
    </motion.div>
  );
}

const CLOUD_W = "max(120vw, 150vh)"; // keeps the cloud tall enough to cover a portrait phone too

const CURTAIN: {
  src: string;
  top: number;
  ratio: number;
  x: string;
  y: string;
  seconds: number;
  reverse?: boolean;
}[] = [
  {
    src: "cloud-dense",
    top: -10,
    ratio: 3.43,
    x: "-46vw",
    y: "-14vh",
    seconds: 60,
  },
  {
    src: "cloud-puff",
    top: 20,
    ratio: 4,
    x: "44vw",
    y: "-6vh",
    seconds: 50,
    reverse: true,
  },
  {
    src: "cloud-dense",
    top: 46,
    ratio: 3.43,
    x: "-40vw",
    y: "4vh",
    seconds: 55,
  },
  {
    src: "cloud-puff",
    top: 70,
    ratio: 4,
    x: "42vw",
    y: "10vh",
    seconds: 46,
    reverse: true,
  },
];
function CurtainBank({
  c,
  reveal,
}: {
  c: (typeof CURTAIN)[number];
  reveal: MotionValue<number>;
}) {
  const o = useTransform(
    reveal,
    (v: number) => 0.97 * (1 - smooth(0.12, 0.66, v)),
  );
  const visibility = useTransform(o, vis);
  const x = useTransform(reveal, [0.08, 0.8], ["0vw", c.x]);
  const y = useTransform(reveal, [0.08, 0.8], ["0vh", c.y]);
  const scale = useTransform(reveal, [0.08, 0.8], [1, 1.3]);
  return (
    <motion.div
      className="pointer-events-none absolute will-change-transform"
      style={{
        left: `calc(50% - ${CLOUD_W} / 2)`,
        width: CLOUD_W,
        top: `${c.top}vh`,
        aspectRatio: `${c.ratio} / 1`,
        opacity: o,
        visibility,
        x,
        y,
        scale,
      }}
    >
      <Drift
        src={`${SCENE}/${c.src}.webp`}
        seconds={c.seconds}
        reverse={c.reverse}
      />
    </motion.div>
  );
}
function Curtain({ reveal }: { reveal: MotionValue<number> }) {
  const o = useTransform(
    reveal,
    (v: number) => 0.92 * (1 - smooth(0.04, 0.5, v)),
  );
  const visibility = useTransform(o, vis);
  return (
    <div className="pointer-events-none absolute inset-0">
      <motion.div
        className="absolute inset-0"
        style={{
          opacity: o,
          visibility,
          background:
            "radial-gradient(120% 100% at 50% 40%, rgba(18,20,24,.95), rgba(5,6,8,.98))",
        }}
      />
      {CURTAIN.map((c, i) => (
        <CurtainBank key={i} c={c} reveal={reveal} />
      ))}
    </div>
  );
}

/* ───────────────────────── classic backdrop below the castle ───────────────────────── */

const BRAND = "var(--brand, #c9a24a)";

function NightScene({
  p,
  pageProgress,
}: {
  p: MotionValue<number>;
  pageProgress: MotionValue<number>;
}) {
  const mist = useMist();
  const opacity = useTransform(p, [T.skyIn[0], T.skyIn[1]], [0, 1]);
  const visibility = useTransform(opacity, vis);
  const bloomY = useTransform(pageProgress, [0, 0.55, 1], ["0%", "-22%", "-10%"]);
  const bloomOpacity = useTransform(pageProgress, [0, 0.12, 1], [0.4, 0.85, 1]);

  return (
    <motion.div className="absolute inset-0" style={{ opacity, visibility }}>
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

      <div
        className="absolute inset-0"
        style={{
          background:
            "radial-gradient(ellipse at 50% 45%, transparent 35%, rgba(2,3,8,.75) 100%)",
        }}
      />
    </motion.div>
  );
}

/** Smooth dark cloud veil bridging the Hogwarts castle zoom-out and the night backdrop below. */
function Veil({ p }: { p: MotionValue<number> }) {
  const o = useTransform(
    p,
    (v: number) => 0.62 * smooth(0.2, 0.54, v) * (1 - smooth(0.64, 0.94, v)),
  );
  const visibility = useTransform(o, vis);
  return (
    <motion.div
      className="pointer-events-none absolute inset-0"
      style={{
        opacity: o,
        visibility,
        background:
          "radial-gradient(120% 100% at 50% 45%, rgba(10,12,18,.88), rgba(4,5,8,.96))",
      }}
    />
  );
}

/* ───────────────────────── the stage ───────────────────────── */

const CSS = `
.cb-stage{--W:calc(max(100cqw,min(177.7778lvh,200cqw))*1.07);position:absolute;width:var(--W);aspect-ratio:16/9;left:calc((100cqw - var(--W))*.5);top:calc((100lvh - var(--W)*.5625)*.74)}
@media (max-aspect-ratio:9/10){.cb-stage{top:calc((100lvh - var(--W)*.5625)*.3)}}
.cb-lit{opacity:0}
.cb-awake .cb-lit{animation:cb-light 1.5s cubic-bezier(.16,1,.3,1) var(--d,0s) both}
@keyframes cb-drift{from{transform:translate3d(0,0,0)}to{transform:translate3d(-50%,0,0)}}
@keyframes cb-breathe{0%,100%{opacity:.78}50%{opacity:1}}
@keyframes cb-light{0%{opacity:0}18%{opacity:.9}30%{opacity:.45}46%{opacity:1}58%{opacity:.8}100%{opacity:1}}
@media (prefers-reduced-motion:reduce){.cb-anim{animation:none!important}.cb-awake .cb-lit{animation:none;opacity:1}}
`;

export function CastleBackdrop() {
  const reduce = useReducedMotion();
  const { contentVisible, ready: shellReady } = useTechnikaShell();
  // Skip the cloud curtain when returning to `/` from another route (first-load intro still gets a brief cloud reveal).
  const [skipCurtain] = useState(() => shellReady);
  const rootRef = useRef<HTMLDivElement>(null);
  const stageRef = useRef<HTMLDivElement>(null);
  const lakeRef = useRef<HTMLDivElement>(null);

  /* geometry */
  const sw = useMotionValue(1600);
  const sh = useMotionValue(900);
  useEffect(() => {
    const root = rootRef.current;
    if (!root) return;
    const measure = () => {
      const el = stageRef.current;
      if (!el) return;
      sw.set(el.offsetWidth);
      sh.set(el.offsetHeight);
      // on tall screens the lake must reach the bottom of the viewport
      const need =
        root.offsetHeight - el.offsetTop - el.offsetHeight * 0.79 + 40;
      if (lakeRef.current)
        lakeRef.current.style.height = `${Math.max(el.offsetHeight * 0.3, need)}px`;
    };
    const ro = new ResizeObserver(measure);
    ro.observe(root);
    if (stageRef.current) ro.observe(stageRef.current);
    measure();
    return () => ro.disconnect();
  }, [sw, sh]);

  /* progress through the hero's scroll track */
  const { scrollY, scrollYProgress: pageProgress } = useScroll();
  const travel = useMotionValue(1);
  useEffect(() => {
    const measure = () => {
      const track = document.getElementById("hero-track");
      travel.set(
        Math.max(
          1,
          (track?.offsetHeight ?? window.innerHeight * 2) - window.innerHeight,
        ),
      );
    };
    measure();
    const track = document.getElementById("hero-track");
    const ro = new ResizeObserver(measure);
    if (track) ro.observe(track);
    window.addEventListener("resize", measure);
    return () => {
      ro.disconnect();
      window.removeEventListener("resize", measure);
    };
  }, [travel]);
  const raw = useTransform([scrollY, travel], ([y, t]: number[]) =>
    clamp(y / t),
  );
  const spring = useSpring(raw, { stiffness: 85, damping: 26, mass: 0.65 }); // calm, unhurried scroll glide
  const p = reduce ? raw : spring;

  /* pointer + idle sway (touch screens have no hover, so they drift on their own) */
  const px = useMotionValue(0);
  const py = useMotionValue(0);
  const sx = useSpring(px, { stiffness: 70, damping: 20, mass: 0.7 });
  const sy = useSpring(py, { stiffness: 70, damping: 20, mass: 0.7 });
  const idle = useMotionValue(0);
  const idleAmp = useMotionValue(0.2);
  const k = useMotionValue(1);
  useEffect(() => {
    k.set(reduce ? 0 : 1);
  }, [reduce, k]);
  useEffect(() => {
    if (reduce) return;
    idleAmp.set(window.matchMedia("(pointer: coarse)").matches ? 0.6 : 0.2);
    const loop = animate(idle, [-1, 1], {
      duration: 10,
      ease: "easeInOut",
      repeat: Infinity,
      repeatType: "mirror",
    });
    const move = (e: PointerEvent) => {
      if (e.pointerType === "touch") return;
      px.set((e.clientX / window.innerWidth) * 2 - 1);
      py.set((e.clientY / window.innerHeight) * 2 - 1);
    };
    const rest = () => {
      px.set(0);
      py.set(0);
    };
    window.addEventListener("pointermove", move, { passive: true });
    document.documentElement.addEventListener("mouseleave", rest);
    return () => {
      loop.stop();
      window.removeEventListener("pointermove", move);
      document.documentElement.removeEventListener("mouseleave", rest);
    };
  }, [reduce, idle, idleAmp, px, py]);
  const mx = useTransform([sx, idle, idleAmp], ([a, b, c]: number[]) =>
    clamp(a + b * c, -1.2, 1.2),
  );
  const my = sy;

  /* arrival: brief cloud reveal after the initial loading screen; skipped when navigating between pages */
  const reveal = useMotionValue(skipCurtain ? 1 : 0);
  const [awake, setAwake] = useState(skipCurtain);
  const [curtain, setCurtain] = useState(!skipCurtain);
  useMotionValueEvent(reveal, "change", (v: number) => {
    if (v >= 0.58) setAwake(true);
    if (v >= 0.98) setCurtain(false);
  });
  useEffect(() => {
    if (skipCurtain || reduce || window.scrollY > 80) {
      reveal.set(1);
      queueMicrotask(() => {
        setAwake(true);
        setCurtain(false);
      });
      return;
    }
    if (!contentVisible) return;
    let cancelled = false;
    let ctl: { stop: () => void } | undefined;
    const found =
      rootRef.current?.querySelectorAll<HTMLImageElement>("img[data-critical]");
    const imgs: HTMLImageElement[] = found ? Array.from(found) : [];
    const ready = Promise.all(
      imgs.map((i) => i.decode().catch(() => undefined)),
    );
    Promise.race([ready, new Promise((r) => setTimeout(r, 600))]).then(() => {
      if (!cancelled)
        ctl = animate(reveal, 1, { duration: 1.65, ease: "linear" });
    });
    return () => {
      cancelled = true;
      ctl?.stop();
    };
  }, [skipCurtain, contentVisible, reduce, reveal]);

  const ctx = useMemo<Ctx>(
    () => ({ mx, my, p, reveal, sw, sh, k }),
    [mx, my, p, reveal, sw, sh, k],
  );

  /* what is visible: castle exterior → both (cross-fade) → classic night backdrop */
  const [phase, setPhase] = useState<"ext" | "both" | "sky">("ext");
  const [veil, setVeil] = useState(false);
  const [lakeOn, setLakeOn] = useState(true);
  useMotionValueEvent(p, "change", (v: number) => {
    setPhase((cur) => {
      if (cur === "ext") return v > 0.22 ? "both" : cur;
      if (cur === "both") return v < 0.18 ? "ext" : v > 0.9 ? "sky" : cur;
      return v < 0.86 ? "both" : cur;
    });
    setVeil((cur) => (cur ? !(v < 0.14 || v > 0.96) : v > 0.16 && v < 0.94));
    setLakeOn((cur) => (cur ? v < 0.78 : v < 0.74));
  });

  const scrimOpacity = useTransform(
    p,
    (v: number) => 0.28 + 0.4 * smooth(0.45, 0.95, v),
  );

  return (
    <div
      ref={rootRef}
      aria-hidden="true"
      data-castle-backdrop=""
      className={`pointer-events-none fixed left-0 top-0 -z-10 w-full overflow-hidden bg-[#04050b]${awake ? " cb-awake" : ""}`}
      style={{ height: "100lvh", containerType: "inline-size" }}
    >
      <style>{CSS}</style>

      {/* keep Exterior mounted (display:none when in sky) so stageRef never detaches and compositor stays idle below */}
      <div
        ref={stageRef}
        className="cb-stage"
        style={{ display: phase === "sky" ? "none" : "block" }}
      >
        <Exterior ctx={ctx} paused={!lakeOn} lakeRef={lakeRef} />
      </div>
      {phase !== "ext" && <NightScene p={p} pageProgress={pageProgress} />}
      {veil && <Veil p={p} />}
      {curtain && <Curtain reveal={reveal} />}

      {/* vignette + readability scrim (grows as you leave the castle so the chapters stay legible) */}
      <motion.div
        className="absolute inset-0"
        style={{
          opacity: scrimOpacity,
          background:
            "radial-gradient(120% 90% at 50% 40%, transparent 38%, rgba(4,5,11,.7) 100%), linear-gradient(to bottom, rgba(4,5,11,.1), rgba(4,5,11,.4))",
        }}
      />
    </div>
  );
}

export default CastleBackdrop;
