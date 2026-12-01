import { NextResponse, type NextRequest } from "next/server";
import { autoApproveOverdueProofs } from "@/modules/orders/approve";

export async function POST(req: NextRequest) {
  const token = process.env.ADMIN_API_TOKEN;
  if (!token || req.headers.get("x-admin-token") !== token) {
    return NextResponse.json({ error: "Not authorized." }, { status: 401 });
  }

  const result = await autoApproveOverdueProofs();
  if (result.error) {
    return NextResponse.json(result, { status: 503 });
  }
  return NextResponse.json(result);
}
