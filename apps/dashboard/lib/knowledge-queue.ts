import { Queue } from "bullmq";
import IORedis from "ioredis";
import { ingestDocument, KNOWLEDGE_QUEUE_NAME } from "@webassist/core";
import type { DataStore } from "@webassist/database";

type QueueGlobals = typeof globalThis & {
  __webassistKnowledgeQueue?: Queue;
  __webassistKnowledgeRedis?: IORedis;
  __webassistLocalKnowledgeJobs?: Set<string>;
};

const globals = globalThis as QueueGlobals;
const localJobs = globals.__webassistLocalKnowledgeJobs ??= new Set<string>();

const NON_RETRYABLE_PATTERNS = [
  /document not found/i,
  /url source is missing/i,
  /pdf and docx parsing/i,
  /no readable content/i,
  /no text could be chunked/i,
  /did not return readable html/i,
  /embedding dimension mismatch/i,
  /http (400|401|403|404|410|422)\b/i,
  /blocked|private|loopback|invalid url/i,
];

export function isRetryableIngestionError(error: unknown): boolean {
  const message = error instanceof Error ? error.message : String(error);
  return !NON_RETRYABLE_PATTERNS.some((pattern) => pattern.test(message));
}

export interface EnqueueOptions {
  maxAttempts?: number;
  baseDelayMs?: number;
  ingestFn?: typeof ingestDocument;
}

async function getQueue(): Promise<Queue> {
  if (!globals.__webassistKnowledgeQueue) {
    const url = process.env.REDIS_URL;
    if (!url) throw new Error("REDIS_URL is required for the BullMQ queue");
    const connection = new IORedis(url, { maxRetriesPerRequest: null });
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
  if (document.status === "processing") return "already-processing";

  const localKey = `${organizationId}:${documentId}`;
  if (!process.env.REDIS_URL && localJobs.has(localKey)) return "already-queued";
  if (!process.env.REDIS_URL) localJobs.add(localKey);

  const maxAttempts = Math.max(1, options.maxAttempts ?? 3);
  const baseDelayMs = Math.max(0, options.baseDelayMs ?? 1500);
  const runIngest = options.ingestFn ?? ingestDocument;

  let job: Awaited<ReturnType<DataStore["createKnowledgeJob"]>> | undefined;
  try {
    job = await store.createKnowledgeJob(organizationId, document.websiteId, document.id);
    if (process.env.REDIS_URL) {
      const queue = await getQueue();
      await queue.add("index-document", {
        organizationId,
        documentId,
        knowledgeJobId: job.id,
      }, {
        jobId: job.id,
        attempts: maxAttempts,
        backoff: { type: "exponential", delay: Math.max(500, baseDelayMs) },
        removeOnComplete: 1000,
        removeOnFail: 1000,
      });
    } else {
      void processLocally(store, organizationId, documentId, job.id, localKey, {
        maxAttempts,
        baseDelayMs,
        ingestFn: runIngest,
      });
    }
    return job.id;
  } catch (error) {
    const message = error instanceof Error ? error.message : "Could not enqueue knowledge job";
    if (job) await store.updateKnowledgeJobStatus(organizationId, job.id, "failed", message);
    await store.setDocumentStatus(organizationId, documentId, "failed", message);
    localJobs.delete(localKey);
    throw error;
  }
}

export async function enqueuePendingLocalDocuments(store: DataStore, organizationId: string): Promise<void> {
  if (process.env.REDIS_URL || store.kind !== "memory") return;
  const documents = await store.listDocuments(organizationId);
  await Promise.all(documents
    .filter(document => document.status === "queued" && !localJobs.has(`${organizationId}:${document.id}`))
    .map(document => enqueueKnowledgeDocument(store, organizationId, document.id)));
}

async function processLocally(
  store: DataStore,
  organizationId: string,
  documentId: string,
  jobId: string,
  localKey: string,
  options: Required<EnqueueOptions>,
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
          const retryNote = `Retrying (attempt ${attempt}/${options.maxAttempts}): ${message}`;
          try {
            await store.updateKnowledgeJobStatus(organizationId, jobId, "queued", retryNote);
            await store.setDocumentStatus(organizationId, documentId, "queued", retryNote);
          } catch {
            // Best-effort status update before backoff
          }
          const jitter = options.baseDelayMs > 0 ? Math.floor(Math.random() * Math.min(250, options.baseDelayMs)) : 0;
          const delay = options.baseDelayMs * Math.pow(2, attempt - 1) + jitter;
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
