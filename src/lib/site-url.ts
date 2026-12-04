// M6: email links and Stripe redirects must be absolute. NEXT_PUBLIC_SITE_URL
// is the explicit setting; VERCEL_URL (set automatically on Vercel) is the
// fallback so emails are never broken by a missing env var.
export function siteUrl(): string {
  const explicit = process.env.NEXT_PUBLIC_SITE_URL;
  if (explicit) return explicit.replace(/\/$/, "");
  const vercel = process.env.VERCEL_URL ?? process.env.VERCEL_BRANCH_URL;
  return vercel ? `https://${vercel.replace(/\/$/, "")}` : "";
}
