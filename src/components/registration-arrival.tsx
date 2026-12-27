"use client";

import { Component, createContext, lazy, Suspense, useCallback, useContext, useEffect, useLayoutEffect, useReducer, useRef, type ReactNode } from "react";
import { usePathname, useRouter } from "next/navigation";
import { useReducedMotion } from "motion/react";
import { ArrowRight, SkipForward } from "lucide-react";
import type { ArrivalParticipant } from "@/lib/common-room/types";
import { forgetSeen, hasSeen, markSeen } from "@/lib/arrival-seen";
import { houseFromValue } from "@/lib/houses";
import { useAuth } from "./auth-provider";
import { useHouse } from "./house-provider";
import { transitionNavigate } from "./PageTransition";
import styles from "./registration-arrival.module.css";

const AcceptanceLetter = lazy(() => import("./acceptance-letter"));
export type ArrivalJourney = { token: number; from: string; participant: ArrivalParticipant; phase: "letter" | "travelling" | "revealing" | "complete"; skipped: boolean; atDestination: boolean };
type Action =
  | { type: "START"; journey: ArrivalJourney }
  | { type: "TRAVEL"; token: number; skip: boolean }
  | { type: "READY"; participant: ArrivalParticipant }
  | { type: "FINISH"; token: number }
  | { type: "SYNC"; pathname: string; userId?: string; loading: boolean }
  | { type: "CANCEL" };

function reducer(state: ArrivalJourney | null, action: Action): ArrivalJourney | null {
  if (action.type === "START") return state && state.phase !== "complete" ? state : action.journey;
  if (!state || action.type === "CANCEL") return null;
  if (action.type === "SYNC") {
    if ((action.userId && action.userId !== state.participant.id) || (!action.loading && !action.userId)) return null;
    if (action.pathname !== state.from && action.pathname !== "/common-room") return null;
    if (state.atDestination && action.pathname !== "/common-room") return null;
    if (action.pathname === "/common-room") return state.phase === "letter" ? null : state.atDestination ? state : { ...state, atDestination: true };
    return state;
  }
  if (action.type === "READY") {
    if (state.phase !== "travelling") return state;
    if (action.participant.id !== state.participant.id || action.participant.house !== state.participant.house) return null;
    return { ...state, participant: action.participant, phase: "revealing" };
  }
  if (action.token !== state.token) return state;
  if (action.type === "FINISH") return state.phase === "revealing" ? { ...state, phase: "complete" } : state;
  if (state.phase === "complete") return state;
  if (state.phase === "revealing") return action.skip ? { ...state, phase: "complete" } : state;
  return { ...state, phase: "travelling", skipped: state.skipped || action.skip };
}

type ArrivalContextValue = { journey: ArrivalJourney | null; active: boolean; begin: (participant: ArrivalParticipant) => void; enterCommonRoom: (fallbackParticipant?: ArrivalParticipant) => Promise<void>; roomReady: (participant: ArrivalParticipant) => void; cancel: () => void };
const ArrivalContext = createContext<ArrivalContextValue>({ journey: null, active: false, begin: () => {}, enterCommonRoom: async () => {}, roomReady: () => {}, cancel: () => {} });
export const useRegistrationArrival = () => useContext(ArrivalContext);

class LetterBoundary extends Component<{ children: ReactNode }, { failed: boolean }> {
  state = { failed: false };
  static getDerivedStateFromError() { return { failed: true }; }
  render() { return this.state.failed ? <div className={styles.loading}><p>The animation could not be loaded.</p><p>Your registration is safe. Use “Skip animation” to enter your room.</p></div> : this.props.children; }
}

