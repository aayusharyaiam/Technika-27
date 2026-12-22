"use client";

import {
  memo,
  useCallback,
  useMemo,
  useRef,
  useState,
  type CSSProperties,
  type PointerEvent,
} from "react";
import { AnimatePresence, motion, useReducedMotion } from "motion/react";
import Link from "next/link";
import {
  ArrowUpRight,
  Cpu,
  Gamepad2,
  MapPin,
  Music,
  ScrollText,
  Search,
  Users,
} from "lucide-react";
import { useHouse } from "@/components/house-provider";
import {
  houseFromValue,
  houseThemes,
  themeAttributeForHouse,
  type House,
} from "@/lib/houses";
import {
  events,
  getEventStats,
  type CulturalTrack,
  type EventCategory,
  type EventData,
} from "@/lib/events-data";
import {
  FlameProvider,
  GobletBackdrop,
  GobletChalice,
} from "./goblet-backdrop";
import styles from "./events-experience.module.css";
import { EventBriefDialog } from "./event-brief-dialog";
import { EventRegistration, EventRegistrationProvider } from "./event-registration";
import { INPUT_LIMITS, cleanTyping } from "@/lib/input-safety";


const EASE = [0.16, 1, 0.3, 1] as const;

const CATEGORY_ICON: Record<EventCategory, typeof Cpu> = {
  Technical: Cpu,
  Cultural: Music,
  Fun: Gamepad2,
};

const CULTURAL_TRACKS: ("All" | CulturalTrack)[] = [
  "All",
  "Dance",
  "Music",
  "Drama",
  "Literary",
  "Fashion",
];

type CategoryFilter = "All" | EventCategory;

const TASKS: { id: CategoryFilter; numeral?: string; label: string }[] = [
  { id: "All", label: "All trials" },
  { id: "Technical", numeral: "I", label: "Technical" },
  { id: "Cultural", numeral: "II", label: "Cultural" },
  { id: "Fun", numeral: "III", label: "Fun & Arena" },
];

