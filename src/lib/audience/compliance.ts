import type { ConsentStatus, ContactStatus } from "@prisma/client";

const NON_REACTIVATABLE_STATUSES: ContactStatus[] = [
  "unsubscribed",
  "bounced",
  "cleaned",
  "complained",
  "suppressed",
];

/**
 * Imports must never silently reactivate suppressed / opted-out contacts.
 */
export function isProtectedFromReactivation(contact: {
  status: ContactStatus;
  suppressed: boolean;
  consentStatus: ConsentStatus;
}) {
  if (contact.suppressed) return true;
  if (NON_REACTIVATABLE_STATUSES.includes(contact.status)) return true;
  if (contact.consentStatus === "opted_out") return true;
  return false;
}

export function mergeImportStatus(params: {
  existing?: {
    status: ContactStatus;
    suppressed: boolean;
    consentStatus: ConsentStatus;
  } | null;
  incomingStatus?: ContactStatus;
  incomingConsent?: ConsentStatus;
}) {
  if (!params.existing) {
    return {
      status: params.incomingStatus ?? "subscribed",
      consentStatus: params.incomingConsent ?? "pending",
      suppressed: params.incomingStatus === "suppressed",
      reactivated: false,
    };
  }

  if (isProtectedFromReactivation(params.existing)) {
    return {
      status: params.existing.status,
      consentStatus: params.existing.consentStatus,
      suppressed: params.existing.suppressed || params.existing.status === "suppressed",
      reactivated: false,
    };
  }

  return {
    status: params.incomingStatus ?? params.existing.status,
    consentStatus: params.incomingConsent ?? params.existing.consentStatus,
    suppressed: params.existing.suppressed,
    reactivated: false,
  };
}
