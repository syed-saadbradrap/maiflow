import { createLogger } from "@/lib/logger";
import { enqueueJob, getQueue, QUEUE_NAMES } from "@/lib/queue";
import { dispatchCampaign } from "@/server/services/campaign-send";

const log = createLogger("campaign-queue");

export function scheduledCampaignJobId(campaignId: string, runAt: Date) {
  return `campaign-scheduled-${campaignId}-${runAt.getTime()}`;
}

export async function removeScheduledCampaignJob(campaignId: string, runAt: Date | null | undefined) {
  if (!runAt) return;
  try {
    const queue = getQueue(QUEUE_NAMES.campaignDispatch);
    const removed = await queue.remove(scheduledCampaignJobId(campaignId, runAt));
    log.info({ campaignId, removed }, "Removed scheduled campaign dispatch job");
  } catch (error) {
    log.warn({ err: error, campaignId }, "Failed to remove scheduled campaign job");
  }
}

async function runInBackground(work: Promise<unknown>, label: string, campaignId: string) {
  const run = work.catch((err) => {
    log.error({ err, campaignId }, `${label} failed`);
  });
  try {
    const { waitUntil } = await import("@vercel/functions");
    waitUntil(run);
  } catch {
    // Local / non-Vercel: keep the process alive by awaiting.
    await run;
  }
}

export async function enqueueCampaignDispatch(params: {
  organizationId: string;
  campaignId: string;
  resume?: boolean;
}) {
  const payload = {
    organizationId: params.organizationId,
    campaignId: params.campaignId,
    resume: Boolean(params.resume),
  };

  try {
    await enqueueJob(QUEUE_NAMES.campaignDispatch, "dispatch-campaign", payload, {
      jobId: `campaign-dispatch-${params.campaignId}-${params.resume ? "resume" : "start"}`,
    });
  } catch (error) {
    log.warn({ err: error, campaignId: params.campaignId }, "BullMQ unavailable — dispatching inline");
    // Atomic claim already happened in confirmAndSend; return to the client immediately
    // and finish materialize+send in the background (same pattern as contact imports).
    await runInBackground(dispatchCampaign(payload), "Inline campaign dispatch", params.campaignId);
  }
}

export async function enqueueScheduledCampaign(params: {
  organizationId: string;
  campaignId: string;
  runAt: Date;
}) {
  const delay = Math.max(params.runAt.getTime() - Date.now(), 0);
  const payload = {
    organizationId: params.organizationId,
    campaignId: params.campaignId,
    resume: false,
  };

  try {
    await enqueueJob(QUEUE_NAMES.campaignDispatch, "dispatch-campaign", payload, {
      delay,
      jobId: scheduledCampaignJobId(params.campaignId, params.runAt),
    });
  } catch (error) {
    log.warn(
      { err: error, campaignId: params.campaignId },
      "BullMQ unavailable — cannot schedule campaign without Redis",
    );
    const { ValidationError } = await import("@/lib/errors");
    throw new ValidationError(
      "Scheduling needs Redis/queue. Use Send now, or configure REDIS_URL for scheduled sends.",
    );
  }
}

export async function enqueueRecipientBatch(params: {
  organizationId: string;
  campaignId: string;
  recipientIds: string[];
}) {
  const payload = {
    organizationId: params.organizationId,
    campaignId: params.campaignId,
    recipientIds: params.recipientIds,
  };

  try {
    await enqueueJob(QUEUE_NAMES.emailSend, "send-recipient-batch", payload, {
      jobId: `send-batch-${params.campaignId}-${params.recipientIds[0]}-${params.recipientIds.length}`,
    });
  } catch (error) {
    log.warn({ err: error, campaignId: params.campaignId }, "BullMQ unavailable — sending batch inline");
    const { processRecipientBatch } = await import("@/server/services/campaign-send");
    // Nested inside dispatch: await so the parent waitUntil covers the full send.
    await processRecipientBatch(payload);
  }
}
