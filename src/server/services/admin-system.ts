import { prisma } from "@/lib/db/prisma";
import { getRedis } from "@/lib/redis/client";
import { getActiveStorageProvider } from "@/lib/storage";
import { getQueueHealthSummary } from "@/server/services/admin-infrastructure";
import { createLogger } from "@/lib/logger";

const log = createLogger("admin-system");

export async function getDatabaseStatus() {
  const started = Date.now();
  try {
    await prisma.$queryRaw`SELECT 1`;
    return { ok: true, latencyMs: Date.now() - started };
  } catch (error) {
    log.warn({ err: error }, "Database health check failed");
    return {
      ok: false,
      latencyMs: Date.now() - started,
      error: error instanceof Error ? error.message : "Database unavailable",
    };
  }
}

export async function getRedisStatus() {
  const started = Date.now();
  try {
    const client = await getRedis();
    const pong = await client.ping();
    return {
      ok: pong === "PONG",
      latencyMs: Date.now() - started,
      urlHost: safeRedisHost(),
    };
  } catch (error) {
    return {
      ok: false,
      latencyMs: Date.now() - started,
      urlHost: safeRedisHost(),
      error: error instanceof Error ? error.message : "Redis unavailable",
    };
  }
}

function safeRedisHost() {
  try {
    return new URL(process.env.REDIS_URL ?? "redis://localhost:6379").host;
  } catch {
    return "invalid-REDIS_URL";
  }
}

export async function getStorageStatus() {
  const provider = getActiveStorageProvider();
  return {
    ok: true,
    provider,
    blobConfigured: Boolean(process.env.BLOB_READ_WRITE_TOKEN),
    note:
      provider === "local"
        ? "Using local .data/uploads fallback (dev only)."
        : "Vercel Blob token detected.",
  };
}

export async function getWorkerHealth() {
  const queues = await getQueueHealthSummary();
  // Without a dedicated heartbeat registry, infer worker health from Redis + queue reachability.
  return {
    ok: queues.available,
    inferred: true,
    activeJobs: queues.activeJobs,
    failedJobs: queues.failedJobs,
    waitingJobs: queues.waitingJobs,
    note: queues.available
      ? "Redis/queues reachable. Run `npm run worker` for background processing."
      : "Queues unreachable — workers cannot process jobs until Redis is available.",
  };
}

export async function getSystemHealth() {
  const [database, redis, storage, workers, queues] = await Promise.all([
    getDatabaseStatus(),
    getRedisStatus(),
    getStorageStatus(),
    getWorkerHealth(),
    getQueueHealthSummary(),
  ]);

  const checks = [
    { name: "database", ok: database.ok },
    { name: "redis", ok: redis.ok },
    { name: "storage", ok: storage.ok },
    { name: "workers", ok: workers.ok },
  ];

  return {
    ok: checks.every((check) => check.ok),
    checks,
    database,
    redis,
    storage,
    workers,
    queues,
    stripeConfigured: Boolean(process.env.STRIPE_SECRET_KEY?.trim()),
    appUrl: process.env.NEXT_PUBLIC_APP_URL || process.env.BETTER_AUTH_URL || null,
  };
}

export async function listPlatformAuditLogs(params?: {
  page?: number;
  pageSize?: number;
  q?: string;
}) {
  const page = Math.max(1, params?.page ?? 1);
  const pageSize = Math.min(100, Math.max(1, params?.pageSize ?? 50));
  const where = params?.q?.trim()
    ? {
        OR: [
          { action: { contains: params.q.trim(), mode: "insensitive" as const } },
          { resourceType: { contains: params.q.trim(), mode: "insensitive" as const } },
          { resourceId: { contains: params.q.trim(), mode: "insensitive" as const } },
        ],
      }
    : {};

  const [total, items] = await Promise.all([
    prisma.auditLog.count({ where }),
    prisma.auditLog.findMany({
      where,
      orderBy: { createdAt: "desc" },
      skip: (page - 1) * pageSize,
      take: pageSize,
      include: {
        user: { select: { id: true, email: true, name: true } },
        organization: { select: { id: true, name: true, slug: true } },
      },
    }),
  ]);

  return {
    items,
    total,
    page,
    pageSize,
    pageCount: Math.max(1, Math.ceil(total / pageSize)),
  };
}

export async function listPlatformActivity(params?: { limit?: number }) {
  return prisma.activity.findMany({
    orderBy: { createdAt: "desc" },
    take: params?.limit ?? 50,
    include: {
      organization: { select: { id: true, name: true, slug: true } },
    },
  });
}
