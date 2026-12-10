import type { SupabaseClient } from "@supabase/supabase-js";

// The public-read counterpart of `service.ts`, created once per process for the
// same reason: these clients are stateless, so rebuilding one per request threw
// away a fresh fetch agent every time `getProducts()` ran on a page render.
//
// It sits in its own file on purpose. `asset-cards.tsx` is a client component
// and imports the formatting helpers from `modules/assets/repo`, so whatever
// that module imports ships to the browser; the anon key may ship, the
// service-role client may not. Keeping them apart is what stops the service
// client from being pulled into a client bundle by accident.
let cached: { url: string; key: string; client: SupabaseClient } | null = null;

export async function supabaseAnonClient(): Promise<SupabaseClient | null> {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  if (!url || !key) return null;

  if (cached && cached.url === url && cached.key === key) return cached.client;

  const { createClient } = await import("@supabase/supabase-js");
  const client = createClient(url, key);
  cached = { url, key, client };
  return client;
}
