/**
 * MailFlow background workers (BullMQ).
 * Start with: npm run worker
 *
 * Requires Redis. Campaign sending falls back to inline processing when Redis
 * is unavailable from the web app, but dedicated workers are required for
 * production-scale throughput and delayed schedules.
 */
import { Worker } from "bullmq";
import { QUEUE_NAMES } from "../src/lib/queue";
import { createLogger } from "../src/lib/logger";
import { processContactImport } from "../src/server/services/imports";
import { dispatchCampaign, processRecipientBatch } from "../src/server/services/campaign-send";
import { advanceEnrollment } from "../src/server/services/automation-engine";
import { scanDateBasedAutomations } from "../src/server/services/automation-triggers";
import { deliverOutboundWebhook } from "../src/server/services/outbound-webhooks";

const log = createLogger("worker");

function redisConnection() {
  const url = new URL(process.env.REDIS_URL ?? "redis://localhost:6379");
  return {
    host: url.hostname,
    port: Number(url.port || 6379),
    password: url.password || undefined,
    username: url.username || undefined,
    maxRetriesPerRequest: null,
  };
}

const connection = redisConnection();
const concurrency = Number(process.env.CAMPAIGN_WORKER_CONCURRENCY ?? 2);

const emailWorker = new Worker(
  QUEUE_NAMES.emailSend,
  async (job) => {
    if (job.name === "send-recipient-batch") {
      await processRecipientBatch({
        organizationId: String(job.data.organizationId),
        campaignId: String(job.data.campaignId),
        recipientIds: Array.isArray(job.data.recipientIds) ? job.data.recipientIds.map(String) : [],
      });
      return { processed: true };
    }
    log.info({ jobId: job.id, name: job.name }, "Unknown email job");
    return { accepted: true };
  },
  { connection, concurrency },
);

const campaignWorker = new Worker(
  QUEUE_NAMES.campaignDispatch,
  async (job) => {
    await dispatchCampaign({
      organizationId: String(job.data.organizationId),
      campaignId: String(job.data.campaignId),
      resume: Boolean(job.data.resume),
    });
    return { dispatched: true };
  },
  { connection, concurrency: 1 },
);

const importWorker = new Worker(
  QUEUE_NAMES.contactImport,
  async (job) => {
    const importId = String(job.data.importId ?? "");
    if (!importId) {
      throw new Error("importId is required");
    }
    log.info({ jobId: job.id, importId }, "Processing contact import");
    await processContactImport(importId);
    return { importId, completed: true };
  },
  { connection, concurrency: 2 },
);

const automationWorker = new Worker(
  QUEUE_NAMES.automation,
  async (job) => {
    if (job.name === "advance-enrollment") {
      await advanceEnrollment({
        organizationId: String(job.data.organizationId),
        enrollmentId: String(job.data.enrollmentId),
      });
      return { advanced: true };
    }
    if (job.name === "scan-date-based") {
      const result = await scanDateBasedAutomations();
      return result;
    }
    log.info({ jobId: job.id, name: job.name }, "Unknown automation job");
    return { accepted: true };
  },
  { connection, concurrency: Number(process.env.AUTOMATION_WORKER_CONCURRENCY ?? 2) },
);

const outboundWebhookWorker = new Worker(
  QUEUE_NAMES.outboundWebhook,
  async (job) => {
    if (job.name === "deliver") {
      const result = await deliverOutboundWebhook(String(job.data.deliveryId));
      return result;
    }
    log.info({ jobId: job.id, name: job.name }, "Unknown outbound webhook job");
    return { accepted: true };
  },
  { connection, concurrency: Number(process.env.WEBHOOK_WORKER_CONCURRENCY ?? 4) },
);

const dateScanMs = Number(process.env.AUTOMATION_DATE_SCAN_MS ?? 60 * 60 * 1000);
setInterval(() => {
  void scanDateBasedAutomations().catch((error) => {
    log.error({ err: error }, "Date-based automation scan failed");
  });
}, dateScanMs);
void scanDateBasedAutomations().catch((error) => {
  log.warn({ err: error }, "Initial date-based automation scan skipped");
});

const workers = [emailWorker, campaignWorker, importWorker, automationWorker, outboundWebhookWorker];

for (const worker of workers) {
  worker.on("failed", (job, error) => {
    log.error({ jobId: job?.id, err: error }, "Worker job failed");
  });
  worker.on("completed", (job) => {
    log.info({ jobId: job.id, name: job.name }, "Worker job completed");
  });
}

log.info({ concurrency }, "MailFlow workers started");

async function shutdown() {
  await Promise.all(workers.map((worker) => worker.close()));
  process.exit(0);
}

process.on("SIGINT", shutdown);
process.on("SIGTERM", shutdown);
