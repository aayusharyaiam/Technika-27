"use client";

import { useEffect } from "react";
import {
  motion,
  useMotionValue,
  useReducedMotion,
  useScroll,
  useSpring,
  useTransform,
} from "motion/react";

const FLOAT_TOKENS = [
  { text: "</>", x: "7%", y: "26%", delay: 0, dur: 9, mobile: true },
  { text: "lumos()", x: "79%", y: "22%", delay: 1.4, dur: 11, mobile: true },
  { text: "{ magic }", x: "5%", y: "60%", delay: 0.8, dur: 10, mobile: true },
  { text: "=> 0x27", x: "80%", y: "74%", delay: 2.1, dur: 12, mobile: true },
  { text: "revelio", x: "48%", y: "13%", delay: 1.1, dur: 10.5, mobile: false },
  { text: "git push", x: "18%", y: "86%", delay: 1.8, dur: 9.5, mobile: true },
  { text: "expecto()", x: "74%", y: "87%", delay: 0.4, dur: 11.5, mobile: false },
];

const MOTES = [
  { x: "15%", y: "22%", size: 3, delay: 0.2, dur: 5.5 },
  { x: "35%", y: "13%", size: 2.5, delay: 1.1, dur: 6.4 },
  { x: "66%", y: "17%", size: 3, delay: 0.7, dur: 5.8 },
  { x: "86%", y: "39%", size: 2.5, delay: 1.9, dur: 7.0 },
  { x: "8%", y: "48%", size: 2.5, delay: 2.3, dur: 6.1 },
  { x: "90%", y: "58%", size: 3, delay: 0.5, dur: 5.3 },
  { x: "26%", y: "78%", size: 2.5, delay: 1.5, dur: 6.8 },
  { x: "74%", y: "82%", size: 2.5, delay: 0.9, dur: 6.0 },
];

const STARS = [
  { x: "12%", y: "11%", s: 2, d: 0 },
  { x: "24%", y: "18%", s: 1.5, d: 1.2 },
  { x: "41%", y: "9%", s: 2.2, d: 0.6 },
  { x: "58%", y: "15%", s: 1.5, d: 1.9 },
  { x: "71%", y: "11%", s: 2.4, d: 0.3 },
  { x: "89%", y: "16%", s: 1.8, d: 1.5 },
  { x: "6%", y: "37%", s: 1.6, d: 0.9 },
  { x: "94%", y: "33%", s: 2, d: 2.1 },
  { x: "47%", y: "29%", s: 1.5, d: 1.4 },
  { x: "31%", y: "88%", s: 1.8, d: 0.8 },
  { x: "63%", y: "90%", s: 2, d: 1.7 },
];

const CASTLE_WINDOWS = [
  { x: 204, y: 120 },
  { x: 204, y: 132 },
  { x: 268, y: 98 },
  { x: 268, y: 112 },
  { x: 342, y: 115 },
  { x: 396, y: 128 },
  { x: 454, y: 108 },
  { x: 512, y: 124 },
  { x: 644, y: 116 },
  { x: 702, y: 102 },
  { x: 760, y: 122 },
  { x: 842, y: 112 },
  { x: 842, y: 125 },
];

/**
 * Lightweight GPU-composited Harry Potter × Developer background for /devs.
 * Multi-layer cursor & scroll parallax with moonlit stars, Hogwarts turrets,
 * flying post owl, drifting dementors, golden snitch, code runes, cobwebs, and spiders.
 */
