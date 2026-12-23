import { events, type EventCategory, type EventData } from "./events-data";
import { festival, festivalDays } from "./festival";

export type FestivalDayNumber = 1 | 2 | 3;
export type DayFilter = "all" | FestivalDayNumber | "tba";
export type TrackFilter = "All" | EventCategory;

export interface EventScheduleInfo {
  day: FestivalDayNumber | null;
  dayShort: string;
  dayTitle: string;
  clockLabel: string;
  durationLabel: string | null;
  stageNote: string | null;
  isDayAssigned: boolean;
  isTimed: boolean;
  isConfirmed: boolean;
  sortMinutes: number;
  startMinutes: number | null;
  endMinutes: number | null;
}

export interface TimelineFilters {
  day: DayFilter;
  category: TrackFilter;
  venue: string;
  query: string;
  savedOnly: boolean;
  savedSlugs: ReadonlySet<string>;
}

const DAY_META_BY_NUMBER = new Map<FestivalDayNumber, (typeof festivalDays)[number]>(
  festivalDays.map((item) => [item.day, item]),
);

const CLOCK_HINT_RE =
  /\b(?:\d{1,2}(?::\d{2})?\s*(?:am|pm)|(?:[01]?\d|2[0-3]):[0-5]\d)\b/i;

function parseMinutesFromToken(raw: string): number | null {
  const cleaned = raw.trim().toLowerCase();
  const twelveHour = cleaned.match(/^(\d{1,2})(?::(\d{2}))?\s*(am|pm)$/);
  if (twelveHour) {
    let hour = Number(twelveHour[1]);
    const minute = Number(twelveHour[2] ?? "0");
    if (hour < 1 || hour > 12 || minute > 59) return null;
    if (twelveHour[3] === "pm" && hour !== 12) hour += 12;
    if (twelveHour[3] === "am" && hour === 12) hour = 0;
    return hour * 60 + minute;
  }

  const twentyFourHour = cleaned.match(/^([01]?\d|2[0-3]):([0-5]\d)$/);
  if (twentyFourHour) {
    return Number(twentyFourHour[1]) * 60 + Number(twentyFourHour[2]);
  }
  return null;
}

function formatMinutes12h(totalMinutes: number): string {
  const clamped = ((totalMinutes % 1440) + 1440) % 1440;
  const hour24 = Math.floor(clamped / 60);
  const minute = clamped % 60;
  const period = hour24 >= 12 ? "PM" : "AM";
  const hour12 = hour24 % 12 || 12;
  return `${hour12}:${String(minute).padStart(2, "0")} ${period}`;
}

function formatIcsDateTime(isoDate: string, totalMinutes: number): string {
  const compactDate = isoDate.replaceAll("-", "");
  const hour = Math.floor(totalMinutes / 60);
  const minute = totalMinutes % 60;
  return `${compactDate}T${String(hour).padStart(2, "0")}${String(minute).padStart(2, "0")}00`;
}

function nextIcsDate(isoDate: string): string {
  const [y, m, d] = isoDate.split("-").map(Number);
  const next = new Date(Date.UTC(y, (m || 1) - 1, (d || 1) + 1));
  return next.toISOString().slice(0, 10).replaceAll("-", "");
}

/**
 * Resolves an event's festival day (1..3) from `event.day` or known January 2027
 * date strings without fabricating assignments for "TBD" events.
 */
export function parseEventDay(event: Pick<EventData, "day" | "date">): FestivalDayNumber | null {
  if (event.day === 1 || event.day === 2 || event.day === 3) {
    return event.day;
  }
  const raw = event.date.trim().toLowerCase();
  if (!raw || raw === "tbd" || raw.includes("announce")) return null;

  for (const meta of festivalDays) {
    const dayNum = meta.isoDate.slice(-2);
    if (
      raw === meta.isoDate ||
      raw.includes(meta.shortDate.toLowerCase()) ||
      raw.includes(meta.date.toLowerCase()) ||
      new RegExp(`\\b${dayNum}\\s*(?:jan|january)\\b`, "i").test(raw) ||
      new RegExp(`\\bday\\s*(?:${meta.day}|${meta.numeral})\\b`, "i").test(raw)
    ) {
      return meta.day;
    }
  }
  return null;
}

