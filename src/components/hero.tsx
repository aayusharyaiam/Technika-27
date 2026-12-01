"use client";

/**
 * Hero – a moonlit castle you look at, then fly up and over as you scroll.
 *
 *  • Scenery is layered SVG/CSS (moon, ridge, castle, pines, drifting mist) – no 3D, no canvas.
 *  • Pointer parallax moves every layer by its own depth; on phones the idle motion (mist, candles,
 *    embers, windows) carries the scene.
 *  • Scrolling through the pinned track separates the layers: copy lifts and dissolves, the crest
 *    rises away, the moon climbs, the castle sinks and the near pines rush past.
 *  • Colours come from the house theme, so changing house recolours the whole scene.
 */

import Link from "next/link";
import { useEffect, useRef } from "react";
import { useRouter } from "next/navigation";
import {
  motion,
  useMotionTemplate,
  useScroll,
  useSpring,
  useTransform,
  type Variants,
} from "motion/react";
import {
  ArrowUpRight,
  BookOpen,
  MapPin,
  Sparkles,
} from "lucide-react";
import { gsap } from "@/lib/gsap";
import { SnitchArtwork } from "./ornaments";
import { useMagic } from "./experience";
import { HouseBanners } from "./house-banners";
import ParticleLogo from "./ParticleLogo";
import { useHouse } from "@/components/house-provider";
import { useTechnikaShell } from "@/components/dynamic-loading/shell";
import { spellBurst } from "./spell-burst";
import { MistLayer, mix, useMist } from "./Atmosphere";
import { Castle, Moon, Pines, Ridge, RuneRing } from "./CastleScene";
import { Depth, useScene } from "./home-motion";

/* ───────────────────────── festival details (edit here) ───────────────────────── */

const FEST = {
  title: "TECHNIKA",
  tagline: "The annual techno-cultural festival",
  from: "15",
  to: "17",
  monthYear: "JANUARY, 2026",
};

/* ───────────────────────── motion variants ───────────────────────── */

const HERO_EASE = [0.16, 1, 0.3, 1] as const;

const heroContainerVariants: Variants = {
  hidden: { opacity: 0 },
  visible: {
    opacity: 1,
    transition: { staggerChildren: 0.14, delayChildren: 0.45 },
  },
};

const heroItemVariants: Variants = {
  hidden: { opacity: 0, y: 26, filter: "blur(6px)" },
  visible: {
    opacity: 1,
    y: 0,
    filter: "blur(0px)",
    transition: { duration: 1.35, ease: HERO_EASE },
  },
};

const heroCrestVariants: Variants = {
  hidden: { opacity: 0, scale: 0.9, y: 18 },
  visible: {
    opacity: 1,
    scale: 1,
    y: 0,
    transition: { duration: 1.6, delay: 0.1, ease: HERO_EASE },
  },
};

/* ───────────────────────── golden snitch (unchanged) ───────────────────────── */

