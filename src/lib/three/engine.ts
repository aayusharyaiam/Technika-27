/**
 * ThreeEngine – drives the whole 3D world.
 *
 *  • progress (0‒1) → camera position on a cinematic path through five scenes + a blended
 *    atmosphere (sky, fog, moon, exposure, bloom)
 *  • pointer / touch / gyro → lateral camera parallax; the cursor carries a "wand light";
 *    clicks release a burst of sparks
 *  • HDR pipeline: MSAA render target → bloom → ACES tone mapping → grade/vignette/grain
 *  • scenes are built one per tick after the first frame, culled by distance, and the pixel
 *    ratio drops by itself if the GPU can't keep up
 */
import * as THREE from "three";
import { EffectComposer } from "three/examples/jsm/postprocessing/EffectComposer.js";
import { RenderPass } from "three/examples/jsm/postprocessing/RenderPass.js";
import { UnrealBloomPass } from "three/examples/jsm/postprocessing/UnrealBloomPass.js";
import { ShaderPass } from "three/examples/jsm/postprocessing/ShaderPass.js";
import { OutputPass } from "three/examples/jsm/postprocessing/OutputPass.js";
import { Textures } from "./textures";
import { Particles, makeFliers, makeSky } from "./fx";
import {
  SCENES, SPACING, blendAtmos, cloneAtmos, holdEnd, makePath, originOf,
  type Atmos, type Ctx, type SceneModule, type Shared,
} from "./world";
import { clamp, smooth } from "./util";

export type RGB = [number, number, number];

export interface EngineOpts {
  mobile: boolean;
  reducedMotion: boolean;
  accent?: RGB;
  onReady?: () => void;
}

const FinishShader = {
  uniforms: {
    tDiffuse: { value: null as THREE.Texture | null },
    uTime: { value: 0 },
    uVig: { value: 0.55 },
    uGrain: { value: 0.035 },
    uAb: { value: 0.0025 },
    uRes: { value: new THREE.Vector2(1, 1) },
  },
  vertexShader: /* glsl */ `
    varying vec2 vUv;
    void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }
  `,
  fragmentShader: /* glsl */ `
    uniform sampler2D tDiffuse; uniform float uTime, uVig, uGrain, uAb; uniform vec2 uRes;
    varying vec2 vUv;
    float hash(vec2 p){ p = fract(p*vec2(443.897,441.423)); p += dot(p, p.yx+19.19); return fract((p.x+p.y)*p.x); }
    void main(){
      vec2 c = vUv - 0.5;
      float d = dot(c, c);
      vec2 off = c * d * uAb * 6.0;
      vec3 col = vec3(texture2D(tDiffuse, vUv + off).r, texture2D(tDiffuse, vUv).g, texture2D(tDiffuse, vUv - off).b);
      col *= 1.0 - uVig * smoothstep(0.1, 0.6, d * 2.0);
      float l = dot(col, vec3(0.299, 0.587, 0.114));
      col = mix(col * vec3(0.94, 0.99, 1.08), col * vec3(1.06, 1.0, 0.94), smoothstep(0.15, 0.7, l));
      float n = hash(vUv * uRes + fract(uTime) * 57.0) - 0.5;
      col += n * uGrain * (1.0 - l * 0.6);
      gl_FragColor = vec4(col, 1.0);
    }
  `,
};

export class ThreeEngine {
  private renderer: THREE.WebGLRenderer;
  private scene = new THREE.Scene();
  private camera = new THREE.PerspectiveCamera(52, 1, 0.5, 2200);
  private composer: EffectComposer;
  private bloom: UnrealBloomPass;
  private finish: ShaderPass;
  private sky: ReturnType<typeof makeSky>;
  private hemi = new THREE.HemisphereLight(0xffffff, 0x000000, 1);
  private moon = new THREE.DirectionalLight(0xffffff, 1);
  private pool: THREE.PointLight[] = [];
  private wand: THREE.PointLight;
  private sparks: Particles;
  private dust: ReturnType<typeof makeFliers>;
  private sh: Shared;
  private ctx: Ctx;
  private tex: Textures;
  private mods: Array<SceneModule | null> = SCENES.map(() => null);
  private path = makePath();
  private atm: Atmos = cloneAtmos(SCENES[0].atm);
  private accent = new THREE.Color(0xffc060);