/**
 * Separates true clock schedules (e.g. "10:00 – 13:00" or startTime/endTime)
 * from format/duration labels already present in `events-data.ts` (e.g. "24 Hours", "4 Min Slot").
 */
export function getScheduleDisplay(event: EventData): EventScheduleInfo {
  const day = parseEventDay(event);
  const dayMeta = day ? DAY_META_BY_NUMBER.get(day) : undefined;

  const trimmedTime = event.time.trim();
  const hasRealClockInTime =
    trimmedTime !== "" &&
    trimmedTime.toUpperCase() !== "TBD" &&
    CLOCK_HINT_RE.test(trimmedTime);

  const durationLabel =
    trimmedTime &&
    trimmedTime.toUpperCase() !== "TBD" &&
    !hasRealClockInTime
      ? trimmedTime
      : null;

  let startMinutes = event.startTime ? parseMinutesFromToken(event.startTime) : null;
  let endMinutes = event.endTime ? parseMinutesFromToken(event.endTime) : null;

  if (startMinutes === null && hasRealClockInTime) {
    const parts = trimmedTime
      .split(/\s*(?:–|—|-|to)\s*/i)
      .map((part) => part.trim())
      .filter(Boolean);
    if (parts[0]) startMinutes = parseMinutesFromToken(parts[0]);
    if (parts[1]) endMinutes = parseMinutesFromToken(parts[1]);
  }

  const isTimed = startMinutes !== null || hasRealClockInTime;
  let clockLabel = "Time TBA";
  if (startMinutes !== null) {
    clockLabel =
      endMinutes !== null
        ? `${formatMinutes12h(startMinutes)} – ${formatMinutes12h(endMinutes)} IST`
        : `${formatMinutes12h(startMinutes)} IST`;
  } else if (hasRealClockInTime) {
    clockLabel = trimmedTime;
  }

  return {
    day,
    dayShort: dayMeta ? `Day ${dayMeta.numeral} · ${dayMeta.shortDate}` : "Date TBA",
    dayTitle: dayMeta ? dayMeta.title : "Schedule awaiting release",
    clockLabel,
    durationLabel,
    stageNote: event.stageNote?.trim() || null,
    isDayAssigned: day !== null,
    isTimed,
    isConfirmed: day !== null && isTimed,
    sortMinutes: startMinutes ?? Number.POSITIVE_INFINITY,
    startMinutes,
    endMinutes,
  };
}

export interface VenueSummary {
  name: string;
  count: number;
}

export function getUniqueVenues(allEvents: readonly EventData[] = events): VenueSummary[] {
  const counts = new Map<string, number>();
  for (const ev of allEvents) {
    counts.set(ev.venue, (counts.get(ev.venue) ?? 0) + 1);
  }
  return Array.from(counts.entries())
    .map(([name, count]) => ({ name, count }))
    .sort((a, b) => b.count - a.count || a.name.localeCompare(b.name));
}

export function getTimelineStats(allEvents: readonly EventData[] = events) {
  const dayCounts: Record<FestivalDayNumber | "tba", number> = {
    1: 0,
    2: 0,
    3: 0,
    tba: 0,
  };
  let confirmedCount = 0;
  let durationKnownCount = 0;
  const byCategory: Record<EventCategory, number> = {
    Technical: 0,
    Cultural: 0,
    Fun: 0,
  };

  for (const ev of allEvents) {
    byCategory[ev.category] += 1;
    const info = getScheduleDisplay(ev);
    if (info.day) dayCounts[info.day] += 1;
    else dayCounts.tba += 1;
    if (info.isConfirmed) confirmedCount += 1;
    if (info.durationLabel) durationKnownCount += 1;
  }

  return {
    total: allEvents.length,
    confirmedCount,
    durationKnownCount,
    dayCounts,
    venueCount: new Set(allEvents.map((ev) => ev.venue)).size,
    byCategory,
  };
}

