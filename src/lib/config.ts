export const CDN_BASE_URL =
  process.env.NEXT_PUBLIC_CDN_BASE || "/images/frames";

/**
 * Smaller frame set for phones (same file names 0001.webp … 0234.webp, 1280x720,
 * ~25 KB each vs ~150 KB for the 4K set). Regenerate it whenever the main frames change.
 */
export const CDN_BASE_URL_MOBILE =
  process.env.NEXT_PUBLIC_CDN_BASE_MOBILE || "/images/frames-mobile";

export const FRAME_CONFIG = {
  COUNT: 234,
  DPR_LIMIT: 2,
  INITIAL_FRAME_COUNT: 230,
  START_FRAME: 0,
  END_FRAME: 230,

  // ── Performance tuning (used by HogwartsScroll) ───────────────────────────
  /** Max device-pixel-ratio the canvas renders at on phones/tablets. */
  MOBILE_DPR_LIMIT: 1.5,
  /** Hard cap on canvas backing-store pixels (desktop / mobile). */
  MAX_CANVAS_PIXELS: 2_400_000,
  MOBILE_MAX_CANVAS_PIXELS: 700_000,
  /** Use every Nth frame on phones (2 = half the downloads + decodes). 1 = all. */
  MOBILE_FRAME_STEP: 2,
  /** Budget for decoded frames kept in RAM (MB). Frames outside it are evicted. */
  DECODED_MEMORY_MB: 320,
  MOBILE_DECODED_MEMORY_MB: 96,
} as const;

export const ANIMATION_CONFIG = {
  // Legacy values – HogwartsScroll no longer uses them (kept so other imports don't break).
  LERP_FACTOR: 0.19,
  LERP_THRESHOLD: 0.001,
  SPRING: {
    stiffness: 200,
    damping: 30,
    mass: 0.25,
  },

  /**
   * Scroll smoothing on desktop (mouse wheel / trackpad), per second.
   * Higher = snappier, lower = floatier. 0 disables it.
   * Set this to 0 if you already use a smooth-scroll library (Lenis, etc.).
   * Touch devices never smooth – native momentum scrolling is already smooth.
   */
  SMOOTHING_RATE: 0,
} as const;

export const PRELOAD_STRATEGY = "visible" as "eager" | "visible" | "none";

export const OPACITY_TRANSITIONS = {
  title: [0.0, 0.06, 0.22],
  left: [0.22, 0.28, 0.44],
  right: [0.45, 0.51, 0.67],
  cta: [0.85, 0.91, 1.0],
};
