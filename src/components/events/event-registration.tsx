"use client";

import Link from "next/link";
import { createContext, useContext, useEffect, useState, type ReactNode } from "react";
import { Check, Flame } from "lucide-react";
import { useAuth } from "@/components/auth-provider";
import { isEmailConfirmed } from "@/lib/auth/session-state";
import { readProfile } from "@/lib/profile";
import { getRegistrationStatus, registerForEvent, type Entry, type Registration, type RegistrationStatus } from "@/lib/event-registration";
import type { EventData } from "@/lib/events-data";
import { isValidName, isValidPhone, normalizePhone } from "@/lib/input-safety";
import { RegistrationForm, type Contact } from "./registration-form";
import styles from "./events-experience.module.css";

/** Automatic tries before "Try again" is shown. */
const LOAD_TRIES = 3;

const RegistrationContext = createContext<{
  data: RegistrationStatus | null;
  signedOut: boolean;
  email: string;
  /** Saved at signup, used so solo events don't ask again. */
  contact: Contact;
  register: (slug: string, details?: Registration) => Promise<void>;
  failed: boolean;
  retry: () => void;
}>({ data: null, failed: false, retry: () => {}, signedOut: false, email: "", contact: { name: "", phone: "", college: "" }, register: async () => {} });

export function EventRegistrationProvider({ children }: { children: ReactNode }) {
  const { user, loading } = useAuth();
  const userId = user && isEmailConfirmed(user) ? user.id : null;
  const meta = user?.user_metadata;
  const defaultContact = {
    name: String(meta?.full_name || meta?.display_name || meta?.name || ""),
    phone: String(meta?.phone || ""),
    college: String(meta?.college || ""),
  };

  return (
    <RegistrationSession key={userId ?? "visitor"} userId={userId} email={user?.email ?? ""} checkingAccount={loading} defaultContact={defaultContact}>
      {children}
    </RegistrationSession>
  );
}

function RegistrationSession({ userId, email, checkingAccount, defaultContact, children }: {
  userId: string | null;
  email: string;
  checkingAccount: boolean;
  defaultContact: Contact;
  children: ReactNode;
}) {
  const [data, setData] = useState<RegistrationStatus | null>(null);
  const [profile, setProfile] = useState<Partial<Contact>>({});
  const contact = {
    name: profile.name?.trim() || defaultContact.name,
    phone: profile.phone?.trim() || defaultContact.phone,
    college: profile.college?.trim() || defaultContact.college,
  };

  // The profiles row (filled at signup) is the source of truth for these.
  useEffect(() => {
    if (!userId) return;
    let active = true;
    readProfile(userId)
      .then((row) => {
        if (active && row) setProfile({ name: row.full_name ?? "", phone: row.phone ?? "", college: row.college ?? "" });
      })
      .catch(() => { /* the form asks for whatever is missing */ });
    return () => {
      active = false;
    };
  }, [userId]);
  const [error, setError] = useState(false);
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    if (!userId) return;
    let active = true;
    void (async () => {
      for (let i = 0; i < LOAD_TRIES; i++) {
        if (i > 0) await new Promise((resolve) => setTimeout(resolve, i * 1500));
        if (!active) return;
        try {
          const status = await getRegistrationStatus(userId);
          if (active) setData(status);
          return;
        } catch {
          // Try again below.
        }
      }
      if (active) setError(true);
    })();
    return () => {
      active = false;
    };
  }, [userId, attempt]);

  function retry() {
    setError(false);
    setAttempt((value) => value + 1);
  }

  // Back from the payment page: the browser may restore this page as it was.
  useEffect(() => {
    const onPageShow = (event: PageTransitionEvent) => {
      if (event.persisted) retry();
    };
    window.addEventListener("pageshow", onPageShow);
    return () => window.removeEventListener("pageshow", onPageShow);
  }, []);

  async function register(slug: string, details?: Registration) {
    if (!userId) return;
    const result = await registerForEvent(userId, slug, details);
    if (result.status === "pending_payment") {
      window.location.assign(result.paymentUrl);
      return;
    }
    setData((current) => current && { ...current, events: { ...current.events, [slug]: result.status } });
  }

  return (
    <RegistrationContext.Provider value={{ data, failed: error, retry, signedOut: !checkingAccount && !userId, email, contact, register }}>
      <div className={styles.registrationNotice}>
        {checkingAccount ? <p role="status">Checking your account…</p> : !userId ? (
          <p>
            <Link href="/login?next=/events">Sign in</Link> to register. BIT Patna students register free; alumni and
            delegate pass holders get solo events free.
          </p>
        ) : error ? (
          <p role="status">
            Could not load event registration.{" "}
            <button type="button" onClick={retry}>
              Try again
            </button>
          </p>
        ) : !data ? <p role="status">Checking event registration…</p> : data.access === "all" ? (
          <p>Every event is free for your BIT Patna student account.</p>
        ) : data.access === "solo" ? (
          <p>Your pass makes solo events free. Other events show their fee.</p>
        ) : (
          <p>
            Each event shows its fee. A <Link href="/delegate">delegate pass</Link> makes solo events free.
          </p>
        )}
      </div>
      {children}
    </RegistrationContext.Provider>
  );
}

