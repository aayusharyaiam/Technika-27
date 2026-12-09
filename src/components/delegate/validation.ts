import type { DelegateDetails } from "@/lib/delegate/status";

export type DetailErrors = Partial<Record<keyof DelegateDetails, string>>;

/** Keeps digits, spaces, `+` and `-` while typing a phone number. */
export const sanitizePhoneInput = (value: string) =>
  value.replace(/[^0-9+\-\s]/g, "").slice(0, 16);

const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

/** Trims and validates delegate details; `cleaned` is safe to send. */
export function validateDetails(
  details: Partial<DelegateDetails>,
  { requireEmail = false }: { requireEmail?: boolean } = {},
): { errors: DetailErrors; cleaned: DelegateDetails } {
  const cleaned: DelegateDetails = {
    name: (details.name || "").trim().replace(/\s+/g, " "),
    email: (details.email || "").trim(),
    phone: (details.phone || "").trim(),
    college: (details.college || "").trim().replace(/\s+/g, " "),
  };
  const errors: DetailErrors = {};
  const digits = cleaned.phone.replace(/\D/g, "");

  if (cleaned.name.length < 2) errors.name = "Please enter your full name.";
  if (digits.length < 10 || digits.length > 13) {
    errors.phone = "Please enter a valid phone number (at least 10 digits).";
  }
  if (cleaned.college.length < 2) errors.college = "Please enter your college / institute.";
  if (requireEmail && !EMAIL.test(cleaned.email)) {
    errors.email = "Your account email is missing. Please sign in again.";
  }
  return { errors, cleaned };
}
