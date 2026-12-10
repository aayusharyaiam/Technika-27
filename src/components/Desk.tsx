"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  useEffect,
  useRef,
  useState,
  type ChangeEvent,
  type PointerEvent,
  type ReactNode,
} from "react";
import type { User } from "@supabase/supabase-js";
import {
  ArrowDown,
  ArrowLeft,
  ArrowUpRight,
  BookOpen,
  Check,
  Feather,
  LockKeyhole,
  LogOut,
  RotateCcw,
  ScrollText,
  Shield,
  ShieldCheck,
  X,
} from "lucide-react";
import { festival } from "@/lib/festival";
import { getSupabase } from "@/lib/supabase/client";
import {
  alumniIntegrations,
  readAlumniProfile,
  type AlumniDraft,
  type AlumniProfileResult,
} from "@/lib/alumni-registry";
import { INPUT_LIMITS, cleanTyping, sanitizePhoneTyping } from "@/lib/input-safety";
import { useAuth } from "@/components/auth-provider";
import { Ink, Rise, Sheet } from "./Ink";

const FOLIO =
  "flex justify-between gap-3 font-jakarta text-[10px] font-semibold uppercase tracking-[0.22em] text-[#e6cfab]";
const KICKER =
  "font-jakarta text-[11px] font-semibold uppercase tracking-[0.22em] text-[#f0dab4]";
const INPUT =
  "w-full rounded-lg border border-[#e6c99b]/30 bg-[#291b10]/85 px-3.5 py-2.5 font-jakarta text-[15px] text-[#faf2e1] outline-none transition placeholder:text-[#ccb48f]/65 focus:border-[#f2d6a2] focus:bg-[#332216] disabled:opacity-60 read-only:bg-[#24170e]/65 read-only:text-[#e6d2b0]";

function Seal({ size = 64 }: { size?: number }) {
  return (
    <span
      aria-hidden
      className={`font-[family-name:var(--font-hand)] grid shrink-0 place-items-center rounded-full bg-[radial-gradient(circle_at_35%_30%,#8e2422,#3a0709_80%)] leading-none text-[#f4dcc0] shadow-[0_3px_8px_rgba(0,0,0,.5),inset_0_-3px_6px_rgba(0,0,0,.35)] ${
        size <= 36 ? "text-xs" : "text-xl"
      }`}
      style={{ width: size, height: size }}
    >
      T’27
    </span>
  );
}

function getCountdownParts() {
  const diff = Math.max(0, new Date(festival.start).getTime() - Date.now());
  const totalSeconds = Math.floor(diff / 1000);
  return [
    { value: Math.floor(totalSeconds / 86400), label: "Days" },
    { value: Math.floor(totalSeconds / 3600) % 24, label: "Hours" },
    { value: Math.floor(totalSeconds / 60) % 60, label: "Mins" },
    { value: totalSeconds % 60, label: "Secs" },
  ];
}

function ReunionCountdown() {
  const [parts, setParts] = useState<ReturnType<typeof getCountdownParts> | null>(
    null,
  );

  useEffect(() => {
    const sync = () => setParts(getCountdownParts());
    const initial = window.setTimeout(sync, 0);
    const id = window.setInterval(sync, 1000);
    return () => {
      window.clearTimeout(initial);
      window.clearInterval(id);
    };
  }, []);

  return (
    <div
      aria-label="Countdown to Technika '27"
      className="rounded-2xl border border-brand-border/60 bg-[#0b0d15]/80 px-5 py-4 backdrop-blur-[4px]"
    >
      <p className="font-jakarta text-[10px] font-semibold uppercase tracking-[0.24em] text-fg-brand">
        Until our paths cross again
      </p>

      <div className="mt-3 grid grid-cols-4 gap-2 sm:gap-3">
        {(
          parts ?? [
            { value: null, label: "Days" },
            { value: null, label: "Hours" },
            { value: null, label: "Mins" },
            { value: null, label: "Secs" },
          ]
        ).map((unit) => (
          <div
            key={unit.label}
            className="rounded-xl border border-white/[0.08] bg-black/35 px-2 py-2.5 text-center transition-colors hover:border-brand-border/60"
          >
            <span className="block font-cinzel text-2xl font-medium tracking-tight text-fg-brand tabular-nums sm:text-[1.65rem]">
              {unit.value === null ? "--" : String(unit.value).padStart(2, "0")}
            </span>
            <small className="mt-0.5 block font-jakarta text-[9.5px] uppercase tracking-[0.18em] text-zinc-400">
              {unit.label}
            </small>
          </div>
        ))}
      </div>

      <p className="mt-3 font-jakarta text-[10px] uppercase tracking-[0.2em] text-zinc-400">
        {festival.dateLabel} · {festival.location}
      </p>
    </div>
  );
}

