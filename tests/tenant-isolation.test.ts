import { beforeAll, describe, expect, it } from "vitest";
import { PrismaClient } from "@prisma/client";
import { listContacts } from "../src/server/services/contacts";

const prisma = new PrismaClient();

describe("tenant isolation for contacts", () => {
  let acmeId = "";
  let northstarId = "";

  beforeAll(async () => {
    const acme = await prisma.organization.findUnique({ where: { slug: "acme-marketing" } });
    const northstar = await prisma.organization.findUnique({ where: { slug: "northstar-studio" } });
    if (!acme || !northstar) {
      throw new Error("Seed organizations missing — run npm run db:seed first");
    }
    acmeId = acme.id;
    northstarId = northstar.id;
  });

  it("does not leak northstar-only contacts into acme queries", async () => {
    const acmeContacts = await listContacts(acmeId, {
      q: "northstar-only@example.com",
      page: 1,
      pageSize: 25,
      sort: "createdAt",
      order: "desc",
    });
    expect(acmeContacts.total).toBe(0);

    const northstarContacts = await listContacts(northstarId, {
      q: "northstar-only@example.com",
      page: 1,
      pageSize: 25,
      sort: "createdAt",
      order: "desc",
    });
    expect(northstarContacts.total).toBe(1);
    expect(northstarContacts.items[0]?.email).toBe("northstar-only@example.com");
  });
});
