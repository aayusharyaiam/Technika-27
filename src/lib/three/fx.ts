/**
 * Atmosphere & particle effects. Everything is a small custom shader that reads the shared
 * fog / moon / sky uniforms, so the whole world re-colours itself as you scroll.
 */
import * as THREE from "three";
import type { Shared } from "./world";

const NOISE = /* glsl */ `
float h21(vec2 p){ p = fract(p*vec2(123.34,456.21)); p += dot(p,p+45.32); return fract(p.x*p.y); }
float vn(vec2 p){
  vec2 i = floor(p); vec2 f = fract(p); f = f*f*(3.0-2.0*f);
  return mix(mix(h21(i), h21(i+vec2(1.,0.)), f.x), mix(h21(i+vec2(0.,1.)), h21(i+vec2(1.,1.)), f.x), f.y);
}
float fbm(vec2 p){
  float s = 0.0; float a = 0.5;
  for (int i = 0; i < 5; i++){ s += a*vn(p); p = p*2.03 + vec2(1.7,9.2); a *= 0.5; }
  return s;
}
float h31(vec3 p){ p = fract(p*0.1031); p += dot(p, p.yzx+33.33); return fract((p.x+p.y)*p.z); }
`;

/* ───────────────────────── sky dome ───────────────────────── */

export function makeSky(sh: Shared) {
  const u = {
    uTop: sh.uSkyTop,
    uHor: sh.uSkyHor,
    uMoonDir: sh.uMoonDir,
    uMoonCol: sh.uMoonColor,
    uTime: sh.uTime,
    uCloudCol: { value: new THREE.Color(0x24304f) },
    uStars: { value: 1 },
    uCloud: { value: 1 },
    uMoonSize: { value: 0.045 },
    uMoonGlow: { value: 1 },
  };
  const mat = new THREE.ShaderMaterial({
    uniforms: u,
    side: THREE.BackSide,
    depthWrite: false,
    depthTest: false,
    fog: false,
    vertexShader: /* glsl */ `
      varying vec3 vDir;
      void main(){ vDir = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }
    `,
    fragmentShader: /* glsl */ `
      uniform vec3 uTop, uHor, uMoonDir, uMoonCol, uCloudCol;
      uniform float uTime, uStars, uCloud, uMoonSize, uMoonGlow;
      varying vec3 vDir;
      ${NOISE}
      void main(){
        vec3 d = normalize(vDir);
        float up = clamp(d.y, 0.0, 1.0);
        vec3 col = mix(uHor, uTop, pow(up, 0.5));
        col = mix(col, uHor * 0.55, smoothstep(0.0, -0.25, d.y));

        vec3 m = normalize(uMoonDir);
        float md = dot(d, m);
        float mp = max(md, 0.0);
        float ang = acos(clamp(md, -1.0, 1.0));
        col += uMoonCol * uMoonGlow * (0.5*pow(mp, 90.0) + 0.16*pow(mp, 9.0) + 0.05*pow(mp, 2.0));

        // moon disc with cratered surface
        float disc = 1.0 - smoothstep(uMoonSize*0.93, uMoonSize, ang);
        if (disc > 0.0) {
          vec3 t = normalize(cross(m, vec3(0.0,1.0,0.0)));
          vec3 b = cross(m, t);
          vec2 q = vec2(dot(d, t), dot(d, b)) / sin(uMoonSize);
          float tone = 0.78 + 0.32*fbm(q*3.2 + 4.0) - 0.22*fbm(q*9.0);
          col = mix(col, uMoonCol * 2.2 * tone, disc);
        }

        // drifting cloud deck, silver-lined near the moon
        vec2 cp = d.xz / (d.y + 0.42);
        float cl = fbm(cp*1.6 + vec2(uTime*0.006, uTime*0.002));
        float cd = smoothstep(0.42, 0.78, cl) * smoothstep(-0.02, 0.22, d.y) * uCloud;

        // twinkling stars
        float st = 0.0;
        vec3 sp = d * 260.0;
        float rr = h31(floor(sp));
        if (rr > 0.985) {
          float dd = length(fract(sp) - 0.5);
          st += smoothstep(0.3, 0.0, dd) * (0.6 + 0.4*sin(uTime*(1.5+rr*5.0) + rr*40.0)) * (rr-0.985) * 66.0;
        }
        sp = d * 120.0;
        rr = h31(floor(sp) + 7.0);
        if (rr > 0.994) {
          float dd = length(fract(sp) - 0.5);
          st += smoothstep(0.34, 0.0, dd) * (0.7 + 0.3*sin(uTime*(1.0+rr*3.0) + rr*90.0)) * 1.6;
        }
        st *= smoothstep(0.02, 0.3, d.y) * uStars * (1.0 - cd) * (1.0 - clamp(mp*mp*mp*1.2, 0.0, 1.0));
        col += vec3(0.8, 0.88, 1.0) * st * 1.3;

        vec3 cc = mix(uCloudCol, uMoonCol * 0.9, pow(mp, 5.0) * 0.8);
        col = mix(col, cc, cd * 0.85);
        col += (h21(gl_FragCoord.xy) - 0.5) / 255.0;
        gl_FragColor = vec4(col, 1.0);
      }
    `,
  });
  const mesh = new THREE.Mesh(new THREE.SphereGeometry(1500, 48, 24), mat);
  mesh.renderOrder = -100;
  mesh.frustumCulled = false;
  return { mesh, u };
}

