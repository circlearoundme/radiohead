"use server";

import { revalidatePath } from "next/cache";
import { getSupabaseServerClient } from "@/lib/supabase/server";
import { approveAndCapture } from "./approve";

export async function approveProof(orderId: string): Promise<{ error?: string }> {
  const supabase = await getSupabaseServerClient();
  if (!supabase) {
    return { error: "Accounts are not configured in this environment." };
  }

  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return { error: "Sign in to approve the proof." };

  const { data: order } = await supabase
    .from("orders")
    .select("id, status")
    .eq("id", orderId)
    .eq("buyer_id", user.id)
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
