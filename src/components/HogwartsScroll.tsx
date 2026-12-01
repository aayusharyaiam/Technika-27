"use client";

/**
 * HogwartsScroll – the story that follows the hero.
 *
 * The three.js world is gone. The scenery now lives in <Atmosphere /> (fixed backdrop) and the hero;
 * these chapters are ordinary flowing sections that rise in, reveal, and drift out as you scroll:
 *
 *   #timeline  candles that light up one by one as the spine fills
 *   #about     headline + stats that count up
 *   #campus    engraved list of pillars that wipe in
 *   #sponsors  choose-your-house crests (recolours the whole page) + final call to action
 *
 * Kept from the old version: the exported name / props, the scroll anchors (#journey, #timeline,
 * #about, #campus, #sponsors), the top progress bar and the intro hand-off (useMagic / setHomeIntroCompleted).
 */

import Link from "next/link";
import Image from "next/image";
import { useEffect, useRef, type ReactNode } from "react";
import {
  motion,
  useScroll,
  useSpring,
  useTransform,
  type MotionValue,
} from "motion/react";
import {
  ArrowUpRight,
  Award,
  Building2,
  Cpu,
  GraduationCap,
  Landmark,
  Trophy,
  Users,
} from "lucide-react";
import { setHomeIntroCompleted } from "@/lib/intro-state";
import { useMagic } from "@/components/experience";
import { useHouse } from "@/components/house-provider";
import { spellBurst } from "@/components/spell-burst";
import { RuneRing } from "./CastleScene";
import {
  CountUp,
  EASE,
  Parallax,
  Rise,
  ScrollStage,
  WordsReveal,
  useScene,
} from "./home-motion";

/* ───────────────────────── content ───────────────────────── */

const TIMELINE_DAYS = [
  {
    day: "Day 0",
    subtitle: "Arrival & Onboarding",
    summary: "Check-in, kits & campus walkthrough",
  },
  {
    day: "Day 1",
    subtitle: "The Opening",
    summary: "Inauguration, 24-hr hackathon & expos",
  },
  {
    day: "Day 2",
    subtitle: "The Arena",
    summary: "Robotics, coding, e-sports & pro nights",
  },
  {
    day: "Day 3",
    subtitle: "The Finale",
    summary: "Finals, awards & closing pro show",
  },
] as const;

const EVENT_STATS = [
  { value: 30, suffix: "+", label: "Events", icon: Trophy },
  { value: 1000, suffix: "+", label: "Participants", icon: Users },
  { value: 10, suffix: "+", label: "Colleges", icon: GraduationCap },
] as const;

const BIT_PILLARS = [
  { label: "BIT Legacy", icon: Landmark },
  { label: "BIT Mesra Excellence", icon: Award },
  { label: "Modern Campus", icon: Building2 },
  { label: "Innovation & Growth", icon: Cpu },
] as const;

/** Must match the keys of your house provider and the files in /public/images/<house>.png */
const HOUSES = ["gryffindor", "hufflepuff", "ravenclaw", "slytherin"] as const;

/* ───────────────────────── shared styles ───────────────────────── */

const SHELL = "relative mx-auto max-w-7xl px-5 sm:px-10 lg:px-14";
const SECTION = "py-24 sm:py-32 lg:py-40";
const H2 =
  "font-serif text-[clamp(2rem,4.8vw,3.6rem)] font-normal leading-[1.08] tracking-[-0.01em] text-zinc-100";
const BODY = "text-[15px] leading-[1.75] text-zinc-300/90 sm:text-base";
const LINK =
  "font-orbiter inline-flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-[0.18em] text-fg-brand hover:underline";
const GLASS =
  "relative rounded-3xl border border-white/10 bg-[#070914]/70 shadow-[0_30px_80px_-30px_rgba(0,0,0,0.9)] md:bg-white/[0.035] md:backdrop-blur-md";
const FLAME =
  "radial-gradient(ellipse at 50% 75%, #fff8e1 0%, #ffd98a 40%, #ff9d3c 72%, transparent 100%)";

/* ───────────────────────── small pieces ───────────────────────── */

