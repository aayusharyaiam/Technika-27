/**
 * Canvas flame for the Goblet of Fire.
 *
 * The film's fire is not a set of separate tongues. It is one translucent
 * ribbon that twists in an S-curve as it climbs, brightest on the crests, with
 * a flat glowing surface at the brim. So the flame is built from:
 *
 *   - helical strands: 6-9 ribbons that spiral around a swaying centre line.
 *     Where a strand faces the viewer it is bright; as it turns away it dims.
 *     Each point is a soft sprite stretched along the strand, so they read as
 *     continuous ribbons rather than dots.
 *   - body puffs: faint deep-blue volume between the strands.
 *   - a bloom at the mouth of the cup, and a few rising sparks.
 *
 * Everything is drawn with additive ("lighter") compositing, which is what
 * produces the white-hot crests that bleed into cyan and blue.
 *
 * No React in here on purpose: it type-checks and runs on its own.
 */

export type FlameTone = "blue" | "red" | "pink";

export interface FlameState {
  tone: FlameTone;
  /** Surge: taller, faster, more sparks. */
  erupting: boolean;
  /** Which flame shape to morph toward (see SHAPES). Defaults to 0. */
  variant?: number;
}

export interface FlameEngine {
  /** Begin the animation loop (pauses itself when off-screen or tab hidden). */
  start: () => void;
  /** Draw one settled frame without animating (reduced-motion users). */
  renderStatic: () => void;
  destroy: () => void;
}

type RGB = readonly [number, number, number];

interface Palette {
  hot: RGB;
  mid: RGB;
  cool: RGB;
  spark: RGB;
}

/** Order matters: it is the order of the blend weights. */
const PALETTES: readonly Palette[] = [
  // blue: the ghostly cyan-blue of the film
  {
    hot: [232, 247, 255],
    mid: [88, 188, 255],
    cool: [30, 88, 232],
    spark: [170, 228, 255],
  },
  // red: the ember colour when a name is chosen
  {
    hot: [255, 238, 205],
    mid: [255, 122, 44],
    cool: [196, 34, 12],
    spark: [255, 176, 80],
  },
  // pink: the site's registration flame
  {
    hot: [255, 242, 249],
    mid: [246, 128, 188],
    cool: [196, 36, 118],
    spark: [252, 170, 212],
  },
];

const TONE_INDEX: Record<FlameTone, number> = { blue: 0, red: 1, pink: 2 };

/**
 * The canvas covers this region of the chalice viewBox (280 x 540), so the
 * flame can rise well above the cup and spill sideways.
 */
export const FLAME_BOX = {
  x: -140,
  y: -100,
  w: 560,
  h: 340,
  /** Where the flame is born: centre of the cup mouth, in chalice viewBox units. */
  emitterX: 140,
  emitterY: 215,
} as const;

const EMIT_X = FLAME_BOX.emitterX - FLAME_BOX.x; // 280
const EMIT_Y = FLAME_BOX.emitterY - FLAME_BOX.y; // 315

/** Flame shapes. The engine eases from one to the next, so changes read as morphs. */
interface Shape {
  height: number; // units above the cup mouth
  width: number; // half-width at the base
  twist: number; // radians of helix over the full height
  spin: number; // radians/second the helix turns
  sway: number; // sideways swing of the centre line
  swayRate: number;
}

export const SHAPES: readonly Shape[] = [
  /* 0 calm  */ {
    height: 178,
    width: 76,
    twist: 3.4,
    spin: 1.2,
    sway: 24,
    swayRate: 1.5,
  },
  /* 1 surge */ {
    height: 236,
    width: 84,
    twist: 4.8,
    spin: 2.0,
    sway: 36,
    swayRate: 2.1,
  },
  /* 2 ember */ {
    height: 212,
    width: 80,
    twist: 4.2,
    spin: 1.7,
    sway: 46,
    swayRate: 2.7,
  },
  /* 3 whirl */ {
    height: 196,
    width: 68,
    twist: 6.6,
    spin: 2.7,
    sway: 20,
    swayRate: 1.8,
  },
];

const IGNITE_SECONDS = 2;
const MAX_SPARKS = 60;
const TAU = Math.PI * 2;

interface Strand {
  phase: number;
  rho: number;
  hScale: number;
  spd: number;
  thick: number;
}

