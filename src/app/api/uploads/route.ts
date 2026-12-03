import { NextResponse, type NextRequest } from "next/server";
import { getSupabaseRouteClient } from "@/lib/supabase/route";
import { isSupabaseConfigured } from "@/lib/supabase/config";

export async function GET(req: NextRequest) {
  if (!isSupabaseConfigured()) {
    return NextResponse.json({ prefix: "guest" });
  }
  const { supabase } = getSupabaseRouteClient(req);
  const {
    data: { user },
  } = await supabase.auth.getUser();
  return NextResponse.json({ prefix: user?.id ?? "guest" });
}
