"use client";

/**
 * ThreeWorld – the fixed, full-screen 3D background (drop-in replacement for <AsciiWorld />).
 *
 *  • Real-time Three.js scene: Hogwarts → Forbidden Forest → Quidditch pitch → Great Hall →
 *    Hogwarts Express, all procedural (no asset downloads), lit by moon + candlelight, with fog,
 *    bloom, volumetric-style mist, particles and a cinematic scroll-driven camera.
 *  • `progress` (0‒1) is the only thing that moves the story. Pass an already-smoothed value.
 *  • Mouse / touch / gyroscope give lateral parallax; the cursor carries a wand light and clicks
 *    release a burst of sparks tinted with the site's --brand colour.
 *
 * Needs a stacking-context parent (`isolate`) so the -z-10 layer sits behind your content.
 */

import { useEffect, useRef, useState } from "react";
import { motion, useReducedMotion, type MotionValue } from "motion/react";
import { ThreeEngine, type RGB } from "@/lib/three/engine";

export interface ThreeWorldProps {
  /** Scroll progress 0‒1 through the whole journey (already smoothed is best). */
  progress: MotionValue<number>;
  /** Optional fade for the whole canvas (also pauses rendering at ~0). */
  opacity?: MotionValue<number>;
  /** Fires once the first frame has been painted. */
  onReady?: () => void;
  className?: string;
}

/** Any CSS colour (hex, rgb, oklch, "212 175 55" channel triplets) → RGB. */
function parseCssColor(raw: string): RGB | null {
  const v = raw.trim();
  if (!v) return null;
  const triplet = v.match(/^(\d{1,3})[\s,]+(\d{1,3})[\s,]+(\d{1,3})$/);
  if (triplet) return [+triplet[1], +triplet[2], +triplet[3]];
  const c = document.createElement("canvas");
  c.width = c.height = 1;
  const g = c.getContext("2d", { willReadFrequently: true });
  if (!g) return null;
  g.fillStyle = "#010203";
  g.fillStyle = v;
  if (g.fillStyle === "#010203") return null;
  g.clearRect(0, 0, 1, 1);
  g.fillRect(0, 0, 1, 1);
  const d = g.getImageData(0, 0, 1, 1).data;
  return [d[0], d[1], d[2]];
}

/** The site's current brand colour, nudged to be readable on dark. */
function readBrand(el: Element): RGB | undefined {
  const rgb = parseCssColor(getComputedStyle(el).getPropertyValue("--brand"));
  if (!rgb) return undefined;
  const l = 0.2126 * rgb[0] + 0.7152 * rgb[1] + 0.0722 * rgb[2];
  if (l >= 110) return rgb;
  const k = 0.4;
  return [
    rgb[0] + (255 - rgb[0]) * k,
    rgb[1] + (255 - rgb[1]) * k,
    rgb[2] + (255 - rgb[2]) * k,
  ].map(Math.round) as RGB;
}