export function filterTimelineEvents(
  allEvents: readonly EventData[],
  filters: TimelineFilters,
): EventData[] {
  const normalizedQuery = filters.query.trim().toLowerCase();

  return allEvents
    .filter((ev) => {
      if (filters.savedOnly && !filters.savedSlugs.has(ev.slug)) return false;
      if (filters.category !== "All" && ev.category !== filters.category) return false;
      if (filters.venue !== "All" && ev.venue !== filters.venue) return false;

      if (filters.day !== "all") {
        const day = parseEventDay(ev);
        if (filters.day === "tba") {
          if (day !== null) return false;
        } else if (day !== filters.day) {
          return false;
        }
      }

      if (!normalizedQuery) return true;

      return (
        ev.name.toLowerCase().includes(normalizedQuery) ||
        ev.description.toLowerCase().includes(normalizedQuery) ||
        ev.venue.toLowerCase().includes(normalizedQuery) ||
        ev.category.toLowerCase().includes(normalizedQuery) ||
        (ev.subCategory?.toLowerCase().includes(normalizedQuery) ?? false) ||
        ev.highlights.some((line) => line.toLowerCase().includes(normalizedQuery))
      );
    })
    .slice()
    .sort((a, b) => {
      const sa = getScheduleDisplay(a);
      const sb = getScheduleDisplay(b);
      const dayA = sa.day ?? 99;
      const dayB = sb.day ?? 99;
      if (dayA !== dayB) return dayA - dayB;
      if (sa.sortMinutes !== sb.sortMinutes) return sa.sortMinutes - sb.sortMinutes;
      return a.id - b.id;
    });
}

export type LiveState = "ongoing" | "upcoming" | "completed" | "tba";

export interface LiveEventStatus {
  state: LiveState;
  badgeText: string;
}

export interface TimelineDayGroup {
  key: string;
  numeral: string;
  dateLabel: string;
  title: string;
  subtitle: string;
  isDayConfirmed: boolean;
  items: EventData[];
}

const IST_OFFSET_MS = 5.5 * 60 * 60 * 1000;

function getIstTimestampMs(isoDate: string, minutes: number): number {
  const [y, m, d] = isoDate.split("-").map(Number);
  const utcMidnight = Date.UTC(y, (m || 1) - 1, d || 1);
  return utcMidnight + minutes * 60 * 1000 - IST_OFFSET_MS;
}

function formatRemainingMinutes(mins: number): string {
  const clamped = Math.max(1, Math.round(mins));
  if (clamped < 60) return `${clamped}m left`;
  const h = Math.floor(clamped / 60);
  const m = clamped % 60;
  return m > 0 ? `${h}h ${m}m left` : `${h}h left`;
}

/**
 * Evaluates whether an event is currently ongoing based on explicit flags
 * (`event.isOngoing` / `status === "Ongoing"`) or IST clock window.
 */
export function getLiveEventStatus(
  event: EventData,
  nowMs: number = Date.now(),
): LiveEventStatus {
  const normalizedStatus = event.status.trim().toLowerCase();
  if (event.isOngoing || normalizedStatus === "ongoing" || normalizedStatus === "live") {
    return { state: "ongoing", badgeText: "Live now" };
  }

  const sched = getScheduleDisplay(event);
  if (!sched.day || sched.startMinutes === null) {
    return { state: "tba", badgeText: "Time TBA" };
  }

  const dayMeta = DAY_META_BY_NUMBER.get(sched.day);
  if (!dayMeta) return { state: "tba", badgeText: "Time TBA" };

  const startMs = getIstTimestampMs(dayMeta.isoDate, sched.startMinutes);
  const endMinutes = sched.endMinutes ?? sched.startMinutes + 90;
  const endMs = getIstTimestampMs(dayMeta.isoDate, endMinutes);

  if (nowMs >= startMs && nowMs <= endMs) {
    return {
      state: "ongoing",
      badgeText: `Live · ${formatRemainingMinutes((endMs - nowMs) / 60000)}`,
    };
  }
  if (nowMs < startMs) {
    const minsUntil = Math.round((startMs - nowMs) / 60000);
    if (minsUntil <= 120) {
      return { state: "upcoming", badgeText: `Starts in ${minsUntil}m` };
    }
    return { state: "upcoming", badgeText: "Scheduled" };
  }
  return { state: "completed", badgeText: "Concluded" };
}

