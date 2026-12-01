/** Scene 2 – Quidditch pitch at dusk: mown grass, hoops, gallery stands, banners, the snitch, riders. */
import * as THREE from "three";
import type { Ctx, SceneModule } from "../world";
import { buildCastle } from "../castle";
import { Particles, makeFliers, makeMist } from "../fx";
import { boxUV, makeInst, makeNoise, merge, mulberry32, place, qty, scaleUV, setInst, smooth, terrain } from "../util";

const HOUSES: Array<[string, string, number]> = [
  ["#8a1018", "#e0b040", 0x9a1620],
  ["#15613a", "#cfd6dc", 0x1c7a48],
  ["#1c3f8a", "#b8873a", 0x2850a8],
  ["#d9a91f", "#1a1408", 0xd9a91f],
];

function rider(house: number): THREE.Group {
  const g = new THREE.Group();
  const dark = new THREE.MeshStandardMaterial({ color: 0x16131b, roughness: 1 });
  const cloth = new THREE.MeshStandardMaterial({ color: house, roughness: 0.85, side: THREE.DoubleSide });
  const broom = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.1, 3.4, 6).rotateZ(Math.PI / 2), new THREE.MeshStandardMaterial({ color: 0x4a3220, roughness: 0.8 }));
  const bristles = new THREE.Mesh(new THREE.ConeGeometry(0.4, 1.3, 8).rotateZ(Math.PI / 2), dark);
  bristles.position.x = -2.3;
  const torso = new THREE.Mesh(new THREE.CapsuleGeometry(0.36, 0.9, 4, 8), cloth);
  torso.position.set(0.1, 0.85, 0);
  torso.rotation.z = -0.9;
  const head = new THREE.Mesh(new THREE.SphereGeometry(0.27, 8, 6), dark);
  head.position.set(0.75, 1.4, 0);
  const cape = new THREE.Mesh(new THREE.ConeGeometry(0.65, 2.2, 8, 1, true).rotateZ(Math.PI / 2), cloth);
  cape.position.set(-1.0, 0.95, 0);
  g.add(broom, bristles, torso, head, cape);
  return g;
}

