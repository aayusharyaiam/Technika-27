"use client";

import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  useSyncExternalStore,
  type CSSProperties,
} from "react";
import Link from "next/link";
import { AnimatePresence, MotionConfig, motion, useReducedMotion } from "motion/react";
import {
  ArrowUpRight,
  Bookmark,
  BookmarkCheck,
  CalendarDays,
  CalendarPlus,
  Check,
  ChevronLeft,
  ChevronRight,
  Clock3,
  Cpu,
  Download,
  Flame,
  Gamepad2,
  MapPin,
  Maximize2,
  Music,
  Pause,
  Play,
  ScrollText,
  Search,
  Sparkles,
  Users,
  X,
} from "lucide-react";
import { useHouse } from "@/components/house-provider";
import {
  houseFromValue,
  themeAttributeForHouse,
  type House,
} from "@/lib/houses";
import {
  events,
  type CulturalTrack,
  type EventCategory,
  type EventData,
} from "@/lib/events-data";
import { festival, festivalDays } from "@/lib/festival";
import { getRotatingSponsorHeadlines } from "@/lib/sponsors";
import {
  buildFestivalIcs,
  buildItineraryIcs,
  filterTimelineEvents,
  getLiveEventStatus,
  getScheduleDisplay,
  getTimelineStats,
  getUniqueVenues,
  groupFeedEventsByDay,
  splitOngoingAndFeedEvents,
  type DayFilter,
  type TrackFilter,
} from "@/lib/timeline";
import { INPUT_LIMITS, cleanTyping } from "@/lib/input-safety";
import { EventBriefDialog } from "@/components/events/event-brief-dialog";
import {
  EventRegistration,
  EventRegistrationProvider,
} from "@/components/events/event-registration";
import styles from "./timeline-experience.module.css";

const ITINERARY_STORAGE_KEY = "technika27-timeline-itinerary";
const PINNED_ONGOING_STORAGE_KEY = "technika27-timeline-ongoing-pins";
const VALID_SLUGS = new Set(events.map((ev) => ev.slug));
const EASE = [0.16, 1, 0.3, 1] as const;

type ScrollSpeed = "slow" | "medium" | "fast";
const SPEED_PX_PER_SEC: Record<ScrollSpeed, number> = {
  slow: 26,
  medium: 44,
  fast: 70,
};

const CATEGORY_ICON: Record<EventCategory, typeof Cpu> = {
  Technical: Cpu,
  Cultural: Music,
  Fun: Gamepad2,
};

const TRACK_TABS: { id: TrackFilter; label: string }[] = [
  { id: "All", label: "All Tracks" },
  { id: "Technical", label: "I · Technical" },
  { id: "Cultural", label: "II · Cultural" },
  { id: "Fun", label: "III · Arena" },
];

const CULTURAL_DISCIPLINES: ("All" | CulturalTrack)[] = [
  "All",
  "Dance",
  "Music",
  "Drama",
  "Literary",
  "Fashion",
];

const HALL_CANDLES = [
  { x: "5%", y: "14%", s: 1.05, dur: "7.2s", flicker: "2.4s", delay: "-1.1s", mobile: false },
  { x: "11%", y: "34%", s: 0.78, dur: "8.4s", flicker: "2.9s", delay: "-3.4s", mobile: false },
  { x: "94%", y: "16%", s: 1.1, dur: "6.8s", flicker: "2.1s", delay: "-0.7s", mobile: false },
  { x: "89%", y: "42%", s: 0.82, dur: "7.9s", flicker: "2.7s", delay: "-2.3s", mobile: false },
  { x: "7%", y: "74%", s: 0.85, dur: "8.1s", flicker: "2.5s", delay: "-4.2s", mobile: false },
  { x: "93%", y: "78%", s: 0.9, dur: "7.4s", flicker: "2.6s", delay: "-1.9s", mobile: false },
  { x: "50%", y: "8%", s: 0.72, dur: "9.0s", flicker: "3.1s", delay: "-2.8s", mobile: true },
] as const;

const HALL_MOTES = [
  { x: "14%", y: "22%", size: 3, dur: "5.8s", delay: "-1s" },
  { x: "28%", y: "64%", size: 2.5, dur: "7.1s", delay: "-2.5s" },
  { x: "42%", y: "15%", size: 2, dur: "6.2s", delay: "-0.6s" },
  { x: "66%", y: "28%", size: 3, dur: "6.7s", delay: "-3.2s" },
  { x: "79%", y: "72%", size: 2.5, dur: "5.5s", delay: "-1.8s" },
  { x: "87%", y: "34%", size: 2, dur: "7.4s", delay: "-4.1s" },
  { x: "20%", y: "82%", size: 3, dur: "6.4s", delay: "-2.1s" },
  { x: "56%", y: "86%", size: 2.5, dur: "6.9s", delay: "-0.9s" },
] as const;

const EMPTY_SLUGS: string[] = [];

function createSlugStorageStore(storageKey: string) {
  const listeners = new Set<() => void>();
  let cachedRaw: string | null | undefined;
  let cachedValue: string[] = [];

  const read = (): string[] => {
    if (typeof window === "undefined") return cachedValue;
    try {
      const raw = window.localStorage.getItem(storageKey);
      if (raw === cachedRaw) return cachedValue;
      cachedRaw = raw;
      if (!raw) {
        cachedValue = [];
        return cachedValue;
      }
      const parsed: unknown = JSON.parse(raw);
      cachedValue = Array.isArray(parsed)
        ? parsed.filter((slug): slug is string => typeof slug === "string" && VALID_SLUGS.has(slug))
        : [];
      return cachedValue;
    } catch {
      return cachedValue;
    }
  };

  const write = (next: string[]) => {
    cachedValue = next;
    try {
      const serialized = JSON.stringify(next);
      cachedRaw = serialized;
      window.localStorage.setItem(storageKey, serialized);
    } catch {
      /* private browsing */
    }
    listeners.forEach((listener) => listener());
  };

  const subscribe = (listener: () => void) => {
    listeners.add(listener);
    const onStorage = (e: StorageEvent) => {
      if (e.key === storageKey) {
        cachedRaw = undefined;
        listener();
      }
    };
    window.addEventListener("storage", onStorage);
    return () => {
      listeners.delete(listener);
      window.removeEventListener("storage", onStorage);
    };
  };

  return { read, write, subscribe };
}

