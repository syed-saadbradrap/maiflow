import { prisma } from "@/lib/db/prisma";
import { NotFoundError, ValidationError } from "@/lib/errors";
import { getQueue, QUEUE_NAMES, type QueueName } from "@/lib/queue";
import { writeAuditLog } from "@/server/audit";
import { createLogger } from "@/lib/logger";

const log = createLogger("admin-infrastructure");

export type QueueStats = {
  name: QueueName;
  waiting: number;
  active: number;
  completed: number;
  failed: number;
  delayed: number;
  paused: boolean;
  error?: string;
};

async function safeQueueStats(name: QueueName): Promise<QueueStats> {
  try {
    const queue = getQueue(name);
    const [counts, isPaused] = await Promise.all([
      queue.getJobCounts("waiting", "active", "completed", "failed", "delayed"),
      queue.isPaused(),
    ]);
    return {
      name,
      waiting: counts.waiting ?? 0,
      active: counts.active ?? 0,
      completed: counts.completed ?? 0,
      failed: counts.failed ?? 0,
      delayed: counts.delayed ?? 0,
      paused: isPaused,
    };
  } catch (error) {
    log.warn({ err: error, queue: name }, "Failed to read queue stats");
    return {
      name,
      waiting: 0,
      active: 0,
      completed: 0,
      failed: 0,
      delayed: 0,
      paused: false,
      error: error instanceof Error ? error.message : "Queue unavailable",
    };
  }
}

export async function getQueueHealthSummary() {
  const queues = await Promise.all(
    (Object.values(QUEUE_NAMES) as QueueName[]).map((name) => safeQueueStats(name)),
  );
  const failedJobs = queues.reduce((sum, queue) => sum + queue.failed, 0);
  const waitingJobs = queues.reduce((sum, queue) => sum + queue.waiting + queue.delayed, 0);
  const activeJobs = queues.reduce((sum, queue) => sum + queue.active, 0);
  return {
    queues,
    failedJobs,
    waitingJobs,
    activeJobs,
    available: queues.every((queue) => !queue.error),
  };
}

export async function listFailedJobs(params?: { queueName?: QueueName; limit?: number }) {
  const limit = Math.min(100, params?.limit ?? 50);
  const names = params?.queueName
    ? [params.queueName]
    : (Object.values(QUEUE_NAMES) as QueueName[]);

  const rows = [];
  for (const name of names) {
    try {
      const queue = getQueue(name);
      const jobs = await queue.getFailed(0, limit - 1);
      for (const job of jobs) {
        rows.push({
          queueName: name,
          id: job.id,
          name: job.name,
          failedReason: job.failedReason,
          attemptsMade: job.attemptsMade,
          timestamp: job.timestamp,
          processedOn: job.processedOn,
          finishedOn: job.finishedOn,
          data: sanitizeJobData(job.data),
        });
      }
    } catch (error) {
      rows.push({
        queueName: name,
        id: null,
        name: "unavailable",
        failedReason: error instanceof Error ? error.message : "Queue unavailable",
        attemptsMade: 0,
        timestamp: Date.now(),
        processedOn: null,
        finishedOn: null,
        data: {},
      });
    }
  }

  return rows
    .sort((a, b) => (b.timestamp ?? 0) - (a.timestamp ?? 0))
    .slice(0, limit);
}

function sanitizeJobData(data: unknown) {
  if (!data || typeof data !== "object") return {};
  const clone = { ...(data as Record<string, unknown>) };
  for (const key of Object.keys(clone)) {
    if (/secret|password|token|key|credential/i.test(key)) {
      clone[key] = "[redacted]";
    }
  }
  return clone;
}

export async function retryFailedJob(params: {
  actorId: string;
  queueName: QueueName;
  jobId: string;
}) {
  if (!(Object.values(QUEUE_NAMES) as string[]).includes(params.queueName)) {
    throw new ValidationError("Unknown queue");
  }
  const queue = getQueue(params.queueName);
  const job = await queue.getJob(params.jobId);
  if (!job) throw new NotFoundError("Job not found");

  await job.retry();
  await writeAuditLog({
    action: "platform.queue.job_retried",
    userId: params.actorId,
    resourceType: "queue_job",
    resourceId: params.jobId,
    metadata: { queueName: params.queueName, jobName: job.name },
  });
  return { retried: true };
}

