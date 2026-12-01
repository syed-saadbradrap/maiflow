import { createLogger } from "@/lib/logger";
import { enqueueJob, QUEUE_NAMES } from "@/lib/queue";

const log = createLogger("automation-queue");

export async function enqueueAutomationAdvance(params: {
  organizationId: string;
  enrollmentId: string;
  delayMs?: number;
  jobId?: string;
}) {
  const payload = {
    organizationId: params.organizationId,
    enrollmentId: params.enrollmentId,
  };

  try {
    await enqueueJob(QUEUE_NAMES.automation, "advance-enrollment", payload, {
      delay: params.delayMs,
      jobId: params.jobId ?? `automation-advance-${params.enrollmentId}-${Date.now()}`,
    });
  } catch (error) {
    log.warn(
      { err: error, enrollmentId: params.enrollmentId },
      "BullMQ unavailable — advancing automation inline",
    );
    const { advanceEnrollment } = await import("@/server/services/automation-engine");
    if (params.delayMs && params.delayMs > 0) {
      // For local fallback, only run immediate advances; delayed waits need Redis/worker.
      log.warn(
        { enrollmentId: params.enrollmentId, delayMs: params.delayMs },
        "Delayed automation wait requires Redis + worker; marking wait for later",
      );
      return;
    }
    await advanceEnrollment(payload);
  }
}