/* ───────────────────────── water ───────────────────────── */

export function makeWater(sh: Shared, o: { size: number; deep: number; y?: number }) {
  const mat = new THREE.ShaderMaterial({
    uniforms: {
      uTime: sh.uTime,
      uFog: sh.uFogColor,
      uFogD: sh.uFogDensity,
      uTop: sh.uSkyTop,
      uHor: sh.uSkyHor,
      uMoonDir: sh.uMoonDir,
      uMoonCol: sh.uMoonColor,
      uDeep: { value: new THREE.Color(o.deep) },
    },
    transparent: true,
    depthWrite: false,
    vertexShader: /* glsl */ `
      varying vec3 vW; varying float vD;
      void main(){
        vec4 w = modelMatrix * vec4(position, 1.0);
        vW = w.xyz;
        vec4 mv = viewMatrix * w;
        vD = -mv.z;
        gl_Position = projectionMatrix * mv;
      }
    `,
    fragmentShader: /* glsl */ `
      uniform float uTime, uFogD;
      uniform vec3 uFog, uTop, uHor, uMoonDir, uMoonCol, uDeep;
      varying vec3 vW; varying float vD;
      ${NOISE}
      float hgt(vec2 p, float t){
        return vn(p*0.9 + vec2(t*0.05, t*0.03))*0.5
             + vn(p*2.3 - vec2(t*0.07, -t*0.04))*0.3
             + vn(p*5.7 + vec2(t*0.11, t*0.09))*0.2;
      }
      void main(){
        vec2 p = vW.xz * 0.08;
        float e = 0.06;
        float h0 = hgt(p, uTime);
        float hx = hgt(p + vec2(e, 0.0), uTime);
        float hz = hgt(p + vec2(0.0, e), uTime);
        float k = 3.0 * exp(-vD * 0.004);          // ripples flatten into the distance
        vec3 N = normalize(vec3((h0-hx)*k, 1.0, (h0-hz)*k));
        vec3 V = normalize(cameraPosition - vW);
        float F = 0.03 + 0.97*pow(1.0 - max(dot(N, V), 0.0), 5.0);
        vec3 R = reflect(-V, N);
        vec3 sky = mix(uHor, uTop, pow(clamp(R.y, 0.0, 1.0), 0.5));
        vec3 m = normalize(uMoonDir);
        float rm = max(dot(R, m), 0.0);
        float spec = pow(rm, 900.0)*6.0 + pow(rm, 60.0)*0.35;
        vec3 col = mix(uDeep, sky, F) + uMoonCol * spec;
        float alpha = mix(0.93, 0.55, F);
        float fog = 1.0 - exp(-pow(uFogD * vD, 2.0));
        col = mix(col, uFog, fog);
        alpha = mix(alpha, 1.0, fog);
        gl_FragColor = vec4(col, alpha);
      }
    `,
  });
  const mesh = new THREE.Mesh(new THREE.PlaneGeometry(o.size, o.size, 1, 1).rotateX(-Math.PI / 2), mat);
  mesh.position.y = o.y ?? 0;
  mesh.renderOrder = 1;
  return mesh;
}

