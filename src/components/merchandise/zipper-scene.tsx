"use client";

/**
 * The WebGL half of the merch stage: the zipper's two product photos inflated
 * into one turnable garment, inside the star rings from the homepage crest.
 */

import { Suspense, useEffect, useMemo, useRef, useState } from "react";
import { Canvas, useFrame, useLoader } from "@react-three/fiber";
import { PerformanceMonitor, Sparkles } from "@react-three/drei";
import * as THREE from "three";

export type Chapter = "order" | "crest" | "back" | "fit";
export type Face = "front" | "back";

/** Shared, mutable turn state. Written by the drag surface, read every frame. */
export interface TurnState {
  /** Extra yaw the visitor added on top of the chapter pose, in radians. */
  yaw: number;
  dragging: boolean;
}

interface Pose {
  yaw: number;
  zoom: number;
  /** Point on the garment (its own units) brought to the centre of the stage. */
  focus: readonly [number, number];
}

const HEIGHT = 2;
const CONTROLS_PX = 84;
const POSES: Record<Chapter, Pose> = {
  order: { yaw: -0.22, zoom: 1, focus: [0, 0] },
  crest: { yaw: -0.3, zoom: 2.1, focus: [0.25, 0.3] },
  back: { yaw: Math.PI + 0.12, zoom: 1.16, focus: [0, 0] },
  fit: { yaw: Math.PI * 2, zoom: 1, focus: [0, 0] },
};

/* Next's optimiser serves these ~1 MB PNGs as WebP/AVIF, alpha included. */
const optimised = (src: string) =>
  `/_next/image?url=${encodeURIComponent(src)}&w=1080&q=90`;
const TEXTURES = [
  optimised("/images/merch_front.png"),
  optimised("/images/merch_back.png"),
];

/* -------------------------------------------------------------------------- */
/*  Photo -> puffed half of a jacket                                          */
/* -------------------------------------------------------------------------- */

const FIELD_W = 270;
const COLS = 150;
const ROWS = 170;
const DEPTH = 0.3;
const OVERLAP = 0.06; // how far each half sinks into the other, closing the side seam
const ROUNDING = 52; // field pixels from the edge until the cloth is at full depth

function inflate(image: CanvasImageSource & { width: number; height: number }) {
  const w = FIELD_W;
  const h = Math.round((w * image.height) / image.width);
  const canvas = document.createElement("canvas");
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext("2d", { willReadFrequently: true });
  if (!ctx) throw new Error("2D canvas unavailable");
  ctx.drawImage(image, 0, 0, w, h);
  const { data } = ctx.getImageData(0, 0, w, h);

  // Silhouette bounds, and distance to the silhouette edge (two-pass chamfer).
  // Vertical steps cost more, so the hem and collar round off quickly while
  // the chest and sleeves curve across their whole width.
  const dist = new Float32Array(w * h);
  let x0 = w;
  let x1 = 0;
  let y0 = h;
  let y1 = 0;
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      if (data[(y * w + x) * 4 + 3] < 128) continue;
      dist[y * w + x] = 1e4;
      x0 = Math.min(x0, x);
      x1 = Math.max(x1, x);
      y0 = Math.min(y0, y);
      y1 = Math.max(y1, y);
    }
  }
  const at = (x: number, y: number) =>
    x < 0 || y < 0 || x >= w || y >= h ? 0 : dist[y * w + x];
  const V = 2.4;
  const D = 2.6;
  for (let y = 0; y < h; y++)
    for (let x = 0; x < w; x++)
      dist[y * w + x] = Math.min(
        at(x, y),
        at(x - 1, y) + 1,
        at(x, y - 1) + V,
        at(x - 1, y - 1) + D,
        at(x + 1, y - 1) + D,
      );
  for (let y = h - 1; y >= 0; y--)
    for (let x = w - 1; x >= 0; x--)
      dist[y * w + x] = Math.min(
        at(x, y),
        at(x + 1, y) + 1,
        at(x, y + 1) + V,
        at(x + 1, y + 1) + D,
        at(x - 1, y + 1) + D,
      );

  // Smooth the ridge lines the distance field leaves behind.
  let height = new Float32Array(w * h);
  for (let i = 0; i < height.length; i++) {
    const t = Math.min(dist[i] / ROUNDING, 1);
    height[i] = Math.sin((t * Math.PI) / 2);
  }
  for (let pass = 0; pass < 5; pass++) {
    const next = new Float32Array(w * h);
    for (let y = 2; y < h - 2; y++)
      for (let x = 2; x < w - 2; x++) {
        const i = y * w + x;
        if (dist[i] === 0) continue;
        next[i] =
          (height[i] * 2 +
            height[i - 2] +
            height[i + 2] +
            height[i - 2 * w] +
            height[i + 2 * w]) /
          6;
      }
    height = next;
  }

  const bw = x1 - x0 + 1;
  const bh = y1 - y0 + 1;
  const width = (HEIGHT * bw) / bh;
  const geometry = new THREE.PlaneGeometry(width, HEIGHT, COLS, ROWS);
  const pos = geometry.attributes.position;
  const uv = geometry.attributes.uv;
  for (let i = 0; i < pos.count; i++) {
    const fx = x0 + uv.getX(i) * bw;
    const fy = y0 + (1 - uv.getY(i)) * bh;
    const px = Math.min(w - 2, Math.floor(fx));
    const py = Math.min(h - 2, Math.floor(fy));
    const tx = Math.min(1, fx - px);
    const ty = Math.min(1, fy - py);
    const k = py * w + px;
    const z =
      (height[k] * (1 - tx) + height[k + 1] * tx) * (1 - ty) +
      (height[k + w] * (1 - tx) + height[k + w + 1] * tx) * ty;
    pos.setZ(i, z * DEPTH - OVERLAP);
    uv.setXY(i, fx / w, 1 - fy / h);
  }
  geometry.computeVertexNormals();
  return geometry;
}

