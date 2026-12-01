type Bucket = { count: number; resetAt: number };

const buckets = new Map<string, Bucket>();

const memoryBucket = (
  key: string,
  limit: number,
  now: number,
  windowMs: number,
): { allowed: boolean; remaining: number } => {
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
};

const upstashBucket = async (
  key: string,
  limit: number,
  windowMs: number,
): Promise<{ allowed: boolean; remaining: number }> => {
  const url = process.env.UPSTASH_REDIS_REST_URL!;
  const token = process.env.UPSTASH_REDIS_REST_TOKEN!;
  const result = await fetch(`${url}/pipeline`, {
    method: "POST",
    headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" },
    body: JSON.stringify([
      ["INCR", `rl:${key}`],
      ["PEXPIRE", `rl:${key}`, String(windowMs), "NX"],
    ]),
    cache: "no-store",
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

export function clientKeyFromRequest(req: Request): string {
  const forwarded = req.headers.get("x-forwarded-for");
  if (forwarded) return forwarded.split(",")[0].trim();
  return req.headers.get("x-real-ip") ?? "unknown";
}
