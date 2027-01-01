import { getSupabase } from "@/lib/supabase/client";
import { cached, dropCached } from "@/lib/request-cache";

export type ProfileRow = {
  house: string | null;
  is_bit: boolean | null;
  full_name: string | null;
  phone: string | null;
  college: string | null;
};

export type EnsuredProfileRow = ProfileRow & {
  id: string;
  created_at: string | null;
};

const PROFILE_TTL_MS = 5 * 60_000;

/**
 * The signed-in user's `profiles` row, read once and shared by every form that
 * prefills from it. Null when there is no row yet; throws when unavailable.
 */
export async function readProfile(userId: string): Promise<ProfileRow | null> {
  const key = `profile:${userId}`;
  const row = await cached(key, PROFILE_TTL_MS, async () => {
    const client = getSupabase();
    if (!client) throw new Error("Account services are unavailable right now.");
    const { data, error } = await client
      .from("profiles")
      .select("house, is_bit, full_name, phone, college")
      .eq("id", userId)
      .maybeSingle();
    if (error) throw new Error(error.message);
    return data as ProfileRow | null;
  });
  if (!row) dropCached(key); // it may be created any moment
  return row;
}

/**
 * Ensures the signed-in user's `profiles` row exists via the server-side
 * `ensure_own_profile` RPC, which derives `is_bit` from verified `auth.users`
 * email and assigns a balanced house only when unassigned.
 */
export async function ensureOwnProfile(): Promise<EnsuredProfileRow> {
  const client = getSupabase();
  if (!client) throw new Error("Account services are unavailable right now.");
  const { data, error } = await client.rpc("ensure_own_profile");
  if (error || !data) {
    throw new Error(error?.message || "Could not verify your profile.");
  }
  const row = (Array.isArray(data) ? data[0] : data) as EnsuredProfileRow;
  if (!row?.id) throw new Error("Could not verify your profile.");
  dropCached(`profile:${row.id}`);
  return row;
}

/**
 * Saves the signed-in user's phone number through the `update_own_phone` RPC
 * (direct `profiles` writes are revoked). Returns the stored number.
 */
export async function updateOwnPhone(userId: string, phone: string): Promise<string> {
  const client = getSupabase();
  if (!client) throw new Error("Account services are unavailable right now.");
  const { data, error } = await client.rpc("update_own_phone", { p_phone: phone });
  if (error || typeof data !== "string") {
    throw new Error(error?.message || "Could not save your phone number.");
  }
  dropCached(`profile:${userId}`);
  return data;
}
