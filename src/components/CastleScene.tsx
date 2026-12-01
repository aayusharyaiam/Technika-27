"use client";

/**
 * Hero scenery – pure SVG / CSS silhouettes, built once from code (no images, no canvas).
 * Windows, moon halo and rune rings take their colour from the house theme (--brand / --fg-brand).
 * Every piece is `absolute`; position and size them from the parent via `className`.
 */

import type { CSSProperties } from "react";
import { mulberry32 } from "./home-motion";

/* ───────────────────────── moon ───────────────────────── */

/** Zero-size anchor: place it where the moon's CENTRE should be. */
export function Moon() {
  const vars = {
    "--moon": "clamp(52px, 7vw, 104px)",
    "--halo":
      "color-mix(in oklab, color-mix(in oklab, var(--brand, #c9a24a) 22%, #cfd9ff) 34%, transparent)",
  } as CSSProperties;
  return (
    <div aria-hidden="true" className="relative h-0 w-0" style={vars}>
      <div
        className="absolute rounded-full"
        style={{
          width: "calc(var(--moon) * 7)",
          height: "calc(var(--moon) * 7)",
          left: "calc(var(--moon) * -3.5)",
          top: "calc(var(--moon) * -3.5)",
          background:
            "radial-gradient(circle, var(--halo) 0%, color-mix(in oklab, var(--halo) 35%, transparent) 30%, transparent 62%)",
        }}
      />
      <div
        className="absolute rounded-full"
        style={{
          width: "var(--moon)",
          height: "var(--moon)",
          left: "calc(var(--moon) * -0.5)",
          top: "calc(var(--moon) * -0.5)",
          boxShadow: "0 0 40px 6px rgba(220,230,255,.25)",
          background: [
            "radial-gradient(circle at 62% 38%, rgba(110,112,128,.28) 0 9%, transparent 10%)",
            "radial-gradient(circle at 34% 62%, rgba(110,112,128,.22) 0 12%, transparent 13%)",
            "radial-gradient(circle at 70% 70%, rgba(110,112,128,.2) 0 6%, transparent 7%)",
            "radial-gradient(circle at 36% 32%, #fffdf2 0%, #ece7d4 45%, #bdb9b0 100%)",
          ].join(","),
        }}
      />
    </div>
  );
}

/* ───────────────────────── mountains ───────────────────────── */

const RIDGE =
  "M0 400L0 250L80 210L150 240L240 170L330 230L420 190L520 250L640 200L760 262L880 215L990 270L1100 190L1210 245L1310 180L1420 240L1510 205L1600 235L1600 400Z";

export function Ridge({ className = "" }: { className?: string }) {
  return (
    <svg
      aria-hidden="true"
      viewBox="0 0 1600 400"
      preserveAspectRatio="xMidYMax slice"
      className={className}
    >
      <defs>
        <linearGradient id="hx-ridge" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#10162c" />
          <stop offset="1" stopColor="#070a16" />
        </linearGradient>
      </defs>
      <path d={RIDGE} fill="url(#hx-ridge)" />
    </svg>
  );
}

/* ───────────────────────── castle ───────────────────────── */

interface Tower {
  x: number;
  w: number;
  top: number;
  roof: number;
}

const BASE = 480;
const TOWERS: Tower[] = [
  { x: 470, w: 50, top: 330, roof: 78 },
  { x: 556, w: 44, top: 300, roof: 86 },
  { x: 640, w: 52, top: 250, roof: 104 },
  { x: 760, w: 170, top: 300, roof: 108 }, // keep
  { x: 940, w: 38, top: 332, roof: 70 },
  { x: 1000, w: 46, top: 190, roof: 104 }, // astronomy tower
  { x: 1082, w: 60, top: 280, roof: 102 },
  { x: 1182, w: 46, top: 352, roof: 72 },
];

interface Win {
  x: number;
  y: number;
  w: number;
  h: number;
  flicker: boolean;
  delay: number;
}

const WINDOWS: Win[] = (() => {
  const r = mulberry32(11);
  const out: Win[] = [];
  const push = (x: number, y: number, w: number, h: number) => {
    if (r() > 0.62) return; // not every window is lit
    out.push({ x, y, w, h, flicker: r() > 0.66, delay: -r() * 6 });
  };
  for (const t of TOWERS) {
    for (let y = t.top + 30; y < BASE - 30; y += 40) {
      if (t.w > 100) {
        push(t.x + 28, y, 6, 11);
        push(t.x + t.w / 2 - 3, y, 6, 11);
        push(t.x + t.w - 34, y, 6, 11);
      } else {
        push(t.x + t.w / 2 - 3, y, 6, 11);
      }
    }
  }
  for (let x = 582; x < 830; x += 42) push(x, 412, 8, 24); // Great Hall
  return out;
})();

const WINDOW_FILL =
  "color-mix(in oklab, var(--fg-brand, #ffd98a) 32%, #ffd98a)";

