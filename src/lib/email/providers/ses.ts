import {
  SESv2Client,
  SendEmailCommand,
  GetAccountCommand,
} from "@aws-sdk/client-sesv2";
import type { EmailMessage, EmailProvider, ProviderTestResult, SendEmailResult } from "@/lib/email/types";

export type SesSecrets = {
  region: string;
  accessKeyId: string;
  secretAccessKey: string;
  configurationSetName?: string;
};

export class SesEmailProvider implements EmailProvider {
  readonly type = "ses" as const;
  private readonly client: SESv2Client;

  constructor(private readonly secrets: SesSecrets) {
    this.client = new SESv2Client({
      region: secrets.region,
      credentials: {
        accessKeyId: secrets.accessKeyId,
        secretAccessKey: secrets.secretAccessKey,
      },
    });
  }

  async send(message: EmailMessage): Promise<SendEmailResult> {
    try {
      const response = await this.client.send(
        new SendEmailCommand({
          FromEmailAddress: message.from.name
            ? `${message.from.name} <${message.from.email}>`
            : message.from.email,
          Destination: {
            ToAddresses: [
              message.to.name ? `${message.to.name} <${message.to.email}>` : message.to.email,
            ],
          },
          ReplyToAddresses: message.replyTo
            ? [message.replyTo.name ? `${message.replyTo.name} <${message.replyTo.email}>` : message.replyTo.email]
            : undefined,
          Content: {
            Simple: {
              Subject: { Data: message.subject, Charset: "UTF-8" },
              Body: {
                Html: { Data: message.html, Charset: "UTF-8" },
                Text: message.text ? { Data: message.text, Charset: "UTF-8" } : undefined,
              },
            },
          },
          EmailTags: message.tags
            ? Object.entries(message.tags).map(([Name, Value]) => ({ Name, Value }))
            : undefined,
          ConfigurationSetName: this.secrets.configurationSetName,
          // SES supports List-Unsubscribe via headers in Content.Simple Headers? 
          // Use raw headers via EmailTags only for metadata; List-Unsubscribe set below via ConfigurationSet or custom headers when using Raw.
        }),
      );

      return {
        success: true,
        messageId: response.MessageId,
        accepted: true,
      };
    } catch (error) {
      const messageText = error instanceof Error ? error.message : "SES send failed";
      const retryable =
        messageText.includes("Throttl") ||
        messageText.includes("TooManyRequests") ||
        messageText.includes("ServiceUnavailable");
      return {
        success: false,
        errorCode: "SES_SEND_FAILED",
        errorMessage: messageText,
        retryable,
      };
    }
  }

  async testConnection(): Promise<ProviderTestResult> {
    try {
      const account = await this.client.send(new GetAccountCommand({}));
      const production = account.ProductionAccessEnabled ? "production" : "sandbox";
      return {
        ok: true,
        message: `SES connected (${production} access). Verify sender/domain identities in AWS before live sends.`,
      };
    } catch (error) {
      return {
        ok: false,
        message: error instanceof Error ? error.message : "SES connection failed",
      };
    }
  }
}
