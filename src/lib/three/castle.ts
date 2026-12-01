/**
 * Procedural Hogwarts. Towers, curtain walls, great hall and the covered bridge are merged into
 * two meshes (stone + slate); the cliff is a displaced cylinder; windows are one instanced mesh
 * with flickering HDR colours so they bloom.
 *
 * Local units ≈ metres. Castle base is y = 0, the root lifts it onto the cliff top (y = 33).
 */
import * as THREE from "three";
import type { Ctx } from "./world";
import {
  TAU,
  boxUV,
  makeNoise,
  merge,
  mulberry32,
  place,
  scaleUV,
  setInst,
} from "./util";

export interface Castle {
  root: THREE.Group;
  windows: THREE.InstancedMesh;
  update(t: number): void;
}

// x, z, radius, wall height, roof height
const TOWERS: Array<[number, number, number, number, number]> = [
  [-66, 6, 5.5, 34, 20],
  [-52, -2, 7, 48, 26],
  [-36, 8, 5, 30, 17],
  [-22, -6, 6.5, 58, 28],
  [-6, -16, 5, 70, 24],
  [12, -14, 4.6, 80, 26],
  [24, -4, 7, 64, 30],
  [40, 8, 5.5, 40, 20],
  [54, -2, 8, 56, 28],
  [68, 6, 6, 36, 19],
];

const above = [new THREE.Plane(new THREE.Vector3(0, 1, 0), 0)];

function gable(len: number, hw: number, h: number): THREE.BufferGeometry {
  const s = new THREE.Shape();
  s.moveTo(-hw, 0);
  s.lineTo(hw, 0);
  s.lineTo(0, h);
  s.closePath();
  const g = new THREE.ExtrudeGeometry(s, { depth: len, bevelEnabled: false });
  g.translate(0, 0, -len / 2);
  g.rotateY(Math.PI / 2); // extrusion now runs along x
  return scaleUV(g, 1 / 8, 1 / 8);
}

function makeCliff(ctx: Ctx): THREE.Mesh {
  const g = new THREE.CylinderGeometry(0.9, 1.05, 1, 96, 26, false);
  const nz = makeNoise(5);
  const p = g.attributes.position as THREE.BufferAttribute;
  const H = 46;
  const y0 = -12;
  const sx = 84;
  const sz = 52;
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i);
    const z = p.getZ(i);
    const t = p.getY(i) + 0.5;
    const rho = Math.hypot(x, z);
    let f = 1;
    if (rho > 0.02) {
      const a = Math.atan2(z, x);
      const n = nz.fbm(
        Math.cos(a) * 2.2 + t * 1.4 + 4,
        Math.sin(a) * 2.2 + t * 1.9,
        4,
      );
      f =
        (1 + (n - 0.5) * 0.5 + 0.035 * Math.sin(t * 38 + n * 9)) *
        (1 + 0.38 * Math.pow(1 - t, 3));
    }
    const bump = t > 0.98 ? (nz.n2(x * 5 + 9, z * 5) - 0.5) * 3 : 0;
    p.setXYZ(i, x * f * sx, y0 + t * H + bump, z * f * sz);
  }
  g.computeVertexNormals();
  scaleUV(g, 24, 3);
  const mat = new THREE.MeshStandardMaterial({
    map: ctx.tex.rock.map,
    bumpMap: ctx.tex.rock.bump,
    bumpScale: 3,
    color: 0x8a93a6,
    roughness: 1,
    clippingPlanes: above,
  });
  const m = new THREE.Mesh(g, mat);
  m.castShadow = true;
  m.receiveShadow = true;
  return m;
}

