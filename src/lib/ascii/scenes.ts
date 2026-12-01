/**
 * Procedural Harry Potter scenes.
 *
 * Each scene is a stack of depth layers painted ONCE (with the normal 2D canvas API, in CSS px,
 * as luminance + coverage) plus a few animated "emitters" (candles, wisps, snitch, steam…).
 * The engine samples those layers with parallax and turns them into ASCII – so there are no
 * images to download and nothing to decode while scrolling.
 *
 * Painting convention: R channel = brightness (0‒1), alpha = coverage. Colour comes from the
 * layer's hue slot, never from the painter.
 */

import {
  clamp,
  makeNoise,
  mulberry32,
  type BuiltLayer,
  type BuiltScene,
  type Emitter,
  type FogSpec,
  type Grid,
  type HueSlot,
  type LayerSpec,
  type PostSpec,
  type SceneDef,
  type World,
} from "./types";

type G = CanvasRenderingContext2D;
type Stop = [number, number, number?];

/* ───────────────────────── painting helpers ───────────────────────── */

const lum = (l: number, a = 1) =>
  `rgba(${Math.round(clamp(l) * 255)},0,0,${a})`;

function lin(
  g: G,
  x0: number,
  y0: number,
  x1: number,
  y1: number,
  stops: Stop[],
) {
  const gr = g.createLinearGradient(x0, y0, x1, y1);
  for (const [o, l, a = 1] of stops) gr.addColorStop(o, lum(l, a));
  return gr;
}

function rad(
  g: G,
  x: number,
  y: number,
  r0: number,
  r1: number,
  stops: Stop[],
) {
  const gr = g.createRadialGradient(x, y, r0, x, y, r1);
  for (const [o, l, a = 1] of stops) gr.addColorStop(o, lum(l, a));
  return gr;
}

function poly(g: G, pts: number[][], fill?: string | CanvasGradient) {
  if (fill) g.fillStyle = fill;
  g.beginPath();
  g.moveTo(pts[0][0], pts[0][1]);
  for (let i = 1; i < pts.length; i++) g.lineTo(pts[i][0], pts[i][1]);
  g.closePath();
  g.fill();
}

function disc(
  g: G,
  x: number,
  y: number,
  r: number,
  fill?: string | CanvasGradient,
) {
  if (fill) g.fillStyle = fill;
  g.beginPath();
  g.arc(x, y, r, 0, Math.PI * 2);
  g.fill();
}

/** Jagged mountain / treeline silhouette filled to the bottom. */
function ridge(
  g: G,
  w: World,
  baseY: number,
  amp: number,
  scale: number,
  seed: number,
  fill: string | CanvasGradient,
  octaves = 4,
) {
  const nz = makeNoise(seed);
  g.fillStyle = fill;
  g.beginPath();
  g.moveTo(-2, w.H + 2);
  const step = Math.max(2, w.cw * 0.5);
  for (let x = -2; x <= w.W + step; x += step) {
    const y = baseY + (nz.fbm(x / scale, seed * 0.37, octaves) - 0.5) * 2 * amp;
    g.lineTo(x, y);
  }
  g.lineTo(w.W + 2, w.H + 2);
  g.closePath();
  g.fill();
}

function pine(
  g: G,
  x: number,
  baseY: number,
  h: number,
  wid: number,
  tiers = 6,
) {
  const th = h / tiers;
  const edge = (i: number) => ({
    y: baseY - h + th * (i + 1.15),
    hw: wid * 0.5 * (0.26 + (0.74 * (i + 1)) / tiers),
  });
  g.beginPath();
  g.moveTo(x, baseY - h);
  for (let i = 0; i < tiers; i++) {
    const e = edge(i);
    g.lineTo(x - e.hw * 0.46, e.y - th * 0.6);
    g.lineTo(x - e.hw, e.y);
  }
  g.lineTo(x - wid * 0.07, baseY);
  g.lineTo(x + wid * 0.07, baseY);
  for (let i = tiers - 1; i >= 0; i--) {
    const e = edge(i);
    g.lineTo(x + e.hw, e.y);
    g.lineTo(x + e.hw * 0.46, e.y - th * 0.6);
  }
  g.closePath();
  g.fill();
}

/** Wobbly tapering trunk with root flare. */
function trunk(
  g: G,
  x: number,
  baseY: number,
  topY: number,
  wBase: number,
  wTop: number,
  seed: number,
  lean = 0,
) {
  const nz = makeNoise(seed);
  const n = 16;
  const left: number[][] = [];
  const right: number[][] = [];
  for (let i = 0; i <= n; i++) {
    const f = i / n;
    const y = baseY + (topY - baseY) * f;
    const wid =
      wBase +
      (wTop - wBase) * Math.pow(f, 0.8) +
      (nz.n2(f * 6, 1) - 0.5) * wBase * 0.18;
    const cx = x + lean * f * f + (nz.n2(f * 3, 9) - 0.5) * wBase * 0.3;
    left.push([cx - wid / 2, y]);
    right.push([cx + wid / 2, y]);
  }
  const rootL = [x - wBase * 0.95, baseY + wBase * 0.15];
  const rootR = [x + wBase * 0.95, baseY + wBase * 0.15];
  poly(g, [rootL, ...left, ...right.reverse(), rootR]);
}

function branch(
  g: G,
  x0: number,
  y0: number,
  x1: number,
  y1: number,
  w0: number,
  bend: number,
) {
  g.beginPath();
  g.moveTo(x0, y0);
  g.quadraticCurveTo(
    (x0 + x1) / 2 + bend,
    (y0 + y1) / 2 - Math.abs(bend) * 0.3,
    x1,
    y1,
  );
  g.lineWidth = w0;
  g.lineCap = "round";
  g.stroke();
}

/** Leafy mossy clump – lots of overlapping discs with varied brightness. */
function foliage(
  g: G,
  w: World,
  x: number,
  y: number,
  rx: number,
  ry: number,
  n: number,
  lo: number,
  hi: number,
) {
  for (let i = 0; i < n; i++) {
    const a = w.rnd() * Math.PI * 2;
    const d = Math.sqrt(w.rnd());
    const px = x + Math.cos(a) * rx * d;
    const py = y + Math.sin(a) * ry * d;
    const r = (0.18 + w.rnd() * 0.3) * Math.min(rx, ry * 1.6);
    disc(g, px, py, r, lum(lo + (hi - lo) * Math.pow(w.rnd(), 1.6)));
  }
}

/* ───────────────────────── emitter helpers ───────────────────────── */

function twinkleStars(
  w: World,
  n: number,
  yMin: number,
  yMax: number,
  hue: HueSlot,
  depth = 0.02,
): Emitter[] {
  const out: Emitter[] = [];
  for (let i = 0; i < n; i++) {
    const base = 0.45 + w.rnd() * 0.5;
    const sp = 0.6 + w.rnd() * 2.2;
    const ph = w.rnd() * 6.28;
    out.push({
      x: w.vx + w.rnd() * w.vw * 1.08 - w.vw * 0.04,
      y: yMin + w.rnd() * (yMax - yMin),
      depth,
      hue,
      r: 0.9 + w.rnd() * 0.5,
      lum: base,
      glow: 0,
      tick(e, t) {
        e.lum = base * (0.45 + 0.55 * (0.5 + 0.5 * Math.sin(t * sp + ph)));
      },
    });
  }
  return out;
}

function windowLight(
  x: number,
  y: number,
  depth: number,
  hue: HueSlot,
  r: number,
  glow = 0,
): Emitter {
  const ph = Math.random() * 6.28;
  const sp = 0.4 + Math.random() * 1.6;
  const base = 0.62 + Math.random() * 0.38;
  return {
    x,
    y,
    depth,
    hue,
    r,
    lum: base,
    glow,
    tick(e, t) {
      e.lum =
        base *
        (0.82 +
          0.18 * Math.sin(t * sp + ph) +
          0.06 * Math.sin(t * sp * 3.7 + ph * 2));
    },
  };
}

