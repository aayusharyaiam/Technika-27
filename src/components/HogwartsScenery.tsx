"use client";

import Image from "next/image";
import { useSyncExternalStore } from "react";
import { motion, useTransform, type MotionValue } from "motion/react";
import { MistLayer, useMist } from "./Atmosphere";
import { Depth, useScene } from "./home-motion";
import HogwartsLake from "./HogwartsLake";

function useIsMobile() {
  return useSyncExternalStore(
    (cb) => {
      const m = window.matchMedia("(max-width: 767px)");
      m.addEventListener("change", cb);
      return () => m.removeEventListener("change", cb);
    },
    () => window.matchMedia("(max-width: 767px)").matches,
    () => false,
  );
}

/**
 * Custom luminous full moon (crafted with CSS/SVG luminescence — no image file).
 */
function GlowingMoon({ mobile }: { mobile: boolean }) {
  return (
    <div
      className="relative flex items-center justify-center select-none"
      style={{
        width: mobile ? 44 : 62,
        height: mobile ? 44 : 62,
      }}
    >
      {/* Wide atmospheric teal-silver moonlight bloom across clouds */}
      <div
        className="pointer-events-none absolute -inset-[280%] rounded-full"
        style={{
          background:
            "radial-gradient(circle, rgba(168, 224, 232, 0.34) 0%, rgba(92, 170, 184, 0.16) 36%, rgba(16, 48, 62, 0.06) 62%, transparent 78%)",
        }}
      />

      {/* Tight inner lunar halo */}
      <motion.div
        animate={{ scale: [1, 1.07, 1], opacity: [0.72, 0.92, 0.72] }}
        transition={{ duration: 6.5, repeat: Infinity, ease: "easeInOut" }}
        className="pointer-events-none absolute -inset-[75%] rounded-full"
        style={{
          background:
            "radial-gradient(circle, rgba(236, 249, 255, 0.58) 0%, rgba(145, 210, 222, 0.25) 55%, transparent 78%)",
        }}
      />

      {/* Crisp luminous lunar disc with subtle surface maria shading */}
      <div
        className="relative h-full w-full overflow-hidden rounded-full"
        style={{
          background:
            "radial-gradient(circle at 38% 34%, #ffffff 0%, #f1f6f9 55%, #d6e4eb 100%)",
          boxShadow:
            "0 0 28px 6px rgba(226, 246, 255, 0.75), 0 0 72px 18px rgba(130, 205, 218, 0.45)",
        }}
      >
        <div
          className="absolute inset-0 opacity-20"
          style={{
            background: [
              "radial-gradient(circle 14px at 32% 35%, #8da0ac, transparent 70%)",
              "radial-gradient(circle 18px at 64% 48%, #8296a2, transparent 75%)",
              "radial-gradient(circle 10px at 44% 72%, #8c9fa9, transparent 70%)",
            ].join(","),
          }}
        />
      </div>
    </div>
  );
}

/**
 * Multi-layered Clash-of-Clans depth parallax Hogwarts scenery:
 *  - Far (z-0 / z-1): Sky + Glowing Moon + Back Cloud Bank + Mountain Ridge (slowest)
 *  - Water (z-2): WebGL HogwartsLake along bottom shoreline
 *  - Mid-Far (z-3): Upscaled Main Hogwarts Castle & Cliff sitting ABOVE the lake
 *  - Mid-Near (z-4): Upscaled Right Great Hall Keep sitting ABOVE the lake
 *  - Nearest Foreground (z-5): Upscaled Boathouse floating ABOVE the lake (fastest)
 *  - Scroll Portal (z-9): Dark translucent clouds swell smoothly in then vanish inside castle
 */
