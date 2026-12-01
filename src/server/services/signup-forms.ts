import type { Prisma } from "@prisma/client";
import { randomBytes } from "node:crypto";
import { prisma } from "@/lib/db/prisma";
import { NotFoundError, ValidationError } from "@/lib/errors";
import { writeAuditLog } from "@/server/audit";
import {
  createEmptyFormDocument,
  isSignupFormDocument,
  validateSignupFormDocument,
} from "@/lib/signup-forms/document";
import type { SignupFormDocument, SignupFormSettings } from "@/lib/signup-forms/types";
import { DEFAULT_FORM_SETTINGS } from "@/lib/signup-forms/types";
import type { SignupFormInput } from "@/lib/validations/signup-forms";
import { enforceFormRateLimit } from "@/lib/security/form-rate-limit";
import { verifyCaptchaToken } from "@/lib/signup-forms/captcha";
import {
  signConfirmSubscriptionToken,
  verifyConfirmSubscriptionToken,
} from "@/lib/crypto/secrets";
import { createEmailProvider } from "@/lib/email/providers";
import { resolveProviderForSend } from "@/server/services/email-providers";
import { personalizeTemplate } from "@/lib/email/personalize";
import { dispatchAutomationTrigger } from "@/server/services/automation-triggers";

function asFormDocument(value: unknown): SignupFormDocument {
  if (!isSignupFormDocument(value)) throw new ValidationError("Invalid signup form document");
  return value;
}

function resolveSettings(
  form: { settings: unknown; config: unknown; formJson: unknown },
): SignupFormSettings {
  if (isSignupFormDocument(form.formJson)) {
    return { ...DEFAULT_FORM_SETTINGS, ...form.formJson.settings };
  }
  const settings = (form.settings ?? form.config ?? {}) as Partial<SignupFormSettings> & {
    listId?: string;
    tagId?: string;
    doubleOptIn?: boolean;
  };
  return {
    ...DEFAULT_FORM_SETTINGS,
    ...settings,
    listIds: settings.listIds?.length
      ? settings.listIds
      : settings.listId
        ? [settings.listId]
        : DEFAULT_FORM_SETTINGS.listIds,
    tagIds: settings.tagIds?.length
      ? settings.tagIds
      : settings.tagId
        ? [settings.tagId]
        : DEFAULT_FORM_SETTINGS.tagIds,
  };
}

export async function listSignupForms(organizationId: string) {
  return prisma.signupForm.findMany({
    where: { organizationId },
    orderBy: { updatedAt: "desc" },
    include: {
      _count: { select: { submissions: true } },
    },
  });
}

export async function getSignupForm(organizationId: string, formId: string) {
  const form = await prisma.signupForm.findFirst({
    where: { id: formId, organizationId },
    include: {
      submissions: { take: 25, orderBy: { createdAt: "desc" } },
    },
  });
  if (!form) throw new NotFoundError("Signup form not found");
  return form;
}

export async function createSignupForm(params: {
  organizationId: string;
  userId: string;
  input: SignupFormInput;
}) {
  const formJson = asFormDocument(params.input.formJson ?? createEmptyFormDocument(params.input.formType));
  formJson.formType = params.input.formType;
  const errors = validateSignupFormDocument(formJson);
  if (errors.length) throw new ValidationError(errors.join("; "));

  try {
    const form = await prisma.signupForm.create({
      data: {
        organizationId: params.organizationId,
        createdById: params.userId,
        name: params.input.name,
        formType: params.input.formType,
        status: "draft",
        formJson: formJson as unknown as Prisma.InputJsonValue,
        settings: formJson.settings as unknown as Prisma.InputJsonValue,
        config: formJson.settings as unknown as Prisma.InputJsonValue,
      },
    });
    await writeAuditLog({
      action: "signup_form.created",
      organizationId: params.organizationId,
      userId: params.userId,
      resourceType: "signup_form",
      resourceId: form.id,
    });
    return form;
  } catch (error) {
    if (error && typeof error === "object" && "code" in error && (error as { code?: string }).code === "P2002") {
      throw new ValidationError("A signup form with this name already exists");
    }
    throw error;
  }
}

