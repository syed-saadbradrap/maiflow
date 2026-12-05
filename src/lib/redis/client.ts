import Redis from "ioredis";
import { createLogger } from "@/lib/logger";

const log = createLogger("redis");

const globalForRedis = globalThis as unknown as {
  redis: Redis | undefined;
};

function resolveRedisUrl() {
  const url = process.env.REDIS_URL?.trim();
  if (!url) return undefined;
  // Vercel CLI can accidentally ship a local .env REDIS_URL; localhost is never valid there.
  if (process.env.VERCEL && /localhost|127\.0\.0\.1/i.test(url)) {
    return undefined;
  }
  return url;
}

export function isRedisConfigured() {
  return Boolean(resolveRedisUrl());
}

function createRedisClient() {
  const url = resolveRedisUrl() || "redis://localhost:6379";
  const client = new Redis(url, {
    maxRetriesPerRequest: 1,
    enableReadyCheck: true,
    lazyConnect: true,
    connectTimeout: process.env.VERCEL ? 8000 : 1500,
    retryStrategy: () => null,
  });

  client.on("error", (error) => {
    log.warn({ err: error }, "Redis connection error");
  });

  return client;
}

export const redis = globalForRedis.redis ?? createRedisClient();

// Reuse across hot reloads and warm serverless isolates.
globalForRedis.redis = redis;

export async function getRedis(): Promise<Redis> {
  if (!resolveRedisUrl() && process.env.VERCEL) {
    throw new Error("REDIS_URL is not configured");
  }
  if (redis.status === "wait") {
    await redis.connect();
  }
  return redis;
}
