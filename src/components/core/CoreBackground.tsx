"use client";

import { useEffect, useRef, useState } from "react";
// ⚠️ Adjust this path to wherever your HouseProvider / useHouse lives.
import { useHouse } from "@/components/house-provider";
import { createBackground } from "./background-engine";
import { getLogoPalette } from "@/components/dynamic-loading/house-palette";

/**
 * Fixed, full-viewport animated canvas that sits behind the whole site.
 * Colours follow the active house. It only starts animating once `ready`
 * is true (so it doesn't compete with the loader) and then fades in.
 *
 * Pages must NOT paint their own solid background over it – remove
 * `bg-[#080808]` etc. from page wrappers and let this show through.
 */
export function CoreBackground({
  ready = true,
  bg = "#080808",
}: {
  ready?: boolean;
  /** Solid colour under the canvas – match your page background */
  bg?: string;
}) {
  const { house } = useHouse();
  const colors = getLogoPalette(house);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const colorsRef = useRef(colors);
  const engineRef = useRef<ReturnType<typeof createBackground> | null>(null);
  const [live, setLive] = useState(false);

  // Always hand the engine the latest house colours (it eases towards them)
  useEffect(() => {
    colorsRef.current = colors;
    engineRef.current?.refresh();
  }, [colors]);

  useEffect(() => {
    if (!ready) return;
    const canvas = canvasRef.current;
    if (!canvas) return;

    const reducedMotion = window.matchMedia(
      "(prefers-reduced-motion: reduce)",
    ).matches;
    const engine = createBackground(canvas, {
      bg,
      getColors: () => colorsRef.current,
      reducedMotion,
    });
    engineRef.current = engine;
    engine.start();
    setLive(true);

    return () => {
      engine.destroy();
      engineRef.current = null;
    };
  }, [ready, bg]);

  return (
    <div
      aria-hidden="true"
      className="pointer-events-none fixed inset-0 -z-10 overflow-hidden"
      style={{ backgroundColor: bg }}
    >
      <canvas
        ref={canvasRef}
        className={`block h-full w-full transition-opacity duration-[1400ms] ease-out motion-reduce:transition-none ${
          live ? "opacity-100" : "opacity-0"
        }`}
      />
      {/* soft vignette keeps text legible and pulls the eye to the centre */}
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