/* ───────────────────────── Hogwarts castle (shared) ───────────────────────── */

// x centre, width, wall height, roof height (castle units: width ≈ 100, y up is negative)
const TOWERS: number[][] = [
  [6, 5.5, 20, 10],
  [16, 7, 30, 14],
  [25, 5, 19, 9],
  [35, 7.5, 38, 15],
  [46, 11, 27, 12],
  [56.5, 6, 23, 11],
  [66, 6.5, 42, 15],
  [75, 5, 54, 19],
  [85, 8, 33, 14],
  [95, 5.5, 21, 9],
];

function tower(g: G, x: number, wd: number, h: number, roof: number) {
  const ledge = Math.max(0.9, wd * 0.14);
  g.fillRect(x - wd / 2, -h, wd, h + 6);
  g.fillRect(x - wd / 2 - ledge, -h - 1.3, wd + ledge * 2, 1.7);
  g.beginPath();
  g.moveTo(x - wd / 2 - ledge * 0.9, -h - 1.2);
  g.quadraticCurveTo(x - wd * 0.2, -h - roof * 0.52, x, -h - roof);
  g.quadraticCurveTo(
    x + wd * 0.2,
    -h - roof * 0.52,
    x + wd / 2 + ledge * 0.9,
    -h - 1.2,
  );
  g.closePath();
  g.fill();
  // spire
  g.fillRect(x - 0.18, -h - roof - 3.2, 0.36, 3.4);
}

/** Draws the silhouette in local units (origin = base centre-left, 100 wide). */
function castleShape(g: G, fill: string | CanvasGradient) {
  g.fillStyle = fill;
  g.fillRect(-3, -9.5, 107, 14); // curtain wall
  g.fillRect(30, -15.5, 40, 18); // great hall
  poly(g, [
    [28.5, -15.5],
    [50, -24],
    [71.5, -15.5],
  ]);
  for (const t of TOWERS) tower(g, t[0], t[1], t[2], t[3]);
  // buttresses
  for (let x = 32; x <= 68; x += 6) g.fillRect(x - 0.6, -17.5, 1.2, 4);
  // covered bridge + stone arches on the left
  g.fillRect(-38, -8.2, 38, 2);
  g.fillRect(-38, -11.4, 38, 1.1);
  for (let x = -37; x < 0; x += 4.2) g.fillRect(x, -11.4, 0.7, 3.4);
  poly(g, [
    [-38, -11.4],
    [-34, -14.6],
    [-4, -14.6],
    [0, -11.4],
  ]);
  for (let k = 0; k < 5; k++) {
    const ax = -33 + k * 7.6;
    g.fillRect(ax - 1, -6.4, 2, 12);
    g.beginPath();
    g.arc(ax + 3.8, -6.4, 3.8, Math.PI, 0);
    g.lineTo(ax + 7.6 - 1, -6.4);
    g.lineTo(ax + 1, -6.4);
    g.fill();
  }
}

function cliffShape(
  g: G,
  w: World,
  sc: number,
  fill: string | CanvasGradient,
  seed: number,
) {
  const nz = makeNoise(seed);
  g.fillStyle = fill;
  g.beginPath();
  g.moveTo(-60 * sc, 90 * sc);
  const pts: number[][] = [];
  for (let i = 0; i <= 40; i++) {
    const f = i / 40;
    const lx = -52 + f * 210;
    // outcrop under the castle, ragged falloff on both sides
    const edge = Math.min(f / 0.28, (1 - f) / 0.2, 1);
    const ly = 5 + (1 - clamp(edge)) * 30 + (nz.fbm(f * 9, 2, 3) - 0.5) * 14;
    pts.push([lx * sc, ly * sc]);
  }
  for (const p of pts) g.lineTo(p[0], p[1]);
  g.lineTo(160 * sc, 90 * sc);
  g.closePath();
  g.fill();
}

/* ───────────────────────── scene 0 – Hogwarts at night ───────────────────────── */

