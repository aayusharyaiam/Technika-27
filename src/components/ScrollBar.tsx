"use client";

import {
  AnimatePresence,
  MotionConfig,
  motion,
  useMotionValue,
  useMotionValueEvent,
  useSpring,
  useTransform,
  useVelocity,
} from "motion/react";
import {
  useEffect,
  useRef,
  useState,
  useSyncExternalStore,
  type CSSProperties,
  type PointerEvent as ReactPointerEvent,
} from "react";
// ⚠️ Same imports as navbar.tsx – adjust if your paths differ.
import { useHouse } from "@/components/house-provider";
import { getLogoPalette } from "@/components/dynamic-loading/house-palette";

/** Width of the draggable handle in px. */
const THUMB = 28;
/** The bar tucks away this many px before the very top / bottom. */
const EDGE_PX = 75;
const EASE: [number, number, number, number] = [0.22, 1, 0.36, 1];

const clamp = (n: number, lo = 0, hi = 1) => Math.min(Math.max(n, lo), hi);
const maxScroll = () =>
  document.documentElement.scrollHeight - window.innerHeight;

/** Same breakpoint the navbar uses for desktop (`lg` = 1024px). */
function useIsDesktop() {
  return useSyncExternalStore(
    (onChange) => {
      const mq = window.matchMedia("(min-width: 1024px)");
      mq.addEventListener("change", onChange);
      return () => mq.removeEventListener("change", onChange);
    },
    () => window.matchMedia("(min-width: 1024px)").matches,
    () => false,
  );
}

