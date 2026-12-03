import { NextResponse, type NextRequest } from "next/server";
import { isSignedInAdmin } from "@/modules/auth/admin";
import { approveAndCapture } from "@/modules/orders/approve";
import { currentAdminId } from "@/modules/admin/actor";

export async function POST(
  _req: NextRequest,
  { params }: { params: Promise<{ id: string }> },
) {
  if (!(await isSignedInAdmin())) {
    return NextResponse.json({ error: "Not authorized." }, { status: 401 });
  }

  const { id } = await params;
  const result = await approveAndCapture(id, { actor: await currentAdminId(), manualByStaff: true }
    );
  if (result.error) {
    return NextResponse.json(result, { status: 400 });
  }
  return NextResponse.json(result);
}