function Garment() {
  const [front, back] = useLoader(THREE.TextureLoader, TEXTURES);
  const halves = useMemo(
    () =>
      [front, back].map((source) => {
        const map = source.clone();
        map.colorSpace = THREE.SRGBColorSpace;
        map.anisotropy = 8;
        map.needsUpdate = true;
        return { map, geometry: inflate(source.image as HTMLImageElement) };
      }),
    [front, back],
  );
  useEffect(
    () => () =>
      halves.forEach(({ map, geometry }) => {
        map.dispose();
        geometry.dispose();
      }),
    [halves],
  );

  return halves.map(({ map, geometry }, i) => (
    <mesh key={i} geometry={geometry} rotation-y={i * Math.PI}>
      <meshStandardMaterial
        map={map}
        emissiveMap={map}
        emissive="#ffffff"
        emissiveIntensity={0.62}
        roughness={0.92}
        side={THREE.DoubleSide}
        alphaTest={0.5}
        alphaToCoverage
      />
    </mesh>
  ));
}

/* -------------------------------------------------------------------------- */
/*  Star rings                                                                */
/* -------------------------------------------------------------------------- */

function starShape(r: number) {
  const s = new THREE.Shape();
  for (let i = 0; i < 8; i++) {
    const a = (i * Math.PI) / 4;
    const d = i % 2 ? r * 0.28 : r;
    if (i === 0) s.moveTo(d, 0);
    else s.lineTo(Math.cos(a) * d, Math.sin(a) * d);
  }
  return s;
}

const around = (n: number, r: number) =>
  Array.from({ length: n }, (_, i) => {
    const a = (i / n) * Math.PI * 2;
    return [Math.cos(a) * r, Math.sin(a) * r, 0] as const;
  });

function Rings({ color, still }: { color: string; still: boolean }) {
  const outer = useRef<THREE.Group>(null);
  const inner = useRef<THREE.Group>(null);
  const star = useMemo(() => new THREE.ShapeGeometry(starShape(0.034)), []);
  const dots = useMemo(() => new Float32Array(around(120, 0.955).flat()), []);
  useEffect(() => () => star.dispose(), [star]);

  useFrame((_, delta) => {
    if (still) return;
    const dt = Math.min(delta, 0.05);
    if (outer.current) outer.current.rotation.z += dt * 0.05;
    if (inner.current) inner.current.rotation.z -= dt * 0.08;
  });

  const line = (r: number, opacity: number) => (
    <mesh>
      <ringGeometry args={[r - 0.0022, r + 0.0022, 160]} />
      <meshBasicMaterial color={color} transparent opacity={opacity} />
    </mesh>
  );
  const stars = (n: number, r: number) =>
    around(n, r).map((p, i) => (
      <mesh key={i} geometry={star} position={p}>
        <meshBasicMaterial color={color} transparent opacity={0.85} />
      </mesh>
    ));

  return (
    <>
      <group ref={outer}>
        {line(0.985, 0.5)}
        <points>
          <bufferGeometry>
            <bufferAttribute attach="attributes-position" args={[dots, 3]} />
          </bufferGeometry>
          <pointsMaterial
            color={color}
            size={0.014}
            transparent
            opacity={0.65}
          />
        </points>
        {stars(9, 0.915)}
      </group>
      <group ref={inner}>
        {line(0.87, 0.65)}
        {line(0.74, 0.4)}
        {stars(8, 0.805)}
      </group>
    </>
  );
}

