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

loadEnvFile(resolve(process.cwd(), ".env.vercel.check"), true);

function withDbUrl(raw: string | undefined) {
  if (!raw) return raw;
  try {
    const url = new URL(raw);
    url.searchParams.set("pgbouncer", "true");
    url.searchParams.set("connection_limit", "3");
    return url.toString();
  } catch {
    return raw;
  }
}

const prisma = new PrismaClient({
  datasources: { db: { url: withDbUrl(process.env.DATABASE_URL) } },
});

async function main() {
  const user = await prisma.user.findUnique({
    where: { email: "sga@mailflow.com" },
    select: { id: true, email: true },
  });
  if (!user) throw new Error("sga user missing");

  const membership = await prisma.member.findFirst({
    where: { userId: user.id, organization: { status: { not: "suspended" } } },
    include: { organization: { select: { id: true, name: true } } },
    orderBy: { createdAt: "asc" },
  });
  if (!membership) throw new Error("workspace missing");
  const organizationId = membership.organizationId;

  const [list, listCount, contactCount, providers, settings] = await Promise.all([
    prisma.contactList.findFirst({
      where: { organizationId, name: "Saad Import Dec 2026" },
      select: { id: true, name: true },
    }),
    prisma.contactListMember.count({
      where: { list: { organizationId, name: "Saad Import Dec 2026" } },
    }),
    prisma.contact.count({
      where: { organizationId, source: "import:saad-xlsx", status: "subscribed" },
    }),
    prisma.emailProviderConfig.findMany({
      where: { organizationId, isActive: true },
      select: {
        id: true,
        name: true,
        type: true,
        isDefault: true,
        lastTestedAt: true,
        lastError: true,
        secretsEncrypted: true,
      },
      orderBy: [{ isDefault: "desc" }, { name: "asc" }],
    }),
    prisma.organizationSettings.findUnique({
      where: { organizationId },
      select: { fromEmail: true, fromName: true, replyToEmail: true },
    }),
  ]);

  console.log(
    JSON.stringify(
      {
        enableEmailSending: process.env.ENABLE_EMAIL_SENDING,
        organization: membership.organization.name,
        list: list ? { name: list.name, members: listCount } : null,
        importedSubscribedContacts: contactCount,
        from: settings,
        providers: providers.map((p) => ({
          name: p.name,
          type: p.type,
          isDefault: p.isDefault,
          hasSecrets: Boolean(p.secretsEncrypted),
          lastTestedAt: p.lastTestedAt,
          lastError: p.lastError,
        })),
      },
      null,
      2,
    ),
  );
}

main()
  .catch((e) => {
    console.error(e);
    process.exitCode = 1;
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