export function ScrollBar() {
  const { house } = useHouse();
  const accent = getLogoPalette(house).mid;
  const isDesktop = useIsDesktop();

  const [visible, setVisible] = useState(false);
  const [dragging, setDragging] = useState(false);
  const [hovered, setHovered] = useState(false);

  const trackRef = useRef<HTMLDivElement>(null);
  const draggingRef = useRef(false);
  /** true while the page is being driven by the drag spring (drag + settle) */
  const drivingRef = useRef(false);
  /** distance between pointer and handle centre when grabbing the handle */
  const grabRef = useRef(0);
  const updateRef = useRef<() => void>(() => {});

  /** real scroll progress 0‒1 */
  const progress = useMotionValue(0);
  /** what the handle actually shows: a stiff spring so it glides, never jumps */
  const display = useSpring(progress, {
    stiffness: 420,
    damping: 38,
    mass: 0.5,
  });
  /** the page scroll target while dragging: this spring is what gives the
   *  page its speed / acceleration when you yank the handle around */
  const pageTarget = useSpring(0, {
    stiffness: 200,
    damping: 26,
    mass: 0.7,
    restDelta: 0.4,
  });

  const handleLeft = useTransform(
    display,
    (p) => `calc(${p * 100}% - ${p * THUMB}px)`,
  );
  const fillWidth = useTransform(
    display,
    (p) => `calc(${p * 100}% - ${p * THUMB}px + ${THUMB / 2}px)`,
  );

  // the handle stretches with scroll speed, then springs back when you stop
  const velocity = useVelocity(display);
  const stretchRaw = useTransform(
    velocity,
    (v) => 1 + clamp(Math.abs(v) / 2.5) * 0.8,
  );
  const stretch = useSpring(stretchRaw, {
    stiffness: 260,
    damping: 24,
    mass: 0.6,
  });

  // spring → real page scroll
  useMotionValueEvent(pageTarget, "change", (v) => {
    if (!drivingRef.current) return;
    window.scrollTo({ top: clamp(v, 0, maxScroll()), behavior: "instant" });
  });

  // spring settled → hand control back to the native scroll position
  useMotionValueEvent(pageTarget, "animationComplete", () => {
    if (draggingRef.current) return;
    drivingRef.current = false;
    const max = maxScroll();
    if (max > 0) progress.set(clamp(window.scrollY / max));
  });

  /* ------------------ show / hide + progress sync ------------------ */
  useEffect(() => {
    const syncProgress = () => {
      const max = maxScroll();
      if (max > 0 && !draggingRef.current && !drivingRef.current)
        progress.set(clamp(window.scrollY / max));
    };

    const update = () => {
      const max = maxScroll();
      if (max <= 1) {
        setVisible(false);
        return;
      }
      syncProgress();
      // never vanish under your finger while dragging
      if (draggingRef.current) {
        setVisible(true);
        return;
      }
      // visible everywhere except just before the very top / bottom
      const edge = Math.min(EDGE_PX, max * 0.25); // short pages get a smaller margin
      const y = window.scrollY;
      setVisible(y > edge && y < max - edge);
    };
    updateRef.current = update;

    // user takes over (wheel / touch / keys) → stop the drag spring
    const interrupt = () => {
      if (drivingRef.current && !draggingRef.current) {
        pageTarget.stop();
        drivingRef.current = false;
      }
    };

    // layout changes should only re-sync the handle, never reveal the bar
    const ro = new ResizeObserver(syncProgress);
    ro.observe(document.documentElement);

    window.addEventListener("scroll", update, { passive: true });
    window.addEventListener("resize", syncProgress);
    window.addEventListener("wheel", interrupt, { passive: true });
    window.addEventListener("touchstart", interrupt, { passive: true });
    window.addEventListener("keydown", interrupt);
    syncProgress();

    return () => {
      ro.disconnect();
      window.removeEventListener("scroll", update);
      window.removeEventListener("resize", syncProgress);
      window.removeEventListener("wheel", interrupt);
      window.removeEventListener("touchstart", interrupt);
      window.removeEventListener("keydown", interrupt);
    };
  }, [progress, pageTarget]);

  // no accidental text selection while dragging
  useEffect(() => {
    if (!dragging) return;
    const prev = document.body.style.userSelect;
    document.body.style.userSelect = "none";
    return () => {
      document.body.style.userSelect = prev;
    };
  }, [dragging]);

  /* ------------------------------ dragging ------------------------------ */

  const progressFromPointer = (clientX: number) => {
    const rect = trackRef.current?.getBoundingClientRect();
    if (!rect) return 0;
    const usable = Math.max(rect.width - THUMB, 1);
    return clamp((clientX - grabRef.current - rect.left - THUMB / 2) / usable);
  };

  const drive = (p: number) => {
    progress.set(p);
    pageTarget.set(p * maxScroll());
  };

  const onPointerDown = (e: ReactPointerEvent<HTMLDivElement>) => {
    if (e.pointerType === "mouse" && e.button !== 0) return;
    const rect = trackRef.current?.getBoundingClientRect();
    if (!rect) return;

    // grabbing the handle keeps your grip point; clicking the track jumps there
    const usable = Math.max(rect.width - THUMB, 1);
    const handleCenter = rect.left + display.get() * usable + THUMB / 2;
    const onHandle = Math.abs(e.clientX - handleCenter) <= THUMB / 2 + 4;
    grabRef.current = onHandle ? e.clientX - handleCenter : 0;

    e.currentTarget.setPointerCapture(e.pointerId);
    draggingRef.current = true;
    drivingRef.current = true;
    setDragging(true);

    pageTarget.jump(window.scrollY); // spring starts from where the page is
    drive(progressFromPointer(e.clientX));
  };

  const onPointerMove = (e: ReactPointerEvent<HTMLDivElement>) => {
    if (!draggingRef.current) return;
    drive(progressFromPointer(e.clientX));
  };

  const endDrag = (e: ReactPointerEvent<HTMLDivElement>) => {
    if (!draggingRef.current) return;
    draggingRef.current = false;
    setDragging(false);
    if (e.currentTarget.hasPointerCapture(e.pointerId))
      e.currentTarget.releasePointerCapture(e.pointerId);
    // the page keeps gliding to the release point; if it's already there, stop driving
    if (!pageTarget.isAnimating()) drivingRef.current = false;
    updateRef.current();
  };

  /* ------------------------------- render ------------------------------- */

  const engaged = dragging || hovered;

  // laptop: slides in from the bottom-right corner · mobile: rises from the bottom-centre
  const offscreen = {
    opacity: 0,
    x: isDesktop ? 56 : 0,
    y: 44,
    scale: 0.9,
    filter: "blur(8px)",
  };

  return (
    <MotionConfig reducedMotion="user">
      <div
        aria-hidden="true"
        style={{ "--tk-accent": accent } as CSSProperties}
        className="tk-scrollbar pointer-events-none fixed inset-x-0 bottom-0 z-40 flex justify-center px-4 pb-[calc(1rem+env(safe-area-inset-bottom))] lg:justify-end lg:px-8 lg:pb-6"
      >
        <AnimatePresence>
          {visible && (
            <motion.div
              key="tk-scrollbar"
              className="pointer-events-auto h-8 w-[min(64vw,220px)] overflow-hidden rounded-full border border-white/10 bg-[#080808]/65 px-4 shadow-[0_18px_40px_-12px_rgba(0,0,0,0.8)] backdrop-blur-sm lg:w-[220px]"
              style={{
                transformOrigin: isDesktop ? "100% 100%" : "50% 100%",
              }}
              initial={offscreen}
              animate={{
                opacity: 1,
                x: 0,
                y: 0,
                scale: engaged ? 1.05 : 1,
                filter: "blur(0px)",
              }}
              exit={{
                ...offscreen,
                transition: { duration: 0.4, ease: [0.5, 0, 0.75, 0] },
              }}
              transition={{
                type: "spring",
                stiffness: 240,
                damping: 26,
                mass: 0.9,
                opacity: { duration: 0.4, ease: "easeOut" },
                filter: { duration: 0.5, ease: EASE },
              }}
            >
              {/* track: the whole strip is the drag surface */}
              <div
                ref={trackRef}
                onPointerDown={onPointerDown}
                onPointerMove={onPointerMove}
                onPointerUp={endDrag}
                onPointerCancel={endDrag}
                onPointerEnter={() => setHovered(true)}
                onPointerLeave={() => setHovered(false)}
                onDragStart={(e) => e.preventDefault()}
                className={`relative h-full touch-none select-none ${
                  dragging ? "cursor-grabbing" : "cursor-grab"
                }`}
              >
                {/* decorations draw themselves in a beat after the pill lands */}
                <motion.div
                  className="pointer-events-none absolute inset-0"
                  style={{
                    transformOrigin: isDesktop ? "100% 50%" : "50% 50%",
                  }}
                  initial={{ opacity: 0, scaleX: 0.4 }}
                  animate={{ opacity: 1, scaleX: 1 }}
                  transition={{ delay: 0.12, duration: 0.6, ease: EASE }}
                >
                  {/* rail */}
                  <motion.div
                    initial={false}
                    animate={{ scaleY: engaged ? 1.8 : 1 }}
                    transition={{ type: "spring", stiffness: 400, damping: 28 }}
                    className="absolute inset-x-0 top-1/2 h-[2px] -translate-y-1/2 rounded-full bg-white/10"
                  />

                  {/* progress fill */}
                  <motion.div
                    style={{ width: fillWidth }}
                    initial={false}
                    animate={{ scaleY: engaged ? 1.8 : 1 }}
                    transition={{ type: "spring", stiffness: 400, damping: 28 }}
                    className="absolute left-0 top-1/2 h-[2px] -translate-y-1/2 rounded-full bg-gradient-to-r from-transparent to-[var(--tk-accent)]"
                  />

                  {/* handle */}
                  <motion.div
                    style={{ left: handleLeft, width: THUMB }}
                    className="absolute inset-y-0 flex items-center justify-center"
                  >
                    <motion.div
                      style={{ scaleX: stretch }}
                      initial={false}
                      animate={{
                        scaleY: dragging ? 2.4 : hovered ? 1.8 : 1,
                      }}
                      transition={{
                        type: "spring",
                        stiffness: 500,
                        damping: 26,
                      }}
                      className="h-1 w-full rounded-full bg-[var(--tk-accent)] shadow-[0_0_4px_var(--tk-accent)]"
                    />
                  </motion.div>
                </motion.div>
              </div>
            </motion.div>
          )}
        </AnimatePresence>
      </div>
    </MotionConfig>
  );
}
