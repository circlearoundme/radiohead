// M6: email links and Stripe redirects must be absolute. NEXT_PUBLIC_SITE_URL
// is the explicit setting. On Vercel, VERCEL_URL is the throwaway deployment
// URL (e.g. project-abc123.vercel.app) — the stable production alias lives in
// VERCEL_PROJECT_PRODUCTION_URL, so prefer it when the explicit var is unset.
export function siteUrl(): string {
  const explicit = process.env.NEXT_PUBLIC_SITE_URL;
  if (explicit) return explicit.replace(/\/$/, "");
  const production = process.env.VERCEL_PROJECT_PRODUCTION_URL;
  if (production) return `https://${production.replace(/\/$/, "")}`;
  const vercel = process.env.VERCEL_URL ?? process.env.VERCEL_BRANCH_URL;
  return vercel ? `https://${vercel.replace(/\/$/, "")}` : "";
}
