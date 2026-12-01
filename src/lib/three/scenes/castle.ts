/** Scene 0 – Hogwarts by moonlight: castle on its cliff, black lake + reflection, pines, mist, owls. */
import * as THREE from "three";
import type { Ctx, SceneModule } from "../world";
import { buildCastle } from "../castle";
import { makeMist, makeWater } from "../fx";
import { lerp, makeInst, makeNoise, makePine, mulberry32, qty, setInst, smooth, terrain } from "../util";

export function buildCastleScene(ctx: Ctx, o: THREE.Vector3): SceneModule {
  const { sh, tex } = ctx;
  const group = new THREE.Group();
  group.position.copy(o);
  const nz = makeNoise(77);
  const rnd = mulberry32(12);
  const ups: Array<(t: number, dt: number) => void> = [];
  const CX = 85;
  const CZ = -150;

  /* land: banks left/right, mountains at the back, lake bed in between */
  const hgt = (x: number, z: number) => {
    const bank = smooth(105, 190, Math.abs(x - 10)) * (16 + 28 * nz.fbm(x * 0.012 + 4, z * 0.012, 4));
    const back = smooth(-240, -420, z) * (30 + 120 * nz.ridged(x * 0.006 + 9, z * 0.006, 4));
    const rough = (nz.fbm(x * 0.06, z * 0.06, 3) - 0.5) * 4 * smooth(0, 6, bank + back);
    return -7 + bank + back + rough;
  };
  const geo = terrain(
    760, 640, ctx.mobile ? 110 : 190, ctx.mobile ? 94 : 160,
    (x, z) => hgt(x, z - 120),
    (x, y, z, ny) => {
      const rock = Math.min(1, smooth(0.82, 0.55, ny) + smooth(55, 110, y) * 0.6);
      const shore = 1 - smooth(3, -2, y) * 0.5;
      const v = 0.8 + 0.4 * nz.n2(x * 0.1, z * 0.1);
      return [
        lerp(0.04, 0.2, rock) * shore * v,
        lerp(0.085, 0.21, rock) * shore * v,
        lerp(0.06, 0.25, rock) * shore * v,
      ];
    },
  );
  const land = new THREE.Mesh(
    (() => {
      const uv = geo.attributes.uv as THREE.BufferAttribute;
      for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * 48, uv.getY(i) * 40);
      return geo;
    })(),
    new THREE.MeshStandardMaterial({
      vertexColors: true,
      map: tex.rock.map,
      bumpMap: tex.rock.bump,
      bumpScale: 2,
      roughness: 1,
    }),
  );
  land.position.z = -120;
  land.receiveShadow = true;
  group.add(land);

  /* lake */
  const water = makeWater(sh, { size: 1000, deep: 0x050a14 });
  water.position.z = -120;
  group.add(water);

  /* the castle and its reflection */
  const castle = buildCastle(ctx, { cliff: true, bridge: true });
  castle.root.position.set(CX, 0, CZ);
  castle.root.rotation.y = -0.35;
  group.add(castle.root);

  const mirror = castle.root.clone(true);
  const mirrorMat = new THREE.MeshBasicMaterial({
    color: 0x0a1220,
    clippingPlanes: [new THREE.Plane(new THREE.Vector3(0, -1, 0), 0)],
  });
  const srcWin: THREE.InstancedMesh[] = [];
  const dstWin: THREE.InstancedMesh[] = [];
  castle.root.traverse((c) => {
    if ((c as THREE.InstancedMesh).isInstancedMesh) srcWin.push(c as THREE.InstancedMesh);
  });
  mirror.traverse((c) => {
    if ((c as THREE.InstancedMesh).isInstancedMesh) {
      dstWin.push(c as THREE.InstancedMesh);
    } else if ((c as THREE.Mesh).isMesh) {
      (c as THREE.Mesh).material = mirrorMat;
      c.castShadow = false;
      c.receiveShadow = false;
    }
  });
  dstWin.forEach((d, i) => {
    d.instanceColor = srcWin[i].instanceColor; // share the flicker
    d.castShadow = false;
  });
  mirror.scale.y = -1;
  group.add(mirror);
  ups.push((t) => castle.update(t));

  /* pines on the banks */
  const pineMat = new THREE.MeshStandardMaterial({ color: 0x0c1b16, roughness: 1 });
  const N = qty(ctx.mobile, 220);
  const pines = makeInst(makePine(), pineMat, N, false);
  let n = 0;
  for (let tries = 0; tries < N * 8 && n < N; tries++) {
    const x = (rnd() - 0.5) * 700;
    const z = -430 + rnd() * 540;
    const y = hgt(x, z);
    if (y < 3 || y > 70) continue;
    if (((x - CX) / 100) ** 2 + ((z - CZ) / 70) ** 2 < 1) continue;
    const h = 14 + rnd() * 26;
    setInst(pines, n++, x, y - 0.5, z, h * 0.26, h / 1.2, h * 0.26, rnd() * 6.28);
  }
  pines.count = n;
  group.add(pines);

  /* mist drifting over the lake and hugging the cliff */
  for (const [y, op, rep, sp, c] of [
    [3, 0.55, 2.4, [0.004, 0.0016], [0.16, 0.22, 0.34]],
    [10, 0.38, 1.7, [-0.003, 0.002], [0.18, 0.25, 0.38]],
    [22, 0.24, 1.2, [0.002, -0.001], [0.2, 0.27, 0.42]],
  ] as Array<[number, number, number, [number, number], [number, number, number]]>) {
    const mist = makeMist(sh, tex.cloud, { size: 900, y, color: c, opacity: op, rep, speed: sp });
    mist.mesh.position.z = -120;
    group.add(mist.mesh);
    ups.push((_t, dt) => mist.update(dt));
  }

  /* owls circling the towers */
  const owlMat = new THREE.MeshStandardMaterial({ color: 0x15121a, roughness: 1, side: THREE.DoubleSide });
  const bodyGeo = new THREE.SphereGeometry(0.5, 8, 6).scale(1.1, 0.7, 0.7);
  const wingR = new THREE.PlaneGeometry(0.9, 2.2).rotateX(-Math.PI / 2).translate(0, 0, 1.1);
  const wingL = new THREE.PlaneGeometry(0.9, 2.2).rotateX(-Math.PI / 2).translate(0, 0, -1.1);
  const owls = Array.from({ length: ctx.mobile ? 4 : 7 }, () => {
    const g = new THREE.Group();
    g.add(new THREE.Mesh(bodyGeo, owlMat));
    const wr = new THREE.Mesh(wingR, owlMat);
    const wl = new THREE.Mesh(wingL, owlMat);
    g.add(wr, wl);
    group.add(g);
    return { g, wr, wl, r: 45 + rnd() * 80, sp: (0.12 + rnd() * 0.16) * (rnd() < 0.5 ? 1 : -1), ph: rnd() * 6.28, y: 85 + rnd() * 50, fl: 6 + rnd() * 3 };
  });
  ups.push((t) => {
    for (const w of owls) {
      const a = t * w.sp + w.ph;
      const x = CX - 15 + Math.cos(a) * w.r;
      const z = CZ + Math.sin(a) * w.r * 0.7;
      const y = w.y + Math.sin(t * 0.4 + w.ph) * 6;
      const vx = -Math.sin(a) * w.sp;
      const vz = Math.cos(a) * w.sp * 0.7;
      w.g.position.set(x, y, z);
      w.g.rotation.y = Math.atan2(-vz, vx);
      const f = 0.35 + 0.65 * Math.sin(t * w.fl + w.ph);
      w.wr.rotation.x = -f;
      w.wl.rotation.x = f;
    }
  });

  return {
    group,
    update(t, dt) {
      for (const u of ups) u(t, dt);
    },
  };
}
