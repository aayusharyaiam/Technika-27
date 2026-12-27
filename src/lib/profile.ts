import { getSupabase } from "@/lib/supabase/client";
import { cached, dropCached } from "@/lib/request-cache";

export type ProfileRow = {
  house: string | null;
  is_bit: boolean | null;
  full_name: string | null;
  phone: string | null;
  college: string | null;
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
