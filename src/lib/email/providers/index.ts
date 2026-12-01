import type { EmailProviderType } from "@prisma/client";
import { decryptSecret } from "@/lib/crypto/secrets";
import { DevelopmentEmailProvider } from "@/lib/email/providers/development";
import { SmtpEmailProvider, type SmtpSecrets } from "@/lib/email/providers/smtp";
import { SesEmailProvider, type SesSecrets } from "@/lib/email/providers/ses";
import type { EmailProvider } from "@/lib/email/types";
import { ValidationError } from "@/lib/errors";

export function createEmailProvider(params: {
  organizationId: string;
  type: EmailProviderType;
  secretsEncrypted?: string | null;
  allowLiveSending: boolean;
}): EmailProvider {
  if (params.type === "development") {
    return new DevelopmentEmailProvider(params.organizationId);
  }

  if (!params.allowLiveSending) {
    throw new ValidationError(
      "Live email sending is disabled. Set ENABLE_EMAIL_SENDING=true and configure a provider to send externally.",
    );
  }

  if (!params.secretsEncrypted) {
    throw new ValidationError("Provider credentials are missing");
  }

  const secretsJson = decryptSecret(params.secretsEncrypted);
  const secrets = JSON.parse(secretsJson) as Record<string, unknown>;

  if (params.type === "smtp") {
    return new SmtpEmailProvider(secrets as SmtpSecrets);
  }

  if (params.type === "ses") {
    return new SesEmailProvider(secrets as SesSecrets);
  }

  throw new ValidationError(`Unsupported provider type: ${params.type}`);
}
