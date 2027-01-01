import { houseFromValue, selectableHouses, type House } from "@/lib/houses";
import { ensureOwnProfile } from "@/lib/profile";

/**
 * Randomly select a house from the selectable options.
 * Retained only for UI helpers; authoritative assignment happens on the server.
 */
export function getRandomHouse(): (typeof selectableHouses)[number] {
  const index = Math.floor(Math.random() * selectableHouses.length);
  return selectableHouses[index];
}

/**
 * Assign a house to the authenticated user via the server-side
 * `ensure_own_profile` RPC when `profiles.house` is missing or unassigned.
 * @param userId - authenticated user ID (verified against the RPC result)
 * @returns the assigned house, or error
 */
export async function assignHouseIfUnassigned(
  userId: string
): Promise<{ house: House | null; error?: string }> {
  try {
    const profile = await ensureOwnProfile();
    if (profile.id !== userId) {
      return { house: null, error: "Profile mismatch" };
    }
    const assigned = houseFromValue(profile.house);
    if (!assigned || assigned === "default") {
      return { house: null, error: "Could not assign house" };
    }
    return { house: assigned };
  } catch (err) {
    const message = err instanceof Error ? err.message : "Unknown error";
    console.error("House assignment error:", message);
    return { house: null, error: message };
  }
}

/**
 * House reassignment is blocked from the browser; houses are locked once
 * assigned by the server and may only be changed by an administrator.
 */
export async function reassignHouse(
  _userId: string,
  _house?: (typeof selectableHouses)[number]
): Promise<{ success: boolean; house?: House; error?: string }> {
  void _userId;
  void _house;
  return {
    success: false,
    error: "House assignment is locked and cannot be changed from the browser.",
  };
}
