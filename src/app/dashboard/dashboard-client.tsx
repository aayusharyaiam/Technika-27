"use client";

import Image from "next/image";
import Link from "next/link";
import { useEffect, useRef } from "react";
import {
  motion,
  useMotionValue,
  useReducedMotion,
  useScroll,
  useSpring,
  useTransform,
  type Variants,
} from "motion/react";
import {
  ArrowLeft,
  ArrowUpRight,
  BadgeCheck,
  Bird,
  BookOpen,
  CalendarDays,
  Code2,
  Compass,
  Feather,
  Flame,
  GraduationCap,
  Leaf,
  Mail,
  Phone,
  ScrollText,
  ShieldCheck,
  Sparkles,
  Sun,
  User,
  WandSparkles,
} from "lucide-react";
import { useHouse } from "@/components/house-provider";
import { useRegistrationArrival } from "@/components/registration-arrival";
import type { AssignedHouse } from "@/lib/common-room/types";
import {
  houseFromValue,
  houseLogoFor,
  houseThemes,
  themeAttributeForHouse,
  type House,
} from "@/lib/houses";
import LogoutButton from "./logout-button";

interface DashboardProfile {
  full_name: string | null;
  college: string | null;
  phone: string | null;
  house: string | null;
  is_bit?: boolean;
  created_at?: string | null;
}

interface DashboardClientProps {
  userId: string;
  email: string;
  profile: DashboardProfile;
  createdAt?: string | null;
}

const DASH_EASE = [0.16, 1, 0.3, 1] as const;

const heroTextGroup: Variants = {
  hidden: { opacity: 0 },
  visible: {
    opacity: 1,
    transition: { staggerChildren: 0.24, delayChildren: 0.28 },
  },
};

const slowRiseItem: Variants = {
  hidden: { opacity: 0, y: 26 },
  visible: {
    opacity: 1,
    y: 0,
    transition: { duration: 1.6, ease: DASH_EASE },
  },
};

const sectionReveal: Variants = {
  hidden: { opacity: 0, y: 32, scale: 0.985 },
  visible: {
    opacity: 1,
    y: 0,
    scale: 1,
    transition: { duration: 1.7, ease: DASH_EASE },
  },
};

const cardStagger: Variants = {
  hidden: { opacity: 0 },
  visible: {
    opacity: 1,
    transition: { staggerChildren: 0.22, delayChildren: 0.2 },
  },
};

const cardReveal: Variants = {
  hidden: { opacity: 0, y: 28, scale: 0.97 },
  visible: {
    opacity: 1,
    y: 0,
    scale: 1,
    transition: { duration: 1.55, ease: DASH_EASE },
  },
};

const ledgerStagger: Variants = {
  hidden: { opacity: 0 },
  visible: {
    opacity: 1,
    transition: { staggerChildren: 0.18, delayChildren: 0.25 },
  },
};

const ledgerCellReveal: Variants = {
  hidden: { opacity: 0, y: 20 },
  visible: {
    opacity: 1,
    y: 0,
    transition: { duration: 1.4, ease: DASH_EASE },
  },
};

const houseSymbols = {
  gryffindor: Flame,
  slytherin: Leaf,
  ravenclaw: Bird,
  hufflepuff: Sun,
} as const;

const houseLoreMeta: Record<
  AssignedHouse,
  { trait: string; founder: string; relic: string; chamber: string }
> = {
  gryffindor: {
    trait: "Courage & Nerve",
    founder: "Godric Gryffindor",
    relic: "Sword of Gryffindor",
    chamber: "Gryffindor Tower",
  },
  slytherin: {
    trait: "Ambition & Cunning",
    founder: "Salazar Slytherin",
    relic: "Locket of Slytherin",
    chamber: "Black Lake Dungeons",
  },
  ravenclaw: {
    trait: "Wit & Wisdom",
    founder: "Rowena Ravenclaw",
    relic: "Lost Diadem",
    chamber: "Ravenclaw West Tower",
  },
  hufflepuff: {
    trait: "Loyalty & Dedication",
    founder: "Helga Hufflepuff",
    relic: "Helga's Golden Cup",
    chamber: "Great Kitchen Vaults",
  },
};

