import { getSupabaseServerClient } from "@/lib/supabase/server";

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
