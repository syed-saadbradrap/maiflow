import Redis from "ioredis";
import { createLogger } from "@/lib/logger";

const log = createLogger("redis");

const globalForRedis = globalThis as unknown as {
  redis: Redis | undefined;
};

export function isRedisConfigured() {
  return Boolean(process.env.REDIS_URL?.trim());
}

function createRedisClient() {
  const url = process.env.REDIS_URL?.trim() || "redis://localhost:6379";
  const client = new Redis(url, {
    maxRetriesPerRequest: 1,
    enableReadyCheck: true,
    lazyConnect: true,
    connectTimeout: 1500,
    retryStrategy: () => null,
  });

  client.on("error", (error) => {
    log.warn({ err: error }, "Redis connection error");
  });

  return client;
}

export const redis = globalForRedis.redis ?? createRedisClient();

if (process.env.NODE_ENV !== "production") {
  globalForRedis.redis = redis;
}

export async function getRedis(): Promise<Redis> {
  if (!process.env.REDIS_URL?.trim() && process.env.VERCEL) {
    throw new Error("REDIS_URL is not configured");
  }
  if (redis.status === "wait") {
    await redis.connect();
  }
  return redis;
}