/** House-coloured hairline along the top edge of a glass panel. */
function Hairline() {
  return (
    <span
      aria-hidden="true"
      className="pointer-events-none absolute inset-x-8 top-0 h-px"
      style={{
        background:
          "linear-gradient(90deg, transparent, color-mix(in oklab, var(--brand, #c9a24a) 70%, transparent), transparent)",
      }}
    />
  );
}

/** A big, faint rune circle that turns slowly as it scrolls past. */
function RingBackdrop({ className = "" }: { className?: string }) {
  const ref = useRef<HTMLDivElement | null>(null);
  const { reduce } = useScene();
  const { scrollYProgress } = useScroll({
    target: ref,
    offset: ["start end", "end start"],
  });
  const rotate = useTransform(scrollYProgress, [0, 1], [0, reduce ? 0 : 140]);
  return (
    <div
      ref={ref}
      aria-hidden="true"
      className={`pointer-events-none absolute ${className}`}
    >
      <motion.div style={{ rotate }} className="h-full w-full opacity-[0.16]">
        <RuneRing className="h-full w-full" />
      </motion.div>
    </div>
  );
}

/* ───────────────────────── 1 · timeline ───────────────────────── */

/** A candle on the spine – `flame` (0‒1) is driven by scroll, so it lights as the line reaches it. */
function DayCandle({ flame }: { flame: MotionValue<number> }) {
  return (
    <div
      aria-hidden="true"
      className="absolute left-0 top-0 flex h-10 w-10 items-end justify-center"
    >
      <span
        className="relative block h-5 w-[7px] rounded-[2px]"
        style={{
          background: "linear-gradient(90deg,#7d7767,#e6dec8 50%,#a69f88)",
        }}
      >
        <motion.span
          className="pointer-events-none absolute bottom-full left-[-18px] mb-[-15px] block h-[44px] w-[44px] rounded-full"
          style={{
            opacity: flame,
            background:
              "radial-gradient(circle, color-mix(in oklab, var(--brand, #c9a24a) 55%, transparent) 0%, transparent 65%)",
          }}
        />
        <motion.span
          className="absolute bottom-full left-[-1px] mb-px block h-[14px] w-[9px]"
          style={{ scale: flame, opacity: flame, transformOrigin: "50% 100%" }}
        >
          <span
            className="hx-flame block h-full w-full"
            style={{
              borderRadius: "50% 50% 50% 50% / 65% 65% 35% 35%",
              background: FLAME,
              boxShadow: "0 0 10px 2px rgba(255,176,70,.55)",
            }}
          />
        </motion.span>
      </span>
    </div>
  );
}

function DayEntry({
  item,
  idx,
  fill,
}: {
  item: (typeof TIMELINE_DAYS)[number];
  idx: number;
  fill: MotionValue<number>;
}) {
  const t = (idx + 0.5) / TIMELINE_DAYS.length; // where along the spine this day sits
  const flame = useTransform(fill, [t - 0.07, t - 0.01], [0, 1]);
  const reveal = useTransform(fill, [t - 0.16, t - 0.03], [0, 1]);
  const opacity = useTransform(reveal, [0, 1], [0.28, 1]);
  const x = useTransform(reveal, [0, 1], [26, 0]);
  return (
    <li className="relative pl-16">
      <DayCandle flame={flame} />
      <motion.div style={{ opacity, x }}>
        <p className="font-orbiter text-[11px] font-semibold uppercase tracking-[0.2em] text-fg-brand">
          {item.day}
        </p>
        <h3 className="mt-1.5 font-serif text-2xl text-zinc-100 sm:text-3xl">
          {item.subtitle}
        </h3>
        <p className="mt-2 max-w-md text-[15px] leading-relaxed text-zinc-300/90">
          {item.summary}
        </p>
      </motion.div>
    </li>
  );
}