function trackCardSpot(e: PointerEvent<HTMLElement>) {
  if (e.pointerType !== "mouse") return;
  const r = e.currentTarget.getBoundingClientRect();
  e.currentTarget.style.setProperty("--mx", `${e.clientX - r.left}px`);
  e.currentTarget.style.setProperty("--my", `${e.clientY - r.top}px`);
}

function Field({
  id,
  label,
  locked,
  full,
  hint,
  children,
}: {
  id: string;
  label: string;
  locked?: string;
  full?: boolean;
  hint?: string;
  children: ReactNode;
}) {
  return (
    <div className={full ? "sm:col-span-2" : ""}>
      <div className="mb-1.5 flex items-center justify-between text-xs">
        <label
          htmlFor={id}
          className="font-jakarta text-[11.5px] font-semibold tracking-wide text-[#f4e4c7]"
        >
          {label}
        </label>
        {locked && (
          <small className="inline-flex items-center gap-1 font-jakarta text-[10.5px] text-[#dec59c]">
            <LockKeyhole size={10} />
            {locked}
          </small>
        )}
      </div>
      {children}
      {hint && (
        <p
          id={`${id}-note`}
          className="mt-1.5 font-jakarta text-[11.5px] text-[#dec59c]"
        >
          {hint}
        </p>
      )}
    </div>
  );
}

function LetterPreview({
  name,
  onClose,
}: {
  name: string | null;
  onClose: () => void;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const d = ref.current;
    if (!d || name === null) return;
    if (!d.open) d.showModal();
    return () => {
      if (d.open) d.close();
    };
  }, [name]);

  return (
    <dialog
      ref={ref}
      onClose={onClose}
      aria-label="Acceptance letter preview"
      aria-describedby="alumni-letter-disclaimer"
      data-lenis-prevent
      className="m-auto max-h-[90vh] w-[min(92vw,36rem)] overflow-y-auto bg-transparent p-3 backdrop:bg-black/75"
    >
      {name !== null && (
        <Sheet className="p-7 text-center text-[#eadbc0] sm:p-10">
          <button
            type="button"
            aria-label="Close letter preview"
            onClick={() => ref.current?.close()}
            className="absolute right-4 top-4 rounded-full p-1.5 text-[#f2ddb8] transition hover:bg-white/10"
          >
            <X size={20} />
          </button>
          <p className="font-jakarta text-[10.5px] font-semibold tracking-[0.2em] text-[#e6cfab]">
            TECHNIKA ’27 · ALUMNI AFFAIRS · BIT PATNA
          </p>
          <p className={`mt-6 ${KICKER}`}>An invitation to return</p>
          <h2 className="mt-2 font-serif text-4xl leading-tight text-[#faf2e1] sm:text-5xl">
            Your next chapter <em className="text-[#f4cf8d]">awaits.</em>
          </h2>
          <p className="mt-6 text-left font-serif text-lg text-[#faf2e1]">
            Dear {name || "old friend"},
          </p>
          <p className="mt-3 text-left font-serif text-[17px] leading-relaxed text-[#eadbc0]">
            Some doors never truly close. Beyond them live the friendships,
            discoveries, and little moments of magic that made these halls
            yours.
          </p>
          <p className="mt-3 text-left font-serif text-[17px] leading-relaxed text-[#eadbc0]">
            We look forward to welcoming you back to Technika ’27. Your story
            belongs among the stories that brought us here.
          </p>
          <p className="mx-auto mt-6 w-fit -rotate-3 border-2 border-[#f2a69c]/75 px-3 py-1 font-jakarta text-[11px] font-semibold tracking-widest text-[#f8c6be]">
            PREVIEW · NOT VERIFIED
          </p>
          <p
            id="alumni-letter-disclaimer"
            className="mt-4 font-jakarta text-[11px] text-[#dec59c]"
          >
            Visual preview only. Official alumni registry submissions will
            connect once portal verification opens.
          </p>
          <div className="mt-6 flex items-end justify-between text-left text-[#eadbc0]">
            <div className="text-sm">
              <span className="block text-[#dec59c]">Until we meet again,</span>
              <strong className="block font-cinzel text-lg font-medium text-[#faf2e1]">
                Technika ’27
              </strong>
              <small className="text-[#dec59c]">The alumni chapter</small>
            </div>
            <Seal />
          </div>
        </Sheet>
      )}
    </dialog>
  );
}

