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
): Promise<string> {
  const document = await store.getDocument(organizationId, documentId);
  if (!document) throw new Error("Document not found");
  if (document.status === "processing") return "already-processing";

  const localKey = `${organizationId}:${documentId}`;
  if (!process.env.REDIS_URL && localJobs.has(localKey)) return "already-queued";
  if (!process.env.REDIS_URL) localJobs.add(localKey);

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
        attempts: 3,
        backoff: { type: "exponential", delay: 2000 },
        removeOnComplete: 1000,
        removeOnFail: 1000,
      });
    } else {
      void processLocally(store, organizationId, documentId, job.id, localKey);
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
): Promise<void> {
  try {
    await store.updateKnowledgeJobStatus(organizationId, jobId, "processing");
    await ingestDocument(store, organizationId, documentId);
    await store.updateKnowledgeJobStatus(organizationId, jobId, "completed");
  } catch (error) {
    const message = error instanceof Error ? error.message : "Knowledge indexing failed";
    try {
      await store.updateKnowledgeJobStatus(organizationId, jobId, "failed", message);
      await store.setDocumentStatus(organizationId, documentId, "failed", message);
    } catch (statusError) {
      console.error("Could not persist failed local knowledge job", {
        jobId,
        error: statusError instanceof Error ? statusError.message : String(statusError),
      });
    }
    console.error("Local knowledge job failed", { jobId, documentId, error: message });
  } finally {
    localJobs.delete(localKey);
  }
}
