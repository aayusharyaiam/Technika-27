import { INVITE_PARAM, ROOM_ID_PATTERN } from "./config";

/**
 * Room codes from invite links. The code is kept on this device until it is
 * used, so it survives signing in or creating an account first.
 */
const KEY = "technika:delegate-invite";

export const inviteUrl = (roomId: string) =>
  `${window.location.origin}/delegate-group-registration?${INVITE_PARAM}=${roomId}`;

/** The invited room code, from the address bar or an earlier visit; "" if none. */
export function readInvite(): string {
  const fromUrl = new URLSearchParams(window.location.search).get(INVITE_PARAM) ?? "";
  try {
    if (ROOM_ID_PATTERN.test(fromUrl)) window.localStorage.setItem(KEY, fromUrl);
    const saved = window.localStorage.getItem(KEY) ?? "";
    return ROOM_ID_PATTERN.test(saved) ? saved : "";
  } catch {
    return ROOM_ID_PATTERN.test(fromUrl) ? fromUrl : ""; // storage blocked
  }
}

export function forgetInvite() {
  try {
    window.localStorage.removeItem(KEY);
  } catch {
    /* storage blocked */
  }
}
