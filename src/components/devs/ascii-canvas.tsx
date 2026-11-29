"use client";

import { useEffect, useRef } from "react";
import {
  animate,
  useReducedMotion,
  useScroll,
  useSpring,
  useVelocity,
} from "motion/react";
import {
  RAIN_WORDS,
  RAMP,
  SPARK_CHARS,
  SPELLS,
  SPRITES,
} from "./ascii-sprites";
import type { SpriteDef } from "./ascii-sprites";
import {
  WHITE,
  clamp,
  gradientAt,
  mixRgb,
  paletteToRgb,
  rgbCss,
} from "./utils";
import type { Palette } from "./utils";

/**
 * A full-bleed ASCII scene drawn on one canvas. Put it inside a `position: sticky` box.
 *
 *  - ambient field: slow noise that picks glyphs from RAMP, drifts with scroll and shears with scroll speed
 *  - rain: spells and code tokens fall as vertical words; scrolling speeds them up, scrolling up reverses them
 *  - sprites: Snitch, bolt, Hallows, owl... drift with parallax and flinch away from the pointer
 *  - pointer: a "Lumos" light follows the cursor / finger and reveals the dim art, leaving sparks
 *  - click / tap: ripple, spark burst and a spell written at the spot
 *  - idle: a wisp of light wanders so touch screens are never dead
 *
 * Moving things are drawn at pixel positions (not snapped to the grid) so motion stays smooth.
 */

const FONT =
  '"JetBrains Mono", "Fira Code", ui-monospace, SFMono-Regular, Menlo, Consolas, monospace';
const MAX_GLYPHS = 3600;
const RIPPLE_SPEED = 540; // px per second
const RIPPLE_WIDTH = 72; // px
const RIPPLE_LIFE = 1.5; // seconds
const NOISE = 0.0062;

type Stream = { x: number; head: number; speed: number; text: string };
type Spark = {
  x: number;
  y: number;
  vx: number;
  vy: number;
  age: number;
  life: number;
  ch: string;
};
type Ripple = { x: number; y: number; age: number };
type Spell = { x: number; y: number; text: string; age: number };
type SpriteState = {
  def: SpriteDef;
  frac: number;
  xFrac: number;
  phase: number;
  ox: number;
  oy: number;
};

const rand = (a: number, b: number) => a + Math.random() * (b - a);

function pick<T>(list: readonly T[]): T {
  return list[Math.floor(Math.random() * list.length)] as T;
}

function smoothstep(a: number, b: number, x: number) {
  const k = clamp((x - a) / (b - a), 0, 1);
  return k * k * (3 - 2 * k);
}

