"use client";

import { useMemo, useRef } from "react";
import { useFrame, useThree } from "@react-three/fiber";
import * as THREE from "three";
import { PATRONUS, dotFragment, rng, smooth } from "./shared";

/*
 * A stag Patronus built from particles: body parts are sampled as capsules,
 * legs swing around hip/shoulder pivots in the vertex shader for a gallop.
 */

const stagVertex = /* glsl */ `
  uniform float uTime;
  uniform float uGait;
  uniform float uSize;
  uniform float uAlpha;
  attribute vec3 aPivot;
  attribute float aLeg;
  attribute float aSeed;
  varying float vAlpha;
  void main() {
    vec3 p = position;
    if (aLeg > -0.5) {
      float ang = sin(uGait + aLeg) * 0.75;
      vec2 d = p.xy - aPivot.xy;
      float c = cos(ang), s = sin(ang);
      p.xy = aPivot.xy + vec2(c * d.x - s * d.y, s * d.x + c * d.y);
    }
    p += 0.035 * vec3(
      sin(uTime * 3.1 + aSeed * 40.0),
      cos(uTime * 2.7 + aSeed * 31.0),
      sin(uTime * 3.3 + aSeed * 17.0));
    vec4 mv = modelViewMatrix * vec4(p, 1.0);
    gl_Position = projectionMatrix * mv;
    gl_PointSize = uSize * (0.5 + fract(aSeed * 9.13)) / -mv.z;
    vAlpha = uAlpha * (0.55 + 0.45 * sin(uTime * 5.0 + aSeed * 60.0));
  }
`;

const trailVertex = /* glsl */ `
  uniform float uTime;
  uniform float uSize;
  uniform float uAlpha;
  uniform vec3 uHead;
  uniform vec3 uDir;
  attribute float aSeed;
  varying float vAlpha;
  void main() {
    float age = fract(uTime * 0.55 + aSeed);
    vec3 jitter = vec3(
      sin(aSeed * 91.0), cos(aSeed * 47.0) * 0.8, sin(aSeed * 13.0)) * (0.25 + age * 1.1);
    vec3 p = uHead - uDir * age * 4.5 + jitter + vec3(0.0, age * 0.6, 0.0);
    vec4 mv = modelViewMatrix * vec4(p, 1.0);
    gl_Position = projectionMatrix * mv;
    gl_PointSize = uSize * (1.0 - age) / -mv.z;
    vAlpha = uAlpha * (1.0 - age) * 0.8;
  }
`;

type V = [number, number, number];

function buildStag(count: number) {
  const rand = rng(1234);
  const pos: number[] = [];
  const pivot: number[] = [];
  const leg: number[] = [];
  const seed: number[] = [];

  const push = (p: V, piv: V = [0, 0, 0], phase = -1) => {
    pos.push(...p);
    pivot.push(...piv);
    leg.push(phase);
    seed.push(rand());
  };
  const inSphere = (): V => {
    for (;;) {
      const v: V = [rand() * 2 - 1, rand() * 2 - 1, rand() * 2 - 1];
      if (v[0] ** 2 + v[1] ** 2 + v[2] ** 2 <= 1) return v;
    }
  };
  const capsule = (a: V, b: V, r: number, n: number, piv?: V, phase = -1) => {
    for (let i = 0; i < n; i++) {
      const t = rand();
      const s = inSphere();
      push(
        [a[0] + (b[0] - a[0]) * t + s[0] * r, a[1] + (b[1] - a[1]) * t + s[1] * r, a[2] + (b[2] - a[2]) * t + s[2] * r],
        piv,
        phase,
      );
    }
  };
  const ellipsoid = (c: V, r: V, n: number) => {
    for (let i = 0; i < n; i++) {
      const s = inSphere();
      // bias to the surface so the silhouette reads clearly
      const k = 0.75 + 0.25 * Math.cbrt(rand());
      push([c[0] + s[0] * r[0] * k, c[1] + s[1] * r[1] * k, c[2] + s[2] * r[2] * k]);
    }
  };

  const u = count / 100; // budget unit
  ellipsoid([0, 1.25, 0], [0.95, 0.4, 0.3], 30 * u); // body
  ellipsoid([0.75, 1.35, 0], [0.35, 0.42, 0.28], 6 * u); // chest
  capsule([0.75, 1.45, 0], [1.15, 2.05, 0], 0.17, 8 * u); // neck
  capsule([1.12, 2.1, 0], [1.5, 1.9, 0], 0.13, 6 * u); // head
  capsule([1.1, 2.22, 0.08], [0.95, 2.4, 0.22], 0.04, 1 * u); // ears
  capsule([1.1, 2.22, -0.08], [0.95, 2.4, -0.22], 0.04, 1 * u);
  capsule([-0.92, 1.42, 0], [-1.1, 1.6, 0], 0.07, 1.5 * u); // tail

  // Antlers: main beams sweeping up & back with tines.
  for (const side of [1, -1]) {
    const z = 0.12 * side;
    capsule([1.12, 2.25, z], [0.95, 2.75, z * 2.2], 0.035, 2.5 * u);
    capsule([0.95, 2.75, z * 2.2], [0.7, 3.25, z * 3], 0.03, 2.5 * u);
    capsule([0.7, 3.25, z * 3], [0.45, 3.5, z * 3.2], 0.025, 1.5 * u);
    capsule([1.02, 2.5, z * 1.6], [1.3, 2.75, z * 2], 0.025, 1.2 * u); // brow tine
    capsule([0.85, 2.95, z * 2.6], [1.05, 3.3, z * 2.8], 0.025, 1.2 * u);
    capsule([0.72, 3.2, z * 3], [0.8, 3.6, z * 3.3], 0.022, 1 * u);
  }

  // Legs: front pair shares a phase, back pair offset — a rotary gallop.
  const legs: { piv: V; phase: number }[] = [
    { piv: [0.62, 1.1, 0.16], phase: 0.0 },
    { piv: [0.62, 1.1, -0.16], phase: 0.5 },
    { piv: [-0.65, 1.1, 0.16], phase: 2.6 },
    { piv: [-0.65, 1.1, -0.16], phase: 3.1 },
  ];
  for (const l of legs) {
    const [x, y, z] = l.piv;
    capsule([x, y, z], [x + 0.05, 0.55, z], 0.08, 4 * u, l.piv, l.phase);
    capsule([x + 0.05, 0.55, z], [x, 0.02, z], 0.045, 3 * u, l.piv, l.phase);
  }

  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute("aPivot", new THREE.Float32BufferAttribute(pivot, 3));
  g.setAttribute("aLeg", new THREE.Float32BufferAttribute(leg, 1));
  g.setAttribute("aSeed", new THREE.Float32BufferAttribute(seed, 1));
  g.boundingSphere = new THREE.Sphere(new THREE.Vector3(), 4);
  return g;
}

