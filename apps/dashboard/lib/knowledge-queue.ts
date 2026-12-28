import { Queue } from "bullmq";
import IORedis from "ioredis";
import {
  computeRetryDelayMs,
  ingestDocument,
  isRetryableIngestionError,
  KNOWLEDGE_QUEUE_NAME,
  retryPolicyFromEnv,
} from "@webassist/core";
import { ActiveKnowledgeJobError, type DataStore } from "@webassist/database";

export { isRetryableIngestionError };

type QueueGlobals = typeof globalThis & {
  __webassistKnowledgeQueue?: Queue;
  __webassistKnowledgeRedis?: IORedis;
  __webassistLocalKnowledgeJobs?: Set<string>;
};

const globals = globalThis as QueueGlobals;
const localJobs = globals.__webassistLocalKnowledgeJobs ??= new Set<string>();

export interface EnqueueOptions {
  maxAttempts?: number;
  baseDelayMs?: number;
  maxDelayMs?: number;
  ingestFn?: typeof ingestDocument;
  /** Optional injection point for testing BullMQ enqueue failures (e.g. ambiguous Redis ack). */
  enqueueBullMq?: (payload: { organizationId: string; documentId: string; knowledgeJobId: string }) => Promise<void>;
}

async function getQueue(): Promise<Queue> {
  if (!globals.__webassistKnowledgeQueue) {
    const url = process.env.REDIS_URL;
    if (!url) throw new Error("REDIS_URL is required for the BullMQ queue");
    const connection = new IORedis(url, {
      maxRetriesPerRequest: null,
      connectTimeout: 5000,
    });
    connection.on("error", (err) => {
      console.error("Knowledge queue Redis connection error", { error: err.message });
    });
    globals.__webassistKnowledgeRedis = connection;
    globals.__webassistKnowledgeQueue = new Queue(KNOWLEDGE_QUEUE_NAME, { connection });
  }
  return globals.__webassistKnowledgeQueue;
}

export async function enqueueKnowledgeDocument(
  store: DataStore,
  organizationId: string,
  documentId: string,
  options: EnqueueOptions = {},
): Promise<string> {
  const document = await store.getDocument(organizationId, documentId);
  if (!document) throw new Error("Document not found");

  const useDistributed = Boolean(process.env.REDIS_URL || options.enqueueBullMq);
  const localKey = `${organizationId}:${documentId}`;
  if (!useDistributed && localJobs.has(localKey)) return "already-queued";
  if (!useDistributed) localJobs.add(localKey);

  const policy = retryPolicyFromEnv();
  const maxAttempts = Math.max(1, options.maxAttempts ?? policy.maxAttempts);
  const baseDelayMs = Math.max(0, options.baseDelayMs ?? policy.baseDelayMs);
  const maxDelayMs = Math.max(baseDelayMs, options.maxDelayMs ?? policy.maxDelayMs);
  const runIngest = options.ingestFn ?? ingestDocument;

  let job: Awaited<ReturnType<DataStore["createKnowledgeJob"]>> | undefined;
  let enqueuingToRedis = false;
  try {
    // Atomic DB-level active-job claim (locked on documents row + backed by partial unique index).
    job = await store.createKnowledgeJob(organizationId, document.websiteId, document.id);
    if (useDistributed) {
      enqueuingToRedis = true;
      const payload = { organizationId, documentId, knowledgeJobId: job.id };
      if (options.enqueueBullMq) {
        await options.enqueueBullMq(payload);
      } else {
        const queue = await getQueue();
        await queue.add("index-document", payload, {
          jobId: job.id,
          attempts: maxAttempts,
          backoff: { type: "custom" },
          removeOnComplete: 1000,
          removeOnFail: 1000,
        });
      }
    } else {
      void processLocally(store, organizationId, documentId, job.id, localKey, {
        maxAttempts,
        baseDelayMs,
        maxDelayMs,
        ingestFn: runIngest,
      });
    }
    return job.id;
  } catch (error) {
    if (error instanceof ActiveKnowledgeJobError) {
      localJobs.delete(localKey);
      return error.existingJobId;
    }
    const message = error instanceof Error ? error.message : "Could not enqueue knowledge job";
    if (enqueuingToRedis && job && isRetryableIngestionError(error)) {
      // Ambiguous Redis enqueue confirmation: Redis may have accepted the job even though the ack was lost.
      // Keep the DB job in 'queued' to prevent duplicate active jobs; recoverStaleKnowledgeJobs() will expire it if never started.
      console.warn("Ambiguous Redis enqueue failure; keeping job queued to avoid duplicate processing", {
        jobId: job.id,
        documentId,
        error: message,
      });
    } else {
      if (job) await store.updateKnowledgeJobStatus(organizationId, job.id, "failed", message);
      await store.setDocumentStatus(organizationId, documentId, "failed", message);
    }
    localJobs.delete(localKey);
    throw error;
  }
}

export async function enqueuePendingLocalDocuments(store: DataStore, organizationId: string): Promise<void> {
  if (process.env.REDIS_URL || store.kind !== "memory") return;
  const documents = await store.listDocuments(organizationId);
  await Promise.all(
    documents
      .filter((document) => document.status === "queued" && !localJobs.has(`${organizationId}:${document.id}`))
      .map((document) => enqueueKnowledgeDocument(store, organizationId, document.id)),
  );
}

async function processLocally(
  store: DataStore,
  organizationId: string,
  documentId: string,
  jobId: string,
  localKey: string,
  options: { maxAttempts: number; baseDelayMs: number; maxDelayMs: number; ingestFn: typeof ingestDocument },
): Promise<void> {
  try {
    for (let attempt = 1; attempt <= options.maxAttempts; attempt++) {
      try {
        await store.updateKnowledgeJobStatus(organizationId, jobId, "processing");
        await options.ingestFn(store, organizationId, documentId);
        await store.updateKnowledgeJobStatus(organizationId, jobId, "completed");
        return;
      } catch (error) {
        const message = error instanceof Error ? error.message : "Knowledge indexing failed";
        const canRetry = attempt < options.maxAttempts && isRetryableIngestionError(error);
        if (canRetry) {
          const delay = computeRetryDelayMs(attempt, options.baseDelayMs, options.maxDelayMs);
          const retryNote = `Retrying (attempt ${attempt}/${options.maxAttempts}): ${message}`;
          console.warn("Retrying local knowledge job", {
            jobId,
            documentId,
            attempt,
            maxAttempts: options.maxAttempts,
            delayMs: delay,
            reason: message,
          });
          try {
            await store.updateKnowledgeJobStatus(organizationId, jobId, "queued", retryNote);
            await store.setDocumentStatus(organizationId, documentId, "queued", retryNote);
          } catch {
            // Best-effort status persistence before backoff
          }
          await new Promise((resolve) => setTimeout(resolve, delay));
          continue;
        }

        try {
          await store.updateKnowledgeJobStatus(organizationId, jobId, "failed", message);
          await store.setDocumentStatus(organizationId, documentId, "failed", message);
        } catch (statusError) {
          console.error("Could not persist failed local knowledge job", {
            jobId,
            error: statusError instanceof Error ? statusError.message : String(statusError),
          });
        }
        console.error("Local knowledge job failed", { jobId, documentId, attempt, error: message });
        return;
      }
    }
  } finally {
    localJobs.delete(localKey);
  }
}