export function HogwartsScenery({ exit }: { exit: MotionValue<number> }) {
  const mist = useMist();
  const isMobile = useIsMobile();
  const { reduce } = useScene();
  const k = reduce ? 0 : 1;

  // Overall scenery fades out smoothly right as clouds open inside the castle
  const sceneOpacity = useTransform(exit, [0.74, 0.96], [1, 0]);
  const sceneVisibility = useTransform(exit, (v): "visible" | "hidden" =>
    v > 0.985 ? "hidden" : "visible",
  );

  // Clash-of-Clans scroll depth ratios (far = slowest, near = fastest)
  const moonY = useTransform(exit, [0, 0.8], [0, -52 * k]);
  const moonScale = useTransform(exit, [0, 0.8], [1, 1 - 0.04 * k]);
  const moonOpacity = useTransform(exit, [0.46, 0.78], [1, 0]);

  const ridgeY = useTransform(exit, [0, 0.85], [0, 48 * k]);
  const ridgeScale = useTransform(exit, [0, 0.85], [1, 1 + 0.06 * k]);

  // Castle flies closer as you descend toward the entrance
  const castleY = useTransform(exit, [0, 0.85], [0, 88 * k]);
  const castleScale = useTransform(exit, [0, 0.85], [1, 1 + 0.24 * k]);
  const castleOpacity = useTransform(exit, [0.55, 0.86], [1, 0]);

  const keepY = useTransform(exit, [0, 0.85], [0, 118 * k]);
  const keepScale = useTransform(exit, [0, 0.85], [1, 1 + 0.34 * k]);
  const keepX = useTransform(exit, [0, 0.85], [0, 34 * k]);

  // Lake & foreground boathouse rush fastest past the camera
  const lakeY = useTransform(exit, [0, 0.8], [0, 95 * k]);
  const lakeOpacity = useTransform(exit, [0.52, 0.84], [1, 0]);

  const boatY = useTransform(exit, [0, 0.72], [0, 165 * k]);
  const boatX = useTransform(exit, [0, 0.72], [0, -64 * k]);
  const boatScale = useTransform(exit, [0, 0.72], [1, 1 + 0.35 * k]);
  const boatOpacity = useTransform(exit, [0.38, 0.7], [1, 0]);

  // Scroll-driven dark translucent cloud transition:
  // subtle atmospheric clouds in hero -> billow in thick -> part & vanish inside castle
  const baseCloudsOpacity = useTransform(exit, [0, 0.3, 0.75], [0.75, 0.95, 0]);
  const portalCloudsOpacity = useTransform(
    exit,
    [0.16, 0.42, 0.62, 0.92],
    [0, 0.94, 0.92, 0],
  );
  const portalScale = useTransform(exit, [0.16, 0.55, 0.92], [0.9, 1.08, 1.24]);
  const portalLeftX = useTransform(exit, [0.22, 0.52, 0.92], ["-12%", "0%", "-26%"]);
  const portalRightX = useTransform(exit, [0.22, 0.52, 0.92], ["12%", "0%", "26%"]);
  const portalRiseY = useTransform(exit, [0.16, 0.92], ["18%", "-18%"]);

  const moonX = isMobile ? 0.68 : 0.56;

  return (
    <motion.div
      aria-hidden="true"
      style={{ opacity: sceneOpacity, visibility: sceneVisibility }}
      className="pointer-events-none absolute inset-0 z-0 overflow-hidden bg-[#03080e]"
    >
      {/* ─── LAYER 0: Moonlit Nocturnal Teal Sky ─── */}
      <div
        className="absolute inset-0 z-0"
        style={{
          background: isMobile
            ? "radial-gradient(85% 48% at 68% 30%, rgba(44, 112, 128, 0.42) 0%, rgba(14, 42, 54, 0.32) 42%, rgba(3, 8, 14, 0.96) 82%), linear-gradient(180deg, #02050a 0%, #05131c 48%, #02060a 100%)"
            : "radial-gradient(62% 56% at 56% 24%, rgba(46, 118, 134, 0.44) 0%, rgba(16, 48, 60, 0.34) 40%, rgba(3, 8, 14, 0.96) 82%), linear-gradient(180deg, #02050a 0%, #061620 50%, #02060a 100%)",
        }}
      />

      {/* ─── LAYER 1 (FARTHEST): Glowing Moon & High Sky Clouds (Moves Slowest) ─── */}
      <motion.div
        style={{ y: moonY, scale: moonScale, opacity: moonOpacity }}
        className="absolute inset-0 z-[1]"
      >
        <Depth
          mx={-5}
          my={-3}
          className={
            isMobile
              ? "absolute left-[65%] top-[28%] -translate-x-1/2 -translate-y-1/2"
              : "absolute left-[56%] top-[24%] -translate-x-1/2 -translate-y-1/2"
          }
        >
          <GlowingMoon mobile={isMobile} />
        </Depth>

        <Depth mx={-7} my={-4} className="absolute inset-0">
          <MistLayer
            tex={mist?.soft}
            className="top-[0%] h-[54%]"
            color="rgba(18, 48, 58, 0.72)"
            opacity={0.78}
            duration={160}
          />
          <MistLayer
            tex={mist?.wisp}
            className="top-[8%] h-[42%]"
            color="rgba(128, 200, 214, 0.24)"
            opacity={0.55}
            duration={120}
            reverse
          />
        </Depth>
      </motion.div>

      {/* ─── LAYER 1B (SLOW-MID): Distant Mountain Ridge + Dark Clouds Behind Towers ─── */}
      <motion.div
        style={{ y: ridgeY, scale: ridgeScale, transformOrigin: "50% 65%" }}
        className="absolute inset-0 z-[1]"
      >
        <Depth mx={-9} my={-5} className="absolute inset-0">
          <svg
            viewBox="0 0 1440 420"
            preserveAspectRatio="none"
            className={`absolute inset-x-0 w-full ${
              isMobile ? "bottom-[31svh] h-[28svh]" : "bottom-[22svh] h-[36svh]"
            }`}
          >
            <path
              d="M0 320 L180 265 L390 295 L640 240 L890 190 L1140 120 L1320 148 L1440 165 L1440 420 L0 420 Z"
              fill="#07131b"
              opacity="0.92"
            />
            <path
              d="M0 350 L240 295 L510 315 L770 250 L1020 220 L1240 175 L1440 205 L1440 420 L0 420 Z"
              fill="#050e15"
              opacity="0.96"
            />
          </svg>

          <motion.div style={{ opacity: baseCloudsOpacity }} className="absolute inset-0">
            <MistLayer
              tex={mist?.veil}
              className={isMobile ? "top-[16%] h-[46%]" : "top-[12%] h-[50%]"}
              color="rgba(8, 22, 30, 0.78)"
              opacity={0.72}
              duration={110}
            />
          </motion.div>
        </Depth>
      </motion.div>

      {/* ─── LAYER 2 (LAKE WATERPLANE): Renders BELOW Castle, Keep & Boathouse ─── */}
      <motion.div
        style={{ y: lakeY, opacity: lakeOpacity }}
        className="absolute inset-x-0 bottom-0 z-[2]"
      >
        <HogwartsLake
          className="w-full"
          height={isMobile ? "36svh" : "29svh"}
          moonX={moonX}
          lights={[
            { x: isMobile ? 0.22 : 0.24, strength: 0.9, width: 0.015 },
            { x: isMobile ? 0.78 : 0.68, strength: 0.85, width: 0.022 },
            { x: isMobile ? 0.56 : 0.48, strength: 0.45, width: 0.016 },
          ]}
        />
      </motion.div>

      {/* ─── LAYER 3 (MID-FAR): Upscaled Hogwarts Castle Sitting Above Lake Horizon ─── */}
      <motion.div
        style={{
          y: castleY,
          scale: castleScale,
          opacity: castleOpacity,
          transformOrigin: "54% 72%",
        }}
        className="absolute inset-0 z-[3]"
      >
        <Depth mx={-14} my={-6} className="absolute inset-0">
          <div
            className={
              isMobile
                ? "absolute inset-x-[-2%] bottom-[31svh] aspect-[565/434] w-[104vw]"
                : "absolute left-1/2 bottom-[21svh] aspect-[565/434] w-[min(90vw,1080px)] -translate-x-1/2 md:bottom-[20svh]"
            }
          >
            {/* Feathered mask on right seam prevents duplicate spires behind the separate Keep layer */}
            <div
              className="relative h-full w-full"
              style={{
                maskImage:
                  "linear-gradient(to right, #000 0%, #000 58%, rgba(0,0,0,0.45) 66%, transparent 74%)",
                WebkitMaskImage:
                  "linear-gradient(to right, #000 0%, #000 58%, rgba(0,0,0,0.45) 66%, transparent 74%)",
              }}
            >
              <Image
                src="/images/hero/hogwarts-castle.png"
                alt=""
                fill
                priority
                quality={90}
                sizes="(max-width: 768px) 104vw, 1080px"
                className="object-contain object-bottom drop-shadow-[0_18px_40px_rgba(0,0,0,0.85)]"
              />
            </div>
          </div>
        </Depth>
      </motion.div>

      {/* ─── LAYER 4 (MID-NEAR): Upscaled Right Great Hall Keep Sitting Above Lake Horizon ─── */}
      <motion.div
        style={{
          x: keepX,
          y: keepY,
          scale: keepScale,
          opacity: castleOpacity,
          transformOrigin: "72% 72%",
        }}
        className="absolute inset-0 z-[4]"
      >
        <Depth mx={-22} my={-9} className="absolute inset-0">
          <div
            className={
              isMobile
                ? "absolute inset-x-[-2%] bottom-[31svh] aspect-[565/434] w-[104vw]"
                : "absolute left-1/2 bottom-[21svh] aspect-[565/434] w-[min(90vw,1080px)] -translate-x-1/2 md:bottom-[20svh]"
            }
          >
            <div className="relative ml-auto h-[84%] w-[48%] translate-y-[6%]">
              <Image
                src="/images/hero/hogwarts-keep.png"
                alt=""
                fill
                priority
                quality={90}
                sizes="(max-width: 768px) 54vw, 540px"
                className="object-contain object-bottom drop-shadow-[0_18px_42px_rgba(0,0,0,0.85)]"
              />
            </div>
          </div>
        </Depth>
      </motion.div>

      {/* ─── LAYER 5 (NEAREST FOREGROUND): Upscaled Boathouse Above Lake Surface (Moves Fastest) ─── */}
      <motion.div
        style={{
          x: boatX,
          y: boatY,
          scale: boatScale,
          opacity: boatOpacity,
          transformOrigin: "20% 85%",
        }}
        className="absolute inset-0 z-[5]"
      >
        <Depth mx={-36} my={-14} className="absolute inset-0">
          <div
            className={
              isMobile
                ? "absolute bottom-[25svh] left-[5%] aspect-[544/422] w-[39vw] max-w-[205px]"
                : "absolute bottom-[13svh] left-[13%] aspect-[544/422] w-[22vw] max-w-[295px]"
            }
          >
            <Image
              src="/images/hero/hogwarts-boathouse.png"
              alt=""
              fill
              priority
              quality={90}
              sizes="(max-width: 768px) 40vw, 300px"
              className="object-contain object-bottom drop-shadow-[0_14px_26px_rgba(0,0,0,0.9)]"
            />
          </div>
        </Depth>
      </motion.div>

      {/* ─── LAYER 6 (HERO-TO-CASTLE CLOUD PORTAL): Swells in cleanly, parts & vanishes inside castle ─── */}
      <motion.div
        style={{
          opacity: portalCloudsOpacity,
          scale: portalScale,
          y: portalRiseY,
        }}
        className="pointer-events-none absolute -inset-[12%] z-[9]"
      >
        <motion.div style={{ x: portalLeftX }} className="absolute inset-0">
          <MistLayer
            tex={mist?.soft}
            className="left-[-15%] top-[10%] h-[78%]"
            color="rgba(6, 15, 22, 0.9)"
            opacity={0.92}
            duration={55}
          />
        </motion.div>

        <motion.div style={{ x: portalRightX }} className="absolute inset-0">
          <MistLayer
            tex={mist?.veil}
            className="right-[-15%] top-[18%] h-[82%]"
            color="rgba(12, 32, 42, 0.85)"
            opacity={0.86}
            duration={48}
            reverse
          />
        </motion.div>

        <MistLayer
          tex={mist?.wisp}
          className="bottom-[4%] h-[68%]"
          color="rgba(94, 158, 172, 0.28)"
          opacity={0.7}
          duration={40}
        />

        {/* Atmospheric dark cloud density gradient so transition inside castle feels lush & seamless */}
        <div
          className="absolute inset-0"
          style={{
            background:
              "radial-gradient(ellipse 85% 65% at 50% 55%, rgba(4,10,16,0.72) 0%, rgba(2,6,11,0.88) 70%, transparent 100%)",
          }}
        />
      </motion.div>
    </motion.div>
  );
}
