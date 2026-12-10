import { headers } from "next/headers";
import { NextResponse } from "next/server";

type Bucket = { count: number; resetAt: number };

const buckets = new Map<string, Bucket>();

// The in-memory fallback is the last line of defence when Upstash is not
// configured, so it must not grow without bound: expired buckets are swept
// once the map passes this size.
const MAX_BUCKETS = 10_000;

function memoryBucket(
  key: string,
  limit: number,
  now: number,
  windowMs: number,
): { allowed: boolean; remaining: number } {
  if (buckets.size > MAX_BUCKETS) {
    for (const [existing, bucket] of buckets) {
      if (bucket.resetAt < now) buckets.delete(existing);
    }
  }

  const bucket = buckets.get(key);
  if (!bucket || bucket.resetAt < now) {
    buckets.set(key, { count: 1, resetAt: now + windowMs });
    return { allowed: true, remaining: limit - 1 };
  }
  if (bucket.count >= limit) {
    return { allowed: false, remaining: 0 };
  }
  bucket.count++;
  return { allowed: true, remaining: limit - bucket.count };
}

const upstashBucket = async (
  key: string,
  limit: number,
  windowMs: number,
): Promise<{ allowed: boolean; remaining: number }> => {
  const url = process.env.UPSTASH_REDIS_REST_URL!;
  const token = process.env.UPSTASH_REDIS_REST_TOKEN!;
  // A limiter that hangs is worse than one that declines to help: without a
  // deadline, an unresponsive Upstash adds its own timeout to every limited
  // route instead of falling back to the in-memory bucket.
  const result = await fetch(`${url}/pipeline`, {
    method: "POST",
    headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" },
    body: JSON.stringify([
      ["INCR", `rl:${key}`],
      ["PEXPIRE", `rl:${key}`, String(windowMs), "NX"],
    ]),
    cache: "no-store",
    signal: AbortSignal.timeout(2000),
  });
  const data = (await result.json()) as { result?: number | [number, number] }[];
  const count = Number(data?.[0]?.result ?? 1);
  return { allowed: count <= limit, remaining: Math.max(0, limit - count) };
};

export function upstashConfigured(): boolean {
  return Boolean(
    process.env.UPSTASH_REDIS_REST_URL && process.env.UPSTASH_REDIS_REST_TOKEN,
  );
}

export async function rateLimit(
  key: string,
  limit = 30,
  windowMs = 60_000,
): Promise<{ allowed: boolean; remaining: number }> {
  if (upstashConfigured()) {
    try {
      return await upstashBucket(key, limit, windowMs);
    } catch {
      return memoryBucket(key, limit, Date.now(), windowMs);
    }
  }
  return memoryBucket(key, limit, Date.now(), windowMs);
}

// The left-most x-forwarded-for entry is whatever the client chose to send, so
// keying on it hands every attacker a fresh bucket per request. Vercel sets
// x-vercel-forwarded-for and x-real-ip itself; failing those, the last hop is
// the one our own proxy appended.
export function clientKeyFromRequest(req: Request): string {
  const vercel = req.headers.get("x-vercel-forwarded-for");
  if (vercel) return vercel.split(",")[0].trim();
  const real = req.headers.get("x-real-ip");
  if (real) return real.trim();
  const forwarded = req.headers.get("x-forwarded-for");
  if (forwarded) {
    const hops = forwarded.split(",").map((hop) => hop.trim()).filter(Boolean);
    return hops[hops.length - 1] ?? "unknown";
  }
  return "unknown";
}

// For server actions, which have no Request object but can read the incoming
// headers directly.
export async function rateLimitAction(
  scope: string,
  limit = 10,
  windowMs = 60_000,
): Promise<{ allowed: boolean; remaining: number }> {
  const requestHeaders = await headers();
  const key = clientKeyFromRequest(new Request("http://localhost", { headers: requestHeaders }));
  return rateLimit(`action:${scope}:${key}`, limit, windowMs);
}

// The 429 that a rate-limited endpoint returns, or null when the caller is under
// the limit. Four routes wrote these six lines out by hand -- each with its own
// wording and its own hand-built response -- so the shape of a refusal existed
// five times and a change to it would have been made five times.
export async function enforceRateLimit(
  req: Request,
  scope: string,
  limit: number,
  message: string,
): Promise<NextResponse | null> {
  const { allowed } = await rateLimit(
    `${scope}:${clientKeyFromRequest(req)}`,
    limit,
    60_000,
  );
  if (allowed) return null;
  return NextResponse.json({ error: message }, { status: 429 });
}
