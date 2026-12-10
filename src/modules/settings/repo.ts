import { isSupabaseConfigured } from "@/lib/supabase/config";
import { supabaseAnonClient } from "@/lib/supabase/anon";

export type AppSettings = {
  minOrderCents: number;
};

const DEFAULTS: AppSettings = { minOrderCents: 0 };

// Anon-key read: RLS allows anyone to read the settings row.
export async function getSettings(): Promise<AppSettings> {
  if (!isSupabaseConfigured()) return DEFAULTS;
  try {
    const supabase = await supabaseAnonClient();
    if (!supabase) return DEFAULTS;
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
