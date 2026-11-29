"use client";

import { useMemo, useRef } from "react";
import { useFrame } from "@react-three/fiber";
import * as THREE from "three";
import { canvasTexture, rng, smooth } from "./shared";

/* --------------------------------------------------------------- letters */

function useEnvelopeTexture() {
  return useMemo(
    () =>
      canvasTexture(256, 170, (ctx, w, h) => {
        const g = ctx.createLinearGradient(0, 0, w, h);
        g.addColorStop(0, "#f3e7c6");
        g.addColorStop(1, "#d9c59a");
        ctx.fillStyle = g;
        ctx.fillRect(0, 0, w, h);
        ctx.strokeStyle = "rgba(110,80,40,0.45)";
        ctx.lineWidth = 2;
        ctx.strokeRect(3, 3, w - 6, h - 6);
        ctx.beginPath();
        ctx.moveTo(4, 4);
        ctx.lineTo(w / 2, h * 0.58);
        ctx.lineTo(w - 4, 4);
        ctx.stroke();
        // wax seal
        ctx.fillStyle = "#8e1b1b";
        ctx.beginPath();
        ctx.arc(w / 2, h * 0.58, 22, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = "#c2402f";
        ctx.beginPath();
        ctx.arc(w / 2 - 3, h * 0.58 - 3, 15, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = "#5c0f0f";
        ctx.font = "bold 22px serif";
        ctx.textAlign = "center";
        ctx.textBaseline = "middle";
        ctx.fillText("H", w / 2 - 2, h * 0.58 - 2);
        // address scrawl
        ctx.strokeStyle = "rgba(40,60,120,0.55)";
        ctx.lineWidth = 1.5;
        for (let i = 0; i < 3; i++) {
          ctx.beginPath();
          ctx.moveTo(30, h - 36 + i * 9);
          for (let x = 30; x < 120; x += 6) ctx.lineTo(x, h - 36 + i * 9 + Math.sin(x * 0.7 + i) * 1.6);
          ctx.stroke();
        }
      }),
    [],
  );
}

type LetterState = { x: number; y: number; z: number; vy: number; sway: number; phase: number; spin: THREE.Vector3 };

export function Letters({ count, aspect }: { count: number; aspect: number }) {
  const tex = useEnvelopeTexture();
  const refs = useRef<(THREE.Mesh | null)[]>([]);
  const state = useRef<LetterState[] | null>(null);
  const seeds = useMemo(() => {
    const rand = rng(51);
    return Array.from({ length: count }, () => rand());
  }, [count]);

  const frame = (z: number) => {
    const h = 2 * (9 - z) * Math.tan(THREE.MathUtils.degToRad(22.5));
    return { h, w: h * aspect };
  };
  const spawn = (s: LetterState, first: boolean, k: number) => {
    s.z = -2 - Math.random() * 6;
    const { w, h } = frame(s.z);
    s.x = (Math.random() - 0.5) * w * 0.95;
    s.y = first ? h / 2 + 0.5 + k * h * 0.9 : h / 2 + 0.5 + Math.random() * 2;
    s.vy = 0.28 + Math.random() * 0.25;
    s.sway = 0.4 + Math.random() * 0.6;
    s.phase = Math.random() * 6;
    s.spin.set(Math.random(), Math.random(), Math.random()).normalize();
  };

  useFrame(({ clock }, dt) => {
    const t = clock.elapsedTime;
    if (!state.current) {
      state.current = seeds.map((k) => {
        const s: LetterState = { x: 0, y: 0, z: 0, vy: 0, sway: 0, phase: 0, spin: new THREE.Vector3() };
        spawn(s, true, k);
        return s;
      });
    }
    state.current.forEach((s, i) => {
      const m = refs.current[i];
      if (!m) return;
      s.y -= s.vy * dt;
      if (s.y < -frame(s.z).h / 2 - 1) spawn(s, false, 0);
      m.position.set(s.x + Math.sin(t * s.sway + s.phase) * 0.7, s.y, s.z);
      // flutter: rock like a falling leaf
      m.rotation.set(
        Math.sin(t * 1.3 + s.phase) * 0.8,
        t * 0.6 * s.spin.y + s.phase,
        Math.sin(t * s.sway * 1.7 + s.phase) * 0.6,
      );
    });
  });

  return (
    <group>
      {seeds.map((_, i) => (
        <mesh
          key={i}
          ref={(m) => {
            refs.current[i] = m;
          }}
          position={[0, 100, 0]}
        >
          <planeGeometry args={[0.42, 0.28]} />
          <meshStandardMaterial map={tex} roughness={0.9} side={THREE.DoubleSide} emissive="#3a2a10" emissiveIntensity={0.35} />
        </mesh>
      ))}
    </group>
  );
}

/* ------------------------------------------------------------------ owls */

function useOwlWing() {
  return useMemo(() => {
    // Span along +y in shape space, rotated to +z (out from the body).
    const s = new THREE.Shape();
    s.moveTo(-0.14, 0);
    s.bezierCurveTo(-0.2, 0.25, -0.12, 0.55, 0.02, 0.72);
    for (let i = 0; i < 5; i++) {
      const y = 0.72 - i * 0.13;
      s.quadraticCurveTo(0.2, y - 0.02, 0.14, y - 0.12);
    }
    s.lineTo(0.12, 0);
    s.closePath();
    const g = new THREE.ShapeGeometry(s, 6);
    g.rotateX(Math.PI / 2);
    return g;
  }, []);
}

const OWL_RUN = 9;
const OWL_PERIOD = 17;

export function Owls({ aspect, scale }: { aspect: number; scale: number }) {
  const wing = useOwlWing();
  const tex = useEnvelopeTexture();
  const owls = useRef<(THREE.Group | null)[]>([]);
  const wingsL = useRef<(THREE.Group | null)[]>([]);
  const wingsR = useRef<(THREE.Group | null)[]>([]);
  const letters = useRef<(THREE.Mesh | null)[]>([]);
  const specs = useMemo(
    () => [
      { z: -6, sy: 0.17, offset: 5, dir: -1 },
      { z: -9, sy: 0.3, offset: 13.5, dir: 1 },
    ],
    [],
  );

  useFrame(({ clock }) => {
    const t = clock.elapsedTime;
    specs.forEach((o, i) => {
      const g = owls.current[i];
      if (!g) return;
      const local = (t - o.offset) % OWL_PERIOD;
      const active = t >= o.offset && local < OWL_RUN;
      g.visible = active;
      if (!active) return;
      const p = local / OWL_RUN;
      const hgt = 2 * (9 - o.z) * Math.tan(THREE.MathUtils.degToRad(22.5));
      const w = hgt * aspect + 4;
      g.position.set(-o.dir * w * 0.5 + o.dir * w * p, (0.5 - o.sy) * hgt + Math.sin(p * 9) * 0.25, o.z);
      g.scale.set(scale * o.dir, scale, scale);
      // flap in bursts, then glide
      const glide = smooth(0.2, 0.6, Math.sin(t * 0.9 + i * 2));
      const flap = Math.sin(t * 10 + i) * (0.95 - glide * 0.75);
      if (wingsL.current[i]) wingsL.current[i]!.rotation.x = -0.25 + flap;
      if (wingsR.current[i]) wingsR.current[i]!.rotation.x = 0.25 - flap;
      g.rotation.z = Math.sin(t * 1.3 + i) * 0.06;
      if (letters.current[i]) letters.current[i]!.rotation.z = Math.sin(t * 3 + i) * 0.25;
    });
  });

  const body = "#4b3c2d";
  return (
    <group>
      {specs.map((o, i) => (
        <group
          key={i}
          ref={(g) => {
            owls.current[i] = g;
          }}
          visible={false}
          rotation-x={0.35}
        >
          <mesh scale={[0.3, 0.19, 0.18]}>
            <sphereGeometry args={[1, 16, 12]} />
            <meshStandardMaterial color={body} roughness={0.9} />
          </mesh>
          <mesh position={[0.26, 0.1, 0]}>
            <sphereGeometry args={[0.13, 16, 12]} />
            <meshStandardMaterial color="#5a4836" roughness={0.9} />
          </mesh>
          {[0.05, -0.05].map((z) => (
            <mesh key={z} position={[0.36, 0.13, z]}>
              <sphereGeometry args={[0.025, 8, 6]} />
              <meshBasicMaterial color="#ffb300" toneMapped={false} />
            </mesh>
          ))}
          <mesh position={[-0.32, -0.02, 0]} rotation-z={Math.PI / 2}>
            <coneGeometry args={[0.08, 0.18, 6]} />
            <meshStandardMaterial color={body} roughness={0.9} />
          </mesh>
          <group
            ref={(g) => {
              wingsL.current[i] = g;
            }}
            position={[0.02, 0.08, 0.1]}
          >
            <mesh geometry={wing}>
              <meshStandardMaterial color="#6b5640" roughness={0.9} side={THREE.DoubleSide} />
            </mesh>
          </group>
          <group
            ref={(g) => {
              wingsR.current[i] = g;
            }}
            position={[0.02, 0.08, -0.1]}
            scale={[1, 1, -1]}
          >
            <mesh geometry={wing}>
              <meshStandardMaterial color="#6b5640" roughness={0.9} side={THREE.DoubleSide} />
            </mesh>
          </group>
          <mesh
            ref={(m) => {
              letters.current[i] = m;
            }}
            position={[0.05, -0.3, 0]}
          >
            <planeGeometry args={[0.3, 0.2]} />
            <meshStandardMaterial map={tex} side={THREE.DoubleSide} emissive="#3a2a10" emissiveIntensity={0.4} />
          </mesh>
        </group>
      ))}
    </group>
  );
}