function castleScene(w: World) {
  const moonX = w.portrait ? w.vx + w.vw * 0.74 : w.vx + w.vw * 0.2;
  const moonY = w.vy + w.vh * (w.portrait ? 0.17 : 0.24);
  const moonR = Math.min(w.vw * 0.08, w.vh * 0.1) * (w.portrait ? 1.1 : 1);
  const sc = w.portrait
    ? (w.vw * 1.0) / 100
    : Math.min((w.vw * 0.56) / 100, (w.vh * 0.6) / 70);
  const cx = w.vx + w.vw * (w.portrait ? 0.5 : 0.6);
  const baseY = w.vy + w.vh * (w.portrait ? 0.55 : 0.68);
  const ox = cx - 50 * sc;
  const waterY = baseY + 17 * sc;
  const horizon = baseY - 4 * sc;

  const layers: LayerSpec[] = [
    // sky + moon glow
    {
      depth: 0,
      hue: 1,
      post: { grain: 0.5, grainScale: 0.22 },
      draw(g) {
        g.fillStyle = lin(g, 0, 0, 0, horizon + 6 * sc, [
          [0, 0.06],
          [0.6, 0.11],
          [1, 0.2],
        ]);
        g.fillRect(0, 0, w.W, w.H);
        g.fillStyle = rad(g, moonX, moonY, 0, moonR * 8, [
          [0, 0.55],
          [0.22, 0.32],
          [1, 0, 0],
        ]);
        g.fillRect(0, 0, w.W, w.H);
      },
    },
    // moon disc
    {
      depth: 0.03,
      hue: 3,
      post: { grain: 0.3, grainScale: 0.6 },
      draw(g) {
        disc(g, moonX, moonY, moonR, lum(0.95));
        for (let i = 0; i < 7; i++) {
          disc(
            g,
            moonX + (w.rnd() - 0.5) * moonR * 1.3,
            moonY + (w.rnd() - 0.5) * moonR * 1.3,
            moonR * (0.1 + w.rnd() * 0.18),
            lum(0.62, 0.7),
          );
        }
      },
    },
    // static dim stars
    {
      depth: 0.02,
      hue: 3,
      draw(g) {
        for (let i = 0; i < 260; i++) {
          const y = w.rnd() * horizon * 0.95;
          g.fillStyle = lum(0.22 + w.rnd() * 0.35);
          g.fillRect(w.rnd() * w.W, y, w.cw * 0.7, w.ch * 0.6);
        }
      },
    },
    // drifting clouds
    {
      depth: 0.1,
      hue: 1,
      wrap: true,
      drift: 0.55,
      fog: {
        y: moonY / w.H + 0.02,
        h: 0.3,
        alpha: 0.62,
        lum: 0.3,
        sx: 2.3,
        sy: 6,
        seed: 11,
      },
    },
    // far mountains
    {
      depth: 0.22,
      hue: 1,
      post: { grain: 0.4, grainScale: 0.3, rim: { dx: -2, dy: -2, k: 0.35 } },
      draw(g) {
        ridge(
          g,
          w,
          horizon + 0.5 * sc,
          11 * sc,
          w.vw * 0.35,
          5,
          lin(g, 0, horizon - 14 * sc, 0, horizon + 18 * sc, [
            [0, 0.26],
            [1, 0.14],
          ]),
        );
      },
    },
    // cliff + castle
    {
      depth: 0.5,
      hue: 0,
      post: { grain: 0.7, grainScale: 0.55, rim: { dx: -2, dy: -2, k: 0.7 } },
      draw(g) {
        g.save();
        g.translate(ox, baseY);
        g.scale(sc, sc);
        castleShape(
          g,
          lin(g, 0, -72, 0, 6, [
            [0, 0.72],
            [0.55, 0.5],
            [1, 0.34],
          ]),
        );
        g.restore();
        g.save();
        g.translate(ox, baseY);
        cliffShape(
          g,
          w,
          sc,
          lin(g, 0, 0, 0, 40 * sc, [
            [0, 0.34],
            [1, 0.1],
          ]),
          21,
        );
        g.restore();
      },
    },
    // lake + reflection
    {
      depth: 0.55,
      hue: 1,
      post: { grain: 0.35, grainScale: 0.4 },
      draw(g) {
        g.save();
        g.beginPath();
        g.rect(0, waterY, w.W, w.H - waterY);
        g.clip();
        g.fillStyle = lin(g, 0, waterY, 0, w.H, [
          [0, 0.3],
          [0.25, 0.14],
          [1, 0.07],
        ]);
        g.fillRect(0, waterY, w.W, w.H - waterY);
        // mirrored castle
        g.save();
        g.translate(ox, waterY + (waterY - baseY) * 0.9);
        g.scale(sc, -sc * 0.9);
        g.globalAlpha = 0.5;
        castleShape(
          g,
          lin(g, 0, -72, 0, 6, [
            [0, 0.1],
            [1, 0.34],
          ]),
        );
        g.restore();
        // moon track
        for (let i = 0; i < 26; i++) {
          const f = i / 26;
          const y = waterY + 2 + f * (w.H - waterY) * 0.9;
          const len = w.cw * (3 + f * 12) * (0.5 + w.rnd());
          g.fillStyle = lum(0.7 * (1 - f * 0.6), 0.65);
          g.fillRect(
            moonX - len / 2 + (w.rnd() - 0.5) * w.cw * 3,
            y,
            len,
            w.ch * 0.45,
          );
        }
        // ripples carve the reflection
        g.globalCompositeOperation = "destination-out";
        for (let i = 0; i < 170; i++) {
          const y = waterY + w.rnd() * (w.H - waterY);
          g.fillStyle = "rgba(0,0,0,0.75)";
          g.fillRect(w.rnd() * w.W, y, w.cw * (4 + w.rnd() * 22), w.ch * 0.5);
        }
        g.restore();
      },
    },
    // low mist hugging the water
    {
      depth: 0.7,
      hue: 1,
      wrap: true,
      drift: -0.4,
      fog: {
        y: (waterY - w.ch * 2) / w.H,
        h: 0.14,
        alpha: 0.5,
        lum: 0.42,
        sx: 3,
        sy: 9,
        seed: 23,
      },
    },
    // dark foreground pines
    {
      depth: 1,
      hue: 0,
      post: { grain: 0.3, grainScale: 0.5, rim: { dx: -2, dy: -1, k: 0.5 } },
      draw(g) {
        g.fillStyle = lum(0.06);
        const U = w.U;
        const bY = w.vy + w.vh * 1.04;
        for (const [fx, h, ww] of [
          [-0.02, 46, 14],
          [0.05, 34, 11],
          [0.11, 52, 15],
          [0.19, 28, 9],
        ]) {
          pine(g, w.vx + w.vw * fx, bY, h * U, ww * U);
        }
        for (const [fx, h, ww] of [
          [1.02, 50, 15],
          [0.95, 34, 11],
          [0.89, 44, 14],
        ]) {
          pine(g, w.vx + w.vw * fx, bY, h * U, ww * U);
        }
      },
    },
  ];

  /* windows: deterministic local layout → world coords */
  const emitters: Emitter[] = [
    ...twinkleStars(w, 46, w.vy, horizon - 6 * sc, 3),
  ];
  const toWorld = (lx: number, ly: number) => [ox + lx * sc, baseY + ly * sc];
  const wr = mulberry32(99);
  for (const t of TOWERS) {
    const rowsN = Math.max(2, Math.round(t[2] / 11));
    for (let r = 1; r <= rowsN; r++) {
      const ly = -(t[2] * r) / (rowsN + 0.7);
      const cols = t[1] > 7 ? 2 : 1;
      for (let c = 0; c < cols; c++) {
        if (wr() > 0.66) continue;
        const lx = t[0] + (cols === 1 ? 0 : (c - 0.5) * t[1] * 0.45);
        const [x, y] = toWorld(lx, ly);
        emitters.push(windowLight(x, y, 0.5, 2, 0.9));
      }
    }
  }
  for (let lx = 32; lx <= 68; lx += 3.6) {
    if (wr() > 0.78) continue;
    const [x, y] = toWorld(lx, -8);
    emitters.push(windowLight(x, y, 0.5, 2, 1));
  }
  for (let lx = 4; lx < 100; lx += 5.5) {
    if (wr() > 0.4) continue;
    const [x, y] = toWorld(lx, -4);
    emitters.push(windowLight(x, y, 0.5, 2, 0.8));
  }
  // the topmost tower beacon
  {
    const [x, y] = toWorld(75, -58);
    emitters.push(windowLight(x, y, 0.5, 2, 1.1, 30 * (sc / 7)));
  }
  return { layers, emitters };
}

/* ───────────────────────── scene 1 – Forbidden Forest ───────────────────────── */

