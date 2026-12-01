import { useCallback, useEffect, useRef } from "react";
import {
  animate,
  motion,
  useMotionValue,
  useReducedMotion,
  useTransform,
} from "motion/react";
import type { MotionValue } from "motion/react";

/* ───────────── colour helpers ───────────── */

/** Structurally the same as `LogoPalette` from house-pallete.ts. */
export type Palette = { top: string; mid: string; bottom: string };
export type RGB = [number, number, number];
export type PaletteRgb = { top: RGB; mid: RGB; bottom: RGB };

export const WHITE: RGB = [255, 255, 255];

export const clamp = (v: number, min: number, max: number) =>
  Math.min(max, Math.max(min, v));

export function hexToRgb(hex: string): RGB {
  let h = hex.trim().replace("#", "");
  if (h.length === 3)
    h = h
      .split("")
      .map((c) => c + c)
      .join("");
  const n = parseInt(h.slice(0, 6), 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}

export const mixRgb = (a: RGB, b: RGB, t: number): RGB => [
  a[0] + (b[0] - a[0]) * t,
  a[1] + (b[1] - a[1]) * t,
  a[2] + (b[2] - a[2]) * t,
];

export const rgbCss = (c: RGB) =>
  `rgb(${Math.round(c[0])},${Math.round(c[1])},${Math.round(c[2])})`;

export const paletteToRgb = (p: Palette): PaletteRgb => ({
  top: hexToRgb(p.top),
  mid: hexToRgb(p.mid),
  bottom: hexToRgb(p.bottom),
});

/** t = 0 gives the top stop, 0.5 the middle one, 1 the bottom one. */
export const gradientAt = (p: PaletteRgb, t: number): RGB =>
  t < 0.5
    ? mixRgb(p.top, p.mid, t * 2)
    : mixRgb(p.mid, p.bottom, (t - 0.5) * 2);

/* ───────────── tiny deterministic hash (fake git SHAs) ───────────── */

export function shortHash(input: string): string {
  let h = 2166136261;
  for (let i = 0; i < input.length; i++) {
    h ^= input.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return (h >>> 0).toString(16).padStart(8, "0").slice(0, 7);
}

/* ───────────── text effects driven by motion values ─────────────
 * They update the DOM text directly, so nothing re-renders per frame. */

/** Types `text` out character by character while `play` is true. */
export function useTyped(
  text: string,
  opts: { play: boolean; delay?: number; cps?: number },
): MotionValue<string> {
  const { play, delay = 0, cps = 30 } = opts;
  const reduced = useReducedMotion();
  const count = useMotionValue(0);
  const shown = useTransform(count, (v) => text.slice(0, Math.round(v)));

  useEffect(() => {
    if (!play) {
      count.set(0);
      return undefined;
    }
    if (reduced) {
      count.set(text.length);
      return undefined;
    }
    const controls = animate(count, text.length, {
      duration: Math.max(0.2, text.length / cps),
      delay,
      ease: "linear",
    });
    return () => controls.stop();
  }, [play, reduced, text, delay, cps, count]);

  return shown;
}

const GLYPHS = "!<>-_/[]{}=+*^?#%&";

function scramble(text: string, progress: number) {
  const settled = Math.floor(text.length * progress);
  let out = "";
  for (let i = 0; i < text.length; i++) {
    const ch = text[i];
    out +=
      ch === " " || i < settled
        ? ch
        : GLYPHS[Math.floor(Math.random() * GLYPHS.length)];
  }
  return out;
}

/** Decodes `text` from random glyphs. Call `run()` to replay it. */
export function useScramble(text: string) {
  const reduced = useReducedMotion();
  const progress = useMotionValue(1);
  const display = useTransform(progress, (p) =>
    p >= 1 ? text : scramble(text, p),
  );
  const controls = useRef<{ stop: () => void } | null>(null);

  const run = useCallback(
    (duration = 0.7) => {
      if (reduced) return;
      controls.current?.stop();
      progress.set(0);
      controls.current = animate(progress, 1, { duration, ease: "easeOut" });
    },
    [progress, reduced],
  );

  useEffect(() => () => controls.current?.stop(), []);

  return { display, run };
}

/* ───────────── blinking terminal cursor ───────────── */

export function BlinkCursor({ className = "" }: { className?: string }) {
  return (
    <motion.span
      aria-hidden
      className={`ml-0.5 inline-block h-[1.1em] w-[0.5ch] translate-y-[0.2em] ${className}`}
      style={{ background: "currentColor" }}
      animate={{ opacity: [1, 1, 0, 0] }}
      transition={{
        duration: 1.05,
        repeat: Infinity,
        times: [0, 0.5, 0.5, 1],
        ease: "linear",
      }}
    />
  );
}
