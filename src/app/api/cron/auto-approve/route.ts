import { NextResponse, type NextRequest } from "next/server";
import { autoApproveOverdueProofs } from "@/modules/orders/approve";
import { reconcileUncapturedApprovals } from "@/modules/orders/reconcile";
import { authorizedMachineRequest } from "@/lib/machine-auth";

// Vercel Cron sends GET requests.
export async function GET(req: NextRequest) {
  return POST(req);
}

// Two passes in one invocation, in this order, because the second cleans up
// after the first. Auto-approval flips an order to `proof_approved` and then asks
// Stripe for the money, and anything that fails in between is exactly what
// reconciliation looks for. They share one scheduled run because the deployment
// plan allows two crons a day, and a third entry (or an hourly one) fails the
// deployment at Vercel's validation step rather than at runtime.
export async function POST(req: NextRequest) {
  if (!authorizedMachineRequest(req)) {
    return NextResponse.json({ error: "Not authorized." }, { status: 401 });
  }

  const result = await autoApproveOverdueProofs();
  if (result.error) {
    return NextResponse.json(result, { status: 503 });
  }

  const reconcile = await reconcileUncapturedApprovals();
  if (reconcile.error) {
    return NextResponse.json({ ...result, reconcile }, { status: 503 });
  }

  return NextResponse.json({ ...result, reconcile });
}