/* ───────────────────────── scrolling mist planes ───────────────────────── */

export function makeMist(
  sh: Shared,
  cloud: THREE.Texture,
  o: {
    size: number;
    y: number;
    color: [number, number, number];
    opacity: number;
    rep?: number;
    speed?: [number, number];
  },
) {
  const mat = new THREE.ShaderMaterial({
    uniforms: {
      uMap: { value: cloud },
      uOff: { value: new THREE.Vector2() },
      uRep: { value: o.rep ?? 2 },
      uOp: { value: o.opacity },
      uCol: { value: new THREE.Color(o.color[0], o.color[1], o.color[2]) },
      uFog: sh.uFogColor,
      uFogD: sh.uFogDensity,
    },
    transparent: true,
    depthWrite: false,
    side: THREE.DoubleSide,
    vertexShader: /* glsl */ `
      varying vec2 vUv; varying float vD;
      void main(){
        vUv = uv;
        vec4 mv = modelViewMatrix * vec4(position, 1.0);
        vD = -mv.z;
        gl_Position = projectionMatrix * mv;
      }
    `,
    fragmentShader: /* glsl */ `
      uniform sampler2D uMap; uniform vec2 uOff; uniform float uRep, uOp, uFogD; uniform vec3 uCol, uFog;
      varying vec2 vUv; varying float vD;
      void main(){
        float n = smoothstep(0.32, 0.8, texture2D(uMap, vUv*uRep + uOff).r);
        float e = min(min(vUv.x, 1.0-vUv.x), min(vUv.y, 1.0-vUv.y));
        float edge = smoothstep(0.0, 0.3, e);
        float nearFade = smoothstep(3.0, 24.0, vD);
        float fog = 1.0 - exp(-pow(uFogD * vD, 2.0));
        vec3 c = mix(uCol, uFog, fog * 0.5);
        gl_FragColor = vec4(c, n * edge * nearFade * uOp * (1.0 - fog*0.6));
      }
    `,
  });
  const mesh = new THREE.Mesh(new THREE.PlaneGeometry(o.size, o.size).rotateX(-Math.PI / 2), mat);
  mesh.position.y = o.y;
  mesh.renderOrder = 3;
  mesh.frustumCulled = false;
  const sp = o.speed ?? [0.004, 0.0015];
  const off = mat.uniforms.uOff.value as THREE.Vector2;
  return {
    mesh,
    update(dt: number) {
      off.x += sp[0] * dt;
      off.y += sp[1] * dt;
    },
  };
}

/* ───────────────────────── god-ray shaft ───────────────────────── */