function forestScene(w: World) {
  const U = w.U;
  const hor = w.vy + w.vh * 0.5;
  const ground = w.vy + w.vh * 0.8;
  const hutX = w.vx + w.vw * (w.portrait ? 0.68 : 0.64);
  const hutY = w.vy + w.vh * 0.66;
  const emberX = w.vx + w.vw * (w.portrait ? 0.38 : 0.45);
  const emberY = w.vy + w.vh * 0.74;
  const moonX = w.vx + w.vw * 0.72;
  const moonY = w.vy + w.vh * 0.13;
  const r = mulberry32(5150);

  const layers: LayerSpec[] = [
    {
      depth: 0,
      hue: 1,
      post: { grain: 0.5, grainScale: 0.25 },
      draw(g) {
        g.fillStyle = lin(g, 0, 0, 0, hor + 4 * U, [
          [0, 0.05],
          [0.6, 0.14],
          [1, 0.44],
        ]);
        g.fillRect(0, 0, w.W, w.H);
        g.fillStyle = rad(g, moonX, moonY, 0, U * 22, [
          [0, 0.6],
          [0.3, 0.32],
          [1, 0, 0],
        ]);
        g.fillRect(0, 0, w.W, w.H);
      },
    },
    {
      depth: 0.12,
      hue: 0,
      post: { grain: 0.5, grainScale: 0.4, rim: { dx: 2, dy: -2, k: 0.3 } },
      draw(g) {
        g.fillStyle = lum(0.2);
        for (let x = -4 * U; x < w.W + 4 * U; x += (2.4 + r() * 2.2) * U) {
          pine(g, x, hor + 2 * U, (9 + r() * 8) * U, (4.5 + r() * 2.5) * U, 7);
        }
        g.fillRect(0, hor + 3 * U, w.W, w.H);
      },
    },
    {
      depth: 0.2,
      hue: 1,
      wrap: true,
      drift: 0.5,
      fog: {
        y: (hor + 1 * U) / w.H,
        h: 0.24,
        alpha: 0.5,
        lum: 0.5,
        sx: 3,
        sy: 8,
        seed: 31,
      },
    },
    // Hagrid's hut
    {
      depth: 0.3,
      hue: 0,
      post: { grain: 0.4, grainScale: 0.6, rim: { dx: -1, dy: -1, k: 0.5 } },
      draw(g) {
        g.fillStyle = lum(0.12);
        const hw = U * 9;
        g.fillRect(hutX - hw / 2, hutY - U * 5, hw, U * 8);
        poly(g, [
          [hutX - hw * 0.62, hutY - U * 5],
          [hutX, hutY - U * 12],
          [hutX + hw * 0.62, hutY - U * 5],
        ]);
        g.fillRect(hutX + hw * 0.22, hutY - U * 14, U * 1.4, U * 5);
      },
    },
    {
      depth: 0.36,
      hue: 0,
      post: { grain: 0.5, grainScale: 0.45, rim: { dx: 2, dy: -2, k: 0.5 } },
      draw(g) {
        g.fillStyle = lum(0.07);
        const xs: number[] = [];
        for (let x = -2 * U; x < w.W + 6 * U; x += (11 + r() * 8) * U)
          xs.push(x);
        for (const x of xs) {
          if (Math.abs(x - hutX) < U * 7) continue;
          pine(g, x, ground, (20 + r() * 12) * U, (8 + r() * 3) * U, 8);
        }
        g.fillStyle = lin(g, 0, ground - 6 * U, 0, w.H, [
          [0, 0.2],
          [1, 0.1],
        ]);
        g.fillRect(0, ground - 2 * U, w.W, w.H);
      },
    },
    {
      depth: 0.55,
      hue: 1,
      wrap: true,
      drift: -0.75,
      fog: {
        y: (ground + 2 * U) / w.H,
        h: 0.22,
        alpha: 0.45,
        lum: 0.5,
        sx: 3.4,
        sy: 8,
        seed: 41,
      },
    },
    // big mossy trees (the reference look)
    {
      depth: 0.78,
      hue: 0,
      post: { grain: 1.1, grainScale: 0.9, rim: { dx: -2, dy: -2, k: 0.5 } },
      draw(g) {
        const trees = w.portrait
          ? [
              [0.08, 0.2, 1],
              [0.94, 0.17, -1],
            ]
          : [
              [0.1, 0.13, 1],
              [0.9, 0.11, -1],
              [0.34, 0.06, 1],
            ];
        for (const [fx, fw, dir] of trees) {
          const x = w.vx + w.vw * fx;
          const tw = w.vw * fw;
          g.fillStyle = lin(g, x - tw, 0, x + tw, 0, [
            [0, 0.62],
            [1, 0.3],
          ]);
          trunk(
            g,
            x,
            w.vy + w.vh * 1.06,
            w.vy + w.vh * 0.16,
            tw * 1.1,
            tw * 0.55,
            100 + fx * 99,
            dir * tw * 0.3,
          );
          g.strokeStyle = lum(0.4);
          const topY = w.vy + w.vh * 0.16;
          branch(
            g,
            x,
            topY + w.vh * 0.2,
            x + dir * tw * 2.8,
            topY - w.vh * 0.02,
            tw * 0.28,
            dir * tw,
          );
          branch(
            g,
            x,
            topY + w.vh * 0.32,
            x + dir * tw * 2.2,
            topY + w.vh * 0.18,
            tw * 0.2,
            -dir * tw * 0.4,
          );
          foliage(
            g,
            w,
            x + dir * tw * 2,
            topY,
            tw * 2.6,
            w.vh * 0.1,
            46,
            0.2,
            0.55,
          );
        }
      },
    },
    {
      depth: 1,
      hue: 0,
      post: { grain: 0.4, grainScale: 0.7, rim: { dx: -2, dy: -1, k: 0.45 } },
      draw(g) {
        g.fillStyle = lum(0.045);
        trunk(
          g,
          w.vx - w.vw * 0.03,
          w.vy + w.vh * 1.1,
          -w.vh * 0.1,
          w.vw * (w.portrait ? 0.3 : 0.2),
          w.vw * 0.12,
          300,
          0,
        );
        trunk(
          g,
          w.vx + w.vw * 1.03,
          w.vy + w.vh * 1.1,
          -w.vh * 0.1,
          w.vw * (w.portrait ? 0.28 : 0.15),
          w.vw * 0.09,
          301,
          0,
        );
        for (let i = 0; i < 90; i++) {
          const x = r() * w.W;
          const hgt = (4 + r() * 12) * U;
          const y0 = w.vy + w.vh * 1.05;
          poly(g, [
            [x - U * 0.6, y0],
            [x + (r() - 0.5) * U * 4, y0 - hgt],
            [x + U * 0.6, y0],
          ]);
        }
      },
    },
  ];

  const emitters: Emitter[] = [];
  emitters.push(...twinkleStars(w, 14, w.vy, hor - U * 6, 3));
  // lantern ember + hut window
  emitters.push({
    x: emberX,
    y: emberY,
    depth: 0.6,
    hue: 2,
    r: 2.6,
    lum: 1.1,
    glow: U * 9,
    tick(e, t) {
      e.lum =
        0.95 +
        0.2 * Math.sin(t * 5.1) * Math.sin(t * 2.3 + 1) +
        0.06 * Math.sin(t * 13);
    },
  });
  emitters.push(
    windowLight(hutX - U * 1.5, hutY - U * 1.5, 0.3, 2, 1.4, U * 8),
  );
  emitters.push(
    windowLight(hutX + U * 1.8, hutY - U * 1.5, 0.3, 2, 1.1, U * 5),
  );
  // silver wisps
  for (let i = 0; i < 16; i++) {
    const x0 = w.vx + r() * w.vw;
    const y0 = w.vy + w.vh * (0.35 + r() * 0.45);
    const sp = 0.12 + r() * 0.3;
    const ph = r() * 6.28;
    const amp = U * (3 + r() * 9);
    const depth = 0.3 + r() * 0.6;
    const base = 0.45 + r() * 0.4;
    emitters.push({
      x: x0,
      y: y0,
      depth,
      hue: 3,
      r: 1.6 + r() * 1.4,
      lum: base,
      glow: U * (2 + r() * 4) * depth,
      tick(e, t) {
        e.x =
          x0 +
          Math.sin(t * sp + ph) * amp * 2 +
          Math.sin(t * sp * 2.3 + ph) * amp * 0.4;
        e.y =
          y0 -
          ((t * sp * U * 4 + ph * U) % (w.vh * 0.3)) +
          Math.cos(t * sp * 1.6 + ph) * amp * 0.5;
        e.lum = base * (0.5 + 0.5 * Math.sin(t * 1.3 + ph));
      },
    });
  }
  // fireflies
  for (let i = 0; i < 30; i++) {
    const x0 = w.vx + r() * w.vw;
    const y0 = w.vy + w.vh * (0.5 + r() * 0.42);
    const ph = r() * 6.28;
    const sp = 0.3 + r() * 0.9;
    const depth = 0.35 + r() * 0.6;
    emitters.push({
      x: x0,
      y: y0,
      depth,
      hue: 2,
      r: 0.9,
      lum: 0.8,
      glow: 0,
      tick(e, t) {
        e.x = x0 + Math.sin(t * sp + ph) * U * 4;
        e.y = y0 + Math.cos(t * sp * 0.8 + ph) * U * 2.5;
        const b = Math.sin(t * 1.9 + ph * 3);
        e.lum = b > 0.35 ? 0.95 * (b - 0.35) * 1.5 : 0;
      },
    });
  }
  return { layers, emitters };
}

/* ───────────────────────── scene 2 – Quidditch pitch ───────────────────────── */

function hoopSet(g: G, cx: number, baseY: number, s: number, U: number) {
  const spec = [
    [-5, 20],
    [0, 27],
    [5, 20],
  ];
  for (const [dx, h] of spec) {
    const x = cx + dx * U * s;
    g.fillStyle = lum(0.62);
    g.fillRect(x - 0.28 * U * s, baseY - h * U * s, 0.56 * U * s, h * U * s);
    g.strokeStyle = lum(0.95);
    g.lineWidth = Math.max(1.6, 0.7 * U * s);
    g.beginPath();
    g.arc(x, baseY - h * U * s - 3.4 * U * s, 3.4 * U * s, 0, Math.PI * 2);
    g.stroke();
  }
}