const chambers = [
  {
    href: "/registrations",
    label: "Festival Events",
    detail: "Hackathons, robotics arenas, esports & cultural nights.",
    tag: "Trial Grounds",
    Icon: CalendarDays,
  },
  {
    href: "/marauders-map",
    label: "Marauder's Map",
    detail: "Interactive campus pathways and chamber waypoints.",
    tag: "Navigator",
    Icon: Compass,
  },
  {
    href: "/accommodation",
    label: "Guest Quarters",
    detail: "Festival passes, residential stays & arrival info.",
    tag: "Hogsmeade",
    Icon: ShieldCheck,
  },
  {
    href: "/devs",
    label: "Spellcrafters",
    detail: "Meet the developers behind Technika '27.",
    tag: "Guild",
    Icon: Code2,
  },
] as const;

const CANDLES = [
  { left: "7%", top: "14%", delay: 0, dur: 5.8, scale: 1 },
  { left: "21%", top: "9%", delay: 1.4, dur: 6.4, scale: 0.85 },
  { left: "78%", top: "11%", delay: 0.7, dur: 6.1, scale: 0.9 },
  { left: "91%", top: "18%", delay: 1.9, dur: 5.5, scale: 1 },
  { left: "12%", top: "64%", delay: 1.1, dur: 6.8, scale: 0.8 },
  { left: "87%", top: "68%", delay: 0.4, dur: 6.2, scale: 0.85 },
];

const STARS = [
  { x: "10%", y: "8%", s: 2, d: 0 },
  { x: "26%", y: "16%", s: 1.5, d: 1.1 },
  { x: "42%", y: "7%", s: 2.2, d: 0.4 },
  { x: "56%", y: "15%", s: 1.5, d: 1.8 },
  { x: "72%", y: "10%", s: 2.4, d: 0.6 },
  { x: "88%", y: "14%", s: 1.8, d: 1.3 },
  { x: "6%", y: "44%", s: 1.6, d: 0.9 },
  { x: "93%", y: "46%", s: 2, d: 1.6 },
  { x: "30%", y: "84%", s: 1.8, d: 0.7 },
  { x: "68%", y: "86%", s: 2, d: 1.4 },
];

