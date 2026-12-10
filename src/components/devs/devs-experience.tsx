"use client";

import type { CSSProperties } from "react";
import { motion, useReducedMotion } from "motion/react";
import { useHouse } from "@/components/house-provider";
import { getLogoPalette } from "@/components/dynamic-loading/house-palette";
import { developers, helpers } from "@/lib/developers";
import { DevBackdrop } from "./dev-backdrop";
import { DeveloperCard } from "./developer-card";
import { HelperCard } from "./helper-card";
import {
  BlinkCursor,
  gradientAt,
  paletteToRgb,
  rgbCss,
  useTyped,
} from "./utils";

const EASE: [number, number, number, number] = [0.22, 1, 0.36, 1];

export function DevsExperience() {
  const { house } = useHouse();
  const reduced = useReducedMotion() ?? false;
  const palette = getLogoPalette(house);

  const rgb = paletteToRgb(palette);
  const headline = "The Developers";
  const total = headline.length;
  const colorAt = (i: number) =>
    rgbCss(gradientAt(rgb, total > 1 ? i / (total - 1) : 0));

  // Everything below reads the house colours from these variables, so a house switch recolours the page.
  const vars = {
    "--dev-top": palette.top,
    "--dev-mid": palette.mid,
    "--dev-bot": palette.bottom,
  } as CSSProperties;

  return (
    <div
      className="relative min-h-[100svh] overflow-x-clip bg-[#05060b] text-slate-200"
      style={vars}
    >
      <DevBackdrop />

      <main className="relative z-10 mx-auto w-full max-w-6xl px-5 pt-20 pb-14 sm:px-8 sm:pt-24 sm:pb-16">
        <header className="flex flex-col gap-4 lg:flex-row lg:items-end lg:justify-between">
          <div className="max-w-xl">
            <h1
              className="font-legendary mt-1.5 text-[clamp(1.8rem,3.6vw,2.75rem)] font-normal leading-[1.12] tracking-[0.04em]"
              aria-label="The Developers"
              style={{
                textShadow: "0 2px 18px rgba(5, 6, 11, 0.85)",
              }}
            >
              <SplitText
                text={headline}
                delay={0.06}
                colorAt={colorAt}
                reduced={reduced}
              />
            </h1>
          </div>

          <motion.div
            initial={reduced ? false : { opacity: 0, y: 10 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ delay: 0.3, duration: 0.5, ease: EASE }}
          >
            <Terminal reduced={reduced} />
          </motion.div>
        </header>

        <motion.div
          aria-hidden
          className="mt-4 mb-5 h-px w-full origin-left sm:mb-6"
          style={{
            background:
              "linear-gradient(90deg, var(--dev-top), var(--dev-mid), transparent)",
          }}
          initial={reduced ? false : { scaleX: 0, opacity: 0 }}
          animate={{ scaleX: 1, opacity: 0.55 }}
          transition={{ delay: 0.2, duration: 0.7, ease: EASE }}
        />

        {/* Compact developer cards directly below "The Developers"; overflows naturally on small viewports & mobile */}
        <section id="team" aria-label="Developer cards">
          <div className="mx-auto grid grid-cols-1 gap-5 sm:grid-cols-2 sm:gap-6 lg:grid-cols-3 lg:gap-8 xl:gap-10">
            {developers.map((dev, index) => (
              <div
                key={dev.slug}
                className="mx-auto w-full max-w-[320px] sm:max-w-none lg:max-w-[335px]"
              >
                <DeveloperCard dev={dev} index={index} />
              </div>
            ))}
          </div>
        </section>

        {/* Quiet compact cards for first-year contributors */}
        <section
          id="helpers"
          aria-labelledby="helpers-heading"
          className="mt-14 sm:mt-16"
        >
          <motion.div
            initial={reduced ? false : { opacity: 0, y: 10 }}
            whileInView={{ opacity: 1, y: 0 }}
            viewport={{ once: true, amount: 0.2 }}
            transition={{ duration: 0.45, ease: EASE }}
            className="mb-5 flex flex-col gap-1 border-t border-white/[0.07] pt-8 sm:flex-row sm:items-end sm:justify-between"
          >
            <div>
              <p
                className="font-mono text-[10.5px] tracking-[0.12em] uppercase opacity-80"
                style={{ color: "var(--dev-top)" }}
              >
                {"// helpers · batch '26"}
              </p>
              <h2
                id="helpers-heading"
                className="font-legendary mt-1 text-xl font-normal tracking-[0.04em] text-slate-200 sm:text-2xl"
              >
                The Helpers
              </h2>
            </div>
            <p className="font-mono text-[11px] text-slate-500">
              First-year contributors who helped bring the site to life.
            </p>
          </motion.div>

          <div className="grid max-w-3xl grid-cols-1 gap-3.5 sm:grid-cols-2 sm:gap-4">
            {helpers.map((helper, index) => (
              <HelperCard key={helper.slug} helper={helper} index={index} />
            ))}
          </div>
        </section>

        <motion.footer
          className="mt-10 flex justify-center sm:mt-12"
          initial={reduced ? false : { opacity: 0, y: 12 }}
          whileInView={{ opacity: 1, y: 0 }}
          viewport={{ once: true, amount: 0.25 }}
          transition={{ duration: 0.5, ease: EASE }}
        ></motion.footer>
      </main>
    </div>
  );
}

