/**
 * Rate limiter with Upstash Redis (production) and in-memory fallback (local dev).
 *
 * When UPSTASH_REDIS_REST_URL and UPSTASH_REDIS_REST_TOKEN are set, uses a
 * distributed sliding-window limiter shared across all serverless instances.
 *
 * Without those env vars, falls back to a simple in-memory sliding-window
 * limiter (best-effort, resets on cold-start).
 *
 * Usage:
 *   const limiter = rateLimit({ limit: 10, window: "60s", prefix: "forms" });
 *   const { success } = await limiter.limit(ip);
 *
 * `prefix` is required and must be unique per limiter: Upstash keys are
 * `prefix:token:window`, so two limiters sharing a prefix (and keyed by the
 * same IP) would drain one shared counter in production.
 */

import { Ratelimit } from "@upstash/ratelimit";
import { Redis } from "@upstash/redis";

// ── Types ──

interface RateLimitResult {
  success: boolean;
  remaining: number;
}

export interface RateLimiter {
  /** Consume one request; `success: false` once the window is exhausted. */
  limit(token: string): Promise<RateLimitResult>;
  /** Read the remaining budget without consuming any (failure-only limits). */
  check(token: string): Promise<RateLimitResult>;
}

type WindowDuration = `${number}${"s" | "m" | "h" | "d"}`;

interface RateLimitConfig {
  /** Max requests per window (e.g. 10). */
  limit: number;
  /** Time window as a duration string (e.g. "60s", "1m", "1h"). */
  window: WindowDuration;
  /** Redis key prefix — unique per limiter (see module comment). */
  prefix: string;
}

// ── Upstash Redis singleton ──

let redis: Redis | null = null;

function getRedis(): Redis | null {
  if (redis) return redis;
  const url = process.env.UPSTASH_REDIS_REST_URL;
  const token = process.env.UPSTASH_REDIS_REST_TOKEN;
  if (!url || !token) return null;
  redis = new Redis({ url, token });
  return redis;
}

// ── In-memory fallback ──

interface TokenBucket {
  count: number;
  expiresAt: number;
}

function parseWindowMs(window: WindowDuration): number {
  const match = window.match(/^(\d+)(s|m|h|d)$/);
  if (!match) return 60_000;
  const value = parseInt(match[1], 10);
  switch (match[2]) {
    case "s": return value * 1_000;
    case "m": return value * 60_000;
    case "h": return value * 3_600_000;
    case "d": return value * 86_400_000;
    default: return 60_000;
  }
}

function createInMemoryLimiter(config: RateLimitConfig): RateLimiter {
  const intervalMs = parseWindowMs(config.window);
  const tokenCache = new Map<string, TokenBucket>();

  // Periodic cleanup
  const timer = setInterval(() => {
    const now = Date.now();
    tokenCache.forEach((bucket, key) => {
      if (bucket.expiresAt <= now) tokenCache.delete(key);
    });
  }, intervalMs);
  if (timer && typeof timer === "object" && "unref" in timer) {
    (timer as NodeJS.Timeout).unref();
  }

  return {
    async limit(token: string): Promise<RateLimitResult> {
      const now = Date.now();

      // Evict expired
      const existing = tokenCache.get(token);
      if (existing && existing.expiresAt <= now) {
        tokenCache.delete(token);
      }

      const bucket = tokenCache.get(token);
      if (!bucket) {
        // LRU eviction if too many tokens
        if (tokenCache.size >= 500) {
          const firstKey = tokenCache.keys().next().value;
          if (firstKey) tokenCache.delete(firstKey);
        }
        tokenCache.set(token, { count: 1, expiresAt: now + intervalMs });
        return { success: true, remaining: config.limit - 1 };
      }

      if (bucket.count >= config.limit) {
        return { success: false, remaining: 0 };
      }

      bucket.count += 1;
      return { success: true, remaining: config.limit - bucket.count };
    },

    async check(token: string): Promise<RateLimitResult> {
      const bucket = tokenCache.get(token);
      if (!bucket || bucket.expiresAt <= Date.now()) {
        return { success: true, remaining: config.limit };
      }
      const remaining = Math.max(0, config.limit - bucket.count);
      return { success: remaining > 0, remaining };
    },
  };
}

// ── Factory ──

export function rateLimit(config: RateLimitConfig): RateLimiter {
  const r = getRedis();
  if (r) {
    const upstash = new Ratelimit({
      redis: r,
      limiter: Ratelimit.slidingWindow(config.limit, config.window),
      prefix: `rl:${config.prefix}`,
    });
    return {
      async limit(token: string): Promise<RateLimitResult> {
        const result = await upstash.limit(token);
        return { success: result.success, remaining: result.remaining };
      },
      async check(token: string): Promise<RateLimitResult> {
        const { remaining } = await upstash.getRemaining(token);
        return { success: remaining > 0, remaining };
      },
    };
  }

  // Fallback for local development
  return createInMemoryLimiter(config);
}

/**
 * Extract the client IP for rate limiting.
 *
 * Headers a platform sets itself come first: Vercel's x-vercel-forwarded-for /
 * x-real-ip and Cloudflare's cf-connecting-ip are overwritten at the edge, so
 * a client can't pick its own value. The left-most x-forwarded-for entry is
 * client-controlled wherever the proxy appends rather than overwrites, so it
 * is only the last resort.
 */
export function getClientIp(request: Request): string {
  const h = request.headers;
  const first = (v: string | null) => v?.split(",")[0].trim() || null;
  return (
    first(h.get("x-vercel-forwarded-for")) ||
    first(h.get("cf-connecting-ip")) ||
    first(h.get("x-real-ip")) ||
    first(h.get("x-forwarded-for")) ||
    "unknown"
  );
}
