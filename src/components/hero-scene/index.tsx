"use client";

/**
 * Hogwarts-at-night WebGL backdrop for the home hero.
 *
 * Castle on a cliff under a starry sky, Great Hall candles, a galloping stag
 * Patronus, owls delivering letters, a clickable Sorting
 * Hat, a wand spell trail with Lumos bursts — and on scroll, dementor fog
 * closes in while the camera flies through the castle gates.
 */

import { useEffect, useMemo, useRef, useState, type RefObject } from "react";
import { Canvas, useFrame, useThree } from "@react-three/fiber";
import type { MotionValue } from "motion/react";
import * as THREE from "three";
import type { House } from "@/lib/houses";
import { CAM_Z, FOV, PALETTES, damp, frustumAt, input, place, smooth } from "./shared";
import { Candles, Stars } from "./sky";
import { Castle, DementorFog, GATE_LOCAL, Mist } from "./castle";
import { GRAND_GATE_LOCAL, GRAND_GATE_SIZE } from "./gates";
import { Patronus } from "./patronus";
import { Letters, Owls } from "./creatures";
import { SortingHat } from "./hat";
import { Spells } from "./spells";

type Layout = ReturnType<typeof computeLayout>;

function computeLayout(width: number, height: number) {
  const aspect = width / Math.max(1, height);
  const desktop = width >= 1024;
  const castleZ = -12;
  const castle = desktop
    ? { pos: place(0.71, 0.93, castleZ, aspect), scale: 1.1 }
    : { pos: place(0.5, 0.99, castleZ, aspect), scale: 0.62 };
  return {
    aspect,
    desktop,
    /** Cool backlight from behind the castle so its silhouette reads. */
    rimLight: desktop ? place(0.84, 0.3, -26, aspect) : place(0.5, 0.3, -26, aspect),
    castle,
    /** Castle doors (final destination). */
    door: new THREE.Vector3(...castle.pos).addScaledVector(GATE_LOCAL, castle.scale),
    /** Centre of the iron gateway. */
    grand: new THREE.Vector3(...castle.pos)
      .addScaledVector(GRAND_GATE_LOCAL, castle.scale)
      .add(new THREE.Vector3(0, (GRAND_GATE_SIZE.h / 2) * castle.scale, 0)),
    /** Camera distance that frames the whole gateway on this screen. */
    gateDistance:
      Math.max(
        (GRAND_GATE_SIZE.h * castle.scale) / 0.78,
        (GRAND_GATE_SIZE.w * castle.scale) / 0.82 / aspect,
      ) /
      (2 * Math.tan(THREE.MathUtils.degToRad(FOV / 2))),
    hat: desktop
      ? { pos: place(0.46, 0.8, 2, aspect), scale: 0.5 }
      : { pos: place(0.79, 0.17, 2, aspect), scale: 0.3 },
    patronus: {
      y: place(0, desktop ? 0.64 : 0.58, -5, aspect)[1],
      z: -5,
      span: frustumAt(-5, aspect).w + 9,
      scale: desktop ? 0.95 : 0.55,
    },
  };
}

function Rig({ layout }: { layout: Layout }) {
  const look = useRef(new THREE.Vector3());
  useFrame(({ camera, scene }, dt) => {
    const s = input.scroll;
    // Stage 1: zoom from the hero view to frame the iron gates head-on.
    // Stage 2 (after they swing open): glide through, up the path to the doors.
    const approach = smooth(0.02, 0.45, s);
    const through = smooth(0.58, 1, s);
    const sc = layout.castle.scale;
    const grand = layout.grand;
    const door = layout.door;
    const k = damp(dt, 4.5);

    // Pointer parallax fades out as we commit to the zoom.
    const drift = 1 - approach;
    _rest.set(input.ndcX * 0.55 * drift, input.ndcY * 0.35 * drift, CAM_Z);
    _front.set(grand.x, grand.y - 0.1 * sc, grand.z + layout.gateDistance);
    _doorFront.set(door.x, door.y + 0.1 * sc, door.z + 0.55 * sc);
    _pos.copy(_rest).lerp(_front, approach).lerp(_doorFront, through);
    camera.position.lerp(_pos, k);

    _target.set(0, 0, 0).lerp(grand, approach).lerp(door, through);
    look.current.lerp(_target, damp(dt, 9));
    camera.lookAt(look.current);
    const e = Math.max(approach * 0.6, through);

    const fog = scene.fog as THREE.Fog | null;
    if (fog) {
      fog.near = 12 - 11 * e;
      fog.far = 44 - 33 * e;
    }
  });
  return null;
}
const _target = new THREE.Vector3();
const _rest = new THREE.Vector3();
const _front = new THREE.Vector3();
const _doorFront = new THREE.Vector3();
const _pos = new THREE.Vector3();