export function AsciiCanvas({ palette }: { palette: Palette }) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const reduced = useReducedMotion() ?? false;

  const { scrollY } = useScroll();
  const smoothY = useSpring(scrollY, { stiffness: 80, damping: 24, mass: 0.7 });
  const smoothVel = useSpring(useVelocity(scrollY), {
    stiffness: 60,
    damping: 20,
  });

  /* Palette changes (switching house) cross-fade over ~1s instead of snapping. */
  const { top, mid, bottom } = palette;
  const colors = useRef({
    from: paletteToRgb(palette),
    to: paletteToRgb(palette),
    mix: 1,
  });
  useEffect(() => {
    const c = colors.current;
    c.from = {
      top: mixRgb(c.from.top, c.to.top, c.mix),
      mid: mixRgb(c.from.mid, c.to.mid, c.mix),
      bottom: mixRgb(c.from.bottom, c.to.bottom, c.mix),
    };
    c.to = paletteToRgb({ top, mid, bottom });
    c.mix = 0;
    const ctl = animate(0, 1, {
      duration: 0.9,
      ease: "easeInOut",
      onUpdate: (v) => {
        c.mix = v;
      },
    });
    return () => ctl.stop();
  }, [top, mid, bottom]);

  useEffect(() => {
    const canvas = canvasRef.current;
    const host = canvas?.parentElement;
    const ctx = canvas?.getContext("2d");
    if (!canvas || !host || !ctx) return undefined;

    /* ───────── layout state ───────── */
    let W = 0;
    let H = 0;
    let fs = 14;
    let cellW = 9;
    let cellH = 21;
    let cols = 0;
    let rows = 0;
    let lightR = 190;
    let occ = new Uint8Array(0); // cells already taken by a moving glyph
    let rowCol: string[] = [];
    let hotCol: string[] = [];
    let lastMix = -1;
    let streams: Stream[] = [];
    let sprites: SpriteState[] = [];
    const sparks: Spark[] = [];
    const ripples: Ripple[] = [];
    const spells: Spell[] = [];

    const ptr = {
      x: -9999,
      y: -9999,
      tx: -9999,
      ty: -9999,
      s: 0,
      ts: 0,
      seen: false,
      lx: 0,
      ly: 0,
    };
    const wisp = { x: 0, y: 0, s: 0 };

    /* Glyph buffer for everything that is not part of the grid field. Reused every frame. */
    const gx = new Float32Array(MAX_GLYPHS);
    const gy = new Float32Array(MAX_GLYPHS);
    const ga = new Float32Array(MAX_GLYPHS);
    const gc = new Uint16Array(MAX_GLYPHS);
    const gh = new Uint8Array(MAX_GLYPHS);
    let gn = 0;

    const glyph = (
      ch: string,
      x: number,
      y: number,
      a: number,
      hot: boolean,
    ) => {
      if (gn >= MAX_GLYPHS) return;
      gx[gn] = x;
      gy[gn] = y;
      ga[gn] = a;
      gc[gn] = ch.charCodeAt(0);
      gh[gn] = hot ? 1 : 0;
      gn++;
      const c = Math.round(x / cellW - 0.5);
      const r = Math.round(y / cellH - 0.5);
      if (c >= 0 && c < cols && r >= 0 && r < rows) occ[r * cols + c] = 1;
    };

    /* ───────── builders ───────── */
    const resetStream = (s: Stream, from: "top" | "bottom") => {
      s.text = pick(RAIN_WORDS);
      s.speed = rand(36, 105);
      s.x = (Math.floor(rand(0, cols)) + 0.5) * cellW;
      const len = s.text.length * cellH;
      s.head = from === "top" ? -rand(0, H * 0.5) : H + len + rand(0, H * 0.5);
    };

    const build = () => {
      const count = Math.max(6, Math.floor(cols / 4.2));
      streams = Array.from({ length: count }, (_, i) => {
        const s: Stream = { x: 0, head: 0, speed: 0, text: "" };
        resetStream(s, "top");
        s.x =
          (Math.floor(((i + rand(0.15, 0.85)) / count) * cols) + 0.5) * cellW;
        s.head = rand(-H * 0.2, H * 1.1);
        return s;
      });

      const n = cols < 60 ? 5 : cols < 100 ? 7 : SPRITES.length;
      sprites = SPRITES.slice(0, n).map((def, i) => ({
        def,
        frac: (i / n + rand(0, 0.05)) % 1,
        xFrac: (i * 0.618 + 0.08) % 1,
        phase: rand(0, Math.PI * 2),
        ox: 0,
        oy: 0,
      }));
    };

    const setup = () => {
      const w = Math.round(host.clientWidth);
      const h = Math.round(host.clientHeight);
      if (!w || !h) return;
      // Mobile browsers resize the viewport a little when the URL bar hides. Ignore that.
      if (w === W && Math.abs(h - H) < 140) return;

      W = w;
      H = h;
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      canvas.width = Math.round(W * dpr);
      canvas.height = Math.round(H * dpr);
      canvas.style.width = `${W}px`;
      canvas.style.height = `${H}px`;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

      fs = W < 640 ? 12 : W < 1100 ? 13 : 14;
      cellW = fs * 0.62;
      cellH = fs * 1.5;
      cols = Math.ceil(W / cellW) + 1;
      rows = Math.ceil(H / cellH) + 1;
      lightR = W < 640 ? 125 : 190;
      occ = new Uint8Array(cols * rows);

      ctx.font = `${fs}px ${FONT}`;
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      lastMix = -1;
      build();
    };

    const refreshColors = () => {
      const c = colors.current;
      if (c.mix === lastMix && rowCol.length === rows) return;
      lastMix = c.mix;
      const p = {
        top: mixRgb(c.from.top, c.to.top, c.mix),
        mid: mixRgb(c.from.mid, c.to.mid, c.mix),
        bottom: mixRgb(c.from.bottom, c.to.bottom, c.mix),
      };
      rowCol = new Array<string>(rows);
      hotCol = new Array<string>(rows);
      for (let r = 0; r < rows; r++) {
        const col = gradientAt(p, rows > 1 ? r / (rows - 1) : 0);
        rowCol[r] = rgbCss(col);
        hotCol[r] = rgbCss(mixRgb(col, WHITE, 0.62));
      }
    };

    /* Light from the pointer, the idle wisp and click ripples, at a pixel position. */
    const lightAt = (x: number, y: number) => {
      let L = 0;
      if (ptr.s > 0.01) {
        const dx = x - ptr.x;
        const dy = y - ptr.y;
        const d2 = dx * dx + dy * dy;
        if (d2 < lightR * lightR) {
          const k = 1 - Math.sqrt(d2) / lightR;
          L += k * k * ptr.s * 0.95;
        }
      }
      if (wisp.s > 0.01) {
        const dx = x - wisp.x;
        const dy = y - wisp.y;
        const d2 = dx * dx + dy * dy;
        const r = lightR * 1.2;
        if (d2 < r * r) {
          const k = 1 - Math.sqrt(d2) / r;
          L += k * k * wisp.s;
        }
      }
      for (let i = 0; i < ripples.length; i++) {
        const rp = ripples[i];
        const dx = x - rp.x;
        const dy = y - rp.y;
        const dd = Math.abs(
          Math.sqrt(dx * dx + dy * dy) - rp.age * RIPPLE_SPEED,
        );
        if (dd < RIPPLE_WIDTH)
          L += (1 - dd / RIPPLE_WIDTH) * (1 - rp.age / RIPPLE_LIFE) * 0.85;
      }
      return L;
    };

    /* ───────── input ───────── */
    const local = (e: PointerEvent) => {
      const r = canvas.getBoundingClientRect();
      return { x: e.clientX - r.left, y: e.clientY - r.top };
    };

    const burst = (x: number, y: number) => {
      if (reduced) return;
      ripples.push({ x, y, age: 0 });
      if (ripples.length > 4) ripples.shift();
      spells.push({ x, y, text: `${pick(SPELLS)}()`, age: 0 });
      if (spells.length > 3) spells.shift();
      for (let i = 0; i < 16; i++) {
        const a = (i / 16) * Math.PI * 2 + rand(-0.2, 0.2);
        const sp = rand(90, 260);
        sparks.push({
          x,
          y,
          vx: Math.cos(a) * sp,
          vy: Math.sin(a) * sp,
          age: 0,
          life: rand(0.7, 1.4),
          ch: pick(SPARK_CHARS),
        });
      }
      if (sparks.length > 220) sparks.splice(0, sparks.length - 220);
    };

    const onMove = (e: PointerEvent) => {
      const { x, y } = local(e);
      ptr.tx = x;
      ptr.ty = y;
      ptr.ts = 1;
      if (!ptr.seen) {
        ptr.seen = true;
        ptr.x = x;
        ptr.y = y;
        ptr.lx = x;
        ptr.ly = y;
      }
      const dist = Math.hypot(x - ptr.lx, y - ptr.ly);
      if (!reduced && dist > 18) {
        const n = Math.min(3, Math.floor(dist / 18));
        for (let i = 0; i < n; i++) {
          sparks.push({
            x: x + rand(-6, 6),
            y: y + rand(-6, 6),
            vx: rand(-24, 24),
            vy: rand(-46, -8),
            age: 0,
            life: rand(0.6, 1.2),
            ch: pick(SPARK_CHARS),
          });
        }
        ptr.lx = x;
        ptr.ly = y;
        if (sparks.length > 220) sparks.splice(0, sparks.length - 220);
      }
    };

    let down: { x: number; y: number; t: number } | null = null;

    const onDown = (e: PointerEvent) => {
      if (e.pointerType === "mouse" && e.button !== 0) return;
      const { x, y } = local(e);
      ptr.tx = x;
      ptr.ty = y;
      ptr.ts = 1;
      if (!ptr.seen) {
        ptr.seen = true;
        ptr.x = x;
        ptr.y = y;
        ptr.lx = x;
        ptr.ly = y;
      }
      if (e.pointerType === "mouse") burst(x, y);
      else down = { x, y, t: performance.now() };
    };

    const onUp = (e: PointerEvent) => {
      if (e.pointerType === "mouse") return;
      const { x, y } = local(e);
      // On touch, only a tap casts the spell. Starting a scroll must not.
      if (
        down &&
        Math.hypot(x - down.x, y - down.y) < 14 &&
        performance.now() - down.t < 450
      )
        burst(x, y);
      down = null;
      ptr.ts = 0;
    };

    const onCancel = () => {
      down = null;
      ptr.ts = 0;
    };

    const onOut = (e: MouseEvent) => {
      if (!e.relatedTarget) ptr.ts = 0;
    };

    window.addEventListener("pointermove", onMove, { passive: true });
    window.addEventListener("pointerdown", onDown, { passive: true });
    window.addEventListener("pointerup", onUp, { passive: true });
    window.addEventListener("pointercancel", onCancel, { passive: true });
    window.addEventListener("mouseout", onOut);
    window.addEventListener("blur", onCancel);

    setup();
    const ro = new ResizeObserver(setup);
    ro.observe(host);

    /* ───────── frame ───────── */
    let t = 0;
    let last = performance.now();
    let raf = 0;

    const frame = (now: number) => {
      raf = requestAnimationFrame(frame);
      if (!cols) return;

      const dt = Math.min(0.05, (now - last) / 1000);
      last = now;
      if (!reduced) t += dt;
      refreshColors();

      // frame-rate independent smoothing of the pointer
      const follow = 1 - Math.exp(-dt * 16);
      ptr.x += (ptr.tx - ptr.x) * follow;
      ptr.y += (ptr.ty - ptr.y) * follow;
      ptr.s +=
        (ptr.ts - ptr.s) * (1 - Math.exp(-dt * (ptr.ts > ptr.s ? 10 : 2.4)));

      // the idle wisp fades out while someone is pointing
      wisp.s = clamp(1 - ptr.s * 2, 0, 1) * 0.5;
      wisp.x = W * (0.5 + Math.sin(t * 0.33) * 0.34);
      wisp.y = H * (0.5 + Math.cos(t * 0.27 + 1) * 0.3);

      const scroll = smoothY.get();
      const warp = clamp(smoothVel.get() / 1800, -1, 1); // -1 scrolling up fast, 1 scrolling down fast

      occ.fill(0);
      gn = 0;

      /* ripples */
      for (let i = ripples.length - 1; i >= 0; i--) {
        ripples[i].age += dt;
        if (ripples[i].age > RIPPLE_LIFE) ripples.splice(i, 1);
      }

      /* sparks */
      for (let i = sparks.length - 1; i >= 0; i--) {
        const s = sparks[i];
        s.age += dt;
        if (s.age >= s.life) {
          sparks.splice(i, 1);
          continue;
        }
        const drag = Math.exp(-dt * 2.4);
        s.vx *= drag;
        s.vy = s.vy * drag - 26 * dt; // embers float up
        s.x += s.vx * dt;
        s.y += s.vy * dt;
        glyph(s.ch, s.x, s.y, (1 - s.age / s.life) * 0.9, true);
      }

      /* spells written by a click */
      for (let i = spells.length - 1; i >= 0; i--) {
        const sp = spells[i];
        sp.age += dt;
        if (sp.age > 2) {
          spells.splice(i, 1);
          continue;
        }
        const a = (1 - sp.age / 2) * 0.95;
        const x0 = sp.x - (sp.text.length * cellW) / 2;
        const y = sp.y - 18 - sp.age * 28;
        for (let k = 0; k < sp.text.length; k++)
          glyph(sp.text[k], x0 + (k + 0.5) * cellW, y, a, true);
      }

      /* rain: scrolling down makes it fall faster, scrolling up reverses it */
      const speedMul = reduced ? 0 : clamp(1 + warp * 3, -1.6, 4);
      for (const s of streams) {
        s.head += s.speed * speedMul * dt;
        const len = s.text.length;
        if (speedMul > 0 && s.head - len * cellH > H) resetStream(s, "top");
        else if (speedMul < 0 && s.head < 0) resetStream(s, "bottom");
        for (let i = 0; i < len; i++) {
          const ch = s.text[i];
          if (ch === " ") continue;
          const y = s.head - (len - 1 - i) * cellH;
          if (y < -cellH || y > H + cellH) continue;
          const f = (i + 1) / len;
          const isHead = i === len - 1;
          glyph(
            ch,
            s.x,
            y,
            (isHead ? 0.6 : 0.05 + 0.22 * f * f) + lightAt(s.x, y) * 0.7,
            isHead,
          );
        }
      }

      /* sprites */
      for (const sp of sprites) {
        const { def } = sp;
        const w = def.width * cellW;
        const h = def.height * cellH;
        const period = H + h + cellH * 8;
        const roam = reduced ? 0 : def.roam;

        let x0 = sp.xFrac * Math.max(0, W - w);
        let y0 =
          ((((sp.frac * period - scroll * def.depth) % period) + period) %
            period) -
          h -
          cellH * 4;
        x0 += Math.sin(t * 0.45 + sp.phase) * cellW * (1.2 + roam);
        y0 += Math.cos(t * 0.6 + sp.phase) * cellH * (0.8 + roam * 0.25);

        // flinch away from the pointer, eased so it never pops
        const cx = x0 + w / 2;
        const cy = y0 + h / 2;
        let tx = 0;
        let ty = 0;
        if (ptr.s > 0.02) {
          const dx = cx - ptr.x;
          const dy = cy - ptr.y;
          const d = Math.hypot(dx, dy) || 1;
          const R = lightR * 1.35;
          if (d < R) {
            const push = (1 - d / R) ** 2 * def.shy * cellW * ptr.s;
            tx = (dx / d) * push;
            ty = (dy / d) * push * 0.7;
          }
        }
        const ease = 1 - Math.exp(-dt * 5);
        sp.ox += (tx - sp.ox) * ease;
        sp.oy += (ty - sp.oy) * ease;
        x0 += sp.ox;
        y0 += sp.oy;

        const edge = Math.min(y0 + h / 2, H - (y0 + h / 2));
        const fade = smoothstep(-h * 0.4, H * 0.14, edge);
        if (fade <= 0.01) continue;

        const frameLines =
          def.frames[Math.floor(t * def.fps) % def.frames.length];
        const baseA = 0.14 + def.depth * 0.3;
        for (let r = 0; r < frameLines.length; r++) {
          const line = frameLines[r];
          const py = y0 + (r + 0.5) * cellH;
          if (py < -cellH || py > H + cellH) continue;
          for (let c = 0; c < line.length; c++) {
            const ch = line[c];
            if (ch === " ") continue;
            const px = x0 + (c + 0.5) * cellW;
            const L = lightAt(px, py);
            glyph(ch, px, py, (baseA + L * 0.9) * fade, L > 0.5);
          }
        }
      }

      /* ───────── paint ───────── */
      ctx.clearRect(0, 0, W, H);
      let style = "";

      // 1) ambient field
      const parallax = scroll * 0.22;
      const boost = 0.4 + Math.abs(warp) * 0.25;
      for (let r = 0; r < rows; r++) {
        const py = (r + 0.5) * cellH;
        if (rowCol[r] !== style) {
          style = rowCol[r];
          ctx.fillStyle = style;
        }
        const Y = (py + parallax) * NOISE;
        for (let c = 0; c < cols; c++) {
          if (occ[r * cols + c]) continue;
          const px = (c + 0.5) * cellW;
          const X = (px + warp * (py - H / 2) * 0.35) * NOISE; // shear while scrolling fast
          const n =
            Math.sin(X * 1.7 + t * 0.55 + Math.sin(Y * 1.3 - t * 0.31) * 1.6) +
            Math.sin(Y * 2.1 - t * 0.42 + Math.cos(X * 1.1 + t * 0.23) * 1.4) +
            Math.sin((X + Y) * 1.2 + t * 0.2);
          let b = clamp((n / 3 - 0.08) * 1.9, 0, 1);
          b = b * b * boost + lightAt(px, py);
          if (b < 0.06) continue;
          const idx = Math.min(
            RAMP.length - 1,
            Math.floor(b * RAMP.length * 0.8),
          );
          if (idx === 0) continue;
          ctx.globalAlpha = Math.min(1, b * 0.95 + 0.05);
          ctx.fillText(RAMP[idx], px, py);
        }
      }

      // 2) rain, sprites, sparks and spells on top
      for (let k = 0; k < gn; k++) {
        const y = gy[k];
        const row = clamp(Math.floor(y / cellH), 0, rows - 1);
        const s = gh[k] ? hotCol[row] : rowCol[row];
        if (s !== style) {
          style = s;
          ctx.fillStyle = s;
        }
        ctx.globalAlpha = clamp(ga[k], 0, 1);
        ctx.fillText(String.fromCharCode(gc[k]), gx[k], y);
      }
      ctx.globalAlpha = 1;
    };

    raf = requestAnimationFrame(frame);

    return () => {
      cancelAnimationFrame(raf);
      ro.disconnect();
      window.removeEventListener("pointermove", onMove);
      window.removeEventListener("pointerdown", onDown);
      window.removeEventListener("pointerup", onUp);
      window.removeEventListener("pointercancel", onCancel);
      window.removeEventListener("mouseout", onOut);
      window.removeEventListener("blur", onCancel);
    };
  }, [reduced, smoothY, smoothVel]);

  return (
    <canvas
      ref={canvasRef}
      aria-hidden
      className="pointer-events-none absolute left-0 top-0 block"
    />
  );
}
