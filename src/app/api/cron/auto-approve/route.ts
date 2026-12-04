import { NextResponse, type NextRequest } from "next/server";
import { autoApproveOverdueProofs } from "@/modules/orders/approve";

function authorized(req: NextRequest): boolean {
  const token = process.env.ADMIN_API_TOKEN;
  if (token && req.headers.get("x-admin-token") === token) return true;
  // Vercel Cron: GET with Authorization: Bearer ${CRON_SECRET}
  const secret = process.env.CRON_SECRET;
  if (secret && req.headers.get("authorization") === `Bearer ${secret}`) return true;
  return false;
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