const itineraryStore = createSlugStorageStore(ITINERARY_STORAGE_KEY);
const ongoingPinStore = createSlugStorageStore(PINNED_ONGOING_STORAGE_KEY);

function useSlugStore(store: ReturnType<typeof createSlugStorageStore>) {
  const slugs = useSyncExternalStore(
    store.subscribe,
    store.read,
    () => EMPTY_SLUGS,
  );
  const slugSet = useMemo(() => new Set(slugs), [slugs]);

  const toggle = useCallback(
    (slug: string) => {
      const current = store.read();
      const exists = current.includes(slug);
      const next = exists ? current.filter((item) => item !== slug) : [...current, slug];
      store.write(next);
      return !exists;
    },
    [store],
  );

  const clearAll = useCallback(() => {
    store.write([]);
  }, [store]);

  return { slugs, slugSet, toggle, clearAll };
}

function getTimeRemaining(nowMs: number) {
  const seconds = Math.max(
    0,
    Math.floor((new Date(festival.start).getTime() - nowMs) / 1000),
  );
  return [
    Math.floor(seconds / 86400),
    Math.floor(seconds / 3600) % 24,
    Math.floor(seconds / 60) % 60,
    seconds % 60,
  ];
}

function formatIstClock(nowMs: number): string {
  return new Intl.DateTimeFormat("en-IN", {
    timeZone: "Asia/Kolkata",
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
    hour12: true,
  }).format(new Date(nowMs));
}

function triggerIcsDownload(filename: string, contents: string) {
  const url = URL.createObjectURL(
    new Blob([contents], { type: "text/calendar;charset=utf-8" }),
  );
  const anchor = document.createElement("a");
  anchor.href = url;
  anchor.download = filename;
  anchor.click();
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}

function requestBoardFullscreen() {
  try {
    const el = document.documentElement;
    if (!document.fullscreenElement && el.requestFullscreen) {
      void el.requestFullscreen().catch(() => {});
    }
  } catch {
    /* fullscreen API optional in embedded/headless contexts */
  }
}

function exitBoardFullscreen() {
  if (document.fullscreenElement && document.exitFullscreen) {
    void document.exitFullscreen().catch(() => {});
  }
}

function GreatHallBackdrop() {
  return (
    <div className={styles.backdrop} aria-hidden="true">
      {/* Gothic arched windows */}
      <svg className={styles.arches} viewBox="0 0 1200 720" preserveAspectRatio="xMidYMin slice" fill="none">
        {[170, 600, 1030].map((cx) => (
          <path
            key={cx}
            d={`M${cx - 110} 720 V290 Q${cx - 110} 135 ${cx} 72 Q${cx + 110} 135 ${cx + 110} 290 V720`}
            stroke="rgba(226, 189, 98, 0.08)"
            strokeWidth="1.2"
          />
        ))}
      </svg>

      {/* Celestial astrolabe rings */}
      <svg className={styles.astrolabe} viewBox="0 0 600 600" fill="none">
        <circle cx="300" cy="300" r="260" stroke="currentColor" strokeWidth="1" strokeDasharray="4 8" />
        <circle cx="300" cy="300" r="205" stroke="currentColor" strokeWidth="1" />
        <circle cx="300" cy="300" r="145" stroke="currentColor" strokeWidth="0.8" strokeDasharray="2 6" />
        <line x1="40" y1="300" x2="560" y2="300" stroke="currentColor" strokeWidth="0.7" />
        <line x1="300" y1="40" x2="300" y2="560" stroke="currentColor" strokeWidth="0.7" />
      </svg>

      {/* Floating Hogwarts candles */}
      {HALL_CANDLES.map((c, idx) => (
        <div
          key={idx}
          className={`${styles.candle} ${c.mobile ? "" : styles.candleHideMobile}`}
          style={
            {
              "--x": c.x,
              "--y": c.y,
              "--s": c.s,
              "--dur": c.dur,
              "--flicker": c.flicker,
              "--delay": c.delay,
            } as CSSProperties
          }
        >
          <span className={styles.candleHalo} />
          <svg viewBox="0 0 24 80" className={styles.candleSvg} fill="none">
            <rect x="7" y="18" width="10" height="54" rx="2" fill="#e8dec6" opacity="0.78" />
            <rect x="7" y="18" width="3.5" height="54" rx="1.5" fill="#9a8d73" opacity="0.45" />
            <path
              className={styles.candleFlame}
              d="M12 2 C15 8, 16.5 13, 12 17 C7.5 13, 9 8, 12 2 Z"
              fill="#ffd678"
            />
          </svg>
        </div>
      ))}

      {/* Rising golden motes */}
      <div className={styles.motesLayer}>
        {HALL_MOTES.map((m, idx) => (
          <span
            key={idx}
            className={styles.mote}
            style={
              {
                left: m.x,
                top: m.y,
                width: m.size,
                height: m.size,
                "--dur": m.dur,
                "--delay": m.delay,
              } as CSSProperties
            }
          />
        ))}
      </div>

      <div className={styles.vignette} />
    </div>
  );
}