const RUN = 7.5;
const PERIOD = 19;
const FIRST = 2.5;

export function Patronus({
  y,
  z,
  span,
  scale,
  count,
}: {
  y: number;
  z: number;
  span: number;
  scale: number;
  count: number;
}) {
  const group = useRef<THREE.Group>(null);
  const stagMat = useRef<THREE.ShaderMaterial>(null);
  const trailMat = useRef<THREE.ShaderMaterial>(null);
  const dpr = useThree((s) => s.viewport.dpr);
  const stag = useMemo(() => buildStag(count), [count]);
  const trail = useMemo(() => {
    const rand = rng(77);
    const n = Math.floor(count / 4);
    const g = new THREE.BufferGeometry();
    g.setAttribute("position", new THREE.BufferAttribute(new Float32Array(n * 3), 3));
    g.setAttribute("aSeed", new THREE.BufferAttribute(Float32Array.from({ length: n }, rand), 1));
    g.boundingSphere = new THREE.Sphere(new THREE.Vector3(), 1e3);
    return g;
  }, [count]);

  const color = useMemo(() => new THREE.Color(PATRONUS), []);
  const core = useMemo(() => new THREE.Color("#ffffff"), []);
  const stagUniforms = useMemo(
    () => ({
      uTime: { value: 0 },
      uGait: { value: 0 },
      uSize: { value: 40 },
      uAlpha: { value: 0 },
      uColor: { value: color },
      uCore: { value: core },
    }),
    [color, core],
  );
  const trailUniforms = useMemo(
    () => ({
      uTime: { value: 0 },
      uSize: { value: 60 },
      uAlpha: { value: 0 },
      uHead: { value: new THREE.Vector3() },
      uDir: { value: new THREE.Vector3(1, 0, 0) },
      uColor: { value: color },
      uCore: { value: core },
    }),
    [color, core],
  );

  useFrame(({ clock }) => {
    const t = clock.elapsedTime;
    const g = group.current;
    const su = stagMat.current?.uniforms;
    const tu = trailMat.current?.uniforms;
    if (!g || !su || !tu) return;

    const cycle = t < FIRST ? -1 : Math.floor((t - FIRST) / PERIOD);
    const local = t < FIRST ? -1 : (t - FIRST) % PERIOD;
    const running = local >= 0 && local < RUN;
    const p = running ? local / RUN : 0;
    const dir = cycle % 2 === 0 ? 1 : -1;
    const alpha = running ? smooth(0, 0.1, p) * (1 - smooth(0.88, 1, p)) : 0;

    g.visible = alpha > 0.001;
    const x = (p - 0.5) * span * dir;
    const bound = Math.sin(p * Math.PI * 2 * 5.5);
    g.position.set(x, y + Math.abs(bound) * 0.25 * scale + Math.sin(p * Math.PI) * 0.6, z);
    g.scale.set(scale * dir, scale, scale);
    g.rotation.z = bound * 0.06 * dir;
    g.rotation.y = -0.25 * dir;

    su.uTime.value = t;
    su.uGait.value = p * Math.PI * 2 * 5.5;
    su.uSize.value = 46 * dpr * scale;
    su.uAlpha.value = alpha;

    tu.uTime.value = t;
    tu.uSize.value = 70 * dpr * scale;
    tu.uAlpha.value = alpha;
    tu.uHead.value.set(x - 0.3 * scale * dir, g.position.y + 0.1 * scale, z);
    tu.uDir.value.set(dir * scale, 0, 0);
  });

  return (
    <>
      <group ref={group}>
        <points geometry={stag} position={[-0.2, -1.6, 0]}>
          <shaderMaterial
            ref={stagMat}
            vertexShader={stagVertex}
            fragmentShader={dotFragment}
            uniforms={stagUniforms}
            transparent
            depthWrite={false}
            blending={THREE.AdditiveBlending}
          />
        </points>
      </group>
      <points geometry={trail} frustumCulled={false}>
        <shaderMaterial
          ref={trailMat}
          vertexShader={trailVertex}
          fragmentShader={dotFragment}
          uniforms={trailUniforms}
          transparent
          depthWrite={false}
          blending={THREE.AdditiveBlending}
        />
      </points>
    </>
  );
}
