export const OUTBOUND_WEBHOOK_EVENTS = [
  "contact.created",
  "contact.updated",
  "contact.unsubscribed",
  "campaign.sent",
  "email.clicked",
  "email.bounced",
  "email.complained",
] as const;

export type OutboundWebhookEvent = (typeof OUTBOUND_WEBHOOK_EVENTS)[number];

export function isOutboundWebhookEvent(value: string): value is OutboundWebhookEvent {
  return (OUTBOUND_WEBHOOK_EVENTS as readonly string[]).includes(value);
}
