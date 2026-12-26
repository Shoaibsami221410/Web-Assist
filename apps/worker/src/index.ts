import { Worker } from "bullmq";
import IORedis from "ioredis";
import { ingestDocument, KNOWLEDGE_QUEUE_NAME } from "@webassist/core";
import { createStore } from "@webassist/database";
import { knowledgeJobPayloadSchema } from "@webassist/validation";

const connectionUrl = process.env.REDIS_URL ?? "redis://localhost:6379";
const store = createStore();

const connection = new IORedis(connectionUrl, { maxRetriesPerRequest: null });

const worker = new Worker(
  KNOWLEDGE_QUEUE_NAME,
  async job => {
    const parsed = knowledgeJobPayloadSchema.safeParse(job.data);
    if (!parsed.success) throw new Error("Invalid knowledge job payload");

    const { organizationId, documentId, knowledgeJobId } = parsed.data;
    await store.updateKnowledgeJobStatus(organizationId, knowledgeJobId, "processing");
    try {
      const result = await ingestDocument(store, organizationId, documentId);
      await store.updateKnowledgeJobStatus(organizationId, knowledgeJobId, "completed");
      return result;
    } catch (error) {
      const message = error instanceof Error ? error.message : "Knowledge indexing failed";
      const attempts = Number(job.opts.attempts ?? 1);
      const retrying = job.attemptsMade + 1 < attempts;
      await store.updateKnowledgeJobStatus(organizationId, knowledgeJobId, retrying ? "queued" : "failed", message);
      await store.setDocumentStatus(organizationId, documentId, retrying ? "queued" : "failed", message);
      throw error;
    }
  },
  { connection, concurrency: Number(process.env.WORKER_CONCURRENCY ?? 2) },
);

worker.on("failed", (job, error) => {
  console.error("Knowledge job failed", { jobId: job?.id, error: error.message });
});

worker.on("ready", () => console.log("Knowledge worker ready"));

for (const signal of ["SIGINT", "SIGTERM"] as const) {
  process.once(signal, async () => {
    await worker.close();
    await connection.quit();
    process.exit(0);
  });
}