  private raf = 0;
  private active = false;
  private last = 0;
  private time = 0;
  private tscale = 1;
  private sway = 1;
  private p = 0;
  private pPrev = 0;
  private vel = 0;
  private fov = 52;
  private w = 1;
  private h = 1;
  private baseDpr = 1;
  private q = 1;
  private frames = 0;
  private total = 0;
  private accDt = 0;
  private inited = false;
  private readyFired = false;
  private buildTimer = 0;
  private shadowIdx = -1;

  // input
  private tx = 0;
  private ty = 0;
  private px = 0;
  private py = 0;
  private tiltX = 0;
  private tiltY = 0;
  private ptrX = 0;
  private ptrY = 0;
  private pointerOn = false;
  private moved = 0;
  private wandK = 0;

  // scratch
  private tp = new THREE.Vector3();
  private tl = new THREE.Vector3();
  private cp = new THREE.Vector3();
  private cl = new THREE.Vector3();
  private v1 = new THREE.Vector3();
  private v2 = new THREE.Vector3();
  private v3 = new THREE.Vector3();

  constructor(private canvas: HTMLCanvasElement, private opts: EngineOpts) {
    const mobile = opts.mobile;
    this.renderer = new THREE.WebGLRenderer({
      canvas,
      antialias: false, // MSAA lives on the composer's render target
      powerPreference: "high-performance",
      stencil: false,
    });
    const r = this.renderer;
    r.setClearColor(0x080808, 1);
    r.toneMapping = THREE.ACESFilmicToneMapping;
    r.toneMappingExposure = 1;
    r.shadowMap.enabled = !mobile;
    r.shadowMap.type = THREE.PCFSoftShadowMap;
    r.localClippingEnabled = true;
    canvas.addEventListener("webglcontextlost", (e) => e.preventDefault());

    this.tscale = opts.reducedMotion ? 0.25 : 1;
    this.sway = opts.reducedMotion ? 0 : 1;
    if (opts.accent) this.setAccent(opts.accent);

    this.scene.fog = new THREE.FogExp2(0x0d1424, 0.003);

    this.sh = {
      uTime: { value: 0 },
      uFogColor: { value: new THREE.Color(0x0d1424) },
      uFogDensity: { value: 0.003 },
      uMoonDir: { value: new THREE.Vector3(0, 1, 0) },
      uMoonColor: { value: new THREE.Color(1, 1, 1) },
      uSkyTop: { value: new THREE.Color() },
      uSkyHor: { value: new THREE.Color() },
      uPx: { value: 800 },
    };
    this.sky = makeSky(this.sh);
    this.scene.add(this.sky.mesh);

    /* lights */
    this.scene.add(this.hemi);
    this.moon.castShadow = !mobile;
    if (!mobile) {
      this.moon.shadow.mapSize.set(2048, 2048);
      this.moon.shadow.camera.near = 1;
      this.moon.shadow.camera.far = 600;
      this.moon.shadow.bias = -0.0004;
      this.moon.shadow.normalBias = 0.8;
    }
    this.scene.add(this.moon, this.moon.target);
    for (let i = 0; i < 6; i++) {
      const l = new THREE.PointLight(0xffffff, 0, 50, 2);
      this.pool.push(l);
      this.scene.add(l);
    }
    this.wand = new THREE.PointLight(this.accent, 0, 45, 2);
    this.scene.add(this.wand);

    /* ambient particles that follow the camera + click sparks */
    this.dust = makeFliers(this.sh, {
      count: mobile ? 120 : 260, box: [90, 50, 90], center: [0, 0, 0],
      color: [0.35, 0.45, 0.75], size: 0.16, speed: 0.5, rise: 0.1, follow: true, seed: 99,
    });
    this.scene.add(this.dust.points);
    this.sparks = new Particles(this.sh, 360, { soft: 2, core: 1 });
    this.scene.add(this.sparks.points);

    /* post-processing */
    this.composer = new EffectComposer(r);
    this.composer.addPass(new RenderPass(this.scene, this.camera));
    this.bloom = new UnrealBloomPass(new THREE.Vector2(256, 256), 0.8, 0.6, 0.9);
    this.composer.addPass(this.bloom);
    this.composer.addPass(new OutputPass());
    this.finish = new ShaderPass(FinishShader);
    this.composer.addPass(this.finish);
    if (!mobile) {
      this.composer.renderTarget1.samples = 4;
      this.composer.renderTarget2.samples = 4;
    }

    /* world */
    this.tex = new Textures(mobile ? 256 : 512);
    this.ctx = {
      sh: this.sh, tex: this.tex, mobile, lights: this.pool,
      cam: this.camera.position, accent: this.accent,
    };
    this.buildScene(0);
    this.applyAtmosphere(0);
  }

