import { NextResponse } from "next/server";

export const dynamic = "force-dynamic";

// An uptime monitor cannot hold an admin session, and `/api/status` needs one
// precisely because it names which integrations are live. This answers the only
// question a probe asks: is the app serving. It touches nothing, so it stays
// true during a database outage, which is what a liveness check is for.
export async function GET() {
  return NextResponse.json(
    { ok: true },
    { headers: { "Cache-Control": "no-store" } },
  );
}
