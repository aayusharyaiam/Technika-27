"use client";

import { useEffect, useMemo, useRef, useState, type RefObject } from "react";
import { useFrame } from "@react-three/fiber";
import { Html } from "@react-three/drei";
import * as THREE from "three";
import { selectableHouses, type House } from "@/lib/houses";
import { damp, rng } from "./shared";

function useHatGeometry() {
  return useMemo(() => {
    const rand = rng(8);
    // Crown: lathe profile, then bent over and crumpled.
    const H = 1.9;
    const profile = [
      [0.5, 0],
      [0.47, 0.18],
      [0.43, 0.45],
      [0.38, 0.75],
      [0.3, 1.05],
      [0.21, 1.35],
      [0.13, 1.6],
      [0.07, 1.78],
      [0.02, H],
    ].map(([r, y]) => new THREE.Vector2(r, y));
    const crown = new THREE.LatheGeometry(profile, 48);
    const ripples = Array.from({ length: 4 }, () => ({ f: 6 + rand() * 10, a: rand() * 6, k: 2 + Math.floor(rand() * 4) }));
    const p = crown.attributes.position;
    for (let i = 0; i < p.count; i++) {
      let x = p.getX(i);
      let y = p.getY(i);
      let z = p.getZ(i);
      const h = y / H;
      const ang = Math.atan2(z, x);
      let wr = 0;
      for (const r of ripples) wr += Math.sin(y * r.f + ang * r.k + r.a) * 0.03;
      const crumple = 1 + wr * (0.4 + h);
      x *= crumple;
      z *= crumple;
      // lean back and flop the tip forward-right like the films
      x += 0.55 * Math.pow(h, 2.6);
      y -= 0.45 * Math.pow(h, 3.2);
      z -= 0.1 * Math.pow(h, 2);
      p.setXYZ(i, x, y, z);
    }
    crown.computeVertexNormals();

    // Brim: wide, wavy, slightly drooping.
    const brimProfile = [
      [0.46, 0.04],
      [0.7, 0.01],
      [0.95, -0.03],
      [1.08, -0.08],
      [1.1, -0.12],
    ].map(([r, y]) => new THREE.Vector2(r, y));
    const brim = new THREE.LatheGeometry(brimProfile, 64);
    const b = brim.attributes.position;
    for (let i = 0; i < b.count; i++) {
      const x = b.getX(i);
      const z = b.getZ(i);
      const ang = Math.atan2(z, x);
      const r = Math.hypot(x, z);
      b.setY(i, b.getY(i) + Math.sin(ang * 5 + 1) * 0.05 * r + Math.sin(ang * 2) * 0.04 * r);
    }
    brim.computeVertexNormals();
    return { crown, brim };
  }, []);
}