export function ThreeWorld({
  progress,
  opacity,
  onReady,
  className = "",
}: ThreeWorldProps) {
  const boxRef = useRef<HTMLDivElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const engineRef = useRef<ThreeEngine | null>(null);
  const readyRef = useRef(onReady);
  const reduce = useReducedMotion();
  const reduceRef = useRef(!!reduce);
  const [shown, setShown] = useState(false);

  useEffect(() => {
    readyRef.current = onReady;
  }, [onReady]);

  useEffect(() => {
    reduceRef.current = !!reduce;
    engineRef.current?.setReducedMotion(!!reduce);
  }, [reduce]);

  useEffect(() => {
    const box = boxRef.current;
    const canvas = canvasRef.current;
    if (!box || !canvas) return;

    let disposed = false;
    let teardown: (() => void) | null = null;

    // Let the page paint first – building the first scene takes a moment.
    const boot = window.setTimeout(() => {
      if (disposed) return;
      const touch = window.matchMedia("(pointer: coarse)").matches;
      const mobile = touch || window.matchMedia("(max-width: 767px)").matches;

      let engine: ThreeEngine;
      try {
        engine = new ThreeEngine(canvas, {
          mobile,
          reducedMotion: reduceRef.current,
          accent: readBrand(box),
          onReady: () => {
            setShown(true);
            readyRef.current?.();
          },
        });
      } catch (e) {
        console.warn(
          "[ThreeWorld] WebGL unavailable – keeping the plain background.",
          e,
        );
        return;
      }
      engineRef.current = engine;

      /* size: observe the fixed box (100lvh, so the mobile URL bar never resizes it) */
      const fit = () => {
        const r = box.getBoundingClientRect();
        engine.resize(r.width, r.height, window.devicePixelRatio || 1);
      };
      fit();
      let resizeTimer = 0;
      const ro = new ResizeObserver(() => {
        window.clearTimeout(resizeTimer);
        resizeTimer = window.setTimeout(fit, 140);
      });
      ro.observe(box);

      /* progress + visibility */
      engine.setProgress(progress.get());
      const offProgress = progress.on("change", (v) => engine.setProgress(v));
      let tabVisible = !document.hidden;
      let faded = false;
      const sync = () => engine.setActive(tabVisible && !faded);
      const offOpacity = opacity?.on("change", (v) => {
        const hide = v < 0.01;
        if (hide !== faded) {
          faded = hide;
          sync();
        }
      });
      const onVisibility = () => {
        tabVisible = !document.hidden;
        sync();
      };
      document.addEventListener("visibilitychange", onVisibility);

      /* input: pointer parallax + wand light + click sparks */
      const onMove = (e: PointerEvent) => {
        engine.setPointer(
          (e.clientX / window.innerWidth) * 2 - 1,
          (e.clientY / window.innerHeight) * 2 - 1,
          e.clientX,
          e.clientY,
        );
      };
      const onLeave = () => engine.pointerLeave();
      const onDown = (e: PointerEvent) => {
        onMove(e);
        engine.burst(e.clientX, e.clientY);
      };
      const onUp = (e: PointerEvent) => {
        if (e.pointerType !== "mouse") engine.pointerLeave();
      };
      window.addEventListener("pointermove", onMove, { passive: true });
      window.addEventListener("pointerdown", onDown, { passive: true });
      window.addEventListener("pointerup", onUp, { passive: true });
      window.addEventListener("pointercancel", onUp, { passive: true });
      document.documentElement.addEventListener("pointerleave", onLeave);
      window.addEventListener("blur", onLeave);

      /* gyroscope parallax where no permission prompt is needed (Android) */
      const onTilt = (e: DeviceOrientationEvent) => {
        if (e.gamma == null || e.beta == null) return;
        engine.setTilt(e.gamma / 22, (e.beta - 50) / 26);
      };
      const DOE = (
        window as unknown as {
          DeviceOrientationEvent?: { requestPermission?: unknown };
        }
      ).DeviceOrientationEvent;
      const tilt =
        touch && !!DOE && typeof DOE.requestPermission !== "function";
      if (tilt)
        window.addEventListener("deviceorientation", onTilt, { passive: true });

      /* follow the site theme: --brand colours the wand light and the sparks */
      const mo = new MutationObserver(() => {
        const c = readBrand(box);
        if (c) engine.setAccent(c);
      });
      mo.observe(document.documentElement, {
        attributes: true,
        attributeFilter: ["class", "data-theme", "style"],
      });

      engine.start();

      teardown = () => {
        engine.dispose();
        engineRef.current = null;
        window.clearTimeout(resizeTimer);
        ro.disconnect();
        mo.disconnect();
        offProgress();
        offOpacity?.();
        document.removeEventListener("visibilitychange", onVisibility);
        window.removeEventListener("pointermove", onMove);
        window.removeEventListener("pointerdown", onDown);
        window.removeEventListener("pointerup", onUp);
        window.removeEventListener("pointercancel", onUp);
        document.documentElement.removeEventListener("pointerleave", onLeave);
        window.removeEventListener("blur", onLeave);
        if (tilt) window.removeEventListener("deviceorientation", onTilt);
      };
    }, 30);

    return () => {
      disposed = true;
      window.clearTimeout(boot);
      teardown?.();
    };
    // progress / opacity are stable MotionValues
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  return (
    <motion.div
      ref={boxRef}
      aria-hidden="true"
      style={opacity ? { opacity } : undefined}
      className={`pointer-events-none fixed inset-x-0 top-0 -z-10 h-screen h-[100lvh] overflow-hidden bg-[#080808] ${className}`}
    >
      <canvas
        ref={canvasRef}
        className={`absolute top-0 left-0 transition-opacity duration-[1800ms] ease-out ${
          shown ? "opacity-100" : "opacity-0"
        }`}
      />
      {/* keeps the navbar and the page foot legible */}
      <div className="absolute inset-0 bg-[linear-gradient(to_bottom,rgba(8,8,8,0.55)_0%,transparent_18%,transparent_70%,rgba(8,8,8,0.55)_100%)]" />
    </motion.div>
  );
}

export default ThreeWorld;