function GoldenSnitch() {
  const realmRef = useRef<HTMLDivElement>(null);
  const snitchRef = useRef<HTMLDivElement>(null);
  const { enabled } = useMagic();

  useEffect(() => {
    const realm = realmRef.current;
    const snitch = snitchRef.current;
    if (!realm || !snitch || !enabled) return;

    let flight: gsap.core.Timeline | undefined;
    const bank = { angle: 0 };

    const buildFlight = () => {
      const width = realm.clientWidth;
      const height = realm.clientHeight;
      flight?.kill();

      gsap.set(snitch, {
        x: width * 0.78,
        y: height * 0.22,
        opacity: 1,
        scale: 1,
        rotation: -12,
      });

      flight = gsap.timeline({ repeat: -1, defaults: { ease: "none" } });
      flight.to(snitch, {
        duration: 15,
        motionPath: {
          path: [
            { x: width * 0.78, y: height * 0.22 },
            { x: width * 0.88, y: height * 0.42 },
            { x: width * 0.65, y: height * 0.62 },
            { x: width * 0.22, y: height * 0.54 },
            { x: width * 0.12, y: height * 0.28 },
            { x: width * 0.4, y: height * 0.32 },
            { x: width * 0.66, y: height * 0.34 },
            { x: width * 0.82, y: height * 0.18 },
            { x: width * 0.78, y: height * 0.22 },
          ],
          curviness: 1.4,
        },
        onUpdate: () => {
          if (!flight) return;
          const phase = flight.progress();
          bank.angle = Math.sin(phase * Math.PI * 6) * 22;
          gsap.set(snitch, { rotation: bank.angle });
        },
      });
    };

    const resize = new ResizeObserver(buildFlight);
    resize.observe(realm);
    buildFlight();

    return () => {
      flight?.kill();
      resize.disconnect();
    };
  }, [enabled]);

  return (
    <div
      ref={realmRef}
      className="snitch-realm pointer-events-none absolute inset-0 z-[8]"
      aria-hidden="true"
    >
      <div
        className="flying-snitch absolute left-0 top-0 h-12 w-[4.5rem] will-change-transform sm:h-16 sm:w-24 [&_svg]:relative [&_svg]:block [&_svg]:size-full"
        ref={snitchRef}
      >
        <SnitchArtwork />
      </div>
    </div>
  );
}

/* ───────────────────────── title: letters light up one by one ───────────────────────── */

function LumosTitle({ text, ready }: { text: string; ready: boolean }) {
  return (
    <h1
      id="hero-title"
      aria-label={text}
      className="font-harryp mt-3 inline-block select-none text-fg-brand text-[clamp(2rem,10.5vw,3rem)] font-normal leading-[1.08] tracking-[0.14em] uppercase transition-colors duration-500 [text-shadow:none] [filter:drop-shadow(0_0_26px_color-mix(in_oklab,var(--fg-brand)_38%,transparent))_drop-shadow(0_4px_14px_rgba(0,0,0,0.92))] sm:mt-4 sm:text-[clamp(3.85rem,11vw,5.25rem)] sm:tracking-[0.16em] lg:text-[clamp(3rem,5vw,6rem)]"
    >
      {Array.from(text).map((ch, i) => (
        <motion.span
          key={i}
          aria-hidden="true"
          className="inline-block"
          initial={{ opacity: 0, y: 34, filter: "blur(14px)" }}
          animate={
            ready ? { opacity: 1, y: 0, filter: "blur(0px)" } : undefined
          }
          transition={{ duration: 1.4, delay: 0.1 + i * 0.07, ease: HERO_EASE }}
        >
          {ch}
        </motion.span>
      ))}
    </h1>
  );
}

/* ───────────────────────── hero ───────────────────────── */

