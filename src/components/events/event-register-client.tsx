"use client";

import Link from "next/link";
import { useMemo, useState, type FormEvent } from "react";
import { AnimatePresence, motion, useReducedMotion } from "motion/react";
import {
  ArrowLeft,
  CheckCircle2,
  Flame,
  GraduationCap,
  Mail,
  MapPin,
  Phone,
  Plus,
  ScrollText,
  Sparkles,
  Trash2,
  User,
  Users,
} from "lucide-react";
import { useHouse } from "@/components/house-provider";
import { useEntitlements } from "@/components/auth-provider";
import {
  INPUT_LIMITS,
  cleanEmail,
  cleanText,
  cleanTyping,
  isValidEmail,
  isValidName,
  isValidPhone,
  normalizePhone,
  sanitizePhoneTyping,
} from "@/lib/input-safety";
import {
  houseFromValue,
  houseThemes,
  themeAttributeForHouse,
  type House,
} from "@/lib/houses";
import {
  categories,
  events,
  getEventBySlug,
  getEventsByCategory,
} from "@/lib/events-data";
import { GobletBackdrop, GobletChalice } from "./goblet-backdrop";

const EASE = [0.16, 1, 0.3, 1] as const;

interface SubmittedSlip {
  reference: string;
  eventName: string;
  eventVenue: string;
  taskLabel: string;
  leaderName: string;
  email: string;
  phone: string;
  college: string;
  participationMode: "Solo" | "Team";
  teamName?: string;
  teammates: string[];
  /** BIT Patna students register free of charge (no payment step). */
  feeWaived: boolean;
}

