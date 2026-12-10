import { NextResponse, type NextRequest } from "next/server";
import { autoApproveOverdueProofs } from "@/modules/orders/approve";
import { authorizedMachineRequest } from "@/lib/machine-auth";

// Vercel Cron sends GET requests.
export async function GET(req: NextRequest) {
  return POST(req);
}

export async function POST(req: NextRequest) {
  if (!authorizedMachineRequest(req)) {
    return NextResponse.json({ error: "Not authorized." }, { status: 401 });
  }

  const result = await autoApproveOverdueProofs();
  if (result.error) {
    return NextResponse.json(result, { status: 503 });
  }
  return NextResponse.json(result);
}