export async function updateSignupForm(params: {
  organizationId: string;
  userId: string;
  formId: string;
  input: Partial<SignupFormInput>;
}) {
  await getSignupForm(params.organizationId, params.formId);
  let formJson = params.input.formJson;
  if (formJson !== undefined) {
    const doc = asFormDocument(formJson);
    if (params.input.formType) doc.formType = params.input.formType;
    const errors = validateSignupFormDocument(doc);
    if (errors.length) throw new ValidationError(errors.join("; "));
    formJson = doc;
  }

  const form = await prisma.signupForm.update({
    where: { id: params.formId },
    data: {
      name: params.input.name,
      formType: params.input.formType,
      formJson:
        formJson === undefined ? undefined : (formJson as Prisma.InputJsonValue),
      settings:
        formJson && isSignupFormDocument(formJson)
          ? (formJson.settings as unknown as Prisma.InputJsonValue)
          : undefined,
      config:
        formJson && isSignupFormDocument(formJson)
          ? (formJson.settings as unknown as Prisma.InputJsonValue)
          : undefined,
    },
  });

  await writeAuditLog({
    action: "signup_form.updated",
    organizationId: params.organizationId,
    userId: params.userId,
    resourceType: "signup_form",
    resourceId: form.id,
  });
  return form;
}

export async function publishSignupForm(params: {
  organizationId: string;
  userId: string;
  formId: string;
}) {
  const existing = await getSignupForm(params.organizationId, params.formId);
  const doc = asFormDocument(existing.formJson ?? createEmptyFormDocument());
  const errors = validateSignupFormDocument(doc);
  if (errors.length) throw new ValidationError(errors.join("; "));

  const form = await prisma.signupForm.update({
    where: { id: params.formId },
    data: {
      status: "published",
      publishedAt: new Date(),
      formJson: doc as unknown as Prisma.InputJsonValue,
      settings: doc.settings as unknown as Prisma.InputJsonValue,
      config: doc.settings as unknown as Prisma.InputJsonValue,
    },
  });
  await writeAuditLog({
    action: "signup_form.published",
    organizationId: params.organizationId,
    userId: params.userId,
    resourceType: "signup_form",
    resourceId: form.id,
  });
  return form;
}

export async function unpublishSignupForm(params: {
  organizationId: string;
  userId: string;
  formId: string;
}) {
  const form = await prisma.signupForm.updateMany({
    where: { id: params.formId, organizationId: params.organizationId, status: "published" },
    data: { status: "draft" },
  });
  if (!form.count) throw new ValidationError("Only published forms can be unpublished");
  await writeAuditLog({
    action: "signup_form.unpublished",
    organizationId: params.organizationId,
    userId: params.userId,
    resourceType: "signup_form",
    resourceId: params.formId,
  });
  return getSignupForm(params.organizationId, params.formId);
}

export async function deleteSignupForm(params: {
  organizationId: string;
  userId: string;
  formId: string;
}) {
  const existing = await getSignupForm(params.organizationId, params.formId);
  if (existing.status === "published") {
    throw new ValidationError("Unpublish the form before deleting it");
  }
  await prisma.signupForm.delete({ where: { id: params.formId } });
  await writeAuditLog({
    action: "signup_form.deleted",
    organizationId: params.organizationId,
    userId: params.userId,
    resourceType: "signup_form",
    resourceId: params.formId,
  });
}

export async function getPublishedSignupForm(formId: string) {
  const form = await prisma.signupForm.findFirst({
    where: { id: formId, status: "published" },
  });
  if (!form) throw new NotFoundError("Signup form not found");
  return form;
}

async function assignListsAndTags(params: {
  organizationId: string;
  contactId: string;
  listIds: string[];
  tagIds: string[];
}) {
  for (const listId of params.listIds) {
    const list = await prisma.contactList.findFirst({
      where: { id: listId, organizationId: params.organizationId },
    });
    if (!list) continue;
    await prisma.contactListMember.upsert({
      where: { listId_contactId: { listId, contactId: params.contactId } },
      create: { listId, contactId: params.contactId },
      update: {},
    });
  }
  for (const tagId of params.tagIds) {
    const tag = await prisma.tag.findFirst({
      where: { id: tagId, organizationId: params.organizationId },
    });
    if (!tag) continue;
    await prisma.contactTag.upsert({
      where: { contactId_tagId: { contactId: params.contactId, tagId } },
      create: { contactId: params.contactId, tagId },
      update: {},
    });
  }
}

