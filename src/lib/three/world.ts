/**
 * The shape of the journey: five scenes laid out on a line (−z), a camera path that flies
 * through them, and an atmosphere preset per scene that is cross-faded while travelling.
 *
 *  scene index → progress anchor (same values as the old ASCII version, so the chapter
 *  copy in HogwartsScroll still lines up): 0 / 0.23 / 0.44 / 0.65 / 0.91
 */
import * as THREE from "three";
import type { Textures } from "./textures";
import { lerp } from "./util";
import { buildCastleScene } from "./scenes/castle";
import { buildForestScene } from "./scenes/forest";
import { buildPitchScene } from "./scenes/pitch";
import { buildHallScene } from "./scenes/hall";
import { buildExpressScene } from "./scenes/express";

/* ───────────────────────── shared types ───────────────────────── */

export interface Shared {
  uTime: { value: number };
  uFogColor: { value: THREE.Color };
  uFogDensity: { value: number };
  uMoonDir: { value: THREE.Vector3 };
  uMoonColor: { value: THREE.Color };
  uSkyTop: { value: THREE.Color };
  uSkyHor: { value: THREE.Color };
  /** pixels per world unit at depth 1 – drives point-sprite sizes */
  uPx: { value: number };
}

export interface Ctx {
  sh: Shared;
  tex: Textures;
  mobile: boolean;
  /** pool of 6 point lights; a scene owns slots slot..slot+2 */
  lights: THREE.PointLight[];
  /** live camera position (read-only for scenes) */
  cam: THREE.Vector3;
  accent: THREE.Color;
}

export interface SceneModule {
  group: THREE.Group;
  update(t: number, dt: number): void;
}

/* ───────────────────────── atmosphere ───────────────────────── */

export interface Atmos {
  top: THREE.Color;
  hor: THREE.Color;
  moon: THREE.Color;
  hemiS: THREE.Color;
  hemiG: THREE.Color;
  cloudCol: THREE.Color;
  moonDir: THREE.Vector3;
  lightDir: THREE.Vector3;
  fogD: number;
  moonI: number;
  moonSize: number;
  moonGlow: number;
  hemiI: number;
  stars: number;
  clouds: number;
  exposure: number;
  bloom: number;
}

interface AtmInput {
  top: number;
  hor: number;
  moon: number;
  moonI: number;
  moonDir: [number, number, number];
  lightDir?: [number, number, number];
  moonSize: number;
  moonGlow: number;
  fogD: number;
  hemiS: number;
  hemiG: number;
  hemiI: number;
  stars: number;
  clouds: number;
  cloud: number;
  exposure: number;
  bloom: number;
}

function atm(o: AtmInput): Atmos {
  const md = new THREE.Vector3(...o.moonDir).normalize();
  return {
    top: new THREE.Color(o.top),
    hor: new THREE.Color(o.hor),
    moon: new THREE.Color(o.moon),
    hemiS: new THREE.Color(o.hemiS),
    hemiG: new THREE.Color(o.hemiG),
    cloudCol: new THREE.Color(o.cloud),
    moonDir: md,
    lightDir: o.lightDir ? new THREE.Vector3(...o.lightDir).normalize() : md.clone(),
    fogD: o.fogD,
    moonI: o.moonI,
    moonSize: o.moonSize,
    moonGlow: o.moonGlow,
    hemiI: o.hemiI,
    stars: o.stars,
    clouds: o.clouds,
    exposure: o.exposure,
    bloom: o.bloom,
  };
}

export function cloneAtmos(a: Atmos): Atmos {
  return {
    ...a,
    top: a.top.clone(),
    hor: a.hor.clone(),
    moon: a.moon.clone(),
    hemiS: a.hemiS.clone(),
    hemiG: a.hemiG.clone(),
    cloudCol: a.cloudCol.clone(),
    moonDir: a.moonDir.clone(),
    lightDir: a.lightDir.clone(),
  };
}

