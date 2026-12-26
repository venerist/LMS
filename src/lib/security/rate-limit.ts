/**
 * Lean best-effort in-memory sliding-window rate limiter.
 *
 * IMPORTANT: In serverless environments (Vercel Functions), memory is not shared across
 * concurrent function instances or cold starts. Pair this helper with Vercel Firewall /
 * WAF rate limiting rules at the edge before high-traffic commercial launches.
 * Do NOT add Redis unless traffic measurements prove edge rules are insufficient.
 */
interface Bucket {
  timestamps: number[];
}

const buckets = new Map<string, Bucket>();

export interface RateLimitResult {
  allowed: boolean;
  remaining: number;
  resetAtMs: number;
}

export function checkRateLimit(params: {
  key: string;
  limit: number;
  windowMs: number;
  nowMs?: number;
}): RateLimitResult {
  const now = params.nowMs ?? Date.now();
  const windowStart = now - params.windowMs;

  const existing = buckets.get(params.key) ?? { timestamps: [] };
  const active = existing.timestamps.filter((ts) => ts > windowStart);

  if (active.length >= params.limit) {
    const oldest = active[0] ?? now;
    existing.timestamps = active;
    buckets.set(params.key, existing);
    return {
      allowed: false,
      remaining: 0,
      resetAtMs: oldest + params.windowMs,
    };
  }

  active.push(now);
  existing.timestamps = active;
  buckets.set(params.key, existing);

  // Light opportunistic cleanup to prevent unbounded growth on long-lived warm instances.
  if (buckets.size > 5000) {
    for (const [k, b] of buckets.entries()) {
      if (b.timestamps.every((ts) => ts <= windowStart)) {
        buckets.delete(k);
      }
    }
  }

  return {
    allowed: true,
    remaining: Math.max(0, params.limit - active.length),
    resetAtMs: now + params.windowMs,
  };
}

export function resetRateLimitBucketsForTest(): void {
  buckets.clear();
}
