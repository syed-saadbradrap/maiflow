import { readFileSync, existsSync } from "node:fs";
import { resolve } from "node:path";
import { PrismaClient } from "@prisma/client";

function loadEnvFile(filePath: string, override = false) {
  if (!existsSync(filePath)) return;
  for (const line of readFileSync(filePath, "utf8").split(/\r?\n/)) {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith("#") || !trimmed.includes("=")) continue;
    const idx = trimmed.indexOf("=");
    const key = trimmed.slice(0, idx).trim();
    let value = trimmed.slice(idx + 1).trim();
    if (
      (value.startsWith('"') && value.endsWith('"')) ||
      (value.startsWith("'") && value.endsWith("'"))
    ) {
      value = value.slice(1, -1);
    }
    if (override || !(key in process.env)) process.env[key] = value;
  }
}

loadEnvFile(resolve(process.cwd(), ".env"));
loadEnvFile(resolve(process.cwd(), ".env.local"));
loadEnvFile(resolve(process.cwd(), ".env.vercel.import"), true);

function withImportDbUrl(raw: string | undefined) {
  if (!raw) return raw;
  try {
    const url = new URL(raw);
    url.searchParams.set("pgbouncer", "true");
    url.searchParams.set("connection_limit", "3");
    url.searchParams.set("pool_timeout", "60");
    url.searchParams.set("connect_timeout", "30");
    return url.toString();
  } catch {
    return raw;
  }
}

const prisma = new PrismaClient({
  datasources: {
    db: { url: withImportDbUrl(process.env.DATABASE_URL) },
  },
});

const csvPath = process.argv[2] || resolve(process.cwd(), ".data", "saad-emails.csv");

function normalizeEmail(value: string) {
  return value.trim().toLowerCase();
}

function isValidEmail(email: string) {
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email);
}

async function resolveOrganization() {
  for (const email of ["sga@mailflow.com", "demo@mailflow.dev"]) {
    const user = await prisma.user.findUnique({
      where: { email },
      select: { id: true, email: true },
    });
    if (!user) continue;
    const membership = await prisma.member.findFirst({
      where: { userId: user.id, organization: { status: { not: "suspended" } } },
      include: { organization: { select: { id: true, name: true } } },
      orderBy: { createdAt: "asc" },
    });
    if (membership) {
      return {
        organizationId: membership.organization.id,
        organizationName: membership.organization.name,
        userEmail: user.email,
      };
    }
  }
  throw new Error("Demo workspace not found for sga@mailflow.com / demo@mailflow.dev");
}

async function main() {
  const db = process.env.DATABASE_URL || "";
  console.log("DB host:", db.includes("@") ? db.split("@")[1]?.slice(0, 90) : "(missing)");

  const text = readFileSync(csvPath, "utf8");
  const unique = [
    ...new Set(
      text
        .split(/\r?\n/)
        .slice(1)
        .map((line) => normalizeEmail(line.split(",")[0] || ""))
        .filter((email) => email && isValidEmail(email)),
    ),
  ];
  console.log(`Parsed ${unique.length} unique emails`);

  const ctx = await resolveOrganization();
  console.log(`Target org: ${ctx.organizationName} (${ctx.organizationId}) user=${ctx.userEmail}`);

  const list = await prisma.contactList.upsert({
    where: {
      organizationId_name: {
        organizationId: ctx.organizationId,
        name: "Saad Import Dec 2026",
      },
    },
    update: {},
    create: {
      organizationId: ctx.organizationId,
      name: "Saad Import Dec 2026",
      description: "Imported from email addresses to saad.xlsx",
    },
  });

  const result = await prisma.contact.createMany({
    data: unique.map((email) => ({
      organizationId: ctx.organizationId,
      email,
      status: "subscribed" as const,
      consentStatus: "opted_in" as const,
      source: "import:saad-xlsx",
    })),
    skipDuplicates: true,
  });

  // Ensure status/consent for any that already existed.
  await prisma.contact.updateMany({
    where: {
      organizationId: ctx.organizationId,
      email: { in: unique },
    },
    data: {
      status: "subscribed",
      consentStatus: "opted_in",
      suppressed: false,
      source: "import:saad-xlsx",
    },
  });

  const contacts = await prisma.contact.findMany({
    where: {
      organizationId: ctx.organizationId,
      email: { in: unique },
    },
    select: { id: true, email: true },
  });

  await prisma.contactListMember.createMany({
    data: contacts.map((contact) => ({
      contactId: contact.id,
      listId: list.id,
    })),
    skipDuplicates: true,
  });

  console.log(
    JSON.stringify(
      {
        ok: true,
        createdThisRun: result.count,
        linkedContacts: contacts.length,
        listId: list.id,
        listName: list.name,
        organizationId: ctx.organizationId,
        organizationName: ctx.organizationName,
      },
      null,
      2,
    ),
  );
}

main()
  .catch((error) => {
    console.error(error);
    process.exitCode = 1;
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
