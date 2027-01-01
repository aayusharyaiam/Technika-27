"use client";

import { useEffect, useRef, useState, type FormEvent } from "react";
import { createPortal } from "react-dom";
import { Flame, Plus, Trash2, X } from "lucide-react";
import type { Entry, Registration, TeamSize } from "@/lib/event-registration";
import {
  cleanEmail,
  cleanText,
  INPUT_LIMITS,
  isValidEmail,
  isValidName,
  isValidPhone,
  normalizePhone,
} from "@/lib/input-safety";
import styles from "./events-experience.module.css";

export type Contact = { name: string; phone: string; college: string };

const FIELDS = [
  { key: "name", label: "Full name", type: "text", max: INPUT_LIMITS.name },
  { key: "email", label: "Email", type: "email", max: INPUT_LIMITS.email },
  { key: "phone", label: "Phone", type: "tel", max: INPUT_LIMITS.phone },
  { key: "college", label: "College", type: "text", max: INPUT_LIMITS.college },
] as const;

/** Reads one person's fields; returns a message instead when something is wrong. */
function readPerson(form: FormData, prefix: string, who: string) {
  const person = {
    name: cleanText(form.get(`${prefix}name`), { max: INPUT_LIMITS.name }),
    phone: normalizePhone(form.get(`${prefix}phone`)),
    college: cleanText(form.get(`${prefix}college`), { max: INPUT_LIMITS.college }),
  };
  if (!isValidName(person.name)) return `${who}: please enter the full name.`;
  if (!isValidPhone(person.phone)) return `${who}: please enter a valid phone number.`;
  if (person.college.length < 2) return `${who}: please enter the college.`;
  return person;
}