async function sendConfirmationEmail(params: {
  organizationId: string;
  contact: { id: string; email: string; firstName: string | null };
  formId: string;
  submissionId: string;
  settings: SignupFormSettings;
}) {
  const token = signConfirmSubscriptionToken({
    organizationId: params.organizationId,
    contactId: params.contact.id,
    formId: params.formId,
    submissionId: params.submissionId,
    email: params.contact.email,
  });
  await prisma.signupFormSubmission.update({
    where: { id: params.submissionId },
    data: { confirmationToken: token },
  });

  const confirmUrl = `${process.env.NEXT_PUBLIC_APP_URL ?? "http://localhost:3000"}/api/signup-forms/confirm?token=${encodeURIComponent(token)}`;
  const provider = await resolveProviderForSend({ organizationId: params.organizationId });
  const allowLiveSending =
    process.env.ENABLE_EMAIL_SENDING === "true" || provider.type === "development";
  const client = createEmailProvider({
    organizationId: params.organizationId,
    type: provider.type,
    secretsEncrypted: provider.secretsEncrypted,
    allowLiveSending,
  });
  const settings = await prisma.organizationSettings.findUnique({
    where: { organizationId: params.organizationId },
  });
  const subject = personalizeTemplate(params.settings.confirmationEmailSubject, {
    first_name: params.contact.firstName,
    email: params.contact.email,
    confirm_url: confirmUrl,
  });
  const html = personalizeTemplate(params.settings.confirmationEmailHtml, {
    first_name: params.contact.firstName,
    email: params.contact.email,
    confirm_url: confirmUrl,
  });
  await client.send({
    to: { email: params.contact.email, name: params.contact.firstName || undefined },
    from: {
      email: settings?.fromEmail || "noreply@mailflow.local",
      name: settings?.fromName || "MailFlow",
    },
    subject,
    html,
    tags: { formId: params.formId, kind: "double_opt_in" },
    idempotencyKey: `doi:${params.submissionId}`,
  });
}

