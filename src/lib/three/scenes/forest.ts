/** Scene 1 – The Forbidden Forest: ancient gnarled trees, Hagrid's hut, lantern, fireflies, wisps. */
import * as THREE from "three";
import type { Ctx, SceneModule } from "../world";
import { Particles, makeFliers, makeMist, makeShaft } from "../fx";
import {
  boxUV, jitter, makeInst, makeNoise, makePine, mulberry32, place, qty, scaleUV, setInst, smooth, terrain,
} from "../util";

export function buildForestScene(ctx: Ctx, o: THREE.Vector3, slot: number): SceneModule {
  const { sh, tex } = ctx;
  const mob = ctx.mobile;
  const group = new THREE.Group();
  group.position.copy(o);
  const rnd = mulberry32(5150);
  const nz = makeNoise(31);
  const ups: Array<(t: number, dt: number) => void> = [];

  const pathX = (z: number) => Math.sin(z * 0.028 + 0.3) * 7 - 4;
  const hgt = (x: number, z: number) => {
    const dp = Math.abs(x - pathX(z));
    const flat = smooth(2, 9, dp);
    return (nz.fbm(x * 0.03 + 2, z * 0.03, 4) - 0.5) * 7 * flat + (nz.fbm(x * 0.2, z * 0.2, 3) - 0.5) * 0.8 + smooth(40, 160, Math.abs(x)) * 5;
  };
  const HUT = { x: 36, z: -78 };
  const LANT = { x: -9, z: -34 };

  /* ground */
  const gGeo = terrain(
    420, 360, mob ? 90 : 150, mob ? 78 : 130,
    (x, z) => hgt(x, z - 90),
    (x, _y, z) => {
      const dp = Math.abs(x - pathX(z - 90));
      const path = 1 - smooth(1.5, 4.5, dp);
      const v = 0.7 + 0.5 * nz.n2(x * 0.08, z * 0.08);
      return [(0.9 + path * 0.5) * v, (1.0 + path * 0.2) * v, (0.8 + path * 0.1) * v];
    },
  );
  scaleUV(gGeo, 36, 30);
  const ground = new THREE.Mesh(
    gGeo,
    new THREE.MeshStandardMaterial({ vertexColors: true, map: tex.ground.map, bumpMap: tex.ground.bump, bumpScale: 2, roughness: 1 }),
  );
  ground.position.z = -90;
  ground.receiveShadow = true;
  group.add(ground);

  /* ancient trees: wobbly lathe trunks with root flare, branches and dark canopy clumps */
  const trees: Array<{ x: number; z: number; h: number; r: number }> = [];
  const wantTrees = qty(mob, 46);
  for (let i = 0; i < 400 && trees.length < wantTrees; i++) {
    const z = -250 + rnd() * 320;
    const x = (rnd() - 0.5) * 220;
    if (Math.abs(x) < 17) continue; // keep the central lane clear – the camera climbs through here
    if (Math.abs(x - pathX(z)) < 11) continue;
    if (Math.hypot(x - HUT.x, z - HUT.z) < 20) continue;
    if (trees.some((t) => Math.hypot(t.x - x, t.z - z) < 10)) continue;
    trees.push({ x, z, h: 38 + rnd() * 26, r: 1.4 + rnd() * 1.0 });
  }
  const prof: THREE.Vector2[] = [];
  for (let i = 0; i <= 14; i++) {
    const y = i / 14;
    prof.push(new THREE.Vector2(0.55 + 0.45 * (1 - y) + 0.9 * Math.exp(-y * 18), y));
  }
  const trunkGeo = jitter(new THREE.LatheGeometry(prof, 14), 0.1, 3, "xz");
  scaleUV(trunkGeo, 3, 6);
  const trunks = makeInst(
    trunkGeo,
    new THREE.MeshStandardMaterial({ map: tex.bark.map, bumpMap: tex.bark.bump, bumpScale: 3, color: 0x8b8f86, roughness: 1, side: THREE.DoubleSide }),
    trees.length, true,
  );
  const branchGeo = new THREE.CylinderGeometry(0.12, 0.3, 1, 6).translate(0, 0.5, 0);
  const branches = makeInst(branchGeo, trunks.material, trees.length * 3, true);
  const leafGeo = jitter(new THREE.IcosahedronGeometry(1, 2), 0.35, 5);
  const leafMat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 1 });
  const leaves = makeInst(leafGeo, leafMat, trees.length * 6, true);
  const tint = new THREE.Color();
  let bi = 0;
  let li = 0;
  trees.forEach((t, i) => {
    const y = hgt(t.x, t.z);
    setInst(trunks, i, t.x, y - 1, t.z, t.r, t.h, t.r, rnd() * 6.28);
    for (let k = 0; k < 3; k++) {
      const yaw = rnd() * 6.28;
      setInst(branches, bi++, t.x, y + t.h * (0.5 + k * 0.12), t.z, 1.1 + rnd() * 0.5, 9 + rnd() * 9, 1.1 + rnd() * 0.5, yaw, 0, 0.9 + rnd() * 0.5);
    }
    for (let k = 0; k < 6; k++) {
      const a = rnd() * 6.28;
      const rad = 2 + rnd() * 6;
      const s = 5 + rnd() * 4;
      setInst(leaves, li, t.x + Math.cos(a) * rad, y + t.h * (0.8 + rnd() * 0.2) + (rnd() - 0.5) * 6, t.z + Math.sin(a) * rad, s, s * 0.6, s, rnd() * 6.28);
      leaves.setColorAt(li++, tint.setHSL(0.38 + rnd() * 0.08, 0.5, 0.06 + rnd() * 0.05));
    }
  });
  group.add(trunks, branches, leaves);

  /* distant pines, undergrowth, rocks */
  const pineMat = new THREE.MeshStandardMaterial({ color: 0x0b1914, roughness: 1 });
  const pineN = qty(mob, 110);
  const pines = makeInst(makePine(), pineMat, pineN);
  let pn = 0;
  for (let i = 0; i < pineN * 6 && pn < pineN; i++) {
    const z = -255 + rnd() * 330;
    const x = (rnd() - 0.5) * 300;
    if (Math.abs(x - pathX(z)) < 28 || Math.abs(x) < 26) continue;
    const h = 26 + rnd() * 30;
    setInst(pines, pn++, x, hgt(x, z) - 0.5, z, h * 0.24, h / 1.2, h * 0.24, rnd() * 6.28);
  }
  pines.count = pn;
  group.add(pines);

  const shrubN = qty(mob, 130);
  const shrubs = makeInst(jitter(new THREE.IcosahedronGeometry(1, 1), 0.4, 9), leafMat, shrubN, false);
  for (let i = 0; i < shrubN; i++) {
    const z = -240 + rnd() * 300;
    const x = pathX(z) + (rnd() < 0.5 ? -1 : 1) * (8 + rnd() * 60);
    const s = 0.8 + rnd() * 2.4;
    setInst(shrubs, i, x, hgt(x, z) + s * 0.25, z, s * 1.4, s * 0.7, s * 1.4, rnd() * 6.28);
    shrubs.setColorAt(i, tint.setHSL(0.3 + rnd() * 0.12, 0.45, 0.05 + rnd() * 0.05));
  }
  const rockN = qty(mob, 50);
  const rocks = makeInst(
    jitter(new THREE.IcosahedronGeometry(1, 1), 0.45, 4),
    new THREE.MeshStandardMaterial({ map: tex.rock.map, color: 0x6a7480, roughness: 1 }),
    rockN, true,
  );
  for (let i = 0; i < rockN; i++) {
    const z = -230 + rnd() * 290;
    const x = pathX(z) + (rnd() < 0.5 ? -1 : 1) * (8 + rnd() * 40);
    const s = 0.6 + rnd() * 2.2;
    setInst(rocks, i, x, hgt(x, z) + s * 0.15, z, s * 1.3, s * 0.8, s, rnd() * 6.28);
  }
  group.add(shrubs, rocks);

  /* glowing mushrooms */
  const mushN = qty(mob, 60);
  const stemGeo = place(new THREE.CylinderGeometry(0.1, 0.14, 0.6, 6), 0, 0.3, 0);
  const capGeo = place(new THREE.SphereGeometry(0.5, 10, 6, 0, Math.PI * 2, 0, Math.PI / 2).scale(1, 0.55, 1), 0, 0.55, 0);
  const stems = makeInst(stemGeo, new THREE.MeshStandardMaterial({ color: 0xb8c4c0, roughness: 0.8 }), mushN);
  const caps = makeInst(capGeo, new THREE.MeshStandardMaterial({ color: 0x06222a, emissive: 0x2fd0c0, emissiveIntensity: 2.4, roughness: 0.6 }), mushN);
  for (let i = 0; i < mushN; i++) {
    const z = -220 + rnd() * 270;
    const x = pathX(z) + (rnd() < 0.5 ? -1 : 1) * (3 + rnd() * 22);
    const s = 0.5 + rnd() * 1.1;
    setInst(stems, i, x, hgt(x, z) - 0.05, z, s, s, s, rnd() * 6);
    setInst(caps, i, x, hgt(x, z) - 0.05, z, s, s, s, rnd() * 6);
    caps.setColorAt(i, tint.setHSL(0.48 + rnd() * 0.12, 0.7, 0.18));
  }
  group.add(stems, caps);

  /* Hagrid's hut */
  const hy = hgt(HUT.x, HUT.z);
  const hut = new THREE.Group();
  hut.position.set(HUT.x, hy - 0.4, HUT.z);
  hut.rotation.y = -0.6;
  const wallMat = new THREE.MeshStandardMaterial({ map: tex.stone.map, bumpMap: tex.stone.bump, bumpScale: 2, color: 0xb59a7a, roughness: 1 });
  const thatchMat = new THREE.MeshStandardMaterial({ map: tex.wood.map, bumpMap: tex.wood.bump, bumpScale: 3, color: 0x6b5638, roughness: 1, side: THREE.DoubleSide });
  const woodMat = new THREE.MeshStandardMaterial({ map: tex.wood.map, color: 0x6a4a30, roughness: 0.9 });
  const walls = new THREE.Mesh(scaleUV(new THREE.CylinderGeometry(7, 7.6, 6.4, 20, 1, true), 4, 0.5), wallMat);
  const thatch = new THREE.Mesh(
    scaleUV(
      new THREE.LatheGeometry(
        ([[9.4, 0], [8.6, 0.9], [6.2, 4], [3.2, 7], [0.3, 9.6]] as const).map(([a, b]) => new THREE.Vector2(a, b)),
        20,
      ),
      6, 2,
    ),
    thatchMat,
  );
  walls.position.y = 3.2;
  thatch.position.y = 6.2;
  const chim = new THREE.BoxGeometry(1.8, 9, 1.8);
  place(chim, 4.4, 7.6, -1.6);
  boxUV(chim, 1 / 6);
  const chimney = new THREE.Mesh(chim, wallMat);
  const doorGeo = new THREE.BoxGeometry(2.4, 4.2, 0.5);
  const door = new THREE.Mesh(boxUV(place(doorGeo, 0, 2.1, 7.45), 1 / 4), woodMat);
  for (const m of [walls, thatch, chimney, door]) {
    m.castShadow = true;
    m.receiveShadow = true;
  }
  hut.add(walls, thatch, chimney, door);
  const winMat = new THREE.MeshBasicMaterial({ color: new THREE.Color(2.4, 1.4, 0.55) });
  for (const a of [-0.95, 0.95]) {
    const w = new THREE.Mesh(new THREE.PlaneGeometry(1.8, 2.2), winMat);
    w.position.set(Math.sin(a) * 7.7, 3.6, Math.cos(a) * 7.7);
    w.rotation.y = a;
    hut.add(w);
  }
  const pumpkinMat = new THREE.MeshStandardMaterial({ color: 0xc9651a, emissive: 0x3a1500, roughness: 0.7 });
  for (let i = 0; i < 6; i++) {
    const p = new THREE.Mesh(new THREE.SphereGeometry(0.9, 10, 8).scale(1, 0.8, 1), pumpkinMat);
    p.position.set(-6 + i * 1.7 + (rnd() - 0.5), 0.7, 10.5 + rnd() * 1.5);
    hut.add(p);
  }
  const fence = makeInst(new THREE.CylinderGeometry(0.16, 0.2, 2.4, 6), woodMat, 18, true);
  for (let i = 0; i < 18; i++) {
    const a = -1.5 + (i / 17) * 3;
    setInst(fence, i, Math.sin(a) * 13, 1.1, Math.cos(a) * 13, 1, 1 + rnd() * 0.3, 1);
  }
  hut.add(fence);
  group.add(hut);
  group.updateMatrixWorld(true);
  const hutWin = hut.localToWorld(new THREE.Vector3(-5.5, 3.6, 8)); // light position (world)
  const chimTop = new THREE.Vector3(4.4, 12.4, -1.6);
  group.worldToLocal(hut.localToWorld(chimTop)); // → group-local for the smoke

  /* lantern on a post */
  const ly = hgt(LANT.x, LANT.z);
  const post = new THREE.Mesh(new THREE.CylinderGeometry(0.13, 0.17, 4.2, 6), woodMat);
  post.position.set(LANT.x, ly + 2.1, LANT.z);
  const cage = new THREE.Mesh(new THREE.BoxGeometry(0.7, 0.9, 0.7), new THREE.MeshBasicMaterial({ color: new THREE.Color(3, 1.7, 0.6) }));
  cage.position.set(LANT.x, ly + 4.5, LANT.z);
  group.add(post, cage);

  /* glows (lantern, windows) + chimney smoke */
  const glows = new Particles(sh, 4, { soft: 2.4, core: 1 });
  group.add(glows.points);
  const smoke = new Particles(sh, mob ? 40 : 80, { additive: false, soft: 1.5 });
  group.add(smoke.points);
  let acc = 0;

  /* moonshafts */
  const shafts: THREE.Mesh[] = [];
  for (let i = 0; i < (mob ? 4 : 7); i++) {
    const s = makeShaft(10 + rnd() * 8, 70, [0.45, 0.7, 0.8], 0.15);
    s.position.set(-30 + rnd() * 70, 30, -150 + rnd() * 140);
    s.rotation.set(0, rnd() * 3, 0.3 * (rnd() < 0.5 ? -1 : 1));
    group.add(s);
    shafts.push(s);
  }

  /* ground mist */
  for (const [y, op, rep, sp] of [
    [0.8, 0.5, 2.6, [0.004, 0.002]],
    [2.4, 0.4, 1.8, [-0.003, 0.0025]],
    [4.6, 0.3, 1.3, [0.002, -0.002]],
    [8, 0.2, 1, [-0.0015, 0.001]],
  ] as Array<[number, number, number, [number, number]]>) {
    const m = makeMist(sh, tex.cloud, { size: 520, y, color: [0.12, 0.2, 0.2], opacity: op, rep, speed: sp });
    m.mesh.position.z = -80;
    group.add(m.mesh);
    ups.push((_t, dt) => m.update(dt));
  }

  /* fireflies, spirits, spores (world-space centres) */
  const c: [number, number, number] = [o.x, o.y, o.z];
  const flies = makeFliers(sh, { count: qty(mob, 130), box: [100, 10, 170], center: [c[0], c[1] + 5, c[2] - 75], color: [1.6, 1.7, 0.35], size: 0.55, speed: 1, blink: 1, seed: 3 });
  const wisps = makeFliers(sh, { count: qty(mob, 26), box: [120, 26, 170], center: [c[0], c[1] + 14, c[2] - 70], color: [0.55, 1.0, 1.5], size: 2.2, speed: 0.5, rise: 0.3, blink: 0.35, seed: 5 });
  const spores = makeFliers(sh, { count: qty(mob, 220), box: [100, 34, 170], center: [c[0], c[1] + 16, c[2] - 70], color: [0.35, 0.45, 0.32], size: 0.16, speed: 0.4, rise: 0.12, seed: 8 });
  group.add(flies.points, wisps.points, spores.points);

  /* lights */
  const L0 = ctx.lights[slot];
  const L1 = ctx.lights[slot + 1];
  const L2 = ctx.lights[slot + 2];
  const lanternW = new THREE.Vector3(o.x + LANT.x, o.y + ly + 3.6, o.z + LANT.z);

  return {
    group,
    update(t, dt) {
      for (const u of ups) u(t, dt);
      const fl = 0.92 + 0.12 * Math.sin(t * 5.1) * Math.sin(t * 2.3 + 1) + 0.04 * Math.sin(t * 13);
      L0.color.setHex(0xffa24a); L0.distance = 60; L0.decay = 2;
      L0.position.copy(hutWin); L0.intensity = 1500 * (0.95 + 0.05 * Math.sin(t * 3));
      L1.color.setHex(0xffb35a); L1.distance = 42; L1.decay = 2;
      L1.position.copy(lanternW); L1.intensity = 520 * fl;
      const wz = -60 + Math.sin(t * 0.1) * 45;
      L2.color.setHex(0x9fd8ff); L2.distance = 38; L2.decay = 2;
      L2.position.set(o.x + pathX(wz) + 3 + Math.sin(t * 0.3) * 4, o.y + 3 + Math.sin(t * 0.5), o.z + wz);
      L2.intensity = 260 * (0.8 + 0.2 * Math.sin(t * 1.3));

      glows.set(0, LANT.x, ly + 4.5, LANT.z, 7 * fl, 0.9, 2.6, 1.5, 0.55);
      glows.set(1, hutWin.x - o.x + 1, hutWin.y - o.y + 0.2, hutWin.z - o.z - 0.5, 6, 0.6, 2.2, 1.2, 0.45);
      glows.set(2, 0, -50, 0, 0, 0, 0, 0, 0);
      glows.set(3, 0, -50, 0, 0, 0, 0, 0, 0);
      glows.touch();

      acc += dt * 12;
      while (acc >= 1) {
        acc -= 1;
        smoke.emit(chimTop.x, chimTop.y, chimTop.z, 0.4 + rnd() * 0.5, 2.2 + rnd(), (rnd() - 0.5) * 0.5, 5 + rnd() * 2, 1.6, 9, 0.34, 0.37, 0.42, 0.34);
      }
      smoke.update(dt, 0.25, 0.1, 0.25, 0);

      for (const s of shafts) {
        const u = (s.material as THREE.ShaderMaterial).uniforms;
        u.uTime.value = t;
        u.uOp.value = 0.12 + 0.05 * Math.sin(t * 0.3 + u.uSeed.value);
      }
    },
  };
}
