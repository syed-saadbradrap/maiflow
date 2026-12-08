import { PrismaClient } from "@prisma/client";

type AppPrismaClient = ReturnType<typeof createPrismaClient>;

const globalForPrisma = globalThis as unknown as {
  prisma: AppPrismaClient | undefined;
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
      // Small per-isolate pool. Limit 1 starves parallel queries in one request (P2024).
      // Neon pooler still multiplexes; keep this low to avoid exhausting the project.
      if (!url.searchParams.has("connection_limit")) {
        url.searchParams.set("connection_limit", "5");
      }
      if (!url.searchParams.has("pool_timeout")) {
        url.searchParams.set("pool_timeout", "30");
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

export function isTransientDbError(error: unknown) {
  if (!error || typeof error !== "object") return false;
  const code = "code" in error ? String(error.code) : "";
  const message = "message" in error ? String(error.message) : "";
  return (
    code === "P1001" ||
    code === "P1017" ||
    code === "P2024" ||
    /timed out fetching a new connection/i.test(message) ||
    /can't reach database server/i.test(message) ||
    /connection reset|econnreset|etimedout|server closed the connection/i.test(message)
  );
}

export async function withTransientDbRetry<T>(operation: () => Promise<T>, attempts = 3): Promise<T> {
  let lastError: unknown;
  for (let attempt = 1; attempt <= attempts; attempt++) {
    try {
      return await operation();
    } catch (error) {
      lastError = error;
      if (!isTransientDbError(error) || attempt === attempts) throw error;
      await new Promise((resolve) => setTimeout(resolve, 250 * 2 ** (attempt - 1)));
    }
  }
  throw lastError;
}

function createPrismaClient() {
  const datasourceUrl = buildPrismaDatasourceUrl();
  const client = new PrismaClient({
    log: process.env.NODE_ENV === "development" ? ["error", "warn"] : ["error"],
    ...(datasourceUrl ? { datasources: { db: { url: datasourceUrl } } } : {}),
  });

  // Retry Neon cold-start / brief pooler blips without failing the whole request.
  return client.$extends({
    query: {
      async $allOperations({ args, query }) {
        return withTransientDbRetry(() => query(args));
      },
    },
  });
}

export const prisma = globalForPrisma.prisma ?? createPrismaClient();

// Cache across hot reloads (dev) and reused serverless isolates (prod).
globalForPrisma.prisma = prisma;

export type DbClient = typeof prisma;