function Scene({
  house,
  lite,
  signedIn,
  onSort,
  portal,
}: {
  portal: RefObject<HTMLElement | null>;
  house: House;
  lite: boolean;
  signedIn: boolean;
  onSort: (house: House) => void;
}) {
  const size = useThree((s) => s.size);
  const layout = useMemo(() => computeLayout(size.width, size.height), [size.width, size.height]);
  const palette = PALETTES[house];
  const castleWidth = 10 * layout.castle.scale;

  return (
    <>
      <color attach="background" args={["#05060d"]} />
      <fog attach="fog" args={["#070812", 12, 44]} />
      <ambientLight intensity={0.35} color="#8a96c8" />
      <hemisphereLight args={["#5a6a9a", "#0a0806", 0.55]} />
      <directionalLight position={layout.rimLight} intensity={2.4} color="#c3d0ff" />
      <pointLight position={[layout.hat.pos[0], layout.hat.pos[1] + 1, layout.hat.pos[2] + 1.5]} color="#ffb35a" intensity={5} distance={6} />

      <Rig layout={layout} />
      <Stars count={lite ? 500 : 2400} tint={palette.glow} />
      <Candles count={lite ? 8 : 28} aspect={layout.aspect} />
      <Castle position={layout.castle.pos} scale={layout.castle.scale} lite={lite} />
      <Mist
        center={[layout.castle.pos[0], layout.castle.pos[1] - 0.4, layout.castle.pos[2]]}
        width={castleWidth * 1.9}
        count={lite ? 3 : 9}
      />
      <Patronus {...layout.patronus} count={lite ? 1800 : 7500} />
      <Owls aspect={layout.aspect} scale={layout.desktop ? 1.3 : 0.85} />
      <Letters count={lite ? 3 : 9} aspect={layout.aspect} />
      <SortingHat
        position={layout.hat.pos}
        scale={layout.hat.scale}
        house={house}
        signedIn={signedIn}
        onSort={onSort}
        portal={portal}
      />
      <DementorFog lite={lite} />
      <Spells color={palette.glow} core={palette.core} count={lite ? 140 : 520} />
    </>
  );
}

export default function HeroScene({
  house,
  active,
  progress,
  eventSource,
  signedIn,
  onSort,
}: {
  house: House;
  active: boolean;
  progress: MotionValue<number>;
  eventSource: RefObject<HTMLElement | null>;
  signedIn: boolean;
  onSort: (house: House) => void;
}) {
  const wrap = useRef<HTMLDivElement>(null);
  const [visible, setVisible] = useState(true);
  const [env] = useState(() => ({
    lite:
      window.matchMedia("(max-width: 767px)").matches ||
      (navigator.hardwareConcurrency ?? 8) <= 4,
    reduced: window.matchMedia("(prefers-reduced-motion: reduce)").matches,
  }));

  useEffect(() => {
    input.scroll = progress.get();
    const unsub = progress.on("change", (v) => {
      input.scroll = v;
    });
    const toNdc = (e: PointerEvent) => [
      (e.clientX / window.innerWidth) * 2 - 1,
      -((e.clientY / window.innerHeight) * 2 - 1),
    ];
    const onMove = (e: PointerEvent) => {
      [input.ndcX, input.ndcY] = toNdc(e);
      input.movedAt = performance.now();
    };
    const onDown = (e: PointerEvent) => {
      [input.clickX, input.clickY] = toNdc(e);
      input.clickId++;
    };
    const source = eventSource.current;
    window.addEventListener("pointermove", onMove, { passive: true });
    source?.addEventListener("pointerdown", onDown, { passive: true });
    const io = new IntersectionObserver(([e]) => setVisible(e.isIntersecting));
    if (wrap.current) io.observe(wrap.current);
    return () => {
      unsub();
      window.removeEventListener("pointermove", onMove);
      source?.removeEventListener("pointerdown", onDown);
      io.disconnect();
    };
  }, [progress, eventSource]);

  return (
    <div
      ref={wrap}
      aria-hidden="true"
      className={`pointer-events-none absolute inset-0 z-0 transition-opacity duration-[1600ms] ease-out ${
        active ? "opacity-100" : "opacity-0"
      }`}
    >
      <Canvas
        frameloop={!visible ? "never" : env.reduced ? "demand" : "always"}
        dpr={[1, env.lite ? 1 : 1.75]}
        camera={{ position: [0, 0, CAM_Z], fov: FOV, near: 0.1, far: 120 }}
        gl={{ antialias: !env.lite, powerPreference: env.lite ? "default" : "high-performance", alpha: false }}
        eventSource={eventSource as RefObject<HTMLElement>}
        eventPrefix="client"
      >
        <Scene house={house} lite={env.lite} signedIn={signedIn} onSort={onSort} portal={eventSource} />
      </Canvas>
    </div>
  );
}
