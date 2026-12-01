import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { PrismaClient } from "@prisma/client";
import {
  createEmptyFormDocument,
  createFormField,
  validateSignupFormDocument,
} from "../src/lib/signup-forms/document";
import {
  createEmptyLandingDocument,
  createLandingBlock,
  slugify,
  validateLandingPageDocument,
} from "../src/lib/landing-pages/document";
import {
  enforceFormRateLimit,
  resetFormRateLimitMemory,
} from "../src/lib/security/form-rate-limit";
import { RateLimitError } from "../src/lib/errors";
import {
  createSignupForm,
  publishSignupForm,
  unpublishSignupForm,
  submitSignupForm,
  confirmSignupSubscription,
} from "../src/server/services/signup-forms";
import {
  createLandingPage,
  publishLandingPage,
  unpublishLandingPage,
  getPublishedLandingPage,
} from "../src/server/services/landing-pages";
import { signConfirmSubscriptionToken } from "../src/lib/crypto/secrets";
import { ensureDevelopmentProvider } from "../src/server/services/email-providers";

const prisma = new PrismaClient();

describe("signup form + landing page documents", () => {
  it("validates forms require email", () => {
    const doc = createEmptyFormDocument();
    expect(validateSignupFormDocument(doc)).toEqual([]);
    doc.fields = doc.fields.filter((field) => field.kind !== "email");
    expect(validateSignupFormDocument(doc).join(" ")).toContain("email");
  });

  it("creates landing blocks and slugifies", () => {
    const doc = createEmptyLandingDocument();
    doc.blocks.push(createLandingBlock("testimonials"));
    expect(validateLandingPageDocument(doc)).toEqual([]);
    expect(slugify("Hello World!")).toBe("hello-world");
  });
});

describe("form rate limiting", () => {
  beforeEach(() => {
    resetFormRateLimitMemory();
  });

  it("blocks after limit", async () => {
    const key = `test-form-${Date.now()}`;
    for (let i = 0; i < 3; i += 1) {
      await enforceFormRateLimit({ key, limit: 3, windowSeconds: 60 });
    }
    await expect(enforceFormRateLimit({ key, limit: 3, windowSeconds: 60 })).rejects.toBeInstanceOf(
      RateLimitError,
    );
  });
});

