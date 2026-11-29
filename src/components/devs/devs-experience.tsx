"use client";

import type { CSSProperties } from "react";
import {
  motion,
  useReducedMotion,
  useScroll,
  useSpring,
  useTransform,
} from "motion/react";
import { ChevronDown } from "lucide-react";
import { Eyebrow } from "@/components/ornaments";
import { BackLink } from "@/components/coming-soon";
import { useHouse } from "@/components/house-provider"; // adjust: wherever useHouse() lives
import { getLogoPalette } from "@/components/dynamic-loading/house-palette"; // adjust: wherever house-pallete.ts lives
import { developers } from "@/lib/developers";
import { AsciiCanvas } from "./ascii-canvas";
import { DeveloperCard } from "./developer-card";
import {
  BlinkCursor,
  gradientAt,
  paletteToRgb,
  rgbCss,
  useTyped,
} from "./utils";
import type { Palette } from "./utils";

const EASE: [number, number, number, number] = [0.22, 1, 0.36, 1];

export function DevsExperience() {
  const { house } = useHouse();
  const palette = getLogoPalette(house);

  // Everything below reads the house colours from these variables, so a house switch recolours the page.
  const vars = {
    "--dev-top": palette.top,
    "--dev-mid": palette.mid,
    "--dev-bot": palette.bottom,
  } as CSSProperties;

  return (
    <div
      className="relative overflow-x-clip bg-[#05060b] text-slate-200"
      style={vars}
    >
      <ScrollProgress />

      {/* Sticky canvas: pinned to the viewport while the page scrolls over it, released at the end of the page. */}
      <div
        aria-hidden
        className="pointer-events-none sticky top-0 z-0 h-[100svh] w-full overflow-hidden"
        style={{ marginBottom: "-100svh" }}
      >
        <AsciiCanvas palette={palette} />
        <div
          className="absolute inset-0"
          style={{
            background:
              "radial-gradient(ellipse at 50% 45%, rgba(5,6,11,0) 0%, rgba(5,6,11,0.5) 70%, rgba(5,6,11,0.9) 100%)",
          }}
        />
        <div
          className="absolute inset-x-0 top-0 h-32"
          style={{
            background:
              "linear-gradient(to bottom, rgba(5,6,11,0.85), transparent)",
          }}
        />
        <div
          className="absolute inset-x-0 bottom-0 h-40"
          style={{
            background:
              "linear-gradient(to top, rgba(5,6,11,0.8), transparent)",
          }}
        />
      </div>

      <main className="relative z-10">
        <Hero palette={palette} />

        <section
          id="team"
          className="mx-auto max-w-7xl scroll-mt-16 px-5 pb-32 sm:px-8"
        >
          <motion.div
            className="mb-12 max-w-xl sm:mb-16"
            initial={{ opacity: 0, y: 16 }}
            whileInView={{ opacity: 1, y: 0 }}
            viewport={{ once: true, amount: 0.6 }}
            transition={{ duration: 0.6, ease: EASE }}
          >
            <h2 className="text-3xl font-semibold tracking-tight text-slate-50 sm:text-5xl">
              Meet the wizards
            </h2>
            <p className="mt-3 text-base leading-relaxed text-slate-400">
              Hover a card to light it up. Click or tap to open its README.
            </p>
          </motion.div>

          <div className="grid grid-cols-1 gap-6 sm:grid-cols-2 lg:gap-8 xl:grid-cols-3">
            {developers.map((dev) => (
              <DeveloperCard key={dev.slug} dev={dev} />
            ))}
          </div>
        </section>

        <section className="px-5 pb-28 text-center">
          <div className="flex justify-center">
            <BackLink />
          </div>
        </section>
      </main>
    </div>
  );
}

/* ───────────── thin progress line, like an editor's scroll indicator ───────────── */

function ScrollProgress() {
  const { scrollYProgress } = useScroll();
  const scaleX = useSpring(scrollYProgress, {
    stiffness: 120,
    damping: 30,
    restDelta: 0.001,
  });
  return (
    <motion.div
      aria-hidden
      className="fixed inset-x-0 top-0 z-[70] h-[2px] origin-left"
      style={{
        scaleX,
        background:
          "linear-gradient(90deg, var(--dev-top), var(--dev-mid), var(--dev-bot))",
      }}
    />
  );
}

/* ───────────── hero ───────────── */

