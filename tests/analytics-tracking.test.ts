import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { ConsentStatus, ContactStatus, PrismaClient } from "@prisma/client";
import {
  injectEmailTracking,
  linkFingerprint,
} from "../src/lib/email/tracking";
import {
  signTrackingToken,
  verifyTrackingToken,
  hashIpAddress,
} from "../src/lib/crypto/secrets";
import { resolveAnalyticsRange, eachDayKeys } from "../src/lib/analytics/range";
import {
  ensureCampaignLinks,
  recordClickEvent,
  recordOpenEvent,
  recordCampaignSentEvent,
  recordCampaignDeliveredEvent,
} from "../src/server/services/tracking";
import {
  getCampaignReport,
  getWorkspaceAnalytics,
  toCsv,
} from "../src/server/services/analytics";
import { ensureDevelopmentProvider } from "../src/server/services/email-providers";

const prisma = new PrismaClient();

describe("tracking helpers", () => {
  it("signs opaque tracking tokens without email", () => {
    const token = signTrackingToken({
      organizationId: "org",
      campaignId: "camp",
      recipientId: "rcpt",
      contactId: "ct",
      kind: "open",
    });
    const payload = verifyTrackingToken(token);
    expect(payload?.kind).toBe("open");
    expect(JSON.stringify(payload)).not.toContain("@");
    expect(hashIpAddress("1.2.3.4")).toHaveLength(32);
  });

  it("injects pixel and rewrites links", () => {
    const html = `<html><body><p>Hi</p><a href="https://example.com/a">A</a><a href="mailto:x@y.com">Mail</a></body></html>`;
    const result = injectEmailTracking({
      html,
      organizationId: "org",
      campaignId: "camp",
      recipientId: "rcpt",
      contactId: "ct",
    });
    expect(result.html).toContain("/api/t/o/");
    expect(result.html).toContain("/api/t/c/");
    expect(result.html).toContain("mailto:x@y.com");
    expect(result.links).toHaveLength(1);
    expect(result.links[0]?.id).toBe(linkFingerprint("https://example.com/a"));
  });

  it("resolves date filters", () => {
    const range = resolveAnalyticsRange({ preset: "7d" });
    expect(range.preset).toBe("7d");
    expect(eachDayKeys(range.from, range.to).length).toBeGreaterThanOrEqual(7);
    expect(toCsv([{ a: 1, b: "x,y" }])).toContain('"x,y"');
  });
});

describe("analytics event collection integration", () => {
  let organizationId = "";
  let otherOrganizationId = "";
  let campaignId = "";
  let recipientId = "";
  let contactId = "";

  beforeAll(async () => {
    const org = await prisma.organization.findUnique({ where: { slug: "acme-marketing" } });
    const other = await prisma.organization.findUnique({ where: { slug: "northstar-studio" } });
    if (!org || !other) throw new Error("Seed data missing — run npm run db:seed");
    organizationId = org.id;
    otherOrganizationId = other.id;
    await ensureDevelopmentProvider(organizationId);

    await prisma.emailTrackingEvent.deleteMany({
      where: { organizationId, campaign: { name: { startsWith: "Analytics test" } } },
    });
    await prisma.campaignLink.deleteMany({
      where: { organizationId, campaign: { name: { startsWith: "Analytics test" } } },
    });
    await prisma.campaignRecipient.deleteMany({
      where: { organizationId, campaign: { name: { startsWith: "Analytics test" } } },
    });
    await prisma.campaign.deleteMany({
      where: { organizationId, name: { startsWith: "Analytics test" } },
    });
    await prisma.contact.deleteMany({
      where: { organizationId, email: { startsWith: "analytics+" } },
    });

    const contact = await prisma.contact.create({
      data: {
        organizationId,
        email: `analytics+${Date.now()}@example.com`,
        firstName: "Ana",
        status: ContactStatus.subscribed,
        consentStatus: ConsentStatus.opted_in,
        source: "analytics_test",
      },
    });
    contactId = contact.id;

    const campaign = await prisma.campaign.create({
      data: {
        organizationId,
        name: `Analytics test ${Date.now()}`,
        subject: "Tracked send",
        status: "sent",
        htmlContent: `<p><a href="https://example.com/offer">Offer</a></p>`,
        fromEmail: "hello@mailflow.local",
        fromName: "MailFlow",
        sentAt: new Date(),
      },
    });
    campaignId = campaign.id;

    const recipient = await prisma.campaignRecipient.create({
      data: {
        organizationId,
        campaignId,
        contactId,
        email: contact.email,
        status: "queued",
        idempotencyKey: `analytics-${campaignId}-${contactId}`,
      },
    });
    recipientId = recipient.id;
  });

  afterAll(async () => {
    await prisma.$disconnect();
  });

  it("records unique opens/clicks and keeps tenant isolation", async () => {
    await ensureCampaignLinks({
      organizationId,
      campaignId,
      links: [{ id: linkFingerprint("https://example.com/offer"), url: "https://example.com/offer" }],
    });

    await recordCampaignSentEvent({
      organizationId,
      campaignId,
      recipientId,
      contactId,
    });
    await recordCampaignDeliveredEvent({
      organizationId,
      campaignId,
      recipientId,
      contactId,
    });

    const firstOpen = await recordOpenEvent({
      organizationId,
      campaignId,
      recipientId,
      contactId,
      userAgent: "vitest",
      ipAddress: "10.0.0.1",
    });
    expect(firstOpen.isUnique).toBe(true);
    const secondOpen = await recordOpenEvent({
      organizationId,
      campaignId,
      recipientId,
      contactId,
    });
    expect(secondOpen.isUnique).toBe(false);

    const firstClick = await recordClickEvent({
      organizationId,
      campaignId,
      recipientId,
      contactId,
      url: "https://example.com/offer",
    });
    expect(firstClick.isUnique).toBe(true);
    const secondClick = await recordClickEvent({
      organizationId,
      campaignId,
      recipientId,
      contactId,
      url: "https://example.com/offer",
    });
    expect(secondClick.isUnique).toBe(false);

    const campaign = await prisma.campaign.findUnique({ where: { id: campaignId } });
    expect(campaign?.emailsOpened).toBe(2);
    expect(campaign?.uniqueOpens).toBe(1);
    expect(campaign?.emailsClicked).toBe(2);
    expect(campaign?.uniqueClicks).toBe(1);
    expect(campaign?.emailsDelivered).toBe(1);

    const report = await getCampaignReport(organizationId, campaignId);
    expect(report.links[0]?.totalClicks).toBe(2);
    expect(report.links[0]?.uniqueClicks).toBe(1);
    expect(report.privacyNote.toLowerCase()).toContain("privacy");

    const analytics = await getWorkspaceAnalytics(organizationId, { preset: "30d" });
    expect(analytics.cards.openRate).toBeGreaterThanOrEqual(0);
    expect(analytics.totals.uniqueOpens).toBeGreaterThanOrEqual(1);

    await expect(getCampaignReport(otherOrganizationId, campaignId)).rejects.toThrow(/not found/i);

    const leaked = await prisma.emailTrackingEvent.findFirst({
      where: { organizationId, campaignId, type: "open" },
    });
    expect(leaked?.ipHash).toBeTruthy();
    expect(leaked?.ipHash).not.toContain("10.0.0.1");
  });
});