export function SortingHat({
  position,
  scale,
  house,
  signedIn,
  onSort,
  portal,
}: {
  portal: RefObject<HTMLElement | null>;
  position: [number, number, number];
  scale: number;
  house: House;
  signedIn: boolean;
  onSort: (house: House) => void;
}) {
  const { crown, brim } = useHatGeometry();
  const root = useRef<THREE.Group>(null);
  const mouth = useRef<THREE.Mesh>(null);
  const brows = useRef<THREE.Group>(null);
  const hover = useRef(false);
  const talkUntil = useRef(0);
  const [hovered, setHovered] = useState(false);
  const [shout, setShout] = useState<string | null>(null);
  const [hinted, setHinted] = useState(false);
  const pending = useRef<ReturnType<typeof setTimeout>[]>([]);

  useEffect(() => {
    const timers = pending.current;
    return () => timers.forEach(clearTimeout);
  }, []);
  useEffect(() => {
    document.body.style.cursor = hovered ? "pointer" : "";
    return () => {
      document.body.style.cursor = "";
    };
  }, [hovered]);

  const sort = () => {
    setHinted(true);
    talkUntil.current = performance.now() / 1000 + 1.4;
    setShout("Hmm… difficult. Very difficult…");
    pending.current.forEach(clearTimeout);
    pending.current = [
      setTimeout(() => {
        if (signedIn) {
          const name = house === "default" ? "a fine house" : house[0].toUpperCase() + house.slice(1);
          setShout(`You're already sorted — ${name}!`);
          return;
        }
        const options = selectableHouses.filter((h) => h !== house);
        const next = options[Math.floor(Math.random() * options.length)];
        setShout(`${next.toUpperCase()}!`);
        talkUntil.current = performance.now() / 1000 + 0.8;
        onSort(next);
      }, 1400),
      setTimeout(() => setShout(null), 4200),
    ];
  };

  useFrame(({ clock }, dt) => {
    const g = root.current;
    if (!g) return;
    const t = clock.elapsedTime;
    const talking = performance.now() / 1000 < talkUntil.current;
    const k = damp(dt, 6);
    g.position.y = position[1] + Math.sin(t * 1.1) * 0.08;
    const lean = hover.current ? 0.18 : 0;
    const wobble = talking ? Math.sin(t * 18) * 0.12 : Math.sin(t * 0.8) * 0.05;
    g.rotation.z += (wobble - lean * 0.5 - g.rotation.z) * k;
    g.rotation.y += ((hover.current ? 0.35 : 0.15) + Math.sin(t * 0.5) * 0.15 - g.rotation.y) * k;
    const s = scale * (hover.current ? 1.08 : 1);
    g.scale.setScalar(g.scale.x + (s - g.scale.x) * k);
    if (mouth.current) mouth.current.scale.y = talking ? 0.6 + Math.abs(Math.sin(t * 22)) * 1.8 : 0.6;
    if (brows.current) brows.current.position.y = talking ? Math.sin(t * 15) * 0.02 : 0;
  });

  const leather = { color: "#6b4a2b", roughness: 0.92 } as const;
  const crease = "#22160c";

  return (
    <group
      ref={root}
      position={position}
      scale={scale}
      onPointerOver={(e) => {
        e.stopPropagation();
        hover.current = true;
        setHovered(true);
      }}
      onPointerOut={() => {
        hover.current = false;
        setHovered(false);
      }}
      onClick={(e) => {
        e.stopPropagation();
        sort();
      }}
    >
      <mesh geometry={crown}>
        <meshStandardMaterial {...leather} />
      </mesh>
      <mesh geometry={brim}>
        <meshStandardMaterial {...leather} color="#5a3d22" side={THREE.DoubleSide} />
      </mesh>
      {/* band */}
      <mesh position-y={0.12}>
        <cylinderGeometry args={[0.49, 0.5, 0.14, 40, 1, true]} />
        <meshStandardMaterial color="#4d3420" roughness={0.95} side={THREE.DoubleSide} />
      </mesh>
      {/* face folds */}
      <group ref={brows}>
        {[-0.14, 0.14].map((x) => (
          <mesh key={x} position={[x, 0.72, 0.36]} rotation={[0, 0, x > 0 ? -0.35 : 0.35]} scale={[1.6, 0.45, 0.5]}>
            <sphereGeometry args={[0.06, 12, 8]} />
            <meshStandardMaterial color={crease} roughness={1} />
          </mesh>
        ))}
      </group>
      <mesh ref={mouth} position={[0.02, 0.42, 0.43]} scale={[1.4, 0.6, 0.5]}>
        <sphereGeometry args={[0.07, 12, 8]} />
        <meshStandardMaterial color="#120b05" roughness={1} />
      </mesh>
      {/* invisible, generous hit area */}
      <mesh position-y={0.8} visible={false}>
        <cylinderGeometry args={[0.8, 1.1, 2.1, 12]} />
        <meshBasicMaterial />
      </mesh>

      {/* Kept mounted: drei <Html> owns a React root, toggling it mid-render races. */}
      <Html portal={portal as RefObject<HTMLElement>} position={shout ? [0.4, 2.05, 0] : [0, -0.45, 0]} center zIndexRange={[20, 0]} style={{ pointerEvents: "none" }}>
        {shout ? (
          <div key={shout} className="hat-shout">{shout}</div>
        ) : !hinted ? (
          <div className="hat-hint">{signedIn ? "Ask the Sorting Hat" : "Tap the Sorting Hat"}</div>
        ) : null}
      </Html>
    </group>
  );
}