  /* ───────────────────────── public API ───────────────────────── */

  resize(w: number, h: number, dpr: number) {
    this.w = Math.max(1, w);
    this.h = Math.max(1, h);
    this.baseDpr = Math.min(dpr, this.opts.mobile ? 1.5 : 2);
    this.applySize();
  }

  setProgress(p: number) {
    this.p = clamp(p);
  }

  setActive(on: boolean) {
    if (on && !this.raf) {
      this.active = true;
      this.last = performance.now();
      this.raf = requestAnimationFrame(this.frame);
    } else if (!on) {
      this.active = false;
      if (this.raf) cancelAnimationFrame(this.raf);
      this.raf = 0;
    }
  }

  start() {
    this.setActive(true);
  }

  setPointer(nx: number, ny: number, cx: number, cy: number) {
    this.tx = clamp(nx, -1, 1);
    this.ty = clamp(ny, -1, 1);
    this.moved += Math.hypot(cx - this.ptrX, cy - this.ptrY);
    this.ptrX = cx;
    this.ptrY = cy;
    this.pointerOn = true;
  }

  pointerLeave() {
    this.pointerOn = false;
    this.tx = 0;
    this.ty = 0;
  }

  setTilt(x: number, y: number) {
    this.tiltX = clamp(x, -1, 1);
    this.tiltY = clamp(y, -1, 1);
  }

  /** a ring of sparks at the pointer */
  burst(cx: number, cy: number) {
    if (this.opts.reducedMotion) return;
    const c = this.pointerPoint(cx, cy, 18);
    for (let i = 0; i < 70; i++) {
      const a = Math.random() * Math.PI * 2;
      const b = Math.acos(2 * Math.random() - 1);
      const s = 5 + Math.random() * 14;
      this.sparks.emit(
        c.x, c.y, c.z,
        Math.sin(b) * Math.cos(a) * s, Math.sin(b) * Math.sin(a) * s + 2, Math.cos(b) * s,
        0.9 + Math.random() * 0.9, 0.5 + Math.random() * 0.5, -0.2,
        this.accent.r * 2.6, this.accent.g * 2.6, this.accent.b * 2.6, 1,
      );
    }
  }

  setAccent(c: RGB) {
    this.accent.setRGB(c[0] / 255, c[1] / 255, c[2] / 255, THREE.SRGBColorSpace);
  }

  setReducedMotion(on: boolean) {
    this.opts.reducedMotion = on;
    this.tscale = on ? 0.25 : 1;
    this.sway = on ? 0 : 1;
  }

  dispose() {
    this.setActive(false);
    window.clearTimeout(this.buildTimer);
    this.scene.traverse((obj) => {
      const m = obj as THREE.Mesh;
      if (m.geometry) m.geometry.dispose();
      const mat = m.material as THREE.Material | THREE.Material[] | undefined;
      if (mat) (Array.isArray(mat) ? mat : [mat]).forEach((x) => x.dispose());
    });
    this.tex.dispose();
    this.composer.dispose();
    this.renderer.dispose();
    this.renderer.forceContextLoss();
  }

  /* ───────────────────────── internals ───────────────────────── */

  private applySize() {
    const dpr = this.baseDpr * this.q;
    this.renderer.setPixelRatio(dpr);
    this.renderer.setSize(this.w, this.h, false);
    this.canvas.style.width = `${this.w}px`;
    this.canvas.style.height = `${this.h}px`;
    this.composer.setPixelRatio(dpr);
    this.composer.setSize(this.w, this.h);
    this.camera.aspect = this.w / this.h;
    this.camera.updateProjectionMatrix();
    this.finish.uniforms.uRes.value.set(this.w * dpr, this.h * dpr);
  }

  private buildScene(i: number) {
    try {
      const mod = SCENES[i].build(this.ctx, originOf(i), (i % 2) * 3);
      mod.group.visible = false;
      this.scene.add(mod.group);
      this.mods[i] = mod;
      // warm the shader cache without blocking the main thread
      mod.group.visible = true;
      this.renderer.compileAsync(this.scene, this.camera).catch(() => undefined);
      mod.group.visible = false;
    } catch (e) {
      console.error(`[ThreeWorld] scene "${SCENES[i].id}" failed to build`, e);
    }
  }