export function buildPitchScene(ctx: Ctx, o: THREE.Vector3, slot: number): SceneModule {
  const { sh, tex } = ctx;
  const mob = ctx.mobile;
  const group = new THREE.Group();
  group.position.copy(o);
  const rnd = mulberry32(777);
  const nz = makeNoise(17);
  const ups: Array<(t: number, dt: number) => void> = [];
  const PZ = -60; // pitch centre

  const ell = (x: number, z: number) => Math.hypot(x / 78, (z - PZ) / 128);
  const hgt = (x: number, z: number) =>
    smooth(1.0, 1.9, ell(x, z)) * (14 + 44 * nz.fbm(x * 0.01 + 3, z * 0.01, 4)) + (nz.fbm(x * 0.08, z * 0.08, 2) - 0.5) * 0.25;

  /* grass + rolling hills */
  const gGeo = terrain(
    700, 760, mob ? 110 : 170, mob ? 120 : 190,
    (x, z) => hgt(x, z - 100),
    (x, y, z) => {
      const zs = z - 100;
      const e = ell(x, zs);
      if (e < 1.02) {
        const stripe = Math.floor((zs - PZ + 400) / 10) % 2 ? 1.0 : 0.76;
        return [1.15 * stripe, 1.5 * stripe, 0.95 * stripe];
      }
      const v = 0.55 + 0.5 * nz.n2(x * 0.05, zs * 0.05);
      const rock = smooth(30, 55, y);
      return [0.7 * v + rock * 0.2, 0.9 * v + rock * 0.1, 0.65 * v + rock * 0.2];
    },
  );
  scaleUV(gGeo, 85, 95);
  const ground = new THREE.Mesh(
    gGeo,
    new THREE.MeshStandardMaterial({ vertexColors: true, map: tex.grass.map, bumpMap: tex.grass.bump, bumpScale: 1.5, roughness: 1 }),
  );
  ground.position.z = -100;
  ground.receiveShadow = true;
  group.add(ground);

  /* the distant castle on its hill */
  const castle = buildCastle(ctx, { cliff: true, bridge: false });
  const cy = hgt(-230, -430);
  castle.root.position.set(-230, cy + 4, -430);
  castle.root.scale.setScalar(1.1);
  castle.root.rotation.y = 0.5;
  group.add(castle.root);
  ups.push((t) => castle.update(t));

  /* goal hoops */
  const gold = new THREE.MeshStandardMaterial({ color: 0xe2b447, metalness: 0.7, roughness: 0.35, emissive: 0x3a2200, emissiveIntensity: 0.8 });
  const hoopZ = -150;
  for (const [dx, h] of [[-13, 22], [0, 30], [13, 22]] as const) {
    const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.4, 0.55, h, 8), gold);
    pole.position.set(dx, h / 2, hoopZ);
    const ring = new THREE.Mesh(new THREE.TorusGeometry(3.6, 0.32, 8, 40), gold);
    ring.position.set(dx, h + 3.3, hoopZ);
    pole.castShadow = ring.castShadow = true;
    group.add(pole, ring);
  }
  const centre = new THREE.Mesh(new THREE.RingGeometry(9.4, 10, 48).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: 0x9cb08a, transparent: true, opacity: 0.35 }));
  centre.position.set(0, 0.15, PZ);
  group.add(centre);

  /* gallery stands */
  const woodG: THREE.BufferGeometry[] = [];
  const bx = (w: number, h: number, d: number, x: number, y: number, z: number) =>
    woodG.push(boxUV(place(new THREE.BoxGeometry(w, h, d), x, y, z), 1 / 6));
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) bx(1.2, 34, 1.2, sx * 5.5, 17, sz * 5.5);
  bx(15, 1, 15, 0, 13, 0);
  bx(15, 1, 15, 0, 25, 0);
  bx(15, 1.4, 0.4, 0, 26.2, 7.3);
  bx(15, 1.4, 0.4, 0, 14.2, 7.3);
  bx(0.4, 1.4, 15, 7.3, 26.2, 0);
  bx(0.4, 1.4, 15, -7.3, 26.2, 0);
  const woodMat = new THREE.MeshStandardMaterial({ map: tex.wood.map, bumpMap: tex.wood.bump, bumpScale: 2, color: 0x8a6a4a, roughness: 0.9 });
  const roofG = new THREE.ConeGeometry(11.5, 10, 4, 1);
  roofG.rotateY(Math.PI / 4);
  scaleUV(roofG, 3, 2);
  place(roofG, 0, 39, 0);
  const roofMat = new THREE.MeshStandardMaterial({ map: tex.slate.map, color: 0x7a5a5a, roughness: 0.8, side: THREE.DoubleSide });

  const spots: Array<[number, number]> = [];
  for (const z of [-165, -125, -85, -45, -5, 35]) {
    const hw = 78 * Math.sqrt(Math.max(0.05, 1 - ((z - PZ) / 128) ** 2)) + 15;
    spots.push([-hw, z], [hw, z]);
  }
  const stands = makeInst(merge(woodG), woodMat, spots.length, true);
  const roofs = makeInst(roofG, roofMat, spots.length, true);
  const crowdN = qty(mob, 30);
  const crowd = makeInst(new THREE.CapsuleGeometry(0.4, 0.9, 3, 6), new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 1 }), spots.length * crowdN);
  const torchGeo = new THREE.BoxGeometry(0.5, 0.9, 0.5);
  const torches = makeInst(torchGeo, new THREE.MeshBasicMaterial({ color: new THREE.Color(2.8, 1.5, 0.5) }), spots.length * 2);
  const glows = new Particles(sh, spots.length * 2 + 2, { soft: 2.4, core: 1 });
  const torchPos: Array<[number, number, number]> = [];
  const tint = new THREE.Color();
  let ci = 0;
  spots.forEach(([x, z], i) => {
    const sy = 0.9 + (i % 3) * 0.1;
    setInst(stands, i, x, 0, z, 1, sy, 1);
    setInst(roofs, i, x, 0, z, 1, sy, 1);
    for (let k = 0; k < crowdN; k++) {
      const upper = k % 2 === 0;
      const cx = x + (rnd() - 0.5) * 12;
      const cz = z + (rnd() - 0.5) * 12;
      setInst(crowd, ci, cx, (upper ? 25.6 : 13.6) * sy + 0.9, cz, 1, 0.9 + rnd() * 0.3, 1);
      crowd.setColorAt(ci++, tint.setHex(HOUSES[Math.floor(rnd() * 4)][2]).multiplyScalar(0.5 + rnd() * 0.5));
    }
    for (const s of [-1, 1]) {
      const tx = x + s * 6.8;
      const ty = 27.6 * sy;
      setInst(torches, i * 2 + (s > 0 ? 1 : 0), tx, ty, z + 7);
      torchPos.push([tx, ty + 1.2, z + 7]);
    }
  });
  crowd.count = ci;
  group.add(stands, roofs, crowd, torches, glows.points);

  /* hanging house banners that ripple in the wind */
  const banners: Array<{ geo: THREE.PlaneGeometry; ph: number; base: Float32Array }> = [];
  spots.forEach(([x, z], i) => {
    const sy = 0.9 + (i % 3) * 0.1;
    for (const s of [-1, 1]) {
      const [a, b] = HOUSES[(i + (s > 0 ? 1 : 0)) % 4];
      const geo = new THREE.PlaneGeometry(3.2, 9, 3, 12);
      const m = new THREE.Mesh(
        geo,
        new THREE.MeshStandardMaterial({ map: tex.banner(a, b), roughness: 0.9, side: THREE.DoubleSide }),
      );
      m.position.set(x + s * 3.2, 19.5 * sy, z + 7.6);
      m.castShadow = true;
      group.add(m);
      banners.push({ geo, ph: rnd() * 6.28, base: (geo.attributes.position.array as Float32Array).slice() });
    }
  });
  ups.push((t) => {
    for (const b of banners) {
      const p = b.geo.attributes.position as THREE.BufferAttribute;
      for (let i = 0; i < p.count; i++) {
        const y = b.base[i * 3 + 1];
        const f = (4.5 - y) / 9;
        p.setZ(i, Math.sin(y * 0.5 + t * 2.2 + b.ph + b.base[i * 3] * 0.6) * 0.5 * f);
      }
      p.needsUpdate = true;
      b.geo.computeVertexNormals();
    }
  });

  /* the golden snitch + sparkling trail */
  const goldBasic = new THREE.MeshBasicMaterial({ color: new THREE.Color(3.2, 2.2, 0.7) });
  const snitch = new THREE.Group();
  snitch.add(new THREE.Mesh(new THREE.SphereGeometry(0.4, 12, 10), goldBasic));
  const wingMat = new THREE.MeshBasicMaterial({ color: new THREE.Color(1.6, 1.4, 0.9), transparent: true, opacity: 0.8, side: THREE.DoubleSide });
  const wl = new THREE.Mesh(new THREE.PlaneGeometry(0.2, 1.3).translate(0, 0.65, 0), wingMat);
  const wr = new THREE.Mesh(new THREE.PlaneGeometry(0.2, 1.3).translate(0, 0.65, 0), wingMat);
  wl.rotation.z = 0.9;
  wr.rotation.z = -0.9;
  snitch.add(wl, wr);
  group.add(snitch);
  const trail = new Particles(sh, 140, { soft: 2, core: 0.6 });
  group.add(trail.points);
  const snitchAt = (t: number, v: THREE.Vector3) =>
    v.set(40 * Math.sin(t * 0.55) + 8 * Math.sin(t * 2.1), 15 + 6 * Math.sin(t * 0.8 + 1) + 2 * Math.sin(t * 3.3), -45 + 60 * Math.sin(t * 0.37 + 0.5));

  /* broom riders */
  const riders = Array.from({ length: mob ? 4 : 7 }, (_, i) => {
    const g = rider(HOUSES[i % 4][2]);
    group.add(g);
    return { g, cx: (rnd() - 0.5) * 30, cz: PZ + (rnd() - 0.5) * 60, rx: 35 + rnd() * 40, rz: 60 + rnd() * 60, w: (0.12 + rnd() * 0.14) * (i % 2 ? 1 : -1), ph: rnd() * 6.28, y: 10 + rnd() * 26, tilt: rnd() * 6 };
  });
  const tmp = new THREE.Vector3();

  /* ambience */
  for (const [y, op, rep, sp] of [
    [1.5, 0.32, 2.2, [0.004, 0.002]],
    [5, 0.22, 1.5, [-0.003, 0.002]],
  ] as Array<[number, number, number, [number, number]]>) {
    const m = makeMist(sh, tex.cloud, { size: 700, y, color: [0.42, 0.3, 0.36], opacity: op, rep, speed: sp });
    m.mesh.position.z = -100;
    group.add(m.mesh);
    ups.push((_t, dt) => m.update(dt));
  }
  const motes = makeFliers(sh, { count: qty(mob, 170), box: [170, 44, 250], center: [o.x, o.y + 22, o.z - 60], color: [1.0, 0.65, 0.35], size: 0.2, speed: 0.4, rise: 0.08, seed: 12 });
  group.add(motes.points);

  const L0 = ctx.lights[slot];
  const L1 = ctx.lights[slot + 1];
  const L2 = ctx.lights[slot + 2];

  return {
    group,
    update(t, dt) {
      for (const u of ups) u(t, dt);

      snitchAt(t, tmp);
      snitch.position.copy(tmp);
      const flap = Math.sin(t * 60) * 0.5;
      wl.rotation.z = 0.9 + flap;
      wr.rotation.z = -0.9 - flap;
      trail.emit(tmp.x, tmp.y, tmp.z, (rnd() - 0.5) * 1.4, (rnd() - 0.5) * 1.4, (rnd() - 0.5) * 1.4, 0.7, 0.8, -0.5, 1.8, 1.3, 0.5, 0.9);
      trail.update(dt, 1.2, 0);

      for (let i = 0; i < torchPos.length; i++) {
        const f = 0.85 + 0.15 * Math.sin(t * (4 + (i % 5)) + i) * Math.sin(t * 1.7 + i * 2);
        glows.set(i, torchPos[i][0], torchPos[i][1], torchPos[i][2], 4.2 * f, 0.7, 2.6, 1.4, 0.5);
      }
      glows.set(torchPos.length, tmp.x, tmp.y, tmp.z, 4, 0.9, 3, 2.2, 0.8);
      glows.touch();

      L0.color.setHex(0xffc85a); L0.distance = 45; L0.decay = 2;
      L0.position.set(o.x + tmp.x, o.y + tmp.y, o.z + tmp.z);
      L0.intensity = 700;
      L1.intensity = 0;
      L2.intensity = 0;

      for (const r of riders) {
        const a = t * r.w + r.ph;
        const x = r.cx + Math.cos(a) * r.rx;
        const z = r.cz + Math.sin(a) * r.rz;
        const y = r.y + Math.sin(t * 0.7 + r.tilt) * 3;
        const vx = -Math.sin(a) * r.rx * r.w;
        const vz = Math.cos(a) * r.rz * r.w;
        r.g.position.set(x, y, z);
        r.g.rotation.set(0, Math.atan2(-vz, vx), Math.cos(t * 0.7 + r.tilt) * 0.12);
      }
    },
  };
}