function standShape(g: G, x: number, baseY: number, h: number, U: number) {
  g.fillRect(x - 0.7 * U, baseY - h, 1.4 * U, h);
  poly(g, [
    [x - 5 * U, baseY - h * 0.56],
    [x + 5 * U, baseY - h * 0.56],
    [x + 3.4 * U, baseY - h * 0.56 + 3.2 * U],
    [x - 3.4 * U, baseY - h * 0.56 + 3.2 * U],
  ]);
  poly(g, [
    [x - 4.2 * U, baseY - h * 0.97],
    [x, baseY - h - 6 * U],
    [x + 4.2 * U, baseY - h * 0.97],
  ]);
  g.fillRect(x - 3 * U, baseY - h * 0.56 - 2.2 * U, 6 * U, 2.2 * U);
}

function quidditchScene(w: World) {
  const U = w.U;
  const hor = w.vy + w.vh * 0.58;
  const r = mulberry32(777);
  const standXs = w.portrait
    ? [0.1, 0.34, 0.66, 0.9]
    : [0.06, 0.28, 0.72, 0.94];
  const castleSc = w.portrait ? (w.vw * 0.5) / 100 : (w.vh * 0.22) / 70;
  const castleX = w.vx + w.vw * (w.portrait ? 0.3 : 0.2);

  const layers: LayerSpec[] = [
    {
      depth: 0,
      hue: 1,
      post: { grain: 0.5, grainScale: 0.22 },
      draw(g) {
        g.fillStyle = lin(g, 0, 0, 0, hor + 2 * U, [
          [0, 0.08],
          [0.5, 0.2],
          [1, 0.52],
        ]);
        g.fillRect(0, 0, w.W, w.H);
      },
    },
    {
      depth: 0.05,
      hue: 1,
      wrap: true,
      drift: 0.7,
      fog: { y: 0.3, h: 0.28, alpha: 0.7, lum: 0.5, sx: 2, sy: 5, seed: 51 },
    },
    {
      depth: 0.1,
      hue: 1,
      wrap: true,
      drift: -0.5,
      fog: { y: 0.46, h: 0.2, alpha: 0.5, lum: 0.4, sx: 3, sy: 7, seed: 52 },
    },
    {
      depth: 0.16,
      hue: 1,
      post: { grain: 0.4, grainScale: 0.35, rim: { dx: -2, dy: -2, k: 0.4 } },
      draw(g) {
        ridge(g, w, hor - 1 * U, 3.5 * U, w.vw * 0.3, 8, lum(0.1));
        g.save();
        g.translate(castleX - 50 * castleSc, hor - 1.5 * U);
        g.scale(castleSc, castleSc);
        castleShape(g, lum(0.14));
        g.restore();
      },
    },
    {
      depth: 0.4,
      hue: 0,
      post: { grain: 0.8, grainScale: 0.8 },
      draw(g) {
        const N = 16;
        for (let k = 0; k < N; k++) {
          const y0 = hor + (w.H - hor) * Math.pow(k / N, 1.7);
          const y1 = hor + (w.H - hor) * Math.pow((k + 1) / N, 1.7);
          g.fillStyle = lum((k % 2 ? 0.36 : 0.24) * (0.7 + 0.5 * (k / N)));
          g.fillRect(0, y0, w.W, y1 - y0 + 1);
        }
        g.fillStyle = lin(g, 0, hor, 0, hor + 6 * U, [
          [0, 0.3, 0.7],
          [1, 0.3, 0],
        ]);
        g.fillRect(0, hor, w.W, 6 * U);
      },
    },
    {
      depth: 0.5,
      hue: 0,
      post: { grain: 0.5, grainScale: 0.5, rim: { dx: -2, dy: -2, k: 0.7 } },
      draw(g) {
        g.fillStyle = lum(0.5);
        standXs.forEach((fx, i) =>
          standShape(
            g,
            w.vx + w.vw * fx,
            hor + 3.5 * U,
            (30 + (i % 2) * 8) * U,
            U,
          ),
        );
      },
    },
    {
      depth: 0.62,
      hue: 2,
      post: { grain: 0.25, grainScale: 0.5 },
      draw(g) {
        hoopSet(
          g,
          w.vx + w.vw * (w.portrait ? 0.2 : 0.16),
          hor + 8 * U,
          1.15,
          U,
        );
        hoopSet(
          g,
          w.vx + w.vw * (w.portrait ? 0.82 : 0.84),
          hor + 8 * U,
          1.15,
          U,
        );
        hoopSet(g, w.vx + w.vw * 0.5, hor + 3 * U, 0.6, U);
      },
    },
    {
      depth: 0.95,
      hue: 1,
      wrap: true,
      drift: 1.2,
      fog: { y: 0.9, h: 0.24, alpha: 0.5, lum: 0.26, sx: 2.5, sy: 6, seed: 53 },
    },
  ];

  const emitters: Emitter[] = [...twinkleStars(w, 22, w.vy, hor - 12 * U, 3)];

  // golden snitch with a short trail
  const snitchPos = (t: number): [number, number] => [
    w.vx + w.vw * (0.5 + Math.sin(t * 0.55) * 0.34 + Math.sin(t * 2.1) * 0.05),
    w.vy +
      w.vh * (0.34 + Math.sin(t * 0.8 + 1) * 0.14 + Math.sin(t * 3.3) * 0.03),
  ];
  for (let k = 0; k < 7; k++) {
    emitters.push({
      x: 0,
      y: 0,
      depth: 0.6,
      hue: 2,
      r: k === 0 ? 1.5 : 1.1,
      lum: k === 0 ? 1.4 : 0.8 - k * 0.1,
      glow: k === 0 ? U * 6 : 0,
      tick(e, t) {
        const [x, y] = snitchPos(t - k * 0.07);
        e.x = x;
        e.y = y;
      },
    });
  }

  // broom riders sweeping across
  for (let i = 0; i < 7; i++) {
    const dir = i % 2 ? 1 : -1;
    const sp = 0.035 + r() * 0.045;
    const ph = r();
    const y0 = w.vy + w.vh * (0.16 + r() * 0.42);
    const amp = w.vh * (0.02 + r() * 0.05);
    const depth = 0.3 + r() * 0.5;
    const size = 0.7 + depth * 0.8;
    for (let k = 0; k < 3; k++) {
      emitters.push({
        x: 0,
        y: 0,
        depth,
        hue: k === 0 ? 3 : 0,
        r: (k === 0 ? 1.5 : 1.1) * size,
        lum: k === 0 ? 0.95 : 0.6 - k * 0.12,
        glow: 0,
        tick(e, t) {
          const f = (t * sp + ph) % 1;
          const x = dir > 0 ? -0.12 + f * 1.24 : 1.12 - f * 1.24;
          e.x = w.vx + w.vw * x - dir * k * U * 2.1;
          e.y =
            y0 + Math.sin(t * 0.9 + ph * 9) * amp + (k === 0 ? -U * 0.6 : 0);
        },
      });
    }
  }
  // torches on the stands
  for (const fx of standXs)
    emitters.push(
      windowLight(w.vx + w.vw * fx, hor - 28 * U, 0.5, 2, 1.1, U * 3),
    );
  return { layers, emitters };
}

/* ───────────────────────── scene 3 – The Great Hall ───────────────────────── */

function archPath(
  g: G,
  cx: number,
  bottom: number,
  spring: number,
  apex: number,
  hw: number,
) {
  const c = apex + (spring - apex) * 0.38;
  g.moveTo(cx - hw, bottom);
  g.lineTo(cx - hw, spring);
  g.quadraticCurveTo(cx - hw, c, cx, apex);
  g.quadraticCurveTo(cx + hw, c, cx + hw, spring);
  g.lineTo(cx + hw, bottom);
}

