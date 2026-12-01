import { getRedis, isRedisConfigured } from "@/lib/redis/client";
import { RateLimitError } from "@/lib/errors";
import { createLogger } from "@/lib/logger";

const log = createLogger("rate-limit");

type RateLimitOptions = {
  key: string;
  limit: number;
  windowSeconds: number;
};

export type RateLimitResult = {
  success: boolean;
  remaining: number;
  resetAt: number;
};

/**
 * Fixed-window rate limiter backed by Redis.
 * - If REDIS_URL is unset (common on first Vercel deploy): fail open.
 * - If REDIS_URL is set and Redis is down in production: fail closed.
 * - Local/dev without Redis: fail open.
 */
export async function rateLimit(options: RateLimitOptions): Promise<RateLimitResult> {
  const { key, limit, windowSeconds } = options;
  const redisKey = `rl:${key}`;
  const redisConfigured = isRedisConfigured();
  const failClosed = process.env.NODE_ENV === "production" && redisConfigured;

  if (!redisConfigured && process.env.VERCEL) {
    return {
      success: true,
      remaining: limit,
      resetAt: Date.now() + windowSeconds * 1000,
    };
  }

  try {
    const client = await getRedis();
    const current = await client.incr(redisKey);
    if (current === 1) {
      await client.expire(redisKey, windowSeconds);
    }

    const ttl = await client.ttl(redisKey);
    const resetAt = Date.now() + Math.max(ttl, 0) * 1000;

    return {
      success: current <= limit,
      remaining: Math.max(0, limit - current),
      resetAt,
    };
  } catch (error) {
    if (failClosed) {
      log.error({ err: error, key }, "Rate limit check failed; denying request in production");
      return {
        success: false,
        remaining: 0,
        resetAt: Date.now() + windowSeconds * 1000,
      };
    }
    log.warn({ err: error, key }, "Rate limit check failed; allowing request");
    return {
      success: true,
      remaining: limit,
      resetAt: Date.now() + windowSeconds * 1000,
    };
  }
}

export async function enforceRateLimit(options: RateLimitOptions) {
  const result = await rateLimit(options);
  if (!result.success) {
    throw new RateLimitError();
  }
  return result;
}