function RegistrationParchment({
  user,
  authLoading,
}: {
  user: User | null;
  authLoading: boolean;
}) {
  const [profile, setProfile] = useState<
    AlumniProfileResult | { status: "loading" | "guest" }
  >(() => ({
    status: user ? "loading" : "guest",
  }));
  const [attempt, setAttempt] = useState(0);
  const [draft, setDraft] = useState<AlumniDraft>({
    name: "",
    yearOfPassing: "",
    phone: "",
    email: "",
    size: "",
  });
  const [previewName, setPreviewName] = useState<string | null>(null);
  const userId = user?.id;

  useEffect(() => {
    if (!userId) return;
    const controller = new AbortController();
    void readAlumniProfile(userId, controller.signal).then((result) => {
      if (!controller.signal.aborted) setProfile(result);
    });
    return () => controller.abort();
  }, [userId, attempt]);

  const savedName =
    profile.status === "ready" ? profile.profile.full_name || "" : "";
  const savedPhone =
    profile.status === "ready" ? profile.profile.phone || "" : "";
  const savedEmail = user?.email || "";
  const loading = authLoading || profile.status === "loading";
  const update = (e: ChangeEvent<HTMLInputElement | HTMLSelectElement>) => {
    const { name, value } = e.currentTarget;
    const safe =
      name === "yearOfPassing" ? value.replace(/\D/g, "").slice(0, 4)
      : name === "phone" ? sanitizePhoneTyping(value)
      : name === "size" ? (alumniIntegrations.merchandise.sizes as readonly string[]).includes(value) ? value : ""
      : cleanTyping(value, name === "email" ? INPUT_LIMITS.email : INPUT_LIMITS.name);
    if (!(name in draft)) return;
    setDraft((current) => ({ ...current, [name]: safe }));
  };
  const retry = () => {
    setProfile({ status: "loading" });
    setAttempt((n) => n + 1);
  };

  return (
    <>
      <Sheet className="p-6 text-[#eadbc0] sm:p-10">
        <section aria-labelledby="alumni-desk-title">
          <div className={FOLIO}>
            <span className="inline-flex items-center gap-1.5">
              <Feather size={13} /> THE REGISTRATION PARCHMENT
            </span>
            <span>II / XXVII</span>
          </div>
          <div className="mt-5 flex items-start justify-between gap-4">
            <div>
              <p className={KICKER}>Write the next chapter</p>
              <Ink
                as="h2"
                className="mt-1 font-serif text-4xl leading-tight text-[#faf2e1] sm:text-5xl"
              >
                Leave your mark.
              </Ink>
            </div>
            <ScrollText
              size={32}
              strokeWidth={1}
              aria-hidden
              className="shrink-0 text-[#f0dab4]/70"
            />
          </div>
          <Ink
            as="p"
            delay={0.3}
            speed={0.018}
            className="mt-3 font-serif text-[17px] leading-relaxed text-[#eadbc0]"
          >
            A ledger for familiar names and returning builders. Preview your
            invitation details below ahead of the alumni opening.
          </Ink>
          <p id="alumni-preview-description" className="sr-only">
            Registration preview form
          </p>

          <div
            role="status"
            className="mt-5 flex flex-wrap items-center gap-2 rounded-lg border border-[#e6c99b]/25 bg-[#291b10]/70 px-3.5 py-2.5 font-jakarta text-[12.5px] text-[#f0dfc2]"
          >
            {loading ? (
              <>
                <ShieldCheck size={15} className="shrink-0 text-[#f3d9a4]" />
                <span>Reading your account ledger…</span>
              </>
            ) : profile.status === "ready" ? (
              <>
                <Check size={15} className="shrink-0 text-[#9ae6b4]" />
                <span>
                  Account details pre-filled cleanly in read-only mode.
                </span>
              </>
            ) : profile.status === "unavailable" ? (
              <>
                <BookOpen size={15} className="shrink-0 text-[#f3d9a4]" />
                <span>Unable to sync saved profile right now.</span>
                <button
                  type="button"
                  onClick={retry}
                  className="inline-flex items-center gap-1 font-medium text-[#faf2e1] underline"
                >
                  <RotateCcw size={13} />
                  Retry
                </button>
              </>
            ) : profile.status === "missing" ? (
              <>
                <BookOpen size={15} className="shrink-0 text-[#f3d9a4]" />
                <span>
                  No saved profile record yet — explore the draft preview below.
                </span>
              </>
            ) : (
              <>
                <LockKeyhole size={15} className="shrink-0 text-[#f3d9a4]" />
                <span>
                  Sign in to pre-fill your profile, or explore the preview.
                </span>
              </>
            )}
          </div>

          <form
            aria-label="Alumni registration preview"
            aria-describedby="alumni-preview-description alumni-integration-notice"
            aria-busy={loading}
            onSubmit={(e) => e.preventDefault()}
            className="mt-6"
          >
            <div className="grid gap-4 sm:grid-cols-2">
              <Field
                id="alumni-name"
                label="Full Name"
                full
                locked={savedName ? "Profile record" : undefined}
              >
                <input
                  id="alumni-name"
                  name="name"
                  autoComplete="name"
                  placeholder="As you would sign a letter"
                  maxLength={INPUT_LIMITS.name}
                  value={savedName || draft.name}
                  onChange={update}
                  readOnly={Boolean(savedName)}
                  disabled={loading}
                  required
                  className={INPUT}
                />
              </Field>
              <Field id="alumni-year" label="Year of Graduation">
                <input
                  id="alumni-year"
                  name="yearOfPassing"
                  type="text"
                  inputMode="numeric"
                  pattern="[0-9]{4}"
                  maxLength={4}
                  autoComplete="off"
                  placeholder="Your graduating year"
                  title="Enter a four-digit year"
                  value={draft.yearOfPassing}
                  onChange={update}
                  disabled={loading}
                  required
                  className={INPUT}
                />
              </Field>
              <Field
                id="alumni-phone"
                label="Contact Number"
                locked={savedPhone ? "Profile" : undefined}
              >
                <input
                  id="alumni-phone"
                  name="phone"
                  type="tel"
                  inputMode="numeric"
                  autoComplete="tel"
                  pattern="[0-9+\-\s]+"
                  maxLength={15}
                  placeholder="e.g. +91 98765 43210"
                  title="Enter a valid phone number (digits only)"
                  value={savedPhone || draft.phone}
                  onChange={update}
                  readOnly={Boolean(savedPhone)}
                  disabled={loading}
                  required
                  className={INPUT}
                />
              </Field>
              <Field
                id="alumni-email"
                label="Email Address"
                full
                locked={savedEmail ? "Account record" : undefined}
              >
                <input
                  id="alumni-email"
                  name="email"
                  type="email"
                  autoComplete="email"
                  placeholder="For future owl post"
                  maxLength={INPUT_LIMITS.email}
                  value={savedEmail || draft.email}
                  onChange={update}
                  readOnly={Boolean(savedEmail)}
                  disabled={loading}
                  required
                  className={INPUT}
                />
              </Field>
              <Field
                id="alumni-size"
                label="Merchandise Size"
                full
                hint={alumniIntegrations.merchandise.message}
              >
                <select
                  id="alumni-size"
                  name="size"
                  value={draft.size}
                  onChange={update}
                  disabled={loading}
                  aria-describedby="alumni-size-note"
                  className={INPUT}
                >
                  <option value="" className="bg-[#24170e] text-[#faf2e1]">
                    Choose your size
                  </option>
                  {alumniIntegrations.merchandise.sizes.map((s) => (
                    <option
                      key={s}
                      value={s}
                      className="bg-[#24170e] text-[#faf2e1]"
                    >
                      {s}
                    </option>
                  ))}
                </select>
              </Field>
            </div>
            <button
              type="submit"
              disabled
              aria-describedby="alumni-integration-notice"
              className="mt-6 flex w-full cursor-not-allowed items-center justify-center gap-3 rounded-full bg-[linear-gradient(180deg,#8b1d20,#3a0709)] px-5 py-3 font-jakarta text-[12px] font-semibold tracking-[0.16em] text-[#f4dcc0] opacity-85"
            >
              <Seal size={30} />
              <span>SEAL MY REGISTRATION</span>
              <LockKeyhole size={15} aria-hidden />
            </button>
          </form>

          <div
            id="alumni-integration-notice"
            className="mt-4 flex gap-3 font-jakarta text-[11.5px] leading-relaxed text-[#dec59c]"
          >
            <LockKeyhole size={14} aria-hidden className="mt-0.5 shrink-0" />
            <div>
              <p>{alumniIntegrations.registration.message}</p>
              <p className="mt-1">{alumniIntegrations.payment.message}</p>
            </div>
          </div>
          <button
            type="button"
            disabled={loading}
            onClick={() =>
              setPreviewName(savedName || draft.name.trim() || "old friend")
            }
            className="mt-5 inline-flex items-center gap-2 rounded-full border border-[#e6c99b]/40 bg-[#291b10]/65 px-4 py-2 font-jakarta text-[12.5px] font-medium text-[#faf2e1] transition hover:border-[#f2d6a2] hover:bg-[#332216] disabled:opacity-50"
          >
            <ScrollText size={15} />
            Preview acceptance letter
            <ArrowUpRight size={14} />
          </button>
          <p className="mt-4 font-jakarta text-[11px] text-[#dec59c]">
            Draft preview only — entries are kept local until registration
            opens.
          </p>
        </section>
      </Sheet>
      <LetterPreview name={previewName} onClose={() => setPreviewName(null)} />
    </>
  );
}

