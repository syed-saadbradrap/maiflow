import { NextResponse } from "next/server";
import { prisma } from "@/lib/db/prisma";
import { getRedis, isRedisConfigured } from "@/lib/redis/client";

export const dynamic = "force-dynamic";

export async function GET() {
  const checks: Record<string, "ok" | "error" | "skipped"> = {
    app: "ok",
    database: "error",
    redis: "skipped",
  };

  if (!process.env.DATABASE_URL) {
    checks.database = "error";
    return NextResponse.json(
      {
        status: "degraded",
        checks,
        message: "DATABASE_URL is not set",
        timestamp: new Date().toISOString(),
      },
      { status: 503 },
    );
  }

  try {
    await prisma.$queryRaw`SELECT 1`;
    checks.database = "ok";
  } catch {
    checks.database = "error";
  }

  if (isRedisConfigured()) {
    try {
      const redis = await getRedis();
      const pong = await redis.ping();
      checks.redis = pong === "PONG" ? "ok" : "error";
    } catch {
      checks.redis = "error";
    }
  }

  const healthy = checks.database === "ok";
  return NextResponse.json(
    {
      status: healthy ? "ok" : "degraded",
      checks,
      timestamp: new Date().toISOString(),
    },
    { status: healthy ? 200 : 503 },
  );
}