  private buildNext = (i: number) => {
    if (i >= SCENES.length) return;
    this.buildScene(i);
    this.buildTimer = window.setTimeout(() => this.buildNext(i + 1), 80);
  };

  /** ray through the pointer, `dist` units in front of the camera */
  private pointerPoint(cx: number, cy: number, dist: number) {
    const nx = (cx / Math.max(1, window.innerWidth)) * 2 - 1;
    const ny = (cy / Math.max(1, window.innerHeight)) * 2 - 1;
    this.v1.set(nx, -ny, 0.5).unproject(this.camera).sub(this.camera.position).normalize();
    return this.v2.copy(this.camera.position).addScaledVector(this.v1, dist);
  }

  private applyAtmosphere(p: number) {
    let i = 0;
    for (let k = 0; k < SCENES.length; k++) if (p >= SCENES[k].at) i = k;
    const cur = this.atm;
    let boost = 0;
    if (i >= SCENES.length - 1) {
      blendAtmos(cur, SCENES[i].atm, SCENES[i].atm, 0);
    } else {
      const f = smooth(holdEnd(i), SCENES[i + 1].at, p);
      blendAtmos(cur, SCENES[i].atm, SCENES[i + 1].atm, f);
      boost = Math.sin(f * Math.PI) * 0.0045; // thicker mist while flying between scenes
    }
    const fogD = cur.fogD + boost;
    const fog = this.scene.fog as THREE.FogExp2;
    fog.color.copy(cur.hor);
    fog.density = fogD;
    const sh = this.sh;
    sh.uFogColor.value.copy(cur.hor);
    sh.uFogDensity.value = fogD;
    sh.uSkyTop.value.copy(cur.top);
    sh.uSkyHor.value.copy(cur.hor);
    sh.uMoonDir.value.copy(cur.moonDir);
    sh.uMoonColor.value.copy(cur.moon);
    const u = this.sky.u;
    u.uCloudCol.value.copy(cur.cloudCol);
    u.uStars.value = cur.stars;
    u.uCloud.value = cur.clouds;
    u.uMoonSize.value = cur.moonSize;
    u.uMoonGlow.value = cur.moonGlow;
    this.hemi.color.copy(cur.hemiS);
    this.hemi.groundColor.copy(cur.hemiG);
    this.hemi.intensity = cur.hemiI;
    this.moon.color.copy(cur.moon);
    this.moon.intensity = cur.moonI;
    this.renderer.toneMappingExposure = cur.exposure;
    this.bloom.strength = cur.bloom * (this.opts.mobile ? 0.85 : 1);
    this.bloom.radius = 0.6;
    this.bloom.threshold = 0.9;

    // shadow frustum follows the scene the camera is closest to
    const si = clamp(Math.round(-this.camera.position.z / SPACING), 0, SCENES.length - 1);
    const sd = SCENES[si].shadow;
    const o = originOf(si);
    this.v3.set(o.x + sd.focus[0], o.y + sd.focus[1], o.z + sd.focus[2]);
    this.moon.target.position.copy(this.v3);
    this.moon.position.copy(this.v3).addScaledVector(cur.lightDir, 220);
    this.moon.target.updateMatrixWorld();
    if (si !== this.shadowIdx && !this.opts.mobile) {
      this.shadowIdx = si;
      const c = this.moon.shadow.camera;
      c.left = c.bottom = -sd.size;
      c.right = c.top = sd.size;
      c.updateProjectionMatrix();
    }
  }

  private frame = (now: number) => {
    if (!this.active) {
      this.raf = 0;
      return;
    }
    this.raf = requestAnimationFrame(this.frame);
    const dtRaw = Math.min(0.05, Math.max(0.001, (now - this.last) / 1000));
    this.last = now;
    this.step(dtRaw);
  };

