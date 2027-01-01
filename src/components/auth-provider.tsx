"use client";

import { createContext, useContext, useEffect, useMemo, useState } from "react";

import type { User } from "@supabase/supabase-js";
import { getSupabase } from "@/lib/supabase/client";
import { ensureOwnProfile, readProfile } from "@/lib/profile";
import { dropCached } from "@/lib/request-cache";
import { isEmailConfirmed } from "@/lib/auth/session-state";
import { houseFromValue, type House } from "@/lib/houses";
import { isBitMesraEmail } from "@/lib/bit-email";
import { useHouse } from "./house-provider";
import { computeEntitlements, type Entitlements } from "@/lib/entitlements";

type AuthContextValue = {
  user: User | null;
  loading: boolean;
  /** `profiles.is_bit` (or the BIT email rule) for the signed-in user. */
  isBit: boolean;
  entitlements: Entitlements;
};

const AuthContext = createContext<AuthContextValue>({
  user: null,
  loading: true,
  isBit: false,
  entitlements: computeEntitlements(),
});

export const useAuth = () => useContext(AuthContext);

/** Entitlements of the current visitor plus whether they are still resolving. */
export const useEntitlements = () => {
  const { entitlements, loading } = useContext(AuthContext);
  return { ...entitlements, loading };
};

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [user, setUser] = useState<User | null>(null);
  const [loading, setLoading] = useState(true);
  const [isBit, setIsBit] = useState(false);
  const { setHouse } = useHouse();

  useEffect(() => {
    let active = true;
    let requestId = 0;
    // The user whose profile is loaded or loading.
    let currentId: string | null = null;
    const client = getSupabase();

    // Resolves the user's house and whether their profile marks them as BIT.
    const resolveProfile = async (
      value: User,
    ): Promise<{ house: House; isBit: boolean }> => {
      const computedIsBit = isBitMesraEmail(value.email);

      // The profiles row (managed by server-side RPCs) is the sole source of truth.
      // Never trust client-editable user_metadata for house or BIT eligibility.
      if (client) {
        const data = await readProfile(value.id);
        const profileHouse = houseFromValue(data?.house);
        const hasCanonicalHouse = Boolean(
          profileHouse && profileHouse !== "default",
        );
        const needsSync =
          !data ||
          !hasCanonicalHouse ||
          typeof data.is_bit !== "boolean" ||
          data.is_bit !== computedIsBit;

        if (needsSync) {
          try {
            const ensured = await ensureOwnProfile();
            const ensuredHouse = houseFromValue(ensured.house);
            return {
              house:
                ensuredHouse && ensuredHouse !== "default"
                  ? ensuredHouse
                  : "default",
              isBit: computedIsBit || ensured.is_bit === true,
            };
          } catch {
            /* Fall back to existing read-only row if RPC is temporarily unavailable */
          }
        }

        return {
          house: hasCanonicalHouse && profileHouse ? profileHouse : "default",
          isBit: computedIsBit || data?.is_bit === true,
        };
      }

      return { house: "default", isBit: computedIsBit };
    };

    const apply = async (value: User | null, updated = false) => {
      if (!active) return;
      const verifiedUser = isEmailConfirmed(value) ? value : null;
      // Supabase repeats SIGNED_IN on every tab focus and token refresh. Nothing
      // about the user has changed then, so do not read the profile again.
      if (verifiedUser && verifiedUser.id === currentId && !updated) return;
      const switched = (verifiedUser?.id ?? null) !== currentId;
      const currentRequest = ++requestId;
      currentId = verifiedUser?.id ?? null;
      dropCached();
      setUser(verifiedUser);
      if (!verifiedUser) {
        setIsBit(false);
        setHouse("default");
        setLoading(false);
        return;
      }
      if (switched) setLoading(true);
      const { house, isBit: resolvedIsBit } = await resolveProfile(
        verifiedUser,
      ).catch(() => {
        if (currentRequest === requestId) currentId = null; // try again on the next auth event
        return {
          house: "default" as House,
          isBit: isBitMesraEmail(verifiedUser.email),
        };
      });
      if (!active || currentRequest !== requestId) return;
      setIsBit(resolvedIsBit);
      setHouse(house);
      setLoading(false);
    };

    if (!client) {
      const timer = window.setTimeout(() => void apply(null), 0);
      return () => {
        active = false;
        window.clearTimeout(timer);
      };
    }

    const {
      data: { subscription },
    } = client.auth.onAuthStateChange((event, session) => {
      // Fires once on load with the saved session (INITIAL_SESSION), so no extra
      // user lookup is needed: the backend verifies the token on every request.
      // Let Supabase finish its auth callback before making the profile query.
      window.setTimeout(() => void apply(session?.user || null, event === "USER_UPDATED"), 0);
    });

    return () => {
      active = false;
      requestId += 1;
      subscription.unsubscribe();
    };
  }, [setHouse]);

  const value = useMemo<AuthContextValue>(
    () => ({
      user,
      loading,
      isBit,
      entitlements: computeEntitlements({
        email: user?.email,
        isBitFlag: isBit,
      }),
    }),
    [user, loading, isBit],
  );

  return (
    <AuthContext.Provider value={value}>
      {children}
    </AuthContext.Provider>
  );
}
