import { getSupabaseServerClient } from "@/lib/supabase/server";

export type AdminCheck =
  | { ok: true; id: string }
  | { ok: false; reason: "nosession" | "norole" };

export async function isSignedInAdminDetailed(): Promise<AdminCheck> {
  const supabase = await getSupabaseServerClient();
  if (!supabase) return { ok: false, reason: "nosession" };

  // getUser() verifies with the auth server; in a Server Component render an
  // expired access token can fail verification even though the middleware
  // holds a valid refresh token. The getSession() fallback reads the token
  // without verifying it, which is safe only because the profile read below
  // goes through PostgREST with that same token: PostgREST verifies the JWT
  // signature, and profiles RLS (0022) scopes the row to auth.uid(), so a
  // stale or forged token yields no profile row and fails closed.
  let userId: string | null = null;
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (user) {
    userId = user.id;
  } else {
    const {
      data: { session },
    } = await supabase.auth.getSession();
    userId = session?.user?.id ?? null;
  }
  if (!userId) return { ok: false, reason: "nosession" };

  let profile = (
    await supabase
      .from("profiles")
      .select("role")
      .eq("id", userId)
      .maybeSingle<{ role: string }>()
  ).data;

  if (profile?.role !== "admin" && profile?.role !== "staff") {
    // An aged access token is silently rejected by PostgREST (no row), even
    // though the middleware holds a valid refresh token. Force one refresh
    // in-memory and retry the read before concluding the user has no role.
    await supabase.auth.refreshSession();
    profile = (
      await supabase
        .from("profiles")
        .select("role")
        .eq("id", userId)
        .maybeSingle<{ role: string }>()
    ).data;
  }

  if (profile?.role === "admin" || profile?.role === "staff") {
    return { ok: true, id: userId };
  }
  return { ok: false, reason: "norole" };
}

export async function isSignedInAdmin(): Promise<boolean>;
export async function isSignedInAdmin(withUser: true): Promise<{ id: string } | null>;
export async function isSignedInAdmin(withUser?: true): Promise<boolean | { id: string } | null> {
  const supabase = await getSupabaseServerClient();
  if (!supabase) return false;

  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return false;

  const { data: profile } = await supabase
    .from("profiles")
    .select("role")
    .eq("id", user.id)
    .maybeSingle<{ role: string }>();

  const ok = profile?.role === "admin" || profile?.role === "staff";
  return withUser ? (ok ? { id: user.id } : null) : ok;
}