/** Registration details: the leader (filled from the profile) and, for teams, every member. */
export function RegistrationForm({ eventName, email, contact, size, entry, submitLabel, pending, error, onSubmit, onClose }: {
  eventName: string;
  email: string;
  contact: Contact;
  /** Team size of the event; missing = solo only. */
  size?: TeamSize;
  /** Chosen on the card already; missing = ask here when both are possible. */
  entry?: Entry;
  submitLabel: string;
  pending: boolean;
  error: string;
  onSubmit: (details: Registration) => void;
  onClose: () => void;
}) {
  const dialog = useRef<HTMLDivElement>(null);
  const closeBtn = useRef<HTMLButtonElement>(null);
  const pendingRef = useRef(pending);
  const onCloseRef = useRef(onClose);
  const [type, setType] = useState<Entry>(entry ?? (size && !size.solo ? "team" : "solo"));
  const [problem, setProblem] = useState("");
  const minMembers = size ? size.min - 1 : 0;
  const maxMembers = size ? size.max - 1 : 0;
  // Row ids, so removing a member keeps the others' text.
  const [rows, setRows] = useState(() => Array.from({ length: minMembers }, (_, i) => i));

  useEffect(() => {
    pendingRef.current = pending;
    onCloseRef.current = onClose;
  }, [pending, onClose]);

  useEffect(() => {
    const previousFocus = document.activeElement as HTMLElement | null;
    const overflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    closeBtn.current?.focus();

    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        e.preventDefault();
        e.stopPropagation();
        e.stopImmediatePropagation();
        if (!pendingRef.current) onCloseRef.current();
        return;
      }
      if (e.key !== "Tab") return;
      const nodes = dialog.current?.querySelectorAll<HTMLElement>(
        'a[href], button:not([disabled]), input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])',
      );
      if (!nodes || nodes.length === 0) return;
      const first = nodes[0];
      const last = nodes[nodes.length - 1];
      if (e.shiftKey && (document.activeElement === first || !dialog.current?.contains(document.activeElement))) {
        e.preventDefault();
        last.focus();
      } else if (!e.shiftKey && (document.activeElement === last || !dialog.current?.contains(document.activeElement))) {
        e.preventDefault();
        first.focus();
      }
    };

    window.addEventListener("keydown", onKey, true);
    return () => {
      window.removeEventListener("keydown", onKey, true);
      document.body.style.overflow = overflow;
      previousFocus?.focus?.();
    };
  }, []);

  function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const form = new FormData(e.currentTarget);
    const leader = readPerson(form, "", type === "team" ? "Team leader" : "Your details");
    if (typeof leader === "string") return setProblem(leader);
    if (type === "solo") {
      setProblem("");
      return onSubmit({ entry: type, ...leader });
    }
    const members = [];
    for (const [i, id] of rows.entries()) {
      const who = `Member ${i + 2}`;
      const person = readPerson(form, `m${id}-`, who);
      if (typeof person === "string") return setProblem(person);
      const memberEmail = cleanEmail(form.get(`m${id}-email`));
      if (!isValidEmail(memberEmail)) return setProblem(`${who}: please enter a valid email.`);
      members.push({ ...person, email: memberEmail });
    }
    setProblem("");
    onSubmit({ entry: type, ...leader, members });
  }

  const message = problem || error;
  if (typeof document === "undefined") return null;

  return createPortal(
    <div
      className={styles.regOverlay}
      data-lenis-prevent
      onClick={() => {
        if (!pending) onClose();
      }}
    >
      <div
        ref={dialog}
        role="dialog"
        aria-modal="true"
        className={styles.regDialog}
        aria-label={`Register for ${eventName}`}
        data-lenis-prevent
        onClick={(e) => e.stopPropagation()}
      >
        <form onSubmit={submit} className={styles.regForm}>
          <header className={styles.regHeader}>
            <h2>{eventName}</h2>
            <button ref={closeBtn} type="button" onClick={onClose} disabled={pending} aria-label="Close">
              <X size={18} aria-hidden="true" />
            </button>
          </header>

          {size?.solo && !entry && (
            <fieldset className={styles.regChoice} disabled={pending}>
              <legend>Taking part as</legend>
              {(["solo", "team"] as const).map((value) => (
                <label key={value}>
                  <input type="radio" name="entry" value={value} checked={type === value} onChange={() => setType(value)} />
                  {value === "solo" ? "Solo" : "Team"}
                </label>
              ))}
            </fieldset>
          )}

          <fieldset className={styles.regPerson} disabled={pending}>
            <legend>{type === "team" ? "Team leader (you)" : "Your details"}</legend>
            {FIELDS.map(({ key, label, type: inputType, max }) => (
              <label key={key}>
                {label}
                <input
                  name={key}
                  type={inputType}
                  maxLength={max}
                  defaultValue={key === "email" ? email : contact[key]}
                  readOnly={key === "email"}
                  required
                />
              </label>
            ))}
          </fieldset>

          {type === "team" && size && (
            <>
              <p className={styles.regHint}>
                {size.min === size.max ? `Team of ${size.min}` : `Team of ${size.min}–${size.max}`}, including you.
              </p>
              {rows.map((id, i) => (
                <fieldset key={id} className={styles.regPerson} disabled={pending}>
                  <legend>Member {i + 2}</legend>
                  {FIELDS.map(({ key, label, type: inputType, max }) => (
                    <label key={key}>
                      {label}
                      <input
                        name={`m${id}-${key}`}
                        type={inputType}
                        maxLength={max}
                        autoComplete="off"
                        defaultValue={key === "college" ? contact.college : ""}
                        required
                      />
                    </label>
                  ))}
                  {rows.length > minMembers && (
                    <button type="button" className={styles.regRemove} onClick={() => setRows(rows.filter((row) => row !== id))}>
                      <Trash2 size={14} aria-hidden="true" /> Remove member {i + 2}
                    </button>
                  )}
                </fieldset>
              ))}
              {rows.length < maxMembers && (
                <button type="button" className={styles.regAdd} disabled={pending} onClick={() => setRows([...rows, Math.max(-1, ...rows) + 1])}>
                  <Plus size={16} aria-hidden="true" /> Add member
                </button>
              )}
            </>
          )}

          <footer className={styles.regFooter}>
            {message && <p role="alert">{message}</p>}
            <button type="submit" className={styles.registerLink} disabled={pending}>
              <span className={styles.seal} aria-hidden="true"><Flame size={15} /></span>
              {pending ? "Please wait…" : submitLabel}
            </button>
          </footer>
        </form>
      </div>
    </div>,
    document.body,
  );
}