/** Letters rise cleanly one after another. Colours sweep across the headline. */
function SplitText({
  text,
  delay,
  colorAt,
  reduced,
}: {
  text: string;
  delay: number;
  colorAt: (i: number) => string;
  reduced: boolean;
}) {
  return (
    <span aria-hidden className="inline-block whitespace-nowrap">
      {Array.from(text).map((ch, i) => (
        <span
          key={`${ch}-${i}`}
          className="inline-block overflow-hidden px-[0.015em] pb-[0.08em] align-bottom"
        >
          <motion.span
            className="inline-block"
            style={{ color: colorAt(i) }}
            initial={reduced ? false : { y: "110%", opacity: 0, rotate: 4 }}
            animate={{ y: 0, opacity: 1, rotate: 0 }}
            transition={{
              type: "spring",
              stiffness: 170,
              damping: 20,
              delay: delay + i * 0.025,
            }}
          >
            {ch === " " ? "\u00A0" : ch}
          </motion.span>
        </span>
      ))}
    </span>
  );
}

/** A compact terminal window that types the command summoning the team. */
function Terminal({ reduced }: { reduced: boolean }) {
  const cmd = "npm run conjure --team";
  const cps = 24;
  const startAt = 0.55;
  const typed = useTyped(cmd, { play: true, delay: startAt, cps });

  return (
    <div className="w-full max-w-[310px] overflow-hidden rounded-xl border border-white/10 bg-[#06070d]/88 text-left font-mono text-[11px] shadow-2xl">
      <div className="flex items-center gap-2 border-b border-white/[0.06] px-3 py-1.5 text-[10px] text-slate-500">
        <span className="flex gap-1.5" aria-hidden>
          <span
            className="block h-2 w-2 rounded-full"
            style={{ background: "var(--dev-top)" }}
          />
          <span
            className="block h-2 w-2 rounded-full"
            style={{ background: "var(--dev-mid)" }}
          />
          <span
            className="block h-2 w-2 rounded-full"
            style={{ background: "var(--dev-bot)" }}
          />
        </span>
        <span>wizard@hogwarts:~/web</span>
      </div>
      <div className="space-y-1 px-3 py-2 text-slate-300">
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
            delay: startAt + cmd.length / cps + 0.2,
            duration: 0.4,
          }}
        >
          <span style={{ color: "var(--dev-top)" }}>✔</span> {developers.length}{" "}
          developers summoned
        </motion.p>
      </div>
    </div>
  );
}
