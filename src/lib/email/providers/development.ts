import { mkdir, writeFile } from "node:fs/promises";
import path from "node:path";
import type { EmailMessage, EmailProvider, ProviderTestResult, SendEmailResult } from "@/lib/email/types";
import { createLogger } from "@/lib/logger";
import { prisma } from "@/lib/db/prisma";

const log = createLogger("email.dev");

export class DevelopmentEmailProvider implements EmailProvider {
  readonly type = "development" as const;

  constructor(private readonly organizationId: string) {}

  async send(message: EmailMessage): Promise<SendEmailResult> {
    const messageId = `dev_${Date.now()}_${Math.random().toString(36).slice(2, 10)}`;
    const dir = path.join(process.cwd(), ".data", "outbox", this.organizationId);
    await mkdir(dir, { recursive: true });
    const filePath = path.join(dir, `${messageId}.json`);
    await writeFile(
      filePath,
      JSON.stringify(
        {
          messageId,
          ...message,
          storedAt: new Date().toISOString(),
        },
        null,
        2,
      ),
      "utf8",
    );

    await prisma.emailOutbox.create({
      data: {
        organizationId: this.organizationId,
        campaignId: message.tags?.campaignId,
        recipientId: message.tags?.recipientId,
        toEmail: message.to.email,
        subject: message.subject,
        htmlContent: message.html,
        textContent: message.text,
        headers: message.headers,
        providerType: "development",
        meta: {
          messageId,
          filePath,
          idempotencyKey: message.idempotencyKey,
        },
      },
    });

    log.info(
      {
        to: message.to.email,
        subject: message.subject,
        messageId,
      },
      "Development provider stored outbound email (not delivered externally)",
    );

    return {
      success: true,
      messageId,
      accepted: true,
    };
  }

  async testConnection(): Promise<ProviderTestResult> {
    return {
      ok: true,
      message: "Development provider is ready. Emails are written to .data/outbox and email_outbox.",
    };
  }
}