export function buildCastle(
  ctx: Ctx,
  o: { cliff?: boolean; bridge?: boolean } = {},
): Castle {
  const { tex } = ctx;
  const rnd = mulberry32(2024);
  const stone: THREE.BufferGeometry[] = [];
  const roof: THREE.BufferGeometry[] = [];
  const wins: number[][] = []; // x, y, z, rotY, sx, sy

  const bx = (
    w: number,
    h: number,
    d: number,
    x: number,
    y: number,
    z: number,
    list: THREE.BufferGeometry[] = stone,
    uvScale = 1 / 12,
  ) => {
    const g = new THREE.BoxGeometry(w, h, d);
    place(g, x, y, z);
    boxUV(g, uvScale);
    list.push(g);
  };

  /* round towers with flared witch-hat roofs */
  for (const [x, z, r, h, rh] of TOWERS) {
    const body = new THREE.CylinderGeometry(r * 0.94, r, h, 22, 1, true);
    scaleUV(body, (TAU * r) / 12, h / 12);
    stone.push(place(body, x, h / 2, z));
    const ledge = new THREE.CylinderGeometry(r * 1.18, r * 1.1, 1.8, 22);
    scaleUV(ledge, (TAU * r) / 12, 0.2);
    stone.push(place(ledge, x, h + 0.9, z));
    const prof = (
      [
        [1.28, 0],
        [1.06, 0.16],
        [0.7, 0.4],
        [0.38, 0.64],
        [0.16, 0.86],
        [0.02, 1],
      ] as const
    ).map(([a, b]) => new THREE.Vector2(a * r, b * rh));
    const rg = new THREE.LatheGeometry(prof, 22);
    scaleUV(rg, (TAU * r * 1.2) / 8, (rh * 1.2) / 8);
    roof.push(place(rg, x, h + 1.8, z));
    stone.push(
      place(
        new THREE.CylinderGeometry(0.08, 0.18, 5, 5),
        x,
        h + 1.8 + rh + 1.6,
        z,
      ),
    );

    const rows = Math.max(2, Math.floor(h / 11));
    for (let k = 1; k <= rows; k++) {
      const y = (h * k) / (rows + 0.7);
      for (const a of [-0.8, -0.3, 0.2, 0.7]) {
        if (rnd() < 0.45) {
          const rr = r * 0.97 + 0.08;
          wins.push([
            x + Math.sin(a) * rr,
            y,
            z + Math.cos(a) * rr,
            a,
            0.95,
            2.1,
          ]);
        }
      }
    }
  }

  /* walls, great hall, keeps */
  bx(150, 20, 9, 0, 10, 6);
  for (let x = -72; x <= 72; x += 4.5) bx(2.4, 2.2, 1.2, x, 21.1, 10.2);
  bx(56, 28, 24, 0, 14, -8);
  const hallRoof = gable(58, 14, 15);
  roof.push(place(hallRoof, 0, 28, -8));
  for (let i = 0; i < 7; i++) wins.push([-21 + i * 7, 24, 4.06, 0, 1.6, 5]);
  for (let x = -66; x <= 66; x += 7)
    if (rnd() < 0.75) wins.push([x, 11, 10.56, 0, 0.9, 2.2]);

  for (const [x, z, w, h] of [
    [-34, -18, 16, 46],
    [34, -20, 18, 52],
  ] as const) {
    bx(w, h, w, x, h / 2, z);
    const c = new THREE.ConeGeometry(w * 0.78, 20, 4, 1);
    c.rotateY(Math.PI / 4);
    scaleUV(c, 3.5, 3);
    roof.push(place(c, x, h + 10, z));
    for (let k = 1; k < 5; k++) {
      if (rnd() < 0.7)
        wins.push([x - w * 0.2, (h * k) / 5.2, z + w / 2 + 0.06, 0, 1, 2.2]);
      if (rnd() < 0.7)
        wins.push([x + w * 0.2, (h * k) / 5.2, z + w / 2 + 0.06, 0, 1, 2.2]);
    }
  }

  /* covered bridge on stone arches, ending in a gatehouse */
  if (o.bridge) {
    bx(120, 2.4, 8, -133, 18.5, 8);
    for (let k = 0; k < 5; k++) bx(5, 60, 6.4, -88 - k * 22, -11, 8);
    for (let k = 0; k < 4; k++) {
      const arch = new THREE.TorusGeometry(8.6, 1.2, 6, 16, Math.PI);
      scaleUV(arch, 2, 1);
      stone.push(place(arch, -99 - k * 22, 8.4, 8));
    }
    for (let x = -76; x >= -190; x -= 7.6) {
      bx(0.5, 6, 0.5, x, 22, 4.4);
      bx(0.5, 6, 0.5, x, 22, 11.6);
    }
    roof.push(place(gable(122, 6, 5), -133, 23.2, 8));
    bx(9, 62, 9, -188, -9, 8);
    const gc = new THREE.ConeGeometry(7.4, 11, 4, 1);
    gc.rotateY(Math.PI / 4);
    scaleUV(gc, 3, 2);
    roof.push(place(gc, -188, 27.5, 8));
    wins.push([-188, 12, 12.56, 0, 1, 2.4]);
  }

  /* materials & meshes */
  const stoneMat = new THREE.MeshStandardMaterial({
    map: tex.stone.map,
    bumpMap: tex.stone.bump,
    bumpScale: 2,
    color: 0x9aa3b8,
    roughness: 0.92,
    clippingPlanes: above,
  });
  const roofMat = new THREE.MeshStandardMaterial({
    map: tex.slate.map,
    bumpMap: tex.slate.bump,
    bumpScale: 1.5,
    color: 0x8d97b0,
    roughness: 0.8,
    side: THREE.DoubleSide, // lathe / extruded roofs: safe whatever the winding
    clippingPlanes: above,
  });
  const castle = new THREE.Group();
  const stoneMesh = new THREE.Mesh(merge(stone), stoneMat);
  const roofMesh = new THREE.Mesh(merge(roof), roofMat);
  for (const m of [stoneMesh, roofMesh]) {
    m.castShadow = true;
    m.receiveShadow = true;
    castle.add(m);
  }

  /* windows */
  const n = wins.length;
  const winGeo = new THREE.PlaneGeometry(1, 1);
  const windows = new THREE.InstancedMesh(
    winGeo,
    new THREE.MeshBasicMaterial({ color: 0xffffff }),
    n,
  );
  windows.frustumCulled = false;
  const ph = new Float32Array(n);
  const sp = new Float32Array(n);
  const base = new Float32Array(n);
  wins.forEach(([x, y, z, ry, sx, sy], i) => {
    setInst(windows, i, x, y, z, sx, sy, 1, ry);
    ph[i] = rnd() * 6.28;
    sp[i] = 0.4 + rnd() * 1.6;
    base[i] = 0.6 + rnd() * 0.5;
  });
  castle.add(windows);
  castle.position.y = 33;

  const root = new THREE.Group();
  if (o.cliff) root.add(makeCliff(ctx));
  root.add(castle);

  const col = new THREE.Color();
  let frame = 0;
  const update = (t: number) => {
    if (frame++ % 2) return;
    for (let i = 0; i < n; i++) {
      const k =
        base[i] *
        (0.82 +
          0.18 * Math.sin(t * sp[i] + ph[i]) +
          0.06 * Math.sin(t * sp[i] * 3.7 + ph[i] * 2));
      windows.setColorAt(i, col.setRGB(2.6 * k, 1.55 * k, 0.6 * k));
    }
    if (windows.instanceColor) windows.instanceColor.needsUpdate = true;
  };
  update(0);
  return { root, windows, update };
}
