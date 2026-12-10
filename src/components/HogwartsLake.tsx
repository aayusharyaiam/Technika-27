"use client";

import { useEffect, useRef, useState } from "react";
import type { MotionValue } from "motion/react";

/**
 * HogwartsLake
 * ---------------------------------------------------------------------------
 * The black, moonlit lake from the bottom of the Hogwarts Legacy wallpaper,
 * drawn live in a WebGL fragment shader (no libraries, no images).
 *
 *  - Water: perspective plane, drifting swells, fine ripples, black near you,
 *    teal sheen toward the horizon, soft fog.
 *  - Reflections: broken moon glitter column + warm window/lantern streaks
 *    that wobble with the ripples.
 *  - Parallax (3 depth layers):
 *      far   -> moon haze        (moves least)
 *      mid   -> the water itself (real perspective parallax: the camera
 *                                 slides with the mouse and moves forward
 *                                 over the lake as the page scrolls)
 *      near  -> mist banks       (move the most)
 *    Touch devices get a slow idle sway instead of mouse movement.
 *  - Composable: pass `progress` / `pointer` (motion values) to let a parent scene drive the
 *    camera, `paused` to stop rendering while hidden, and `bare` to draw only the water.
 *  - Performance: renders at reduced resolution, ~30fps on touch devices,
 *    pauses off-screen / in background tabs, drops resolution automatically
 *    if frames run slow, and shows one still frame for prefers-reduced-motion.
 *
 * Usage (overlay on the bottom of your castle hero):
 *
 *   <section className="relative h-screen">
 *     <Image src="/hogwarts.jpg" alt="" fill priority className="object-cover" />
 *     <HogwartsLake className="absolute inset-x-0 bottom-0" height="34vh" />
 *   </section>
 *
 * Or place it as its own section right under the image; the top edge fades
 * out, so it blends into whatever is above it.
 */

/* ------------------------------------------------------------------ */
/* Shaders                                                             */
/* ------------------------------------------------------------------ */

const VERT = /* glsl */ `
attribute vec2 a;
void main() { gl_Position = vec4(a, 0.0, 1.0); }
`;