function TimelineChapter() {
  const spineRef = useRef<HTMLDivElement | null>(null);
  const { scrollYProgress } = useScroll({
    target: spineRef,
    offset: ["start 70%", "end 55%"],
  });
  const fill = useSpring(scrollYProgress, {
    stiffness: 120,
    damping: 28,
    mass: 0.5,
  });

  return (
    <ScrollStage id="timeline" className={SECTION}>
      <div className={`${SHELL} grid gap-14 lg:grid-cols-[5fr_7fr] lg:gap-20`}>
        <RingBackdrop className="-left-40 top-0 hidden h-[560px] w-[560px] lg:block" />

        <div className="relative lg:sticky lg:top-32 lg:self-start">
          <h2 className={H2}>
            <WordsReveal text="Four days of Technika," />
            <WordsReveal
              text="from arrival to finale."
              className="italic text-fg-brand"
              delay={0.25}
            />
          </h2>
          <Rise delay={0.35} className="mt-6 max-w-md">
            <p className={BODY}>
              Check in on Day 0, watch the castle open on Day 1, take on the
              arena on Day 2 and close the festival at the finale on Day 3.
            </p>
          </Rise>
          <Rise delay={0.45} className="mt-7">
            <Link href="/timeline" className={LINK}>
              Full schedule <ArrowUpRight size={12} />
            </Link>
          </Rise>
        </div>

        <div ref={spineRef} className="relative">
          <div
            aria-hidden="true"
            className="absolute bottom-2 left-[19px] top-2 w-[2px] overflow-hidden rounded-full bg-white/10"
          >
            <motion.div
              style={{ scaleY: fill }}
              className="h-full w-full origin-top rounded-full bg-brand shadow-[0_0_12px_var(--brand)]"
            />
          </div>
          <ol className="relative space-y-16 sm:space-y-24">
            {TIMELINE_DAYS.map((d, i) => (
              <DayEntry key={d.day} item={d} idx={i} fill={fill} />
            ))}
          </ol>
        </div>
      </div>
    </ScrollStage>
  );
}

/* ───────────────────────── 2 · about the festival ───────────────────────── */

function StatRow({
  value,
  suffix,
  label,
  Icon,
  i,
}: {
  value: number;
  suffix: string;
  label: string;
  Icon: (typeof EVENT_STATS)[number]["icon"];
  i: number;
}) {
  return (
    <div className="relative flex items-center gap-4 py-5 last:pb-0 sm:py-6">
      <Icon size={18} className="shrink-0 text-fg-brand" aria-hidden="true" />
      <CountUp
        to={value}
        suffix={suffix}
        className="font-serif text-5xl leading-none text-fg-brand sm:text-6xl"
      />
      <span className="font-orbiter ml-auto text-[11px] uppercase tracking-[0.2em] text-zinc-300">
        {label}
      </span>
      {i < EVENT_STATS.length - 1 && (
        <motion.span
          aria-hidden="true"
          className="absolute inset-x-0 bottom-0 h-px origin-left bg-brand/50"
          initial={{ scaleX: 0 }}
          whileInView={{ scaleX: 1 }}
          viewport={{ once: true, margin: "0px 0px -10% 0px" }}
          transition={{ duration: 1.4, delay: 0.1 + i * 0.15, ease: EASE }}
        />
      )}
    </div>
  );
}

function AboutChapter() {
  return (
    <ScrollStage id="about" className={SECTION}>
      <div
        className={`${SHELL} grid items-center gap-14 lg:grid-cols-[6fr_5fr] lg:gap-20`}
      >
        <RingBackdrop className="-right-52 -top-24 hidden h-[620px] w-[620px] lg:block" />

        <Parallax distance={26}>
          <h2 className={H2}>
            <WordsReveal text="Annual tech fest" />
            <WordsReveal
              text="of BIT Patna."
              className="italic text-fg-brand"
              delay={0.2}
            />
          </h2>
          <Rise delay={0.3} className="mt-6 max-w-xl">
            <p className={BODY}>
              BIT Patna&apos;s flagship festival celebrating innovation and
              hands-on engineering through hackathons, robotics, workshops, and
              industry talks.
            </p>
          </Rise>
          <Rise delay={0.4} className="mt-7">
            <Link href="/registrations" className={LINK}>
              Explore events <ArrowUpRight size={12} />
            </Link>
          </Rise>
        </Parallax>

        <Parallax distance={-34}>
          <div className={`${GLASS} p-6 sm:p-8`}>
            <Hairline />
            {EVENT_STATS.map(({ value, suffix, label, icon }, i) => (
              <StatRow
                key={label}
                value={value}
                suffix={suffix}
                label={label}
                Icon={icon}
                i={i}
              />
            ))}
          </div>
        </Parallax>
      </div>
    </ScrollStage>
  );
}

/* ───────────────────────── 3 · campus ───────────────────────── */