/** Stable per-event number so each scroll keeps its own torn edge and stains. */
function seedOf(slug: string): number {
  let h = 2166136261;
  for (let i = 0; i < slug.length; i++) {
    h ^= slug.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

function trackCardLight(e: PointerEvent<HTMLElement>) {
  if (e.pointerType !== "mouse") return;
  const r = e.currentTarget.getBoundingClientRect();
  e.currentTarget.style.setProperty("--mx", `${e.clientX - r.left}px`);
  e.currentTarget.style.setProperty("--my", `${e.clientY - r.top}px`);
}

/* ──────────────────────────────────────────────────────────────────
   One trial = one dark aged-vellum scroll the Goblet has spat out.
   ────────────────────────────────────────────────────────────────── */

const EventScroll = memo(function EventScroll({
  ev,
  onBrief,
}: {
  ev: EventData;
  onBrief: (ev: EventData) => void;
}) {
  const Icon = CATEGORY_ICON[ev.category];
  const seed = useMemo(() => seedOf(ev.slug), [ev.slug]);
  const vars = {
    "--sx": `${10 + (seed % 28)}%`,
    "--sy": `${12 + ((seed >> 5) % 26)}%`,
  } as CSSProperties;

  return (
    <article
      className={styles.scroll}
      style={vars}
      onPointerMove={trackCardLight}
      onPointerEnter={trackCardLight}
    >
      <div className={styles.paper} aria-hidden="true" />

      <div className={styles.body}>
        <div className={styles.meta}>
          <span className={styles.category}>
            <Icon size={15} aria-hidden="true" />
            {ev.subCategory ? `${ev.category}, ${ev.subCategory}` : ev.category}
          </span>
          <span className={styles.entry}>{ev.entryMode}</span>
        </div>

        <h3 className={styles.name}>{ev.name}</h3>
        <p className={styles.desc}>{ev.description}</p>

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
            strokeWidth="1.3"
            strokeLinecap="round"
          />
        </svg>

        <dl className={styles.facts}>
          <div>
            <dt className={styles.srOnly}>Venue</dt>
            <dd className={styles.fact}>
              <MapPin size={15} aria-hidden="true" />
              {ev.venue}
            </dd>
          </div>
          <div>
            <dt className={styles.srOnly}>Expected participants</dt>
            <dd className={styles.fact}>
              <Users size={15} aria-hidden="true" />
              {ev.expectedParticipants}
            </dd>
          </div>
        </dl>

        <div className={styles.actions}>
          <button
            type="button"
            className={styles.briefBtn}
            onClick={() => onBrief(ev)}
            aria-label={`Read brief for ${ev.name}`}
          >
            <ScrollText size={16} aria-hidden="true" />
            Read brief
          </button>

          <EventRegistration event={ev} />
        </div>
      </div>
    </article>
  );
});

/* ──────────────────────────────────────────────────────────────────
   Page
   ────────────────────────────────────────────────────────────────── */

export function EventsExperience() {
  const { house: contextHouse } = useHouse();
  const activeHouse: House = houseFromValue(contextHouse) || "default";
  const theme = houseThemes[activeHouse];
  const reduced = useReducedMotion() === true;
  const stats = useMemo(() => getEventStats(), []);

  const [category, setCategory] = useState<CategoryFilter>("All");
  const [culturalTrack, setCulturalTrack] = useState<"All" | CulturalTrack>(
    "All",
  );
  const [query, setQuery] = useState("");
  const [selectedEvent, setSelectedEvent] = useState<EventData | null>(null);
  const briefTrigger = useRef<HTMLElement | null>(null);

  const filteredEvents = useMemo(() => {
    const q = query.trim().toLowerCase();
    return events.filter((item) => {
      if (category !== "All" && item.category !== category) return false;
      if (
        category === "Cultural" &&
        culturalTrack !== "All" &&
        item.subCategory !== culturalTrack
      ) {
        return false;
      }
      if (!q) return true;
      return (
        item.name.toLowerCase().includes(q) ||
        item.description.toLowerCase().includes(q) ||
        item.venue.toLowerCase().includes(q) ||
        (item.subCategory?.toLowerCase().includes(q) ?? false)
      );
    });
  }, [category, culturalTrack, query]);

  const openBrief = useCallback((ev: EventData) => {
    briefTrigger.current = document.activeElement as HTMLElement | null;
    setSelectedEvent(ev);
  }, []);

  const closeBrief = useCallback(() => {
    setSelectedEvent(null);
    briefTrigger.current?.focus();
  }, []);


  const isFiltered = category !== "All" || query.trim() !== "";
  const clearFilters = () => {
    setCategory("All");
    setCulturalTrack("All");
    setQuery("");
  };

  return (
    <div
      className={styles.page}
      data-theme={themeAttributeForHouse(activeHouse)}
      data-house={activeHouse}
    >
      <FlameProvider>
        <GobletBackdrop />

        <EventRegistrationProvider>
        <main className={styles.main}>
          {/* ─── Hero: the Goblet ─── */}
          <section className={styles.hero} aria-labelledby="events-title">
            <motion.div
              className={styles.heroText}
              initial={reduced ? false : { opacity: 0, y: 16 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.9, delay: 0.5, ease: EASE }}
            >
              <h1
                id="events-title"
                className={`font-harryp ${styles.title}`}
              >
                The Goblet of Trials
              </h1>

              <p className={styles.lede}>
                Explore {stats.total} Technika &rsquo;27 events in engineering,
                the arts and the arena at BIT Patna.{" "}
                <span className={styles.ledeSeal}>
                  Every scroll below is sealed in the colours of {theme.name}.
                </span>
              </p>

              <div className={styles.ctaRow}>
                <Link href="/timeline" className={styles.briefBtn}>
                  Event timeline <ArrowUpRight size={14} aria-hidden="true" />
                </Link>
              </div>

            </motion.div>

            <div className={styles.heroStage}>
              <GobletChalice />
            </div>
          </section>

          <div className={styles.ageLine} aria-hidden="true" />

          {/* ─── Registry: filter + search ─── */}
          <section className={styles.registry} aria-labelledby="registry-title">
            <div className={styles.registryHead}>
              <h2 id="registry-title" className={styles.registryTitle}>
                Choose your trial
              </h2>

              <div className={styles.search}>
                <Search
                  size={17}
                  className={styles.searchIcon}
                  aria-hidden="true"
                />
                <input
                  type="search"
                  value={query}
                  onChange={(e) => setQuery(cleanTyping(e.target.value, INPUT_LIMITS.search))}
                  maxLength={INPUT_LIMITS.search}
                  placeholder="Search by name, venue or discipline"
                  aria-label="Search trials"
                  className={styles.searchInput}
                />
              </div>
            </div>

            <div
              className={styles.tabs}
              role="group"
              aria-label="Filter by task"
            >
              {TASKS.map((task) => {
                const active = category === task.id;
                const count =
                  task.id === "All" ? stats.total : stats.byCategory[task.id];
                return (
                  <button
                    key={task.id}
                    type="button"
                    aria-pressed={active}
                    onClick={() => {
                      setCategory(task.id);
                      if (task.id !== "Cultural") setCulturalTrack("All");
                    }}
                    className={`${styles.tab} ${active ? styles.tabActive : ""}`}
                  >
                    {task.numeral && (
                      <span className={styles.numeral} aria-hidden="true">
                        {task.numeral}
                      </span>
                    )}
                    {task.label}
                    <span className={styles.count}>{count}</span>
                  </button>
                );
              })}
            </div>

            {category === "Cultural" && (
              <div
                className={styles.chips}
                role="group"
                aria-label="Filter by discipline"
              >
                <span className={styles.chipsLabel}>Discipline</span>
                {CULTURAL_TRACKS.map((track) => {
                  const active = culturalTrack === track;
                  return (
                    <button
                      key={track}
                      type="button"
                      aria-pressed={active}
                      onClick={() => setCulturalTrack(track)}
                      className={`${styles.chip} ${active ? styles.chipActive : ""}`}
                    >
                      {track}
                    </button>
                  );
                })}
              </div>
            )}

            <p className={styles.resultNote} role="status" aria-live="polite">
              {isFiltered
                ? `Showing ${filteredEvents.length} of ${stats.total} trials`
                : ""}
            </p>
          </section>

          {/* ─── The scrolls ─── */}
          {filteredEvents.length === 0 ? (
            <div className={styles.empty}>
              <h2 className={styles.emptyTitle}>
                No trial matches that search
              </h2>
              <p className={styles.emptyText}>
                Clear the filters to see all {stats.total} trials, or try
                another name, venue or discipline.
              </p>
              <button
                type="button"
                className={styles.ghostBtn}
                onClick={clearFilters}
              >
                Show all {stats.total} trials
              </button>
            </div>
          ) : (
            <motion.ul
              key={`${category}-${culturalTrack}-${query.trim().length > 0 ? "q" : "all"}`}
              initial={reduced ? false : { opacity: 0, y: 8 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.22, ease: EASE }}
              className={styles.grid}
              aria-label="Trials"
            >
              {filteredEvents.map((ev) => (
                <li key={ev.slug} className={styles.item}>
                  <EventScroll
                    ev={ev}
                    onBrief={openBrief}
                  />
                </li>
              ))}
            </motion.ul>
          )}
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
        </EventRegistrationProvider>
      </FlameProvider>
    </div>
  );
}