const FRAG = /* glsl */ `
#ifdef GL_FRAGMENT_PRECISION_HIGH
precision highp float;
#else
precision mediump float;
#endif

uniform vec2  uRes;
uniform float uTime;
uniform vec2  uMouse;      // -1..1, smoothed
uniform float uScroll;     // 0..1 while the section crosses the viewport
uniform float uMoonX;      // 0..1 across the width
uniform vec4  uLights[4];  // x, strength, width, unused

float hash(vec2 p) {
  vec3 p3 = fract(vec3(p.xyx) * 0.1031);
  p3 += dot(p3, p3.yzx + 33.33);
  return fract((p3.x + p3.y) * p3.z);
}

float noise(vec2 p) {
  vec2 i = floor(p);
  vec2 f = fract(p);
  f = f * f * (3.0 - 2.0 * f);
  return mix(mix(hash(i), hash(i + vec2(1.0, 0.0)), f.x),
             mix(hash(i + vec2(0.0, 1.0)), hash(i + vec2(1.0, 1.0)), f.x), f.y);
}

float fbm(vec2 p) {
  float v = 0.0;
  float a = 0.5;
  for (int i = 0; i < 3; i++) {
    v += a * noise(p);
    p = p * 2.02 + 11.7;
    a *= 0.5;
  }
  return v;
}

// Water surface height on the plane (x = across, y = depth).
// Phases grow with time, so waves travel toward the viewer.
float height(vec2 p) {
  float t = uTime;
  float h = sin(p.x * 1.1 + p.y * 0.7 + t * 0.45) * 0.35
          + sin(p.x * 2.3 - p.y * 1.6 + t * 0.70) * 0.18;
  h += (fbm(p * vec2(1.4, 2.6) + vec2(t * 0.03, t * 0.10)) - 0.5) * 1.1;
  return h;
}

void main() {
  vec2 uv = gl_FragCoord.xy / uRes;          // y = 0 is the bottom edge
  float asp = uRes.x / uRes.y;
  float t = clamp(1.0 - uv.y, 0.0, 1.0);     // 0 = horizon (top), 1 = nearest water

  // Perspective: depth explodes toward the horizon.
  float tt = t - uMouse.y * 0.015;           // looking up/down nudges the horizon
  float d = 1.0 / (max(tt, 0.0) + 0.07);

  // Camera parallax: slides sideways with the mouse, glides forward on scroll.
  float camX = uMouse.x * 1.2;
  float camZ = uScroll * 9.0;
  vec2 p = vec2((uv.x - 0.5) * asp * d * 2.4 + camX, d * 3.0 + camZ);

  // Surface slope from finite differences.
  float e = 0.07;
  float h0 = height(p);
  vec2 g = vec2(height(p + vec2(e, 0.0)) - h0,
                height(p + vec2(0.0, e)) - h0) / e;
  float amp = 0.18 / (1.0 + d * 0.45);       // calm the far water (less shimmer)
  vec2 s = g * amp;

  // Base: near-black water, faint teal sheen toward the horizon.
  vec3 col = vec3(0.004, 0.010, 0.014);
  float sheen = smoothstep(0.75, 0.0, t);
  float facing = clamp(0.5 + s.y * 5.0, 0.0, 1.0);
  col += vec3(0.030, 0.095, 0.115) * sheen * (0.35 + 1.6 * facing) * 0.4;

  // Low fog hugging the water far away.
  float mist = fbm(vec2(p.x * 0.25 + uTime * 0.015, p.y * 0.12 - uTime * 0.010));
  col += vec3(0.020, 0.060, 0.075) * mist * smoothstep(0.55, 0.0, t) * 0.9;

  // Moon glitter: a column that widens toward you and breaks into dashes.
  float dx = uv.x - (uMoonX - uMouse.x * 0.02) + s.x * 0.3;
  float w = 0.010 + 0.075 * t;
  float path = exp(-(dx * dx) / (w * w));
  float broad = exp(-(dx * dx) / (w * w * 9.0));
  float spark = smoothstep(0.58, 0.92, noise(vec2(p.x * 7.5, p.y * 9.0 + uTime * 0.9)));
  float nearFade = smoothstep(0.08, 0.40, t);
  col += vec3(0.62, 0.78, 0.82) * broad * 0.06 * nearFade;
  col += vec3(0.95, 0.90, 0.86) * path * spark * (0.4 + 0.6 * facing) * (0.35 + 0.65 * t) * 1.35 * nearFade;

  // Window + lantern reflections: warm, vertical, wobbling, flickering.
  vec3 warm = vec3(1.0, 0.60, 0.24);
  float lf = smoothstep(0.02, 0.14, t) * pow(1.0 - t, 1.4);
  for (int i = 0; i < 4; i++) {
    vec4 L = uLights[i];
    float ddx = uv.x - L.x + s.x * 0.35;
    float lw = L.z * (0.7 + 1.4 * t);
    float c = exp(-(ddx * ddx) / (lw * lw));
    float dash = smoothstep(0.35, 0.85, noise(vec2(p.x * 3.0 + float(i) * 7.3, p.y * 5.0 + uTime * 0.6)));
    float fl = 0.78 + 0.22 * sin(uTime * (1.3 + 0.37 * float(i)) + float(i) * 2.1);
    col += warm * c * L.y * fl * (0.10 + 0.90 * dash) * lf * 0.55;
  }

  // Blacker toward the viewer, darker at the edges.
  col *= mix(1.0, 0.45, smoothstep(0.55, 1.0, t));
  float vx = abs(uv.x - 0.5) * 2.0;
  col *= 1.0 - 0.55 * vx * vx * vx;

  // Dither so the dark gradients never band.
  col += (hash(gl_FragCoord.xy) - 0.5) * (1.5 / 255.0);

  gl_FragColor = vec4(max(col, 0.0), 1.0);
}
`;

/* ------------------------------------------------------------------ */
/* Types + helpers                                                     */
/* ------------------------------------------------------------------ */

export type LakeLight = {
  /** 0–1 across the width (same x as the window/lantern in the photo) */
  x: number;
  strength?: number;
  width?: number;
};

