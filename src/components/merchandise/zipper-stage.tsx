"use client";

import dynamic from "next/dynamic";
import Image from "next/image";
import {
  Component,
  useCallback,
  useEffect,
  useRef,
  useState,
  useSyncExternalStore,
  type ReactNode,
} from "react";
import { useReducedMotion } from "motion/react";
import { useHouse } from "@/components/house-provider";
import { getLogoPalette } from "@/components/dynamic-loading/house-palette";
import type { Chapter, Face, TurnState } from "./zipper-scene";

const ZipperScene = dynamic(() => import("./zipper-scene"), { ssr: false });

const FACES: ReadonlyArray<{ id: Face; label: string; src: string; alt: string }> = [
  {
    id: "front",
    label: "Front",
    src: "/images/merch_front.png",
    alt: "Black Technika ’27 zipper, front, with the round Technika crest on the chest",
  },
  {
    id: "back",
    label: "Back",
    src: "/images/merch_back.png",
    alt: "Black Technika ’27 zipper, back, with the BIT Mesra campus print",
  },
];

let webgl: boolean | null = null;
function hasWebGL() {
  if (webgl === null) {
    try {
      const gl = document.createElement("canvas").getContext("webgl2");
      webgl = Boolean(gl);
      gl?.getExtension("WEBGL_lose_context")?.loseContext();
    } catch {
      webgl = false;
    }
  }
  return webgl;
}
const noSubscribe = () => () => {};

/** If the 3D view fails for any reason, the photos underneath stay up. */
class SceneBoundary extends Component<
  { onError: () => void; children: ReactNode },
  { failed: boolean }
> {
  state = { failed: false };
  static getDerivedStateFromError() {
    return { failed: true };
  }
  componentDidCatch() {
    this.props.onError();
  }
  render() {
    return this.state.failed ? null : this.props.children;
  }
}

export function ZipperStage({
  chapter,
  paused,
}: {
  chapter: Chapter;
  /** Stop rendering while a drawer covers the page. */
  paused: boolean;
}) {
  const { house } = useHouse();
  const still = useReducedMotion() ?? false;
  const supported = useSyncExternalStore(noSubscribe, hasWebGL, () => false);
  const [failed, setFailed] = useState(false);
  const [ready, setReady] = useState(false);
  const [visible, setVisible] = useState(true);
  const [face, setFace] = useState<Face>("front");
  const hostRef = useRef<HTMLDivElement>(null);
  const turn = useRef<TurnState>({ yaw: 0, dragging: false });
  const lastX = useRef(0);

  const use3d = supported && !failed;
  const show3d = use3d && ready;

  // Each chapter starts from its own pose.
  useEffect(() => {
    turn.current.yaw = 0;
  }, [chapter]);

  useEffect(() => {
    const host = hostRef.current;
    if (!host) return;
    const io = new IntersectionObserver(([entry]) =>
      setVisible(entry.isIntersecting),
    );
    io.observe(host);
    return () => io.disconnect();
  }, []);

  const onReady = useCallback(() => setReady(true), []);
  const onError = useCallback(() => setFailed(true), []);

  const turnTo = (next: Face) => {
    if (!show3d) {
      setFace(next);
      return;
    }
    void import("./zipper-scene").then(({ yawForFace }) => {
      turn.current.yaw = yawForFace(chapter, turn.current.yaw, next);
    });
  };

  const endDrag = () => {
    turn.current.dragging = false;
  };

  return (
    <div ref={hostRef} className="relative h-full w-full">
      <div
        role="img"
        aria-label={FACES.find((f) => f.id === face)?.alt}
        className="absolute inset-0 cursor-grab touch-pan-y select-none active:cursor-grabbing"
        onPointerDown={(e) => {
          if (!show3d) return;
          e.currentTarget.setPointerCapture(e.pointerId);
          turn.current.dragging = true;
          lastX.current = e.clientX;
        }}
        onPointerMove={(e) => {
          if (!turn.current.dragging) return;
          turn.current.yaw += (e.clientX - lastX.current) * 0.011;
          lastX.current = e.clientX;
        }}
        onPointerUp={endDrag}
        onPointerCancel={endDrag}
      >
        <div
          aria-hidden="true"
          className="absolute inset-[4%]"
          style={{
            backgroundImage:
              "radial-gradient(closest-side, color-mix(in srgb, var(--brand) 26%, transparent), transparent)",
          }}
        />
        {FACES.map((f) => (
          <Image
            key={f.id}
            src={f.src}
            alt=""
            fill
            priority={f.id === "front"}
            sizes="(max-width: 1024px) 100vw, 50vw"
            draggable={false}
            className="object-contain transition-opacity duration-500"
            style={{ opacity: !show3d && f.id === face ? 1 : 0 }}
          />
        ))}
        {use3d && (
          <div
            aria-hidden="true"
            className="absolute inset-0 transition-opacity duration-700"
            style={{
              opacity: ready ? 1 : 0,
              // Close-ups run past the canvas, so let its edges dissolve.
              maskImage:
                "linear-gradient(90deg, transparent, #000 14%, #000 86%, transparent)",
            }}
          >
            <SceneBoundary onError={onError}>
              <ZipperScene
                active={visible && !paused}
                chapter={chapter}
                turn={turn}
                color={getLogoPalette(house).mid}
                still={still}
                onFace={setFace}
                onReady={onReady}
              />
            </SceneBoundary>
          </div>
        )}
      </div>

      <div className="absolute inset-x-0 bottom-3 z-10 flex flex-col items-center gap-2 lg:bottom-6">
        <div
          role="group"
          aria-label="Turn the zipper"
          className="flex rounded-full border border-white/15 bg-black/70 p-1"
        >
          {FACES.map((f) => (
            <button
              key={f.id}
              type="button"
              aria-pressed={face === f.id}
              onClick={() => turnTo(f.id)}
              className={`min-h-9 w-20 rounded-full font-jakarta text-xs font-semibold transition-colors duration-200 ${
                face === f.id
                  ? "bg-brand text-brand-on"
                  : "text-[#eadbc0] hover:text-fg-brand"
              }`}
            >
              {f.label}
            </button>
          ))}
        </div>
        {show3d && (
          <p className="font-jakarta text-xs text-[#d9c9a3]">Drag to turn</p>
        )}
      </div>
    </div>
  );
}