/**
 * Separates pinned ongoing events from the auto-scrolling non-ongoing feed.
 */
export function splitOngoingAndFeedEvents(
  filteredEvents: readonly EventData[],
  pinnedOngoingSlugs: ReadonlySet<string>,
  nowMs: number = Date.now(),
): { ongoing: EventData[]; feed: EventData[] } {
  const ongoing: EventData[] = [];
  const feed: EventData[] = [];

  for (const ev of filteredEvents) {
    const live = getLiveEventStatus(ev, nowMs);
    if (pinnedOngoingSlugs.has(ev.slug) || live.state === "ongoing") {
      ongoing.push(ev);
    } else {
      feed.push(ev);
    }
  }

  return { ongoing, feed };
}

/**
 * Groups non-ongoing events for sticky headers:
 * - Events with an assigned Day (1..3) group under Day I / II / III headers.
 * - Events with date "TBD" group cleanly into Sticky Track Chapters so Smart Board
 *   auto-scroll always cycles through clear sticky section banners honestly.
 */
export function groupFeedEventsByDay(feedEvents: readonly EventData[]): TimelineDayGroup[] {
  const dayBuckets = new Map<FestivalDayNumber, EventData[]>();
  const tbaByTrack = new Map<EventData["taskLabel"], EventData[]>();

  for (const ev of feedEvents) {
    const day = parseEventDay(ev);
    if (day) {
      const list = dayBuckets.get(day) ?? [];
      list.push(ev);
      dayBuckets.set(day, list);
    } else {
      const list = tbaByTrack.get(ev.taskLabel) ?? [];
      list.push(ev);
      tbaByTrack.set(ev.taskLabel, list);
    }
  }

  const groups: TimelineDayGroup[] = [];

  for (const dayMeta of festivalDays) {
    const items = dayBuckets.get(dayMeta.day);
    if (!items || items.length === 0) continue;
    groups.push({
      key: `day-${dayMeta.day}`,
      numeral: `Day ${dayMeta.numeral}`,
      dateLabel: `${dayMeta.weekday}, ${dayMeta.date} 2027`,
      title: dayMeta.title,
      subtitle: dayMeta.preview,
      isDayConfirmed: true,
      items,
    });
  }

  const trackDescriptions: Record<EventData["taskLabel"], { numeral: string; title: string; subtitle: string }> = {
    "Task I · Technical": {
      numeral: "Task I",
      title: "Technical Trials",
      subtitle: "Hackathon, robotics, coding & engineering labs · Day slot TBA",
    },
    "Task II · Cultural": {
      numeral: "Task II",
      title: "Cultural Stage & Arts",
      subtitle: "Dance, music, drama, literary & runway · Day slot TBA",
    },
    "Task III · Arena": {
      numeral: "Task III",
      title: "Fun & Esports Arena",
      subtitle: "Gaming brackets, paintball, cubing & escape rooms · Day slot TBA",
    },
  };

  for (const [taskLabel, items] of tbaByTrack.entries()) {
    const meta = trackDescriptions[taskLabel];
    groups.push({
      key: `tba-${taskLabel}`,
      numeral: meta.numeral,
      dateLabel: festival.dateLabel,
      title: meta.title,
      subtitle: meta.subtitle,
      isDayConfirmed: false,
      items,
    });
  }

  return groups;
}