export async function submitSignupForm(params: {
  formId: string;
  email: string;
  firstName?: string | null;
  lastName?: string | null;
  phone?: string | null;
  customFields?: Record<string, unknown>;
  consent?: boolean;
  website?: string | null;
  captchaToken?: string | null;
  landingPageId?: string | null;
  ipAddress?: string | null;
  userAgent?: string | null;
}) {
  const form = await getPublishedSignupForm(params.formId);
  const document = isSignupFormDocument(form.formJson)
    ? form.formJson
    : createEmptyFormDocument(form.formType);
  const settings = resolveSettings(form);

  await enforceFormRateLimit({
    key: `signup-form:${form.id}:${params.ipAddress || "unknown"}`,
    limit: Number(process.env.SIGNUP_FORM_RATE_LIMIT ?? 20),
    windowSeconds: Number(process.env.SIGNUP_FORM_RATE_WINDOW ?? 60),
  });

  // Honeypot / spam
  if (settings.honeypotEnabled && params.website && params.website.trim()) {
    await prisma.signupFormSubmission.create({
      data: {
        organizationId: form.organizationId,
        formId: form.id,
        email: params.email.trim().toLowerCase(),
        payload: { spam: true },
        status: "rejected",
        honeypotTriggered: true,
        ipAddress: params.ipAddress,
        userAgent: params.userAgent,
      },
    });
    return {
      ok: true as const,
      status: "rejected" as const,
      thankYouMessage: settings.thankYouMessage,
      redirectUrl: settings.redirectUrl,
    };
  }

  await verifyCaptchaToken({
    token: params.captchaToken,
    remoteIp: params.ipAddress,
    required: settings.captchaEnabled,
  });

  const email = params.email.trim().toLowerCase();
  if (!email.includes("@")) throw new ValidationError("Valid email is required");

  const consentField = document.fields.find((field) => field.kind === "consent");
  if (consentField?.required && params.consent !== true) {
    throw new ValidationError("Consent is required");
  }
  for (const field of document.fields) {
    if (!field.required) continue;
    if (field.kind === "email") continue;
    if (field.kind === "first_name" && !params.firstName?.trim()) {
      throw new ValidationError("First name is required");
    }
    if (field.kind === "last_name" && !params.lastName?.trim()) {
      throw new ValidationError("Last name is required");
    }
    if (field.kind === "phone" && !params.phone?.trim()) {
      throw new ValidationError("Phone is required");
    }
    if (field.kind === "custom") {
      const key = field.customKey || field.id;
      if (params.customFields?.[key] == null || String(params.customFields[key]).trim() === "") {
        throw new ValidationError(`${field.label} is required`);
      }
    }
  }

  const existing = await prisma.contact.findUnique({
    where: {
      organizationId_email: { organizationId: form.organizationId, email },
    },
  });

  if (
    existing &&
    (existing.suppressed ||
      ["unsubscribed", "bounced", "complained", "suppressed", "cleaned"].includes(existing.status))
  ) {
    throw new ValidationError("This email cannot be subscribed");
  }

  // Duplicate detection within recent window for same form
  const recentDuplicate = await prisma.signupFormSubmission.findFirst({
    where: {
      formId: form.id,
      email,
      status: { in: ["completed", "pending_confirmation"] },
      createdAt: { gte: new Date(Date.now() - 24 * 60 * 60 * 1000) },
    },
    orderBy: { createdAt: "desc" },
  });
  if (recentDuplicate && !settings.doubleOptIn) {
    await prisma.signupFormSubmission.create({
      data: {
        organizationId: form.organizationId,
        formId: form.id,
        contactId: existing?.id,
        email,
        payload: { duplicate: true },
        status: "duplicate",
        ipAddress: params.ipAddress,
        userAgent: params.userAgent,
      },
    });
    return {
      ok: true as const,
      status: "duplicate" as const,
      thankYouMessage: settings.thankYouMessage,
      redirectUrl: settings.redirectUrl,
      contactId: existing?.id,
    };
  }

  const pending = settings.doubleOptIn;
  const contact = existing
    ? await prisma.contact.update({
        where: { id: existing.id },
        data: {
          firstName: params.firstName ?? existing.firstName,
          lastName: params.lastName ?? existing.lastName,
          phone: params.phone ?? existing.phone,
          status: pending ? existing.status : "subscribed",
          consentStatus: pending
            ? existing.consentStatus
            : settings.recordConsent
              ? "opted_in"
              : existing.consentStatus,
          consentSource: "signup_form",
          consentAt: pending ? existing.consentAt : new Date(),
          source: existing.source || settings.source || "signup_form",
          customFields: {
            ...((existing.customFields as Record<string, unknown>) ?? {}),
            ...(params.customFields ?? {}),
          } as Prisma.InputJsonValue,
        },
      })
    : await prisma.contact.create({
        data: {
          organizationId: form.organizationId,
          email,
          firstName: params.firstName || null,
          lastName: params.lastName || null,
          phone: params.phone || null,
          status: pending ? "pending" : "subscribed",
          consentStatus: pending ? "pending" : settings.recordConsent ? "opted_in" : "unknown",
          consentSource: "signup_form",
          consentAt: pending ? null : new Date(),
          source: settings.source || "signup_form",
          customFields: (params.customFields ?? {}) as Prisma.InputJsonValue,
        },
      });

  if (settings.recordConsent && !pending) {
    await prisma.consentEvent.create({
      data: {
        organizationId: form.organizationId,
        contactId: contact.id,
        status: "opted_in",
        source: "signup_form",
        ipAddress: params.ipAddress,
        userAgent: params.userAgent,
        metadata: { formId: form.id, landingPageId: params.landingPageId },
      },
    });
  }

  if (!pending) {
    await assignListsAndTags({
      organizationId: form.organizationId,
      contactId: contact.id,
      listIds: settings.listIds,
      tagIds: settings.tagIds,
    });
  }

  const submission = await prisma.signupFormSubmission.create({
    data: {
      organizationId: form.organizationId,
      formId: form.id,
      contactId: contact.id,
      email,
      payload: {
        firstName: params.firstName,
        lastName: params.lastName,
        phone: params.phone,
        customFields: params.customFields,
        consent: params.consent,
        landingPageId: params.landingPageId,
      } as Prisma.InputJsonValue,
      status: pending ? "pending_confirmation" : "completed",
      ipAddress: params.ipAddress,
      userAgent: params.userAgent,
      confirmationToken: pending ? randomBytes(16).toString("hex") : null,
    },
  });

  await prisma.signupForm.update({
    where: { id: form.id },
    data: { submissionCount: { increment: 1 } },
  });

  if (pending) {
    await sendConfirmationEmail({
      organizationId: form.organizationId,
      contact,
      formId: form.id,
      submissionId: submission.id,
      settings,
    });
  } else {
    await dispatchAutomationTrigger({
      organizationId: form.organizationId,
      triggerType: "signup_form.submitted",
      contactId: contact.id,
      context: { formId: form.id, listIds: settings.listIds },
      triggerKeySuffix: form.id,
    });
    if (contact.status === "subscribed") {
      await dispatchAutomationTrigger({
        organizationId: form.organizationId,
        triggerType: "contact.subscribed",
        contactId: contact.id,
        context: { source: "signup_form", formId: form.id },
        triggerKeySuffix: `signup:${form.id}`,
      });
    }
    for (const listId of settings.listIds) {
      await dispatchAutomationTrigger({
        organizationId: form.organizationId,
        triggerType: "contact.added_to_list",
        contactId: contact.id,
        context: { listId, formId: form.id },
        triggerKeySuffix: listId,
      });
    }
  }

  const { sanitizePublicRedirectUrl } = await import("@/lib/security/url-policy");
  const appUrl = process.env.NEXT_PUBLIC_APP_URL ?? "http://localhost:3000";

  return {
    ok: true as const,
    status: submission.status,
    thankYouMessage: pending
      ? "Please check your email to confirm your subscription."
      : settings.thankYouMessage,
    redirectUrl: pending ? null : sanitizePublicRedirectUrl(settings.redirectUrl, appUrl),
    contactId: contact.id,
    submissionId: submission.id,
  };
}

