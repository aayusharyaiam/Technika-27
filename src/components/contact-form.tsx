"use client";

import { useEffect, useRef, useState } from "react";
import { Mail, Send, AlertCircle, CheckCircle } from "lucide-react";
import { getSupabase } from "@/lib/supabase/client";
import {
  INPUT_LIMITS,
  cleanEmail,
  cleanText,
  cleanTyping,
  cooldownRemaining,
  honeypotProps,
  isHoneypotFilled,
  isValidEmail,
  isValidName,
  startCooldown,
} from "@/lib/input-safety";

const CATEGORIES = ["participation", "college-delegation", "partnership", "visit", "other"] as const;
const MESSAGE_MIN = 10;
const COOLDOWN_SECONDS = 60;
const TYPING_LIMITS = {
  name: INPUT_LIMITS.name,
  email: INPUT_LIMITS.email,
  category: 40,
  message: INPUT_LIMITS.message,
} as const;

type FormState = "idle" | "submitting" | "success" | "error";

export function ContactForm() {
  const [state, setState] = useState<FormState>("idle");
  const [error, setError] = useState("");
  const [formData, setFormData] = useState({
    name: "",
    email: "",
    category: "",
    message: "",
  });
  const resetTimer = useRef<number | undefined>(undefined);
  useEffect(() => () => window.clearTimeout(resetTimer.current), []);

  const handleChange = (
    e: React.ChangeEvent<
      HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement
    >
  ) => {
    const { name, value } = e.currentTarget;
    if (!(name in TYPING_LIMITS)) return;
    const key = name as keyof typeof TYPING_LIMITS;
    setFormData((prev) => ({
      ...prev,
      [key]: cleanTyping(value, TYPING_LIMITS[key], key === "message"),
    }));
  };

  /** Returns cleaned values, or null after setting an error message. */
  const validateForm = () => {
    const cleaned = {
      name: cleanText(formData.name, { max: INPUT_LIMITS.name }),
      email: cleanEmail(formData.email),
      category: formData.category,
      message: cleanText(formData.message, { max: INPUT_LIMITS.message, multiline: true }),
    };
    if (!isValidName(cleaned.name)) {
      setError("Please enter your name");
      return null;
    }
    if (!cleaned.email) {
      setError("Please enter your email");
      return null;
    }
    if (!isValidEmail(cleaned.email)) {
      setError("Please enter a valid email address");
      return null;
    }
    if (!(CATEGORIES as readonly string[]).includes(cleaned.category)) {
      setError("Please select an enquiry category");
      return null;
    }
    if (cleaned.message.length < MESSAGE_MIN) {
      setError(
        cleaned.message
          ? `Please write a little more (at least ${MESSAGE_MIN} characters)`
          : "Please enter your message",
      );
      return null;
    }
    return cleaned;
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (state === "submitting") return;
    setError("");

    // Bots fill the hidden field: pretend success without storing anything.
    if (isHoneypotFilled(e.currentTarget as HTMLFormElement)) {
      setState("success");
      return;
    }

    const wait = cooldownRemaining("contact", COOLDOWN_SECONDS);
    if (wait > 0) {
      setError(`Please wait ${wait}s before sending another message`);
      return;
    }

    const cleaned = validateForm();
    if (!cleaned) return;

    setState("submitting");

    try {
      const client = getSupabase();
      if (!client) throw new Error("Supabase client not available");

      const { error: insertError } = await client
        .from("contact_submissions")
        .insert({
          name: cleaned.name,
          email: cleaned.email,
          category: cleaned.category,
          message: cleaned.message,
          created_at: new Date().toISOString(),
        });

      if (insertError) throw insertError;

      startCooldown("contact");
      setState("success");
      setFormData({ name: "", email: "", category: "", message: "" });

      // Reset success state after 4 seconds
      resetTimer.current = window.setTimeout(() => setState("idle"), 4000);
    } catch {
      // Never surface raw database errors to visitors.
      setError("Failed to send message. Please try again in a moment.");
      setState("error");
    }
  };

  return (
    <form
      className="contact-form parchment-sheet"
      onSubmit={handleSubmit}
      aria-labelledby="contact-form-title"
    >
      <div className="form-heading">
        <Mail size={24} strokeWidth={1} aria-hidden="true" />
        <h2 id="contact-form-title">Send us an owl</h2>
        <p>We read every message and will respond via email.</p>
      </div>

      {error && (
        <div className="form-message error-message" role="alert">
          <AlertCircle size={16} />
          <span>{error}</span>
        </div>
      )}

      {state === "success" && (
        <div className="form-message success-message" role="status">
          <CheckCircle size={16} />
          <span>Message sent! We&apos;ll be in touch shortly.</span>
        </div>
      )}

      <fieldset disabled={state === "submitting"} className="form-fields">
        <input {...honeypotProps} defaultValue="" />
        <div className="form-field">
          <label htmlFor="contact-name">Your Name</label>
          <input
            id="contact-name"
            name="name"
            type="text"
            value={formData.name}
            onChange={handleChange}
            placeholder="As you would sign a letter"
            autoComplete="name"
            maxLength={INPUT_LIMITS.name}
            required
          />
        </div>

        <div className="form-field">
          <label htmlFor="contact-email">Email Address</label>
          <input
            id="contact-email"
            name="email"
            type="email"
            value={formData.email}
            onChange={handleChange}
            placeholder="For our owl post reply"
            autoComplete="email"
            maxLength={INPUT_LIMITS.email}
            required
          />
        </div>

        <div className="form-field">
          <label htmlFor="contact-category">Enquiry Category</label>
          <select
            id="contact-category"
            name="category"
            value={formData.category}
            onChange={handleChange}
            required
          >
            <option value="">— Choose a category —</option>
            <option value="participation">Event Participation</option>
            <option value="college-delegation">College Delegation</option>
            <option value="partnership">Partnership & Sponsorship</option>
            <option value="visit">Campus Visit</option>
            <option value="other">Other Enquiry</option>
          </select>
        </div>

        <div className="form-field full-field">
          <label htmlFor="contact-message">Your Message</label>
          <textarea
            id="contact-message"
            name="message"
            value={formData.message}
            onChange={handleChange}
            placeholder="Tell us what's on your mind..."
            rows={6}
            minLength={MESSAGE_MIN}
            maxLength={INPUT_LIMITS.message}
            required
          />
        </div>

        <button
          type="submit"
          className="button button-gold"
          disabled={state === "submitting" || state === "success"}
          aria-busy={state === "submitting"}
        >
          {state === "submitting" ? (
            <>Sending...</>
          ) : state === "success" ? (
            <>Message sent ✓</>
          ) : (
            <>
              <Send size={16} /> Send Message
            </>
          )}
        </button>
      </fieldset>

      <p className="form-privacy">
        Your message will be stored securely and used only to respond to your
        enquiry.
      </p>
    </form>
  );
}
