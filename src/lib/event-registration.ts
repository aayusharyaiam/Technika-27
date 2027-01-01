import { getSupabase } from "@/lib/supabase/client";
import { cached, dropCached, politeFetch } from "@/lib/request-cache";

const API_URL = (process.env.NEXT_PUBLIC_API_URL || "").replace(/\/+$/, "");

export type RegisteredEvents = Record<string, string>;

/** Backend rules: BIT Patna = all events free; paid alumni/delegate pass = solo events free. */
export type FreeAccess = "all" | "solo" | null;

/** For events with separate solo (per participant) and team fees. "stay" = solo with accommodation. */
export type Entry = "solo" | "team" | "stay";

/** Including the leader; `solo` = may also be entered alone. */
export type TeamSize = { min: number; max: number; solo?: boolean };

export type Registration = {
  entry: Entry;
  name: string;
  phone: string;
  college: string;
  /** Teams only, without the leader. */
  members?: { name: string; email: string; phone: string; college: string }[];
};

export type RegistrationStatus = {
  access?: FreeAccess;
  /** Fee in rupees for this user per open event slug: 0 = free; missing = closed. */
  fees?: Record<string, number>;
  /** Team fee, only for events that have a separate one; `fees` is then the solo fee. */
  teamFees?: Record<string, number>;
  /** Solo entry with accommodation, only for events that offer it and users who may book it. */
  stayFees?: Record<string, number>;
  /** Events that take teams; missing = solo only. */
  teams?: Record<string, TeamSize>;
  /** Older backends: free registration allowed. */
  eligible?: boolean;
  events: RegisteredEvents;
};

export type RegisterResult =
  | { status: "confirmed" }
  | { status: "pending_payment"; paymentUrl: string };

async function eventApi<T>(path: string, userId: string, init?: RequestInit & { json?: unknown }): Promise<T> {
  if (!API_URL) throw new Error("Event registration is temporarily unavailable.");

  const session = (await getSupabase()?.auth.getSession())?.data.session;
  if (!session || session.user.id !== userId) throw new Error("Please sign in again.");

  const { json, ...rest } = init ?? {};
  const response = await politeFetch(`${API_URL}/event${path}`, {
    ...rest,
    cache: "no-store",
    headers: {
      Authorization: `Bearer ${session.access_token}`,
      ...(json !== undefined && { "Content-Type": "application/json" }),
    },
    body: json !== undefined ? JSON.stringify(json) : undefined,
  });
  if (!response.ok) {
    const body = await response.json().catch(() => null);
    throw new Error(body?.message || "The event request failed. Please try again.");
  }
  return response.json() as Promise<T>;
}

const STATUS_TTL_MS = 60_000;
/** A load that takes longer counts as failed, so it can be tried again. */
const STATUS_TIMEOUT_MS = 20_000;

/** Shared for a minute, so moving between pages does not ask again. */
export const getRegistrationStatus = (userId: string) =>
  cached(`events:status:${userId}`, STATUS_TTL_MS, () =>
    eventApi<RegistrationStatus>("/registration-status", userId, { signal: AbortSignal.timeout(STATUS_TIMEOUT_MS) }));

export const getRegisteredEvents = (userId: string) =>
  cached(`events:registered:${userId}`, STATUS_TTL_MS, () =>
    eventApi<{ events: RegisteredEvents }>("/registered", userId));

/** Omit `details` to resume a pending payment. */
export async function registerForEvent(userId: string, slug: string, details?: Registration) {
  try {
    return await eventApi<RegisterResult>(`/${encodeURIComponent(slug)}/register`, userId, { method: "POST", json: details ?? {} });
  } finally {
    dropCached("events:");
  }
}
