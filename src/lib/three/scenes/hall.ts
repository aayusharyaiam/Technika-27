/**
 * Scene 3 – The Great Hall. Roofless gothic nave under the enchanted night sky:
 * extruded walls with pointed-arch windows, four long house tables, floating candles,
 * hanging banners, ceiling ribs, moonlit god-rays and warm candle light that follows the camera.
 */
import * as THREE from "three";
import type { Ctx, SceneModule } from "../world";
import { Particles, makeFliers, makeShaft } from "../fx";
import { boxUV, makeInst, merge, mulberry32, place, qty, scaleUV, setInst } from "../util";

const HW = 30; // half width
const ZB = -170; // back wall
const LEN = 190;
const ZC = -75; // hall centre
const WH = 64; // wall height
const NWIN = 9;

const HOUSES: Array<[string, string]> = [
  ["#8a1018", "#e0b040"],
  ["#15613a", "#cfd6dc"],
  ["#1c3f8a", "#b8873a"],
  ["#d9a91f", "#1a1408"],
];

/** wall slab with NWIN pointed-arch window openings, extruded 3 units thick */
function wallGeo(): THREE.BufferGeometry {
  const s = new THREE.Shape();
  s.moveTo(-LEN / 2, 0);
  s.lineTo(LEN / 2, 0);
  s.lineTo(LEN / 2, WH);
  s.lineTo(-LEN / 2, WH);
  s.closePath();
  const pitch = LEN / NWIN;
  const hw = 4.2;
  for (let i = 0; i < NWIN; i++) {
    const cx = -LEN / 2 + pitch * (i + 0.5);
    const h = new THREE.Path();
    h.moveTo(cx - hw, 8);
    h.lineTo(cx + hw, 8);
    h.lineTo(cx + hw, 32);
    h.quadraticCurveTo(cx + hw, 40, cx, 47);
    h.quadraticCurveTo(cx - hw, 40, cx - hw, 32);
    h.closePath();
    s.holes.push(h);
  }
  const g = new THREE.ExtrudeGeometry(s, { depth: 3, bevelEnabled: false });
  return scaleUV(g, 1 / 12, 1 / 12);
}

