"use client";

import { useLayoutEffect, useMemo, useRef } from "react";
import { useFrame } from "@react-three/fiber";
import * as THREE from "three";
import { WINDOW_LIGHT, canvasTexture, glowTexture, input, rng, smooth } from "./shared";
import { GrandGates } from "./gates";

/** Gate position in castle-local space; the camera flies here on scroll. */
export const GATE_LOCAL = new THREE.Vector3(-0.9, 0.55, 0.7);

type Tower = { x: number; z: number; r: number; h: number; roof: number };
type Block = { x: number; z: number; w: number; h: number; d: number; roof?: number };

const TOWERS: Tower[] = [
  { x: 3.0, z: 0.1, r: 0.3, h: 5.0, roof: 1.4 }, // astronomy tower
  { x: 2.0, z: -0.6, r: 0.4, h: 3.3, roof: 1.0 },
  { x: -2.6, z: 0.1, r: 0.45, h: 3.8, roof: 1.25 },
  { x: -3.7, z: -0.2, r: 0.3, h: 2.6, roof: 0.9 },
  { x: 0.1, z: -0.9, r: 0.3, h: 3.1, roof: 1.0 },
  { x: 4.0, z: -0.3, r: 0.24, h: 2.4, roof: 0.8 },
  { x: -1.75, z: -1.0, r: 0.22, h: 4.4, roof: 1.15 },
  { x: -1.55, z: 0.45, r: 0.24, h: 2.1, roof: 0.7 }, // gate flanks
  { x: -0.25, z: 0.45, r: 0.24, h: 2.1, roof: 0.7 },
  { x: 1.1, z: -1.5, r: 0.2, h: 3.9, roof: 0.9 },
];

const BLOCKS: Block[] = [
  { x: 1.05, z: 0, w: 2.6, h: 1.8, d: 1.1, roof: 0.75 }, // great hall
  { x: -0.9, z: 0.05, w: 1.3, h: 1.45, d: 1.3 }, // gatehouse
  { x: -3.1, z: -0.1, w: 1.0, h: 1.6, d: 0.8, roof: 0.4 },
  { x: 2.45, z: -0.2, w: 1.1, h: 2.1, d: 1.0, roof: 0.5 },
  { x: 3.55, z: -0.2, w: 0.9, h: 1.4, d: 0.8, roof: 0.35 },
  { x: -0.6, z: -1.1, w: 2.6, h: 2.6, d: 1.0, roof: 0.8 },
];

const stoneMat = () =>
  new THREE.MeshStandardMaterial({ color: "#1b1a27", roughness: 0.95, metalness: 0.05 });
const roofMat = () =>
  new THREE.MeshStandardMaterial({ color: "#141320", roughness: 0.8, metalness: 0.2 });

/** Window slots: [x, y, z, w, h]. */
function buildWindows(lite: boolean) {
  const rand = rng(97);
  const out: number[][] = [];
  for (const t of TOWERS) {
    const rows = Math.floor(t.h / 0.55);
    for (let i = 1; i < rows; i++) {
      if (rand() < (lite ? 0.55 : 0.4)) continue;
      out.push([t.x, i * 0.55, t.z + t.r + 0.005, 0.07, 0.13]);
    }
  }
  for (const b of BLOCKS) {
    const cols = Math.max(1, Math.floor(b.w / 0.32));
    const rows = Math.max(1, Math.floor(b.h / 0.5));
    for (let r = 0; r < rows; r++) {
      for (let c = 0; c < cols; c++) {
        if (b === BLOCKS[1] && r === 0) continue; // gate
        if (rand() < 0.45) continue;
        const tall = b === BLOCKS[0];
        out.push([
          b.x - b.w / 2 + (c + 0.5) * (b.w / cols),
          0.35 + r * 0.5 + (tall ? 0.15 : 0),
          b.z + b.d / 2 + 0.005,
          tall ? 0.09 : 0.07,
          tall ? 0.34 : 0.13,
        ]);
      }
    }
  }
  return out;
}