/* -------------------------------------------------------------------------- */
/*  Rig                                                                       */
/* -------------------------------------------------------------------------- */

const TAU = Math.PI * 2;

function Rig({
  chapter,
  turn,
  color,
  still,
  onFace,
  onReady,
}: {
  chapter: Chapter;
  turn: React.RefObject<TurnState>;
  color: string;
  still: boolean;
  onFace: (face: Face) => void;
  onReady: () => void;
}) {
  const garment = useRef<THREE.Group>(null);
  const rings = useRef<THREE.Group>(null);
  const face = useRef<Face>("front");
  const zoom = useRef(still ? 1 : 0.8);
  const drawn = useRef(false);

  useFrame(({ viewport, size, pointer, clock }, delta) => {
    const g = garment.current;
    const r = rings.current;
    if (!g || !r) return;
    const dt = Math.min(delta, 0.05);
    const pose = POSES[chapter];
    const { yaw, dragging } = turn.current;
    const t = clock.elapsedTime;

    const ease = (from: number, to: number, speed: number) =>
      still ? to : THREE.MathUtils.damp(from, to, speed, dt);

    const sway = still || dragging ? 0 : Math.sin(t * 0.55) * 0.13;
    const lean = still ? 0 : pointer.x * 0.1;
    g.rotation.y = ease(
      g.rotation.y,
      pose.yaw + yaw + sway + lean,
      dragging ? 14 : 3.6,
    );
    g.rotation.x = ease(g.rotation.x, still ? 0 : -pointer.y * 0.07, 4);

    zoom.current = ease(zoom.current, pose.zoom, 3.2);
    // Keep the resting garment clear of the Front/Back switch below it.
    const reserved = (CONTROLS_PX * viewport.height) / size.height;
    const room = viewport.height - reserved;
    const fit = Math.min(viewport.width / 2.6, room / 2.4);
    const s = fit * zoom.current;
    g.scale.setScalar(s);
    g.position.x = ease(g.position.x, -pose.focus[0] * s, 4);
    g.position.y = ease(
      g.position.y,
      reserved / 2 - pose.focus[1] * s + (still ? 0 : Math.sin(t * 0.9) * 0.025),
      4,
    );

    r.position.y = reserved / 2;
    r.scale.setScalar((Math.min(viewport.width, room) / 2) * 1.14);
    r.rotation.set(-pointer.y * 0.06, pointer.x * 0.08, 0);

    const next: Face = Math.cos(g.rotation.y) >= 0 ? "front" : "back";
    if (next !== face.current) {
      face.current = next;
      onFace(next);
    }
    if (!drawn.current) {
      drawn.current = true;
      onReady();
    }
  });

  return (
    <>
      <ambientLight intensity={0.35} />
      {/* candle key, then two house-coloured rims to lift black cloth off the night */}
      <directionalLight position={[2.5, 3, 4]} intensity={0.9} color="#ffdcae" />
      <directionalLight position={[-4, 1.5, -2.4]} intensity={2.6} color={color} />
      <directionalLight position={[4, 0.5, -2.6]} intensity={2} color={color} />
      <group ref={rings} position-z={-1}>
        <Rings color={color} still={still} />
      </group>
      {!still && (
        <Sparkles
          count={36}
          scale={[3, 3.4, 1.6]}
          size={2.4}
          speed={0.35}
          opacity={0.7}
          color={color}
        />
      )}
      <group ref={garment} rotation-y={still ? 0 : -Math.PI}>
        <Garment />
      </group>
    </>
  );
}

/** Yaw offset that shows `face` from this chapter, by the shortest way round. */
export function yawForFace(chapter: Chapter, current: number, face: Face) {
  const base = POSES[chapter].yaw;
  const target = face === "front" ? -0.18 : Math.PI + 0.12;
  const total = base + current;
  return target + Math.round((total - target) / TAU) * TAU - base;
}

export default function ZipperScene({
  active,
  ...rig
}: {
  active: boolean;
  chapter: Chapter;
  turn: React.RefObject<TurnState>;
  color: string;
  still: boolean;
  onFace: (face: Face) => void;
  onReady: () => void;
}) {
  const [maxDpr, setMaxDpr] = useState(1.75);
  return (
    <Canvas
      flat
      dpr={[1, maxDpr]}
      frameloop={active ? "always" : "never"}
      camera={{ position: [0, 0, 6.5], fov: 28 }}
      gl={{ alpha: true, antialias: true, powerPreference: "high-performance" }}
      style={{ pointerEvents: "none" }}
      eventSource={document.documentElement}
      eventPrefix="client"
    >
      <PerformanceMonitor onDecline={() => setMaxDpr(1)} />
      <Suspense fallback={null}>
        <Rig {...rig} />
      </Suspense>
    </Canvas>
  );
}