export function buildHallScene(ctx: Ctx, o: THREE.Vector3, slot: number): SceneModule {
  const { sh, tex } = ctx;
  const mob = ctx.mobile;
  const group = new THREE.Group();
  group.position.copy(o);
  const rnd = mulberry32(333);
  const ups: Array<(t: number, dt: number) => void> = [];

  const stoneMat = new THREE.MeshStandardMaterial({ map: tex.stone.map, bumpMap: tex.stone.bump, bumpScale: 2, color: 0x8a8fa0, roughness: 0.9 });
  const woodMat = new THREE.MeshStandardMaterial({ map: tex.wood.map, bumpMap: tex.wood.bump, bumpScale: 2, color: 0x9a7a58, roughness: 0.75 });
  const dim = (m: THREE.Mesh) => {
    m.castShadow = true;
    m.receiveShadow = true;
    return m;
  };

  /* floor */
  const floorG = scaleUV(new THREE.PlaneGeometry(HW * 2, LEN).rotateX(-Math.PI / 2), 5, 16);
  const floor = new THREE.Mesh(floorG, new THREE.MeshStandardMaterial({ map: tex.stone.map, bumpMap: tex.stone.bump, bumpScale: 1.5, color: 0x6a6a76, roughness: 0.36, metalness: 0.12 }));
  floor.position.set(0, 0, ZC);
  floor.receiveShadow = true;
  group.add(floor);

  /* side walls, pillars, back wall, dais */
  const left = wallGeo().rotateY(Math.PI / 2).translate(-HW - 3, 0, ZC);
  const right = wallGeo().rotateY(-Math.PI / 2).translate(HW + 3, 0, ZC);
  const solid: THREE.BufferGeometry[] = [left, right];
  const pitch = LEN / NWIN;
  const zc = (i: number) => ZC - LEN / 2 + pitch * (i + 0.5); // window centres
  const zp = (i: number) => ZC - LEN / 2 + pitch * i; // pillar centres
  for (let i = 0; i <= NWIN; i++) {
    for (const s of [-1, 1]) solid.push(boxUV(place(new THREE.BoxGeometry(3.2, WH, 5), s * (HW - 1.4), WH / 2, zp(i)), 1 / 12));
  }
  solid.push(boxUV(place(new THREE.BoxGeometry(HW * 2 + 6, WH, 3), 0, WH / 2, ZB - 1.5), 1 / 12));
  solid.push(boxUV(place(new THREE.BoxGeometry(60, 1.4, 16), 0, 0.7, ZB + 10), 1 / 10));
  group.add(dim(new THREE.Mesh(merge(solid), stoneMat)));

  /* moonlit glass + mullions */
  const glassMat = new THREE.MeshBasicMaterial({ color: new THREE.Color(0.32, 0.45, 0.85), side: THREE.DoubleSide });
  const bars: THREE.BufferGeometry[] = [];
  for (let i = 0; i < NWIN; i++) {
    for (const s of [-1, 1]) {
      const g = new THREE.Mesh(new THREE.PlaneGeometry(8.8, 40), glassMat);
      g.rotation.y = Math.PI / 2;
      g.position.set(s * (HW + 1.5), 28, zc(i));
      group.add(g);
      bars.push(place(new THREE.BoxGeometry(0.5, 38, 0.35), s * (HW + 0.2), 27, zc(i)));
      for (const y of [18, 28, 38]) bars.push(place(new THREE.BoxGeometry(0.5, 0.35, 8.4), s * (HW + 0.2), y, zc(i)));
    }
  }
  const back = new THREE.Mesh(new THREE.PlaneGeometry(14, 38), glassMat);
  back.position.set(0, 30, ZB - 0.1);
  back.rotation.y = 0;
  group.add(back);
  group.add(new THREE.Mesh(merge(bars), new THREE.MeshStandardMaterial({ color: 0x1a1c24, roughness: 0.8 })));

  /* tables, benches, high table */
  const wood: THREE.BufferGeometry[] = [];
  const bx = (w: number, h: number, d: number, x: number, y: number, z: number) =>
    wood.push(boxUV(place(new THREE.BoxGeometry(w, h, d), x, y, z), 1 / 8));
  const TX = [-18, -7, 7, 18];
  for (const x of TX) {
    bx(4.6, 0.35, 150, x, 3.6, -70);
    for (const s of [-1, 1]) {
      bx(1.4, 0.3, 150, x + s * 3.7, 2.1, -70);
      for (let z = 4; z >= -144; z -= 15) {
        bx(0.5, 3.4, 0.5, x + s * 1.8, 1.7, z);
        bx(0.4, 2, 0.4, x + s * 3.7, 1, z);
      }
    }
  }
  bx(44, 0.4, 5.2, 0, 4.8, ZB + 10);
  for (let i = 0; i < 7; i++) bx(2, 3, 2, -15 + i * 5, 3.2, ZB + 5.5);
  group.add(dim(new THREE.Mesh(merge(wood), woodMat)));

  /* plates & goblets */
  const step = mob ? 7.2 : 3.6;
  const slots: Array<[number, number]> = [];
  for (const x of TX) for (const s of [-1, 1]) for (let z = 2; z > -144; z -= step) slots.push([x + s * 1.5, z]);
  const plates = makeInst(new THREE.CylinderGeometry(0.85, 0.7, 0.12, 14), new THREE.MeshStandardMaterial({ color: 0xd8b25a, metalness: 0.8, roughness: 0.3, emissive: 0x2a1a00 }), slots.length);
  const cups = makeInst(new THREE.CylinderGeometry(0.3, 0.2, 0.9, 8), new THREE.MeshStandardMaterial({ color: 0xc8c8d4, metalness: 0.8, roughness: 0.25 }), slots.length);
  slots.forEach(([x, z], i) => {
    setInst(plates, i, x, 3.84, z);
    setInst(cups, i, x + (x > 0 ? -1.2 : 1.2), 4.2, z + 0.6);
  });
  group.add(plates, cups);

  /* gothic ribs across the open ceiling */
  const curve = new THREE.CatmullRomCurve3(
    [[-HW - 1, 50], [-26, 62], [-13, 72], [0, 77.5], [13, 72], [26, 62], [HW + 1, 50]].map(([x, y]) => new THREE.Vector3(x, y, 0)),
  );
  const ribGeo = new THREE.TubeGeometry(curve, 40, 0.9, 6, false);
  const ribMat = new THREE.MeshStandardMaterial({ map: tex.wood.map, color: 0x4a3a2a, roughness: 0.9 });
  for (let k = 0; k < 6; k++) {
    const r = dim(new THREE.Mesh(ribGeo, ribMat));
    r.position.z = -10 - k * 20;
    group.add(r);
  }

  /* house banners (wave) */
  const banners: Array<{ geo: THREE.PlaneGeometry; base: Float32Array; ph: number }> = [];
  for (let i = 1; i < NWIN; i++) {
    for (const s of [-1, 1]) {
      const [a, b] = HOUSES[(i + (s > 0 ? 1 : 0)) % 4];
      const geo = new THREE.PlaneGeometry(4.4, 20, 3, 10);
      const m = new THREE.Mesh(geo, new THREE.MeshStandardMaterial({ map: tex.banner(a, b), roughness: 0.9, side: THREE.DoubleSide }));
      m.rotation.y = s < 0 ? Math.PI / 2 : -Math.PI / 2;
      m.position.set(s * (HW - 3.2), 47, zp(i));
      group.add(m);
      banners.push({ geo, base: (geo.attributes.position.array as Float32Array).slice(), ph: rnd() * 6.28 });
    }
  }
  ups.push((t) => {
    for (const b of banners) {
      const p = b.geo.attributes.position as THREE.BufferAttribute;
      for (let i = 0; i < p.count; i++) {
        const f = (10 - b.base[i * 3 + 1]) / 20;
        p.setZ(i, Math.sin(b.base[i * 3 + 1] * 0.4 + t * 1.6 + b.ph + b.base[i * 3] * 0.7) * 0.35 * f);
      }
      p.needsUpdate = true;
    }
  });

  /* wall torches */
  const torchBox = makeInst(new THREE.BoxGeometry(0.5, 1.1, 0.5), new THREE.MeshBasicMaterial({ color: new THREE.Color(2.8, 1.5, 0.5) }), 16);
  const torchGlow = new Particles(sh, 16, { soft: 2.4, core: 1 });
  const tpos: Array<[number, number, number]> = [];
  for (let i = 1; i < NWIN; i++) {
    for (const s of [-1, 1]) {
      const p: [number, number, number] = [s * (HW - 3.2), 18, zp(i)];
      setInst(torchBox, tpos.length, p[0], p[1], p[2]);
      tpos.push([p[0], p[1] + 1.3, p[2]]);
    }
  }
  group.add(torchBox, torchGlow.points);

  /* floating candles */
  const N = qty(mob, 260);
  const candles = makeInst(new THREE.CylinderGeometry(0.2, 0.2, 1.3, 8), new THREE.MeshStandardMaterial({ color: 0xf2ead2, roughness: 0.7, emissive: 0x3a2e18 }), N);
  const flames = new Particles(sh, N, { soft: 2.2, core: 1.2 });
  const cd = Array.from({ length: N }, () => ({
    x: (rnd() - 0.5) * 54,
    y: 22 + Math.pow(rnd(), 0.8) * 34,
    z: 16 - rnd() * 176,
    ph: rnd() * 6.28,
    sp: 0.25 + rnd() * 0.4,
  }));
  group.add(candles, flames.points);

  /* god rays through the windows */
  const shafts: THREE.Mesh[] = [];
  for (let i = 0; i < NWIN; i++) {
    for (const s of [-1, 1]) {
      const holder = new THREE.Object3D();
      holder.position.set(s * (HW - 4), 38, zc(i));
      holder.rotation.z = s < 0 ? 0.45 : -0.45;
      const sf = makeShaft(7, 54, [0.35, 0.5, 0.9], 0.1);
      sf.rotation.y = Math.PI / 2;
      holder.add(sf);
      group.add(holder);
      shafts.push(sf);
    }
  }

  const dust = makeFliers(sh, { count: qty(mob, 500), box: [56, 52, 180], center: [o.x, o.y + 28, o.z - 75], color: [0.6, 0.45, 0.27], size: 0.13, speed: 0.35, rise: 0.03, seed: 20 });
  group.add(dust.points);

  const L = [ctx.lights[slot], ctx.lights[slot + 1], ctx.lights[slot + 2]];

  return {
    group,
    update(t, dt) {
      for (const u of ups) u(t, dt);

      for (let i = 0; i < N; i++) {
        const c = cd[i];
        const y = c.y + Math.sin(t * c.sp + c.ph) * 0.6;
        const x = c.x + Math.sin(t * c.sp * 0.6 + c.ph * 2) * 0.4;
        setInst(candles, i, x, y, c.z);
        const f = 0.82 + 0.18 * Math.sin(t * 6 + c.ph * 5) * Math.sin(t * 2.7 + c.ph);
        flames.set(i, x, y + 0.95, c.z, 1.0 * f, 0.75, 2.2, 1.3, 0.5);
      }
      candles.instanceMatrix.needsUpdate = true;
      flames.touch();
      for (let i = 0; i < tpos.length; i++) {
        const f = 0.85 + 0.15 * Math.sin(t * (4 + (i % 5)) + i) * Math.sin(t * 1.7 + i * 2);
        torchGlow.set(i, tpos[i][0], tpos[i][1], tpos[i][2], 4.4 * f, 0.7, 2.6, 1.4, 0.5);
      }
      torchGlow.touch();

      const cam = ctx.cam;
      const fl = 0.94 + 0.06 * Math.sin(t * 7) * Math.sin(t * 3.1);
      for (const l of L) {
        l.color.setHex(0xffc27a); // slots are shared with the forest, so set every frame
        l.decay = 2;
        l.distance = 60;
      }
      L[0].position.set(cam.x - 8, cam.y + 6, cam.z - 16);
      L[1].position.set(cam.x + 8, cam.y + 7, cam.z - 32);
      L[2].position.set(cam.x, cam.y + 12, cam.z - 52);
      L[0].intensity = 1600 * fl;
      L[1].intensity = 1500 * fl;
      L[2].intensity = 1200 * fl;

      for (const s of shafts) {
        const u = (s.material as THREE.ShaderMaterial).uniforms;
        u.uTime.value = t;
        u.uOp.value = 0.09 + 0.03 * Math.sin(t * 0.25 + u.uSeed.value);
      }
    },
  };
}