/** An in-memory visual handoff, never an authentication or assignment authority. */
export function RegistrationArrivalProvider({ children }: { children: ReactNode }) {
  const [journey, dispatch] = useReducer(reducer, null);
  const pathname = usePathname(), router = useRouter();
  const { user, loading } = useAuth();
  const { house } = useHouse();
  const userId = user?.id;
  const reduced = useReducedMotion() === true;
  const sequence = useRef(0), dialog = useRef<HTMLDialogElement>(null);
  const phase = journey?.phase, token = journey?.token, skipped = journey?.skipped;
  const identityChanged = Boolean(journey && ((user && user.id !== journey.participant.id) || (!loading && !user)));
  const validRoute = !journey || ((pathname === journey.from || pathname === "/common-room") && (!journey.atDestination || pathname === "/common-room") && !(phase === "letter" && pathname === "/common-room"));
  const active = Boolean(journey && phase !== "complete" && !identityChanged && validRoute);
  const begin = useCallback((participant: ArrivalParticipant) => {
    markSeen("letter", participant.id);
    dispatch({ type: "START", journey: { token: ++sequence.current, from: pathname, participant, phase: "letter", skipped: false, atDestination: false } });
    router.prefetch("/common-room");
    // Preload code and the assigned crest, not a second WebGL canvas or another house.
    void import("./common-room/room-assets").then((assets) => assets.preloadRoom(participant.house)).catch(() => {});
  }, [pathname, router]);
  /** Plays the letter on the first visit after signing in; afterwards goes straight to the room. */
  const enterCommonRoom = useCallback(async (fallbackParticipant?: ArrivalParticipant) => {
    if (hasSeen("letter", fallbackParticipant?.id ?? userId)) {
      const assigned = houseFromValue(house);
      if (assigned && assigned !== "default") void import("./common-room/room-assets").then((assets) => assets.preloadRoom(assigned)).catch(() => {});
      transitionNavigate("/common-room");
      return;
    }
    if (fallbackParticipant) {
      begin(fallbackParticipant);
      return;
    }
    try {
      const response = await fetch("/api/common-room/arrival", { cache: "no-store" });
      if (response.ok) {
        const result = (await response.json()) as { status?: string; participant?: ArrivalParticipant };
        if (result?.status === "ready" && result.participant) {
          begin(result.participant);
          return;
        }
      }
    } catch {
      /* fallback below navigates directly */
    }
    router.push("/common-room");
  }, [begin, router, userId, house]);
  const roomReady = useCallback(({ id, displayName, house }: ArrivalParticipant) => dispatch({ type: "READY", participant: { id, displayName, house } }), []);
  const cancel = useCallback(() => dispatch({ type: "CANCEL" }), []);
  const finish = useCallback((token: number) => dispatch({ type: "FINISH", token }), []);
  const travel = (skip: boolean) => { if (journey) dispatch({ type: "TRAVEL", token: journey.token, skip }); };

  // Signed out: the next login gets the letter and the opening loader again.
  useEffect(() => { if (!loading && !userId) forgetSeen(); }, [loading, userId]);
  useEffect(() => { dispatch({ type: "SYNC", pathname, userId: user?.id, loading }); }, [pathname, user?.id, loading]);
  useEffect(() => {
    if (phase !== "travelling") return;
    if (pathname === "/common-room") {
      dispatch({ type: "CANCEL" });
      return;
    }
    window.location.assign("/common-room");
  }, [phase, pathname]);
  useEffect(() => { if (phase === "revealing" && (reduced || skipped) && token !== undefined) finish(token); }, [phase, token, reduced, skipped, finish]);
  useLayoutEffect(() => {
    if (!active) return;
    const element = dialog.current!;
    const overflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    if (!element.open) element.showModal();
    element.querySelector<HTMLButtonElement>("button")?.focus({ preventScroll: true });
    return () => { element.close(); document.body.style.overflow = overflow; };
  }, [active]);
  useEffect(() => { if (phase === "complete") document.getElementById("main-content")?.focus({ preventScroll: true }); }, [phase]);

  return <ArrivalContext.Provider value={{ journey, active, begin, enterCommonRoom, roomReady, cancel }}>
    {children}
    {active && journey && <dialog ref={dialog} className={styles.stage} aria-label="Your acceptance letter" data-testid="registration-arrival" data-house={journey.participant.house} data-phase={phase} data-motion={!reduced} data-lenis-prevent onCancel={(event) => { event.preventDefault(); travel(true); }}>
      <LetterBoundary key={journey.token}><Suspense fallback={<div className={styles.loading}><p>Preparing your acceptance letter…</p></div>}>
        <AcceptanceLetter journey={journey} reduced={reduced} onRevealed={finish} onEnter={() => travel(reduced)} />
      </Suspense></LetterBoundary>
      <header className={styles.controls}><span>THE OWLERY <i /> TECHNIKA ’27</span><button type="button" onClick={() => travel(true)}><SkipForward size={15} /> Skip animation</button></header>
      <footer className={styles.continue}>
        {/* During the letter, its own CTA leads on; the status stays announced for screen readers. */}
        <p role="status" className={phase === "letter" ? styles.srOnly : undefined}>{phase === "letter" ? "Registration confirmed. Read at your own pace." : phase === "travelling" ? "Your registration is safe. Opening your verified Common Room…" : `Welcome home, ${journey.participant.displayName}.`}</p>
        {phase === "letter" ? null : (
          <button
            type="button"
            onClick={() => {
              cancel();
              if (pathname !== "/common-room") window.location.assign("/common-room");
            }}
          >
            Taking too long? Open your room directly <ArrowRight size={15} />
          </button>
        )}
      </footer>
    </dialog>}
  </ArrivalContext.Provider>;
}
