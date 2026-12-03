import { NextResponse } from "next/server";
import { getSupabaseServerClient } from "@/lib/supabase/server";

export async function GET() {
  const supabase = await getSupabaseServerClient();
  if (!supabase) {
    return NextResponse.json({ error: "supabase not configured" });
  }

  const {
    data: { user },
  } = await supabase.auth.getUser();
  const {
    data: { session },
  } = await supabase.auth.getSession();

  const read = await supabase
    .from("profiles")
    .select("role")
    .eq("id", user?.id ?? session?.user?.id ?? "00000000-0000-0000-0000-000000000000")
    .maybeSingle<{ role: string }>();

  await supabase.auth.refreshSession();
  const readAfterRefresh = await supabase
    .from("profiles")
    .select("role")
    .eq("id", user?.id ?? session?.user?.id ?? "00000000-0000-0000-0000-000000000000")
    .maybeSingle<{ role: string }>();

  return NextResponse.json({
    getUserUserId: user?.id ?? null,
    sessionUserId: session?.user?.id ?? null,
    tokenExpiresAt: session?.expires_at ?? null,
    profileBeforeRefresh: read.data?.role ?? null,
    profileError: read.error?.message ?? null,
    profileAfterRefresh: readAfterRefresh.data?.role ?? null,
    profileErrorAfterRefresh: readAfterRefresh.error?.message ?? null,
  });
}
