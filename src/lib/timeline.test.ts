import assert from "node:assert/strict";
import { events, type EventData } from "./events-data";
import {
  buildFestivalIcs,
  buildItineraryIcs,
  escapeIcsText,
  filterTimelineEvents,
  getLiveEventStatus,
  getScheduleDisplay,
  getTimelineStats,
  getUniqueVenues,
  groupFeedEventsByDay,
  parseEventDay,
  splitOngoingAndFeedEvents,
} from "./timeline";

const makeEvent = (overrides: Partial<EventData>): EventData => ({
  ...events[0],
  ...overrides,
});

// 1. Duration strings in events-data.ts must NOT be misread as clock times.
const hackathon = events.find((e) => e.slug === "hackathon");
assert.ok(hackathon, "hackathon event must exist");
const hackathonSched = getScheduleDisplay(hackathon);
assert.equal(hackathonSched.isTimed, false);
assert.equal(hackathonSched.clockLabel, "Time TBA");
assert.equal(hackathonSched.durationLabel, "24 Hours");
assert.equal(hackathonSched.isConfirmed, false);

// 2. Populated day/date and clock start/end times parse and format chronologically.
const timed = makeEvent({
  slug: "timed-demo",
  day: 2,
  startTime: "14:30",
  endTime: "16:15",
});
const timedSched = getScheduleDisplay(timed);
assert.equal(timedSched.day, 2);
assert.equal(timedSched.dayShort, "Day II · 16 Jan");
assert.equal(timedSched.isTimed, true);
assert.equal(timedSched.isConfirmed, true);
assert.equal(timedSched.clockLabel, "2:30 PM – 4:15 PM IST");
assert.equal(timedSched.sortMinutes, 14 * 60 + 30);

// 3. Date string parsing handles ISO and human formats without fabricating TBD dates.
assert.equal(parseEventDay({ day: undefined, date: "TBD" }), null);
assert.equal(parseEventDay({ day: undefined, date: "2027-01-15" }), 1);
assert.equal(parseEventDay({ day: undefined, date: "17 January" }), 3);

// 4. Stats cover all 38 events cleanly and venue list is deduplicated.
const stats = getTimelineStats(events);
assert.equal(stats.total, events.length);
assert.equal(stats.byCategory.Technical + stats.byCategory.Cultural + stats.byCategory.Fun, events.length);
const venues = getUniqueVenues(events);
assert.equal(venues.length, stats.venueCount);

// 5. Filtering sorts by day then start time, and respects savedOnly + venue + search.
const early = makeEvent({ id: 99, slug: "early", name: "Early Bird", day: 1, startTime: "09:00", venue: "CC-1 / CC-2" });
const late = makeEvent({ id: 98, slug: "late", name: "Late Night", day: 1, startTime: "18:00", venue: "BIT Auditorium" });
const sorted = filterTimelineEvents([late, hackathon, early], {
  day: "all",
  category: "All",
  venue: "All",
  query: "",
  savedOnly: false,
  savedSlugs: new Set(),
});
assert.deepEqual(sorted.map((e) => e.slug), ["early", "late", "hackathon"]);

// 6. RFC 5545 escaping and all-day DTEND next-day span.
assert.equal(escapeIcsText("A, B; C\nD"), "A\\, B\\; C\\nD");
const festivalIcs = buildFestivalIcs();
assert.ok(festivalIcs.includes("DTSTART;VALUE=DATE:20270115"));
assert.ok(festivalIcs.includes("DTEND;VALUE=DATE:20270118"));

const itineraryIcs = buildItineraryIcs([timed, makeEvent({ slug: "day-only", day: 1, date: "15 Jan", time: "TBD" })]);
assert.ok(itineraryIcs.includes("DTSTART;TZID=Asia/Kolkata:20270116T143000"));
assert.ok(itineraryIcs.includes("DTEND;TZID=Asia/Kolkata:20270116T161500"));
assert.ok(itineraryIcs.includes("DTSTART;VALUE=DATE:20270115"));
assert.ok(itineraryIcs.includes("DTEND;VALUE=DATE:20270116"));

// 7. Live IST clock evaluation + ongoing vs non-ongoing feed split + sticky day grouping.
const liveDuring = makeEvent({
  id: 101,
  slug: "live-now",
  name: "Live Now",
  day: 1,
  startTime: "10:00",
  endTime: "12:00",
});
const upcomingLater = makeEvent({
  id: 102,
  slug: "upcoming-later",
  name: "Upcoming Later",
  day: 1,
  startTime: "14:00",
  endTime: "16:00",
});
// 2027-01-15 11:00 IST == 2027-01-15T05:30:00Z
const mockNow = Date.parse("2027-01-15T05:30:00Z");
assert.equal(getLiveEventStatus(liveDuring, mockNow).state, "ongoing");
assert.equal(getLiveEventStatus(upcomingLater, mockNow).state, "upcoming");

const split = splitOngoingAndFeedEvents(
  [liveDuring, upcomingLater, hackathon],
  new Set(["hackathon"]),
  mockNow,
);
assert.deepEqual(split.ongoing.map((e) => e.slug), ["live-now", "hackathon"]);
assert.deepEqual(split.feed.map((e) => e.slug), ["upcoming-later"]);

const groups = groupFeedEventsByDay([upcomingLater, events[1]]);
assert.equal(groups.length, 2);
assert.equal(groups[0].isDayConfirmed, true);
assert.equal(groups[0].numeral, "Day I");
assert.equal(groups[1].isDayConfirmed, false);

console.log("timeline.test.ts: all assertions passed");