interface Puff {
  lane: number;
  h: number;
  v: number;
  size: number;
  ph: number;
}

interface Spark {
  x: number;
  y: number;
  vx: number;
  vy: number;
  age: number;
  life: number;
  size: number;
}

interface Sprites {
  hot: HTMLCanvasElement;
  mid: HTMLCanvasElement;
  cool: HTMLCanvasElement;
  spark: HTMLCanvasElement;
}

const clamp01 = (v: number) => (v < 0 ? 0 : v > 1 ? 1 : v);
const clamp = (v: number, lo: number, hi: number) =>
  v < lo ? lo : v > hi ? hi : v;
const easeOut = (t: number) => 1 - Math.pow(1 - clamp01(t), 3);
const frac = (v: number) => v - Math.floor(v);

function makeSprite(rgb: RGB, size = 64): HTMLCanvasElement {
  const c = document.createElement("canvas");
  c.width = size;
  c.height = size;
  const g = c.getContext("2d");
  if (!g) return c;
  const r = Math.round(rgb[0]);
  const gr = Math.round(rgb[1]);
  const b = Math.round(rgb[2]);
  const half = size / 2;
  const grad = g.createRadialGradient(half, half, 0, half, half, half);
  grad.addColorStop(0, `rgba(${r},${gr},${b},1)`);
  grad.addColorStop(0.3, `rgba(${r},${gr},${b},0.6)`);
  grad.addColorStop(0.65, `rgba(${r},${gr},${b},0.14)`);
  grad.addColorStop(1, `rgba(${r},${gr},${b},0)`);
  g.fillStyle = grad;
  g.fillRect(0, 0, size, size);
  return c;
}

const blend = (w: readonly number[], pick: (p: Palette) => RGB): RGB => {
  let r = 0;
  let g = 0;
  let b = 0;
  for (let i = 0; i < PALETTES.length; i++) {
    const c = pick(PALETTES[i]);
    r += c[0] * w[i];
    g += c[1] * w[i];
    b += c[2] * w[i];
  }
  return [r, g, b];
};

/** The sideways swing of the flame's centre line at normalised height hn. */
const centreX = (hn: number, t: number, s: Shape) =>
  s.sway *
  Math.pow(hn, 1.15) *
  (0.7 * Math.sin(hn * 5.4 - t * s.swayRate) +
    0.45 * Math.sin(hn * 2.7 + t * s.swayRate * 0.6 + 1.3));

/** Half-width of the column at normalised height: broad belly, tapering wisp. */
const profile = (hn: number) =>
  Math.pow(1 - clamp01(hn), 0.55) *
  (1 + 0.22 * Math.sin(Math.PI * clamp01(hn)));