export function DevBackdrop() {
  const reduced = useReducedMotion() ?? false;
  const { scrollY } = useScroll();
  const scrollSmooth = useSpring(scrollY, {
    stiffness: 90,
    damping: 26,
    mass: 0.5,
  });

  const px = useMotionValue(0);
  const py = useMotionValue(0);
  const cx = useSpring(px, { stiffness: 75, damping: 24, mass: 0.7 });
  const cy = useSpring(py, { stiffness: 75, damping: 24, mass: 0.7 });

  useEffect(() => {
    if (reduced) return;
    const fine = window.matchMedia("(pointer: fine)");
    if (!fine.matches) return;
    const onMove = (e: PointerEvent) => {
      if (e.pointerType !== "mouse") return;
      const nx = (e.clientX / window.innerWidth - 0.5) * 2;
      const ny = (e.clientY / window.innerHeight - 0.5) * 2;
      px.set(nx);
      py.set(ny);
    };
    window.addEventListener("pointermove", onMove, { passive: true });
    return () => window.removeEventListener("pointermove", onMove);
  }, [reduced, px, py]);

  // Far / Mid / Near parallax transforms (pure GPU translate3d)
  const farX = useTransform(cx, [-1, 1], [-8, 8]);
  const farY = useTransform(
    [cy, scrollSmooth],
    ([yVal, sy]: number[]) => yVal * 6 - Math.min(sy * 0.04, 48),
  );

  const midX = useTransform(cx, [-1, 1], [-22, 22]);
  const midY = useTransform(
    [cy, scrollSmooth],
    ([yVal, sy]: number[]) => yVal * 14 - Math.min(sy * 0.09, 90),
  );

  const nearX = useTransform(cx, [-1, 1], [-34, 34]);
  const nearY = useTransform(
    [cy, scrollSmooth],
    ([yVal, sy]: number[]) => yVal * 22 - Math.min(sy * 0.14, 130),
  );

  return (
    <div
      aria-hidden="true"
      className="pointer-events-none fixed inset-0 z-0 overflow-hidden bg-[#05060b] select-none"
    >
      {/* Multi-stop house ambient sky glow */}
      <div
        className="absolute inset-0 opacity-65 sm:opacity-60"
        style={{
          background: [
            "radial-gradient(75% 46% at 50% 6%, color-mix(in srgb, var(--dev-mid) 22%, transparent), transparent 72%)",
            "radial-gradient(50% 38% at 10% 24%, color-mix(in srgb, var(--dev-top) 14%, transparent), transparent 74%)",
            "radial-gradient(55% 42% at 88% 82%, color-mix(in srgb, var(--dev-bot) 18%, transparent), transparent 76%)",
          ].join(","),
        }}
      />

      {/* Code-editor blueprint grid masked softly at the edges */}
      <div
        className="absolute inset-0 opacity-[0.38] sm:opacity-[0.34]"
        style={{
          backgroundImage:
            "linear-gradient(to right, rgba(255,255,255,0.03) 1px, transparent 1px), linear-gradient(to bottom, rgba(255,255,255,0.03) 1px, transparent 1px)",
          backgroundSize: "44px 44px",
          maskImage:
            "radial-gradient(ellipse 88% 78% at 50% 45%, #000 35%, transparent 100%)",
          WebkitMaskImage:
            "radial-gradient(ellipse 88% 78% at 50% 45%, #000 35%, transparent 100%)",
        }}
      />

      {/* ─── LAYER 1 (FAR): Stars, Crescent Moon, Hallows Crest, Distant Hogwarts Skyline ─── */}
      <motion.div
        style={reduced ? undefined : { x: farX, y: farY }}
        className="absolute -inset-6"
      >
        {STARS.map((star, idx) => (
          <motion.span
            key={idx}
            className="absolute rounded-full bg-slate-200"
            style={{
              left: star.x,
              top: star.y,
              width: star.s,
              height: star.s,
            }}
            animate={
              reduced ? { opacity: 0.35 } : { opacity: [0.15, 0.7, 0.15] }
            }
            transition={{
              duration: 3.6 + (idx % 3),
              delay: star.d,
              repeat: Infinity,
              ease: "easeInOut",
            }}
          />
        ))}

        {/* Crescent moon */}
        <svg
          viewBox="0 0 64 64"
          className="absolute right-12 top-20 h-11 w-11 opacity-[0.22] sm:right-24 sm:top-24 sm:h-16 sm:w-16"
          fill="none"
        >
          <path
            d="M41 12C30.5 14 23 23.2 23 34c0 11.6 9.4 21 21 21 3.7 0 7.1-.9 10.1-2.6C48.8 55.3 41 58 32 58 17.6 58 6 46.4 6 32S17.6 6 32 6c3.2 0 6.2.6 9 1.6V12Z"
            fill="var(--dev-top)"
          />
        </svg>

        {/* Deathly Hallows + angle-bracket code crest */}
        <svg
          viewBox="0 0 240 200"
          className="absolute left-1/2 top-20 h-40 w-48 -translate-x-1/2 opacity-[0.075] sm:h-56 sm:w-64 sm:opacity-[0.06]"
          fill="none"
        >
          <path
            d="M120 26 L192 152 H48 Z"
            stroke="var(--dev-top)"
            strokeWidth="1.5"
          />
          <circle
            cx="120"
            cy="110"
            r="41"
            stroke="var(--dev-mid)"
            strokeWidth="1.3"
          />
          <line
            x1="120"
            y1="26"
            x2="120"
            y2="152"
            stroke="var(--dev-top)"
            strokeWidth="1.3"
          />
          <path
            d="M36 96 L18 110 L36 124 M204 96 L222 110 L204 124"
            stroke="var(--dev-top)"
            strokeWidth="1.4"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        </svg>

        {/* Distant Hogwarts silhouette along bottom skyline */}
        <CastleSilhouette />
      </motion.div>

      {/* ─── LAYER 2 (MID): Flying Post Owl, Dementors, Runes, Golden Snitch ─── */}
      <motion.div
        style={reduced ? undefined : { x: midX, y: midY }}
        className="absolute -inset-8"
      >
        <FlyingOwl reduced={reduced} />
        <DementorSilhouette
          className="left-[4%] top-[34%] h-24 w-20 opacity-40 sm:left-[6%] sm:top-[28%] sm:h-36 sm:w-28"
          driftY={18}
          dur={9}
          delay={0.4}
          reduced={reduced}
        />
        <DementorSilhouette
          className="right-[3%] top-[44%] h-20 w-16 -scale-x-100 opacity-30 sm:right-[7%] sm:top-[36%] sm:h-32 sm:w-24"
          driftY={14}
          dur={11}
          delay={1.8}
          reduced={reduced}
        />
        <FloatingSnitch reduced={reduced} />

        {FLOAT_TOKENS.map((item) => (
          <motion.span
            key={item.text}
            className={`absolute font-mono text-[10px] tracking-wider text-slate-400/25 sm:text-xs ${
              item.mobile ? "inline-block" : "hidden sm:inline-block"
            }`}
            style={{ left: item.x, top: item.y }}
            animate={
              reduced
                ? undefined
                : {
                    y: [0, -10, 0],
                    opacity: [0.18, 0.36, 0.18],
                  }
            }
            transition={{
              duration: item.dur,
              delay: item.delay,
              repeat: Infinity,
              ease: "easeInOut",
            }}
          >
            {item.text}
          </motion.span>
        ))}

        {MOTES.map((m, idx) => (
          <motion.span
            key={idx}
            className="absolute rounded-full"
            style={{
              left: m.x,
              top: m.y,
              width: m.size,
              height: m.size,
              background: idx % 2 === 0 ? "var(--dev-top)" : "var(--dev-mid)",
            }}
            animate={
              reduced
                ? { opacity: 0.25 }
                : {
                    y: [0, -14, 0],
                    opacity: [0.22, 0.72, 0.22],
                  }
            }
            transition={{
              duration: m.dur,
              delay: m.delay,
              repeat: Infinity,
              ease: "easeInOut",
            }}
          />
        ))}
      </motion.div>

      {/* ─── LAYER 3 (NEAR): Corner Cobwebs & Hanging Spiders ─── */}
      <motion.div
        style={reduced ? undefined : { x: nearX, y: nearY }}
        className="absolute -inset-6"
      >
        <CornerWeb className="left-4 top-14 h-36 w-36 sm:left-6 sm:top-16 sm:h-56 sm:w-56 md:h-64 md:w-64" />
        <CornerWeb className="right-4 top-14 h-40 w-40 -scale-x-100 sm:right-6 sm:top-16 sm:h-64 sm:w-64 md:h-72 md:w-72" />
        <CornerWeb className="bottom-4 right-4 h-32 w-32 -scale-x-100 -scale-y-100 opacity-75 sm:bottom-6 sm:right-6 sm:h-56 sm:w-56" />
        <CornerWeb className="bottom-4 left-4 h-28 w-28 -scale-y-100 opacity-60 sm:bottom-6 sm:left-6 sm:h-48 sm:w-48" />
        <CornerWeb className="left-4 top-1/2 h-24 w-24 -translate-y-1/2 opacity-40 sm:hidden" />

        <HangingSpider
          xClass="left-7 sm:left-[10%]"
          threadClass="h-14 sm:h-28"
          bobPx={10}
          size={22}
          duration={6.5}
          delay={0.3}
          reduced={reduced}
        />
        <HangingSpider
          xClass="right-8 sm:right-[12%]"
          threadClass="h-20 sm:h-36"
          bobPx={14}
          size={26}
          duration={7.8}
          delay={1.1}
          reduced={reduced}
        />
        <HangingSpider
          xClass="hidden sm:flex left-[23%]"
          threadClass="h-20"
          bobPx={9}
          size={18}
          duration={6.2}
          delay={1.6}
          reduced={reduced}
        />
        <HangingSpider
          xClass="hidden md:flex right-[24%]"
          threadClass="h-24"
          bobPx={10}
          size={20}
          duration={5.6}
          delay={2.0}
          reduced={reduced}
        />
        <HangingSpider
          xClass="right-6 !top-[48%] flex sm:right-8 md:hidden"
          threadClass="h-12"
          bobPx={8}
          size={18}
          duration={5.8}
          delay={0.8}
          reduced={reduced}
        />
      </motion.div>

      {/* Soft dark vignette around viewport edges */}
      <div
        className="absolute inset-0"
        style={{
          background:
            "radial-gradient(circle at 50% 42%, transparent 45%, rgba(3,4,8,0.68) 100%)",
        }}
      />
    </div>
  );
}

