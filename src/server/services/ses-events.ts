import { prisma } from "@/lib/db/prisma";
import { createLogger } from "@/lib/logger";
import { verifySnsMessageSignature } from "@/lib/security/sns-verify";
import { recordBounceEvent, recordComplaintEvent } from "@/server/services/tracking";

const log = createLogger("ses-events");

type SesMail = {
  messageId?: string;
  destination?: string[];
};

type SesBounceNotification = {
  notificationType?: string;
  mail?: SesMail;
  bounce?: {
    bounceType?: string;
    bouncedRecipients?: Array<{ emailAddress?: string }>;
  };
  complaint?: {
    complainedRecipients?: Array<{ emailAddress?: string }>;
  };
};

/**
 * Apply an SES/SNS delivery notification to campaign recipients + contact suppression.
 * Looks up recipients by provider message id first, then by destination email + recent send.
 */
export async function applySesNotification(notification: SesBounceNotification) {
  const type = notification.notificationType;
  if (!type || !["Bounce", "Complaint"].includes(type)) {
    return { handled: false as const, reason: "unsupported_type" };
  }

  const messageId = notification.mail?.messageId;
  const destination =
    notification.bounce?.bouncedRecipients?.[0]?.emailAddress ||
    notification.complaint?.complainedRecipients?.[0]?.emailAddress ||
    notification.mail?.destination?.[0];

  const recipient =
    (messageId
      ? await prisma.campaignRecipient.findFirst({
          where: { providerMessageId: messageId },
          orderBy: { sentAt: "desc" },
        })
      : null) ??
    (destination
      ? await prisma.campaignRecipient.findFirst({
          where: {
            email: destination.trim().toLowerCase(),
            status: "sent",
          },
          orderBy: { sentAt: "desc" },
        })
      : null);

  if (!recipient) {
    log.warn({ messageId, destination, type }, "SES event did not match a campaign recipient");
    return { handled: false as const, reason: "recipient_not_found" };
  }

  if (type === "Bounce") {
    const bounceType = notification.bounce?.bounceType?.toLowerCase() === "transient" ? "soft" : "hard";
    await recordBounceEvent({
      organizationId: recipient.organizationId,
      campaignId: recipient.campaignId,
      recipientId: recipient.id,
      contactId: recipient.contactId,
      bounceType,
    });
    return { handled: true as const, type: "bounce" as const, bounceType, recipientId: recipient.id };
  }

  await recordComplaintEvent({
    organizationId: recipient.organizationId,
    campaignId: recipient.campaignId,
    recipientId: recipient.id,
    contactId: recipient.contactId,
  });
  return { handled: true as const, type: "complaint" as const, recipientId: recipient.id };
}

export async function handleSesSnsPayload(rawBody: string) {
  // Cryptographic verification of SNS SigningCertURL + Signature (required in production).
  // Set SES_SNS_SKIP_VERIFY=true only for local fixtures.
  const skipVerify = process.env.SES_SNS_SKIP_VERIFY === "true";
  const envelope = skipVerify
    ? (JSON.parse(rawBody) as {
        Type?: string;
        SubscribeURL?: string;
        Message?: string;
      })
    : await verifySnsMessageSignature(rawBody);

  if (envelope.Type === "SubscriptionConfirmation" && envelope.SubscribeURL) {
    // Auto-confirm only when explicitly enabled — operators should prefer confirming in AWS console.
    if (process.env.SES_SNS_AUTO_CONFIRM === "true") {
      await fetch(envelope.SubscribeURL);
      return { handled: true as const, type: "subscription_confirmation" as const };
    }
    log.info("SES SNS subscription confirmation received; confirm manually in AWS or set SES_SNS_AUTO_CONFIRM=true");
    return { handled: true as const, type: "subscription_confirmation_pending" as const };
  }

  if (envelope.Type === "Notification" && envelope.Message) {
    const notification = JSON.parse(envelope.Message) as SesBounceNotification;
    return applySesNotification(notification);
  }

  return { handled: false as const, reason: "unrecognized_sns_payload" };
}