export interface HogwartsLakeProps {
  /** Positioning / margins. Height is set with `height` below. */
  className?: string;
  /** Any CSS length. */
  height?: string;
  /** 0–1 across the width; the moon in the wallpaper sits at ~0.56. */
  moonX?: number;
  /** Up to 4 warm reflections. Defaults match the wallpaper. */
  lights?: LakeLight[];
  /** Cap on devicePixelRatio used for rendering. Lower = faster. */
  maxDpr?: number;
  /** Drive the camera from outside: 0–1 scroll progress (default: measured from this element). */
  progress?: MotionValue<number>;
  /** Drive the camera from outside: pointer in −1…1 (default: listens to the window itself). */
  pointer?: { x: MotionValue<number>; y: MotionValue<number> };
  /** Stop rendering while the lake is hidden. */
  paused?: boolean;
  /** Only the water: no haze, mist, vignette or background (for use inside a bigger scene). */
  bare?: boolean;
}

const DEFAULT_LIGHTS: LakeLight[] = [
  { x: 0.245, strength: 1.0, width: 0.016 }, // boathouse lanterns
  { x: 0.345, strength: 0.7, width: 0.014 }, // great tower windows
  { x: 0.47, strength: 0.5, width: 0.012 }, // round tower
  { x: 0.645, strength: 0.8, width: 0.016 }, // east wing windows
];

function compile(gl: WebGLRenderingContext, type: number, src: string) {
  const sh = gl.createShader(type);
  if (!sh) return null;
  gl.shaderSource(sh, src);
  gl.compileShader(sh);
  if (!gl.getShaderParameter(sh, gl.COMPILE_STATUS)) {
    console.error("[HogwartsLake] shader error:", gl.getShaderInfoLog(sh));
    gl.deleteShader(sh);
    return null;
  }
  return sh;
}

function packLights(lights: LakeLight[]) {
  const out = new Float32Array(16);
  for (let i = 0; i < 4; i++) {
    const l = lights[i];
    out[i * 4] = l ? l.x : 0;
    out[i * 4 + 1] = l ? (l.strength ?? 0.8) : 0;
    out[i * 4 + 2] = l ? (l.width ?? 0.015) : 0.015; // never 0 (divides in the shader)
  }
  return out;
}

function move(el: HTMLElement | null, x: number, y: number) {
  if (el)
    el.style.transform = `translate3d(${x.toFixed(1)}px, ${y.toFixed(1)}px, 0)`;
}

/* ------------------------------------------------------------------ */
/* Component                                                           */
/* ------------------------------------------------------------------ */

