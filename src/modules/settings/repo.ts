import { isSupabaseConfigured } from "@/lib/supabase/config";

export type AppSettings = {
  minOrderCents: number;
};

const DEFAULTS: AppSettings = { minOrderCents: 0 };

// Anon-key read: RLS allows anyone to read the settings row.
export async function getSettings(): Promise<AppSettings> {
  if (!isSupabaseConfigured()) return DEFAULTS;
  try {
    const url = process.env.NEXT_PUBLIC_SUPABASE_URL!;
    const anon = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!;
    const { createClient } = await import("@supabase/supabase-js");
    const supabase = createClient(url, anon);
    const { data, error } = await supabase
      .from("app_settings")
      .select("min_order_cents")
      .eq("id", 1)
      .maybeSingle<{ min_order_cents: number }>();
    if (error || !data) return DEFAULTS;
    return { minOrderCents: Math.max(0, data.min_order_cents) };
  } catch {
    return DEFAULTS;
  }
}

// The effective total of an order under the minimum-order rule: the floor
// applies at the quote level so client display and server placement agree.
export function applyMinOrder(minOrderCents: number, totalCents: number): number {
  return Math.max(totalCents, minOrderCents);
}
