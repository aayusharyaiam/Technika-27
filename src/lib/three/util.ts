/**
 * Small toolbox shared by the whole 3D world: maths, tileable noise, geometry helpers.
 */
import * as THREE from "three";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";

export const TAU = Math.PI * 2;
export const clamp = (v: number, a = 0, b = 1) => Math.min(b, Math.max(a, v));
export const lerp = (a: number, b: number, t: number) => a + (b - a) * t;
export const smooth = (a: number, b: number, x: number) => {
  const t = clamp((x - a) / (b - a));
  return t * t * (3 - 2 * t);
};
export const hash2 = (x: number, y: number) => {
  const s = Math.sin(x * 127.1 + y * 311.7) * 43758.5453;
  return s - Math.floor(s);
};

/** Quantity helper – phones get roughly half the instances. */
export const qty = (mobile: boolean, n: number) =>
  Math.max(1, Math.round(n * (mobile ? 0.55 : 1)));

export function mulberry32(seed: number) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/* ───────────────────────── noise (optionally tileable) ───────────────────────── */

export interface Noise {
  n2(x: number, y: number, px?: number, py?: number): number;
  fbm(x: number, y: number, oct?: number, px?: number, py?: number): number;
  ridged(x: number, y: number, oct?: number): number;
}

export function makeNoise(seed = 1): Noise {
  const rnd = mulberry32(seed);
  const perm = new Uint16Array(512);
  const p = Array.from({ length: 256 }, (_, i) => i);
  for (let i = 255; i > 0; i--) {
    const j = Math.floor(rnd() * (i + 1));
    const t = p[i];
    p[i] = p[j];
    p[j] = t;
  }
  for (let i = 0; i < 512; i++) perm[i] = p[i & 255];
  const vals = new Float32Array(256);
  for (let i = 0; i < 256; i++) vals[i] = rnd();

  const lat = (ix: number, iy: number, px: number, py: number) => {
    if (px) ix = ((ix % px) + px) % px;
    if (py) iy = ((iy % py) + py) % py;
    return vals[perm[perm[ix & 255] + (iy & 255)]];
  };
  const n2 = (x: number, y: number, px = 0, py = px) => {
    const ix = Math.floor(x);
    const iy = Math.floor(y);
    const fx = x - ix;
    const fy = y - iy;
    const u = fx * fx * (3 - 2 * fx);
    const v = fy * fy * (3 - 2 * fy);
    const a = lat(ix, iy, px, py);
    const b = lat(ix + 1, iy, px, py);
    const c = lat(ix, iy + 1, px, py);
    const d = lat(ix + 1, iy + 1, px, py);
    return a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v;
  };
  const fbm = (x: number, y: number, oct = 4, px = 0, py = px) => {
    let s = 0;
    let a = 0.5;
    let f = 1;
    let tot = 0;
    for (let i = 0; i < oct; i++) {
      s += a * n2(x * f, y * f, px * f, py * f);
      tot += a;
      a *= 0.5;
      f *= 2;
    }
    return s / tot;
  };
  const ridged = (x: number, y: number, oct = 4) => {
    let s = 0;
    let a = 0.5;
    let f = 1;
    let tot = 0;
    for (let i = 0; i < oct; i++) {
      s += a * (1 - Math.abs(n2(x * f, y * f) * 2 - 1));
      tot += a;
      a *= 0.5;
      f *= 2;
    }
    return s / tot;
  };
  return { n2, fbm, ridged };
}

/* ───────────────────────── geometry helpers ───────────────────────── */

const _m = new THREE.Matrix4();
const _v = new THREE.Vector3();
const _q = new THREE.Quaternion();
const _s = new THREE.Vector3();
const _e = new THREE.Euler();

/** Bake a transform into a geometry (and return it, so calls can be chained). */
export function place<T extends THREE.BufferGeometry>(
  g: T,
  x = 0,
  y = 0,
  z = 0,
  rx = 0,
  ry = 0,
  rz = 0,
  sx = 1,
  sy = sx,
  sz = sx,
): T {
  _m.compose(
    _v.set(x, y, z),
    _q.setFromEuler(_e.set(rx, ry, rz)),
    _s.set(sx, sy, sz),
  );
  g.applyMatrix4(_m);
  return g;
}

export function scaleUV<T extends THREE.BufferGeometry>(g: T, su: number, sv: number): T {
  const uv = g.attributes.uv as THREE.BufferAttribute;
  for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * su, uv.getY(i) * sv);
  return g;
}

/** World-aligned box projection UVs (call AFTER the geometry has been placed). */
export function boxUV<T extends THREE.BufferGeometry>(g: T, s: number): T {
  const p = g.attributes.position as THREE.BufferAttribute;
  const n = g.attributes.normal as THREE.BufferAttribute;
  let uv = g.attributes.uv as THREE.BufferAttribute | undefined;
  if (!uv) {
    uv = new THREE.BufferAttribute(new Float32Array(p.count * 2), 2);
    g.setAttribute("uv", uv);
  }
  for (let i = 0; i < p.count; i++) {
    const ax = Math.abs(n.getX(i));
    const ay = Math.abs(n.getY(i));
    const az = Math.abs(n.getZ(i));
    if (ax >= ay && ax >= az) uv.setXY(i, p.getZ(i) * s, p.getY(i) * s);
    else if (ay >= az) uv.setXY(i, p.getX(i) * s, p.getZ(i) * s);
    else uv.setXY(i, p.getX(i) * s, p.getY(i) * s);
  }
  return g;
}