/** Distant moonlit Hogwarts castle spires anchored cleanly along the bottom edge. */
function CastleSilhouette() {
  return (
    <svg
      viewBox="0 0 1100 180"
      preserveAspectRatio="xMidYMax slice"
      className="absolute inset-x-0 bottom-0 h-36 w-full opacity-55 sm:h-48"
      fill="none"
    >
      <path
        d="M0 180 V156 L55 150 L92 162 L145 144 L182 146 L195 96 L204 64 L213 96 L224 134 L256 124 L262 72 L268 42 L274 72 L282 126 L312 132 L334 86 L342 58 L350 86 L365 130 L388 122 L396 92 L404 122 L426 138 L446 106 L454 68 L462 106 L486 134 L504 110 L512 80 L520 110 L548 142 L610 148 L636 104 L644 74 L652 104 L682 132 L695 78 L702 48 L709 78 L724 132 L752 114 L760 88 L768 114 L806 140 L834 102 L842 66 L850 102 L884 142 L945 152 L1015 144 L1065 156 L1100 148 V180 Z"
        fill="#080b14"
        stroke="rgba(148, 163, 184, 0.14)"
        strokeWidth="1"
      />
      {CASTLE_WINDOWS.map((w, i) => (
        <rect
          key={i}
          x={w.x}
          y={w.y}
          width="3"
          height="5"
          rx="1"
          fill="var(--dev-top)"
          opacity="0.45"
        />
      ))}
    </svg>
  );
}

