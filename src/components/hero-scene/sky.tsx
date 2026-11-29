"use client";

import { useMemo, useRef } from "react";
import { useFrame, useThree } from "@react-three/fiber";
import * as THREE from "three";
import { glowTexture, rng } from "./shared";

/* ----------------------------------------------------------------- stars */

const WHITE = new THREE.Color("#ffffff");

const starVertex = /* glsl */ `
  uniform float uTime;
  uniform float uSize;
  attribute float aPhase;
  varying float vAlpha;
  void main() {
    vec4 mv = modelViewMatrix * vec4(position, 1.0);
    gl_Position = projectionMatrix * mv;
    gl_PointSize = uSize * (0.5 + fract(aPhase * 13.7)) / -mv.z;
    vAlpha = 0.3 + 0.7 * (0.5 + 0.5 * sin(uTime * (0.5 + fract(aPhase * 7.1) * 2.0) + aPhase * 6.28));
  }
`;

const starFragment = /* glsl */ `
  uniform vec3 uColor;
  varying float vAlpha;
  void main() {
    float d = length(gl_PointCoord - 0.5);
    float a = pow(max(0.0, 1.0 - d * 2.0), 3.0) * vAlpha;
    gl_FragColor = vec4(uColor * a, a);
  }
`;

export function Stars({ count, tint }: { count: number; tint: string }) {
  const ref = useRef<THREE.Points>(null);
  const mat = useRef<THREE.ShaderMaterial>(null);
  const dpr = useThree((s) => s.viewport.dpr);

  const geometry = useMemo(() => {
    const rand = rng(11);
    const g = new THREE.BufferGeometry();
    const pos = new Float32Array(count * 3);
    const phase = new Float32Array(count);
    for (let i = 0; i < count; i++) {
      // Dome over and behind the castle.
      const r = 30 + rand() * 25;
      const t = rand() * Math.PI * 2;
      const p = Math.acos(rand() * 1.6 - 0.6);
      pos[i * 3] = r * Math.sin(p) * Math.cos(t);
      pos[i * 3 + 1] = r * Math.cos(p) - 4;
      pos[i * 3 + 2] = -Math.abs(r * Math.sin(p) * Math.sin(t)) - 22;
      phase[i] = rand();
    }
    g.setAttribute("position", new THREE.BufferAttribute(pos, 3));
    g.setAttribute("aPhase", new THREE.BufferAttribute(phase, 1));
    return g;
  }, [count]);

  const uniforms = useMemo(
    () => ({ uTime: { value: 0 }, uSize: { value: 180 }, uColor: { value: new THREE.Color() } }),
    [],
  );

  const appliedTint = useRef("");

  useFrame((_, dt) => {
    const u = mat.current?.uniforms;
    if (u) {
      if (appliedTint.current !== tint) {
        appliedTint.current = tint;
        u.uColor.value.set(tint).lerp(WHITE, 0.75);
      }
      u.uTime.value += dt;
      u.uSize.value = 180 * dpr;
    }
    if (ref.current) ref.current.rotation.z += dt * 0.003;
  });

  return (
    <points ref={ref} geometry={geometry} frustumCulled={false}>
      <shaderMaterial
        ref={mat}
        vertexShader={starVertex}
        fragmentShader={starFragment}
        uniforms={uniforms}
        transparent
        depthWrite={false}
        blending={THREE.AdditiveBlending}
      />
    </points>
  );
}

/* --------------------------------------------------------------- candles */

export function Candles({ count, aspect }: { count: number; aspect: number }) {
  const groups = useRef<(THREE.Group | null)[]>([]);
  const flames = useRef<(THREE.Sprite | null)[]>([]);
  const data = useMemo(() => {
    const rand = rng(23);
    return Array.from({ length: count }, () => {
      const z = -1 - rand() * 12;
      const h = 2 * (9 - z) * Math.tan(THREE.MathUtils.degToRad(22.5));
      const w = h * aspect;
      return {
        x: (rand() - 0.5) * w * 1.05,
        // Great Hall ceiling: upper half of the frame.
        y: h * (0.08 + rand() * 0.38),
        z,
        h: 0.3 + rand() * 0.35,
        phase: rand() * Math.PI * 2,
        speed: 0.35 + rand() * 0.45,
      };
    });
  }, [count, aspect]);

  useFrame(({ clock }) => {
    const t = clock.elapsedTime;
    data.forEach((d, i) => {
      const g = groups.current[i];
      if (g) {
        g.position.y = d.y + Math.sin(t * d.speed + d.phase) * 0.15;
        g.rotation.z = Math.sin(t * d.speed * 0.7 + d.phase) * 0.05;
      }
      const f = flames.current[i];
      if (f) {
        const flick = 0.85 + Math.sin(t * 9 + d.phase * 5) * 0.08 + Math.sin(t * 23 + d.phase) * 0.05;
        f.scale.setScalar(0.75 * flick);
      }
    });
  });

  return (
    <group>
      {data.map((d, i) => (
        <group
          key={i}
          ref={(g) => {
            groups.current[i] = g;
          }}
          position={[d.x, d.y, d.z]}
        >
          <mesh>
            <cylinderGeometry args={[0.04, 0.045, d.h, 10]} />
            <meshStandardMaterial color="#f3ead6" roughness={0.6} emissive="#ffe2b8" emissiveIntensity={0.55} />
          </mesh>
          <sprite
            ref={(s) => {
              flames.current[i] = s;
            }}
            position={[0, d.h / 2 + 0.08, 0]}
          >
            <spriteMaterial
              map={glowTexture()}
              color="#ffc46b"
              transparent
              depthWrite={false}
              blending={THREE.AdditiveBlending}
            />
          </sprite>
        </group>
      ))}
    </group>
  );
}
