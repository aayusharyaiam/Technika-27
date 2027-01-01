"use client";

import { getSupabase } from "@/lib/supabase/client";
import { readProfile } from "@/lib/profile";
import { EMPTY_USER_STATUS, normalizePaymentStatus, type DelegateDetails, type DelegateUserStatus } from "./status";

/**
 * Supabase reads used by the delegate portal. Writes to delegate tables are
 * made only by the backend (see supabase/migrations/*_delegate_portal.sql):
 * RLS gives the browser read access to the user's own rows and nothing else.
 */

/** Prefill values from the user's `profiles` row. Empty fields when unknown. */
export async function readDelegateProfile(
  userId: string,
  email: string,
): Promise<DelegateDetails> {
  const empty = { name: "", email, phone: "", college: "" };
  try {
    const data = await readProfile(userId);
    return {
      name: (data?.full_name || "").trim(),
      email,
      phone: (data?.phone || "").trim(),
      college: (data?.college || "").trim(),
    };
  } catch {
    return empty;
  }
}

/**
 * The user's own `delegate_registrations` row as a status; "none" when there
 * is no row, null when it could not be read.
 */
export async function readRecordedStatus(userId: string): Promise<DelegateUserStatus | "none" | null> {
  const client = getSupabase();
  if (!client) return null;
  try {
    const { data, error } = await client
      .from("delegate_registrations")
      .select("room_id, role, payment_status, name, email, phone, college")
      .eq("user_id", userId)
      .maybeSingle();
    if (error) return null;
    if (!data) return "none";
    return {
      ...EMPTY_USER_STATUS,
      payment: normalizePaymentStatus(data.payment_status),
      isOwner: data.role === "owner",
      isMember: data.role === "member",
      roomId: typeof data.room_id === "string" ? data.room_id : "",
      details: { name: data.name, email: data.email, phone: data.phone, college: data.college },
    };
  } catch {
    return null;
  }
}

/** Room recorded for this user; "" when there is none or it could not be read. */
export async function readRecordedRoomId(userId: string): Promise<string> {
  const status = await readRecordedStatus(userId);
  return status && status !== "none" ? status.roomId : "";
}

const ROOM_CACHE_KEY = "technika27_delegate_room";

export interface CachedRoom {
  uid: string;
  roomId: string;
  role: "owner" | "member";
}

/** Last known room for this browser, scoped to the signed-in user. */
export const roomCache = {
  read(uid: string): CachedRoom | null {
    try {
      const parsed = JSON.parse(localStorage.getItem(ROOM_CACHE_KEY) || "null");
      if (
        parsed?.uid === uid &&
        typeof parsed.roomId === "string" &&
        parsed.roomId &&
        (parsed.role === "owner" || parsed.role === "member")
      ) {
        return parsed as CachedRoom;
      }
    } catch {
      /* corrupted or unavailable storage */
    }
    return null;
  },
  write(entry: CachedRoom) {
    try {
      localStorage.setItem(ROOM_CACHE_KEY, JSON.stringify({ ...entry, ts: Date.now() }));
    } catch {
      /* storage unavailable (private mode / quota) */
    }
  },
  clear() {
    try {
      localStorage.removeItem(ROOM_CACHE_KEY);
    } catch {
      /* ignore */
    }
  },
};