/** Gliding owl carrying a sealed letter across the upper night sky. */
function FlyingOwl({ reduced }: { reduced: boolean }) {
  return (
    <motion.div
      className="absolute left-[-12%] top-[16%] sm:top-[18%]"
      animate={
        reduced
          ? { x: "32vw", y: 0, opacity: 0.35 }
          : {
              x: ["-10vw", "112vw"],
              y: [0, -24, 12, -18, 4],
              opacity: [0, 0.55, 0.6, 0.55, 0],
            }
      }
      transition={{
        duration: 24,
        repeat: Infinity,
        ease: "linear",
      }}
    >
      <motion.svg
        viewBox="0 0 96 60"
        className="h-10 w-16 sm:h-12 sm:w-20"
        fill="none"
        animate={reduced ? undefined : { scaleY: [1, 0.84, 1] }}
        transition={{ duration: 0.7, repeat: Infinity, ease: "easeInOut" }}
      >
        {/* wings */}
        <path
          d="M46 27 C34 10, 14 7, 4 14 C14 23, 28 29, 44 31 Z"
          fill="rgba(226, 232, 240, 0.38)"
        />
        <path
          d="M50 27 C62 10, 82 7, 92 14 C82 23, 68 29, 52 31 Z"
          fill="rgba(226, 232, 240, 0.38)"
        />
        {/* owl body & tail */}
        <ellipse
          cx="48"
          cy="31"
          rx="5.5"
          ry="10"
          fill="rgba(241, 245, 249, 0.55)"
        />
        <path d="M44 40 L48 48 L52 40 Z" fill="rgba(203, 213, 225, 0.4)" />
        {/* tiny wax-sealed letter */}
        <rect
          x="42"
          y="42"
          width="12"
          height="8"
          rx="1"
          fill="#e2d4b7"
          opacity="0.7"
        />
        <circle cx="48" cy="46" r="1.4" fill="var(--dev-top)" />
      </motion.svg>
    </motion.div>
  );
}

