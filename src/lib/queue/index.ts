import { Queue, type ConnectionOptions } from "bullmq";
import { createLogger } from "@/lib/logger";

const log = createLogger("queue");

export const QUEUE_NAMES = {
  emailSend: "email-send",
  campaignDispatch: "campaign-dispatch",
  contactImport: "contact-import",
  automation: "automation",
  outboundWebhook: "outbound-webhook",
} as const;

export type QueueName = (typeof QUEUE_NAMES)[keyof typeof QUEUE_NAMES];

function redisConnection(): ConnectionOptions {
  const url = new URL(process.env.REDIS_URL ?? "redis://localhost:6379");
  return {
    host: url.hostname,
    port: Number(url.port || 6379),
    password: url.password || undefined,
    username: url.username || undefined,
    maxRetriesPerRequest: null,
    // Fail fast when Redis is down so callers can fall back to inline processing.
    enableOfflineQueue: false,
    connectTimeout: 1500,
    retryStrategy: () => null,
  };
}

const queues = new Map<string, Queue>();

export function getQueue(name: QueueName): Queue {
  const existing = queues.get(name);
  if (existing) return existing;

  const queue = new Queue(name, {
    connection: redisConnection(),
    defaultJobOptions: {
      removeOnComplete: 100,
      removeOnFail: 200,
      attempts: 3,
      backoff: {
        type: "exponential",
        delay: 2000,
      },
    },
  });

  queue.on("error", (error) => {
    log.warn({ err: error, queue: name }, "Queue error");
  });

  queues.set(name, queue);
  return queue;
}

export async function enqueueJob<T extends Record<string, unknown>>(
  queueName: QueueName,
  jobName: string,
  data: T,
  opts?: { delay?: number; jobId?: string },
) {
  const queue = getQueue(queueName);
  const addPromise = queue.add(jobName, data, {
    delay: opts?.delay,
    jobId: opts?.jobId,
  });

  const timeoutMs = Number(process.env.QUEUE_ENQUEUE_TIMEOUT_MS ?? 2000);
  let timer: ReturnType<typeof setTimeout> | undefined;
  const timeoutPromise = new Promise<never>((_, reject) => {
    timer = setTimeout(() => {
      reject(new Error(`Queue enqueue timed out after ${timeoutMs}ms (${queueName})`));
    }, timeoutMs);
  });

  try {
    return await Promise.race([addPromise, timeoutPromise]);
  } finally {
    if (timer) clearTimeout(timer);
  }
}