export default function DashboardClient({
  userId,
  email,
  profile,
  createdAt,
}: DashboardClientProps) {
  const { house: contextHouse, setHouse } = useHouse();
  const { enterCommonRoom } = useRegistrationArrival();
  const prefersReduced = useReducedMotion() === true;

  const pageRef = useRef<HTMLElement>(null);
  const heroStageRef = useRef<HTMLElement>(null);
  const dispatchRef = useRef<HTMLElement>(null);
  const ledgerRef = useRef<HTMLElement>(null);

  const activeHouse: House =
    houseFromValue(profile.house) || houseFromValue(contextHouse) || "default";
  const theme = houseThemes[activeHouse];
  const assignedHouse: AssignedHouse | null =
    activeHouse !== "default" ? activeHouse : null;

  useEffect(() => {
    if (assignedHouse && contextHouse !== assignedHouse) {
      setHouse(assignedHouse);
    }
  }, [assignedHouse, contextHouse, setHouse]);

  // Global scroll + desktop cursor parallax for ambient layers
  const { scrollY } = useScroll();
  const smoothScroll = useSpring(scrollY, {
    stiffness: 65,
    damping: 26,
    mass: 0.6,
  });

  const { scrollYProgress: heroScroll } = useScroll({
    target: heroStageRef,
    offset: ["start start", "end start"],
  });
  const { scrollYProgress: dispatchScroll } = useScroll({
    target: dispatchRef,
    offset: ["start end", "end start"],
  });
  const { scrollYProgress: ledgerScroll } = useScroll({
    target: ledgerRef,
    offset: ["start end", "end start"],
  });

  const px = useMotionValue(0);
  const py = useMotionValue(0);
  const smoothPx = useSpring(px, { stiffness: 60, damping: 24, mass: 0.75 });
  const smoothPy = useSpring(py, { stiffness: 60, damping: 24, mass: 0.75 });

  useEffect(() => {
    if (prefersReduced) return;
    const fine = window.matchMedia("(pointer: fine)");
    if (!fine.matches) return;
    const onMove = (e: PointerEvent) => {
      if (e.pointerType !== "mouse") return;
      px.set((e.clientX / window.innerWidth - 0.5) * 2);
      py.set((e.clientY / window.innerHeight - 0.5) * 2);
    };
    window.addEventListener("pointermove", onMove, { passive: true });
    return () => window.removeEventListener("pointermove", onMove);
  }, [prefersReduced, px, py]);

  const farX = useTransform(smoothPx, [-1, 1], [-12, 12]);
  const farY = useTransform(
    [smoothPy, smoothScroll],
    ([cy, sy]: number[]) => cy * 10 - Math.min(sy * 0.08, 80),
  );

  const midX = useTransform(smoothPx, [-1, 1], [-24, 24]);
  const midY = useTransform(
    [smoothPy, smoothScroll],
    ([cy, sy]: number[]) => cy * 16 - Math.min(sy * 0.16, 150),
  );

  const nearX = useTransform(smoothPx, [-1, 1], [-34, 34]);
  const nearY = useTransform(
    [smoothPy, smoothScroll],
    ([cy, sy]: number[]) => cy * 22 - Math.min(sy * 0.22, 200),
  );

  const heroCrestY = useTransform(heroScroll, [0, 1], [0, -32]);
  const heroTextY = useTransform(heroScroll, [0, 1], [0, 20]);
  const dispatchLeftY = useTransform(dispatchScroll, [0, 1], [20, -20]);
  const dispatchRightY = useTransform(dispatchScroll, [0, 1], [30, -28]);
  const ledgerParallaxY = useTransform(ledgerScroll, [0, 1], [16, -16]);
  const crestTiltX = useTransform(smoothPy, [-1, 1], [5, -5]);
  const crestTiltY = useTransform(smoothPx, [-1, 1], [-7, 7]);

  const displayName = profile.full_name?.trim() || "Wizard";
  const firstName = displayName.split(/\s+/)[0] || "Wizard";
  const ActiveHouseIcon = assignedHouse
    ? houseSymbols[assignedHouse]
    : Sparkles;
  const lore = assignedHouse ? houseLoreMeta[assignedHouse] : null;

  const joinedLabel = createdAt
    ? new Date(createdAt).toLocaleDateString("en-IN", {
        year: "numeric",
        month: "short",
        day: "numeric",
      })
    : null;

  const profileFields = [
    { label: "Full Name", value: displayName, Icon: User },
    {
      label: "College",
      value: profile.college?.trim() || "BIT Patna",
      Icon: GraduationCap,
    },
    { label: "Email", value: email, Icon: Mail },
    {
      label: "Phone",
      value: profile.phone?.trim() || "Not provided",
      Icon: Phone,
    },
  ] as const;

  const triggerCommonRoom = () => {
    void enterCommonRoom(
      assignedHouse
        ? { id: userId, displayName, house: assignedHouse }
        : undefined,
    );
  };

  return (
    <main
      ref={pageRef}
      className="relative min-h-screen overflow-x-clip bg-[#05060a] px-4 pb-24 pt-24 text-zinc-100 transition-colors duration-500 sm:px-6 lg:px-8"
      data-theme={themeAttributeForHouse(activeHouse)}
      data-house={activeHouse}
    >
      {/* ─── FIXED HARRY POTTER PARALLAX SKY & FLOATING CANDLES ─── */}
      <div
        aria-hidden="true"
        className="pointer-events-none fixed inset-0 z-0 overflow-hidden select-none"
      >
        <div
          className="absolute inset-0 opacity-75"
          style={{
            background: [
              "radial-gradient(75% 48% at 50% 4%, var(--brand-soft), transparent 72%)",
              "radial-gradient(50% 42% at 12% 30%, color-mix(in srgb, var(--brand) 12%, transparent), transparent 76%)",
              "radial-gradient(55% 45% at 88% 78%, color-mix(in srgb, var(--accent) 14%, transparent), transparent 78%)",
            ].join(","),
          }}
        />

        <div
          className="absolute inset-0 opacity-30"
          style={{
            backgroundImage:
              "linear-gradient(to right, rgba(255,255,255,0.03) 1px, transparent 1px), linear-gradient(to bottom, rgba(255,255,255,0.03) 1px, transparent 1px)",
            backgroundSize: "46px 46px",
            maskImage:
              "radial-gradient(ellipse 90% 80% at 50% 45%, #000 35%, transparent 100%)",
            WebkitMaskImage:
              "radial-gradient(ellipse 90% 80% at 50% 45%, #000 35%, transparent 100%)",
          }}
        />

        {/* FAR LAYER: Moon & Starfield */}
        <motion.div
          style={prefersReduced ? undefined : { x: farX, y: farY }}
          className="absolute -inset-6"
        >
          {STARS.map((star, idx) => (
            <motion.span
              key={idx}
              className="absolute rounded-full bg-amber-100/80"
              style={{
                left: star.x,
                top: star.y,
                width: star.s,
                height: star.s,
              }}
              animate={
                prefersReduced
                  ? { opacity: 0.35 }
                  : { opacity: [0.2, 0.78, 0.2] }
              }
              transition={{
                duration: 3.8 + (idx % 3),
                delay: star.d,
                repeat: Infinity,
                ease: "easeInOut",
              }}
            />
          ))}

          <svg
            viewBox="0 0 64 64"
            className="absolute right-8 top-20 h-12 w-12 opacity-30 sm:right-20 sm:top-24 sm:h-16 sm:w-16"
            fill="none"
          >
            <path
              d="M41 12C30.5 14 23 23.2 23 34c0 11.6 9.4 21 21 21 3.7 0 7.1-.9 10.1-2.6C48.8 55.3 41 58 32 58 17.6 58 6 46.4 6 32S17.6 6 32 6c3.2 0 6.2.6 9 1.6V12Z"
              fill="var(--fg-brand)"
            />
          </svg>
        </motion.div>

        {/* MID LAYER: Levitating Great Hall Candles */}
        <motion.div
          style={prefersReduced ? undefined : { x: midX, y: midY }}
          className="absolute -inset-8"
        >
          {CANDLES.map((c, idx) => (
            <motion.div
              key={idx}
              className="absolute flex flex-col items-center"
              style={{
                left: c.left,
                top: c.top,
                transform: `scale(${c.scale})`,
              }}
              animate={prefersReduced ? undefined : { y: [0, -11, 0] }}
              transition={{
                duration: c.dur,
                delay: c.delay,
                repeat: Infinity,
                ease: "easeInOut",
              }}
            >
              <span
                className="h-2.5 w-1.5 rounded-full"
                style={{
                  background:
                    "radial-gradient(circle, #fff3c4 15%, #f59e0b 65%, transparent 100%)",
                  boxShadow: "0 0 10px 2px rgba(251, 191, 36, 0.55)",
                }}
              />
              <span className="h-6 w-1.5 rounded-b-sm bg-gradient-to-b from-amber-100/80 to-amber-200/35" />
            </motion.div>
          ))}
        </motion.div>

        {/* NEAR LAYER: Warm Golden Embers */}
        <motion.div
          style={prefersReduced ? undefined : { x: nearX, y: nearY }}
          className="absolute -inset-6"
        >
          <span
            className="absolute left-[18%] top-[24%] h-1.5 w-1.5 rounded-full opacity-55"
            style={{ background: "var(--fg-brand)" }}
          />
          <span
            className="absolute right-[22%] top-[34%] h-1.5 w-1.5 rounded-full opacity-45"
            style={{ background: "var(--brand)" }}
          />
          <span
            className="absolute bottom-[22%] left-[26%] h-1.5 w-1.5 rounded-full opacity-40"
            style={{ background: "var(--fg-brand)" }}
          />
        </motion.div>
      </div>

      {/* ─── FOREGROUND PARALLAX PORTAL ─── */}
      <div className="relative z-10 mx-auto flex w-full max-w-6xl flex-col gap-8 sm:gap-10">
        {/* Top Navigation Bar */}
        <motion.header
          initial={prefersReduced ? false : { opacity: 0, y: -18 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 1.3, delay: 0.1, ease: DASH_EASE }}
          className="flex items-center justify-between gap-4 rounded-2xl border border-white/10 bg-[#0a0b11]/80 px-4 py-3 backdrop-blur-md sm:px-6"
        >
          <Link
            href="/"
            className="font-orbiter inline-flex items-center gap-2 rounded-full border border-white/10 bg-white/[0.03] px-4 py-2 text-[11px] font-medium uppercase tracking-[0.18em] text-zinc-300 transition-colors hover:border-brand-border hover:text-zinc-100"
          >
            <ArrowLeft size={13} className="text-fg-brand" />
            <span>Return Home</span>
          </Link>

          <span className="hidden font-mono text-[11px] tracking-[0.26em] text-fg-brand sm:inline-flex sm:items-center sm:gap-2">
            <Sparkles size={12} />
            GREAT HALL SANCTUARY
            <Sparkles size={12} />
          </span>

          <LogoutButton />
        </motion.header>

        {/* ─── SECTION 1: GREAT HALL HERO & INTERACTIVE PARALLAX CREST PEDESTAL ─── */}
        <motion.section
          ref={heroStageRef}
          variants={sectionReveal}
          initial={prefersReduced ? "visible" : "hidden"}
          animate="visible"
          className="relative overflow-hidden rounded-3xl border border-brand-border bg-gradient-to-br from-[#12121b]/95 via-[#0a0b12]/95 to-[#07070b]/95 p-6 shadow-[0_28px_90px_rgba(0,0,0,0.72)] sm:p-10 lg:p-12"
        >
          <motion.div
            aria-hidden="true"
            initial={prefersReduced ? false : { scaleX: 0, opacity: 0 }}
            animate={{ scaleX: 1, opacity: 0.75 }}
            transition={{ duration: 1.85, delay: 0.35, ease: DASH_EASE }}
            className="pointer-events-none absolute inset-x-0 top-0 h-px origin-left bg-gradient-to-r from-transparent via-brand to-transparent"
          />
          <div
            aria-hidden="true"
            className="pointer-events-none absolute -right-24 -top-24 h-64 w-64 rounded-full bg-brand-soft opacity-45 blur-3xl"
          />

          <div className="relative z-10 grid items-center gap-8 lg:grid-cols-12">
            {/* Greeting & Acceptance Letter CTA */}
            <motion.div
              style={prefersReduced ? undefined : { y: heroTextY }}
              variants={heroTextGroup}
              initial={prefersReduced ? "visible" : "hidden"}
              animate="visible"
              className="flex flex-col gap-4 lg:col-span-7"
            >
              <motion.div
                variants={slowRiseItem}
                className="flex flex-wrap items-center gap-2.5"
              >
                <span className="font-orbiter inline-flex items-center gap-1.5 rounded-full border border-brand-border bg-brand-soft px-3 py-1 text-[10px] font-semibold uppercase tracking-[0.2em] text-fg-brand">
                  <ActiveHouseIcon size={12} />
                  <span>{theme.name}</span>
                </span>

                {profile.is_bit && (
                  <span className="font-orbiter inline-flex items-center gap-1.5 rounded-full border border-white/15 bg-white/[0.04] px-3 py-1 text-[10px] font-semibold uppercase tracking-wider text-zinc-200">
                    <BadgeCheck size={12} className="text-fg-brand" />
                    BIT Patna
                  </span>
                )}
              </motion.div>

              <motion.h1
                variants={slowRiseItem}
                className="font-serif text-4xl leading-[1.04] tracking-tight text-zinc-100 sm:text-6xl lg:text-7xl"
              >
                Welcome home,
                <br />
                <em className="italic text-fg-brand">{firstName}.</em>
              </motion.h1>

              <motion.p
                variants={slowRiseItem}
                className="max-w-xl text-sm leading-relaxed text-zinc-300/85 sm:text-base"
              >
                The Great Hall candles burn for {theme.name}. Open your sealed
                acceptance letter to step into your 3D Common Room, or chart
                your quests across campus.
              </motion.p>

              <motion.div
                variants={slowRiseItem}
                className="flex flex-wrap items-center gap-3 pt-2"
              >
                {assignedHouse ? (
                  <button
                    type="button"
                    onClick={triggerCommonRoom}
                    className="font-orbiter inline-flex cursor-pointer items-center gap-2.5 rounded-xl bg-brand px-6 py-3.5 text-xs font-semibold uppercase tracking-[0.16em] text-brand-on shadow-glow-brand transition-all duration-200 hover:-translate-y-0.5 hover:bg-brand-hover"
                  >
                    <BookOpen size={15} />
                    <span>Enter Common Room</span>
                  </button>
                ) : null}

                <Link
                  href="/registrations"
                  className="font-orbiter inline-flex items-center gap-2 rounded-xl border border-brand-border bg-white/[0.03] px-5 py-3.5 text-xs font-semibold uppercase tracking-[0.16em] text-zinc-100 transition-colors hover:border-brand hover:bg-brand-soft"
                >
                  <span>Explore Events</span>
                  <ArrowUpRight size={15} className="text-fg-brand" />
                </Link>
              </motion.div>
            </motion.div>

            {/* Parallax Arcane House Pedestal */}
            <motion.div
              initial={
                prefersReduced
                  ? false
                  : { opacity: 0, y: 30, scale: 0.92 }
              }
              animate={{ opacity: 1, y: 0, scale: 1 }}
              transition={{ duration: 1.85, delay: 0.42, ease: DASH_EASE }}
              style={
                prefersReduced
                  ? undefined
                  : { y: heroCrestY, x: crestTiltY, rotate: crestTiltX }
              }
              className="lg:col-span-5"
            >
              <div className="relative flex flex-col items-center overflow-hidden rounded-3xl border border-brand-border bg-[#0c0d14]/90 p-6 text-center shadow-2xl sm:p-7">
                <motion.div
                  aria-hidden="true"
                  animate={prefersReduced ? undefined : { rotate: 360 }}
                  transition={{
                    duration: 42,
                    repeat: Infinity,
                    ease: "linear",
                  }}
                  className="pointer-events-none absolute top-5 h-36 w-36 rounded-full border border-dashed border-brand-border opacity-55"
                />

                <motion.div
                  animate={prefersReduced ? undefined : { y: [0, -6, 0] }}
                  transition={{
                    duration: 5.2,
                    repeat: Infinity,
                    ease: "easeInOut",
                  }}
                  className="relative z-10 flex h-28 w-28 items-center justify-center rounded-full border border-brand-border bg-brand-soft p-3.5 shadow-inner sm:h-32 sm:w-32"
                >
                  <Image
                    src={houseLogoFor(activeHouse)}
                    width={96}
                    height={96}
                    alt={theme.name}
                    priority
                    className="h-full w-full object-contain drop-shadow-[0_10px_18px_rgba(0,0,0,0.85)]"
                  />
                </motion.div>

                <div className="mt-5 flex flex-col items-center gap-1.5">
                  <span className="font-orbiter text-[10px] font-semibold uppercase tracking-[0.24em] text-fg-brand">
                    {lore ? lore.trait : "Technika House"}
                  </span>
                  <h2 className="font-serif text-3xl font-bold text-zinc-100">
                    {theme.name}
                  </h2>
                  <p className="max-w-xs text-xs italic leading-relaxed text-zinc-400">
                    {theme.motto}
                  </p>
                </div>

                {lore && (
                  <div className="mt-5 grid w-full grid-cols-2 gap-2.5 border-t border-white/10 pt-4 text-left text-[11px]">
                    <div className="rounded-xl border border-white/[0.08] bg-white/[0.02] px-3 py-2">
                      <span className="block font-mono text-[9px] uppercase tracking-wider text-zinc-400">
                        Founder
                      </span>
                      <span className="font-medium text-zinc-100">
                        {lore.founder}
                      </span>
                    </div>
                    <div className="rounded-xl border border-white/[0.08] bg-white/[0.02] px-3 py-2">
                      <span className="block font-mono text-[9px] uppercase tracking-wider text-zinc-400">
                        Sanctuary
                      </span>
                      <span className="font-medium text-zinc-100">
                        {lore.chamber}
                      </span>
                    </div>
                  </div>
                )}
              </div>
            </motion.div>
          </div>
        </motion.section>

        {/* ─── SECTION 2: PARALLAX OWLERY POST & SPELLBOOK CHAMBERS ─── */}
        <section ref={dispatchRef} className="grid gap-6 lg:grid-cols-12">
          {/* Owlery Acceptance Letter Dispatch */}
          <motion.div
            style={prefersReduced ? undefined : { y: dispatchLeftY }}
            variants={sectionReveal}
            initial={prefersReduced ? "visible" : "hidden"}
            whileInView="visible"
            viewport={{ once: true, amount: 0.15 }}
            className="relative flex flex-col justify-between gap-6 overflow-hidden rounded-3xl border border-brand-border bg-gradient-to-br from-[#14110c]/95 via-[#0e0c0a]/95 to-[#08080c]/95 p-6 shadow-xl sm:p-8 lg:col-span-5"
          >
            <div className="flex items-start justify-between gap-3">
              <div>
                <span className="font-orbiter inline-flex items-center gap-1.5 text-[10px] font-semibold uppercase tracking-[0.22em] text-fg-brand">
                  <Feather size={12} />
                  Owlery Post
                </span>
                <h2 className="mt-1.5 font-serif text-2xl text-zinc-100 sm:text-3xl">
                  Your Acceptance Letter
                </h2>
              </div>
              <WandSparkles size={20} className="shrink-0 text-fg-brand" />
            </div>

            <div className="relative overflow-hidden rounded-2xl border border-amber-200/15 bg-black/40 p-5">
              <div className="flex items-center gap-4">
                <span className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl border border-brand-border bg-brand-soft text-fg-brand">
                  <ScrollText size={22} />
                </span>
                <div className="min-w-0">
                  <p className="font-serif text-base text-amber-100">
                    Sealed for {displayName}
                  </p>
                  <p className="mt-0.5 text-xs text-zinc-400">
                    Includes house seal, personalized ink scroll & 3D sanctuary
                    entry.
                  </p>
                </div>
              </div>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
              <span className="text-xs text-zinc-400">
                Chamber: <strong className="text-zinc-200">{theme.name}</strong>
              </span>
              {assignedHouse && (
                <button
                  type="button"
                  onClick={triggerCommonRoom}
                  className="font-orbiter inline-flex cursor-pointer items-center gap-2 rounded-xl border border-brand-border bg-brand-soft px-4 py-2.5 text-[11px] font-semibold uppercase tracking-[0.16em] text-zinc-100 transition-all hover:border-brand hover:bg-brand hover:text-brand-on"
                >
                  <span>Unseal Letter</span>
                  <ArrowUpRight size={14} />
                </button>
              )}
            </div>
          </motion.div>

          {/* 4 Balanced Enchanted Directory Chambers */}
          <motion.div
            style={prefersReduced ? undefined : { y: dispatchRightY }}
            variants={cardStagger}
            initial={prefersReduced ? "visible" : "hidden"}
            whileInView="visible"
            viewport={{ once: true, amount: 0.12 }}
            className="grid gap-4 sm:grid-cols-2 lg:col-span-7"
          >
            {chambers.map(({ href, label, detail, tag, Icon }) => (
              <motion.div key={href} variants={cardReveal}>
                <Link
                  href={href}
                  className="group flex h-full flex-col justify-between gap-4 rounded-3xl border border-white/10 bg-[#0b0c13]/92 p-6 transition-all duration-300 hover:-translate-y-1.5 hover:border-brand-border hover:bg-[#10121c]"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="flex h-11 w-11 items-center justify-center rounded-2xl border border-brand-border bg-brand-soft text-fg-brand">
                      <Icon size={19} />
                    </span>
                    <span className="font-mono text-[10px] uppercase tracking-[0.18em] text-zinc-400 transition-colors group-hover:text-fg-brand">
                      {tag}
                    </span>
                  </div>

                  <div>
                    <h3 className="font-serif text-2xl text-zinc-100 transition-colors group-hover:text-fg-brand">
                      {label}
                    </h3>
                    <p className="mt-1 text-xs leading-relaxed text-zinc-400">
                      {detail}
                    </p>
                  </div>
                </Link>
              </motion.div>
            ))}
          </motion.div>
        </section>

        {/* ─── SECTION 3: AGED DELEGATE LEDGER & HOUSE RELIC ─── */}
        <motion.section
          ref={ledgerRef}
          style={prefersReduced ? undefined : { y: ledgerParallaxY }}
          variants={sectionReveal}
          initial={prefersReduced ? "visible" : "hidden"}
          whileInView="visible"
          viewport={{ once: true, amount: 0.15 }}
          className="relative overflow-hidden rounded-3xl border border-white/12 bg-[#0b0b11]/92 p-6 sm:p-8"
        >
          <div className="mb-6 flex flex-wrap items-center justify-between gap-3 border-b border-white/10 pb-4">
            <div className="flex items-center gap-3">
              <h2 className="font-serif text-2xl text-zinc-100 sm:text-3xl">
                Delegate Ledger
              </h2>
              {lore && (
                <span className="hidden rounded-full border border-white/10 bg-white/[0.03] px-3 py-1 font-mono text-[10px] text-zinc-300 sm:inline-block">
                  Relic: {lore.relic}
                </span>
              )}
            </div>

            {joinedLabel && (
              <span className="font-orbiter text-[11px] uppercase tracking-[0.16em] text-zinc-400">
                Enrolled {joinedLabel}
              </span>
            )}
          </div>

          <motion.div
            variants={ledgerStagger}
            initial={prefersReduced ? "visible" : "hidden"}
            whileInView="visible"
            viewport={{ once: true, amount: 0.15 }}
            className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4"
          >
            {profileFields.map(({ label, value, Icon }) => (
              <motion.div
                key={label}
                variants={ledgerCellReveal}
                className="flex flex-col gap-1.5 rounded-2xl border border-white/[0.08] bg-white/[0.02] p-4 transition-colors hover:border-brand-border"
              >
                <span className="font-orbiter inline-flex items-center gap-1.5 text-[10px] font-semibold uppercase tracking-[0.18em] text-zinc-400">
                  <Icon size={12} className="text-fg-brand" />
                  {label}
                </span>
                <span className="truncate text-sm font-medium text-zinc-100">
                  {value}
                </span>
              </motion.div>
            ))}
          </motion.div>
        </motion.section>
      </div>
    </main>
  );
}