export function makeShaft(
  w: number,
  h: number,
  color: [number, number, number],
  opacity: number,
): THREE.Mesh {
  const mat = new THREE.ShaderMaterial({
    uniforms: {
      uCol: { value: new THREE.Color(color[0], color[1], color[2]) },
      uOp: { value: opacity },
      uSeed: { value: Math.random() * 20 },
      uTime: { value: 0 },
    },
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    side: THREE.DoubleSide,
    vertexShader: /* glsl */ `
      varying vec2 vUv; varying float vD;
      void main(){ vUv = uv; vec4 mv = modelViewMatrix*vec4(position,1.0); vD = -mv.z; gl_Position = projectionMatrix*mv; }
    `,
    fragmentShader: /* glsl */ `
      uniform vec3 uCol; uniform float uOp, uSeed, uTime;
      varying vec2 vUv; varying float vD;
      ${NOISE}
      void main(){
        float x = abs(vUv.x - 0.5) * 2.0;
        float a = pow(1.0 - x, 2.0) * smoothstep(0.0, 0.12, vUv.y) * pow(vUv.y, 1.4);
        a *= 0.65 + 0.35*vn(vec2(vUv.x*5.0 + uSeed, uTime*0.08 + vUv.y*2.0));
        a *= smoothstep(2.0, 20.0, vD);
        gl_FragColor = vec4(uCol, a * uOp);
      }
    `,
  });
  const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), mat);
  m.renderOrder = 5;
  m.frustumCulled = false;
  return m;
}

/* ───────────────────────── GPU fliers (fireflies, dust, wisps, motes) ───────────────────────── */

export interface FlierOpts {
  count: number;
  box: [number, number, number];
  center: [number, number, number];
  color: [number, number, number];
  size: number;
  speed?: number;
  rise?: number;
  blink?: number;
  follow?: boolean;
  seed?: number;
}

export function makeFliers(sh: Shared, o: FlierOpts) {
  const n = o.count;
  const pos = new Float32Array(n * 3);
  const seed = new Float32Array(n * 4);
  let s = (o.seed ?? 1) * 9301 + 49297;
  const rnd = () => {
    s = (s * 9301 + 49297) % 233280;
    return s / 233280;
  };
  for (let i = 0; i < n; i++) {
    pos[i * 3] = rnd();
    pos[i * 3 + 1] = rnd();
    pos[i * 3 + 2] = rnd();
    seed[i * 4] = rnd();
    seed[i * 4 + 1] = rnd();
    seed[i * 4 + 2] = rnd();
    seed[i * 4 + 3] = rnd();
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.BufferAttribute(pos, 3));
  g.setAttribute("aSeed", new THREE.BufferAttribute(seed, 4));
  const uCenter = { value: new THREE.Vector3(...o.center) };
  const mat = new THREE.ShaderMaterial({
    uniforms: {
      uTime: sh.uTime,
      uPx: sh.uPx,
      uFogD: sh.uFogDensity,
      uBox: { value: new THREE.Vector3(...o.box) },
      uOrigin: { value: new THREE.Vector3(...o.center) },
      uCenter,
      uColor: { value: new THREE.Color(o.color[0], o.color[1], o.color[2]) },
      uSize: { value: o.size },
      uSpeed: { value: o.speed ?? 1 },
      uRise: { value: o.rise ?? 0 },
      uBlink: { value: o.blink ?? 0 },
    },
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    vertexShader: /* glsl */ `
      attribute vec4 aSeed;
      uniform float uTime, uSpeed, uRise, uBlink, uSize, uPx;
      uniform vec3 uBox, uOrigin, uCenter;
      varying float vA; varying float vD;
      void main(){
        float s = aSeed.x * 6.2831853;
        float k = aSeed.y;
        float T = uTime * uSpeed;
        vec3 p0 = uOrigin + (position - 0.5) * uBox;
        p0.x += sin(T*(0.35 + k*0.5) + s)*2.2 + sin(T*1.3 + s*2.0)*0.6;
        p0.z += cos(T*(0.3 + k*0.45) + s*1.7)*2.2;
        p0.y += sin(T*(0.5 + k*0.4) + s*1.3)*1.0 + uRise*T*(0.4 + k*0.6);
        vec3 q = mod(p0 - uCenter + uBox*0.5, uBox) - uBox*0.5;
        vec3 w = uCenter + q;
        vec3 e = abs(q) / (uBox*0.5);
        float edge = 1.0 - smoothstep(0.72, 1.0, max(e.x, max(e.y, e.z)));
        float tw = mix(1.0, pow(max(sin(T*(1.0 + k*2.0)*1.3 + s*3.0), 0.0), 2.0), uBlink);
        vA = edge * tw * (0.55 + 0.45*aSeed.z);
        vec4 mv = viewMatrix * vec4(w, 1.0);
        vD = -mv.z;
        gl_Position = projectionMatrix * mv;
        gl_PointSize = clamp(uSize * (0.6 + aSeed.w*0.8) * uPx / max(vD, 0.1), 1.0, 90.0);
      }
    `,
    fragmentShader: /* glsl */ `
      uniform vec3 uColor; uniform float uFogD;
      varying float vA; varying float vD;
      void main(){
        float d = length(gl_PointCoord - 0.5) * 2.0;
        float a = pow(max(1.0 - d, 0.0), 2.2) + 0.8*pow(max(1.0 - d, 0.0), 8.0);
        float fog = 1.0 - exp(-pow(uFogD * vD, 2.0));
        gl_FragColor = vec4(uColor, a * vA * (1.0 - fog));
      }
    `,
  });
  const points = new THREE.Points(g, mat);
  points.frustumCulled = false;
  points.renderOrder = 6;
  return {
    points,
    setCenter(v: THREE.Vector3) {
      uCenter.value.copy(v);
    },
  };
}

