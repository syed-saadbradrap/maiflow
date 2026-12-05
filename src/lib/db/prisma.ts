import { PrismaClient } from "@prisma/client";

const globalForPrisma = globalThis as unknown as {
  prisma: PrismaClient | undefined;
};

/**
 * Neon + Vercel serverless: prefer the pooled URL and keep Prisma's per-instance
 * pool tiny so concurrent lambdas don't exhaust Neon (errors like
 * "Timed out fetching a new connection from the connection pool").
 */
export function buildPrismaDatasourceUrl(rawUrl = process.env.DATABASE_URL): string | undefined {
  if (!rawUrl) return undefined;

  try {
    const url = new URL(rawUrl);
    const isServerless = Boolean(process.env.VERCEL || process.env.AWS_LAMBDA_FUNCTION_NAME);
    const host = url.hostname.toLowerCase();
    const isNeon = host.includes("neon.tech") || host.includes("-pooler.");

    if (isNeon || url.searchParams.get("pgbouncer") === "true") {
      url.searchParams.set("pgbouncer", "true");
    }

    if (isServerless) {
      // One connection per isolate; Neon pooler multiplexes upstream.
      if (!url.searchParams.has("connection_limit")) {
        url.searchParams.set("connection_limit", "1");
      }
      if (!url.searchParams.has("pool_timeout")) {
        url.searchParams.set("pool_timeout", "20");
      }
      if (!url.searchParams.has("connect_timeout")) {
        url.searchParams.set("connect_timeout", "15");
      }
    }

    return url.toString();
  } catch {
    return rawUrl;
  }
}

function createPrismaClient() {
  const datasourceUrl = buildPrismaDatasourceUrl();
  return new PrismaClient({
    log: process.env.NODE_ENV === "development" ? ["error", "warn"] : ["error"],
    ...(datasourceUrl ? { datasources: { db: { url: datasourceUrl } } } : {}),
  });
}

export const prisma = globalForPrisma.prisma ?? createPrismaClient();

// Cache across hot reloads (dev) and reused serverless isolates (prod).
globalForPrisma.prisma = prisma;

export type DbClient = typeof prisma;