function hallScene(w: World) {
  const U = w.U;
  const vpx = w.vx + w.vw * 0.5;
  const vpy = w.vy + w.vh * 0.46;
  const r = mulberry32(333);
  const HW = [0.17, 0.26, 0.38, 0.56, 0.84];
  const DEPTH = [0.14, 0.3, 0.5, 0.72, 0.95];
  const bannerLum = [0.34, 0.5, 0.26, 0.42];

  const layers: LayerSpec[] = [
    {
      depth: 0,
      hue: 1,
      post: { grain: 0.5, grainScale: 0.3 },
      draw(g) {
        g.fillStyle = lin(g, 0, 0, 0, w.H, [
          [0, 0.14],
          [0.5, 0.08],
          [1, 0.05],
        ]);
        g.fillRect(0, 0, w.W, w.H);
      },
    },
    {
      depth: 0.03,
      hue: 1,
      wrap: true,
      drift: 0.4,
      fog: { y: 0.18, h: 0.3, alpha: 0.6, lum: 0.3, sx: 3, sy: 6, seed: 61 },
    },
    {
      // moonlit back windows
      depth: 0.1,
      hue: 1,
      post: { grain: 0.3, grainScale: 0.5 },
      draw(g) {
        for (const dx of [-0.13, 0, 0.13]) {
          const x = vpx + w.vw * dx;
          const hw = w.vw * 0.034;
          g.fillStyle = lin(g, 0, vpy - w.vh * 0.28, 0, vpy + w.vh * 0.1, [
            [0, 0.75],
            [1, 0.38],
          ]);
          g.beginPath();
          archPath(
            g,
            x,
            vpy + w.vh * 0.12,
            vpy - w.vh * 0.1,
            vpy - w.vh * 0.28,
            hw,
          );
          g.closePath();
          g.fill();
          g.strokeStyle = lum(0, 0.85);
          g.lineWidth = Math.max(1.4, w.vw * 0.003);
          g.beginPath();
          g.moveTo(x, vpy - w.vh * 0.28);
          g.lineTo(x, vpy + w.vh * 0.12);
          for (const f of [0.08, 0.3, 0.52]) {
            const y = vpy - w.vh * 0.28 + w.vh * 0.4 * f + w.vh * 0.06;
            g.moveTo(x - hw, y);
            g.lineTo(x + hw, y);
          }
          g.stroke();
        }
      },
    },
    {
      // floor + long house tables in perspective
      depth: 0.22,
      hue: 0,
      post: { grain: 0.7, grainScale: 0.6, rim: { dx: 0, dy: -2, k: 0.5 } },
      draw(g) {
        const floorTop = vpy + w.vh * 0.12;
        g.fillStyle = lin(g, 0, floorTop, 0, w.H, [
          [0, 0.1],
          [1, 0.05],
        ]);
        g.fillRect(0, floorTop, w.W, w.H - floorTop);
        const yFar = vpy + w.vh * 0.13;
        const yNear = w.H + w.vh * 0.1;
        for (const [fl, fn, wf, wn] of [
          [0.045, 0.3, 0.012, 0.1],
          [0.11, 0.62, 0.014, 0.12],
          [-0.045, -0.3, 0.012, 0.1],
          [-0.11, -0.62, 0.014, 0.12],
        ]) {
          const xf = vpx + w.vw * fl;
          const xn = vpx + w.vw * fn;
          g.fillStyle = lin(g, 0, yFar, 0, yNear, [
            [0, 0.3],
            [1, 0.5],
          ]);
          poly(g, [
            [xf - w.vw * wf, yFar],
            [xf + w.vw * wf, yFar],
            [xn + w.vw * wn, yNear],
            [xn - w.vw * wn, yNear],
          ]);
          g.fillStyle = lum(0.5, 0.8);
          poly(g, [
            [xf - w.vw * wf, yFar],
            [xf - w.vw * wf * 0.85, yFar],
            [xn - w.vw * wn * 0.85, yNear],
            [xn - w.vw * wn, yNear],
          ]);
        }
      },
    },
  ];

  HW.forEach((hwf, i) => {
    const hw = w.vw * hwf;
    const apex = vpy - w.vh * [0.2, 0.3, 0.44, 0.64, 0.95][i];
    const spring = apex + hw * 1.15;
    layers.push({
      depth: DEPTH[i],
      hue: i === 1 || i === 3 ? 1 : 0,
      post: { grain: 0.8, grainScale: 0.7, rim: { dx: 2, dy: -2, k: 0.7 } },
      draw(g) {
        // wall mass outside the opening
        g.fillStyle = lum(0.1 + i * 0.01, 0.9);
        g.beginPath();
        g.rect(-10, -10, w.W + 20, w.H + 20);
        archPath(g, vpx, w.H + 10, spring, apex, hw);
        g.closePath();
        g.fill("evenodd");
        // glowing rib
        g.strokeStyle = lum(0.72 + i * 0.04);
        g.lineWidth = Math.max(2, w.vw * (0.004 + i * 0.0022));
        g.lineJoin = "round";
        g.beginPath();
        archPath(g, vpx, w.H + 10, spring, apex, hw);
        g.stroke();
        // hanging house banners
        for (const side of [-1, 1]) {
          const bx = vpx + side * hw * 0.82;
          const bw = hw * 0.11;
          const bh = w.vh * (0.16 + i * 0.07);
          const top = spring + w.vh * 0.02;
          g.fillStyle = lum(bannerLum[(i + (side > 0 ? 1 : 0)) % 4]);
          poly(g, [
            [bx - bw, top],
            [bx + bw, top],
            [bx + bw, top + bh],
            [bx, top + bh - bw * 1.1],
            [bx - bw, top + bh],
          ]);
        }
      },
    });
  });

  const emitters: Emitter[] = [
    ...twinkleStars(w, 46, w.vy + w.vh * 0.02, vpy - w.vh * 0.26, 3, 0.05),
  ];

  // floating candles
  const N = w.portrait ? 70 : 120;
  for (let i = 0; i < N; i++) {
    const depth = 0.08 + Math.pow(r(), 1.3) * 0.92;
    const x0 = w.vx + w.vw * (-0.06 + r() * 1.12);
    const y0 = w.vy + w.vh * (0.04 + r() * 0.56);
    const ph = r() * 6.28;
    const sp = 0.25 + r() * 0.35;
    const bob = U * (0.6 + r() * 1.4);
    const base = 0.6 + depth * 0.5;
    emitters.push({
      x: x0,
      y: y0,
      depth,
      hue: 2,
      r: 0.9 + depth * 1.7,
      lum: base,
      glow: depth > 0.7 ? U * (2.5 + depth * 3.5) : 0,
      tick(e, t) {
        e.y =
          y0 +
          Math.sin(t * sp + ph) * bob -
          ((t * 0.6 * U + ph * U) % (U * 1.2));
        e.x = x0 + Math.sin(t * sp * 0.6 + ph * 2) * bob * 0.6;
        e.lum =
          base *
          (0.86 + 0.14 * Math.sin(t * 6 + ph * 5) * Math.sin(t * 2.7 + ph));
      },
    });
  }
  return { layers, emitters };
}

/* ───────────────────────── scene 4 – Hogwarts Express ───────────────────────── */