export function blendAtmos(out: Atmos, a: Atmos, b: Atmos, f: number) {
  out.top.copy(a.top).lerp(b.top, f);
  out.hor.copy(a.hor).lerp(b.hor, f);
  out.moon.copy(a.moon).lerp(b.moon, f);
  out.hemiS.copy(a.hemiS).lerp(b.hemiS, f);
  out.hemiG.copy(a.hemiG).lerp(b.hemiG, f);
  out.cloudCol.copy(a.cloudCol).lerp(b.cloudCol, f);
  out.moonDir.copy(a.moonDir).lerp(b.moonDir, f).normalize();
  out.lightDir.copy(a.lightDir).lerp(b.lightDir, f).normalize();
  out.fogD = lerp(a.fogD, b.fogD, f);
  out.moonI = lerp(a.moonI, b.moonI, f);
  out.moonSize = lerp(a.moonSize, b.moonSize, f);
  out.moonGlow = lerp(a.moonGlow, b.moonGlow, f);
  out.hemiI = lerp(a.hemiI, b.hemiI, f);
  out.stars = lerp(a.stars, b.stars, f);
  out.clouds = lerp(a.clouds, b.clouds, f);
  out.exposure = lerp(a.exposure, b.exposure, f);
  out.bloom = lerp(a.bloom, b.bloom, f);
}

/* ───────────────────────── scene registry ───────────────────────── */

type V3 = [number, number, number];

export interface SceneDef {
  id: string;
  name: string;
  /** scroll progress at which the camera arrives */
  at: number;
  /** camera (local to the scene origin) when arriving and when leaving */
  cam: { from: { p: V3; l: V3 }; to: { p: V3; l: V3 } };
  /** how high the camera arcs while flying on to the next scene */
  liftOut: number;
  atm: Atmos;
  shadow: { focus: V3; size: number };
  build: (ctx: Ctx, origin: THREE.Vector3, slot: number) => SceneModule;
}

/** distance between scene origins along −z */
export const SPACING = 560;

export const SCENES: SceneDef[] = [
  {
    id: "castle",
    name: "Hogwarts, by moonlight",
    at: 0,
    cam: {
      from: { p: [-55, 10, 70], l: [60, 56, -150] },
      to: { p: [-40, 14, -70], l: [85, 62, -150] },
    },
    liftOut: 85,
    atm: atm({
      top: 0x050a1c, hor: 0x1b2a48, moon: 0xaec4f0, moonI: 3.2, moonDir: [-0.5, 0.55, -0.67],
      moonSize: 0.045, moonGlow: 1, fogD: 0.0028, hemiS: 0x3a4f86, hemiG: 0x0a0e16, hemiI: 1.3,
      stars: 1, clouds: 0.9, cloud: 0x24304f, exposure: 1.05, bloom: 0.8,
    }),
    shadow: { focus: [85, 40, -150], size: 140 },
    build: buildCastleScene,
  },
  {
    id: "forest",
    name: "The Forbidden Forest",
    at: 0.23,
    cam: {
      from: { p: [0, 3.6, 40], l: [3, 7, -80] },
      to: { p: [-4, 2.8, -30], l: [18, 6, -80] },
    },
    liftOut: 60,
    atm: atm({
      top: 0x04070d, hor: 0x14262b, moon: 0x9fd0cf, moonI: 2.2, moonDir: [0.4, 0.62, -0.67],
      moonSize: 0.04, moonGlow: 0.5, fogD: 0.0125, hemiS: 0x1d4a48, hemiG: 0x050806, hemiI: 1.2,
      stars: 0.5, clouds: 0.5, cloud: 0x1a2c30, exposure: 1.15, bloom: 1.0,
    }),
    shadow: { focus: [0, 0, -70], size: 100 },
    build: buildForestScene,
  },
  {
    id: "pitch",
    name: "The Quidditch pitch",
    at: 0.44,
    cam: {
      from: { p: [0, 5, 70], l: [-4, 26, -120] },
      to: { p: [-14, 15, -10], l: [10, 28, -110] },
    },
    liftOut: 60,
    atm: atm({
      top: 0x1a1c44, hor: 0x7d5260, moon: 0xffa862, moonI: 4.0, moonDir: [-0.25, 0.12, -0.96],
      lightDir: [0.5, 0.35, 0.8], moonSize: 0.055, moonGlow: 2.0, fogD: 0.0032,
      hemiS: 0x6a6aa8, hemiG: 0x2a2218, hemiI: 1.5, stars: 0.35, clouds: 1.0, cloud: 0x7a5668,
      exposure: 1.0, bloom: 1.0,
    }),
    shadow: { focus: [0, 0, -40], size: 140 },
    build: buildPitchScene,
  },
  {
    id: "hall",
    name: "The Great Hall",
    at: 0.65,
    cam: {
      from: { p: [0, 9, 5], l: [0, 15, -120] },
      to: { p: [0, 12, -60], l: [0, 14, -140] },
    },
    liftOut: 110,
    atm: atm({
      top: 0x03050c, hor: 0x141a2c, moon: 0x8fa6e0, moonI: 1.4, moonDir: [0.2, 0.8, 0.3],
      lightDir: [-0.35, 0.85, 0.25], moonSize: 0.04, moonGlow: 0.6, fogD: 0.008,
      hemiS: 0x34406a, hemiG: 0x2a1c10, hemiI: 1.1, stars: 1.2, clouds: 0.6, cloud: 0x1c2644,
      exposure: 1.25, bloom: 1.25,
    }),
    shadow: { focus: [0, 30, -75], size: 110 },
    build: buildHallScene,
  },
  {
    id: "express",
    name: "The Hogwarts Express",
    at: 0.91,
    cam: {
      from: { p: [-110, 16, 60], l: [-20, 33, -70] },
      to: { p: [10, 29, 6], l: [60, 34, -70] },
    },
    liftOut: 0,
    atm: atm({
      top: 0x050918, hor: 0x1a2a44, moon: 0xc0d2f4, moonI: 3.4, moonDir: [0.5, 0.5, -0.7],
      moonSize: 0.05, moonGlow: 1, fogD: 0.0034, hemiS: 0x3c5890, hemiG: 0x0a1018, hemiI: 1.4,
      stars: 1, clouds: 0.9, cloud: 0x26324f, exposure: 1.05, bloom: 0.95,
    }),
    shadow: { focus: [0, 25, -70], size: 120 },
    build: buildExpressScene,
  },
];

