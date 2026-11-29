"use client";

import { useEffect, useMemo, useRef } from "react";
import { useFrame, useThree } from "@react-three/fiber";
import * as THREE from "three";
import { dotFragment, glowTexture, input } from "./shared";

const sparkVertex = /* glsl */ `
  uniform float uSize;
  attribute float aLife;
  varying float vAlpha;
  void main() {
    vec4 mv = modelViewMatrix * vec4(position, 1.0);
    gl_Position = projectionMatrix * mv;
    gl_PointSize = uSize * (0.25 + aLife) / -mv.z;
    vAlpha = aLife;
  }
`;

const _v = new THREE.Vector3();
const _dir = new THREE.Vector3();
const _here = new THREE.Vector3();
const _at = new THREE.Vector3();

/** Project the pointer onto the plane z = planeZ in world space. */
function pointerAt(camera: THREE.Camera, ndcX: number, ndcY: number, planeZ: number, out: THREE.Vector3) {
  _v.set(ndcX, ndcY, 0.5).unproject(camera);
  _dir.copy(_v).sub(camera.position).normalize();
  const d = (planeZ - camera.position.z) / _dir.z;
  return out.copy(camera.position).addScaledVector(_dir, d);
}

type Spark = { life: number; decay: number; vx: number; vy: number; vz: number };

/**
 * One particle pool shared by the wand trail and Lumos bursts.
 * Positions/life live in BufferAttributes and are recycled round-robin.
 */
export function Spells({ color, core, count }: { color: string; core: string; count: number }) {
  const points = useRef<THREE.Points>(null);
  const mat = useRef<THREE.ShaderMaterial>(null);
  const flash = useRef<THREE.PointLight>(null);
  const ring = useRef<THREE.Sprite>(null);
  const sparks = useRef<Spark[] | null>(null);
  const cursor = useRef(0);
  const lastClick = useRef(input.clickId);
  const lastPos = useRef(new THREE.Vector3(1e9, 0, 0));
  const burstAge = useRef(10);
  const dpr = useThree((s) => s.viewport.dpr);

  const geometry = useMemo(() => {
    const g = new THREE.BufferGeometry();
    g.setAttribute("position", new THREE.BufferAttribute(new Float32Array(count * 3), 3));
    g.setAttribute("aLife", new THREE.BufferAttribute(new Float32Array(count), 1));
    return g;
  }, [count]);
  const uniforms = useMemo(
    () => ({ uSize: { value: 40 }, uColor: { value: new THREE.Color() }, uCore: { value: new THREE.Color() } }),
    [],
  );
  useEffect(() => {
    mat.current?.uniforms.uColor.value.set(color);
    mat.current?.uniforms.uCore.value.set(core);
  }, [color, core]);

  useFrame(({ camera }, dt) => {
    const g = points.current?.geometry;
    if (!g) return;
    sparks.current ??= Array.from({ length: count }, () => ({ life: 0, decay: 1, vx: 0, vy: 0, vz: 0 }));
    const pool = sparks.current;
    const pos = g.attributes.position as THREE.BufferAttribute;
    const life = g.attributes.aLife as THREE.BufferAttribute;
    const P = pos.array as Float32Array;
    const L = life.array as Float32Array;

    const emit = (x: number, y: number, z: number, speed: number, decay: number) => {
      const i = cursor.current;
      cursor.current = (i + 1) % count;
      const a = Math.random() * Math.PI * 2;
      const b = Math.acos(Math.random() * 2 - 1);
      const s = speed * (0.4 + Math.random() * 0.6);
      pool[i] = {
        life: 1,
        decay,
        vx: Math.sin(b) * Math.cos(a) * s,
        vy: Math.sin(b) * Math.sin(a) * s,
        vz: Math.cos(b) * s,
      };
      P[i * 3] = x;
      P[i * 3 + 1] = y;
      P[i * 3 + 2] = z;
    };

    // Wand trail while the hero is in view and the pointer is moving.
    if (input.scroll < 0.35 && performance.now() - input.movedAt < 80) {
      const here = pointerAt(camera, input.ndcX, input.ndcY, 4, _here);
      const prev = lastPos.current;
      const dist = prev.x > 1e8 ? 0 : here.distanceTo(prev);
      const steps = Math.min(8, 1 + Math.floor(dist / 0.04));
      for (let s = 0; s < steps; s++) {
        const f = steps === 1 ? 1 : s / (steps - 1);
        emit(
          prev.x > 1e8 ? here.x : prev.x + (here.x - prev.x) * f,
          prev.x > 1e8 ? here.y : prev.y + (here.y - prev.y) * f,
          4,
          0.25,
          1.6 + Math.random(),
        );
      }
      prev.copy(here);
    } else {
      lastPos.current.set(1e9, 0, 0);
    }

    // Lumos!
    if (input.clickId !== lastClick.current) {
      lastClick.current = input.clickId;
      const at = pointerAt(camera, input.clickX, input.clickY, 4, _at);
      for (let n = 0; n < Math.min(140, count / 3); n++) emit(at.x, at.y, at.z, 2.4, 0.9 + Math.random() * 0.8);
      burstAge.current = 0;
      flash.current?.position.copy(at);
      ring.current?.position.copy(at);
    }

    for (let i = 0; i < count; i++) {
      const s = pool[i];
      if (s.life <= 0) {
        L[i] = 0;
        continue;
      }
      s.life = Math.max(0, s.life - s.decay * dt);
      s.vx *= 0.96;
      s.vy = s.vy * 0.96 - 0.35 * dt;
      s.vz *= 0.96;
      P[i * 3] += s.vx * dt;
      P[i * 3 + 1] += s.vy * dt;
      P[i * 3 + 2] += s.vz * dt;
      L[i] = s.life;
    }
    pos.needsUpdate = true;
    life.needsUpdate = true;
    if (mat.current) mat.current.uniforms.uSize.value = 34 * dpr;

    burstAge.current += dt;
    const b = burstAge.current;
    if (flash.current) flash.current.intensity = b < 1.2 ? 60 * Math.exp(-b * 3.5) : 0;
    if (ring.current) {
      const visible = b < 0.9;
      ring.current.visible = visible;
      if (visible) {
        ring.current.scale.setScalar(0.3 + b * 7);
        (ring.current.material as THREE.SpriteMaterial).opacity = Math.max(0, 1 - b / 0.9);
      }
    }
  });

  return (
    <>
      <points ref={points} geometry={geometry} frustumCulled={false}>
        <shaderMaterial
          ref={mat}
          vertexShader={sparkVertex}
          fragmentShader={dotFragment}
          uniforms={uniforms}
          transparent
          depthWrite={false}
          blending={THREE.AdditiveBlending}
        />
      </points>
      <pointLight ref={flash} color="#fff3d6" intensity={0} distance={14} decay={1.4} />
      <sprite ref={ring} visible={false}>
        <spriteMaterial map={glowTexture()} color="#fff6e0" transparent depthWrite={false} blending={THREE.AdditiveBlending} fog={false} />
      </sprite>
    </>
  );
}
