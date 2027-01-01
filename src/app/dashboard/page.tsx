import { redirect } from "next/navigation";
import { isEmailConfirmed } from "@/lib/auth/session-state";
import { isBitMesraEmail } from "@/lib/bit-email";
import { getServerSupabase } from "@/lib/supabase/server";
import DashboardClient from "./dashboard-client";
import { createPrivateMetadata } from "@/lib/seo";

export const metadata = createPrivateMetadata(
  "Dashboard — Your Technika Command Centre",
  "Your private Technika 2K27 account dashboard.",
  "/dashboard",
);

export const dynamic = "force-dynamic";

type DashboardPageProps = {
  searchParams: Promise<{ view?: string | string[] }>;
};

export default async function DashboardPage({
  searchParams,
}: DashboardPageProps) {
  const params = await searchParams;
  const viewParam = Array.isArray(params.view) ? params.view[0] : params.view;
  if (viewParam === "common-room") {
    redirect("/common-room");
  }
  const supabase = await getServerSupabase();
  if (!supabase) {
    redirect("/login");
  }

  const {
    data: { user },
    error: userError,
  } = await supabase.auth.getUser();

  if (userError || !user || !isEmailConfirmed(user)) {
    redirect("/login");
  }

  // Fetch user profile details using lib/supabase
  const { data: initialProfile } = await supabase
    .from("profiles")
    .select("full_name, college, phone, house, is_bit, created_at")
    .eq("id", user.id)
    .maybeSingle();

  const computedIsBit = isBitMesraEmail(user.email);
  const initialHouse = initialProfile?.house?.trim() || "";
  const needsSync =
    !initialProfile ||
    !initialHouse ||
    initialHouse === "default" ||
    typeof initialProfile.is_bit !== "boolean" ||
    initialProfile.is_bit !== computedIsBit;

  // Ensure row, balanced house, and authoritative `is_bit` exist via the
  // server-side RPC (never direct client/cookie-scoped writes or metadata).
  let profile = initialProfile;
  if (needsSync) {
    try {
      const { data: ensured } = await supabase.rpc("ensure_own_profile");
      const row = Array.isArray(ensured) ? ensured[0] : ensured;
      if (row && typeof row === "object") {
        profile = row as typeof initialProfile;
      }
    } catch {
      // Ignore background sync errors and render the read-only row.
    }
  }

  // Extract display fields, never trusting user_metadata for house or is_bit.
  const safeProfile = {
    full_name:
      profile?.full_name?.trim() ||
      (user.user_metadata?.display_name as string) ||
      (user.user_metadata?.full_name as string) ||
      "",
    college:
      profile?.college?.trim() || (user.user_metadata?.college as string) || "",
    phone:
      profile?.phone?.trim() || (user.user_metadata?.phone as string) || "",
    house: profile?.house?.trim() || "default",
    is_bit: computedIsBit || profile?.is_bit === true,
    created_at: profile?.created_at || user.created_at || null,
  };

  return (
    <DashboardClient
      userId={user.id}
      email={user.email || ""}
      profile={safeProfile}
      createdAt={user.created_at}
    />
  );
}
