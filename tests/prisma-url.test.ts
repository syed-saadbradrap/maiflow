import { describe, expect, it, vi } from "vitest";
import {
  buildPrismaDatasourceUrl,
  isTransientDbError,
  withTransientDbRetry,
} from "@/lib/db/prisma";

describe("buildPrismaDatasourceUrl", () => {
  it("adds serverless pool settings on Vercel/Neon", () => {
    const previousVercel = process.env.VERCEL;
    process.env.VERCEL = "1";
    try {
      const url = buildPrismaDatasourceUrl(
        "postgresql://user:pass@ep-x-pooler.c-15.us-east-1.aws.neon.tech/neondb?sslmode=require",
      );
      expect(url).toContain("pgbouncer=true");
      expect(url).toContain("connection_limit=5");
      expect(url).toContain("pool_timeout=30");
      expect(url).toContain("connect_timeout=15");
    } finally {
      if (previousVercel === undefined) delete process.env.VERCEL;
      else process.env.VERCEL = previousVercel;
    }
  });

  it("leaves local urls alone when not serverless", () => {
    const previousVercel = process.env.VERCEL;
    delete process.env.VERCEL;
    try {
      const raw = "postgresql://mailflow:mailflow@localhost:5432/mailflow?schema=public";
      expect(buildPrismaDatasourceUrl(raw)).toBe(raw);
    } finally {
      if (previousVercel !== undefined) process.env.VERCEL = previousVercel;
    }
  });
});

describe("transient db retry", () => {
  it("detects Neon unreachable / pool timeout errors", () => {
    expect(isTransientDbError({ code: "P1001", message: "Can't reach database server" })).toBe(true);
    expect(isTransientDbError({ code: "P2024", message: "Timed out fetching a new connection" })).toBe(
      true,
    );
    expect(isTransientDbError({ code: "P2002", message: "Unique constraint" })).toBe(false);
  });

  it("retries transient failures then succeeds", async () => {
    const op = vi
      .fn()
      .mockRejectedValueOnce({ code: "P1001", message: "Can't reach database server" })
      .mockResolvedValueOnce("ok");
    await expect(withTransientDbRetry(op, 3)).resolves.toBe("ok");
    expect(op).toHaveBeenCalledTimes(2);
  });
});