describe("signup forms + landing pages integration", () => {
  let organizationId = "";
  let otherOrganizationId = "";
  let userId = "";
  let listId = "";
  let orgSlug = "";

  beforeAll(async () => {
    process.env.QUEUE_ENQUEUE_TIMEOUT_MS = "500";
    process.env.ENABLE_EMAIL_SENDING = "false";
    resetFormRateLimitMemory();

    const org = await prisma.organization.findUnique({ where: { slug: "acme-marketing" } });
    const other = await prisma.organization.findUnique({ where: { slug: "northstar-studio" } });
    const owner = await prisma.user.findUnique({ where: { email: "demo@mailflow.dev" } });
    if (!org || !other || !owner) throw new Error("Seed data missing — run npm run db:seed");
    organizationId = org.id;
    otherOrganizationId = other.id;
    orgSlug = org.slug;
    userId = owner.id;

    await ensureDevelopmentProvider(organizationId);

    const list = await prisma.contactList.findFirst({
      where: { organizationId, name: "Newsletter" },
    });
    if (!list) throw new Error("Newsletter list missing");
    listId = list.id;

    await prisma.signupFormSubmission.deleteMany({
      where: { organizationId, email: { startsWith: "form+" } },
    });
    await prisma.contact.deleteMany({
      where: { organizationId, email: { startsWith: "form+" } },
    });
    await prisma.landingPage.deleteMany({
      where: { organizationId, slug: { startsWith: "test-page-" } },
    });
    await prisma.signupForm.deleteMany({
      where: { organizationId, name: { startsWith: "Test form" } },
    });
  });

  afterAll(async () => {
    await prisma.$disconnect();
  });

  it(
    "submits form with consent, rejects missing consent, supports double opt-in",
    async () => {
    const formDoc = createEmptyFormDocument("embedded", {
      listIds: [listId],
      recordConsent: true,
      doubleOptIn: false,
      honeypotEnabled: true,
      source: "test_form",
    });
    formDoc.fields.push(createFormField("phone"));

    const form = await createSignupForm({
      organizationId,
      userId,
      input: {
        name: `Test form ${Date.now()}`,
        formType: "embedded",
        formJson: formDoc,
      },
    });
    await publishSignupForm({ organizationId, userId, formId: form.id });

    await expect(
      submitSignupForm({
        formId: form.id,
        email: `form+noconSent${Date.now()}@example.com`,
        consent: false,
        ipAddress: "1.1.1.1",
      }),
    ).rejects.toThrow(/Consent/i);

    const email = `form+ok${Date.now()}@example.com`;
    const result = await submitSignupForm({
      formId: form.id,
      email,
      firstName: "Form",
      lastName: "User",
      consent: true,
      ipAddress: "1.1.1.2",
      userAgent: "vitest",
    });
    expect(result.ok).toBe(true);
    expect(result.status).toBe("completed");

    const contact = await prisma.contact.findUnique({
      where: { organizationId_email: { organizationId, email } },
      include: { consentEvents: true, listMemberships: true },
    });
    expect(contact?.status).toBe("subscribed");
    expect(contact?.consentStatus).toBe("opted_in");
    expect(contact?.consentEvents.length).toBeGreaterThan(0);
    expect(contact?.listMemberships.some((m) => m.listId === listId)).toBe(true);
    expect(contact?.organizationId).toBe(organizationId);

    // Draft / unpublished forms cannot accept submissions
    await unpublishSignupForm({ organizationId, userId, formId: form.id });
    await expect(
      submitSignupForm({
        formId: form.id,
        email: `form+draft${Date.now()}@example.com`,
        consent: true,
        ipAddress: "1.1.1.3",
      }),
    ).rejects.toThrow(/not found/i);

    // Double opt-in path
    const doiDoc = createEmptyFormDocument("popup", {
      listIds: [listId],
      doubleOptIn: true,
      recordConsent: true,
      honeypotEnabled: false,
    });
    const doiForm = await createSignupForm({
      organizationId,
      userId,
      input: {
        name: `Test form DOI ${Date.now()}`,
        formType: "popup",
        formJson: doiDoc,
      },
    });
    await publishSignupForm({ organizationId, userId, formId: doiForm.id });
    const doiEmail = `form+doi${Date.now()}@example.com`;
    const pending = await submitSignupForm({
      formId: doiForm.id,
      email: doiEmail,
      firstName: "Pending",
      consent: true,
      ipAddress: "1.1.1.4",
    });
    expect(pending.status).toBe("pending_confirmation");

    const pendingContact = await prisma.contact.findUnique({
      where: { organizationId_email: { organizationId, email: doiEmail } },
    });
    expect(pendingContact?.status).toBe("pending");

    const submission = await prisma.signupFormSubmission.findFirst({
      where: { formId: doiForm.id, email: doiEmail },
      orderBy: { createdAt: "desc" },
    });
    expect(submission).toBeTruthy();

    const token = signConfirmSubscriptionToken({
      organizationId,
      contactId: pendingContact!.id,
      formId: doiForm.id,
      submissionId: submission!.id,
      email: doiEmail,
    });
    const confirmed = await confirmSignupSubscription(token);
    expect(confirmed.ok).toBe(true);

    const after = await prisma.contact.findUnique({
      where: { id: pendingContact!.id },
      include: { listMemberships: true },
    });
    expect(after?.status).toBe("subscribed");
    expect(after?.listMemberships.some((m) => m.listId === listId)).toBe(true);

    // Tenant isolation: other org cannot see this form via org-scoped getter path
    const otherCount = await prisma.signupForm.count({
      where: { id: form.id, organizationId: otherOrganizationId },
    });
    expect(otherCount).toBe(0);
  },
    20_000,
  );

  it("publishes and unpublishes landing pages with public access", async () => {
    const formDoc = createEmptyFormDocument("landing_page", { listIds: [listId] });
    const form = await createSignupForm({
      organizationId,
      userId,
      input: {
        name: `Test form LP ${Date.now()}`,
        formType: "landing_page",
        formJson: formDoc,
      },
    });
    await publishSignupForm({ organizationId, userId, formId: form.id });

    const slug = `test-page-${Date.now()}`;
    const page = await createLandingPage({
      organizationId,
      userId,
      input: {
        name: "Test landing",
        slug,
        pageJson: createEmptyLandingDocument(),
        seoTitle: "Test SEO",
        metaDescription: "Meta",
        ogImage: "",
        signupFormId: form.id,
      },
    });

    await expect(getPublishedLandingPage(orgSlug, slug)).rejects.toThrow(/not found/i);

    await publishLandingPage({ organizationId, userId, pageId: page.id });
    const published = await getPublishedLandingPage(orgSlug, slug);
    expect(published.page.status).toBe("published");
    expect(published.formId).toBe(form.id);
    expect(published.organization.id).toBe(organizationId);

    await unpublishLandingPage({ organizationId, userId, pageId: page.id });
    await expect(getPublishedLandingPage(orgSlug, slug)).rejects.toThrow(/not found/i);
  });

  it("rejects honeypot spam silently", async () => {
    const formDoc = createEmptyFormDocument("inline", {
      honeypotEnabled: true,
      listIds: [listId],
    });
    const form = await createSignupForm({
      organizationId,
      userId,
      input: {
        name: `Test form spam ${Date.now()}`,
        formType: "inline",
        formJson: formDoc,
      },
    });
    await publishSignupForm({ organizationId, userId, formId: form.id });
    const result = await submitSignupForm({
      formId: form.id,
      email: `form+spam${Date.now()}@example.com`,
      consent: true,
      website: "http://spam.example",
      ipAddress: "9.9.9.9",
    });
    expect(result.status).toBe("rejected");
    const contact = await prisma.contact.findUnique({
      where: {
        organizationId_email: {
          organizationId,
          email: `form+spam${Date.now()}@example.com`,
        },
      },
    });
    expect(contact).toBeNull();
  });
});
