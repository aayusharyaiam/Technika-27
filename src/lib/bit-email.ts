/**
 * Matches BIT Patna student email format `<program>15xxx.<1|2>x@bitmesra.ac.in`
 * (e.g. `btech15042.25@bitmesra.ac.in`, `btech15001.19@bitmesra.ac.in`).
 */
export const BIT_EMAIL_REGEX = /^[a-z]+15[0-9]{3}\.[12][0-9]@bitmesra\.ac\.in$/;

/** Returns `true` when the email matches the BIT student format `<letters>15xxx.<1|2>x@bitmesra.ac.in`. */
export function isBitMesraEmail(email: string | null | undefined): boolean {
  if (typeof email !== "string") return false;
  return BIT_EMAIL_REGEX.test(email.trim().toLowerCase());
}
