"use server";

import { revalidatePath } from "next/cache";
import { getSupabaseServerClient } from "@/lib/supabase/server";
import { approveAndCapture } from "./approve";

export async function approveProof(orderId: string): Promise<{ error?: string }> {
  const supabase = await getSupabaseServerClient();
  if (!supabase) {
    return { error: "Accounts are not configured in this environment." };
  }

  const url = process.env.NEXT_PUBLIC_SUPABASE_URL!;
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY!;
  const { createClient } = await import("@supabase/supabase-js");
  const supabaseService = createClient(url, key);

  const { data: order } = await supabaseService
    .from("orders")
    .select("id, status")
    .eq("id", orderId)
    .maybeSingle();
  if (!order) return { error: "Order not found." };
  if (order.status !== "proof_sent") {
    return { error: "This order has no proof waiting for approval." };
  }

  const result = await approveAndCapture(orderId);
  if (result.error) return result;

  revalidatePath(`/account/orders/${orderId}`);
  return {};
}
