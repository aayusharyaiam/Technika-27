"use client";

import { useMemo, useRef } from "react";
import { useFrame } from "@react-three/fiber";
import * as THREE from "three";
import { WINDOW_LIGHT, glowTexture, input, smooth } from "./shared";

/*
 * The iconic Hogwarts front gates: wrought-iron leaves between two stone
 * pillars crowned with winged boars, with a lantern-lit path up to the castle.
 * All dimensions are castle-local units (castle walls ≈ 1.5 tall).
 */

/** Centre of the gateway at ground level, castle-local. */
export const GRAND_GATE_LOCAL = new THREE.Vector3(-0.9, 0, 2.55);
/** Overall gateway size (pillar to pillar, ground to boar), castle-local. */
export const GRAND_GATE_SIZE = { w: 2.0, h: 2.55 };

const LEAF_W = 0.62;
const LEAF_H = 1.45;
const PILLAR_X = LEAF_W + 0.2;

const stone = () => new THREE.MeshStandardMaterial({ color: "#6d6a74", roughness: 0.92 });
const iron = () => new THREE.MeshStandardMaterial({ color: "#16151c", roughness: 0.45, metalness: 0.85 });
const gold = () =>
  new THREE.MeshStandardMaterial({ color: "#c9a24a", roughness: 0.35, metalness: 1, emissive: "#5a3f08", emissiveIntensity: 0.5 });

/** Height of a leaf's top rail at distance x from the hinge — leaves rise to a peak where they meet. */
const leafTop = (x: number) => LEAF_H + 0.38 * Math.pow(x / LEAF_W, 2);

function Leaf({ iron: ironMat, gold: goldMat }: { iron: THREE.Material; gold: THREE.Material }) {
  const { bars, rail, scroll } = useMemo(() => {
    const n = 8;
    const bars = Array.from({ length: n }, (_, i) => {
      const x = 0.04 + (i * (LEAF_W - 0.06)) / (n - 1);
      return { x, h: leafTop(x) };
    });
    const pts = Array.from({ length: 16 }, (_, i) => {
      const x = (i / 15) * LEAF_W;
      return new THREE.Vector3(x, leafTop(x) - 0.06, 0);
    });
    const rail = new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 32, 0.014, 6);
    // decorative scroll under the top rail
    const sp = Array.from({ length: 24 }, (_, i) => {
      const t = i / 23;
      const a = t * Math.PI * 3;
      const r = 0.12 * (1 - t * 0.7);
      return new THREE.Vector3(LEAF_W * 0.45 + Math.cos(a) * r, LEAF_H - 0.2 + Math.sin(a) * r, 0);
    });
    const scroll = new THREE.TubeGeometry(new THREE.CatmullRomCurve3(sp), 48, 0.009, 5);
    return { bars, rail, scroll };
  }, []);

  return (
    <group>
      {bars.map((b) => (
        <group key={b.x} position-x={b.x}>
          <mesh position-y={b.h / 2} material={ironMat}>
            <cylinderGeometry args={[0.011, 0.011, b.h, 6]} />
          </mesh>
          {/* spear finial */}
          <mesh position-y={b.h + 0.05} material={goldMat}>
            <coneGeometry args={[0.022, 0.1, 6]} />
          </mesh>
        </group>
      ))}
      {[0.12, 0.62, LEAF_H - 0.42].map((y) => (
        <mesh key={y} position={[LEAF_W / 2, y, 0]} rotation-z={Math.PI / 2} material={ironMat}>
          <cylinderGeometry args={[0.014, 0.014, LEAF_W, 6]} />
        </mesh>
      ))}
      <mesh geometry={rail} material={ironMat} />
      <mesh geometry={scroll} material={goldMat} />
      {/* crest medallion */}
      <mesh position={[LEAF_W * 0.62, 0.9, 0]} material={goldMat}>
        <torusGeometry args={[0.1, 0.014, 8, 28]} />
      </mesh>
      <mesh position={[LEAF_W * 0.62, 0.9, 0]} material={goldMat}>
        <circleGeometry args={[0.055, 6]} />
      </mesh>
    </group>
  );
}