  private step(dtRaw: number) {
    const dt = dtRaw * this.tscale;
    this.time += dt;
    this.sh.uTime.value = this.time;
    const cam = this.camera;

    /* scroll velocity → subtle FOV push / chromatic aberration */
    const v = Math.abs(this.p - this.pPrev) / dtRaw;
    this.pPrev = this.p;
    this.vel += (v - this.vel) * Math.min(1, dtRaw * 6);

    /* camera path + parallax */
    this.path.sample(this.p, this.tp, this.tl);
    const k = 1 - Math.exp(-dtRaw * 3.5);
    this.px += (this.tx - this.px) * k;
    this.py += (this.ty - this.py) * k;
    if (this.sway) {
      this.tp.x += Math.sin(this.time * 0.23) * 0.9;
      this.tp.y += Math.sin(this.time * 0.31 + 1) * 0.5;
    }
    this.v1.subVectors(this.tl, this.tp).normalize(); // forward
    this.v2.crossVectors(this.v1, cam.up).normalize(); // right
    this.v3.crossVectors(this.v2, this.v1); // up
    const par = this.opts.reducedMotion ? 0.35 : 1;
    this.tp
      .addScaledVector(this.v2, (this.px * 2.6 + this.tiltX * 1.8) * par)
      .addScaledVector(this.v3, (-this.py * 1.4 - this.tiltY * 1.1) * par);
    if (!this.inited) {
      this.cp.copy(this.tp);
      this.cl.copy(this.tl);
      this.inited = true;
    } else {
      const s = 1 - Math.exp(-dtRaw * 8);
      this.cp.lerp(this.tp, s);
      this.cl.lerp(this.tl, s);
    }
    cam.position.copy(this.cp);
    cam.lookAt(this.cl);
    cam.rotateZ(-this.px * 0.015 * par);
    const asp = this.w / this.h;
    const baseFov = asp < 0.8 ? 64 : asp < 1.2 ? 58 : 52;
    const fovT = baseFov + clamp(this.vel * 22, 0, 10);
    this.fov += (fovT - this.fov) * (1 - Math.exp(-dtRaw * 4));
    cam.fov = this.fov;
    cam.updateProjectionMatrix();
    this.sh.uPx.value = (this.h * this.baseDpr * this.q) / (2 * Math.tan((this.fov * Math.PI) / 360));
    this.sky.mesh.position.copy(cam.position);
    this.dust.setCenter(cam.position);

    this.applyAtmosphere(this.p);

    /* scenes (distance-culled) */
    for (const l of this.pool) l.intensity = 0;
    for (let i = 0; i < this.mods.length; i++) {
      const m = this.mods[i];
      if (!m) continue;
      const vis = Math.abs(cam.position.z - (-SPACING * i - 80)) < 620;
      if (m.group.visible !== vis) m.group.visible = vis;
      if (vis) m.update(this.time, dt);
    }

    /* wand light + sparks */
    this.wandK += ((this.pointerOn && !this.opts.reducedMotion ? 1 : 0) - this.wandK) * Math.min(1, dtRaw * 5);
    if (this.wandK > 0.01) {
      const c = this.pointerPoint(this.ptrX, this.ptrY, 16);
      this.wand.position.copy(c);
      this.wand.color.copy(this.accent);
      this.wand.intensity = 650 * this.wandK;
      if (this.moved > 6) {
        for (let i = 0; i < 2; i++) {
          this.sparks.emit(
            c.x + (Math.random() - 0.5) * 0.6, c.y + (Math.random() - 0.5) * 0.6, c.z + (Math.random() - 0.5) * 0.6,
            (Math.random() - 0.5) * 2.5, Math.random() * 2 - 0.4, (Math.random() - 0.5) * 2.5,
            0.7 + Math.random() * 0.6, 0.35, -0.1,
            this.accent.r * 2.2, this.accent.g * 2.2, this.accent.b * 2.2, 0.9,
          );
        }
        this.moved = 0;
      }
    } else {
      this.wand.intensity = 0;
    }
    this.sparks.update(dtRaw, 1.6, -2);

    /* post */
    this.finish.uniforms.uTime.value = this.time;
    this.finish.uniforms.uAb.value = 0.0025 + clamp(this.vel * 0.02, 0, 0.004);
    this.composer.render(dtRaw);

    /* hand-off + quality governor */
    this.total++;
    if (!this.readyFired && this.total >= 2) {
      this.readyFired = true;
      this.opts.onReady?.();
      this.buildTimer = window.setTimeout(() => this.buildNext(1), 120);
    }
    if (this.total > 240) {
      this.accDt += dtRaw;
      if (++this.frames === 90) {
        if (this.accDt / 90 > 0.03 && this.q > 0.6) {
          this.q = Math.max(0.6, this.q - 0.2);
          this.applySize();
        }
        this.frames = 0;
        this.accDt = 0;
      }
    }
  }
}