export function Hero() {
  const track = useRef<HTMLDivElement>(null);
  const { house: activeHouse } = useHouse();
  const router = useRouter();
  const { ready: shellReady } = useTechnikaShell();
  const mist = useMist();
  const { reduce } = useScene();
  const k = reduce ? 0 : 1;
  const house = activeHouse === "default" ? "hufflepuff" : activeHouse;

  // The hero is pinned for one extra stretch of scrolling; that stretch drives the exit.
  const { scrollYProgress } = useScroll({
    target: track,
    offset: ["start start", "end end"],
  });
  const exit = useSpring(scrollYProgress, {
    stiffness: 140,
    damping: 28,
    mass: 0.4,
  });

  // copy lifts away and dissolves
  const copyY = useTransform(exit, [0, 0.55], [0, -150 * k]);
  const copyOpacity = useTransform(exit, [0.03, 0.4], [1, 0]);
  const copyBlur = useTransform(exit, [0.03, 0.4], [0, 9 * k]);
  const copyFilter = useMotionTemplate`blur(${copyBlur}px)`;
  // crest rises and shrinks away
  const crestY = useTransform(exit, [0, 0.6], [0, -110 * k]);
  const crestScale = useTransform(exit, [0, 0.6], [1, 1 - 0.2 * k]);
  const crestOpacity = useTransform(exit, [0.08, 0.55], [1, 0]);
  // scenery separates: far layers barely move, near layers rush past
  const moonY = useTransform(exit, [0, 0.7], [0, -160 * k]);
  const moonOpacity = useTransform(exit, [0.15, 0.65], [1, 0]);
  const ridgeY = useTransform(exit, [0, 1], [0, 90 * k]);
  const castleY = useTransform(exit, [0, 1], [0, 200 * k]);
  const castleScale = useTransform(exit, [0, 1], [1, 1 + 0.1 * k]);
  const castleOpacity = useTransform(exit, [0.5, 0.92], [1, 0]);
  const pinesY = useTransform(exit, [0, 1], [0, 320 * k]);
  const pinesScale = useTransform(exit, [0, 1], [1, 1 + 0.16 * k]);
  const sceneOpacity = useTransform(exit, [0.82, 1], [1, 0]);
  const sceneVisibility = useTransform(exit, (v): "visible" | "hidden" =>
    v > 0.985 ? "hidden" : "visible",
  );
  const bloom = useTransform(exit, [0.25, 0.6, 0.95], [0, 0.6, 0]);
  void bloom;

  return (
    <div ref={track} className="relative h-[165svh] sm:h-[185svh]">
      <section
        className="hero sticky top-0 isolate flex h-[100svh] min-h-[560px] select-none flex-col justify-between overflow-hidden text-zinc-100"
        aria-labelledby="hero-title"
      >
        {/* ───── scenery ───── */}
        <motion.div
          aria-hidden="true"
          style={{ opacity: sceneOpacity, visibility: sceneVisibility }}
          className="pointer-events-none absolute inset-0 z-0"
        >
          {/* moon, with cloud sliding across it */}
          <motion.div
            style={{ y: moonY, opacity: moonOpacity }}
            className="absolute inset-0"
          >
            <div className="absolute left-[15%] top-[17%] md:left-[78%] md:top-[14%]">
              <Depth mx={-8} my={-5}>
                <Moon />
              </Depth>
            </div>
            <Depth mx={-14} className="absolute inset-0 max-md:hidden">
              <MistLayer
                tex={mist?.wisp}
                className="top-[2%] h-[36%]"
                color={mix(12, "#b6c3ea")}
                opacity={0.42}
                duration={150}
              />
            </Depth>
          </motion.div>

          {/* far mountains + haze */}
          <motion.div style={{ y: ridgeY }} className="absolute inset-0">
            <Depth mx={-5} className="absolute inset-0">
              <Ridge className="absolute inset-x-0 bottom-0 h-[38svh] lg:h-[46svh]" />
              <MistLayer
                tex={mist?.soft}
                className="bottom-[16%] h-[34%] max-md:hidden"
                color={mix(34, "#2b3556")}
                opacity={0.5}
                duration={115}
                reverse
              />
            </Depth>
          </motion.div>

          {/* the castle */}
          <motion.div
            style={{
              y: castleY,
              scale: castleScale,
              opacity: castleOpacity,
              transformOrigin: "50% 100%",
            }}
            className="absolute inset-0"
          >
            <Depth mx={-10} my={-3} className="absolute inset-0">
              <Castle className="absolute inset-x-0 bottom-0 h-[46svh] lg:h-[54svh]" />
              <MistLayer
                tex={mist?.veil}
                className="bottom-[8%] h-[34%]"
                color={mix(20, "#aebbe0")}
                opacity={0.5}
                duration={85}
              />
            </Depth>
          </motion.div>

          {/* nearest pines + fog rolling past them */}
          <motion.div
            style={{
              y: pinesY,
              scale: pinesScale,
              transformOrigin: "50% 100%",
            }}
            className="absolute inset-0"
          >
            <Depth mx={-22} my={-6} className="absolute inset-0">
              <Pines className="absolute inset-x-0 bottom-0 h-[22svh]" />
              <MistLayer
                tex={mist?.wisp}
                className="bottom-0 h-[24%]"
                color={mix(18, "#c9d3ee")}
                opacity={0.34}
                duration={65}
                reverse
              />
            </Depth>
          </motion.div>
        </motion.div>

        <HouseBanners />
        <GoldenSnitch />

        {/* ───── content ───── */}
        <div className="relative z-[6] flex flex-1 items-center px-5 pb-6 pt-20 sm:px-8 sm:pb-8 sm:pt-24 lg:px-14 lg:pb-12 lg:pt-24">
          <div className="mx-auto flex w-full max-w-7xl flex-col items-center justify-center gap-5 sm:gap-7 lg:flex-row lg:items-center lg:justify-between lg:gap-8 xl:gap-12">
            {/* Copy */}
            <motion.div
              style={{ y: copyY, opacity: copyOpacity, filter: copyFilter }}
              className="order-2 w-full lg:order-1 lg:w-[54%]"
            >
              <Depth mx={4} my={3}>
                <motion.div
                  variants={heroContainerVariants}
                  initial="hidden"
                  animate={shellReady ? "visible" : "hidden"}
                  className="flex w-full flex-col items-center text-center lg:items-start lg:text-left"
                >
                  <motion.div
                    variants={heroItemVariants}
                    className="flex items-center justify-center gap-3 text-[10px] uppercase tracking-[0.2em] text-zinc-400 sm:text-xs sm:tracking-[0.32em] lg:justify-start"
                  >
                    <span className="h-px w-8 bg-gradient-to-r from-white/30 to-transparent max-lg:hidden sm:w-12" />
                    <span className="h-px w-6 bg-gradient-to-r from-transparent to-white/25 max-sm:hidden lg:hidden" />
                    BIRLA INSTITUTE OF TECHNOLOGY · PATNA
                    <span className="h-px w-6 bg-gradient-to-l from-transparent to-white/25 max-sm:hidden lg:hidden" />
                  </motion.div>

                  <div className="mt-3 flex flex-col items-center sm:mt-4 lg:mt-5 lg:items-start">
                    <motion.span
                      variants={heroItemVariants}
                      className="inline-flex items-center gap-2 rounded-full border border-white/15 bg-white/[0.04] px-3.5 py-1 text-[10px] font-medium uppercase tracking-[0.24em] text-zinc-200 shadow-[0_0_24px_rgba(0,0,0,0.45)] backdrop-blur-md sm:px-4 sm:py-1.5 sm:text-[11px]"
                    >
                      <Sparkles size={12} className="text-zinc-300" /> THE
                      MAKERS&apos; CHAPTER{" "}
                      <Sparkles size={12} className="text-zinc-300" />
                    </motion.span>

                    <LumosTitle text={FEST.title} ready={shellReady} />

                    <motion.p
                      variants={heroItemVariants}
                      className="mt-2 font-serif text-base italic tracking-wide text-zinc-300 sm:mt-3 sm:text-xl lg:text-2xl"
                    >
                      {FEST.tagline}
                    </motion.p>
                  </div>

                  <div className="mt-4 flex flex-col items-center gap-3.5 sm:mt-6 sm:gap-5 lg:items-start">
                    <motion.div
                      variants={heroItemVariants}
                      className="flex items-center gap-3.5"
                    >
                      <span className="hidden h-px w-6 bg-white/25 lg:block" />
                      <p className="font-serif text-base font-medium tracking-[0.18em] text-zinc-200 sm:text-xl lg:text-2xl">
                        {FEST.from}{" "}
                        <i className="px-1 not-italic text-zinc-500">—</i>{" "}
                        {FEST.to} {FEST.monthYear}
                      </p>
                    </motion.div>

                    <motion.div
                      variants={heroItemVariants}
                      className="flex flex-row flex-wrap items-center justify-center gap-3 sm:gap-3.5 lg:justify-start"
                    >
                      <motion.div
                        whileHover={{ scale: 1.03 }}
                        whileTap={{ scale: 0.97 }}
                        transition={{ duration: 0.2 }}
                      >
                        <Link
                          href="/registrations"
                          onClick={(e) => {
                            spellBurst(e);
                            // let modifier/middle clicks open a new tab as usual
                            if (
                              e.metaKey ||
                              e.ctrlKey ||
                              e.shiftKey ||
                              e.button !== 0
                            )
                              return;
                            e.preventDefault();
                            setTimeout(
                              () => router.push("/registrations"),
                              380,
                            );
                          }}
                          className="group relative inline-flex items-center justify-center gap-2 overflow-hidden rounded-full bg-brand px-6 py-3 text-xs font-semibold uppercase tracking-[0.12em] text-brand-on shadow-glow-brand outline-none transition-all duration-300 hover:-translate-y-0.5 hover:bg-brand-hover focus-visible:ring-2 focus-visible:ring-ring active:translate-y-0 active:bg-brand-active sm:px-7 sm:py-3.5 sm:text-[13px]"
                        >
                          <span>Register Now</span>
                          <ArrowUpRight
                            size={16}
                            className="transition-transform duration-300 group-hover:-translate-y-0.5 group-hover:translate-x-0.5"
                          />
                        </Link>
                      </motion.div>
                      <motion.div
                        whileHover={{ scale: 1.03 }}
                        whileTap={{ scale: 0.97 }}
                        transition={{ duration: 0.2 }}
                      >
                        <a
                          href="#journey"
                          onClick={spellBurst}
                          className="group relative inline-flex items-center justify-center gap-2 overflow-hidden rounded-full border border-white/15 bg-white/[0.04] px-6 py-3 text-xs font-semibold uppercase tracking-[0.12em] text-zinc-100 shadow-inset backdrop-blur-xl backdrop-saturate-150 outline-none transition-all duration-300 hover:-translate-y-0.5 hover:border-white/30 hover:bg-white/[0.09] focus-visible:ring-2 focus-visible:ring-ring active:translate-y-0 sm:px-7 sm:py-3.5 sm:text-[13px]"
                        >
                          Explore Events <BookOpen size={15} />
                        </a>
                      </motion.div>
                    </motion.div>

                    <motion.span
                      variants={heroItemVariants}
                      className="inline-flex items-center gap-1.5 text-[10px] uppercase tracking-[0.3em] text-zinc-400"
                    >
                      <MapPin size={11} className="text-zinc-400" /> BIT PATNA ·
                      INDIA
                    </motion.span>
                  </div>
                </motion.div>
              </Depth>
            </motion.div>

            {/* Crest: interactive particle logo inside slowly turning rune rings */}
            <motion.div
              variants={heroCrestVariants}
              initial="hidden"
              animate={shellReady ? "visible" : "hidden"}
              className="relative order-1 flex w-full flex-col items-center justify-center lg:order-2 lg:w-[46%]"
            >
              <motion.div
                style={{ y: crestY, scale: crestScale, opacity: crestOpacity }}
              >
                <Depth mx={14} my={9}>
                  <div className="relative flex h-[155px] w-[155px] items-center justify-center sm:h-[200px] sm:w-[200px] md:h-[230px] md:w-[230px] lg:h-[460px] lg:w-[460px] xl:h-[530px] xl:w-[530px]">
                    <div
                      aria-hidden="true"
                      className="hx-breathe pointer-events-none absolute -inset-[12%] rounded-full"
                      style={{
                        background: `radial-gradient(circle, color-mix(in oklab, var(--brand, #c9a24a) 26%, transparent) 0%, transparent 66%)`,
                      }}
                    />
                    <div className="hx-spin pointer-events-none absolute -inset-[6%] opacity-40">
                      <RuneRing className="h-full w-full" />
                    </div>
                    <div className="hx-spin-rev pointer-events-none absolute -inset-[16%] opacity-25">
                      <RuneRing className="h-full w-full" />
                    </div>
                    <ParticleLogo
                      src={`/images/${house}.png`}
                      dotSize={1.15}
                      background="transparent"
                      active={shellReady}
                      ariaLabel={`${house} interactive particle crest`}
                    />
                  </div>
                </Depth>
              </motion.div>
            </motion.div>
          </div>
        </div>
      </section>
    </div>
  );
}

export default Hero;