/* ───────────────────────── CPU particles (steam, sparks, glows) ───────────────────────── */

export interface PartOpts {
  additive?: boolean;
  soft?: number;
  core?: number;
}

export class Particles {
  readonly points: THREE.Points;
  private n: number;
  private pos: Float32Array;
  private size: Float32Array;
  private alpha: Float32Array;
  private col: Float32Array;
  private vel: Float32Array;
  private life: Float32Array;
  private maxLife: Float32Array;
  private s0: Float32Array;
  private gr: Float32Array;
  private a0: Float32Array;
  private head = 0;
  private aPos: THREE.BufferAttribute;
  private aSize: THREE.BufferAttribute;
  private aAlpha: THREE.BufferAttribute;
  private aCol: THREE.BufferAttribute;

  constructor(sh: Shared, n: number, o: PartOpts = {}) {
    this.n = n;
    this.pos = new Float32Array(n * 3);
    this.size = new Float32Array(n);
    this.alpha = new Float32Array(n);
    this.col = new Float32Array(n * 3);
    this.vel = new Float32Array(n * 3);
    this.life = new Float32Array(n);
    this.maxLife = new Float32Array(n);
    this.s0 = new Float32Array(n);
    this.gr = new Float32Array(n);
    this.a0 = new Float32Array(n);
    this.aPos = new THREE.BufferAttribute(this.pos, 3).setUsage(THREE.DynamicDrawUsage);
    this.aSize = new THREE.BufferAttribute(this.size, 1).setUsage(THREE.DynamicDrawUsage);
    this.aAlpha = new THREE.BufferAttribute(this.alpha, 1).setUsage(THREE.DynamicDrawUsage);
    this.aCol = new THREE.BufferAttribute(this.col, 3).setUsage(THREE.DynamicDrawUsage);
    const g = new THREE.BufferGeometry();
    g.setAttribute("position", this.aPos);
    g.setAttribute("aSize", this.aSize);
    g.setAttribute("aAlpha", this.aAlpha);
    g.setAttribute("aCol", this.aCol);
    const additive = o.additive !== false;
    const mat = new THREE.ShaderMaterial({
      uniforms: {
        uPx: sh.uPx,
        uFog: sh.uFogColor,
        uFogD: sh.uFogDensity,
        uAdd: { value: additive ? 1 : 0 },
        uSoft: { value: o.soft ?? 2 },
        uCore: { value: o.core ?? 0 },
      },
      transparent: true,
      depthWrite: false,
      blending: additive ? THREE.AdditiveBlending : THREE.NormalBlending,
      vertexShader: /* glsl */ `
        attribute float aSize; attribute float aAlpha; attribute vec3 aCol;
        uniform float uPx;
        varying float vA; varying vec3 vC; varying float vD;
        void main(){
          vec4 mv = modelViewMatrix * vec4(position, 1.0);
          vD = -mv.z;
          gl_Position = projectionMatrix * mv;
          gl_PointSize = clamp(aSize * uPx / max(vD, 0.1), 0.0, 420.0);
          vA = aAlpha; vC = aCol;
        }
      `,
      fragmentShader: /* glsl */ `
        uniform float uAdd, uSoft, uCore, uFogD; uniform vec3 uFog;
        varying float vA; varying vec3 vC; varying float vD;
        void main(){
          float d = length(gl_PointCoord - 0.5) * 2.0;
          float k = max(1.0 - d, 0.0);
          float a = pow(k, uSoft) + uCore * pow(k, 10.0);
          float fog = 1.0 - exp(-pow(uFogD * vD, 2.0));
          if (uAdd > 0.5) gl_FragColor = vec4(vC, a * vA * (1.0 - fog));
          else gl_FragColor = vec4(mix(vC, uFog, fog), a * vA);
        }
      `,
    });
    this.points = new THREE.Points(g, mat);
    this.points.frustumCulled = false;
    this.points.renderOrder = 6;
  }

