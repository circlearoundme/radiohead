import type { SupabaseClient } from "@supabase/supabase-js";
import { supabaseServiceClient } from "@/lib/supabase/service";

// "The admin client" is the same service-role client every other server path
// uses; it keeps its own name because the admin module's call sites read better
// for it, and because the previous implementation (one createClient per call)
// lived here.
export function adminServiceClient(): Promise<SupabaseClient | null> {
  return supabaseServiceClient();
}