export function escapeIcsText(value: string): string {
  return value
    .replace(/\\/g, "\\\\")
    .replace(/\r?\n/g, "\\n")
    .replace(/;/g, "\\;")
    .replace(/,/g, "\\,");
}

export function buildFestivalIcs(): string {
  return [
    "BEGIN:VCALENDAR",
    "VERSION:2.0",
    "PRODID:-//Technika 27//BIT Patna//EN",
    "CALSCALE:GREGORIAN",
    "BEGIN:VEVENT",
    "UID:technika27-festival@bitpatna",
    "DTSTAMP:20261222T000000Z",
    `DTSTART;VALUE=DATE:${festival.start.slice(0, 10).replaceAll("-", "")}`,
    `DTEND;VALUE=DATE:${festival.calendarEnd.replaceAll("-", "")}`,
    `SUMMARY:${escapeIcsText("Technika '27 — BIT Patna")}`,
    `LOCATION:${escapeIcsText("Birla Institute of Technology, Patna, Bihar")}`,
    `DESCRIPTION:${escapeIcsText("Three days of technology, culture, and arena competitions (15–17 January 2027). Check the timeline page for final session timings.")}`,
    "STATUS:CONFIRMED",
    "END:VEVENT",
    "END:VCALENDAR",
    "",
  ].join("\r\n");
}

export function buildItineraryIcs(selectedEvents: readonly EventData[]): string {
  if (selectedEvents.length === 0) return buildFestivalIcs();

  const startFallback = festival.start.slice(0, 10).replaceAll("-", "");
  const endFallback = festival.calendarEnd.replaceAll("-", "");

  const vevents = selectedEvents.map((ev) => {
    const schedule = getScheduleDisplay(ev);
    const dayMeta = schedule.day ? DAY_META_BY_NUMBER.get(schedule.day) : undefined;
    const timingLines =
      dayMeta && schedule.startMinutes !== null
        ? [
            `DTSTART;TZID=Asia/Kolkata:${formatIcsDateTime(dayMeta.isoDate, schedule.startMinutes)}`,
            `DTEND;TZID=Asia/Kolkata:${formatIcsDateTime(
              dayMeta.isoDate,
              schedule.endMinutes ?? schedule.startMinutes + 60,
            )}`,
          ]
        : dayMeta
          ? [
              `DTSTART;VALUE=DATE:${dayMeta.isoDate.replaceAll("-", "")}`,
              `DTEND;VALUE=DATE:${nextIcsDate(dayMeta.isoDate)}`,
            ]
          : [
              `DTSTART;VALUE=DATE:${startFallback}`,
              `DTEND;VALUE=DATE:${endFallback}`,
            ];

    const summary = `Technika '27: ${ev.name}`;
    const note = schedule.isConfirmed
      ? `${ev.description} (${ev.teamSizeHint})`
      : `${ev.description} (${ev.teamSizeHint}) — Final slot timing TBA; check technika.bitmesra.ac.in/timeline.`;

    return [
      "BEGIN:VEVENT",
      `UID:technika27-${ev.slug}@bitpatna`,
      "DTSTAMP:20261222T000000Z",
      ...timingLines,
      `SUMMARY:${escapeIcsText(summary)}`,
      `LOCATION:${escapeIcsText(`${ev.venue}, BIT Patna`)}`,
      `DESCRIPTION:${escapeIcsText(note)}`,
      `STATUS:${schedule.isConfirmed ? "CONFIRMED" : "TENTATIVE"}`,
      "END:VEVENT",
    ].join("\r\n");
  });

  return [
    "BEGIN:VCALENDAR",
    "VERSION:2.0",
    "PRODID:-//Technika 27//BIT Patna//EN",
    "CALSCALE:GREGORIAN",
    ...vevents,
    "END:VCALENDAR",
    "",
  ].join("\r\n");
}