export function AlumniDesk() {
  const { user, loading } = useAuth();
  const router = useRouter();
  const [signingOut, setSigningOut] = useState(false);
  const [authFeedback, setAuthFeedback] = useState("");

  const signOut = async () => {
    if (signingOut) return;
    setSigningOut(true);
    setAuthFeedback("");
    try {
      const client = getSupabase();
      if (!client)
        throw new Error(
          "The account service is unavailable. Please try again.",
        );
      const { error } = await client.auth.signOut();
      if (error) throw error;
      router.refresh();
    } catch (error) {
      setAuthFeedback(
        error instanceof Error
          ? error.message
          : "Could not sign out. Please try again.",
      );
    } finally {
      setSigningOut(false);
    }
  };

  return (
    <div
      data-testid="alumni-registry"
      onPointerMove={trackCardSpot}
      className="mx-auto max-w-6xl px-5 pb-8 sm:px-8"
    >
      <header className="mx-auto max-w-2xl pt-28 text-center sm:pt-36">
        <Rise className="mx-auto grid h-14 w-14 place-items-center rounded-full border border-brand-border bg-brand-soft text-fg-brand shadow-[0_0_32px_-8px_var(--brand)]">
          <Shield size={24} strokeWidth={1.2} />
        </Rise>

        <Rise
          delay={0.08}
          className="mt-6 flex items-center justify-center gap-3"
        >
          <span className="h-px w-8 bg-gradient-to-r from-transparent to-brand/60" />
          <p className="font-jakarta text-[11px] font-semibold uppercase tracking-[0.28em] text-fg-brand">
            Technika ’27 · BIT Patna · Alumni Affairs
          </p>
          <span className="h-px w-8 bg-gradient-to-l from-transparent to-brand/60" />
        </Rise>

        <h1 className="mt-4 font-cinzel text-[clamp(2.2rem,5.2vw,4rem)] font-medium leading-[1.08] tracking-[0.02em] text-[#f7f2e7]">
          <Ink as="span" delay={0.15}>
            The Alumni
          </Ink>{" "}
          <Ink
            as="span"
            delay={0.4}
            className="font-serif italic font-medium text-fg-brand"
          >
            Registry
          </Ink>
        </h1>

        <Ink
          as="p"
          delay={0.65}
          className="mx-auto mt-4 max-w-md font-jakarta text-[15px] leading-[1.7] text-zinc-300/90 sm:text-[16px]"
        >
          Return to the halls that remember your craft — preview your letter and
          reunite with BIT Patna.
        </Ink>
      </header>

      <Rise className="mt-10 flex flex-wrap items-center justify-between gap-3 border-y border-white/[0.1] py-3.5 font-jakarta text-xs">
        <Link
          href="/"
          className="inline-flex items-center gap-1.5 text-zinc-300 transition-colors hover:text-fg-brand"
        >
          <ArrowLeft size={13} />
          Return to the castle
        </Link>
        <span className="hidden text-[10.5px] font-semibold uppercase tracking-[0.24em] text-zinc-400 md:block">
          The Hall of Legacies · Volume XXVII
        </span>
        <div className="flex items-center gap-3 text-zinc-300">
          {loading ? (
            <span role="status" className="text-zinc-400">
              Checking account…
            </span>
          ) : user ? (
            <>
              <span className="inline-flex items-center gap-1.5 text-fg-brand">
                <ShieldCheck size={13} />
                Signed in
              </span>
              <button
                type="button"
                onClick={signOut}
                disabled={signingOut}
                className="inline-flex items-center gap-1.5 transition-colors hover:text-fg-brand disabled:opacity-50"
              >
                <LogOut size={13} />
                {signingOut ? "Signing out…" : "Sign out"}
              </button>
            </>
          ) : (
            <Link
              href="/login"
              className="inline-flex items-center gap-1.5 transition-colors hover:text-fg-brand"
            >
              <LockKeyhole size={13} />
              Sign in
            </Link>
          )}
        </div>
      </Rise>
      {authFeedback && (
        <p role="status" className="mt-3 font-jakarta text-sm text-[#ff9aa8]">
          {authFeedback}
        </p>
      )}

      <div className="mt-10 grid items-start gap-8 lg:grid-cols-2 lg:gap-10">
        <div>
          <Sheet className="p-6 text-[#eadbc0] sm:p-10">
            <div className={FOLIO}>
              <span>BY OWL POST · FOR OLD FRIENDS</span>
              <span>I / XXVII</span>
            </div>
            <span aria-hidden className="mt-5 block text-3xl text-[#f0dab4]">
              ✧
            </span>
            <p className={`mt-2 ${KICKER}`}>A letter from your alma mater</p>
            <Ink
              as="h2"
              delay={0.2}
              className="mt-2 font-serif text-4xl leading-tight text-[#faf2e1] sm:text-5xl"
            >
              A place in these halls. Always yours.
            </Ink>
            <Ink
              as="p"
              delay={0.55}
              speed={0.018}
              className="mt-5 font-serif text-xl font-medium text-[#faf2e1]"
            >
              Dear old friend,
            </Ink>
            <Ink
              as="p"
              delay={0.7}
              speed={0.018}
              className="mt-3 font-serif text-[17.5px] leading-relaxed text-[#eadbc0]"
            >
              These halls still hold the late-night builds, friendships, and
              breakthroughs that shaped Technika. As a new chapter opens at BIT
              Patna, we welcome you back to reconnect and inspire the next
              batch.
            </Ink>
            <Ink
              as="p"
              delay={1.4}
              speed={0.03}
              className="mt-5 border-l-2 border-[#e6c99b]/45 pl-4 font-serif text-lg italic text-[#f2ddb8]"
            >
              “Once part of the story. Always part of the magic.”
            </Ink>
            <div className="mt-7 flex items-end justify-between gap-4">
              <div className="text-sm text-[#eadbc0]">
                <span className="block font-serif text-[#dec59c]">
                  With fond memories,
                </span>
                <strong className="block font-cinzel text-lg font-medium text-[#faf2e1]">
                  Technika ’27
                </strong>
                <small className="font-jakarta text-[11px] text-[#dec59c]">
                  The alumni chapter · BIT Patna
                </small>
              </div>
              <Seal />
            </div>
            <div className="mt-6 h-px bg-gradient-to-r from-transparent via-[#e6c99b]/35 to-transparent" />
            <Link
              href="#memories"
              className="mt-5 inline-flex items-center gap-2 font-jakarta text-[12.5px] font-medium text-[#f2ddb8] underline-offset-4 transition-colors hover:text-white hover:underline"
            >
              <BookOpen size={15} />
              Open the Pensieve
              <ArrowDown size={14} />
            </Link>
            <span
              aria-hidden
              className="absolute -bottom-3 right-8 h-16 w-16 rounded-full border-[5px] border-[#e6c99b]/15"
            />
          </Sheet>

          <Rise className="mt-6">
            <ReunionCountdown />
          </Rise>
        </div>

        {/* Keying the private draft/letter scope clears it on sign-out or account change. */}
        <RegistrationParchment
          key={user?.id || "guest"}
          user={user}
          authLoading={loading}
        />
      </div>
    </div>
  );
}