export async function confirmSignupSubscription(token: string) {
  const payload = verifyConfirmSubscriptionToken(token);
  if (!payload) throw new ValidationError("Invalid or expired confirmation link");

  const submission = await prisma.signupFormSubmission.findFirst({
    where: {
      id: payload.submissionId,
      organizationId: payload.organizationId,
      formId: payload.formId,
    },
    include: { form: true },
  });
  if (!submission) throw new NotFoundError("Submission not found");
  if (submission.status === "completed") {
    return { ok: true as const, alreadyConfirmed: true };
  }

  const settings = resolveSettings(submission.form);
  const contact = await prisma.contact.update({
    where: { id: payload.contactId },
    data: {
      status: "subscribed",
      consentStatus: "opted_in",
      consentSource: "signup_form_double_opt_in",
      consentAt: new Date(),
    },
  });

  await prisma.consentEvent.create({
    data: {
      organizationId: payload.organizationId,
      contactId: contact.id,
      status: "opted_in",
      source: "signup_form_double_opt_in",
      metadata: { formId: payload.formId, submissionId: submission.id },
    },
  });

  await assignListsAndTags({
    organizationId: payload.organizationId,
    contactId: contact.id,
    listIds: settings.listIds,
    tagIds: settings.tagIds,
  });

  await prisma.signupFormSubmission.update({
    where: { id: submission.id },
    data: { status: "completed", confirmedAt: new Date() },
  });

  await dispatchAutomationTrigger({
    organizationId: payload.organizationId,
    triggerType: "signup_form.submitted",
    contactId: contact.id,
    context: { formId: payload.formId, confirmed: true },
    triggerKeySuffix: payload.formId,
  });
  await dispatchAutomationTrigger({
    organizationId: payload.organizationId,
    triggerType: "contact.subscribed",
    contactId: contact.id,
    context: { source: "signup_form_double_opt_in", formId: payload.formId },
    triggerKeySuffix: `signup:${payload.formId}`,
  });

  return { ok: true as const, alreadyConfirmed: false, thankYouMessage: settings.thankYouMessage };
}