/** Tattered cloaked Dementor silhouette drifting silently in the mist. */
function DementorSilhouette({
  className,
  driftY,
  dur,
  delay,
  reduced,
}: {
  className: string;
  driftY: number;
  dur: number;
  delay: number;
  reduced: boolean;
}) {
  return (
    <motion.svg
      viewBox="0 0 120 160"
      fill="none"
      className={`absolute ${className}`}
      animate={
        reduced
          ? undefined
          : {
              y: [0, -driftY, 0],
              x: [0, 8, -4, 0],
              rotate: [-1.8, 1.8, -1.8],
            }
      }
      transition={{
        duration: dur,
        delay,
        repeat: Infinity,
        ease: "easeInOut",
      }}
    >
      {/* tattered hooded cloak */}
      <path
        d="M58 14 C46 14, 38 26, 37 42 C33 62, 24 88, 16 118 L28 112 L34 138 L46 122 L54 150 L64 126 L76 146 L84 120 L98 128 C90 94, 82 64, 79 42 C78 26, 70 14, 58 14 Z"
        fill="#0b0f1b"
        stroke="color-mix(in srgb, var(--dev-mid) 36%, rgba(148,163,184,0.22))"
        strokeWidth="1.2"
      />
      {/* hollow cowl shadow */}
      <ellipse cx="58" cy="31" rx="7" ry="9" fill="#030408" />
      {/* outstretched spectral wisps / hands */}
      <path
        d="M39 54 C24 62, 16 68, 9 72 M78 56 C92 64, 100 68, 108 70"
        stroke="rgba(203, 213, 225, 0.25)"
        strokeWidth="1.5"
        strokeLinecap="round"
      />
    </motion.svg>
  );
}

/** Tiny Golden Snitch fluttering near the top-left sky. */
function FloatingSnitch({ reduced }: { reduced: boolean }) {
  return (
    <motion.div
      className="absolute left-[18%] top-[24%] hidden sm:block"
      animate={
        reduced
          ? undefined
          : {
              x: [0, 18, -10, 12, 0],
              y: [0, -12, 6, -8, 0],
            }
      }
      transition={{ duration: 8.5, repeat: Infinity, ease: "easeInOut" }}
    >
      <motion.svg
        viewBox="0 0 64 32"
        className="h-5 w-10 opacity-55"
        fill="none"
        animate={reduced ? undefined : { scaleY: [1, 0.72, 1] }}
        transition={{ duration: 0.32, repeat: Infinity, ease: "easeInOut" }}
      >
        <path
          d="M27 16 C18 6, 8 4, 2 7 C6 14, 16 18, 27 18 Z"
          fill="rgba(255, 228, 158, 0.65)"
        />
        <path
          d="M37 16 C46 6, 56 4, 62 7 C58 14, 48 18, 37 18 Z"
          fill="rgba(255, 228, 158, 0.65)"
        />
        <circle cx="32" cy="17" r="5" fill="#e6b85c" />
      </motion.svg>
    </motion.div>
  );
}

