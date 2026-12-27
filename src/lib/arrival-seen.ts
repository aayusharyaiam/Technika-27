/**
 * What this browser has already shown the signed-in user, so the acceptance
 * letter and the room's opening loader play once per login. Signing out
 * forgets it (see RegistrationArrivalProvider).
 */
type Moment = "letter" | "room";

const key = (moment: Moment) => `technika27_seen_${moment}`;

export function hasSeen(moment: Moment, userId: string | undefined): boolean {
  try {
    return Boolean(userId) && localStorage.getItem(key(moment)) === userId;
  } catch {
    return false; // storage unavailable: play it again
  }
}

export function markSeen(moment: Moment, userId: string) {
  try {
    localStorage.setItem(key(moment), userId);
  } catch {
    /* storage unavailable */
  }
}

export function forgetSeen() {
  try {
    localStorage.removeItem(key("letter"));
    localStorage.removeItem(key("room"));
  } catch {
    /* storage unavailable */
  }
}