export function TimelineExperience() {
  const { house: contextHouse } = useHouse();
  const activeHouse: House = houseFromValue(contextHouse) || "default";
  const reduced = useReducedMotion() === true;

  const stats = useMemo(() => getTimelineStats(events), []);
  const venues = useMemo(() => getUniqueVenues(events), []);
  const sponsorHeadlines = useMemo(() => getRotatingSponsorHeadlines(), []);

  const [selectedDay, setSelectedDay] = useState<DayFilter>("all");
  const [category, setCategory] = useState<TrackFilter>("All");
  const [culturalTrack, setCulturalTrack] = useState<"All" | CulturalTrack>("All");
  const [venue, setVenue] = useState<string>("All");
  const [showAllVenues, setShowAllVenues] = useState(false);
  const [query, setQuery] = useState("");
  const [savedOnly, setSavedOnly] = useState(false);
  const [selectedEvent, setSelectedEvent] = useState<EventData | null>(null);
  const [festivalSaved, setFestivalSaved] = useState(false);
  const [announcement, setAnnouncement] = useState("");
  const [nowMs, setNowMs] = useState<number | null>(null);

  // Sponsor headline rotation state
  const [sponsorIdx, setSponsorIdx] = useState(0);
  const [sponsorPaused, setSponsorPaused] = useState(false);

  // Auto-scroll + Smart Board Fullscreen presentation state
  const [smartBoard, setSmartBoard] = useState(false);
  const [autoScroll, setAutoScroll] = useState(false);
  const [speed, setSpeed] = useState<ScrollSpeed>("medium");
  const [feedPausedByPointer, setFeedPausedByPointer] = useState(false);

  const briefTrigger = useRef<HTMLElement | null>(null);
  const feedViewportRef = useRef<HTMLDivElement | null>(null);
  const exactScrollTopRef = useRef(0);
  const endPauseUntilRef = useRef(0);

  const {
    slugs: savedSlugs,
    slugSet: savedSlugSet,
    toggle: toggleItinerarySlug,
    clearAll: clearItinerary,
  } = useSlugStore(itineraryStore);

  const {
    slugs: pinnedOngoingSlugs,
    slugSet: pinnedOngoingSet,
    toggle: togglePinnedOngoingSlug,
    clearAll: clearPinnedOngoing,
  } = useSlugStore(ongoingPinStore);

  // 1s live clock + countdown tick (SSR safe)
  useEffect(() => {
    const tick = () => setNowMs(Date.now());
    const first = window.setTimeout(tick, 0);
    const timer = window.setInterval(tick, 1000);
    return () => {
      window.clearTimeout(first);
      window.clearInterval(timer);
    };
  }, []);

  // Rotate sponsor headline every 4.5s unless paused or reduced motion
  useEffect(() => {
    if (reduced || sponsorPaused || sponsorHeadlines.length <= 1) return;
    const timer = window.setInterval(() => {
      setSponsorIdx((idx) => (idx + 1) % sponsorHeadlines.length);
    }, 4500);
    return () => window.clearInterval(timer);
  }, [reduced, sponsorPaused, sponsorHeadlines.length]);

  // Sync html[data-smartboard="true"] so navbar/footer/scrollbar hide cleanly
  useEffect(() => {
    if (!smartBoard) {
      delete document.documentElement.dataset.smartboard;
      return;
    }
    document.documentElement.dataset.smartboard = "true";
    return () => {
      delete document.documentElement.dataset.smartboard;
    };
  }, [smartBoard]);

  const applySmartBoard = (next: boolean) => {
    setSmartBoard(next);
    if (next) {
      if (!reduced) setAutoScroll(true);
      setFeedPausedByPointer(false);
      requestBoardFullscreen();
    } else {
      setAutoScroll(false);
      exitBoardFullscreen();
    }
  };

  // Keep state synchronized when browser fullscreen exits via native Escape
  useEffect(() => {
    const onFsChange = () => {
      if (!document.fullscreenElement && smartBoard) {
        setSmartBoard(false);
        setAutoScroll(false);
      }
    };
    document.addEventListener("fullscreenchange", onFsChange);
    return () => document.removeEventListener("fullscreenchange", onFsChange);
  }, [smartBoard]);

  // Global keyboard shortcuts: F toggles Smart Board, Escape exits Smart Board
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      const isEditable =
        target?.tagName === "INPUT" ||
        target?.tagName === "TEXTAREA" ||
        target?.isContentEditable;

      if (e.key === "Escape" && smartBoard && !selectedEvent) {
        e.preventDefault();
        setSmartBoard(false);
        setAutoScroll(false);
        exitBoardFullscreen();
        return;
      }

      if (
        !isEditable &&
        !selectedEvent &&
        (e.key === "f" || e.key === "F") &&
        !e.metaKey &&
        !e.ctrlKey &&
        !e.altKey
      ) {
        e.preventDefault();
        if (smartBoard) {
          setSmartBoard(false);
          setAutoScroll(false);
          exitBoardFullscreen();
        } else {
          setSmartBoard(true);
          if (!reduced) setAutoScroll(true);
          setFeedPausedByPointer(false);
          requestBoardFullscreen();
        }
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [smartBoard, selectedEvent, reduced]);

  // Smooth 60fps auto-scroll loop with sub-pixel accumulator & loop-back at bottom
  useEffect(() => {
    if (!autoScroll || feedPausedByPointer) return;
    const el = feedViewportRef.current;
    if (!el) return;

    exactScrollTopRef.current = el.scrollTop;
    let raf = 0;
    let last = performance.now();

    const step = (now: number) => {
      const dt = Math.min(64, Math.max(0, now - last));
      last = now;

      const maxScrollTop = el.scrollHeight - el.clientHeight;
      if (maxScrollTop > 4) {
        // Sync if user manually dragged scrollbar / wheel
        if (Math.abs(el.scrollTop - exactScrollTopRef.current) > 4) {
          exactScrollTopRef.current = el.scrollTop;
        }

        if (now < endPauseUntilRef.current) {
          raf = requestAnimationFrame(step);
          return;
        }

        const nextTop = exactScrollTopRef.current + SPEED_PX_PER_SEC[speed] * (dt / 1000);
        if (nextTop >= maxScrollTop - 1) {
          exactScrollTopRef.current = 0;
          el.scrollTop = 0;
          endPauseUntilRef.current = now + 2000;
        } else {
          exactScrollTopRef.current = nextTop;
          el.scrollTop = nextTop;
        }
      }
      raf = requestAnimationFrame(step);
    };

    raf = requestAnimationFrame(step);
    return () => cancelAnimationFrame(raf);
  }, [autoScroll, feedPausedByPointer, speed]);

  // Filter events (in Smart Board mode show all programme unless manually narrowed before presenting)
  const filteredEvents = useMemo(() => {
    const base = smartBoard
      ? filterTimelineEvents(events, {
          day: "all",
          category: "All",
          venue: "All",
          query: "",
          savedOnly: false,
          savedSlugs: savedSlugSet,
        })
      : filterTimelineEvents(events, {
          day: selectedDay,
          category,
          venue,
          query,
          savedOnly,
          savedSlugs: savedSlugSet,
        }).filter((ev) =>
          category === "Cultural" && culturalTrack !== "All"
            ? ev.subCategory === culturalTrack
            : true,
        );
    return base;
  }, [
    smartBoard,
    selectedDay,
    category,
    culturalTrack,
    venue,
    query,
    savedOnly,
    savedSlugSet,
  ]);

  // Separate Pinned Ongoing Events vs Auto-Scrolling Non-Ongoing Events
  const clockMs = nowMs ?? 0;
  const { ongoing: ongoingEvents, feed: nonOngoingEvents } = useMemo(
    () => splitOngoingAndFeedEvents(filteredEvents, pinnedOngoingSet, clockMs),
    [filteredEvents, pinnedOngoingSet, clockMs],
  );

  // Group non-ongoing events for Sticky Day / Chronicle Headers
  const feedGroups = useMemo(
    () => groupFeedEventsByDay(nonOngoingEvents),
    [nonOngoingEvents],
  );

  const savedEvents = useMemo(
    () => events.filter((ev) => savedSlugSet.has(ev.slug)),
    [savedSlugSet],
  );

  const displayedVenues = showAllVenues ? venues : venues.slice(0, 6);
  const hasActiveFilters =
    selectedDay !== "all" ||
    category !== "All" ||
    culturalTrack !== "All" ||
    venue !== "All" ||
    savedOnly ||
    query.trim() !== "";

  const clearFilters = () => {
    setSelectedDay("all");
    setCategory("All");
    setCulturalTrack("All");
    setVenue("All");
    setSavedOnly(false);
    setQuery("");
  };

  const handleTogglePinItinerary = (ev: EventData) => {
    const added = toggleItinerarySlug(ev.slug);
    setAnnouncement(
      added
        ? `${ev.name} saved to your festival itinerary.`
        : `${ev.name} removed from your festival itinerary.`,
    );
  };

  const handleTogglePinOngoing = (ev: EventData) => {
    const pinned = togglePinnedOngoingSlug(ev.slug);
    setAnnouncement(
      pinned
        ? `${ev.name} pinned to Ongoing Events spotlight.`
        : `${ev.name} returned to the regular timeline feed.`,
    );
  };

  const handleSaveFestivalDates = () => {
    triggerIcsDownload("technika-27-save-the-date.ics", buildFestivalIcs());
    setFestivalSaved(true);
    setAnnouncement("Technika '27 festival dates downloaded as a calendar file.");
  };

  const handleExportItinerary = () => {
    if (savedEvents.length === 0) return;
    triggerIcsDownload("technika-27-my-itinerary.ics", buildItineraryIcs(savedEvents));
    setAnnouncement(
      `Exported ${savedEvents.length} saved ${savedEvents.length === 1 ? "trial" : "trials"} to calendar.`,
    );
  };

  const openBrief = useCallback((ev: EventData) => {
    briefTrigger.current = document.activeElement as HTMLElement | null;
    setSelectedEvent(ev);
  }, []);

  const closeBrief = useCallback(() => {
    setSelectedEvent(null);
    briefTrigger.current?.focus();
  }, []);

  const activeDayMeta =
    typeof selectedDay === "number"
      ? festivalDays.find((d) => d.day === selectedDay)
      : undefined;

  const currentSponsor = sponsorHeadlines[sponsorIdx % sponsorHeadlines.length];
  const remaining = nowMs ? getTimeRemaining(nowMs) : null;
  const cycleSpeed = () =>
    setSpeed((s) => (s === "slow" ? "medium" : s === "medium" ? "fast" : "slow"));

  return (
    <MotionConfig reducedMotion="user">
      <div
        className={`${styles.page} ${smartBoard ? styles.pageSmartBoard : ""}`}
        data-theme={themeAttributeForHouse(activeHouse)}
        data-house={activeHouse}
      >
        <GreatHallBackdrop />

        <main className={smartBoard ? styles.mainSmartBoard : styles.main}>
          {smartBoard ? (
            /* ─── Full Screen Single-Strip News & Sponsor Broadcast Ticker (Zero Buttons) ─── */
            <header
              className={styles.boardBar}
              onDoubleClick={() => applySmartBoard(false)}
              title="Press Esc or F to exit full screen"
            >
              <div className={styles.boardBrand}>
                <h1 className={styles.boardTitle}>Technika &rsquo;27</h1>
              </div>

              <div
                className={styles.boardSponsorInline}
                aria-label="Sponsor and partner spotlight"
              >
                <AnimatePresence mode="wait" initial={false}>
                  <motion.div
                    key={currentSponsor.id}
                    className={styles.boardSponsorSlide}
                    initial={reduced ? false : { opacity: 0, y: 6 }}
                    animate={{ opacity: 1, y: 0 }}
                    exit={reduced ? undefined : { opacity: 0, y: -6 }}
                    transition={{ duration: 0.28, ease: EASE }}
                  >
                    <span className={styles.sponsorKicker}>
                      <Sparkles size={12} aria-hidden="true" />
                      {currentSponsor.kicker}
                    </span>
                    <span className={styles.boardSponsorHeadline}>
                      {currentSponsor.headline}
                    </span>
                  </motion.div>
                </AnimatePresence>
              </div>

              <div className={styles.boardReadout} aria-label="Live Indian Standard Time">
                <span className={styles.boardTime}>
                  {nowMs ? `${formatIstClock(nowMs)} IST` : "IST —"}
                </span>
              </div>
            </header>
          ) : (
            /* ─── Standard Editorial Masthead ─── */
            <section className={styles.hero} aria-labelledby="timeline-heading">
              <motion.div
                className={styles.heroText}
                initial={reduced ? false : { opacity: 0, y: 14 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: 0.65, ease: EASE }}
              >
                <h1 id="timeline-heading" className={`font-harryp ${styles.title}`}>
                  Festival Timeline
                </h1>

                <p className={styles.lede}>
                  The Great Hall chronicle for Technika &rsquo;27 at BIT Patna. Track live
                  trials pinned on stage, auto-scroll the day-by-day programme on a Smart
                  Board, or assemble your personal Triwizard itinerary across all{" "}
                  {stats.total} competitions.
                </p>

                <div className={styles.heroFacts}>
                  <span className={styles.heroFact}>
                    <CalendarDays size={16} aria-hidden="true" />
                    {festival.dateLabel}
                  </span>
                  <span className={styles.heroFact}>
                    <MapPin size={16} aria-hidden="true" />
                    {festival.location}
                  </span>
                </div>

                <div className={styles.heroActions}>
                  <button
                    type="button"
                    onClick={() => applySmartBoard(true)}
                    className={styles.primaryBtn}
                  >
                    <Maximize2 size={15} aria-hidden="true" />
                    Full screen
                  </button>

                  <button
                    type="button"
                    className={styles.secondaryBtn}
                    onClick={handleSaveFestivalDates}
                  >
                    {festivalSaved ? (
                      <Check size={15} aria-hidden="true" />
                    ) : (
                      <CalendarPlus size={15} aria-hidden="true" />
                    )}
                    {festivalSaved ? "Dates saved (.ics)" : "Save dates (.ics)"}
                  </button>

                  <Link href="/events" className={styles.secondaryBtn}>
                    Event registry <ArrowUpRight size={15} aria-hidden="true" />
                  </Link>
                </div>
              </motion.div>

              <motion.aside
                className={styles.hourglass}
                aria-label="Festival hourglass countdown and live clock"
                initial={reduced ? false : { opacity: 0, y: 18 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: 0.7, delay: 0.1, ease: EASE }}
              >
                <div className={styles.hourglassHead}>
                  <h2 className={styles.hourglassTitle}>Great Hall Hourglass</h2>
                  <span className={styles.liveClock}>
                    <Clock3 size={14} aria-hidden="true" />
                    {nowMs ? `${formatIstClock(nowMs)} IST` : "IST —"}
                  </span>
                </div>

                <div className={styles.countdownGrid} aria-label="Time until opening ceremony">
                  {["Days", "Hours", "Minutes", "Seconds"].map((label, i) => (
                    <div key={label} className={styles.countdownUnit}>
                      <span className={styles.countdownValue}>
                        {remaining ? String(remaining[i]).padStart(2, "0") : "—"}
                      </span>
                      <span className={styles.countdownLabel}>{label}</span>
                    </div>
                  ))}
                </div>

                <dl className={styles.relicStats}>
                  <div>
                    <dt>Days</dt>
                    <dd>{festivalDays.length}</dd>
                  </div>
                  <div>
                    <dt>Trials</dt>
                    <dd>{stats.total}</dd>
                  </div>
                  <div>
                    <dt>Venues</dt>
                    <dd>{stats.venueCount}</dd>
                  </div>
                </dl>
              </motion.aside>
            </section>
          )}

          {/* ─── Rotating Sponsor Headline (Standard Mode Only — inline inside ticker in Full Screen) ─── */}
          {!smartBoard && (
            <section
              className={styles.sponsorBar}
              aria-label="Sponsor and partner spotlight"
              onMouseEnter={() => setSponsorPaused(true)}
              onMouseLeave={() => setSponsorPaused(false)}
              onFocus={() => setSponsorPaused(true)}
              onBlur={() => setSponsorPaused(false)}
            >
              <div className={styles.sponsorContent}>
                <AnimatePresence mode="wait" initial={false}>
                  <motion.div
                    key={currentSponsor.id}
                    className={styles.sponsorSlide}
                    initial={reduced ? false : { opacity: 0, y: 8 }}
                    animate={{ opacity: 1, y: 0 }}
                    exit={reduced ? undefined : { opacity: 0, y: -8 }}
                    transition={{ duration: 0.32, ease: EASE }}
                  >
                    <span className={styles.sponsorKicker}>
                      <Sparkles size={13} aria-hidden="true" />
                      {currentSponsor.kicker}
                    </span>
                    <h2 className={styles.sponsorHeadline}>{currentSponsor.headline}</h2>
                    <span className={styles.sponsorDetail}>{currentSponsor.detail}</span>
                  </motion.div>
                </AnimatePresence>
              </div>

              <div className={styles.sponsorNav}>
                {currentSponsor.href && (
                  <Link href={currentSponsor.href} className={styles.sponsorLink}>
                    {currentSponsor.ctaLabel ?? "Details"} <ArrowUpRight size={13} />
                  </Link>
                )}
                <button
                  type="button"
                  className={styles.iconBtn}
                  aria-label="Previous sponsor headline"
                  onClick={() =>
                    setSponsorIdx(
                      (idx) => (idx - 1 + sponsorHeadlines.length) % sponsorHeadlines.length,
                    )
                  }
                >
                  <ChevronLeft size={16} />
                </button>
                <button
                  type="button"
                  className={styles.iconBtn}
                  aria-label="Next sponsor headline"
                  onClick={() =>
                    setSponsorIdx((idx) => (idx + 1) % sponsorHeadlines.length)
                  }
                >
                  <ChevronRight size={16} />
                </button>
              </div>
            </section>
          )}

          {/* ─── ONGOING EVENTS (PINNED — standard view when 1+ ongoing; removed in Full screen for max feed visibility) ─── */}
          {!smartBoard && ongoingEvents.length > 0 && (
            <section className={styles.ongoingSection} aria-labelledby="ongoing-heading">
              <div className={styles.ongoingHeader}>
                <div className={styles.ongoingTitleWrap}>
                  <span className={styles.liveBeacon} aria-hidden="true" />
                  <h2 id="ongoing-heading" className={styles.ongoingTitle}>
                    Ongoing Events · Pinned ({ongoingEvents.length})
                  </h2>
                </div>

                {pinnedOngoingSlugs.length > 0 && (
                  <button
                    type="button"
                    onClick={() => {
                      clearPinnedOngoing();
                      setAnnouncement("Cleared manually pinned ongoing events.");
                    }}
                    className={styles.resetLink}
                  >
                    Clear stage pins
                  </button>
                )}
              </div>

              <div className={styles.ongoingGrid}>
                {ongoingEvents.map((ev) => {
                  const live = getLiveEventStatus(ev, clockMs);
                  const schedule = getScheduleDisplay(ev);
                  const isManualPin = pinnedOngoingSet.has(ev.slug);
                  return (
                    <article key={ev.slug} className={styles.ongoingCard}>
                      <div className={styles.ongoingCardBody}>
                        <div className={styles.ongoingCardTop}>
                          <span className={styles.livePill}>
                            <Flame size={12} aria-hidden="true" />
                            {live.state === "ongoing" ? "Live Now" : "Live on Stage"}
                          </span>
                          <span className={styles.ongoingTimeBadge}>
                            <Clock3 size={12} aria-hidden="true" />
                            {live.state === "ongoing"
                              ? live.badgeText
                              : schedule.clockLabel}
                          </span>
                          <span className={styles.entryPill}>{ev.entryMode}</span>
                        </div>
                        <h3 className={styles.ongoingName}>{ev.name}</h3>
                        <div className={styles.ongoingMeta}>
                          <span>
                            <MapPin size={14} aria-hidden="true" />
                            {ev.venue}
                          </span>
                          <span>
                            <Users size={14} aria-hidden="true" />
                            {ev.teamSizeHint}
                          </span>
                        </div>
                      </div>

                      <div className={styles.ongoingActions}>
                        <button
                          type="button"
                          onClick={() => openBrief(ev)}
                          className={styles.actionBtn}
                        >
                          <ScrollText size={14} aria-hidden="true" />
                          Brief
                        </button>
                        {isManualPin && (
                          <button
                            type="button"
                            onClick={() => handleTogglePinOngoing(ev)}
                            className={`${styles.actionBtn} ${styles.actionBtnLive}`}
                          >
                            <X size={14} aria-hidden="true" />
                            Unpin live
                          </button>
                        )}
                      </div>
                    </article>
                  );
                })}
              </div>
            </section>
          )}

          <div className={smartBoard ? styles.boardProvider : styles.noticeWrap}>
            <EventRegistrationProvider loginNext="/timeline">
              {/* ─── Interactive Filter Controls (Normal Mode Only) ─── */}
              {!smartBoard && (
                <div className={styles.controlsDeck}>
                  <section className={styles.controls} aria-label="Timeline filters and itinerary">
                  <div className={styles.controlsTop}>
                    <div className={styles.searchWrap}>
                      <label htmlFor="timeline-search" className={styles.srOnly}>
                        Search trials, venues, or disciplines
                      </label>
                      <Search size={17} className={styles.searchIcon} aria-hidden="true" />
                      <input
                        id="timeline-search"
                        type="search"
                        value={query}
                        onChange={(e) =>
                          setQuery(cleanTyping(e.target.value, INPUT_LIMITS.search))
                        }
                        maxLength={INPUT_LIMITS.search}
                        placeholder="Search trial, venue, or discipline"
                        className={styles.searchInput}
                      />
                      {query.length > 0 && (
                        <button
                          type="button"
                          className={styles.clearSearchBtn}
                          aria-label="Clear search query"
                          onClick={() => setQuery("")}
                        >
                          <X size={15} aria-hidden="true" />
                        </button>
                      )}
                    </div>

                    <div className={styles.toolbarGroup}>
                      <button
                        type="button"
                        aria-pressed={savedOnly}
                        onClick={() => setSavedOnly((prev) => !prev)}
                        className={`${styles.pillBtn} ${savedOnly ? styles.pillBtnActive : ""}`}
                      >
                        <Bookmark size={14} aria-hidden="true" />
                        My Itinerary
                        <span className={styles.pillCount}>{savedSlugs.length}</span>
                      </button>

                      <button
                        type="button"
                        onClick={handleExportItinerary}
                        disabled={savedEvents.length === 0}
                        className={styles.pillBtn}
                      >
                        <Download size={14} aria-hidden="true" />
                        Export (.ics)
                      </button>

                      {savedSlugs.length > 0 && (
                        <button
                          type="button"
                          onClick={() => {
                            clearItinerary();
                            setSavedOnly(false);
                            setAnnouncement("Cleared your saved itinerary.");
                          }}
                          className={styles.resetLink}
                        >
                          Clear saved
                        </button>
                      )}
                    </div>
                  </div>

                  {/* Day Filter Pills */}
                  <div className={styles.filterRow} role="group" aria-label="Filter by festival day">
                    <span className={styles.chipLabel}>Day</span>
                    <button
                      type="button"
                      aria-pressed={selectedDay === "all"}
                      onClick={() => setSelectedDay("all")}
                      className={`${styles.chipBtn} ${selectedDay === "all" ? styles.chipBtnActive : ""}`}
                    >
                      All Programme ({stats.total})
                    </button>
                    {festivalDays.map((dayItem) => {
                      const count = stats.dayCounts[dayItem.day];
                      const active = selectedDay === dayItem.day;
                      return (
                        <button
                          key={dayItem.day}
                          type="button"
                          aria-pressed={active}
                          onClick={() => setSelectedDay(dayItem.day)}
                          className={`${styles.chipBtn} ${active ? styles.chipBtnActive : ""}`}
                        >
                          Day {dayItem.numeral} · {dayItem.shortDate} (
                          {count > 0 ? count : "TBA"})
                        </button>
                      );
                    })}
                  </div>

                  {/* Track Tabs */}
                  <div className={styles.filterRow} role="group" aria-label="Filter by track">
                    {TRACK_TABS.map((tab) => {
                      const active = category === tab.id;
                      const count =
                        tab.id === "All" ? stats.total : stats.byCategory[tab.id];
                      return (
                        <button
                          key={tab.id}
                          type="button"
                          aria-pressed={active}
                          onClick={() => {
                            setCategory(tab.id);
                            if (tab.id !== "Cultural") setCulturalTrack("All");
                          }}
                          className={`${styles.trackTab} ${active ? styles.trackTabActive : ""}`}
                        >
                          {tab.label}
                          <span className={styles.pillCount}>{count}</span>
                        </button>
                      );
                    })}
                  </div>

                  {category === "Cultural" && (
                    <div
                      className={styles.filterRow}
                      role="group"
                      aria-label="Filter by cultural discipline"
                    >
                      <span className={styles.chipLabel}>Discipline</span>
                      {CULTURAL_DISCIPLINES.map((track) => {
                        const active = culturalTrack === track;
                        return (
                          <button
                            key={track}
                            type="button"
                            aria-pressed={active}
                            onClick={() => setCulturalTrack(track)}
                            className={`${styles.chipBtn} ${active ? styles.chipBtnActive : ""}`}
                          >
                            {track}
                          </button>
                        );
                      })}
                    </div>
                  )}

                  {/* Venue Chips */}
                  <div className={styles.filterRow} role="group" aria-label="Filter by venue">
                    <span className={styles.chipLabel}>Venue</span>
                    <button
                      type="button"
                      aria-pressed={venue === "All"}
                      onClick={() => setVenue("All")}
                      className={`${styles.chipBtn} ${venue === "All" ? styles.chipBtnActive : ""}`}
                    >
                      All venues
                    </button>
                    {displayedVenues.map((v) => {
                      const active = venue === v.name;
                      return (
                        <button
                          key={v.name}
                          type="button"
                          aria-pressed={active}
                          onClick={() => setVenue(active ? "All" : v.name)}
                          className={`${styles.chipBtn} ${active ? styles.chipBtnActive : ""}`}
                        >
                          {v.name}
                        </button>
                      );
                    })}
                    {venues.length > 6 && (
                      <button
                        type="button"
                        onClick={() => setShowAllVenues((prev) => !prev)}
                        className={styles.resetLink}
                      >
                        {showAllVenues
                          ? "Fewer venues"
                          : `All ${venues.length} venues`}
                      </button>
                    )}
                  </div>
                </section>
              </div>
            )}

            {/* ─── Auto-Scrolling Programme Feed (Non-Ongoing Only, Grouped + Sticky Headers) ─── */}
            <section
              className={styles.feedShell}
              aria-label="Programme timeline feed (non-ongoing events)"
            >
              {!smartBoard && (
                <div className={styles.feedBar}>
                  <p className={styles.feedStatus} role="status" aria-live="polite">
                    Showing {nonOngoingEvents.length} upcoming / scheduled trials
                    {ongoingEvents.length > 0
                      ? ` (${ongoingEvents.length} pinned above)`
                      : ""}
                    {announcement ? ` · ${announcement}` : ""}
                  </p>

                  <div className={styles.toolbarGroup}>
                    <button
                      type="button"
                      aria-pressed={autoScroll}
                      onClick={() => setAutoScroll((v) => !v)}
                      className={`${styles.pillBtn} ${autoScroll ? styles.pillBtnActive : ""}`}
                    >
                      {autoScroll ? <Pause size={14} /> : <Play size={14} />}
                      {autoScroll ? "Pause auto-scroll" : "Auto-scroll"}
                    </button>

                    {autoScroll && (
                      <button
                        type="button"
                        onClick={cycleSpeed}
                        className={styles.pillBtn}
                        aria-label={`Auto-scroll speed: ${speed}`}
                      >
                        Speed: {speed}
                      </button>
                    )}

                    {hasActiveFilters && (
                      <button
                        type="button"
                        onClick={clearFilters}
                        className={styles.resetLink}
                      >
                        Reset filters
                      </button>
                    )}
                  </div>
                </div>
              )}

              <div
                ref={feedViewportRef}
                className={styles.feedViewport}
                onMouseEnter={() => {
                  if (!smartBoard) setFeedPausedByPointer(true);
                }}
                onMouseLeave={() => {
                  if (!smartBoard) setFeedPausedByPointer(false);
                }}
                onFocusCapture={() => {
                  if (!smartBoard) setFeedPausedByPointer(true);
                }}
                onBlurCapture={(e) => {
                  if (!smartBoard && !e.currentTarget.contains(e.relatedTarget as Node | null)) {
                    setFeedPausedByPointer(false);
                  }
                }}
              >
                {feedGroups.length === 0 ? (
                  <div className={styles.emptyBox}>
                    {activeDayMeta &&
                    stats.dayCounts[activeDayMeta.day] === 0 &&
                    !savedOnly &&
                    query.trim() === "" &&
                    category === "All" &&
                    venue === "All" ? (
                      <>
                        <h3 className={styles.emptyTitle}>
                          Day {activeDayMeta.numeral} ({activeDayMeta.weekday},{" "}
                          {activeDayMeta.date}) — {activeDayMeta.title}
                        </h3>
                        <p className={styles.emptyCopy}>
                          {activeDayMeta.preview} Exact session hours for Day{" "}
                          {activeDayMeta.numeral} have not been assigned yet. View all{" "}
                          {stats.total} trials to browse venues and build your itinerary.
                        </p>
                        <div className={styles.emptyActions}>
                          <button
                            type="button"
                            onClick={() => setSelectedDay("all")}
                            className={styles.primaryBtn}
                          >
                            Show all {stats.total} trials
                          </button>
                        </div>
                      </>
                    ) : savedOnly && savedEvents.length === 0 ? (
                      <>
                        <h3 className={styles.emptyTitle}>Your itinerary is empty</h3>
                        <p className={styles.emptyCopy}>
                          Pin trials using &ldquo;Add to itinerary&rdquo; to build and export
                          your personal Technika &rsquo;27 calendar.
                        </p>
                        <div className={styles.emptyActions}>
                          <button
                            type="button"
                            onClick={() => setSavedOnly(false)}
                            className={styles.primaryBtn}
                          >
                            Browse all {stats.total} trials
                          </button>
                        </div>
                      </>
                    ) : (
                      <>
                        <h3 className={styles.emptyTitle}>
                          {ongoingEvents.length > 0 && filteredEvents.length === ongoingEvents.length
                            ? "All matching trials are currently pinned live above"
                            : "No matching trials"}
                        </h3>
                        <p className={styles.emptyCopy}>
                          {ongoingEvents.length > 0 && filteredEvents.length === ongoingEvents.length
                            ? "Unpin a trial or clear filters to browse more events on the scrolling timeline."
                            : "No trials match your active day, track, venue, or search filter."}
                        </p>
                        {hasActiveFilters && (
                          <div className={styles.emptyActions}>
                            <button
                              type="button"
                              onClick={clearFilters}
                              className={styles.primaryBtn}
                            >
                              Reset all filters
                            </button>
                          </div>
                        )}
                      </>
                    )}
                  </div>
                ) : (
                  feedGroups.map((group) => (
                    <section
                      key={group.key}
                      className={styles.daySection}
                      aria-label={`${group.numeral}: ${group.title}`}
                    >
                      <header className={styles.stickyDayHeader}>
                        <div className={styles.stickyDayLeft}>
                          <span className={styles.stickyNumeral}>
                            <CalendarDays size={14} aria-hidden="true" />
                            {group.numeral}
                          </span>
                          <h2 className={styles.stickyTitle}>{group.title}</h2>
                        </div>
                        <div className={styles.stickyMeta}>
                          <span>{group.dateLabel}</span>
                          <span className={styles.stickyCount}>
                            {group.items.length}{" "}
                            {group.items.length === 1 ? "trial" : "trials"}
                          </span>
                        </div>
                      </header>

                      <ol className={styles.spineList}>
                        {group.items.map((ev) => {
                          const schedule = getScheduleDisplay(ev);
                          const Icon = CATEGORY_ICON[ev.category];
                          const pinnedItinerary = savedSlugSet.has(ev.slug);
                          const timeSummary = `${schedule.clockLabel} · ${schedule.dayShort}`;

                          return (
                            <li key={ev.slug} className={styles.spineItem}>
                              <div className={styles.timeCol}>
                                <span className={styles.timePrimary}>
                                  <Clock3 size={14} aria-hidden="true" />
                                  {schedule.clockLabel}
                                </span>
                                {!smartBoard && (
                                  <span className={styles.dayTag}>{schedule.dayShort}</span>
                                )}
                                {!smartBoard && schedule.durationLabel && (
                                  <span className={styles.durationTag}>
                                    {schedule.durationLabel}
                                  </span>
                                )}
                                {!smartBoard && schedule.stageNote && (
                                  <span className={styles.dayTag}>{schedule.stageNote}</span>
                                )}
                                <span className={styles.spineCandle} aria-hidden="true">
                                  <span className={styles.spineFlame} />
                                  <span className={styles.spineWax} />
                                </span>
                              </div>

                              <article
                                className={
                                  smartBoard ? styles.boardBanner : styles.scrollCard
                                }
                              >
                                {!smartBoard && (
                                  <div className={styles.cardHead}>
                                    <span className={styles.cardTrack}>
                                      <Icon size={14} aria-hidden="true" />
                                      {ev.subCategory
                                        ? `${ev.category} · ${ev.subCategory}`
                                        : ev.category}
                                    </span>
                                    <span className={styles.entryPill}>{ev.entryMode}</span>
                                  </div>
                                )}

                                <div className={smartBoard ? styles.bannerLead : undefined}>
                                  <h3 className={styles.cardTitle}>{ev.name}</h3>
                                  <p className={styles.cardDesc}>{ev.description}</p>
                                </div>

                                {!smartBoard && (
                                  <svg
                                    className={styles.flourish}
                                    viewBox="0 0 300 8"
                                    preserveAspectRatio="none"
                                    aria-hidden="true"
                                    fill="none"
                                  >
                                    <path
                                      d="M0 4 C40 0.5 70 7.5 110 4 S190 0.5 230 4 S280 6 300 4"
                                      stroke="currentColor"
                                      strokeWidth="1.2"
                                      strokeLinecap="round"
                                    />
                                  </svg>
                                )}

                                <dl
                                  className={`${styles.cardFacts} ${smartBoard ? styles.bannerMetaCol : ""}`}
                                >
                                  <div className={styles.cardFact}>
                                    <dt className={styles.srOnly}>Venue</dt>
                                    <dd className="m-0 inline-flex items-center gap-1.5">
                                      <MapPin size={15} aria-hidden="true" />
                                      {ev.venue}
                                    </dd>
                                  </div>
                                  {smartBoard ? (
                                    <div className={styles.cardFact}>
                                      <dt className={styles.srOnly}>Time</dt>
                                      <dd className="m-0 inline-flex items-center gap-1.5">
                                        <Clock3 size={15} aria-hidden="true" />
                                        {timeSummary}
                                      </dd>
                                    </div>
                                  ) : (
                                    <div className={styles.cardFact}>
                                      <dt className={styles.srOnly}>Format</dt>
                                      <dd className="m-0 inline-flex items-center gap-1.5">
                                        <Users size={14} aria-hidden="true" />
                                        {ev.teamSizeHint}
                                      </dd>
                                    </div>
                                  )}
                                </dl>

                                {!smartBoard && (
                                  <div className={styles.cardActions}>
                                    <button
                                      type="button"
                                      aria-pressed={pinnedItinerary}
                                      onClick={() => handleTogglePinItinerary(ev)}
                                      className={`${styles.actionBtn} ${pinnedItinerary ? styles.actionBtnPinned : ""}`}
                                    >
                                      {pinnedItinerary ? (
                                        <BookmarkCheck size={14} aria-hidden="true" />
                                      ) : (
                                        <Bookmark size={14} aria-hidden="true" />
                                      )}
                                      {pinnedItinerary ? "In itinerary" : "Add to itinerary"}
                                    </button>

                                    <button
                                      type="button"
                                      onClick={() => handleTogglePinOngoing(ev)}
                                      className={styles.actionBtn}
                                    >
                                      <Flame size={14} aria-hidden="true" />
                                      Pin live
                                    </button>

                                    <button
                                      type="button"
                                      onClick={() => openBrief(ev)}
                                      className={styles.actionBtn}
                                      aria-label={`Read brief for ${ev.name}`}
                                    >
                                      <ScrollText size={14} aria-hidden="true" />
                                      Read brief
                                    </button>

                                    <div className={styles.regSlot}>
                                      <EventRegistration event={ev} />
                                    </div>
                                  </div>
                                )}
                              </article>
                            </li>
                          );
                        })}
                      </ol>
                    </section>
                  ))
                )}
              </div>
            </section>
            </EventRegistrationProvider>
          </div>
        </main>

        <AnimatePresence>
          {selectedEvent && (
            <EventBriefDialog
              key={selectedEvent.slug}
              ev={selectedEvent}
              reduced={reduced}
              onClose={closeBrief}
            />
          )}
        </AnimatePresence>
      </div>
    </MotionConfig>
  );
}
