import { secretMatches } from "./secret-compare";

// The credential check for the two machine endpoints (`/api/cron/*`). They carry
// no session cookie, so the middleware skips them and they authenticate their
// own caller.
//
// Two credentials are accepted because the two crons are driven from two places:
// Vercel Cron sends `Authorization: Bearer $CRON_SECRET`, while a manual or
// external scheduler call uses `x-admin-token`. Each route had its own copy of
// this check, with the two compared in the opposite order -- same intent, two
// implementations, one of which could be fixed without the other. The order here
// is not security-relevant (both comparisons are constant-time and fail closed);
// it only needs to be the same everywhere.
export function authorizedMachineRequest(req: Request): boolean {
  const cronSecret = process.env.CRON_SECRET;
  if (cronSecret && secretMatches(req.headers.get("authorization"), `Bearer ${cronSecret}`)) {
    return true;
  }
  const token = process.env.ADMIN_API_TOKEN;
  return Boolean(token && secretMatches(req.headers.get("x-admin-token"), token));
}
