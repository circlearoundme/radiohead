import { NextResponse, type NextRequest } from "next/server";
import { getSupabaseRouteClient } from "@/lib/supabase/route";
import { isSupabaseConfigured } from "@/lib/supabase/config";

export async function GET(req: NextRequest) {
  if (!isSupabaseConfigured()) {
    return NextResponse.json({ prefix: "guest" });
  }
  const { supabase } = getSupabaseRouteClient(req);
  const {
    data: { session },
  } = await supabase.auth.getSession();
  return NextResponse.json({
    prefix: session?.user?.id ?? "guest",
    // The browser sends this token with the TUS upload so storage RLS sees
    // the signed-in user (the anon key alone makes every upload "anon").
    token: session?.access_token ?? null,
  });
}
