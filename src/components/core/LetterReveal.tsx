"use client";

import { motion } from "motion/react";

const EASE = [0.16, 1, 0.3, 1] as const;

export type LetterSegment = {
  text: string;
  /** Extra classes for this part of the text (colour, italic, …) */
  className?: string;
};

type LetterRevealProps = {
  /** The text, split into styled parts: [{ text: "The Core " }, { text: "Committee", className: "italic text-fg-brand" }] */
  segments: LetterSegment[];
  /** Seconds before the first letter starts */
  delay?: number;
  /** Seconds between one letter and the next */
  stagger?: number;
  /** Seconds each letter takes to settle */
  duration?: number;
  /** "bottom": letters rise up from below their line · "top": letters drop in from above */
  from?: "bottom" | "top";
};

/**
 * Letter-by-letter text reveal. Each letter slides into place from behind a
 * mask, one after another.
 *
 * Put it INSIDE a heading and give the heading the real text for screen readers:
 *   <h1 aria-label="The Core Committee"><LetterReveal segments={…} /></h1>
 */
export function LetterReveal({
  segments,
  delay = 0,
  stagger = 0.035,
  duration = 0.75,
  from = "bottom",
}: LetterRevealProps) {
  let index = 0; // running letter count across all segments, drives the stagger
  const offset = from === "bottom" ? "115%" : "-115%";

  return (
    <span aria-hidden="true">
      {segments.map((segment, s) =>
        segment.text.split(/(\s+)/).map((token, t) => {
          if (token === "") return null;
          // keep real spaces between words so the text wraps naturally
          if (/^\s+$/.test(token)) return " ";

          return (
            // each word stays in one piece, so a line never breaks in the middle of a word
            <span
              key={`${s}-${t}`}
              className={`inline-block whitespace-nowrap ${segment.className ?? ""}`}
            >
              {Array.from(token).map((char, c) => {
                const i = index++;
                return (
                  // the mask: letters are hidden until they slide inside it
                  // (padding + negative margin = extra room so italics and descenders aren't clipped)
                  <span
                    key={c}
                    className="-mx-[0.1em] -my-[0.15em] inline-block overflow-hidden px-[0.1em] py-[0.15em] align-bottom"
                  >
                    <motion.span
                      className="inline-block will-change-transform"
                      initial={{ y: offset, opacity: 0 }}
                      animate={{ y: "0%", opacity: 1 }}
                      transition={{
                        duration,
                        ease: EASE,
                        delay: delay + i * stagger,
                      }}
                    >
                      {char}
                    </motion.span>
                  </span>
                );
              })}
            </span>
          );
        }),
      )}
    </span>
  );
}
