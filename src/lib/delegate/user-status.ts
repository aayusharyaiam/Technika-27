import { delegateApi, DelegateApiError } from "./api";
import { readRecordedStatus } from "./records";
import { EMPTY_USER_STATUS, type DelegateUserStatus } from "./status";

/** A sleeping or busy backend can take long; after this the saved record is used. */
const BACKEND_HEAD_START_MS = 3_000;

const wait = (ms: number) => new Promise<null>((resolve) => window.setTimeout(() => resolve(null), ms));

/**
 * The user's delegate status when a page opens. Membership belongs to the
 * account, so it is the same on every device: when the backend is slow or
 * fails, the account's own record in Supabase answers instead.
 *
 * Throws when neither can answer. Callers must then say so and never show the
 * user as having no group.
 */
export async function loadUserStatus(userId: string, signal?: AbortSignal): Promise<DelegateUserStatus> {
  const backend = delegateApi.getUserStatus(signal);
  const record = readRecordedStatus(userId);
  const first = await Promise.race([backend.catch(() => null), wait(BACKEND_HEAD_START_MS)]);
  if (first && (first.roomId || first.payment !== "none")) return first;

  // No answer yet, or it says "nothing": check the record before believing that.
  const saved = await record;
  if (saved && saved !== "none") return saved;
  if (first) return first;
  try {
    return await backend;
  } catch (error) {
    if (saved === "none" && error instanceof DelegateApiError) return EMPTY_USER_STATUS;
    throw error;
  }
}

/** Failures worth trying again: no answer, or a server-side error. */
const isTemporary = (error: unknown) =>
  error instanceof DelegateApiError &&
  (error.code === "timeout" || error.code === "network" || error.status === 429 || error.status >= 500);

/** Runs `load` up to three times while it fails temporarily. */
export async function withRetries<T>(load: () => Promise<T>, signal: AbortSignal): Promise<T> {
  for (let attempt = 1; ; attempt++) {
    try {
      return await load();
    } catch (error) {
      if (attempt === 3 || signal.aborted || !isTemporary(error)) throw error;
      await wait(attempt * 1_500);
      if (signal.aborted) throw error;
    }
  }
}