function Pillar({
  label,
  Icon,
  i,
}: {
  label: string;
  Icon: (typeof BIT_PILLARS)[number]["icon"];
  i: number;
}) {
  return (
    <motion.li
      initial={{ clipPath: "inset(0 100% 0 0)" }}
      whileInView={{ clipPath: "inset(0 0% 0 0)" }}
      viewport={{ once: true, margin: "0px 0px -10% 0px" }}
      transition={{ duration: 1.2, delay: i * 0.12, ease: EASE }}
      className="group relative flex items-center justify-between gap-6 py-6 sm:py-8"
    >
      <span className="font-serif text-2xl text-zinc-100 transition-colors duration-500 group-hover:text-fg-brand sm:text-3xl">
        {label}
      </span>
      <Icon
        size={22}
        aria-hidden="true"
        className="shrink-0 text-fg-brand opacity-80 transition-transform duration-500 group-hover:scale-110"
      />
      <span
        aria-hidden="true"
        className="absolute inset-x-0 bottom-0 h-px origin-left scale-x-0 bg-brand shadow-[0_0_10px_var(--brand)] transition-transform duration-700 group-hover:scale-x-100"
      />
    </motion.li>
  );
}

function CampusChapter() {
  return (
    <ScrollStage id="campus" className={SECTION}>
      <div
        className={`${SHELL} grid items-center gap-14 lg:grid-cols-[6fr_5fr] lg:gap-20`}
      >
        <Parallax distance={-26} className="order-2 lg:order-1">
          <ul className="divide-y divide-white/10 border-y border-white/10">
            {BIT_PILLARS.map(({ label, icon }, i) => (
              <Pillar key={label} label={label} Icon={icon} i={i} />
            ))}
          </ul>
        </Parallax>

        <Parallax distance={30} className="order-1 lg:order-2">
          <h2 className={H2}>
            <WordsReveal text="Rooted in BIT Mesra," />
            <WordsReveal
              text="growing in Eastern India."
              className="italic text-fg-brand"
              delay={0.2}
            />
          </h2>
          <Rise delay={0.3} className="mt-6 max-w-xl">
            <p className={BODY}>
              An extension of BIT Mesra fostering technical excellence, research
              culture, and holistic student growth in Eastern India.
            </p>
          </Rise>
          <Rise
            delay={0.4}
            className="mt-7 flex flex-wrap items-center gap-x-6 gap-y-4"
          >
            <Link href="/contact" className={LINK}>
              Connect <ArrowUpRight size={12} />
            </Link>
          </Rise>
        </Parallax>
      </div>
    </ScrollStage>
  );
}

/* ───────────────────────── 4 · choose your house + final call ───────────────────────── */

