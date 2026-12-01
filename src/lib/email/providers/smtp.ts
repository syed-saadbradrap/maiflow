import nodemailer, { type Transporter } from "nodemailer";
import type { EmailMessage, EmailProvider, ProviderTestResult, SendEmailResult } from "@/lib/email/types";

export type SmtpSecrets = {
  host: string;
  port: number;
  username?: string;
  password?: string;
  encryption?: "none" | "tls" | "ssl";
};

export class SmtpEmailProvider implements EmailProvider {
  readonly type = "smtp" as const;
  private readonly transporter: Transporter;

  constructor(private readonly secrets: SmtpSecrets) {
    const secure = secrets.encryption === "ssl" || secrets.port === 465;
    this.transporter = nodemailer.createTransport({
      host: secrets.host,
      port: secrets.port,
      secure,
      auth:
        secrets.username || secrets.password
          ? {
              user: secrets.username,
              pass: secrets.password,
            }
          : undefined,
      requireTLS: secrets.encryption === "tls",
    });
  }

  async send(message: EmailMessage): Promise<SendEmailResult> {
    try {
      const info = await this.transporter.sendMail({
        from: message.from.name
          ? `"${message.from.name}" <${message.from.email}>`
          : message.from.email,
        to: message.to.name ? `"${message.to.name}" <${message.to.email}>` : message.to.email,
        replyTo: message.replyTo
          ? message.replyTo.name
            ? `"${message.replyTo.name}" <${message.replyTo.email}>`
            : message.replyTo.email
          : undefined,
        subject: message.subject,
        html: message.html,
        text: message.text,
        headers: message.headers,
        messageId: message.idempotencyKey ? `<${message.idempotencyKey}@mailflow>` : undefined,
      });

      return {
        success: true,
        messageId: info.messageId,
        accepted: true,
      };
    } catch (error) {
      return {
        success: false,
        errorCode: "SMTP_SEND_FAILED",
        errorMessage: error instanceof Error ? error.message : "SMTP send failed",
        retryable: true,
      };
    }
  }

  async testConnection(): Promise<ProviderTestResult> {
    try {
      await this.transporter.verify();
      return { ok: true, message: "SMTP connection verified" };
    } catch (error) {
      return {
        ok: false,
        message: error instanceof Error ? error.message : "SMTP connection failed",
      };
    }
  }
}