export function createFlameEngine(
  canvas: HTMLCanvasElement,
  root: HTMLElement,
  getState: () => FlameState,
): FlameEngine {
  const ctx = canvas.getContext("2d");
  if (!ctx) {
    return {
      start: () => undefined,
      renderStatic: () => undefined,
      destroy: () => undefined,
    };
  }

  let u = 1; // CSS px per viewBox unit
  let dpr = 1;
  let quality = 1;
  /** 0 = full, 1 = reduced, 2 = minimal. Raised automatically on slow devices. */
  let level = 0;
  let frameEma = 16;
  let lastAdapt = 0;
  let raf = 0;
  let running = false;
  let staticMode = false;
  let visible = true;
  let last = 0;
  let time = 0;
  let erupt = getState().erupting ? 1 : 0;
  let sparkCarry = 0;
  let sprites: Sprites | null = null;
  let spriteWeights: number[] = [-1, -1, -1];

  const weights: number[] = [0, 0, 0];
  weights[TONE_INDEX[getState().tone]] = 1;
  const cur: Shape = { ...SHAPES[(getState().variant ?? 0) % SHAPES.length] };

  const strands: Strand[] = [];
  const puffs: Puff[] = [];
  const sparks: Spark[] = [];

  const build = () => {
    strands.length = 0;
    puffs.length = 0;
    const n = quality < 0.5 ? 5 : quality < 0.8 ? 7 : 10;
    for (let k = 0; k < n; k++) {
      strands.push({
        phase: (k / n) * TAU + Math.random() * 0.5,
        rho: 0.4 + 0.6 * frac(k * 0.6180339),
        hScale: 0.74 + 0.26 * frac(k * 0.4142136 + 0.1),
        spd: 0.85 + 0.3 * frac(k * 0.7320508),
        thick: 0.85 + 0.45 * frac(k * 0.3333 + 0.2),
      });
    }
    const p = Math.round(84 * quality);
    for (let i = 0; i < p; i++) {
      puffs.push({
        lane: Math.random() * 2 - 1,
        h: Math.random(),
        v: 0.22 + Math.random() * 0.22,
        size: 28 + Math.random() * 22,
        ph: Math.random() * TAU,
      });
    }
  };

  const resize = () => {
    const w = canvas.clientWidth;
    const h = canvas.clientHeight;
    if (!w || !h) return;
    // Phones: cap the pixel ratio and thin the flame so it stays smooth.
    const dprCap = level >= 2 ? 1 : level === 1 ? 1.25 : w < 420 ? 1.75 : 2;
    dpr = Math.min(window.devicePixelRatio || 1, dprCap);
    canvas.width = Math.round(w * dpr);
    canvas.height = Math.round(h * dpr);
    u = w / FLAME_BOX.w;
    const q =
      clamp(w / 2 / 250, 0.6, 1) *
      (level === 0 ? 1 : level === 1 ? 0.78 : 0.58);
    if (Math.abs(q - quality) > 0.01 || strands.length === 0) {
      quality = q;
      build();
    }
  };

  const ensureSprites = (): Sprites => {
    let drift = 0;
    for (let i = 0; i < 3; i++)
      drift += Math.abs(weights[i] - spriteWeights[i]);
    if (sprites && drift < 0.03) return sprites;
    spriteWeights = weights.slice();
    sprites = {
      hot: makeSprite(blend(weights, (p) => p.hot)),
      mid: makeSprite(blend(weights, (p) => p.mid)),
      cool: makeSprite(blend(weights, (p) => p.cool)),
      spark: makeSprite(
        blend(weights, (p) => p.spark),
        32,
      ),
    };
    return sprites;
  };

  const flameHeight = (ignite: number) =>
    cur.height * (0.86 + 0.24 * erupt) * (0.3 + 0.7 * ignite);

  const spawnSpark = () => {
    if (sparks.length >= MAX_SPARKS) return;
    sparks.push({
      x: EMIT_X + (Math.random() - 0.5) * 80,
      y: EMIT_Y - 8,
      vx: (Math.random() - 0.5) * 56,
      vy: -(110 + Math.random() * 170) * (1 + 0.45 * erupt),
      age: 0,
      life: 0.9 + Math.random() * 1.2,
      size: 5 + Math.random() * 6,
    });
  };

  const step = (dt: number, ignite: number) => {
    const s = getState();

    // Ease the colour, the surge and the shape toward whatever was asked for.
    const ease = Math.min(1, dt * 2.6);
    const target = TONE_INDEX[s.tone];
    for (let i = 0; i < 3; i++)
      weights[i] += ((i === target ? 1 : 0) - weights[i]) * ease;
    erupt += ((s.erupting ? 1 : 0) - erupt) * Math.min(1, dt * 3.4);
    const goal = SHAPES[(s.variant ?? 0) % SHAPES.length];
    const se = Math.min(1, dt * 1.5);
    cur.height += (goal.height - cur.height) * se;
    cur.width += (goal.width - cur.width) * se;
    cur.twist += (goal.twist - cur.twist) * se;
    cur.spin += (goal.spin - cur.spin) * se;
    cur.sway += (goal.sway - cur.sway) * se;
    cur.swayRate += (goal.swayRate - cur.swayRate) * se;

    for (const p of puffs) {
      p.h += p.v * dt * (0.8 + 0.5 * erupt);
      if (p.h > 1) {
        p.h = 0;
        p.lane = Math.random() * 2 - 1;
      }
    }

    sparkCarry += (6 + 34 * erupt) * ignite * dt;
    while (sparkCarry >= 1) {
      sparkCarry -= 1;
      spawnSpark();
    }
    for (let i = sparks.length - 1; i >= 0; i--) {
      const p = sparks[i];
      p.age += dt;
      if (p.age >= p.life) {
        sparks[i] = sparks[sparks.length - 1];
        sparks.pop();
        continue;
      }
      p.vy += 46 * dt;
      p.x += p.vx * dt;
      p.y += p.vy * dt;
    }
  };

  const draw = (ignite: number) => {
    const w = canvas.clientWidth;
    const h = canvas.clientHeight;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, w, h);
    const sp = ensureSprites();
    const H = flameHeight(ignite);
    ctx.globalCompositeOperation = "lighter";

    // Heat bloom: the glowing surface that fills the mouth of the cup.
    const pulse = 1 + 0.06 * Math.sin(time * 6.1);
    ctx.globalAlpha = 0.5 * ignite;
    ctx.drawImage(
      sp.cool,
      (EMIT_X - 96) * u,
      (EMIT_Y - 38) * u,
      192 * u * pulse,
      76 * u,
    );
    ctx.globalAlpha = 0.42 * ignite;
    ctx.drawImage(
      sp.mid,
      (EMIT_X - 72) * u,
      (EMIT_Y - 26) * u,
      144 * u,
      40 * u,
    );
    ctx.globalAlpha = 0.34 * ignite;
    ctx.drawImage(sp.hot, (EMIT_X - 40) * u, (EMIT_Y - 20) * u, 80 * u, 26 * u);

    // Body: faint deep-blue volume between the strands.
    for (const p of puffs) {
      const hn = p.h;
      const R = cur.width * profile(hn) * 0.9;
      const x =
        EMIT_X +
        centreX(hn, time, cur) +
        p.lane * R +
        Math.sin(time * 3 + p.ph) * 4;
      const y = EMIT_Y - hn * H * 0.94;
      const a = 0.2 * Math.pow(1 - hn, 0.9) * Math.min(1, hn * 8);
      const sz = p.size * (1 - hn * 0.55) * u;
      ctx.globalAlpha = a * ignite;
      ctx.drawImage(sp.cool, x * u - sz, y * u - sz, sz * 2, sz * 2);
      ctx.globalAlpha = a * 0.55 * ignite;
      ctx.drawImage(
        sp.mid,
        x * u - sz * 0.6,
        y * u - sz * 0.6,
        sz * 1.2,
        sz * 1.2,
      );
    }

    // Ribbons: strands spiralling up a swaying centre line.
    const points = Math.max(10, Math.round(26 * quality));
    for (const s of strands) {
      const reach =
        s.hScale * (0.92 + 0.08 * Math.sin(time * 2.3 + s.phase * 3));
      let px = EMIT_X;
      let py = EMIT_Y;
      for (let j = 1; j <= points; j++) {
        const hn = (j / points) * reach;
        const theta = s.phase + hn * cur.twist + time * cur.spin * s.spd;
        const R = cur.width * profile(hn) * s.rho;
        const z = Math.sin(theta);
        const x = EMIT_X + centreX(hn, time, cur) + R * Math.cos(theta);
        const y = EMIT_Y - hn * H + R * 0.1 * z;
        const dx = x - px;
        const dy = y - py;
        const seg = Math.hypot(dx, dy);
        const ang = Math.atan2(dy, dx);
        px = x;
        py = y;

        const front = 0.5 + 0.5 * z;
        const env =
          clamp01(hn / 0.05) * Math.pow(1 - clamp01(hn / reach), 1.05);
        const shimmer =
          0.86 + 0.14 * Math.sin(time * 9 + j * 0.9 + s.phase * 5);
        const alpha = 0.36 * env * (0.4 + 0.6 * front) * shimmer * ignite;
        if (alpha < 0.004) continue;

        const wd = (12 + 22 * (1 - hn)) * s.thick * (0.65 + 0.35 * front);
        const ln = seg * 2.1 + wd * 1.0;
        const c = Math.cos(ang);
        const sn = Math.sin(ang);
        ctx.setTransform(
          c * dpr,
          sn * dpr,
          -sn * dpr,
          c * dpr,
          x * u * dpr,
          y * u * dpr,
        );
        ctx.globalAlpha = alpha;
        ctx.drawImage(sp.mid, (-ln / 2) * u, (-wd / 2) * u, ln * u, wd * u);
        if (front > 0.45 && hn < 0.7) {
          ctx.globalAlpha = alpha * 0.8;
          ctx.drawImage(
            sp.hot,
            (-ln / 2) * u * 0.9,
            (-wd / 2) * u * 0.4,
            ln * u * 0.9,
            wd * u * 0.4,
          );
        }
      }
    }
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

    // Sparks.
    for (const p of sparks) {
      const t = p.age / p.life;
      const sz = p.size * u * (1 - t * 0.5);
      ctx.globalAlpha = (1 - t) * (0.7 + 0.3 * Math.sin(p.age * 40 + p.x));
      ctx.drawImage(sp.spark, p.x * u - sz / 2, p.y * u - sz / 2, sz, sz);
    }

    ctx.globalAlpha = 1;
    ctx.globalCompositeOperation = "source-over";
  };

  const lit = root.querySelectorAll<HTMLElement | SVGElement>("[data-flicker]");
  let lastFire = "";

  /** Push the live flame colour and flicker out to CSS so the cup lighting follows. */
  const syncLight = (ignite: number) => {
    const c = blend(weights, (p) => p.mid);
    // Inherited by the whole goblet, so only touch it while the colour is changing.
    const fire = `${Math.round(c[0])},${Math.round(c[1])},${Math.round(c[2])}`;
    if (fire !== lastFire) {
      lastFire = fire;
      root.style.setProperty("--fire", fire);
    }
    const flick =
      0.8 +
      0.2 * (0.5 + 0.5 * Math.sin(time * 7.3) * Math.sin(time * 3.1 + 1.2)) +
      0.14 * erupt;
    const opacity = (flick * easeOut(ignite)).toFixed(3);
    for (const el of lit) el.style.opacity = opacity;
  };

  const frame = (now: number) => {
    raf = 0;
    if (!running) return;
    const raw = last ? now - last : 16;
    const dt = Math.min(raw / 1000, 0.05);
    last = now;
    time += dt;

    // Safety net for slow devices: if frames stay slower than ~22fps after the
    // opening seconds, step the quality down (at most twice) instead of stuttering.
    frameEma = frameEma * 0.92 + Math.min(raw, 250) * 0.08;
    if (time > 2.5 && frameEma > 45 && level < 2 && now - lastAdapt > 1800) {
      level++;
      lastAdapt = now;
      frameEma = 16;
      resize();
    }

    const ignite = easeOut(time / IGNITE_SECONDS);
    step(dt, ignite);
    draw(ignite);
    syncLight(ignite);
    raf = requestAnimationFrame(frame);
  };

  const update = () => {
    const shouldRun = running && visible && !document.hidden;
    if (shouldRun && !raf) {
      last = 0;
      raf = requestAnimationFrame(frame);
    } else if (!shouldRun && raf) {
      cancelAnimationFrame(raf);
      raf = 0;
    }
  };

  /** Simulate a settled flame and draw it once. */
  const paintStatic = () => {
    if (!canvas.clientWidth) resize();
    const s = getState();
    for (let i = 0; i < 3; i++) weights[i] = i === TONE_INDEX[s.tone] ? 1 : 0;
    erupt = s.erupting ? 1 : 0;
    Object.assign(cur, SHAPES[(s.variant ?? 0) % SHAPES.length]);
    sparks.length = 0;
    sprites = null;
    time = 2.4;
    for (let i = 0; i < 90; i++) step(1 / 30, 1);
    draw(1);
    syncLight(1);
  };

  // Resizing a canvas clears it. The animated loop repaints every frame, but a
  // static (reduced-motion) frame has to be painted again after each resize.
  const ro = new ResizeObserver(() => {
    resize();
    if (staticMode) paintStatic();
  });
  ro.observe(canvas);

  const io = new IntersectionObserver(
    (entries) => {
      visible = entries.some((e) => e.isIntersecting);
      update();
    },
    { rootMargin: "120px" },
  );
  io.observe(root);

  const onVisibility = () => update();
  document.addEventListener("visibilitychange", onVisibility);
  resize();

  return {
    start() {
      running = true;
      staticMode = false;
      update();
    },
    renderStatic() {
      running = false;
      staticMode = true;
      update();
      paintStatic();
    },
    destroy() {
      running = false;
      if (raf) cancelAnimationFrame(raf);
      raf = 0;
      ro.disconnect();
      io.disconnect();
      document.removeEventListener("visibilitychange", onVisibility);
    },
  };
}