export const originOf = (i: number) => new THREE.Vector3(0, 0, -SPACING * i);

/** progress at which the camera stops dollying in scene i and starts flying to i+1 */
export const holdEnd = (i: number) =>
  i >= SCENES.length - 1 ? SCENES[i].at + 0.06 : SCENES[i].at + (SCENES[i + 1].at - SCENES[i].at) * 0.62;

/* ───────────────────────── camera path ───────────────────────── */

interface Key {
  t: number;
  p: THREE.Vector3;
  l: THREE.Vector3;
  transit: boolean;
  lift: number;
}

export function makePath() {
  const keys: Key[] = [];
  SCENES.forEach((s, i) => {
    const o = originOf(i);
    const last = i === SCENES.length - 1;
    keys.push({
      t: s.at,
      p: new THREE.Vector3(...s.cam.from.p).add(o),
      l: new THREE.Vector3(...s.cam.from.l).add(o),
      transit: false,
      lift: 0,
    });
    keys.push({
      t: holdEnd(i),
      p: new THREE.Vector3(...s.cam.to.p).add(o),
      l: new THREE.Vector3(...s.cam.to.l).add(o),
      transit: !last,
      lift: s.liftOut,
    });
  });
  return {
    keys,
    sample(t: number, pos: THREE.Vector3, look: THREE.Vector3) {
      const first = keys[0];
      const end = keys[keys.length - 1];
      if (t <= first.t) {
        pos.copy(first.p);
        look.copy(first.l);
        return;
      }
      if (t >= end.t) {
        pos.copy(end.p);
        look.copy(end.l);
        return;
      }
      let j = 0;
      while (j < keys.length - 2 && t >= keys[j + 1].t) j++;
      const a = keys[j];
      const b = keys[j + 1];
      const f = (t - a.t) / (b.t - a.t);
      // dolly is nearly linear inside a scene, fly-throughs ease in and out
      const e = lerp(f, f * f * (3 - 2 * f), a.transit ? 0.85 : 0.25);
      pos.lerpVectors(a.p, b.p, e);
      look.lerpVectors(a.l, b.l, e);
      if (a.transit && a.lift) pos.y += a.lift * Math.pow(Math.sin(Math.PI * e), 0.6);
    },
  };
}
