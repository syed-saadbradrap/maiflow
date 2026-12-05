import { describe, expect, it } from "vitest";
import { buildPrismaDatasourceUrl } from "@/lib/db/prisma";

describe("buildPrismaDatasourceUrl", () => {
  it("adds serverless pool settings on Vercel/Neon", () => {
    const previousVercel = process.env.VERCEL;
    process.env.VERCEL = "1";
    try {
      const url = buildPrismaDatasourceUrl(
        "postgresql://user:pass@ep-x-pooler.c-15.us-east-1.aws.neon.tech/neondb?sslmode=require",
      );
      expect(url).toContain("pgbouncer=true");
      expect(url).toContain("connection_limit=1");
      expect(url).toContain("pool_timeout=20");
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
