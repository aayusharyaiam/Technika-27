"use client";

/**
 * Motion kit for the home page.
 *
 *  • <SceneProvider> – one smoothed pointer + scroll source shared by every layer
 *    (so there is a single scroll listener, not one per component) and the keyframes
 *    for the ambient effects (drifting mist, embers, candle flicker …).
 *  • <Depth>         – a parallax layer: pointer parallax (mx / my) + scroll drift (span).
 *  • <ScrollStage>   – a section that rises in and drifts out as you scroll past it.
 *  • WordsReveal / Rise / CountUp / Parallax – reveal primitives.
 *
 * Everything animates transform + opacity only, so it stays smooth on phones.
 */

import {
  createContext,
  Fragment,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useSyncExternalStore,
  type CSSProperties,
  type ReactNode,
} from "react";
import {
  animate,
  motion,
  useInView,
  useMotionValue,
  useReducedMotion,
  useScroll,
  useSpring,
  useTransform,
  type MotionValue,
  type Variants,
} from "motion/react";

export const EASE = [0.16, 1, 0.3, 1] as const;

export const vw = () =>
  typeof window === "undefined" ? 1280 : window.innerWidth;
export const vh = () =>
  typeof window === "undefined" ? 800 : window.innerHeight;

/** Tiny seeded PRNG – keeps generated scenery identical on server and client (no hydration drift). */
export function mulberry32(seed: number) {
  let a = seed | 0;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function useMedia(query: string) {
  return useSyncExternalStore(
    (cb) => {
      const m = window.matchMedia(query);
      m.addEventListener("change", cb);
      return () => m.removeEventListener("change", cb);
    },
    () => window.matchMedia(query).matches,
    () => false,
  );
}

/* ───────────────────────── scene context ───────────────────────── */

interface Scene {
  /** pointer −1…1, smoothed (stays 0 on touch devices) */
  px: MotionValue<number>;
  py: MotionValue<number>;
  /** page scroll in px / 0…1, smoothed */
  scrollY: MotionValue<number>;
  progress: MotionValue<number>;
  reduce: boolean;
  /** true on devices with a real hover pointer (laptop / desktop) */
  fine: boolean;
}

const SceneCtx = createContext<Scene | null>(null);

export function useScene(): Scene {
  const v = useContext(SceneCtx);
  if (!v) throw new Error("Wrap the home page in <SceneProvider>.");
  return v;
}

const CSS = `
@keyframes hx-drift{from{transform:translate3d(0,0,0)}to{transform:translate3d(-50%,0,0)}}
@keyframes hx-ember{
  0%{transform:translate3d(0,0,0);opacity:0}
  10%{opacity:var(--op,.8)}
  50%{transform:translate3d(var(--sway,30px),-55vh,0)}
  90%{opacity:var(--op,.8)}
  100%{transform:translate3d(calc(var(--sway,30px)*-.6),-112vh,0);opacity:0}
}
@keyframes hx-bob{0%,100%{transform:translate3d(0,0,0) rotate(-1.5deg)}50%{transform:translate3d(0,-9px,0) rotate(1.5deg)}}
@keyframes hx-flame{
  0%,100%{transform:scale(1,1) rotate(-1deg)}
  25%{transform:scale(.93,1.08) rotate(1.5deg)}
  50%{transform:scale(1.05,.95) rotate(-.6deg)}
  75%{transform:scale(.97,1.05) rotate(1deg)}
}
@keyframes hx-twinkle{0%,100%{opacity:.95}50%{opacity:.35}}
@keyframes hx-spin{to{transform:rotate(360deg)}}
@keyframes hx-breathe{0%,100%{transform:scale(.96);opacity:.7}50%{transform:scale(1.05);opacity:1}}
@keyframes hx-win{0%,100%{opacity:1}35%{opacity:.5}60%{opacity:.9}80%{opacity:.62}}
.hx-mist{animation:hx-drift 160s linear infinite;will-change:transform}
.hx-ember{animation:hx-ember linear infinite;will-change:transform,opacity}
.hx-bob{animation:hx-bob 7s ease-in-out infinite}
.hx-flame{animation:hx-flame 1.6s ease-in-out infinite;transform-origin:50% 90%}
.hx-twinkle-a{animation:hx-twinkle 5s ease-in-out infinite}
.hx-twinkle-b{animation:hx-twinkle 7s ease-in-out -2.5s infinite}
.hx-spin{animation:hx-spin 90s linear infinite}
.hx-spin-rev{animation:hx-spin 140s linear infinite reverse}
.hx-breathe{animation:hx-breathe 7s ease-in-out infinite}
.hx-win{animation:hx-win 6s ease-in-out infinite}
@media (prefers-reduced-motion:reduce){
  .hx-mist,.hx-ember,.hx-bob,.hx-flame,.hx-twinkle-a,.hx-twinkle-b,.hx-spin,.hx-spin-rev,.hx-breathe,.hx-win{animation:none!important}
  .hx-ember{opacity:0}
}
`;

export function SceneProvider({ children }: { children: ReactNode }) {
  const reduce = !!useReducedMotion();
  const fine = useMedia("(hover: hover) and (pointer: fine)");

  const rx = useMotionValue(0);
  const ry = useMotionValue(0);
  const px = useSpring(rx, { stiffness: 70, damping: 20, mass: 0.6 });
  const py = useSpring(ry, { stiffness: 70, damping: 20, mass: 0.6 });

  const { scrollY: rawY, scrollYProgress: rawP } = useScroll();
  const scrollY = useSpring(rawY, { stiffness: 170, damping: 30, mass: 0.5 });
  const progress = useSpring(rawP, { stiffness: 120, damping: 30, mass: 0.5 });

  useEffect(() => {
    if (!fine) return;
    const move = (e: PointerEvent) => {
      rx.set((e.clientX / window.innerWidth) * 2 - 1);
      ry.set((e.clientY / window.innerHeight) * 2 - 1);
    };
    window.addEventListener("pointermove", move, { passive: true });
    return () => window.removeEventListener("pointermove", move);
  }, [fine, rx, ry]);

  const value = useMemo<Scene>(
    () => ({ px, py, scrollY, progress, reduce, fine }),
    [px, py, scrollY, progress, reduce, fine],
  );

  return (
    <SceneCtx.Provider value={value}>
      <style>{CSS}</style>
      {children}
    </SceneCtx.Provider>
  );
}

/* ───────────────────────── parallax layer ───────────────────────── */

interface DepthProps {
  /** px of pointer parallax at the screen edge (negative = moves opposite the cursor) */
  mx?: number;
  my?: number;
  /** viewport-heights the layer drifts over the whole page (negative = upwards) */
  span?: number;
  className?: string;
  style?: CSSProperties;
  children?: ReactNode;
}

export function Depth({
  mx = 0,
  my = 0,
  span = 0,
  className,
  style,
  children,
}: DepthProps) {
  const { px, py, progress, reduce } = useScene();
  const k = reduce ? 0 : 1;
  const x = useTransform(px, (v) => v * mx * k);
  const y = useTransform(
    [py, progress],
    ([p, g]: number[]) => (p * my + g * span * vh()) * k,
  );
  return (
    <motion.div className={className} style={{ ...style, x, y }}>
      {children}
    </motion.div>
  );
}

/* ───────────────────────── scroll stage ───────────────────────── */

/**
 * A chapter wrapper. The outer <section> keeps its layout (so #anchors land exactly);
 * the inner layer rises + fades in as the chapter arrives and drifts up and out as it leaves.
 */
export function ScrollStage({
  id,
  className = "",
  children,
}: {
  id?: string;
  className?: string;
  children: ReactNode;
}) {
  const ref = useRef<HTMLElement | null>(null);
  const { reduce } = useScene();
  const k = reduce ? 0 : 1;
  const { scrollYProgress } = useScroll({
    target: ref,
    offset: ["start end", "end start"],
  });
  const p = useSpring(scrollYProgress, {
    stiffness: 150,
    damping: 30,
    mass: 0.4,
  });
  const opacity = useTransform(p, [0, 0.12, 0.84, 1], [0, 1, 1, 0]);
  const y = useTransform(p, [0, 0.16, 0.84, 1], [70 * k, 0, 0, -80 * k]);
  const scale = useTransform(
    p,
    [0, 0.16, 0.84, 1],
    [1 - 0.03 * k, 1, 1, 1 - 0.04 * k],
  );

  return (
    <section ref={ref} id={id} className={`relative scroll-mt-16 ${className}`}>
      <motion.div style={{ opacity, y, scale }}>{children}</motion.div>
    </section>
  );
}

/* ───────────────────────── reveal primitives ───────────────────────── */

/** Headline line: each word slides up out of a mask. */
export function WordsReveal({
  text,
  className = "",
  delay = 0,
}: {
  text: string;
  className?: string;
  delay?: number;
}) {
  const parent: Variants = {
    hidden: {},
    show: { transition: { staggerChildren: 0.075, delayChildren: delay } },
  };
  const child: Variants = {
    hidden: { y: "115%" },
    show: { y: "0%", transition: { duration: 1.1, ease: EASE } },
  };
  const words = text.split(" ");
  return (
    <motion.span
      className={`block ${className}`}
      aria-label={text}
      variants={parent}
      initial="hidden"
      whileInView="show"
      viewport={{ once: true, margin: "0px 0px -12% 0px" }}
    >
      {words.map((w, i) => (
        <Fragment key={`${w}-${i}`}>
          <span
            aria-hidden="true"
            className="-mb-[0.14em] inline-block overflow-hidden px-[0.04em] pb-[0.14em] align-bottom"
          >
            <motion.span
              variants={child}
              className="inline-block will-change-transform"
            >
              {w}
            </motion.span>
          </span>
          {i < words.length - 1 ? " " : null}
        </Fragment>
      ))}
    </motion.span>
  );
}

/** Soft "lumos" reveal: rises out of a blur. */
export function Rise({
  children,
  className = "",
  delay = 0,
  y = 26,
}: {
  children: ReactNode;
  className?: string;
  delay?: number;
  y?: number;
}) {
  const { reduce } = useScene();
  return (
    <motion.div
      className={className}
      initial={reduce ? false : { opacity: 0, y, filter: "blur(8px)" }}
      whileInView={{ opacity: 1, y: 0, filter: "blur(0px)" }}
      viewport={{ once: true, margin: "0px 0px -10% 0px" }}
      transition={{ duration: 1.2, delay, ease: EASE }}
    >
      {children}
    </motion.div>
  );
}

/** Counts up to `to` the first time it scrolls into view. */
export function CountUp({
  to,
  suffix = "",
  className = "",
}: {
  to: number;
  suffix?: string;
  className?: string;
}) {
  const ref = useRef<HTMLSpanElement | null>(null);
  const inView = useInView(ref, { once: true, margin: "0px 0px -12% 0px" });
  const reduce = useReducedMotion();

  useEffect(() => {
    const el = ref.current;
    if (!el || !inView) return;
    if (reduce) {
      el.textContent = `${to}${suffix}`;
      return;
    }
    const controls = animate(0, to, {
      duration: 1.9,
      ease: EASE,
      onUpdate: (v) => {
        el.textContent = `${Math.round(v)}${suffix}`;
      },
    });
    return () => controls.stop();
  }, [inView, reduce, to, suffix]);

  return (
    <span ref={ref} className={className} aria-label={`${to}${suffix}`}>
      {`0${suffix}`}
    </span>
  );
}

/** Drifts its children `distance` px against the scroll while it crosses the screen. */
export function Parallax({
  children,
  distance = 40,
  className = "",
}: {
  children: ReactNode;
  distance?: number;
  className?: string;
}) {
  const ref = useRef<HTMLDivElement | null>(null);
  const { reduce } = useScene();
  const d = reduce ? 0 : distance;
  const { scrollYProgress } = useScroll({
    target: ref,
    offset: ["start end", "end start"],
  });
  const y = useTransform(scrollYProgress, [0, 1], [d, -d]);
  return (
    <div ref={ref} className={className}>
      <motion.div style={{ y }}>{children}</motion.div>
    </div>
  );
}