export default function HogwartsLake({
  className = "",
  height = "clamp(320px, 52vh, 640px)",
  moonX = 0.56,
  lights = DEFAULT_LIGHTS,
  maxDpr = 1.5,
  progress,
  pointer,
  paused = false,
  bare = false,
}: HogwartsLakeProps) {
  const rootRef = useRef<HTMLDivElement>(null);
  const waterRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const hazeRef = useRef<HTMLDivElement>(null);
  const mistFarRef = useRef<HTMLDivElement>(null);
  const mistNearRef = useRef<HTMLDivElement>(null);
  const [fallback, setFallback] = useState(false);

  // Latest props for the render loop, so changing them never restarts WebGL.
  const live = useRef({ moonX, lights, progress, pointer, paused, bare });
  const syncRef = useRef<() => void>(() => {});
  useEffect(() => {
    live.current = { moonX, lights, progress, pointer, paused, bare };
    syncRef.current();
  }, [moonX, lights, progress, pointer, paused, bare]);

  useEffect(() => {
    const root = rootRef.current;
    const canvas = canvasRef.current;
    if (!root || !canvas) return;

    const gl = canvas.getContext("webgl", {
      alpha: false,
      antialias: false,
      depth: false,
      stencil: false,
    });
    if (!gl) {
      setFallback(true);
      return;
    }

    const vs = compile(gl, gl.VERTEX_SHADER, VERT);
    const fs = compile(gl, gl.FRAGMENT_SHADER, FRAG);
    const prog = gl.createProgram();
    if (!vs || !fs || !prog) {
      setFallback(true);
      return;
    }
    gl.attachShader(prog, vs);
    gl.attachShader(prog, fs);
    gl.linkProgram(prog);
    if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) {
      console.error("[HogwartsLake] link error:", gl.getProgramInfoLog(prog));
      setFallback(true);
      return;
    }
    gl.useProgram(prog);

    // One oversized triangle covers the whole canvas.
    const buf = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, buf);
    gl.bufferData(
      gl.ARRAY_BUFFER,
      new Float32Array([-1, -1, 3, -1, -1, 3]),
      gl.STATIC_DRAW,
    );
    const aLoc = gl.getAttribLocation(prog, "a");
    gl.enableVertexAttribArray(aLoc);
    gl.vertexAttribPointer(aLoc, 2, gl.FLOAT, false, 0, 0);

    const U = {
      res: gl.getUniformLocation(prog, "uRes"),
      time: gl.getUniformLocation(prog, "uTime"),
      mouse: gl.getUniformLocation(prog, "uMouse"),
      scroll: gl.getUniformLocation(prog, "uScroll"),
      moon: gl.getUniformLocation(prog, "uMoonX"),
      lights: gl.getUniformLocation(prog, "uLights[0]"),
    };

    const coarse = window.matchMedia("(pointer: coarse)").matches;
    const reduced = window.matchMedia(
      "(prefers-reduced-motion: reduce)",
    ).matches;

    let quality = coarse ? 0.5 : 0.7; // render scale; drops automatically if slow
    const resize = () => {
      const r = Math.min(window.devicePixelRatio || 1, maxDpr) * quality;
      const w = Math.max(2, Math.round(canvas.clientWidth * r));
      const h = Math.max(2, Math.round(canvas.clientHeight * r));
      if (canvas.width !== w || canvas.height !== h) {
        canvas.width = w;
        canvas.height = h;
      }
      gl.viewport(0, 0, canvas.width, canvas.height);
    };

    const mouse = { x: 0, y: 0, tx: 0, ty: 0 };
    let time = reduced ? 14 : 0;
    let scroll = 0;

    const updateParallax = () => {
      const ext = live.current;
      if (ext.progress) {
        scroll = Math.min(1, Math.max(0, ext.progress.get()));
      } else {
        const r = root.getBoundingClientRect();
        const vh = window.innerHeight;
        scroll = Math.min(1, Math.max(0, (vh - r.top) / (vh + r.height)));
      }
      if (ext.bare) return; // no DOM layers to move
      const p = scroll - 0.5;
      const mx = mouse.x;
      move(hazeRef.current, -mx * 6, p * 40); // far: barely moves
      move(waterRef.current, 0, p * 14); // mid: the shader does the real parallax
      move(mistFarRef.current, -mx * 16 + Math.sin(time * 0.045) * 36, -p * 20);
      move(
        mistNearRef.current,
        -mx * 34 + Math.sin(time * 0.03 + 2) * 60,
        -p * 60,
      ); // near: moves most
    };

    const render = () => {
      const { moonX: mX, lights: L } = live.current;
      gl.uniform2f(U.res, canvas.width, canvas.height);
      gl.uniform1f(U.time, time);
      gl.uniform2f(U.mouse, mouse.x, mouse.y);
      gl.uniform1f(U.scroll, scroll);
      gl.uniform1f(U.moon, mX);
      gl.uniform4fv(U.lights, packLights(L));
      gl.drawArrays(gl.TRIANGLES, 0, 3);
    };

    // ---- loop ---------------------------------------------------------
    let raf = 0;
    let running = false;
    let last = 0;
    let ema = coarse ? 33 : 16.7;
    let frames = 0;

    const tick = (now: number) => {
      if (!running) return;
      raf = requestAnimationFrame(tick);

      const gap = last ? now - last : 100; // first frame always draws (else the touch-device throttle below would never start)
      if (coarse && gap < 30) return; // ~30fps on touch devices
      last = now;
      const dtMs = Math.min(gap, 100);
      const dt = dtMs / 1000;
      time += dt;

      // Smooth mouse + a slow idle sway so touch screens still drift.
      const ptr = live.current.pointer;
      if (ptr) {
        // already smoothed (and idle-swayed) by the parent scene
        mouse.x = ptr.x.get();
        mouse.y = ptr.y.get();
      } else {
        const k = Math.min(1, dt * 3.5);
        mouse.x += (mouse.tx + Math.sin(time * 0.17) * 0.22 - mouse.x) * k;
        mouse.y += (mouse.ty - mouse.y) * k;
      }

      updateParallax();
      render();

      // If frames are slow, quietly lower the render resolution.
      ema += (dtMs - ema) * 0.05;
      if (++frames > 90 && ema > (coarse ? 44 : 24) && quality > 0.3) {
        quality *= 0.8;
        frames = 0;
        ema = coarse ? 33 : 16.7;
        resize();
      }
    };

    const start = () => {
      if (running) return;
      running = true;
      last = 0;
      raf = requestAnimationFrame(tick);
    };
    const stop = () => {
      running = false;
      cancelAnimationFrame(raf);
    };

    let visible = false;
    const sync = () => {
      if (reduced) return;
      if (visible && !document.hidden && !live.current.paused) start();
      else stop();
    };
    syncRef.current = sync;

    const drawStill = () => {
      resize();
      updateParallax();
      render();
    };

    const onMove = (e: PointerEvent) => {
      if (e.pointerType === "touch") return;
      mouse.tx = (e.clientX / window.innerWidth) * 2 - 1;
      mouse.ty = (e.clientY / window.innerHeight) * 2 - 1;
    };
    const onLost = (e: Event) => {
      e.preventDefault();
      stop();
      setFallback(true);
    };

    const io = new IntersectionObserver(
      ([entry]) => {
        visible = entry.isIntersecting;
        sync();
      },
      { rootMargin: "120px" },
    );
    const ro = new ResizeObserver(() => (reduced ? drawStill() : resize()));

    io.observe(root);
    ro.observe(canvas);
    document.addEventListener("visibilitychange", sync);
    canvas.addEventListener("webglcontextlost", onLost);
    if (!reduced && !live.current.pointer)
      window.addEventListener("pointermove", onMove, { passive: true });

    resize();
    if (reduced) drawStill();

    return () => {
      syncRef.current = () => {};
      stop();
      io.disconnect();
      ro.disconnect();
      document.removeEventListener("visibilitychange", sync);
      canvas.removeEventListener("webglcontextlost", onLost);
      window.removeEventListener("pointermove", onMove);
      gl.deleteBuffer(buf);
      gl.deleteProgram(prog);
      gl.deleteShader(vs);
      gl.deleteShader(fs);
    };
  }, [maxDpr]);

  const maskTop = "linear-gradient(to bottom, transparent 0%, #000 22%)";

  return (
    <div aria-hidden="true" className={className} style={{ height }}>
      <div
        ref={rootRef}
        className="relative isolate h-full w-full overflow-hidden"
        // Works as an overlay (transparent top) or a standalone section (ink bottom).
        style={
          bare
            ? undefined
            : {
                background:
                  "linear-gradient(to bottom, transparent, #02070b 35%)",
              }
        }
      >
        {/* mid layer: the water */}
        <div
          ref={waterRef}
          className="absolute inset-0 will-change-transform"
          style={{ maskImage: maskTop, WebkitMaskImage: maskTop }}
        >
          <canvas
            ref={canvasRef}
            className={`absolute inset-0 block h-full w-full ${fallback ? "hidden" : ""}`}
          />
        </div>

        {!bare && (
          <>
            {/* far layer: moon haze sitting on the horizon */}
            <div
              ref={hazeRef}
              className="pointer-events-none absolute inset-x-[-10%] top-0 h-3/4 will-change-transform"
              style={{
                background: `radial-gradient(45% 60% at ${moonX * 100}% 0%, rgba(120,190,200,0.16), transparent 70%)`,
              }}
            />

            {/* mist, far bank */}
            <div
              ref={mistFarRef}
              className="pointer-events-none absolute inset-x-[-20%] top-[12%] h-[38%] will-change-transform"
              style={{
                background:
                  "radial-gradient(40% 55% at 28% 50%, rgba(110,165,175,0.09), transparent 70%), radial-gradient(34% 50% at 74% 45%, rgba(110,165,175,0.07), transparent 70%)",
              }}
            />

            {/* mist, near bank (fastest) */}
            <div
              ref={mistNearRef}
              className="pointer-events-none absolute inset-x-[-30%] bottom-[2%] h-[30%] will-change-transform"
              style={{
                background:
                  "radial-gradient(38% 50% at 40% 60%, rgba(70,110,120,0.10), transparent 70%), radial-gradient(30% 45% at 85% 50%, rgba(70,110,120,0.07), transparent 70%)",
              }}
            />

            {/* vignette + black at your feet */}
            <div
              className="pointer-events-none absolute inset-0"
              style={{
                background:
                  "linear-gradient(to top, rgba(0,0,0,0.65), transparent 35%), radial-gradient(120% 90% at 50% 0%, transparent 40%, rgba(0,0,0,0.5) 100%)",
              }}
            />
          </>
        )}
      </div>
    </div>
  );
}