export function EventRegisterClient({
  initialEventSlug,
}: {
  initialEventSlug?: string;
}) {
  const { house: contextHouse } = useHouse();
  const { isEventFreeEligible } = useEntitlements();
  const activeHouse: House = houseFromValue(contextHouse) || "default";
  const theme = houseThemes[activeHouse];
  const reduced = useReducedMotion() === true;
  const resolvedInitial =
    (initialEventSlug && getEventBySlug(initialEventSlug)?.slug) ||
    events[0]?.slug ||
    "";

  const [selectedSlug, setSelectedSlug] = useState(resolvedInitial);
  const selectedEvent = useMemo(
    () => getEventBySlug(selectedSlug) ?? events[0],
    [selectedSlug],
  );

  const [fullName, setFullName] = useState("");
  const [email, setEmail] = useState("");
  const [phone, setPhone] = useState("");
  const [college, setCollege] = useState("BIT Patna");
  const [delegateId, setDelegateId] = useState("");
  const [teamToggle, setTeamToggle] = useState<"Solo" | "Team">("Team");
  const [teamName, setTeamName] = useState("");
  const [teammates, setTeammates] = useState<string[]>([""]);
  const [agreed, setAgreed] = useState(false);
  const [error, setError] = useState("");
  const [slip, setSlip] = useState<SubmittedSlip | null>(null);
  const [hoverCast, setHoverCast] = useState(false);

  const showTeamSection =
    selectedEvent.entryMode === "Team" ||
    selectedEvent.entryMode === "Duo" ||
    (selectedEvent.entryMode === "Solo / Team" && teamToggle === "Team");

  const addTeammate = () => {
    if (teammates.length >= 5) return;
    setTeammates((prev) => [...prev, ""]);
  };

  const removeTeammate = (index: number) => {
    setTeammates((prev) => prev.filter((_, idx) => idx !== index));
  };

  const updateTeammate = (index: number, value: string) => {
    setTeammates((prev) => prev.map((v, idx) => (idx === index ? value : v)));
  };

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault();
    setError("");

    // Events run on an external platform (e.g. the Hackathon on Unstop).
    if (selectedEvent.externalRegistrationUrl) {
      window.open(
        selectedEvent.externalRegistrationUrl,
        "_blank",
        "noopener,noreferrer",
      );
      return;
    }

    const trimmedName = cleanText(fullName, { max: INPUT_LIMITS.name });
    const trimmedEmail = cleanEmail(email);
    const trimmedPhone = normalizePhone(phone);
    const trimmedCollege = cleanText(college, { max: INPUT_LIMITS.college });
    const trimmedTeam = cleanText(teamName, { max: 60 });
    const cleanTeammates = teammates
      .map((t) => cleanText(t, { max: INPUT_LIMITS.name }))
      .filter(Boolean);

    if (!trimmedName || !trimmedEmail || !trimmedPhone || !trimmedCollege) {
      setError("Please fill in your name, email, phone, and college.");
      return;
    }
    if (!isValidName(trimmedName)) {
      setError("Please enter your full name.");
      return;
    }
    if (!isValidEmail(trimmedEmail)) {
      setError("Please enter a valid email address.");
      return;
    }
    if (!isValidPhone(trimmedPhone)) {
      setError("Please enter a valid 10–15 digit phone number.");
      return;
    }
    if (trimmedCollege.length < 2) {
      setError("Please enter your college or institution name.");
      return;
    }

    if (showTeamSection && trimmedTeam.length < 2) {
      setError("Please enter a team or squad name for this trial.");
      return;
    }
    if (showTeamSection && cleanTeammates.some((t) => !isValidName(t))) {
      setError("Please enter each teammate's full name.");
      return;
    }

    if (!agreed) {
      setError("Please confirm the Triwizard trial guidelines to continue.");
      return;
    }

    const hashSeed = `${selectedEvent.slug}-${trimmedEmail}-${Date.now()}`;
    let acc = 0;
    for (let i = 0; i < hashSeed.length; i++) {
      acc = (acc * 31 + hashSeed.charCodeAt(i)) % 9000;
    }

    setSlip({
      reference: `TW27-${1000 + acc}`,
      eventName: selectedEvent.name,
      eventVenue: selectedEvent.venue,
      taskLabel: selectedEvent.taskLabel,
      leaderName: trimmedName,
      email: trimmedEmail,
      phone: trimmedPhone,
      college: trimmedCollege,
      participationMode: showTeamSection ? "Team" : "Solo",
      teamName: showTeamSection ? trimmedTeam : undefined,
      teammates: showTeamSection ? cleanTeammates : [],
      feeWaived: isEventFreeEligible,
    });
  };

  return (
    <div
      className="relative min-h-screen overflow-x-clip bg-[#05060b] text-zinc-100 transition-colors duration-500"
      data-theme={themeAttributeForHouse(activeHouse)}
      data-house={activeHouse}
    >
      {/* Goblet fire burns pink inside the registration chamber */}
      <GobletBackdrop flameTone="pink" />

      <main className="relative z-10 mx-auto w-full max-w-4xl px-4 pb-24 pt-24 sm:px-8 sm:pt-28">
        {/* Top Back Navigation */}
        <motion.div
          initial={reduced ? false : { opacity: 0, y: -10 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.65, ease: EASE }}
          className="mb-6 flex items-center justify-between gap-3"
        >
          <Link
            href="/events"
            className="font-orbiter inline-flex items-center gap-2 rounded-full border border-white/12 bg-white/[0.03] px-4 py-2 text-[11px] font-medium uppercase tracking-[0.16em] text-zinc-300 transition-colors hover:border-brand-border hover:text-white"
          >
            <ArrowLeft size={14} className="text-fg-brand" />
            All Trials
          </Link>

          <span className="font-mono text-[10px] uppercase tracking-[0.22em] text-fg-brand">
            {theme.name} · Goblet Chamber
          </span>
        </motion.div>

        {/* Header with Realistic Pink Goblet Flame */}
        <motion.header
          initial={reduced ? false : { opacity: 0, y: 18 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.85, ease: EASE }}
          className="text-center"
        >
          <GobletChalice
            compact
            flameTone="pink"
            erupting={Boolean(slip) || hoverCast}
          />

          <span className="font-orbiter mt-3 inline-flex items-center gap-1.5 rounded-full border border-pink-400/35 bg-pink-500/15 px-3.5 py-1 text-[10px] font-semibold uppercase tracking-[0.22em] text-pink-200">
            <Flame size={12} className="text-pink-400" />
            Goblet Ignited · Pink Flame
          </span>

          <h1 className="font-harryp mt-3 text-[clamp(2.2rem,5.5vw,3.75rem)] font-normal leading-[1.08] tracking-[0.05em] text-zinc-100">
            Trial Registration
          </h1>

          <p className="mx-auto mt-2 max-w-xl text-xs leading-relaxed text-zinc-400 sm:text-sm">
            Select any Technika &apos;27 competition below to prepare your
            tournament parchment scroll. Official submission sync activates when
            the registration backend opens.
          </p>
        </motion.header>

        {/* Form OR Sealed Parchment Confirmation */}
        <AnimatePresence mode="wait">
          {slip ? (
            <motion.section
              key="slip"
              initial={
                reduced ? { opacity: 1 } : { opacity: 0, y: 20, scale: 0.97 }
              }
              animate={{ opacity: 1, y: 0, scale: 1 }}
              exit={{ opacity: 0 }}
              transition={{ duration: 0.65, ease: EASE }}
              className="mt-8 overflow-hidden rounded-3xl border border-pink-400/45 bg-gradient-to-b from-[#120d17]/95 to-[#07080e]/95 p-6 shadow-[0_24px_80px_rgba(236,72,153,0.22)] sm:p-10"
            >
              <div className="flex flex-col items-center text-center">
                <span className="flex h-14 w-14 items-center justify-center rounded-full border border-pink-400/50 bg-pink-500/15 text-pink-300 shadow-[0_0_26px_rgba(244,114,182,0.45)]">
                  <CheckCircle2 size={28} />
                </span>
                <span className="font-mono mt-4 text-xs uppercase tracking-[0.24em] text-pink-300">
                  Scroll Seal #{slip.reference}
                </span>
                <h2 className="mt-2 font-serif text-3xl text-zinc-100 sm:text-4xl">
                  Parchment Cast for {slip.eventName}
                </h2>
                <p className="mt-2 max-w-lg text-xs leading-relaxed text-zinc-300 sm:text-sm">
                  Registration UI preview captured locally. Backend persistence
                  will be connected shortly before tournament check-in.
                </p>
              </div>

              <div className="mt-7 grid gap-3 rounded-2xl border border-brand-border/50 bg-black/35 p-5 text-xs sm:grid-cols-2">
                <div>
                  <span className="block font-mono text-[10px] uppercase tracking-wider text-zinc-400">
                    Champion / Lead
                  </span>
                  <span className="font-medium text-zinc-100">
                    {slip.leaderName}
                  </span>
                </div>
                <div>
                  <span className="block font-mono text-[10px] uppercase tracking-wider text-zinc-400">
                    Institution
                  </span>
                  <span className="font-medium text-zinc-100">
                    {slip.college}
                  </span>
                </div>
                <div>
                  <span className="block font-mono text-[10px] uppercase tracking-wider text-zinc-400">
                    Selected Trial
                  </span>
                  <span className="font-medium text-fg-brand">
                    {slip.eventName} ({slip.taskLabel})
                  </span>
                </div>
                <div>
                  <span className="block font-mono text-[10px] uppercase tracking-wider text-zinc-400">
                    Arena Venue
                  </span>
                  <span className="font-medium text-zinc-100">
                    {slip.eventVenue}
                  </span>
                </div>
                <div>
                  <span className="block font-mono text-[10px] uppercase tracking-wider text-zinc-400">
                    Contact
                  </span>
                  <span className="font-medium text-zinc-100">
                    {slip.email} · {slip.phone}
                  </span>
                </div>
                {slip.teamName && (
                  <div>
                    <span className="block font-mono text-[10px] uppercase tracking-wider text-zinc-400">
                      Team ({slip.participationMode})
                    </span>
                    <span className="font-medium text-pink-300">
                      {slip.teamName}
                      {slip.teammates.length > 0
                        ? ` (+${slip.teammates.length} members)`
                        : ""}
                    </span>
                  </div>
                )}
              </div>

              <div className="mt-7 flex flex-wrap items-center justify-center gap-3">
                <button
                  type="button"
                  onClick={() => setSlip(null)}
                  className="font-orbiter cursor-pointer rounded-xl bg-brand px-5 py-3 text-xs font-semibold uppercase tracking-wider text-brand-on shadow-glow-brand transition-colors hover:bg-brand-hover"
                >
                  Register Another Trial
                </button>
                <Link
                  href="/events"
                  className="font-orbiter rounded-xl border border-brand-border bg-white/[0.04] px-5 py-3 text-xs font-semibold uppercase tracking-wider text-zinc-200 hover:border-brand"
                >
                  Return to Goblet Registry
                </Link>
              </div>
            </motion.section>
          ) : (
            <motion.form
              key="form"
              onSubmit={handleSubmit}
              initial={reduced ? { opacity: 1 } : { opacity: 0, y: 20 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.8, delay: 0.12, ease: EASE }}
              className="mt-8 overflow-hidden rounded-3xl border border-brand-border bg-gradient-to-b from-[#0f1018]/95 to-[#07080e]/95 p-6 shadow-[0_28px_80px_rgba(0,0,0,0.75)] sm:p-8"
            >
              {/* Step 1: Trial Selector */}
              <div className="border-b border-white/10 pb-6">
                <label
                  htmlFor="trial-select"
                  className="font-orbiter flex items-center gap-2 text-[11px] font-semibold uppercase tracking-[0.2em] text-fg-brand"
                >
                  <ScrollText size={14} />
                  1. Chosen Tournament Trial
                </label>

                <select
                  id="trial-select"
                  value={selectedEvent.slug}
                  onChange={(e) => {
                    // Only accept slugs that exist in the event registry.
                    if (!getEventBySlug(e.target.value)) return;
                    setSelectedSlug(e.target.value);
                    setError("");
                  }}
                  className="mt-3 w-full rounded-2xl border border-white/15 bg-[#060810] px-4 py-3.5 text-sm font-medium text-zinc-100 focus:border-brand focus:outline-none"
                >
                  {categories.map((cat) => (
                    <optgroup key={cat} label={`${cat} Trials`}>
                      {getEventsByCategory(cat).map((ev) => (
                        <option key={ev.slug} value={ev.slug}>
                          {ev.name} — {ev.venue} ({ev.entryMode})
                        </option>
                      ))}
                    </optgroup>
                  ))}
                </select>

                {/* Active Trial Snapshot */}
                <div className="mt-4 flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-brand-border/60 bg-brand-soft px-4 py-3 text-xs">
                  <div className="flex flex-wrap items-center gap-4 text-zinc-200">
                    <span className="inline-flex items-center gap-1.5">
                      <Sparkles size={13} className="text-fg-brand" />
                      {selectedEvent.taskLabel}
                    </span>
                    <span className="inline-flex items-center gap-1.5">
                      <MapPin size={13} className="text-fg-brand" />
                      {selectedEvent.venue}
                    </span>
                    <span className="inline-flex items-center gap-1.5">
                      <Users size={13} className="text-fg-brand" />
                      {selectedEvent.teamSizeHint}
                    </span>
                  </div>

                  {selectedEvent.entryMode === "Solo / Team" && (
                    <div className="flex items-center gap-1 rounded-lg border border-white/10 bg-black/40 p-1">
                      {(["Solo", "Team"] as const).map((m) => (
                        <button
                          key={m}
                          type="button"
                          onClick={() => setTeamToggle(m)}
                          className={`cursor-pointer rounded-md px-2.5 py-1 text-[10px] font-semibold uppercase tracking-wider transition-colors ${
                            teamToggle === m
                              ? "bg-brand text-brand-on"
                              : "text-zinc-400 hover:text-zinc-200"
                          }`}
                        >
                          {m}
                        </button>
                      ))}
                    </div>
                  )}
                </div>
              </div>

              {/* Step 2: Champion Details */}
              <div className="pt-6">
                <h2 className="font-orbiter flex items-center gap-2 text-[11px] font-semibold uppercase tracking-[0.2em] text-fg-brand">
                  <User size={14} />
                  2. Champion Scroll Details
                </h2>

                <div className="mt-4 grid gap-4 sm:grid-cols-2">
                  <div>
                    <label
                      htmlFor="champion-name"
                      className="mb-1.5 block text-xs font-medium text-zinc-300"
                    >
                      Full Name *
                    </label>
                    <div className="relative">
                      <User
                        size={14}
                        className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-zinc-500"
                      />
                      <input
                        id="champion-name"
                        type="text"
                        required
                        value={fullName}
                        onChange={(e) => setFullName(cleanTyping(e.target.value, INPUT_LIMITS.name))}
                        maxLength={INPUT_LIMITS.name}
                        placeholder="Enter your full name"
                        className="w-full rounded-xl border border-white/12 bg-black/40 py-3 pl-10 pr-4 text-sm text-zinc-100 placeholder:text-zinc-600 focus:border-brand focus:outline-none"
                      />
                    </div>
                  </div>

                  <div>
                    <label
                      htmlFor="champion-email"
                      className="mb-1.5 block text-xs font-medium text-zinc-300"
                    >
                      Email Address *
                    </label>
                    <div className="relative">
                      <Mail
                        size={14}
                        className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-zinc-500"
                      />
                      <input
                        id="champion-email"
                        type="email"
                        required
                        value={email}
                        onChange={(e) => setEmail(cleanTyping(e.target.value, INPUT_LIMITS.email))}
                        maxLength={INPUT_LIMITS.email}
                        placeholder="you@bitmesra.ac.in"
                        className="w-full rounded-xl border border-white/12 bg-black/40 py-3 pl-10 pr-4 text-sm text-zinc-100 placeholder:text-zinc-600 focus:border-brand focus:outline-none"
                      />
                    </div>
                  </div>

                  <div>
                    <label
                      htmlFor="champion-phone"
                      className="mb-1.5 block text-xs font-medium text-zinc-300"
                    >
                      Phone / WhatsApp *
                    </label>
                    <div className="relative">
                      <Phone
                        size={14}
                        className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-zinc-500"
                      />
                      <input
                        id="champion-phone"
                        type="tel"
                        required
                        value={phone}
                        onChange={(e) => setPhone(sanitizePhoneTyping(e.target.value))}
                        placeholder="+91 98XXXXXXXX"
                        className="w-full rounded-xl border border-white/12 bg-black/40 py-3 pl-10 pr-4 text-sm text-zinc-100 placeholder:text-zinc-600 focus:border-brand focus:outline-none"
                      />
                    </div>
                  </div>

                  <div>
                    <label
                      htmlFor="champion-college"
                      className="mb-1.5 block text-xs font-medium text-zinc-300"
                    >
                      College / Institution *
                    </label>
                    <div className="relative">
                      <GraduationCap
                        size={14}
                        className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-zinc-500"
                      />
                      <input
                        id="champion-college"
                        type="text"
                        required
                        value={college}
                        onChange={(e) => setCollege(cleanTyping(e.target.value, INPUT_LIMITS.college))}
                        maxLength={INPUT_LIMITS.college}
                        placeholder="BIT Patna"
                        className="w-full rounded-xl border border-white/12 bg-black/40 py-3 pl-10 pr-4 text-sm text-zinc-100 placeholder:text-zinc-600 focus:border-brand focus:outline-none"
                      />
                    </div>
                  </div>
                </div>

                <div className="mt-4">
                  <label
                    htmlFor="champion-id"
                    className="mb-1.5 block text-xs font-medium text-zinc-300"
                  >
                    Roll Number / Delegate ID (Optional)
                  </label>
                  <input
                    id="champion-id"
                    type="text"
                    value={delegateId}
                    onChange={(e) =>
                      setDelegateId(e.target.value.replace(/[^A-Za-z0-9-]/g, "").slice(0, 32))
                    }
                    maxLength={32}
                    placeholder="e.g. BTECH/25XXX/23"
                    className="w-full rounded-xl border border-white/12 bg-black/40 px-4 py-3 text-sm text-zinc-100 placeholder:text-zinc-600 focus:border-brand focus:outline-none"
                  />
                </div>
              </div>

              {/* Conditional Step 3: Team / Squad Roster */}
              <AnimatePresence initial={false}>
                {showTeamSection && (
                  <motion.div
                    initial={
                      reduced ? { opacity: 1 } : { opacity: 0, height: 0 }
                    }
                    animate={{ opacity: 1, height: "auto" }}
                    exit={reduced ? { opacity: 0 } : { opacity: 0, height: 0 }}
                    transition={{ duration: 0.35, ease: EASE }}
                    className="mt-6 overflow-hidden border-t border-white/10 pt-6"
                  >
                    <h2 className="font-orbiter flex items-center gap-2 text-[11px] font-semibold uppercase tracking-[0.2em] text-fg-brand">
                      <Users size={14} />
                      3. Squad / Team Roster
                    </h2>

                    <div className="mt-4">
                      <label
                        htmlFor="team-name"
                        className="mb-1.5 block text-xs font-medium text-zinc-300"
                      >
                        Team / Squad Name *
                      </label>
                      <input
                        id="team-name"
                        type="text"
                        value={teamName}
                        onChange={(e) => setTeamName(cleanTyping(e.target.value, 60))}
                        maxLength={60}
                        placeholder="e.g. Order of the Byte"
                        className="w-full rounded-xl border border-white/12 bg-black/40 px-4 py-3 text-sm text-zinc-100 placeholder:text-zinc-600 focus:border-brand focus:outline-none"
                      />
                    </div>

                    <div className="mt-4 space-y-2.5">
                      <div className="flex items-center justify-between">
                        <span className="text-xs font-medium text-zinc-300">
                          Additional Team Members
                        </span>
                        {teammates.length < 5 && (
                          <button
                            type="button"
                            onClick={addTeammate}
                            className="inline-flex cursor-pointer items-center gap-1 text-xs font-medium text-fg-brand hover:underline"
                          >
                            <Plus size={13} /> Add Member
                          </button>
                        )}
                      </div>

                      {teammates.map((member, idx) => (
                        <div key={idx} className="flex items-center gap-2">
                          <input
                            type="text"
                            value={member}
                            onChange={(e) =>
                              updateTeammate(idx, cleanTyping(e.target.value, INPUT_LIMITS.name))
                            }
                            maxLength={INPUT_LIMITS.name}
                            placeholder={`Teammate ${idx + 1} full name`}
                            className="w-full rounded-xl border border-white/12 bg-black/40 px-4 py-2.5 text-sm text-zinc-100 placeholder:text-zinc-600 focus:border-brand focus:outline-none"
                          />
                          {teammates.length > 1 && (
                            <button
                              type="button"
                              aria-label="Remove member"
                              onClick={() => removeTeammate(idx)}
                              className="flex h-10 w-10 shrink-0 cursor-pointer items-center justify-center rounded-xl border border-white/10 bg-white/[0.03] text-zinc-400 hover:border-red-400/40 hover:text-red-300"
                            >
                              <Trash2 size={14} />
                            </button>
                          )}
                        </div>
                      ))}
                    </div>
                  </motion.div>
                )}
              </AnimatePresence>

              {/* Agreement & Submit */}
              <div className="mt-6 border-t border-white/10 pt-6">
                <label className="flex cursor-pointer items-start gap-3 text-xs leading-relaxed text-zinc-300">
                  <input
                    type="checkbox"
                    checked={agreed}
                    onChange={(e) => setAgreed(e.target.checked)}
                    className="mt-0.5 h-4 w-4 accent-pink-500"
                  />
                  <span>
                    I confirm my details are accurate and understand that{" "}
                    <strong className="text-fg-brand">
                      {selectedEvent.name}
                    </strong>{" "}
                    requires valid college ID verification at the venue (
                    {selectedEvent.venue}).
                  </span>
                </label>

                {error && (
                  <p
                    role="alert"
                    className="mt-4 rounded-xl border border-red-400/40 bg-red-500/10 px-4 py-2.5 text-xs text-red-200"
                  >
                    {error}
                  </p>
                )}

                <div className="mt-6 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                  <span className="font-mono text-[10px] uppercase tracking-wider text-zinc-500">
                    Backend sync pending · Scroll preview active
                  </span>

                  <button
                    type="submit"
                    onMouseEnter={() => setHoverCast(true)}
                    onMouseLeave={() => setHoverCast(false)}
                    className="font-orbiter inline-flex cursor-pointer items-center justify-center gap-2 rounded-xl bg-brand px-6 py-3.5 text-xs font-semibold uppercase tracking-[0.16em] text-brand-on shadow-[0_0_28px_rgba(236,72,153,0.4)] transition-all hover:-translate-y-0.5 hover:bg-brand-hover"
                  >
                    <Flame size={15} className="text-pink-200" />
                    Cast Name Into Goblet
                  </button>
                </div>
              </div>
            </motion.form>
          )}
        </AnimatePresence>
      </main>
    </div>
  );
}