  emit(
    x: number, y: number, z: number,
    vx: number, vy: number, vz: number,
    life: number, size: number, grow: number,
    r: number, g: number, b: number, a = 1,
  ) {
    const i = this.head;
    this.head = (this.head + 1) % this.n;
    this.pos[i * 3] = x; this.pos[i * 3 + 1] = y; this.pos[i * 3 + 2] = z;
    this.vel[i * 3] = vx; this.vel[i * 3 + 1] = vy; this.vel[i * 3 + 2] = vz;
    this.life[i] = this.maxLife[i] = life;
    this.s0[i] = size; this.gr[i] = grow; this.a0[i] = a;
    this.col[i * 3] = r; this.col[i * 3 + 1] = g; this.col[i * 3 + 2] = b;
  }

  /** Manual mode: drive particle i directly (candles, lamps, glows). Call touch() afterwards. */
  set(i: number, x: number, y: number, z: number, size: number, alpha: number, r: number, g: number, b: number) {
    this.pos[i * 3] = x; this.pos[i * 3 + 1] = y; this.pos[i * 3 + 2] = z;
    this.size[i] = size; this.alpha[i] = alpha;
    this.col[i * 3] = r; this.col[i * 3 + 1] = g; this.col[i * 3 + 2] = b;
  }

  touch() {
    this.aPos.needsUpdate = this.aSize.needsUpdate = this.aAlpha.needsUpdate = this.aCol.needsUpdate = true;
  }

  update(dt: number, drag = 0, gravity = 0, wx = 0, wz = 0) {
    const k = Math.max(0, 1 - drag * dt);
    for (let i = 0; i < this.n; i++) {
      if (this.life[i] <= 0) {
        if (this.maxLife[i] > 0) { this.size[i] = 0; this.alpha[i] = 0; this.maxLife[i] = 0; }
        continue;
      }
      this.life[i] -= dt;
      const f = 1 - Math.max(this.life[i], 0) / this.maxLife[i];
      const j = i * 3;
      this.vel[j] = this.vel[j] * k + wx * dt;
      this.vel[j + 1] = this.vel[j + 1] * k + gravity * dt;
      this.vel[j + 2] = this.vel[j + 2] * k + wz * dt;
      this.pos[j] += this.vel[j] * dt;
      this.pos[j + 1] += this.vel[j + 1] * dt;
      this.pos[j + 2] += this.vel[j + 2] * dt;
      this.size[i] = this.s0[i] + this.gr[i] * f;
      this.alpha[i] = this.a0[i] * Math.min(1, f * 8) * (1 - f);
    }
    this.touch();
  }

  dispose() {
    this.points.geometry.dispose();
    (this.points.material as THREE.Material).dispose();
  }
}
