import { UnrecoverableError, Worker } from "bullmq";
import IORedis from "ioredis";
import {
  computeRetryDelayMs,
  ingestDocument,
  isRetryableIngestionError,
  KNOWLEDGE_QUEUE_NAME,
  retryPolicyFromEnv,
} from "@webassist/core";
import { createStore } from "@webassist/database";
import { knowledgeJobPayloadSchema } from "@webassist/validation";

const connectionUrl = process.env.REDIS_URL ?? "redis://localhost:6379";
const staleTimeoutMinutes = Math.max(1, Number(process.env.KNOWLEDGE_JOB_STALE_MINUTES ?? 15) || 15);
const concurrency = Math.max(1, Number(process.env.WORKER_CONCURRENCY ?? 2) || 2);
const policy = retryPolicyFromEnv();
const store = createStore();

const connection = new IORedis(connectionUrl, {
  maxRetriesPerRequest: null,
  connectTimeout: 5000,
});

connection.on("error", (error) => {
  console.error("Knowledge worker Redis connection error", { error: error.message });
});

async function runStaleRecovery() {
  try {
    const recovered = await store.recoverStaleKnowledgeJobs(staleTimeoutMinutes);
    if (recovered > 0) {
      console.warn("Recovered stale knowledge jobs", { recovered, staleTimeoutMinutes });
    }
  } catch (error) {
    console.error("Stale knowledge job recovery sweep failed", {
      error: error instanceof Error ? error.message : String(error),
    });
  }
}

const worker = new Worker(
  KNOWLEDGE_QUEUE_NAME,
  async (job) => {
    const parsed = knowledgeJobPayloadSchema.safeParse(job.data);
    if (!parsed.success) throw new UnrecoverableError("Invalid knowledge job payload");

    const { organizationId, documentId, knowledgeJobId } = parsed.data;
    await store.updateKnowledgeJobStatus(organizationId, knowledgeJobId, "processing");
    try {
      const result = await ingestDocument(store, organizationId, documentId);
      await store.updateKnowledgeJobStatus(organizationId, knowledgeJobId, "completed");
      return result;
    } catch (error) {
      const message = error instanceof Error ? error.message : "Knowledge indexing failed";
      const attempts = Number(job.opts.attempts ?? policy.maxAttempts);
      const retryable = isRetryableIngestionError(error);
      const attemptNumber = job.attemptsMade + 1;
      const retrying = retryable && attemptNumber < attempts;
      const statusMessage = retrying
        ? `Retrying (attempt ${attemptNumber}/${attempts}): ${message}`
        : message;

      if (retrying) {
        console.warn("Retrying BullMQ knowledge job", {
          jobId: knowledgeJobId,
          documentId,
          attempt: attemptNumber,
          maxAttempts: attempts,
          reason: message,
        });
      }

      await store.updateKnowledgeJobStatus(
        organizationId,
        knowledgeJobId,
        retrying ? "queued" : "failed",
        statusMessage,
      );
      await store.setDocumentStatus(
        organizationId,
        documentId,
        retrying ? "queued" : "failed",
        statusMessage,
      );

      if (!retryable) {
        throw new UnrecoverableError(message);
      }
      throw error;
    }
  },
  {
    connection,
    concurrency,
    lockDuration: 60_000,
    stalledInterval: 30_000,
    maxStalledCount: 2,
    settings: {
      backoffStrategy: (attemptsMade: number) =>
        computeRetryDelayMs(attemptsMade, policy.baseDelayMs, policy.maxDelayMs),
    },
  },
);

worker.on("failed", (job, error) => {
  console.error("Knowledge job failed", {
    jobId: job?.id,
    attemptsMade: job?.attemptsMade,
    error: error.message,
  });
});

worker.on("stalled", (jobId) => {
  console.warn("Knowledge job stalled and will be reprocessed", { jobId });
});

worker.on("error", (error) => {
  console.error("Knowledge worker error", { error: error.message });
});

worker.on("ready", () => {
  console.log("Knowledge worker ready", {
    queue: KNOWLEDGE_QUEUE_NAME,
    concurrency,
    staleTimeoutMinutes,
    retryPolicy: policy,
  });
  void runStaleRecovery();
});

const recoveryTimer = setInterval(() => {
  void runStaleRecovery();
}, 5 * 60_000);
recoveryTimer.unref?.();

for (const signal of ["SIGINT", "SIGTERM"] as const) {
  process.once(signal, async () => {
    clearInterval(recoveryTimer);
    await worker.close();
    await connection.quit();
    process.exit(0);
  });
}
