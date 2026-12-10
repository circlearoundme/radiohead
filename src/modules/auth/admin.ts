import { cache } from "react";
import { getSupabaseServerClient } from "@/lib/supabase/server";

export type AdminCheck =
  | { ok: true; id: string }
  | { ok: false; reason: "nosession" | "norole" };

// Wrapped in React's `cache()`: the admin layout and the page inside it render in
// parallel and both guard themselves, and every server action re-checks. Without
// this, one admin page render cost two `getUser()` round-trips plus two profile
// reads, and an action cost another. The cache is per request, so it cannot leak
// a session between visitors.
export const isSignedInAdminDetailed = cache(async (): Promise<AdminCheck> => {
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
});

export async function isSignedInAdmin(): Promise<boolean>;
export async function isSignedInAdmin(withUser: true): Promise<{ id: string } | null>;
export async function isSignedInAdmin(
  withUser?: true,
): Promise<boolean | { id: string } | null> {
  // One implementation, one cached check. This used to repeat the getUser() and
  // profile read without the refresh-retry fallback, so the boolean answer and
  // the detailed answer could disagree about the same visitor.
  const state = await isSignedInAdminDetailed();
  if (withUser) return state.ok ? { id: state.id } : null;
  return state.ok;
}