function Windows({ lite }: { lite: boolean }) {
  const ref = useRef<THREE.InstancedMesh>(null);
  const slots = useMemo(() => buildWindows(lite), [lite]);
  const last = useRef(0);
  const geo = useMemo(() => new THREE.PlaneGeometry(1, 1), []);
  const mat = useMemo(() => new THREE.MeshBasicMaterial({ toneMapped: false }), []);

  useLayoutEffect(() => {
    const m = ref.current;
    if (!m) return;
    const o = new THREE.Object3D();
    const c = new THREE.Color(WINDOW_LIGHT);
    slots.forEach(([x, y, z, w, h], i) => {
      o.position.set(x, y, z);
      o.scale.set(w, h, 1);
      o.updateMatrix();
      m.setMatrixAt(i, o.matrix);
      m.setColorAt(i, c);
    });
    m.instanceMatrix.needsUpdate = true;
    if (m.instanceColor) m.instanceColor.needsUpdate = true;
  }, [slots]);

  // Candle-lit flicker: re-tint a handful of windows a few times a second.
  useFrame(({ clock }) => {
    const m = ref.current;
    if (!m || clock.elapsedTime - last.current < 0.12) return;
    last.current = clock.elapsedTime;
    const c = new THREE.Color();
    for (let k = 0; k < 4; k++) {
      const i = Math.floor(Math.random() * slots.length);
      const v = Math.random();
      c.set(WINDOW_LIGHT).multiplyScalar(v < 0.06 ? 0.15 : 0.7 + v * 0.6);
      m.setColorAt(i, c);
    }
    if (m.instanceColor) m.instanceColor.needsUpdate = true;
  });

  return <instancedMesh ref={ref} args={[geo, mat, slots.length]} frustumCulled={false} />;
}

function Gate() {
  const left = useRef<THREE.Group>(null);
  const right = useRef<THREE.Group>(null);
  const glow = useRef<THREE.Sprite>(null);
  const archShape = useMemo(() => {
    const s = new THREE.Shape();
    s.moveTo(-0.32, 0);
    s.lineTo(-0.32, 0.55);
    s.absarc(0, 0.55, 0.32, Math.PI, 0, true);
    s.lineTo(0.32, 0);
    s.closePath();
    return s;
  }, []);
  const doorShape = useMemo(() => {
    const s = new THREE.Shape();
    s.moveTo(0, 0);
    s.lineTo(0.31, 0);
    s.lineTo(0.31, 0.55);
    s.absarc(0, 0.55, 0.31, 0, Math.PI / 2, false);
    s.lineTo(0, 0);
    return s;
  }, []);

  useFrame(() => {
    const open = smooth(0.72, 0.92, input.scroll) * 1.45;
    if (left.current) left.current.rotation.y = -open;
    if (right.current) right.current.rotation.y = open;
    if (glow.current) {
      const s = 1.4 + smooth(0.7, 1, input.scroll) * 5;
      glow.current.scale.set(s, s, 1);
      (glow.current.material as THREE.SpriteMaterial).opacity = 0.35 + smooth(0.7, 0.95, input.scroll) * 0.65;
    }
  });

  return (
    <group position={[GATE_LOCAL.x, 0, GATE_LOCAL.z - 0.04]}>
      <mesh position-z={-0.02}>
        <shapeGeometry args={[archShape]} />
        <meshBasicMaterial color={WINDOW_LIGHT} toneMapped={false} />
      </mesh>
      <sprite ref={glow} position={[0, 0.45, 0.05]}>
        <spriteMaterial
          map={glowTexture()}
          color={WINDOW_LIGHT}
          transparent
          depthWrite={false}
          blending={THREE.AdditiveBlending}
          fog={false}
        />
      </sprite>
      <group ref={left} position-x={-0.31}>
        <mesh scale={[-1, 1, 1]} position-x={0.31}>
          <shapeGeometry args={[doorShape]} />
          <meshStandardMaterial color="#2a1c12" roughness={0.9} side={THREE.DoubleSide} />
        </mesh>
      </group>
      <group ref={right} position-x={0.31}>
        <mesh position-x={-0.31}>
          <shapeGeometry args={[doorShape]} />
          <meshStandardMaterial color="#2a1c12" roughness={0.9} side={THREE.DoubleSide} />
        </mesh>
      </group>
    </group>
  );
}

function Cliff() {
  const geometry = useMemo(() => {
    const rand = rng(3);
    const s = new THREE.Shape();
    s.moveTo(-7.5, -9);
    const pts = 22;
    for (let i = 0; i <= pts; i++) {
      const x = -6.2 + (12.4 * i) / pts;
      const edge = Math.abs(x) > 4.6 ? -(Math.abs(x) - 4.6) * 1.3 : 0;
      s.lineTo(x, edge + (rand() - 0.6) * 0.25);
    }
    s.lineTo(7.5, -9);
    s.closePath();
    const g = new THREE.ExtrudeGeometry(s, { depth: 5.6, bevelEnabled: true, bevelSize: 0.3, bevelThickness: 0.4, bevelSegments: 2 });
    g.translate(0, 0, -2.6);
    // Roughen the rock face.
    const p = g.attributes.position;
    for (let i = 0; i < p.count; i++) {
      if (p.getY(i) < -0.3) {
        p.setX(i, p.getX(i) + (rand() - 0.5) * 0.35);
        p.setZ(i, p.getZ(i) + (rand() - 0.5) * 0.35);
      }
    }
    g.computeVertexNormals();
    return g;
  }, []);
  return (
    <mesh geometry={geometry}>
      <meshStandardMaterial color="#0d0c14" roughness={1} flatShading />
    </mesh>
  );
}

