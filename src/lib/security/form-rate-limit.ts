import { RateLimitError } from "@/lib/errors";
import { rateLimit } from "@/lib/redis/rate-limit";

type MemoryBucket = { count: number; resetAt: number };
const memory = new Map<string, MemoryBucket>();

function memoryRateLimit(key: string, limit: number, windowSeconds: number) {
  const now = Date.now();
  const existing = memory.get(key);
  if (!existing || existing.resetAt <= now) {
    const resetAt = now + windowSeconds * 1000;
    memory.set(key, { count: 1, resetAt });
    return { success: true, remaining: limit - 1, resetAt };
  }
  existing.count += 1;
  memory.set(key, existing);
  return {
    success: existing.count <= limit,
    remaining: Math.max(0, limit - existing.count),
    resetAt: existing.resetAt,
  };
}

/**
 * Public form limiter.
 * Memory is authoritative locally (and for tests). Redis is best-effort with a
 * short timeout so unavailable Redis never hangs submissions.
 */
export async function enforceFormRateLimit(params: {
  key: string;
  limit?: number;
  windowSeconds?: number;
}) {
  const limit = params.limit ?? 20;
  const windowSeconds = params.windowSeconds ?? 60;
  const mem = memoryRateLimit(params.key, limit, windowSeconds);

  try {
    await Promise.race([
      rateLimit({
        key: params.key,
        limit,
        windowSeconds,
      }),
      new Promise<never>((_, reject) => {
        setTimeout(() => reject(new Error("form rate-limit redis timeout")), 400);
      }),
    ]);
  } catch {
    // Redis unavailable/slow — memory limiter still applies.
  }

  if (!mem.success) {
    throw new RateLimitError("Too many form submissions. Please try again later.");
  }

  return {
    success: true as const,
    remaining: mem.remaining,
    resetAt: mem.resetAt,
  };
}

/** Test helper */
export function resetFormRateLimitMemory() {
  memory.clear();
}