/** Crisp vector cobweb anchored to top-left (flipped with scale utilities for other corners). */
function CornerWeb({ className }: { className: string }) {
  const spokes = [
    [0, 0, 200, 18],
    [0, 0, 185, 76],
    [0, 0, 148, 138],
    [0, 0, 88, 182],
    [0, 0, 24, 200],
  ];
  const rings = [0.22, 0.42, 0.63, 0.85];

  return (
    <svg viewBox="0 0 210 210" fill="none" className={`absolute ${className}`}>
      {spokes.map(([x1, y1, x2, y2], i) => (
        <line
          key={i}
          x1={x1}
          y1={y1}
          x2={x2}
          y2={y2}
          stroke="rgba(226, 232, 240, 0.2)"
          strokeWidth="1"
        />
      ))}
      {rings.map((r, ri) => {
        const pts = spokes.map(([, , x, y]) => [x * r, y * r]);
        const d = pts
          .map(([x, y], i) => {
            if (i === 0) return `M ${x.toFixed(1)} ${y.toFixed(1)}`;
            const [px, py] = pts[i - 1];
            const cx = (px + x) * 0.43;
            const cy = (py + y) * 0.43;
            return `Q ${cx.toFixed(1)} ${cy.toFixed(1)} ${x.toFixed(1)} ${y.toFixed(1)}`;
          })
          .join(" ");
        return (
          <path
            key={ri}
            d={d}
            stroke={
              ri === rings.length - 1
                ? "color-mix(in srgb, var(--dev-top) 28%, rgba(226,232,240,0.16))"
                : "rgba(226, 232, 240, 0.16)"
            }
            strokeWidth="0.95"
          />
        );
      })}
      <circle cx="93" cy="87" r="1.6" fill="var(--dev-top)" opacity="0.55" />
      <circle cx="157" cy="64" r="1.4" fill="rgba(255,255,255,0.45)" />
    </svg>
  );
}

/** Suspended spider on a vertical silk thread that gently lowers & sways. */
function HangingSpider({
  xClass,
  threadClass,
  bobPx,
  size,
  duration,
  delay,
  reduced,
}: {
  xClass: string;
  threadClass: string;
  bobPx: number;
  size: number;
  duration: number;
  delay: number;
  reduced: boolean;
}) {
  return (
    <motion.div
      className={`absolute top-14 flex flex-col items-center sm:top-16 ${xClass}`}
      style={{ transformOrigin: "top center" }}
      animate={
        reduced
          ? undefined
          : {
              y: [0, bobPx, 0],
              rotate: [-2.2, 2.2, -2.2],
            }
      }
      transition={{
        duration,
        delay,
        repeat: Infinity,
        ease: "easeInOut",
      }}
    >
      <div
        className={`w-px ${threadClass}`}
        style={{
          background:
            "linear-gradient(to bottom, transparent, rgba(226,232,240,0.32) 45%, rgba(226,232,240,0.52))",
        }}
      />
      <svg
        width={size}
        height={size}
        viewBox="0 0 40 40"
        fill="none"
        className="-mt-1"
      >
        <path
          d="M16 18 L8 11 L4 15 M15 21 L6 20 L3 26 M16 24 L8 28 L6 35 M18 26 L13 33 L12 38"
          stroke="rgba(203, 213, 225, 0.58)"
          strokeWidth="1.4"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
        <path
          d="M24 18 L32 11 L36 15 M25 21 L34 20 L37 26 M24 24 L32 28 L34 35 M22 26 L27 33 L28 38"
          stroke="rgba(203, 213, 225, 0.58)"
          strokeWidth="1.4"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
        <ellipse
          cx="20"
          cy="15"
          rx="6.2"
          ry="7.5"
          fill="#0b0e17"
          stroke="rgba(226,232,240,0.5)"
          strokeWidth="1.1"
        />
        <circle
          cx="20"
          cy="25.5"
          r="3.8"
          fill="#0b0e17"
          stroke="rgba(226,232,240,0.5)"
          strokeWidth="1.1"
        />
        <path
          d="M17.5 14.5 L20 11.5 L22.5 14.5 M18.5 17.5 H21.5"
          stroke="var(--dev-top)"
          strokeWidth="1"
          strokeLinecap="round"
          opacity="0.75"
        />
        <circle cx="18.6" cy="27.2" r="0.95" fill="var(--dev-top)" />
        <circle cx="21.4" cy="27.2" r="0.95" fill="var(--dev-top)" />
      </svg>
    </motion.div>
  );
}