export async function retryAllFailedJobs(params: {
  actorId: string;
  queueName: QueueName;
  limit?: number;
}) {
  const queue = getQueue(params.queueName);
  const jobs = await queue.getFailed(0, (params.limit ?? 50) - 1);
  let retried = 0;
  for (const job of jobs) {
    try {
      await job.retry();
      retried += 1;
    } catch (error) {
      log.warn({ err: error, jobId: job.id }, "Failed to retry job");
    }
  }
  await writeAuditLog({
    action: "platform.queue.bulk_retry",
    userId: params.actorId,
    resourceType: "queue",
    resourceId: params.queueName,
    metadata: { retried },
  });
  return { retried };
}

export async function listPlatformProviders() {
  const providers = await prisma.emailProviderConfig.findMany({
    orderBy: [{ organizationId: "asc" }, { createdAt: "desc" }],
    select: {
      id: true,
      organizationId: true,
      name: true,
      type: true,
      isActive: true,
      isDefault: true,
      rateLimitPerSecond: true,
      dailyLimit: true,
      lastTestedAt: true,
      lastError: true,
      createdAt: true,
      organization: { select: { id: true, name: true, slug: true, status: true } },
    },
  });

  return providers.map((provider) => ({
    ...provider,
    // Never return encrypted config/secrets to the admin UI.
    hasSecrets: true,
  }));
}

export async function listCampaignMonitoring(params?: { limit?: number }) {
  const campaigns = await prisma.campaign.findMany({
    where: {
      status: { in: ["sending", "queued", "paused", "failed", "scheduled"] },
    },
    orderBy: { updatedAt: "desc" },
    take: params?.limit ?? 50,
    select: {
      id: true,
      name: true,
      status: true,
      emailsSent: true,
      emailsFailed: true,
      queuedCount: true,
      processedCount: true,
      updatedAt: true,
      organization: { select: { id: true, name: true, slug: true } },
    },
  });
  return campaigns;
}

export async function getDomainVerificationGuide() {
  return {
    spf: {
      title: "SPF",
      purpose: "Authorize which servers may send mail for your domain.",
      example: "v=spf1 include:amazonses.com include:_spf.google.com ~all",
      notes: [
        "Publish a single SPF TXT record on the sending domain.",
        "Include your ESP (SES/SMTP relay) in the record.",
      ],
    },
    dkim: {
      title: "DKIM",
      purpose: "Cryptographically sign outbound messages so receivers can verify authenticity.",
      example: "mailflow._domainkey TXT \"v=DKIM1; k=rsa; p=PUBLIC_KEY\"",
      notes: [
        "SES and many SMTP providers generate DKIM CNAMEs/TXT records for you.",
        "Keep private keys only in the provider — MailFlow never stores DKIM private keys.",
      ],
    },
    dmarc: {
      title: "DMARC",
      purpose: "Tell receivers how to handle SPF/DKIM failures and where to send reports.",
      example: "v=DMARC1; p=quarantine; rua=mailto:dmarc@yourdomain.com; pct=100",
      notes: [
        "Start with p=none while monitoring, then move to quarantine/reject.",
        "Align From: domain with SPF/DKIM authenticated domains.",
      ],
    },
    senderVerification: {
      title: "Sender verification",
      purpose: "Verify domain or email identity with your ESP before production sending.",
      notes: [
        "Amazon SES: verify domain identities and (optionally) mail-from subdomain.",
        "SMTP relays: follow your provider’s domain authentication checklist.",
        "MailFlow stores provider connection settings per tenant; secrets remain encrypted at rest.",
      ],
    },
    providerStatuses: await listProviderVerificationStatuses(),
  };
}

async function listProviderVerificationStatuses() {
  const providers = await prisma.emailProviderConfig.findMany({
    where: { isActive: true },
    select: {
      id: true,
      type: true,
      name: true,
      lastTestedAt: true,
      lastError: true,
      organization: { select: { name: true, slug: true } },
    },
    take: 100,
  });

  return providers.map((provider) => ({
    id: provider.id,
    type: provider.type,
    name: provider.name,
    organization: provider.organization,
    lastTestedAt: provider.lastTestedAt,
    status: provider.lastError ? "error" : provider.lastTestedAt ? "tested" : "untested",
    detail:
      provider.type === "ses"
        ? "SES domain/DKIM status requires AWS API credentials in the tenant provider config. Use provider test + AWS console for live verification."
        : provider.type === "smtp"
          ? "SMTP verification is provider-specific; confirm SPF/DKIM with your relay and use MailFlow provider test for connectivity."
          : "Development provider does not require domain authentication.",
    // Explicit: we do not call external APIs with tenant secrets from the platform admin panel by default.
    apiSupported: false,
  }));
}