/** Merge geometries that may be a mix of indexed / non-indexed. */
export function merge(list: THREE.BufferGeometry[]): THREE.BufferGeometry {
  const prepared = list.map((g) => {
    const n = g.index ? g.toNonIndexed() : g;
    for (const k of Object.keys(n.attributes)) {
      if (k !== "position" && k !== "normal" && k !== "uv") n.deleteAttribute(k);
    }
    if (!n.attributes.uv) {
      n.setAttribute(
        "uv",
        new THREE.BufferAttribute(new Float32Array(n.attributes.position.count * 2), 2),
      );
    }
    return n;
  });
  const out = mergeGeometries(prepared, false);
  if (!out) throw new Error("mergeGeometries failed");
  return out;
}

const hp = (x: number, y: number, z: number) => {
  const s = Math.sin(x * 127.1 + y * 311.7 + z * 74.7) * 43758.5453;
  return s - Math.floor(s);
};

/** Lumpy, organic distortion. 'radial' pushes from the origin, 'xz' wobbles trunks. */
export function jitter<T extends THREE.BufferGeometry>(
  g: T,
  amt: number,
  seed = 1,
  mode: "radial" | "xz" = "radial",
): T {
  const p = g.attributes.position as THREE.BufferAttribute;
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i);
    const y = p.getY(i);
    const z = p.getZ(i);
    const lump =
      0.5 +
      0.25 * Math.sin(x * 2.3 + seed) * Math.sin(y * 2.9 + seed * 1.7) +
      0.25 * Math.sin(z * 3.1 + seed * 0.7) * Math.sin(x * 3.7 + y * 1.9);
    const k = 1 + (lump - 0.5) * 2 * amt + (hp(x + seed, y, z) - 0.5) * amt * 0.6;
    if (mode === "radial") p.setXYZ(i, x * k, y * k, z * k);
    else p.setXYZ(i, x * k, y, z * k);
  }
  g.computeVertexNormals();
  return g;
}

/** Unit-height conifer: height ≈ 1.2, radius 0.5. Scale per instance. */
export function makePine(): THREE.BufferGeometry {
  const parts: THREE.BufferGeometry[] = [];
  const tiers = 6;
  for (let i = 0; i < tiers; i++) {
    const f = i / tiers;
    const r = 0.5 * (1 - f * 0.7) + 0.06;
    const h = 0.38;
    const c = new THREE.ConeGeometry(r, h, 9, 1, false);
    jitter(c, 0.12, i + 1);
    parts.push(place(c, 0, 0.18 + f * 0.8 + h / 2, 0));
  }
  parts.push(place(new THREE.CylinderGeometry(0.03, 0.05, 0.3, 6), 0, 0.15, 0));
  return merge(parts);
}

/* ───────────────────────── instancing ───────────────────────── */

const _o = new THREE.Object3D();

export function makeInst(
  geo: THREE.BufferGeometry,
  mat: THREE.Material | THREE.Material[],
  count: number,
  shadow = false,
): THREE.InstancedMesh {
  const m = new THREE.InstancedMesh(geo, mat, count);
  m.frustumCulled = false; // instance bounds are not tracked – scenes are distance-culled instead
  m.castShadow = shadow;
  m.receiveShadow = true;
  return m;
}

export function setInst(
  m: THREE.InstancedMesh,
  i: number,
  x: number,
  y: number,
  z: number,
  sx = 1,
  sy = sx,
  sz = sx,
  ry = 0,
  rx = 0,
  rz = 0,
) {
  _o.position.set(x, y, z);
  _o.rotation.set(rx, ry, rz);
  _o.scale.set(sx, sy, sz);
  _o.updateMatrix();
  m.setMatrixAt(i, _o.matrix);
}

/** Height-field mesh. `fn` gets geometry-local x/z. Optional per-vertex colour callback. */
export function terrain(
  w: number,
  d: number,
  sx: number,
  sz: number,
  fn: (x: number, z: number) => number,
  color?: (x: number, y: number, z: number, ny: number) => [number, number, number],
): THREE.BufferGeometry {
  const g = new THREE.PlaneGeometry(w, d, sx, sz);
  g.rotateX(-Math.PI / 2);
  const p = g.attributes.position as THREE.BufferAttribute;
  for (let i = 0; i < p.count; i++) p.setY(i, fn(p.getX(i), p.getZ(i)));
  g.computeVertexNormals();
  if (color) {
    const n = g.attributes.normal as THREE.BufferAttribute;
    const c = new Float32Array(p.count * 3);
    for (let i = 0; i < p.count; i++) {
      const [r, gg, b] = color(p.getX(i), p.getY(i), p.getZ(i), n.getY(i));
      c[i * 3] = r;
      c[i * 3 + 1] = gg;
      c[i * 3 + 2] = b;
    }
    g.setAttribute("color", new THREE.BufferAttribute(c, 3));
  }
  return g;
}