function Hero({ palette }: { palette: Palette }) {
  const reduced = useReducedMotion() ?? false;
  const { scrollY } = useScroll();
  const y = useTransform(scrollY, [0, 700], [0, 160]);
  const opacity = useTransform(scrollY, [0, 520], [1, 0]);

  const rgb = paletteToRgb(palette);
  const words = ["The", "Developers"];
  const total = words.join("").length;
  const colorAt = (i: number) =>
    rgbCss(gradientAt(rgb, total > 1 ? i / (total - 1) : 0));

  return (
    <section className="relative flex min-h-[100svh] items-center justify-center px-5 pb-28 pt-28 text-center sm:px-8">
      <motion.div
        style={{ y: reduced ? 0 : y, opacity }}
        className="mx-auto flex w-full max-w-4xl flex-col items-center"
      >
        <Eyebrow>The Web Sorcerers</Eyebrow>

        <h1
          className="mt-6 text-[clamp(3.2rem,13vw,9rem)] font-semibold leading-[0.92] tracking-tight"
          aria-label="The Developers"
          style={{
            filter:
              "drop-shadow(0 0 32px color-mix(in srgb, var(--dev-mid) 30%, transparent))",
          }}
        >
          <span className="block">
            <SplitText
              text={words[0]}
              start={0}
              delay={0.15}
              colorAt={colorAt}
              reduced={reduced}
            />
          </span>
          <span className="block">
            <SplitText
              text={words[1]}
              start={words[0].length}
              delay={0.15}
              colorAt={colorAt}
              reduced={reduced}
            />
          </span>
        </h1>

        <motion.p
          className="mt-8 max-w-xl text-base leading-relaxed text-slate-300 sm:text-lg"
          initial={reduced ? false : { opacity: 0, y: 12 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ delay: 0.75, duration: 0.7, ease: EASE }}
        >
          Meet the wizards behind the magic. Every spell on this site was
          written, debugged and shipped by the people below.
        </motion.p>

        <Terminal reduced={reduced} />
      </motion.div>

      <div className="absolute inset-x-0 bottom-8 flex justify-center">
        <ScrollCue opacity={opacity} reduced={reduced} />
      </div>
    </section>
  );
}

/** Letters rise out of a mask one after another. Colours run across the whole headline. */
function SplitText({
  text,
  start,
  delay,
  colorAt,
  reduced,
}: {
  text: string;
  start: number;
  delay: number;
  colorAt: (i: number) => string;
  reduced: boolean;
}) {
  return (
    <span aria-hidden className="inline-block whitespace-nowrap">
      {Array.from(text).map((ch, i) => (
        <span
          key={`${ch}-${i}`}
          className="inline-block overflow-hidden px-[0.02em] pb-[0.1em] align-bottom"
        >
          <motion.span
            className="inline-block"
            style={{ color: colorAt(start + i) }}
            initial={reduced ? false : { y: "115%", rotate: 6 }}
            animate={{ y: 0, rotate: 0 }}
            transition={{
              type: "spring",
              stiffness: 140,
              damping: 18,
              delay: delay + (start + i) * 0.04,
            }}
          >
            {ch}
          </motion.span>
        </span>
      ))}
    </span>
  );
}

/** A terminal window that types the command that "summons" the team. */
function Terminal({ reduced }: { reduced: boolean }) {
  const cmd = "npm run conjure --team";
  const cps = 22;
  const startAt = 1.1;
  const typed = useTyped(cmd, { play: true, delay: startAt, cps });

  return (
    <motion.div
      className="mt-10 w-full max-w-md overflow-hidden rounded-xl border border-white/10 bg-[#06070d]/80 text-left font-mono text-[12px] shadow-2xl sm:text-[13px]"
      initial={reduced ? false : { opacity: 0, y: 16 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ delay: 0.9, duration: 0.7, ease: EASE }}
    >
      <div className="flex items-center gap-2 border-b border-white/[0.06] px-3.5 py-2 text-[11px] text-slate-500">
        <span className="flex gap-1.5" aria-hidden>
          <span
            className="block h-2.5 w-2.5 rounded-full"
            style={{ background: "var(--dev-top)" }}
          />
          <span
            className="block h-2.5 w-2.5 rounded-full"
            style={{ background: "var(--dev-mid)" }}
          />
          <span
            className="block h-2.5 w-2.5 rounded-full"
            style={{ background: "var(--dev-bot)" }}
          />
        </span>
        <span>wizard@hogwarts:~/web</span>
      </div>
      <div className="space-y-1.5 px-4 py-3.5 text-slate-300">
        <p>
          <span style={{ color: "var(--dev-mid)" }}>$</span>{" "}
          <motion.span>{typed}</motion.span>
          <BlinkCursor className="text-[color:var(--dev-top)]" />
        </p>
        <motion.p
          className="text-slate-400"
          initial={reduced ? false : { opacity: 0, x: -6 }}
          animate={{ opacity: 1, x: 0 }}
          transition={{
            delay: startAt + cmd.length / cps + 0.25,
            duration: 0.4,
          }}
        >
          <span style={{ color: "var(--dev-top)" }}>✔</span> {developers.length}{" "}
          developers summoned
        </motion.p>
      </div>
    </motion.div>
  );
}

function ScrollCue({
  opacity,
  reduced,
}: {
  opacity: ReturnType<typeof useTransform<number, number>>;
  reduced: boolean;
}) {
  return (
    <motion.a
      href="#team"
      aria-label="Scroll to the team"
      style={{ opacity }}
      onClick={(e) => {
        e.preventDefault();
        document
          .getElementById("team")
          ?.scrollIntoView({ behavior: reduced ? "auto" : "smooth" });
      }}
      className="rounded-full p-2 text-slate-400 transition-colors hover:text-slate-100 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[color:var(--dev-top)]"
    >
      <motion.span
        className="block"
        animate={reduced ? undefined : { y: [0, 8, 0] }}
        transition={{ duration: 2.2, repeat: Infinity, ease: "easeInOut" }}
      >
        <ChevronDown className="h-6 w-6" aria-hidden />
      </motion.span>
    </motion.a>
  );
}