export function Castle({ className = "" }: { className?: string }) {
  return (
    <svg
      aria-hidden="true"
      viewBox="0 0 1600 600"
      preserveAspectRatio="xMidYMax slice"
      className={className}
    >
      <defs>
        <linearGradient id="hx-castle" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#0d1328" />
          <stop offset="1" stopColor="#04060d" />
        </linearGradient>
        <radialGradient id="hx-wglow">
          <stop offset="0" stopColor="#ffc86e" stopOpacity="0.4" />
          <stop offset="1" stopColor="#ffc86e" stopOpacity="0" />
        </radialGradient>
      </defs>

      <g fill="url(#hx-castle)">
        {/* rock the castle stands on */}
        <path d="M350 600L410 548L452 492L470 478L1230 478L1260 500L1300 548L1360 600Z" />
        {/* viaduct */}
        <rect x="20" y="440" width="452" height="10" />
        {Array.from({ length: 6 }, (_, i) => (
          <rect key={i} x={64 + i * 76} y="450" width="16" height="150" />
        ))}
        {/* curtain wall, hall and keep */}
        <rect x="470" y="432" width="760" height={BASE - 432} />
        <rect x="560" y="385" width="290" height={BASE - 385} />
        <polygon points="550,385 705,335 860,385" />
        {TOWERS.map((t) => (
          <g key={t.x}>
            <rect x={t.x} y={t.top} width={t.w} height={BASE - t.top} />
            <polygon
              points={`${t.x - 8},${t.top} ${t.x + t.w + 8},${t.top} ${t.x + t.w / 2},${t.top - t.roof}`}
            />
          </g>
        ))}
      </g>

      {/* battlements */}
      <g stroke="#070a14" strokeWidth="12" strokeDasharray="11 9" fill="none">
        <line x1="470" y1="426" x2="1230" y2="426" />
        <line x1="20" y1="436" x2="472" y2="436" />
      </g>

      {/* lit windows */}
      {WINDOWS.map((w, i) => (
        <g key={i}>
          <circle
            cx={w.x + w.w / 2}
            cy={w.y + w.h / 2}
            r="12"
            fill="url(#hx-wglow)"
          />
          <rect
            x={w.x}
            y={w.y}
            width={w.w}
            height={w.h}
            rx={w.w / 2}
            className={w.flicker ? "hx-win" : undefined}
            style={{
              fill: WINDOW_FILL,
              animationDelay: w.flicker ? `${w.delay.toFixed(1)}s` : undefined,
            }}
          />
        </g>
      ))}
    </svg>
  );
}

/* ───────────────────────── pine treeline ───────────────────────── */

const PINES = (() => {
  const r = mulberry32(5);
  let d = "";
  for (let x = -20; x < 1640; x += 30 + r() * 14) {
    const h = 90 + r() * 120;
    const w = 20 + r() * 16;
    const base = 252;
    for (let t = 0; t < 4; t++) {
      const top = base - h + t * h * 0.2;
      const bot = top + h * 0.38;
      const hw = w * (0.5 + t * 0.26);
      d += `M${(x - hw).toFixed(1)} ${bot.toFixed(1)}L${x.toFixed(1)} ${top.toFixed(1)}L${(x + hw).toFixed(1)} ${bot.toFixed(1)}Z`;
    }
  }
  return `${d}M0 260H1600V236H0Z`;
})();

export function Pines({ className = "" }: { className?: string }) {
  return (
    <svg
      aria-hidden="true"
      viewBox="0 0 1600 260"
      preserveAspectRatio="xMidYMax slice"
      className={className}
    >
      <path d={PINES} fill="#03040a" />
    </svg>
  );
}

/* ───────────────────────── rune ring ───────────────────────── */

const STROKE: CSSProperties = { stroke: "var(--fg-brand, #e5c36a)" };
const RUNES = Array.from({ length: 12 }, (_, i) => {
  const a = (i / 12) * Math.PI * 2;
  return {
    x: (100 + 83 * Math.cos(a)).toFixed(2),
    y: (100 + 83 * Math.sin(a)).toFixed(2),
  };
});

/** Thin magical circle: rings, a dotted band and twelve little stars. Colour = house colour. */
export function RuneRing({ className = "" }: { className?: string }) {
  return (
    <svg
      viewBox="0 0 200 200"
      aria-hidden="true"
      className={className}
      fill="none"
    >
      <circle cx="100" cy="100" r="98" style={STROKE} strokeWidth="0.5" />
      <circle
        cx="100"
        cy="100"
        r="90"
        style={STROKE}
        strokeWidth="0.9"
        strokeDasharray="0.6 4.2"
        strokeLinecap="round"
      />
      <circle cx="100" cy="100" r="76" style={STROKE} strokeWidth="0.4" />
      {RUNES.map((p, i) => (
        <path
          key={i}
          transform={`translate(${p.x} ${p.y})`}
          d="M0 -3L.8 -.8L3 0L.8 .8L0 3L-.8 .8L-3 0L-.8 -.8Z"
          style={{ fill: "var(--fg-brand, #e5c36a)" }}
          stroke="none"
        />
      ))}
    </svg>
  );
}