export function Castle({
  position,
  scale,
  lite,
}: {
  position: [number, number, number];
  scale: number;
  lite: boolean;
}) {
  const stone = useMemo(() => stoneMat(), []);
  const roof = useMemo(() => roofMat(), []);
  return (
    <group position={position} scale={scale}>
      <Cliff />
      {TOWERS.map((t, i) => (
        <group key={`t${i}`} position={[t.x, 0, t.z]}>
          <mesh position-y={t.h / 2} material={stone}>
            <cylinderGeometry args={[t.r, t.r * 1.08, t.h, 14]} />
          </mesh>
          <mesh position-y={t.h + t.roof / 2} material={roof}>
            <coneGeometry args={[t.r * 1.25, t.roof, 14]} />
          </mesh>
          {/* crenellated ring */}
          <mesh position-y={t.h - 0.04} material={stone}>
            <cylinderGeometry args={[t.r * 1.15, t.r * 1.05, 0.12, 14]} />
          </mesh>
        </group>
      ))}
      {BLOCKS.map((b, i) => (
        <group key={`b${i}`} position={[b.x, 0, b.z]}>
          <mesh position-y={b.h / 2} material={stone}>
            <boxGeometry args={[b.w, b.h, b.d]} />
          </mesh>
          {b.roof && (
            // 3-sided cylinder laid along x with its apex rotated to point up = gable roof.
            <mesh
              position-y={b.h + (b.roof / 0.75) * 0.25}
              rotation={[-Math.PI / 2, 0, Math.PI / 2]}
              scale={[(b.d * 1.05) / 0.866, 1, b.roof / 0.75]}
              material={roof}
            >
              <cylinderGeometry args={[0.5, 0.5, b.w, 3]} />
            </mesh>
          )}
        </group>
      ))}
      <Windows lite={lite} />
      <Gate />
      <GrandGates />
    </group>
  );
}

/* ------------------------------------------------------------------ mist */

function useCloudTexture(seed: number) {
  return useMemo(
    () =>
      canvasTexture(512, 256, (ctx, w, h) => {
        const rand = rng(seed);
        for (let i = 0; i < 60; i++) {
          const x = w * (0.12 + rand() * 0.76);
          const y = h * (0.35 + rand() * 0.35);
          const r = 30 + rand() * 70;
          const g = ctx.createRadialGradient(x, y, 0, x, y, r);
          g.addColorStop(0, "rgba(255,255,255,0.16)");
          g.addColorStop(1, "rgba(255,255,255,0)");
          ctx.fillStyle = g;
          ctx.fillRect(0, 0, w, h);
        }
      }),
    [seed],
  );
}

/** Pale moonlit mist rolling around the base of the cliff. */
export function Mist({
  center,
  width,
  count,
}: {
  center: [number, number, number];
  width: number;
  count: number;
}) {
  const tex = useCloudTexture(17);
  const refs = useRef<(THREE.Mesh | null)[]>([]);
  const data = useMemo(() => {
    const rand = rng(29);
    return Array.from({ length: count }, (_, i) => ({
      x: (i / count - 0.5) * width,
      y: (rand() - 0.5) * 1.6,
      z: (rand() - 0.5) * 6 + 2,
      s: 6 + rand() * 5,
      speed: 0.12 + rand() * 0.2,
      flip: rand() < 0.5,
    }));
  }, [count, width]);

  useFrame(({ clock }) => {
    const t = clock.elapsedTime;
    data.forEach((d, i) => {
      const m = refs.current[i];
      if (!m) return;
      const span = width + d.s;
      // Clear the view as the camera closes in on the gates.
      (m.material as THREE.MeshBasicMaterial).opacity = 0.55 * (1 - smooth(0.2, 0.42, input.scroll));
      m.position.x = center[0] + ((((d.x + t * d.speed + span / 2) % span) + span) % span) - span / 2;
    });
  });

  return (
    <group>
      {data.map((d, i) => (
        <mesh
          key={i}
          ref={(m) => {
            refs.current[i] = m;
          }}
          position={[center[0] + d.x, center[1] + d.y, center[2] + d.z]}
          scale={[d.flip ? -d.s : d.s, d.s / 2, 1]}
        >
          <planeGeometry />
          <meshBasicMaterial map={tex} color="#b8c6e6" transparent opacity={0.55} depthWrite={false} />
        </mesh>
      ))}
    </group>
  );
}