function WingedBoar({ material }: { material: THREE.Material }) {
  const wing = useMemo(() => {
    const s = new THREE.Shape();
    s.moveTo(0, 0);
    s.bezierCurveTo(-0.05, 0.18, 0.05, 0.36, 0.2, 0.42);
    for (let i = 0; i < 4; i++) s.quadraticCurveTo(0.2 - i * 0.03, 0.3 - i * 0.07, 0.14 - i * 0.03, 0.32 - i * 0.08);
    s.lineTo(0.12, 0);
    s.closePath();
    return new THREE.ExtrudeGeometry(s, { depth: 0.02, bevelEnabled: false });
  }, []);
  return (
    <group>
      <mesh scale={[0.17, 0.12, 0.11]} position-y={0.12} material={material}>
        <sphereGeometry args={[1, 14, 10]} />
      </mesh>
      <mesh position={[0, 0.15, 0.15]} scale={[0.08, 0.075, 0.08]} material={material}>
        <sphereGeometry args={[1, 12, 8]} />
      </mesh>
      <mesh position={[0, 0.13, 0.24]} rotation-x={Math.PI / 2} material={material}>
        <cylinderGeometry args={[0.03, 0.04, 0.07, 8]} />
      </mesh>
      {[-0.035, 0.035].map((x) => (
        <mesh key={x} position={[x, 0.1, 0.23]} rotation-x={-0.6} material={material}>
          <coneGeometry args={[0.009, 0.05, 5]} />
        </mesh>
      ))}
      {[-1, 1].map((side) => (
        <mesh
          key={side}
          geometry={wing}
          material={material}
          position={[side * 0.06, 0.18, -0.02]}
          rotation={[0.25, side * -1.2, side * -0.35]}
          scale={[side, 1, 1]}
        />
      ))}
      {[-0.08, 0.08].map((z) =>
        [-0.08, 0.08].map((x) => (
          <mesh key={`${x}${z}`} position={[x, 0.02, z]} material={material}>
            <cylinderGeometry args={[0.022, 0.02, 0.08, 6]} />
          </mesh>
        )),
      )}
    </group>
  );
}

function Pillar({ side, material }: { side: number; material: THREE.Material }) {
  return (
    <group position-x={side * PILLAR_X}>
      <mesh position-y={0.85} material={material}>
        <boxGeometry args={[0.32, 2.0, 0.32]} />
      </mesh>
      <mesh position-y={1.9} material={material}>
        <boxGeometry args={[0.4, 0.1, 0.4]} />
      </mesh>
      <mesh position-y={-0.1} material={material}>
        <boxGeometry args={[0.42, 0.22, 0.42]} />
      </mesh>
      {/* boars face outward from the gate, as in the films */}
      <group position-y={1.95} rotation-y={side * 0.35}>
        <WingedBoar material={material} />
      </group>
      {/* stub of wall running away from the gate */}
      <mesh position={[side * 0.75, 0.45, -0.05]} material={material}>
        <boxGeometry args={[1.2, 1.1, 0.22]} />
      </mesh>
    </group>
  );
}

function Lanterns({ material }: { material: THREE.Material }) {
  const glows = useRef<(THREE.Sprite | null)[]>([]);
  const posts = useMemo(() => {
    const out: [number, number][] = [];
    for (let i = 0; i < 4; i++) {
      const z = -0.35 - i * 0.42;
      out.push([-0.42, z], [0.42, z]);
    }
    return out;
  }, []);
  useFrame(({ clock }) => {
    const t = clock.elapsedTime;
    glows.current.forEach((g, i) => g?.scale.setScalar(0.32 + Math.sin(t * 7 + i * 1.7) * 0.025));
  });
  return (
    <group>
      {posts.map(([x, z], i) => (
        <group key={i} position={[x, 0, z]}>
          <mesh position-y={0.25} material={material}>
            <cylinderGeometry args={[0.012, 0.016, 0.5, 6]} />
          </mesh>
          <mesh position-y={0.52}>
            <boxGeometry args={[0.05, 0.07, 0.05]} />
            <meshBasicMaterial color={WINDOW_LIGHT} toneMapped={false} />
          </mesh>
          <sprite
            ref={(s) => {
              glows.current[i] = s;
            }}
            position-y={0.52}
          >
            <spriteMaterial map={glowTexture()} color={WINDOW_LIGHT} transparent depthWrite={false} blending={THREE.AdditiveBlending} />
          </sprite>
        </group>
      ))}
      {/* the path itself */}
      <mesh rotation-x={-Math.PI / 2} position={[0, 0.01, -0.95]}>
        <planeGeometry args={[0.55, 2.0]} />
        <meshStandardMaterial color="#2a2733" roughness={1} />
      </mesh>
    </group>
  );
}

export function GrandGates() {
  const left = useRef<THREE.Group>(null);
  const right = useRef<THREE.Group>(null);
  const mats = useMemo(() => ({ stone: stone(), iron: iron(), gold: gold() }), []);

  useFrame((_, dt) => {
    const open = smooth(0.42, 0.68, input.scroll) * 1.35;
    const k = 1 - Math.exp(-8 * dt);
    if (left.current) left.current.rotation.y += (open - left.current.rotation.y) * k;
    if (right.current) right.current.rotation.y += (-open - right.current.rotation.y) * k;
  });

  return (
    <group position={GRAND_GATE_LOCAL.toArray()}>
      <Pillar side={-1} material={mats.stone} />
      <Pillar side={1} material={mats.stone} />
      <group ref={left} position-x={-LEAF_W}>
        <Leaf iron={mats.iron} gold={mats.gold} />
      </group>
      <group ref={right} position-x={LEAF_W} scale={[-1, 1, 1]}>
        <Leaf iron={mats.iron} gold={mats.gold} />
      </group>
      <Lanterns material={mats.iron} />
      {/* cool moon-wash on the gate face + warm spill from the lantern path */}
      <pointLight position={[0, 2.2, 1.8]} color="#b4c2f0" intensity={6.5} distance={7} decay={1.2} />
      <pointLight position={[0, 0.7, -0.9]} color={WINDOW_LIGHT} intensity={4} distance={3.5} decay={1.4} />
    </group>
  );
}