const inr = (rupees: number) => `₹${rupees.toLocaleString("en-IN")}`;

export function EventRegistration({ event }: { event: EventData }) {
  const { data, failed, retry, signedOut, email, contact, register } = useContext(RegistrationContext);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState("");
  const [form, setForm] = useState<{ entry?: Entry } | null>(null);

  const status = data?.events[event.slug];
  // Older backends send only `eligible` (free for everyone eligible).
  const fee = data?.fees ? data.fees[event.slug] : data?.eligible ? 0 : undefined;
  // Event data can retire team entry before the API stops advertising it.
  const soloOnly = event.entryMode === "Solo";
  const teamFee = soloOnly ? undefined : data?.teamFees?.[event.slug];
  const stayFee = data?.stayFees?.[event.slug];
  const size = soloOnly ? undefined : data?.teams?.[event.slug];
  const feeOf = (entry?: Entry) => (entry === "team" ? teamFee : entry === "stay" ? stayFee : fee);
  const confirmed = status === "confirmed";
  const awaitingPayment = status === "pending_payment";

  async function submit(details?: Registration) {
    setPending(true);
    setError("");
    try {
      await register(event.slug, details);
      setForm(null);
    } catch (error) {
      setError(error instanceof Error ? error.message : "Could not register. Please try again.");
      // Saved details were rejected: let the user fix them.
      if (details) setForm((open) => open ?? { entry: details.entry });
    } finally {
      setPending(false);
    }
  }

  // Pending payment: resume it. Solo: use the details saved at signup, only ask
  // when something is missing. Teams (or a solo/team choice): always the form.
  function onRegister(entry?: Entry) {
    if (awaitingPayment && !entry) return void submit();
    const saved = { name: contact.name.trim(), phone: normalizePhone(contact.phone), college: contact.college.trim() };
    const solo = entry === "solo" || entry === "stay" || !size;
    if (solo && isValidName(saved.name) && isValidPhone(saved.phone) && saved.college.length > 1) {
      return void submit({ entry: entry ?? "solo", ...saved });
    }
    setError("");
    setForm({ entry });
  }
  const price = (amount: number) => (amount === 0 ? "Free" : inr(amount));
  const options: { entry?: Entry; label: string }[] = [];
  // Older backends send only `eligible`, which is true for BIT Patna students.
  const bitBlocked = event.bitOnly && data && (data.access !== undefined ? data.access !== "all" : !data.eligible);
  if (awaitingPayment && (event.slug === "competitive-programming" || fee !== undefined || teamFee !== undefined)) {
    options.push({ label: "Complete payment" });
  }
  if (teamFee !== undefined || stayFee !== undefined) {
    // Several tickets to choose from. Also shown while unpaid, to switch.
    if (fee !== undefined) options.push({ entry: "solo", label: `Solo · ${price(fee)}` });
    if (stayFee !== undefined) options.push({ entry: "stay", label: `Solo + Accommodation · ${price(stayFee)}` });
    if (teamFee !== undefined) options.push({ entry: "team", label: `Team · ${price(teamFee)}` });
  } else if (fee !== undefined && !awaitingPayment) {
    options.push({ label: fee === 0 ? "Register free" : `Register · ${inr(fee)}` });
  }

  return (
    <div className={styles.registrationActions}>
      {confirmed ? (
        <span role="status" className={styles.statusConfirmed}>
          <Check size={14} aria-hidden="true" />
          Registered
        </span>
      ) : !bitBlocked && options.map(({ entry, label }) => (
        <button key={label} type="button" className={styles.registerLink} disabled={pending} onClick={() => onRegister(entry)} aria-label={`${label}: ${event.name}`}>
          <span className={styles.seal} aria-hidden="true"><Flame size={15} /></span>
          {pending ? "Please wait…" : label}
        </button>
      ))}
      {!data && !signedOut && (
        <button type="button" className={styles.registerLink} disabled={!failed} onClick={retry}>
          <span className={styles.seal} aria-hidden="true"><Flame size={15} /></span>
          {failed ? "Try again" : "Loading…"}
        </button>
      )}
      {signedOut && (
        <Link href="/login?next=/events" className={styles.registerLink} aria-label={`Sign in to register: ${event.name}`}>
          <span className={styles.seal} aria-hidden="true"><Flame size={15} /></span>
          Sign in to register
        </Link>
      )}
      {bitBlocked && !confirmed && <span className={styles.statusBadge}>BIT Patna students only</span>}
      {data && !confirmed && !bitBlocked && options.length === 0 && <span className={styles.statusBadge}>Registration opening soon</span>}
      {form && !confirmed && (
        <RegistrationForm
          eventName={event.name}
          email={email}
          contact={contact}
          size={size}
          entry={form.entry}
          submitLabel={feeOf(form.entry) ? `Pay ${inr(feeOf(form.entry) ?? 0)}` : "Register free"}
          pending={pending}
          error={error}
          onSubmit={(details) => void submit(details)}
          onClose={() => { setForm(null); setError(""); }}
        />
      )}
      {error && !form && !confirmed && <p role="alert">{error}</p>}
    </div>
  );
}