/* --------------------------------------------------------- dementor fog */

function useDementorShape() {
  return useMemo(() => {
    // Hooded, tattered cloak silhouette.
    const s = new THREE.Shape();
    s.moveTo(0, 1.2);
    s.bezierCurveTo(0.35, 1.2, 0.45, 0.85, 0.42, 0.55);
    s.bezierCurveTo(0.7, 0.3, 0.75, -0.4, 0.6, -1.1);
    const tatters = 7;
    for (let i = 0; i <= tatters; i++) {
      const x = 0.6 - (1.2 * i) / tatters;
      s.lineTo(x + 0.05, -1.1 + (i % 2 ? 0.35 : -0.15));
    }
    s.bezierCurveTo(-0.75, -0.4, -0.7, 0.3, -0.42, 0.55);
    s.bezierCurveTo(-0.45, 0.85, -0.35, 1.2, 0, 1.2);
    return new THREE.ShapeGeometry(s, 16);
  }, []);
}

/** Dark mist + drifting dementors that close in as the visitor scrolls. */
export function DementorFog({ lite }: { lite: boolean }) {
  const tex = useCloudTexture(61);
  const shape = useDementorShape();
  const mists = useRef<(THREE.Mesh | null)[]>([]);
  const ghosts = useRef<(THREE.Mesh | null)[]>([]);
  const mistData = useMemo(() => {
    const rand = rng(71);
    return Array.from({ length: lite ? 5 : 9 }, () => ({
      x: (rand() - 0.5) * 16,
      y: (rand() - 0.5) * 7,
      z: 3 - rand() * 14,
      s: 7 + rand() * 7,
      rot: rand() * 6,
      speed: (rand() - 0.5) * 0.08,
    }));
  }, [lite]);
  const ghostData = useMemo(() => {
    const rand = rng(83);
    return Array.from({ length: lite ? 2 : 4 }, (_, i) => ({
      side: i % 2 ? 1 : -1,
      y: 0.5 + rand() * 2.5,
      z: -2 - rand() * 6,
      phase: rand() * 6,
      s: 0.9 + rand() * 0.6,
    }));
  }, [lite]);

  useFrame(({ clock }) => {
    const t = clock.elapsedTime;
    const s = input.scroll;
    // Fog thickens as the visitor scrolls, then parts to reveal the gates.
    const dark = smooth(0.04, 0.3, s) * (1 - smooth(0.32, 0.52, s));
    mistData.forEach((d, i) => {
      const m = mists.current[i];
      if (!m) return;
      m.rotation.z = d.rot + t * d.speed;
      (m.material as THREE.MeshBasicMaterial).opacity = 0.08 + dark * 0.7;
    });
    ghostData.forEach((d, i) => {
      const m = ghosts.current[i];
      if (!m) return;
      // Glide in from the edges as fog thickens.
      m.position.x = d.side * (9 - dark * 5) + Math.sin(t * 0.4 + d.phase) * 0.6;
      m.position.y = d.y + Math.sin(t * 0.7 + d.phase) * 0.3;
      m.rotation.z = Math.sin(t * 0.5 + d.phase) * 0.15;
      (m.material as THREE.MeshBasicMaterial).opacity = dark * 0.85;
    });
  });

  return (
    <group>
      {mistData.map((d, i) => (
        <mesh
          key={`m${i}`}
          ref={(m) => {
            mists.current[i] = m;
          }}
          position={[d.x, d.y, d.z]}
          scale={[d.s, d.s / 2, 1]}
        >
          <planeGeometry />
          <meshBasicMaterial map={tex} color="#000000" transparent opacity={0.08} depthWrite={false} fog={false} />
        </mesh>
      ))}
      {ghostData.map((d, i) => (
        <mesh
          key={`g${i}`}
          ref={(m) => {
            ghosts.current[i] = m;
          }}
          geometry={shape}
          position={[d.side * 9, d.y, d.z]}
          scale={d.s}
        >
          <meshBasicMaterial color="#040408" transparent opacity={0} depthWrite={false} fog={false} />
        </mesh>
      ))}
    </group>
  );
}
