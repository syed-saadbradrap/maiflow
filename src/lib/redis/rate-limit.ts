import { getRedis } from "@/lib/redis/client";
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
 * Development/test fails open so local setups without Redis keep working.
 * Production fails closed to avoid unrestricted API/auth abuse when Redis is down.
 */
export async function rateLimit(options: RateLimitOptions): Promise<RateLimitResult> {
  const { key, limit, windowSeconds } = options;
  const redisKey = `rl:${key}`;
  const failClosed = process.env.NODE_ENV === "production";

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
