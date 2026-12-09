/**
 * Delegate portal configuration.
 *
 * Going live needs no code change: once the backend is deployed, set
 *   NEXT_PUBLIC_DELEGATE_PORTAL=open
 *   NEXT_PUBLIC_DELEGATE_API_URL=https://your-backend.example
 * and redeploy. Until then every delegate page keeps showing "coming soon".
 *
 * For local testing without a backend, also set NEXT_PUBLIC_DELEGATE_API=mock
 * (ignored in production builds): requests are answered by an in-browser mock.
 */

const trimTrailingSlash = (value: string) => value.replace(/\/+$/, "");

export const delegateConfig = {
  /** Show the real portal instead of the "coming soon" pages. */
  portalOpen: process.env.NEXT_PUBLIC_DELEGATE_PORTAL === "open",

  /** Base URL of the delegate backend (no trailing slash). */
  apiBaseUrl: trimTrailingSlash(process.env.NEXT_PUBLIC_DELEGATE_API_URL || ""),

  /** Development-only in-browser mock backend. */
  useMock:
    process.env.NEXT_PUBLIC_DELEGATE_API === "mock" &&
    process.env.NODE_ENV !== "production",

  /**
   * Display prices in rupees (incl. convenience fee & GST). The backend
   * computes the amount actually charged; these are only shown to visitors.
   * Values carried over from Technika 2K25 — update before opening.
   */
  fees: {
    original: 599,
    standard: 499,
    /** Discounted pass for visitors who already registered for an event. */
    withEvents: 399,
  },

  /** Group room codes: exactly 15 letters/digits. */
  roomIdLength: 15,

  /** How often room members re-check the room while it is open. */
  roomPollMs: 8_000,

  /** Abort any backend request that takes longer than this. */
  requestTimeoutMs: 15_000,

  /**
   * Right after creating/joining a room the backend can briefly report "no
   * room" (eventual consistency). Keep showing the room for this long.
   */
  pendingRoomGraceMs: 12_000,
} as const;

export const ROOM_ID_PATTERN = new RegExp(
  `^[A-Za-z0-9]{${delegateConfig.roomIdLength}}$`,
);

/** Keeps only letters/digits and caps the length of a typed/pasted room code. */
export function sanitizeRoomId(value: string): string {
  return value.replace(/[^A-Za-z0-9]/g, "").slice(0, delegateConfig.roomIdLength);
}

/** True when requests can be served (real backend configured, or mock). */
export function isDelegateBackendConfigured(): boolean {
  return delegateConfig.useMock || Boolean(delegateConfig.apiBaseUrl);
}
