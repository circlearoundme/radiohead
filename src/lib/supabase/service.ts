import type { SupabaseClient } from "@supabase/supabase-js";

// The service-role client, created once per server process instead of once per
// request. Before this file each route carried its own copy of
// `await import("@supabase/supabase-js")` + `createClient(...)`, so every upload,
// webhook and admin render rebuilt a client: a new options object, a fresh GoTrue
// client and a fresh fetch agent, all thrown away after the request. The client is
// stateless (no session to keep), so one is enough for everybody.
//
// The key is read lazily and re-checked against the cached client, which keeps a
// rotated service key working without a restart: the next call sees a different
// key and builds a new client.
let cached: { url: string; key: string; client: SupabaseClient } | null = null;

export async function supabaseServiceClient(): Promise<SupabaseClient | null> {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !key) return null;

  if (cached && cached.url === url && cached.key === key) return cached.client;

  const { createClient } = await import("@supabase/supabase-js");
  const client = createClient(url, key, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
  cached = { url, key, client };
  return client;
}
