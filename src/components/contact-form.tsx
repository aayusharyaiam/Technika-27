"use client";

import { useState } from "react";
import { Mail, Send, AlertCircle, CheckCircle } from "lucide-react";
import { getSupabase } from "@/lib/supabase/client";

type FormState = "idle" | "submitting" | "success" | "error";

const FIELD_CLS =
  "w-full rounded-lg border border-[#e6c99b]/30 bg-[#291b10]/85 px-3.5 py-2.5 text-[14px] text-[#faf2e1] placeholder:text-[#ccb48f]/65 outline-none transition focus:border-[#f2d6a2] focus:bg-[#332216] disabled:opacity-60";

const LABEL_CLS =
  "text-[11px] font-semibold uppercase tracking-[0.14em] text-[#f2dfc0]";

export function ContactForm() {
  const [state, setState] = useState<FormState>("idle");
  const [error, setError] = useState("");
  const [formData, setFormData] = useState({
    name: "",
    email: "",
    category: "",
    message: "",
  });

  const handleChange = (
    e: React.ChangeEvent<
      HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement
    >,
  ) => {
    const { name, value } = e.currentTarget;
    if (error) setError("");
    setFormData((prev) => ({ ...prev, [name]: value }));
  };

  const validateForm = (): boolean => {
    if (!formData.name.trim()) {
      setError("Please enter your name");
      return false;
    }
    if (!formData.email.trim()) {
      setError("Please enter your email");
      return false;
    }
    const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
    if (!emailRegex.test(formData.email)) {
      setError("Please enter a valid email address");
      return false;
    }
    if (!formData.category) {
      setError("Please select an enquiry category");
      return false;
    }
    if (!formData.message.trim()) {
      setError("Please enter your message");
      return false;
    }
    return true;
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError("");

    if (!validateForm()) return;

    setState("submitting");

    try {
      const client = getSupabase();
      if (!client) throw new Error("Supabase client not available");

      const { error: insertError } = await client
        .from("contact_submissions")
        .insert({
          name: formData.name.trim(),
          email: formData.email.trim(),
          category: formData.category,
          message: formData.message.trim(),
          created_at: new Date().toISOString(),
        });

      if (insertError) throw insertError;

      setState("success");
      setFormData({ name: "", email: "", category: "", message: "" });

      setTimeout(() => setState("idle"), 4000);
    } catch (err) {
      const message =
        err instanceof Error ? err.message : "Failed to send message";
      setError(message);
      setState("error");
    }
  };

  return (
    <form
      className="flex flex-col gap-5 text-[#eadbc0]"
      onSubmit={handleSubmit}
      aria-labelledby="contact-form-title"
    >
      <div className="flex items-start gap-3.5 border-b border-[#e6c99b]/20 pb-4">
        <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-[#e6c99b]/30 bg-[#291b10]/70 text-[#f3d9a4]">
          <Mail size={19} strokeWidth={1.3} aria-hidden="true" />
        </span>
        <div>
          <h2
            id="contact-form-title"
            className="font-serif text-2xl font-semibold leading-tight text-[#faf2e1] sm:text-[1.7rem]"
          >
            Send us an owl
          </h2>
          <p className="mt-0.5 text-[13px] text-[#e0cca9]">
            We read every message and will respond via email.
          </p>
        </div>
      </div>

      {error && (
        <div
          className="flex items-center gap-2.5 rounded-lg border border-red-300/40 bg-[#471616]/90 px-3.5 py-2.5 text-[13px] text-red-100"
          role="alert"
        >
          <AlertCircle size={16} className="shrink-0" />
          <span>{error}</span>
        </div>
      )}

      {state === "success" && (
        <div
          className="flex items-center gap-2.5 rounded-lg border border-emerald-300/40 bg-[#153620]/90 px-3.5 py-2.5 text-[13px] text-emerald-100"
          role="status"
        >
          <CheckCircle size={16} className="shrink-0" />
          <span>Message sent! We&apos;ll be in touch shortly.</span>
        </div>
      )}

      <fieldset
        disabled={state === "submitting"}
        className="flex flex-col gap-4 border-none p-0"
      >
        <div className="grid gap-4 sm:grid-cols-2">
          <div className="flex flex-col gap-1.5">
            <label htmlFor="contact-name" className={LABEL_CLS}>
              Your Name
            </label>
            <input
              id="contact-name"
              name="name"
              type="text"
              value={formData.name}
              onChange={handleChange}
              placeholder="As you would sign a letter"
              required
              className={FIELD_CLS}
            />
          </div>

          <div className="flex flex-col gap-1.5">
            <label htmlFor="contact-email" className={LABEL_CLS}>
              Email Address
            </label>
            <input
              id="contact-email"
              name="email"
              type="email"
              value={formData.email}
              onChange={handleChange}
              placeholder="For our owl post reply"
              required
              className={FIELD_CLS}
            />
          </div>
        </div>

        <div className="flex flex-col gap-1.5">
          <label htmlFor="contact-category" className={LABEL_CLS}>
            Enquiry Category
          </label>
          <select
            id="contact-category"
            name="category"
            value={formData.category}
            onChange={handleChange}
            required
            className={FIELD_CLS}
          >
            <option value="" className="bg-[#24170e] text-[#faf2e1]">
              — Choose a category —
            </option>
            <option
              value="participation"
              className="bg-[#24170e] text-[#faf2e1]"
            >
              Event Participation
            </option>
            <option
              value="college-delegation"
              className="bg-[#24170e] text-[#faf2e1]"
            >
              College Delegation
            </option>
            <option
              value="partnership"
              className="bg-[#24170e] text-[#faf2e1]"
            >
              Partnership &amp; Sponsorship
            </option>
            <option value="visit" className="bg-[#24170e] text-[#faf2e1]">
              Campus Visit
            </option>
            <option value="other" className="bg-[#24170e] text-[#faf2e1]">
              Other Enquiry
            </option>
          </select>
        </div>

        <div className="flex flex-col gap-1.5">
          <div className="flex items-center justify-between gap-2">
            <label htmlFor="contact-message" className={LABEL_CLS}>
              Your Message
            </label>
            <span className="text-[11px] tracking-[0.06em] text-[#dec7a2] tabular-nums">
              {formData.message.length} chars
            </span>
          </div>
          <textarea
            id="contact-message"
            name="message"
            value={formData.message}
            onChange={handleChange}
            placeholder="Tell us what's on your mind..."
            rows={5}
            required
            className={`${FIELD_CLS} resize-y`}
          />
        </div>

        <button
          type="submit"
          className="mt-1 inline-flex min-h-[46px] w-full cursor-pointer items-center justify-center gap-2 rounded-full bg-[linear-gradient(120deg,#7c2d23,#4f1814)] px-6 py-3 text-[12px] font-semibold uppercase tracking-[0.16em] text-[#faf2e1] shadow-[0_6px_20px_rgba(0,0,0,0.45),inset_0_1px_0_rgba(255,224,180,0.22)] transition hover:-translate-y-0.5 hover:brightness-110 disabled:cursor-not-allowed disabled:opacity-60 sm:w-fit"
          disabled={state === "submitting" || state === "success"}
          aria-busy={state === "submitting"}
        >
          {state === "submitting" ? (
            <>Sending...</>
          ) : state === "success" ? (
            <>Message sent ✓</>
          ) : (
            <>
              <Send size={15} /> Send Message
            </>
          )}
        </button>
      </fieldset>

      <p className="text-[11.5px] text-[#dec7a2]">
        Your message will be stored securely and used only to respond to your
        enquiry.
      </p>
    </form>
  );
}
