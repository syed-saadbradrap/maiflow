/**
 * One-off production SMTP setup. Pass secrets via env — never commit them.
 *
 * SMTP_USER SMTP_PASS SMTP_FROM required.
 */
import { readFileSync, existsSync } from "node:fs";
import { resolve } from "node:path";
import { PrismaClient } from "@prisma/client";
import { encryptSecret } from "../src/lib/crypto/secrets";
import { createEmailProvider } from "../src/lib/email/providers";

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

// Live send path for this script's provider test/send.
process.env.ENABLE_EMAIL_SENDING = "true";

function withDbUrl(raw: string | undefined) {
  if (!raw) return raw;
  try {
    const url = new URL(raw);
    url.searchParams.set("pgbouncer", "true");
    url.searchParams.set("connection_limit", "3");
    url.searchParams.set("connect_timeout", "30");
    return url.toString();
  } catch {
    return raw;
  }
}

const prisma = new PrismaClient({
  datasources: { db: { url: withDbUrl(process.env.DATABASE_URL) } },
});

async function main() {
  const username = process.env.SMTP_USER?.trim();
  const password = process.env.SMTP_PASS?.replace(/\s+/g, "")?.trim();
  const fromEmail = (process.env.SMTP_FROM || username || "").trim();
  const testTo = (process.env.SMTP_TEST_TO || fromEmail).trim();

  if (!username || !password || !fromEmail) {
    throw new Error("SMTP_USER, SMTP_PASS, and SMTP_FROM are required");
  }

  const user = await prisma.user.findUnique({
    where: { email: "sga@mailflow.com" },
    select: { id: true },
  });
  if (!user) throw new Error("sga@mailflow.com user not found");

  const membership = await prisma.member.findFirst({
    where: { userId: user.id, organization: { status: { not: "suspended" } } },
    include: { organization: true },
    orderBy: { createdAt: "asc" },
  });
  if (!membership) throw new Error("No workspace for sga@mailflow.com");

  const organizationId = membership.organizationId;
  console.log(`Org: ${membership.organization.name} (${organizationId})`);

  const secrets = {
    host: "smtp.gmail.com",
    port: 587,
    username,
    password,
    encryption: "tls" as const,
  };
  const secretsEncrypted = encryptSecret(JSON.stringify(secrets));

  await prisma.emailProviderConfig.updateMany({
    where: { organizationId, isDefault: true },
    data: { isDefault: false },
  });

  const existingSmtp = await prisma.emailProviderConfig.findFirst({
    where: { organizationId, type: "smtp", name: "Gmail SMTP" },
  });

  const provider = existingSmtp
    ? await prisma.emailProviderConfig.update({
        where: { id: existingSmtp.id },
        data: {
          isDefault: true,
          isActive: true,
          secretsEncrypted,
          rateLimitPerSecond: 5,
          dailyLimit: 400,
          lastError: null,
          config: { fromHint: fromEmail, note: "Gmail app password SMTP" },
        },
      })
    : await prisma.emailProviderConfig.create({
        data: {
          organizationId,
          type: "smtp",
          name: "Gmail SMTP",
          isDefault: true,
          isActive: true,
          secretsEncrypted,
          rateLimitPerSecond: 5,
          dailyLimit: 400,
          config: { fromHint: fromEmail, note: "Gmail app password SMTP" },
        },
      });

  await prisma.organizationSettings.upsert({
    where: { organizationId },
    update: {
      fromEmail,
      fromName: "MailFlow",
      replyToEmail: fromEmail,
    },
    create: {
      organizationId,
      fromEmail,
      fromName: "MailFlow",
      replyToEmail: fromEmail,
      companyName: membership.organization.name,
    },
  });

  console.log(`Provider ready: ${provider.id} (default smtp)`);

  const client = createEmailProvider({
    organizationId,
    type: "smtp",
    secretsEncrypted,
    allowLiveSending: true,
  });

  const verify = await client.testConnection();
  console.log("SMTP verify:", verify);

  if (!verify.ok) {
    throw new Error(`SMTP verify failed: ${verify.message}`);
  }

  const sendResult = await client.send({
    from: { email: fromEmail, name: "MailFlow Test" },
    to: { email: testTo },
    subject: "MailFlow SMTP test",
    html: "<p>MailFlow Gmail SMTP is working.</p><p>This is a connection test message.</p>",
    text: "MailFlow Gmail SMTP is working. This is a connection test message.",
    idempotencyKey: `smtp-test-${Date.now()}`,
  });
  console.log("Test send:", {
    success: sendResult.success,
    messageId: sendResult.messageId,
    errorMessage: sendResult.errorMessage,
    to: testTo,
  });

  if (!sendResult.success) {
    process.exitCode = 1;
  }
}

main()
  .catch((error) => {
    console.error(error instanceof Error ? error.message : error);
    process.exitCode = 1;
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