function expressScene(w: World) {
  const U = w.U;
  const T = w.portrait ? U * 1.9 : U; // train unit
  const hor = w.vy + w.vh * 0.62;
  const deckY = w.vy + w.vh * (w.portrait ? 0.56 : 0.58);
  const groundY = deckY + w.vh * 0.22;
  const aw = w.vw * (w.portrait ? 0.3 : 0.115);
  const moonX = w.vx + w.vw * (w.portrait ? 0.7 : 0.2);
  const moonY = w.vy + w.vh * 0.17;
  const moonR = Math.min(w.vw * 0.05, w.vh * 0.075);
  const r = mulberry32(2025);
  const trainFront = w.vx + w.vw * (w.portrait ? 0.02 : 0.3);
  const chim = { x: trainFront + 3.2 * T, y: deckY - 7.6 * T };

  const layers: LayerSpec[] = [
    {
      depth: 0,
      hue: 1,
      post: { grain: 0.5, grainScale: 0.22 },
      draw(g) {
        g.fillStyle = lin(g, 0, 0, 0, hor + 2 * U, [
          [0, 0.08],
          [1, 0.3],
        ]);
        g.fillRect(0, 0, w.W, w.H);
        g.fillStyle = rad(g, moonX, moonY, 0, moonR * 8, [
          [0, 0.5],
          [0.3, 0.26],
          [1, 0, 0],
        ]);
        g.fillRect(0, 0, w.W, w.H);
      },
    },
    {
      depth: 0.03,
      hue: 3,
      post: { grain: 0.3, grainScale: 0.6 },
      draw(g) {
        disc(g, moonX, moonY, moonR, lum(0.95));
        for (let i = 0; i < 6; i++)
          disc(
            g,
            moonX + (r() - 0.5) * moonR,
            moonY + (r() - 0.5) * moonR,
            moonR * (0.12 + r() * 0.16),
            lum(0.6, 0.7),
          );
      },
    },
    {
      depth: 0.07,
      hue: 1,
      wrap: true,
      drift: 0.6,
      fog: { y: 0.28, h: 0.26, alpha: 0.6, lum: 0.3, sx: 2.2, sy: 6, seed: 71 },
    },
    {
      depth: 0.12,
      hue: 1,
      post: { grain: 0.5, grainScale: 0.3, rim: { dx: -2, dy: -2, k: 0.45 } },
      draw(g) {
        ridge(
          g,
          w,
          hor - 5 * U,
          9 * U,
          w.vw * 0.5,
          14,
          lin(g, 0, hor - 16 * U, 0, hor + 8 * U, [
            [0, 0.3],
            [1, 0.14],
          ]),
          5,
        );
      },
    },
    {
      depth: 0.22,
      hue: 1,
      post: { grain: 0.5, grainScale: 0.3, rim: { dx: -2, dy: -2, k: 0.4 } },
      draw(g) {
        ridge(
          g,
          w,
          hor + 1 * U,
          7 * U,
          w.vw * 0.34,
          15,
          lin(g, 0, hor - 10 * U, 0, hor + 14 * U, [
            [0, 0.26],
            [1, 0.12],
          ]),
          5,
        );
      },
    },
    {
      depth: 0.34,
      hue: 1,
      wrap: true,
      drift: 0.35,
      fog: {
        y: (groundY - 2 * U) / w.H,
        h: 0.22,
        alpha: 0.55,
        lum: 0.42,
        sx: 3,
        sy: 8,
        seed: 72,
      },
    },
    {
      // the viaduct
      depth: 0.48,
      hue: 1,
      post: { grain: 0.7, grainScale: 0.6, rim: { dx: -2, dy: -2, k: 0.8 } },
      draw(g) {
        g.fillStyle = lin(g, 0, deckY, 0, groundY, [
          [0, 0.52],
          [1, 0.26],
        ]);
        g.fillRect(-aw, deckY, w.W + aw * 2, groundY - deckY + 2);
        g.fillStyle = lum(0.5);
        g.fillRect(-aw, deckY - 0.9 * T, w.W + aw * 2, 1.1 * T);
        g.globalCompositeOperation = "destination-out";
        g.fillStyle = "#000";
        const R = aw * 0.4;
        const cy = deckY + w.vh * 0.035 + R;
        for (let x = -aw * 1.5; x < w.W + aw; x += aw) {
          const cx = x + aw / 2;
          g.beginPath();
          g.moveTo(cx - R, groundY + 4);
          g.lineTo(cx - R, cy);
          g.arc(cx, cy, R, Math.PI, 0);
          g.lineTo(cx + R, groundY + 4);
          g.closePath();
          g.fill();
        }
        g.globalCompositeOperation = "source-over";
      },
    },
    {
      // the train
      depth: 0.5,
      hue: 2,
      post: { grain: 0.4, grainScale: 0.6, rim: { dx: -2, dy: -2, k: 0.7 } },
      draw(g) {
        const x0 = trainFront;
        g.fillStyle = lum(0.55);
        // cowcatcher + boiler + chimney + dome + cab + tender
        poly(g, [
          [x0, deckY - 0.2 * T],
          [x0 + 1.4 * T, deckY - 1.8 * T],
          [x0 + 1.4 * T, deckY - 0.2 * T],
        ]);
        g.fillRect(x0 + 1.4 * T, deckY - 5 * T, 9.5 * T, 3.8 * T);
        g.fillRect(x0 + 2.6 * T, deckY - 7.6 * T, 1.3 * T, 2.8 * T);
        poly(g, [
          [x0 + 2.2 * T, deckY - 7.6 * T],
          [x0 + 4.3 * T, deckY - 7.6 * T],
          [x0 + 3.25 * T, deckY - 8.6 * T],
        ]);
        disc(g, x0 + 7 * T, deckY - 5 * T, 1.15 * T);
        g.fillRect(x0 + 10.9 * T, deckY - 7.4 * T, 4.4 * T, 6.4 * T);
        g.fillStyle = lum(0.52);
        g.fillRect(x0 + 10.6 * T, deckY - 7.9 * T, 5 * T, 0.7 * T);
        g.fillStyle = lum(0.36);
        g.fillRect(x0 + 15.5 * T, deckY - 4.2 * T, 4.6 * T, 3.2 * T);
        // carriages
        for (let c = 0; c < 6; c++) {
          const cx = x0 + 20.6 * T + c * 11.4 * T;
          g.fillStyle = lum(0.36);
          g.fillRect(cx, deckY - 5.4 * T, 10.8 * T, 4.4 * T);
          g.fillStyle = lum(0.5);
          g.fillRect(cx - 0.2 * T, deckY - 5.8 * T, 11.2 * T, 0.6 * T);
        }
        // wheels
        g.fillStyle = lum(0.08);
        for (let x = x0 + 2 * T; x < x0 + 20 * T; x += 2.1 * T)
          disc(g, x, deckY - 0.9 * T, 0.9 * T);
        for (let c = 0; c < 6; c++) {
          const cx = x0 + 20.6 * T + c * 11.4 * T;
          for (const d of [1.8, 2.9, 7.9, 9])
            disc(g, cx + d * T, deckY - 0.9 * T, 0.75 * T);
        }
      },
    },
    {
      depth: 0.7,
      hue: 1,
      wrap: true,
      drift: -0.5,
      fog: {
        y: (groundY + 2 * U) / w.H,
        h: 0.2,
        alpha: 0.5,
        lum: 0.34,
        sx: 3,
        sy: 8,
        seed: 73,
      },
    },
    {
      depth: 1,
      hue: 0,
      post: { grain: 0.3, grainScale: 0.5, rim: { dx: -2, dy: -1, k: 0.45 } },
      draw(g) {
        g.fillStyle = lum(0.06);
        const bY = w.vy + w.vh * 1.05;
        for (const [fx, h, ww] of [
          [-0.02, 50, 15],
          [0.07, 34, 11],
          [0.14, 24, 8],
          [1.02, 52, 15],
          [0.94, 36, 11],
        ]) {
          pine(g, w.vx + w.vw * fx, bY, h * U, ww * U, 7);
        }
      },
    },
  ];

  const emitters: Emitter[] = [...twinkleStars(w, 30, w.vy, hor - 14 * U, 3)];
  // lit carriage windows
  const wr = mulberry32(88);
  for (let c = 0; c < 6; c++) {
    const cx = trainFront + 20.6 * T + c * 11.4 * T;
    for (let k = 0; k < 5; k++) {
      if (wr() > 0.78) continue;
      emitters.push(
        windowLight(cx + (1.2 + k * 2.1) * T, deckY - 3.2 * T, 0.5, 3, 0.9),
      );
    }
  }
  emitters.push(windowLight(trainFront + 13 * T, deckY - 4.6 * T, 0.5, 3, 1.1));
  emitters.push({
    x: trainFront + 12.2 * T,
    y: deckY - 1.6 * T,
    depth: 0.5,
    hue: 2,
    r: 1.8,
    lum: 1,
    glow: T * 5,
    tick(e, t) {
      e.lum = 0.9 + 0.2 * Math.sin(t * 9) * Math.sin(t * 3.3);
    },
  });
  // steam plume streaming back over the carriages
  const STEAM = 46;
  for (let k = 0; k < STEAM; k++) {
    emitters.push({
      x: chim.x,
      y: chim.y,
      depth: 0.5,
      hue: 3,
      r: 1.4,
      lum: 0.6,
      glow: 0,
      tick(e, t) {
        const u = (t * 0.2 + k / STEAM) % 1;
        e.x = chim.x + u * T * 40 + Math.sin(u * 9 + k) * T * 0.8;
        e.y =
          chim.y - Math.sin(u * Math.PI) * T * 7 - u * T * 2 + u * u * T * 4;
        e.r = 1.2 + u * 5.4;
        e.lum = 0.9 * Math.pow(1 - u, 1.35) * Math.min(1, u * 12);
      },
    });
  }
  return { layers, emitters };
}

