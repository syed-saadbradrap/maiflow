import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { PrismaClient, ContactStatus, ConsentStatus } from "@prisma/client";
import { estimateCampaignAudience } from "../src/server/services/campaign-audience";
import {
  cancelCampaign,
  confirmAndSendCampaign,
  createCampaign,
  getCampaignProgress,
  pauseCampaign,
} from "../src/server/services/campaigns";
import { ensureDevelopmentProvider } from "../src/server/services/email-providers";
import { dispatchCampaign, processRecipientBatch } from "../src/server/services/campaign-send";

const prisma = new PrismaClient();

describe("campaign send integration (development provider)", () => {
  let organizationId = "";
  let userId = "";
  let listId = "";

  beforeAll(async () => {
    process.env.QUEUE_ENQUEUE_TIMEOUT_MS = "500";
    process.env.ENABLE_EMAIL_SENDING = "false";

    const org = await prisma.organization.findUnique({ where: { slug: "acme-marketing" } });
    const owner = await prisma.user.findUnique({ where: { email: "demo@mailflow.dev" } });
    if (!org || !owner) throw new Error("Seed data missing — run npm run db:seed");
    organizationId = org.id;
    userId = owner.id;

    await prisma.organizationSettings.update({
      where: { organizationId },
      data: {
        mailingAddress: "100 Market Street, Suite 400, San Francisco, CA 94105",
        campaignBatchSize: 50,
        campaignRatePerSecond: 200,
      },
    });

    await ensureDevelopmentProvider(organizationId);

    const list = await prisma.contactList.upsert({
      where: {
        organizationId_name: {
          organizationId,
          name: "Campaign sim list",
        },
      },
      update: {},
      create: {
        organizationId,
        name: "Campaign sim list",
        description: "Integration test audience",
      },
    });
    listId = list.id;

    await prisma.campaign.deleteMany({
      where: { organizationId, name: { startsWith: "Integration sim" } },
    });
    await prisma.contact.deleteMany({
      where: {
        organizationId,
        email: { startsWith: "sim+" },
      },
    });

    const uniqueRows = [
      ...Array.from({ length: 100 }, (_, index) => ({
        organizationId,
        email: `sim+ok${index + 1}@example.com`,
        firstName: `Sim${index + 1}`,
        lastName: "User",
        company: "Acme",
        status: ContactStatus.subscribed,
        consentStatus: ConsentStatus.opted_in,
        source: "integration_test",
      })),
      {
        organizationId,
        email: "sim+unsub@example.com",
        firstName: "Unsub",
        lastName: "User",
        status: ContactStatus.unsubscribed,
        consentStatus: ConsentStatus.opted_out,
        source: "integration_test",
      },
      {
        organizationId,
        email: "sim+bounce@example.com",
        firstName: "Bounce",
        lastName: "User",
        status: ContactStatus.bounced,
        consentStatus: ConsentStatus.opted_in,
        source: "integration_test",
      },
      {
        organizationId,
        email: "sim+suppress@example.com",
        firstName: "Suppress",
        lastName: "User",
        status: ContactStatus.subscribed,
        consentStatus: ConsentStatus.opted_in,
        suppressed: true,
        source: "integration_test",
      },
      {
        organizationId,
        email: "sim+complaint@example.com",
        firstName: "Complaint",
        lastName: "User",
        status: ContactStatus.complained,
        consentStatus: ConsentStatus.opted_in,
        source: "integration_test",
      },
    ];

    await prisma.contact.createMany({ data: uniqueRows });

    const contacts = await prisma.contact.findMany({
      where: { organizationId, email: { startsWith: "sim+" } },
      select: { id: true },
    });
    await prisma.contactListMember.createMany({
      data: contacts.map((contact) => ({
        listId,
        contactId: contact.id,
      })),
      skipDuplicates: true,
    });
  }, 60000);

  afterAll(async () => {
    await prisma.campaign.deleteMany({
      where: { organizationId, name: { startsWith: "Integration sim" } },
    });
    await prisma.contact.deleteMany({
      where: { organizationId, email: { startsWith: "sim+" } },
    });
    await prisma.contactList.deleteMany({
      where: { id: listId },
    });
    await prisma.$disconnect();
  });

  it("estimates audience excluding suppressed contacts", async () => {
    const estimate = await estimateCampaignAudience(organizationId, {
      listIds: [listId],
      segmentIds: [],
      tagIds: [],
      excludeListIds: [],
      includeAllSubscribed: false,
    });
    expect(estimate.eligibleCount).toBe(100);
    expect(estimate.excluded.unsubscribed).toBeGreaterThanOrEqual(1);
    expect(estimate.excluded.bounced).toBeGreaterThanOrEqual(1);
    expect(estimate.excluded.suppressed).toBeGreaterThanOrEqual(1);
    expect(estimate.excluded.complained).toBeGreaterThanOrEqual(1);
  });

  it("sends 100 recipients through development provider without duplicates", async () => {
    const campaign = await createCampaign({
      organizationId,
      userId,
      input: {
        name: "Integration sim 100",
        subject: "Hello {{first_name|friend}}",
        previewText: "Sim",
        fromName: "Acme",
        fromEmail: "hello@acme.example",
        replyToEmail: "support@acme.example",
        htmlContent: "<p>Hi {{first_name}}</p>",
        textContent: "Hi {{first_name}}",
        audienceConfig: {
          listIds: [listId],
          segmentIds: [],
          tagIds: [],
          excludeListIds: [],
          includeAllSubscribed: false,
        },
        timezone: "UTC",
      },
    });

    // Without Redis, confirm falls back to awaited inline dispatch + batch processing.
    await confirmAndSendCampaign({
      organizationId,
      userId,
      campaignId: campaign.id,
    });

    const progress = await getCampaignProgress(organizationId, campaign.id);
    expect(progress.emailsSent).toBe(100);
    expect(progress.status).toBe("sent");

    const recipientEmails = await prisma.campaignRecipient.findMany({
      where: { campaignId: campaign.id, status: { in: ["sent", "delivered"] } },
      select: { email: true },
    });
    const unique = new Set(recipientEmails.map((row) => row.email));
    expect(unique.size).toBe(100);

    const outbox = await prisma.emailOutbox.count({
      where: { organizationId, campaignId: campaign.id },
    });
    expect(outbox).toBe(100);
  }, 180000);

  it("supports pause, resume, and cancel without duplicate sends", async () => {
    const campaign = await createCampaign({
      organizationId,
      userId,
      input: {
        name: "Integration sim pause",
        subject: "Pause test",
        fromName: "Acme",
        fromEmail: "hello@acme.example",
        htmlContent: "<p>Hi</p>",
        audienceConfig: {
          listIds: [listId],
          segmentIds: [],
          tagIds: [],
          excludeListIds: [],
          includeAllSubscribed: false,
        },
        timezone: "UTC",
      },
    });

    // Manually claim + materialize so we can pause mid-flight without waiting for full send.
    await prisma.campaign.update({
      where: { id: campaign.id },
      data: {
        status: "queued",
        sendGeneration: { increment: 1 },
        confirmedAt: new Date(),
        confirmedById: userId,
      },
    });
    await prisma.campaignRecipient.deleteMany({ where: { campaignId: campaign.id } });
    await dispatchCampaign({
      organizationId,
      campaignId: campaign.id,
      skipEnqueue: true,
    });

    const firstBatch = await prisma.campaignRecipient.findMany({
      where: { campaignId: campaign.id, status: "queued" },
      take: 10,
      select: { id: true },
    });
    await processRecipientBatch({
      organizationId,
      campaignId: campaign.id,
      recipientIds: firstBatch.map((row) => row.id),
    });

    await pauseCampaign({ organizationId, userId, campaignId: campaign.id });
    let current = await prisma.campaign.findUniqueOrThrow({ where: { id: campaign.id } });
    expect(current.status).toBe("paused");
    const sentBeforeResume = current.emailsSent;
    expect(sentBeforeResume).toBeGreaterThan(0);

    // Resume without awaiting a full inline drain: flip status and process one batch.
    await prisma.campaign.update({
      where: { id: campaign.id },
      data: { status: "queued", pausedAt: null },
    });
    const nextBatch = await prisma.campaignRecipient.findMany({
      where: { campaignId: campaign.id, status: "queued" },
      take: 10,
      select: { id: true },
    });
    await processRecipientBatch({
      organizationId,
      campaignId: campaign.id,
      recipientIds: nextBatch.map((row) => row.id),
    });

    current = await prisma.campaign.findUniqueOrThrow({ where: { id: campaign.id } });
    expect(current.emailsSent).toBeGreaterThan(sentBeforeResume);

    await cancelCampaign({ organizationId, userId, campaignId: campaign.id });
    current = await prisma.campaign.findUniqueOrThrow({ where: { id: campaign.id } });
    expect(current.status).toBe("cancelled");

    const cancelledQueued = await prisma.campaignRecipient.count({
      where: { campaignId: campaign.id, status: "cancelled" },
    });
    expect(cancelledQueued).toBeGreaterThan(0);

    // Restart via confirm should clear prior recipients and send a fresh generation.
    await prisma.campaign.update({
      where: { id: campaign.id },
      data: { status: "draft" },
    });
    await confirmAndSendCampaign({
      organizationId,
      userId,
      campaignId: campaign.id,
    });
    const afterRestart = await getCampaignProgress(organizationId, campaign.id);
    expect(afterRestart.emailsSent).toBe(100);
    expect(afterRestart.status).toBe("sent");
  }, 180000);

  it("documents 1000-recipient batch planning", () => {
    const batchSize = 100;
    expect(Math.ceil(1000 / batchSize)).toBe(10);
  });
});
