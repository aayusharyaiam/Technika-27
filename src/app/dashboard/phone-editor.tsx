"use client";

import { useState, type FormEvent } from "react";
import { isValidPhone, normalizePhone, sanitizePhoneTyping } from "@/lib/input-safety";
import { updateOwnPhone } from "@/lib/profile";

interface PhoneEditorProps {
  userId: string;
  phone: string;
  onSaved: (phone: string) => void;
  onCancel: () => void;
}

/** Inline form that replaces the phone value in the profile card. */
export default function PhoneEditor({ userId, phone, onSaved, onCancel }: PhoneEditorProps) {
  const [value, setValue] = useState(phone);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const save = async (event: FormEvent) => {
    event.preventDefault();
    if (saving) return;
    const next = normalizePhone(value);
    if (!isValidPhone(next)) {
      setError("Enter a valid 10-15 digit mobile number.");
      return;
    }
    if (next === phone) {
      onCancel();
      return;
    }
    setSaving(true);
    setError(null);
    try {
      onSaved(await updateOwnPhone(userId, next));
    } catch {
      setError("Could not save your number. Please try again.");
      setSaving(false);
    }
  };

  return (
    <form
      onSubmit={save}
      onKeyDown={(event) => {
        if (event.key === "Escape" && !saving) onCancel();
      }}
      noValidate
      className="flex flex-col gap-2"
    >
      <input
        type="tel"
        inputMode="tel"
        autoComplete="tel"
        autoFocus
        aria-label="Mobile number"
        aria-invalid={Boolean(error)}
        aria-describedby={error ? "phone-editor-error" : undefined}
        placeholder="+91 98765 43210"
        value={value}
        disabled={saving}
        onChange={(event) => {
          setValue(sanitizePhoneTyping(event.target.value));
          setError(null);
        }}
        className="w-full min-w-0 rounded-lg border border-white/15 bg-black/30 px-3 py-2 font-jakarta text-base text-zinc-100 outline-none focus:border-brand disabled:opacity-60 sm:text-sm"
      />
      {error && (
        <p id="phone-editor-error" role="alert" className="font-jakarta text-xs text-red-300">
          {error}
        </p>
      )}
      <div className="flex gap-2">
        <button
          type="submit"
          disabled={saving}
          className="cursor-pointer rounded-full bg-brand px-4 py-2 font-jakarta text-xs font-semibold text-brand-on transition-colors hover:bg-brand-hover disabled:cursor-wait disabled:opacity-60"
        >
          {saving ? "Saving…" : "Save"}
        </button>
        <button
          type="button"
          disabled={saving}
          onClick={onCancel}
          className="cursor-pointer rounded-full border border-white/15 px-4 py-2 font-jakarta text-xs text-zinc-300 transition-colors hover:bg-white/[0.07] disabled:opacity-60"
        >
          Cancel
        </button>
      </div>
    </form>
  );
}