function FinaleChapter() {
  const { house, setHouse } = useHouse();
  const pick = (h: (typeof HOUSES)[number]) =>
    setHouse(h as Parameters<typeof setHouse>[0]);

  return (
    <ScrollStage id="sponsors" className={`${SECTION} pb-32 sm:pb-44`}>
      <div className={`${SHELL} max-w-4xl text-center`}>
        <h2 className={H2}>
          <WordsReveal text="Which house" />
          <WordsReveal
            text="are you in?"
            className="italic text-fg-brand"
            delay={0.2}
          />
        </h2>
        <Rise delay={0.3} className="mx-auto mt-6 max-w-md">
          <p className={BODY}>
            Choose a crest and the whole castle takes on its colours.
          </p>
        </Rise>

        <ul className="mt-12 grid grid-cols-2 gap-x-6 gap-y-10 sm:grid-cols-4 sm:gap-x-8">
          {HOUSES.map((h, i) => {
            const active = String(house) === h;
            return (
              <motion.li
                key={h}
                initial={{ opacity: 0, y: 36 }}
                whileInView={{ opacity: 1, y: 0 }}
                viewport={{ once: true, margin: "0px 0px -10% 0px" }}
                transition={{
                  duration: 1.1,
                  delay: 0.1 + i * 0.12,
                  ease: EASE,
                }}
              >
                <motion.button
                  type="button"
                  onClick={() => pick(h)}
                  aria-pressed={active}
                  aria-label={`Switch the castle to ${h}`}
                  whileHover={{ y: -6 }}
                  whileTap={{ scale: 0.95 }}
                  className="group mx-auto flex flex-col items-center gap-3 outline-none"
                >
                  <span
                    className={`relative grid size-24 place-items-center rounded-full border transition-all duration-500 sm:size-28 ${
                      active
                        ? "border-brand bg-brand/10 shadow-[0_0_36px_-4px_var(--brand)]"
                        : "border-white/10 bg-white/[0.03] group-hover:border-white/30 group-focus-visible:border-white/40"
                    }`}
                  >
                    <Image
                      src={`/images/${h}.png`}
                      alt=""
                      width={160}
                      height={160}
                      sizes="96px"
                      className={`size-[68%] object-contain transition-all duration-500 ${
                        active
                          ? "scale-110 opacity-100"
                          : "opacity-60 group-hover:opacity-100"
                      }`}
                    />
                  </span>
                  <span
                    className={`font-orbiter text-[11px] uppercase tracking-[0.22em] transition-colors duration-500 ${
                      active
                        ? "text-fg-brand"
                        : "text-zinc-400 group-hover:text-zinc-200"
                    }`}
                  >
                    {h}
                  </span>
                </motion.button>
              </motion.li>
            );
          })}
        </ul>

        <Rise
          delay={0.2}
          className="mt-16 flex flex-wrap items-center justify-center gap-4"
        >
          <Link
            href="/registrations"
            onClick={spellBurst}
            className="group relative inline-flex items-center justify-center gap-2 overflow-hidden rounded-full bg-brand px-7 py-3.5 text-[13px] font-semibold uppercase tracking-[0.12em] text-brand-on shadow-glow-brand outline-none transition-all duration-300 hover:-translate-y-0.5 hover:bg-brand-hover focus-visible:ring-2 focus-visible:ring-ring active:translate-y-0 active:bg-brand-active"
          >
            <span>Register Now</span>
            <ArrowUpRight
              size={16}
              className="transition-transform duration-300 group-hover:-translate-y-0.5 group-hover:translate-x-0.5"
            />
          </Link>
          <Link
            href="/contact"
            className="inline-flex items-center justify-center gap-2 rounded-full border border-white/15 bg-white/[0.04] px-7 py-3.5 text-[13px] font-semibold uppercase tracking-[0.12em] text-zinc-100 outline-none backdrop-blur-xl transition-all duration-300 hover:-translate-y-0.5 hover:border-white/30 hover:bg-white/[0.09] focus-visible:ring-2 focus-visible:ring-ring"
          >
            Partner with us
          </Link>
        </Rise>
      </div>
    </ScrollStage>
  );
}

/* ───────────────────────── component ───────────────────────── */

export interface HogwartsScrollProps {
  children?: ReactNode;
  className?: string;
  /** @deprecated no longer used (the pinned 3D track is gone); kept so old call sites still compile */
  trackHeight?: string;
  /** @deprecated no longer used */
  mobileFallback?: boolean;
}

export function HogwartsScroll({
  children,
  className = "",
}: HogwartsScrollProps) {
  /* intro hand-off: the hero reveals once the shell is ready – signal as soon as fonts are in,
     or after a short safety delay */
  const { setReady } = useMagic();
  const setReadyRef = useRef(setReady);
  useEffect(() => {
    setReadyRef.current = setReady;
  }, [setReady]);
  useEffect(() => {
    let done = false;
    let alive = true;
    let afterFonts = 0;
    const signal = () => {
      if (done || !alive) return;
      done = true;
      setReadyRef.current(true);
      setHomeIntroCompleted(true);
    };
    const safety = window.setTimeout(signal, 900);
    void document.fonts?.ready.then(() => {
      afterFonts = window.setTimeout(signal, 150);
    });
    return () => {
      alive = false;
      window.clearTimeout(safety);
      window.clearTimeout(afterFonts);
    };
  }, []);

  return (
    <section
      className={`relative z-10 w-full ${className}`}
      data-hogwarts-scroll="true"
    >
      {/* "Scroll to enter the castle" lands here */}
      <div
        id="journey"
        aria-hidden="true"
        className="pointer-events-none absolute left-0 top-0 h-px w-px"
      />

      <TimelineChapter />
      <AboutChapter />
      <CampusChapter />
      <FinaleChapter />

      {children}
    </section>
  );
}

export default HogwartsScroll;
