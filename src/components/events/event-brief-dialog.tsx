"use client";

import { useEffect, useRef } from "react";
import { motion } from "motion/react";
import { CalendarDays, Clock3, Flame, MapPin, Users, X } from "lucide-react";
import type { EventData } from "@/lib/events-data";
import { getScheduleDisplay } from "@/lib/timeline";
import { EventRegistration } from "./event-registration";
import styles from "./events-experience.module.css";

const EASE = [0.16, 1, 0.3, 1] as const;

export function EventBriefDialog({
  ev,
  reduced,
  onClose,
}: {
  ev: EventData;
  reduced: boolean;
  onClose: () => void;
}) {
  const dialogRef = useRef<HTMLDivElement>(null);
  const closeRef = useRef<HTMLButtonElement>(null);
  const schedule = getScheduleDisplay(ev);

  useEffect(() => {
    closeRef.current?.focus();
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";

    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        e.stopPropagation();
        onClose();
        return;
      }
      if (e.key !== "Tab") return;
      const nodes = dialogRef.current?.querySelectorAll<HTMLElement>(
        'a[href], button:not([disabled]), [tabindex]:not([tabindex="-1"])',
      );
      if (!nodes || nodes.length === 0) return;
      const first = nodes[0];
      const last = nodes[nodes.length - 1];
      if (e.shiftKey && document.activeElement === first) {
        e.preventDefault();
        last.focus();
      } else if (!e.shiftKey && document.activeElement === last) {
        e.preventDefault();
        first.focus();
      }
    };

    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("keydown", onKey);
      document.body.style.overflow = previousOverflow;
    };
  }, [onClose]);

  const dateText = schedule.isDayAssigned
    ? schedule.dayShort
    : ev.date === "TBD"
      ? "To be announced"
      : ev.date;

  const timeText = schedule.isTimed
    ? schedule.clockLabel
    : schedule.durationLabel ?? (ev.time === "TBD" ? "To be announced" : ev.time);

  return (
    <motion.div
      className={styles.overlay}
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0 }}
      transition={{ duration: 0.25 }}
      onClick={onClose}
    >
      <motion.div
        ref={dialogRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby="event-brief-title"
        className={styles.dialog}
        initial={reduced ? { opacity: 1 } : { opacity: 0, y: 24, scaleY: 0.9 }}
        animate={{ opacity: 1, y: 0, scaleY: 1 }}
        exit={reduced ? { opacity: 0 } : { opacity: 0, y: 14, scaleY: 0.95 }}
        transition={{ duration: 0.42, ease: EASE }}
        style={{ transformOrigin: "50% 0" }}
        onClick={(e) => e.stopPropagation()}
      >
        <div className={styles.rod} aria-hidden="true" />

        <div className={styles.sheet}>
          <div className={styles.sheetPaper} aria-hidden="true" />

          <div className={styles.sheetScroll}>
            <button
              ref={closeRef}
              type="button"
              className={styles.closeBtn}
              aria-label="Close brief"
              onClick={onClose}
            >
              <X size={17} aria-hidden="true" />
            </button>

            <span className={styles.briefKicker}>
              <Flame size={15} aria-hidden="true" />
              {ev.subCategory
                ? `${ev.taskLabel}, ${ev.subCategory}`
                : ev.taskLabel}
            </span>

            <h2 id="event-brief-title" className={styles.briefTitle}>
              {ev.name}
            </h2>

            <p className={styles.briefText}>{ev.description}</p>

            <dl className={styles.briefFacts}>
              <div className={styles.briefFact}>
                <dt>
                  <MapPin size={15} aria-hidden="true" />
                  Venue
                </dt>
                <dd>{ev.venue}</dd>
              </div>
              <div className={styles.briefFact}>
                <dt>
                  <Users size={15} aria-hidden="true" />
                  Format
                </dt>
                <dd>{ev.teamSizeHint}</dd>
              </div>
              <div className={styles.briefFact}>
                <dt>
                  <CalendarDays size={15} aria-hidden="true" />
                  Date
                </dt>
                <dd>{dateText}</dd>
              </div>
              <div className={styles.briefFact}>
                <dt>
                  <Clock3 size={15} aria-hidden="true" />
                  Time
                </dt>
                <dd>{timeText}</dd>
              </div>
            </dl>

            {ev.requirements && <p className={styles.briefText}>{ev.requirements}</p>}

            <h3 className={styles.highlightsTitle}>Highlights</h3>
            <ul className={styles.highlights}>
              {ev.highlights.map((line, idx) => (
                <li key={idx}>{line}</li>
              ))}
            </ul>

            <div className={styles.briefActions}>
              <EventRegistration event={ev} />
            </div>
          </div>
        </div>

        <div className={styles.rod} aria-hidden="true" />
      </motion.div>
    </motion.div>
  );
}
