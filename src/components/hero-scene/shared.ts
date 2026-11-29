import * as THREE from "three";
import type { House } from "@/lib/houses";

export type Palette = {
  /** Brightest tone (spell cores, moon tint). */
  core: string;
  /** Saturated house colour. */
  edge: string;
  /** Soft accent used for glows and rune lines. */
  glow: string;
};

export const PALETTES: Record<House, Palette> = {
  default: { core: "#fff4d0", edge: "#d4a24c", glow: "#f5c66b" },
  gryffindor: { core: "#ffe2a8", edge: "#c1272d", glow: "#f0a830" },
  slytherin: { core: "#dcffe9", edge: "#1f8a4c", glow: "#9fd8b4" },
  ravenclaw: { core: "#e2ecff", edge: "#2f5fc4", glow: "#c9a36a" },
  hufflepuff: { core: "#fff6cc", edge: "#e8b923", glow: "#f7d774" },
};

export const WINDOW_LIGHT = "#ffc46b";
export const PATRONUS = "#cfe9ff";

/** Mutable inputs written by DOM listeners and read inside useFrame. */
export const input = {
  /** Pointer in normalised device coords (-1..1). */
  ndcX: 0,
  ndcY: 0,
  movedAt: 0,
  /** 0 → 1 as the visitor scrolls through the hero's fly-through track. */
  scroll: 0,
  /** Incremented on every click inside the hero (drives the Lumos burst). */
  clickId: 0,
  clickX: 0,
  clickY: 0,
};

export const CAM_Z = 9;
export const FOV = 45;
const TAN = Math.tan(THREE.MathUtils.degToRad(FOV / 2));

/** Convert a screen anchor (fractions, y from top) at depth z into world space, for the resting camera. */
export function place(sx: number, sy: number, z: number, aspect: number): [number, number, number] {
  const h = 2 * (CAM_Z - z) * TAN;
  return [(sx - 0.5) * h * aspect, (0.5 - sy) * h, z];
}

export function frustumAt(z: number, aspect: number) {
  const h = 2 * (CAM_Z - z) * TAN;
  return { w: h * aspect, h };
}

/** Deterministic PRNG so geometry generation stays pure across renders. */
export function rng(seed: number) {
  return () => {
    seed |= 0;
    seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Frame-rate independent damping factor. */
export const damp = (dt: number, lambda = 4) => 1 - Math.exp(-lambda * dt);

export const smooth = (a: number, b: number, v: number) => {
  const t = Math.min(1, Math.max(0, (v - a) / (b - a)));
  return t * t * (3 - 2 * t);
};

export function canvasTexture(
  width: number,
  height: number,
  draw: (ctx: CanvasRenderingContext2D, w: number, h: number) => void,
) {
  const c = document.createElement("canvas");
  c.width = width;
  c.height = height;
  draw(c.getContext("2d")!, width, height);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  return tex;
}

let glow: THREE.Texture | null = null;
/** Soft white radial glow, tinted by the material colour. */
export function glowTexture() {
  glow ??= canvasTexture(128, 128, (ctx) => {
    const g = ctx.createRadialGradient(64, 64, 0, 64, 64, 64);
    g.addColorStop(0, "rgba(255,255,255,1)");
    g.addColorStop(0.2, "rgba(255,255,255,0.6)");
    g.addColorStop(0.5, "rgba(255,255,255,0.15)");
    g.addColorStop(1, "rgba(255,255,255,0)");
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, 128, 128);
  });
  return glow;
}

/** Shared soft-dot fragment shader for additive particle systems. */
export const dotFragment = /* glsl */ `
  uniform vec3 uColor;
  uniform vec3 uCore;
  varying float vAlpha;
  void main() {
    float d = length(gl_PointCoord - 0.5);
    float a = pow(max(0.0, 1.0 - d * 2.0), 2.2) * vAlpha;
    vec3 c = mix(uColor, uCore, smoothstep(0.25, 0.0, d));
    gl_FragColor = vec4(c * a, a);
  }
`;
