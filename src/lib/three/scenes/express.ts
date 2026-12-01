/** Scene 4 – The Hogwarts Express crossing a 24-arch viaduct above a moonlit loch. */
import * as THREE from "three";
import type { Ctx, SceneModule } from "../world";
import { Particles, makeFliers, makeMist, makeWater } from "../fx";
import { boxUV, jitter, makeInst, makeNoise, makePine, merge, mulberry32, place, qty, scaleUV, setInst, smooth, terrain, lerp } from "../util";

const DZ = -70; // viaduct line
const DECK = 32; // deck height
const SPEED = 14; // train speed, units/s

export function buildExpressScene(ctx: Ctx, o: THREE.Vector3, slot: number): SceneModule {
  const { sh, tex } = ctx;
  const mob = ctx.mobile;
  const group = new THREE.Group();
  group.position.copy(o);
  const rnd = mulberry32(2025);
  const nz = makeNoise(91);
  const ups: Array<(t: number, dt: number) => void> = [];

  /* valley, hills and mountains */
  const hgt = (x: number, z: number) => {
    const valley = smooth(180, 300, Math.abs(x));
    const base = -8 + valley * 52;
    const back = smooth(-130, -420, z) * (40 + 140 * nz.ridged(x * 0.005 + 11, z * 0.005, 4));
    const front = smooth(40, 140, z) * 18;
    const rough = (nz.fbm(x * 0.05, z * 0.05, 3) - 0.5) * 6 * smooth(-4, 20, base + back);
    return base + back + front + rough;
  };
  const gGeo = terrain(
    900, 700, mob ? 130 : 200, mob ? 100 : 160,
    (x, z) => hgt(x, z - 120),
    (x, y, z, ny) => {
      const rock = Math.min(1, smooth(0.8, 0.5, ny) + smooth(45, 110, y) * 0.7);
      const v = 0.8 + 0.4 * nz.n2(x * 0.08, z * 0.08);
      return [lerp(0.04, 0.2, rock) * v, lerp(0.08, 0.21, rock) * v, lerp(0.06, 0.25, rock) * v];
    },
  );
  scaleUV(gGeo, 70, 55);
  const land = new THREE.Mesh(gGeo, new THREE.MeshStandardMaterial({ vertexColors: true, map: tex.rock.map, bumpMap: tex.rock.bump, bumpScale: 2, roughness: 1 }));
  land.position.z = -120;
  land.receiveShadow = true;
  group.add(land);

  const loch = makeWater(sh, { size: 900, deep: 0x050a16 });
  loch.position.z = -120;
  group.add(loch);

  const pineN = qty(mob, 150);
  const pines = makeInst(makePine(), new THREE.MeshStandardMaterial({ color: 0x0b1914, roughness: 1 }), pineN);
  let pn = 0;
  for (let i = 0; i < pineN * 8 && pn < pineN; i++) {
    const x = (rnd() - 0.5) * 800;
    const z = -400 + rnd() * 520;
    const y = hgt(x, z);
    if (y < 2 || y > 70 || (Math.abs(z - DZ) < 14 && y > DECK - 6)) continue;
    const h = 16 + rnd() * 26;
    setInst(pines, pn++, x, y - 0.5, z, h * 0.26, h / 1.2, h * 0.26, rnd() * 6.28);
  }
  pines.count = pn;
  group.add(pines);

  /* the viaduct: 24 arched spans + deck, parapets and rails */
  const S = 22;
  const PW = 2.8;
  const R = S / 2 - PW;
  const shape = new THREE.Shape();
  shape.moveTo(-S / 2, -16);
  shape.lineTo(-S / 2, DECK);
  shape.lineTo(S / 2, DECK);
  shape.lineTo(S / 2, -16);
  shape.lineTo(S / 2 - PW, -16);
  shape.lineTo(S / 2 - PW, 14);
  shape.absarc(0, 14, R, 0, Math.PI, false);
  shape.lineTo(-S / 2 + PW, -16);
  shape.closePath();
  const spanGeo = scaleUV(new THREE.ExtrudeGeometry(shape, { depth: 7, bevelEnabled: false }).translate(0, 0, -3.5), 1 / 12, 1 / 12);
  const stoneMat = new THREE.MeshStandardMaterial({ map: tex.stone.map, bumpMap: tex.stone.bump, bumpScale: 2, color: 0x9aa0b0, roughness: 0.92 });
  const spans = makeInst(spanGeo, stoneMat, 24, true);
  for (let k = 0; k < 24; k++) setInst(spans, k, -253 + k * S, 0, DZ);
  group.add(spans);

  const topG: THREE.BufferGeometry[] = [
    boxUV(place(new THREE.BoxGeometry(528, 1.4, 8), 0, DECK + 0.7, DZ), 1 / 12),
    boxUV(place(new THREE.BoxGeometry(528, 1.6, 0.6), 0, DECK + 2.2, DZ - 3.7), 1 / 12),
    boxUV(place(new THREE.BoxGeometry(528, 1.6, 0.6), 0, DECK + 2.2, DZ + 3.7), 1 / 12),
  ];
  const topMesh = new THREE.Mesh(merge(topG), stoneMat);
  topMesh.castShadow = topMesh.receiveShadow = true;
  const railMat = new THREE.MeshStandardMaterial({ color: 0x2a2d33, metalness: 0.7, roughness: 0.4 });
  const rails = new THREE.Mesh(
    merge([
      place(new THREE.BoxGeometry(528, 0.18, 0.18), 0, DECK + 1.6, DZ - 0.72),
      place(new THREE.BoxGeometry(528, 0.18, 0.18), 0, DECK + 1.6, DZ + 0.72),
      place(new THREE.BoxGeometry(528, 0.3, 3.6), 0, DECK + 1.5, DZ),
    ]),
    railMat,
  );
  group.add(topMesh, rails);

  /* the train (front at local x = 0, running towards +x) */
  const TY = DECK + 1.7; // rail top
  const mat = (color: number, metal = 0.2, rough = 0.6) => new THREE.MeshStandardMaterial({ color, metalness: metal, roughness: rough });
  const red: THREE.BufferGeometry[] = [];
  const black: THREE.BufferGeometry[] = [];
  const brass: THREE.BufferGeometry[] = [];
  const maroon: THREE.BufferGeometry[] = [];
  const roofs: THREE.BufferGeometry[] = [];
  const steel: THREE.BufferGeometry[] = [];
  const wheelSlots: Array<{ x: number; z: number; r: number }> = [];

  red.push(place(new THREE.CylinderGeometry(1.9, 1.9, 13, 24).rotateZ(Math.PI / 2), -8.5, 4.2, 0));
  red.push(place(new THREE.BoxGeometry(0.5, 1.2, 4.4), -0.2, 2.2, 0));
  black.push(place(new THREE.CylinderGeometry(1.95, 1.95, 2, 24).rotateZ(Math.PI / 2), -1.2, 4.2, 0));
  const chimProf = ([[0.45, 0], [0.35, 1.2], [0.4, 2.2], [0.75, 2.9]] as const).map(([a, b]) => new THREE.Vector2(a, b));
  black.push(place(new THREE.LatheGeometry(chimProf, 12), -2.6, 6, 0));
  brass.push(place(new THREE.SphereGeometry(1, 12, 8).scale(1, 0.7, 1), -8, 6.1, 0));
  black.push(place(new THREE.BoxGeometry(5, 5.8, 4.2), -17.6, 4.4, 0));
  roofs.push(place(new THREE.BoxGeometry(5.8, 0.4, 4.8), -17.6, 7.5, 0));
  black.push(place(new THREE.BoxGeometry(14, 0.3, 4.4), -9, 2, 0));
  for (const s of [-1, 1]) steel.push(place(new THREE.BoxGeometry(4, 0.5, 0.5), -5, 1.6, s * 1.9));
  black.push(place(new THREE.BoxGeometry(8.4, 4.2, 4.2), -24.5, 3.9, 0));
  black.push(place(jitter(new THREE.IcosahedronGeometry(2, 1), 0.2, 6).scale(1.5, 0.6, 1), -24.5, 6.2, 0));
  for (const [x, r] of [[-7, 1.5], [-10.5, 1.5], [-14, 1.5], [-2.2, 0.8], [-4.2, 0.8], [-18.4, 0.8], [-21.5, 0.9], [-24.5, 0.9], [-27.5, 0.9]] as const) {
    wheelSlots.push({ x, z: 2.05, r }, { x, z: -2.05, r });
  }
  const CARS = 7;
  const winPos: Array<[number, number]> = [];
  for (let i = 0; i < CARS; i++) {
    const cx = -37 - i * 18.5;
    maroon.push(place(new THREE.BoxGeometry(17, 4.6, 4), cx, 4.3, 0));
    black.push(place(new THREE.BoxGeometry(17, 0.7, 4.05), cx, 2.2, 0));
    roofs.push(place(new THREE.BoxGeometry(17.4, 0.5, 3.8), cx, 6.8, 0));
    roofs.push(place(new THREE.BoxGeometry(17.2, 0.4, 2.6), cx, 7.2, 0));
    for (let k = 0; k < 8; k++) winPos.push([cx - 7 + k * 2, 4.6]);
    for (const dx of [-6, -4.8, 4.8, 6]) wheelSlots.push({ x: cx + dx, z: 2.05, r: 0.8 }, { x: cx + dx, z: -2.05, r: 0.8 });
  }
  const trainMeshes = [
    new THREE.Mesh(merge(red), mat(0xb3141d, 0.45, 0.32)),
    new THREE.Mesh(merge(black), mat(0x14151a, 0.3, 0.55)),
    new THREE.Mesh(merge(brass), mat(0xc59a3a, 0.8, 0.3)),
    new THREE.Mesh(merge(maroon), mat(0x6e1420, 0.25, 0.55)),
    new THREE.Mesh(merge(roofs), mat(0x23262e, 0.2, 0.7)),
    new THREE.Mesh(merge(steel), mat(0x8a8e96, 0.9, 0.3)),
  ];
  const train = new THREE.Group();
  train.position.set(0, TY, DZ);
  for (const m of trainMeshes) {
    m.castShadow = true;
    train.add(m);
  }
  // lit carriage windows (both sides)
  const winMat = new THREE.MeshBasicMaterial({ color: new THREE.Color(2.4, 1.5, 0.7) });
  const wins = makeInst(new THREE.PlaneGeometry(1.1, 1.3), winMat, winPos.length * 2);
  winPos.forEach(([x, y], i) => {
    setInst(wins, i * 2, x, y, 2.03);
    setInst(wins, i * 2 + 1, x, y, -2.03, 1, 1, 1, Math.PI);
  });
  train.add(wins);
  // headlamp
  const lamp = new THREE.Mesh(new THREE.SphereGeometry(0.45, 10, 8), new THREE.MeshBasicMaterial({ color: new THREE.Color(4, 3.6, 2.8) }));
  lamp.position.set(0.3, 3.7, 0);
  train.add(lamp);
  // wheels: unit disc + spokes, rotated every frame
  const wheelGeo = merge([
    new THREE.CylinderGeometry(1, 1, 0.18, 20).rotateX(Math.PI / 2),
    new THREE.BoxGeometry(2, 0.2, 0.26),
    new THREE.BoxGeometry(2, 0.2, 0.26).rotateZ(Math.PI / 3),
    new THREE.BoxGeometry(2, 0.2, 0.26).rotateZ(-Math.PI / 3),
  ]);
  const wheels = makeInst(wheelGeo, mat(0x1c1e24, 0.6, 0.5), wheelSlots.length, true);
  train.add(wheels);
  group.add(train);

  /* steam, embers, glows */
  const steam = new Particles(sh, mob ? 120 : 260, { additive: false, soft: 1.6 });
  const embers = new Particles(sh, 80, { soft: 2, core: 1 });
  const glows = new Particles(sh, 2, { soft: 2.4, core: 1 });
  group.add(steam.points, embers.points, glows.points);
  let acc = 0;
  let accE = 0;
  let trainX = -300;

  /* ambience */
  for (const [y, op, rep, sp] of [
    [8, 0.42, 2.2, [0.004, 0.002]],
    [17, 0.32, 1.6, [-0.003, 0.0015]],
    [27, 0.22, 1.2, [0.002, -0.001]],
  ] as Array<[number, number, number, [number, number]]>) {
    const m = makeMist(sh, tex.cloud, { size: 800, y, color: [0.2, 0.28, 0.4], opacity: op, rep, speed: sp });
    m.mesh.position.z = -100;
    group.add(m.mesh);
    ups.push((_t, dt) => m.update(dt));
  }
  const motes = makeFliers(sh, { count: qty(mob, 150), box: [300, 60, 200], center: [o.x, o.y + 30, o.z - 70], color: [0.2, 0.26, 0.4], size: 0.15, speed: 0.3, rise: 0.05, seed: 31 });
  group.add(motes.points);

  const L0 = ctx.lights[slot];
  const L1 = ctx.lights[slot + 1];
  const L2 = ctx.lights[slot + 2];

  return {
    group,
    update(t, dt) {
      for (const u of ups) u(t, dt);
      trainX = -300 + ((t * SPEED) % 760);
      train.position.x = trainX;

      // wheels roll with the distance travelled
      wheelSlots.forEach((w, i) => setInst(wheels, i, w.x, w.r, w.z, w.r, w.r, 1, 0, 0, -(trainX + w.x) / w.r));
      wheels.instanceMatrix.needsUpdate = true;

      // chimney position in group space
      const cx = trainX - 2.6;
      const cy = TY + 9;
      acc += dt * (mob ? 20 : 32);
      while (acc >= 1) {
        acc -= 1;
        steam.emit(cx, cy, DZ, SPEED * 0.45 + (rnd() - 0.5) * 1.2, 4 + rnd() * 2, (rnd() - 0.5) * 1.5, 5 + rnd() * 1.5, 2.2, 12, 0.45, 0.52, 0.66, 0.5);
      }
      steam.update(dt, 0.45, 0.5, -0.6, 0.3);
      accE += dt * 6;
      while (accE >= 1) {
        accE -= 1;
        embers.emit(cx, cy - 0.3, DZ, SPEED * 0.6 + (rnd() - 0.5) * 3, 5 + rnd() * 5, (rnd() - 0.5) * 3, 1.2 + rnd(), 0.35, -0.2, 2.6, 1.2, 0.4, 1);
      }
      embers.update(dt, 0.6, -4, -1, 0);

      const fl = 0.9 + 0.2 * Math.sin(t * 9) * Math.sin(t * 3.3);
      glows.set(0, trainX + 0.4, TY + 3.7, DZ, 5, 0.9, 3, 2.6, 2);
      glows.set(1, trainX - 18.6, TY + 3, DZ, 6 * fl, 0.7, 2.6, 1.2, 0.4);
      glows.touch();

      L0.color.setHex(0xfff0d0); L0.distance = 45; L0.decay = 2;
      L0.position.set(o.x + trainX + 5, o.y + TY + 3.5, o.z + DZ);
      L0.intensity = 700;
      L1.color.setHex(0xff8a3a); L1.distance = 32; L1.decay = 2;
      L1.position.set(o.x + trainX - 18, o.y + TY + 3.4, o.z + DZ);
      L1.intensity = 520 * fl;
      L2.intensity = 0;
    },
  };
}
