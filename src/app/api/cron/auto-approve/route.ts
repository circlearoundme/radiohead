import { NextResponse, type NextRequest } from "next/server";
import { autoApproveOverdueProofs } from "@/modules/orders/approve";
import { secretMatches } from "@/lib/secret-compare";

// Machine credential: this route captures authorized payments, so both secrets
// are compared in constant time like the cleanup cron already does.
function authorized(req: NextRequest): boolean {
  const secret = process.env.CRON_SECRET;
  if (secret && secretMatches(req.headers.get("authorization"), `Bearer ${secret}`)) {
    return true;
  }
  const token = process.env.ADMIN_API_TOKEN;
  return Boolean(token && secretMatches(req.headers.get("x-admin-token"), token));
}

// Vercel Cron sends GET requests.
export async function GET(req: NextRequest) {
  return POST(req);
}

export async function POST(req: NextRequest) {
  if (!authorized(req)) {
    return NextResponse.json({ error: "Not authorized." }, { status: 401 });
  }

  const result = await autoApproveOverdueProofs();
  if (result.error) {
    return NextResponse.json(result, { status: 503 });
  }
  return NextResponse.json(result);
}