/* ───────────────────────── registry ───────────────────────── */

export const SCENES: SceneDef[] = [
  {
    id: "castle",
    name: "Hogwarts, by moonlight",
    at: 0,
    palette: [
      [118, 138, 166],
      [72, 96, 138],
      [255, 188, 96],
      [226, 232, 242],
    ],
    cam: { zoom: 0.26, panX: -0.015, panY: 0.03 },
    build: castleScene,
  },
  {
    id: "forest",
    name: "The Forbidden Forest",
    at: 0.23,
    palette: [
      [120, 156, 94],
      [64, 104, 98],
      [255, 150, 62],
      [190, 218, 232],
    ],
    cam: { zoom: 0.3, panX: 0, panY: 0.02 },
    build: forestScene,
  },
  {
    id: "pitch",
    name: "The Quidditch pitch",
    at: 0.44,
    palette: [
      [106, 142, 98],
      [98, 104, 156],
      [246, 198, 90],
      [232, 228, 214],
    ],
    cam: { zoom: 0.2, panX: -0.05, panY: -0.02 },
    build: quidditchScene,
  },
  {
    id: "hall",
    name: "The Great Hall",
    at: 0.65,
    palette: [
      [156, 116, 80],
      [104, 126, 170],
      [255, 198, 112],
      [238, 230, 212],
    ],
    cam: { zoom: 0.46, panX: 0, panY: 0 },
    build: hallScene,
  },
  {
    id: "express",
    name: "The Hogwarts Express",
    at: 0.91,
    palette: [
      [98, 130, 124],
      [80, 102, 150],
      [204, 78, 66],
      [238, 224, 190],
    ],
    cam: { zoom: 0.18, panX: 0.09, panY: 0 },
    build: expressScene,
  },
];

/* ───────────────────────── rasterising ───────────────────────── */

let scratch: HTMLCanvasElement | null = null;

function makeFog(f: FogSpec, bw: number, bh: number): Uint8Array {
  const out = new Uint8Array(bw * bh * 2);
  const nz = makeNoise(f.seed);
  const P = Math.max(2, Math.round(f.sx));
  for (let y = 0; y < bh; y++) {
    const fy = y / bh;
    const dy = (fy - f.y) / (f.h / 2);
    const prof = Math.exp(-dy * dy * 1.6);
    if (prof < 0.01) continue;
    const v = fy * f.sy;
    for (let x = 0; x < bw; x++) {
      const n = nz.fbm((x / bw) * P, v, 4, P);
      const a = clamp((n - 0.34) * 2.6) * prof * f.alpha;
      const i = (y * bw + x) * 2;
      out[i + 1] = a * 255;
      out[i] = f.lum * (0.75 + 0.5 * n) * a * 255;
    }
  }
  return out;
}

function postProcess(
  img: Uint8ClampedArray,
  bw: number,
  bh: number,
  p: PostSpec,
  seed: number,
) {
  if (p.grain) {
    const nz = makeNoise(seed * 31 + 7);
    const s = p.grainScale ?? 0.3;
    for (let y = 0; y < bh; y++) {
      for (let x = 0; x < bw; x++) {
        const i = (y * bw + x) * 4;
        if (img[i + 3] === 0) continue;
        const n = nz.fbm(x * s, y * s, 3);
        img[i] = clamp((img[i] / 255) * (1 + (n - 0.5) * p.grain * 2.2)) * 255;
      }
    }
  }
  if (p.rim) {
    const al = new Uint8Array(bw * bh);
    for (let i = 0; i < al.length; i++) al[i] = img[i * 4 + 3];
    const { dx, dy, k } = p.rim;
    for (let y = 0; y < bh; y++) {
      const y2 = Math.min(bh - 1, Math.max(0, y + dy));
      for (let x = 0; x < bw; x++) {
        const a0 = al[y * bw + x];
        if (a0 === 0) continue;
        const x2 = Math.min(bw - 1, Math.max(0, x + dx));
        const edge = Math.max(0, a0 - al[y2 * bw + x2]) / 255;
        if (edge <= 0) continue;
        const i = (y * bw + x) * 4;
        const l = img[i] / 255;
        img[i] = clamp(l + k * edge * (1 - l * 0.6)) * 255;
      }
    }
  }
}

function rasterize(
  spec: LayerSpec,
  w: World,
  bw: number,
  bh: number,
  seed: number,
): BuiltLayer {
  let data: Uint8Array;
  if (spec.fog) {
    data = makeFog(spec.fog, bw, bh);
  } else {
    if (!scratch) scratch = document.createElement("canvas");
    scratch.width = bw;
    scratch.height = bh;
    const g = scratch.getContext("2d", { willReadFrequently: true });
    if (!g) throw new Error("2D canvas unavailable");
    g.setTransform(bw / w.W, 0, 0, bh / w.H, 0, 0);
    spec.draw?.(g, w);
    const img = g.getImageData(0, 0, bw, bh).data;
    if (spec.post) postProcess(img, bw, bh, spec.post, seed);
    data = new Uint8Array(bw * bh * 2);
    for (let i = 0, n = bw * bh; i < n; i++) {
      const a = img[i * 4 + 3];
      data[i * 2 + 1] = a;
      data[i * 2] = (img[i * 4] * a) / 255;
    }
  }
  return {
    data,
    bw,
    bh,
    depth: spec.depth,
    hue: spec.hue,
    drift: spec.drift ?? 0,
    wrap: !!spec.wrap,
  };
}

export function buildScene(
  def: SceneDef,
  grid: Grid,
  _mobile: boolean,
): BuiltScene {
  const { cols, rows, cw, ch, padC, padR, os } = grid;
  const W = (cols + 2 * padC) * cw;
  const H = (rows + 2 * padR) * ch;
  const vw = cols * cw;
  const vh = rows * ch;
  let h = 0;
  for (let i = 0; i < def.id.length; i++)
    h = (h * 31 + def.id.charCodeAt(i)) >>> 0;
  const world: World = {
    W,
    H,
    cw,
    ch,
    vx: padC * cw,
    vy: padR * ch,
    vw,
    vh,
    U: Math.max(Math.min(vw, vh * 1.55) / 100, vh / 115),
    portrait: vh > vw * 1.05,
    rnd: mulberry32(h || 1),
  };
  const spec = def.build(world);
  const bw = (cols + 2 * padC) * os;
  const bh = (rows + 2 * padR) * os;
  const layers = spec.layers.map((l, i) =>
    rasterize(l, world, bw, bh, h + i * 17),
  );
  return { def, world, layers, emitters: spec.emitters };
}
