import { createHash, timingSafeEqual } from "crypto";

// Constant-time comparison for secrets and capability tokens. Values are
// hashed first so both buffers have equal length regardless of input.
export function secretMatches(
  a: string | null | undefined,
  b: string | null | undefined,
): boolean {
  if (!a || !b) return false;
  const bufA = Buffer.from(createHash("sha256").update(a).digest("hex"));
  const bufB = Buffer.from(createHash("sha256").update(b).digest("hex"));
  return timingSafeEqual(bufA, bufB);
}
