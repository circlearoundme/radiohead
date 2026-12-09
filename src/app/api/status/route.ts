import { NextResponse } from "next/server";
import { isSupabaseConfigured } from "@/lib/supabase/config";
import { isSignedInAdmin } from "@/modules/auth/admin";

// Deployment diagnostics for operators. Gated behind an admin session: the
// integration booleans (service role present, Stripe, webhook secret, mailer)
// tell an attacker exactly which pieces of the stack are live.
export async function GET() {
  if (!(await isSignedInAdmin())) {
    return NextResponse.json({ error: "Not authorized." }, { status: 401 });
  }

  return NextResponse.json({
    integrations: {
      supabase: isSupabaseConfigured(),
      serviceRole: Boolean(process.env.SUPABASE_SERVICE_ROLE_KEY),
      stripe: Boolean(process.env.STRIPE_SECRET_KEY),
      stripeWebhook: Boolean(process.env.STRIPE_WEBHOOK_SECRET),
      resend: Boolean(process.env.RESEND_API_KEY),
      upstashRateLimit: Boolean(
        process.env.UPSTASH_REDIS_REST_URL &&
          process.env.UPSTASH_REDIS_REST_TOKEN,
      ),
      sentry: Boolean(process.env.SENTRY_DSN),
    },
    siteUrl: process.env.NEXT_PUBLIC_SITE_URL ?? null,
    cspEnforced: process.env.CSP_ENFORCE === "1",
  });
}
