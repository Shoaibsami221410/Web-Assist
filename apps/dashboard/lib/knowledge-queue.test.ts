import { afterEach, describe, expect, it, vi } from "vitest";
import { Queue, UnrecoverableError, Worker } from "bullmq";
import IORedis from "ioredis";
import { computeRetryDelayMs, isRetryableIngestionError } from "@webassist/core";
import { ActiveKnowledgeJobError, DEMO, MemoryStore, seedMemoryStore } from "@webassist/database";
import { enqueueKnowledgeDocument, enqueuePendingLocalDocuments } from "./knowledge-queue";

describe("local knowledge queue", () => {
  afterEach(() => vi.unstubAllEnvs());

  it("tracks a local FAQ job through completion and indexing", async () => {
    vi.stubEnv("REDIS_URL", "");
    const store = new MemoryStore();
    seedMemoryStore(store);
    const document = await store.createDocument(DEMO.orgId, {
      websiteId: DEMO.websiteId,
      title: "Queue test FAQ",
      sourceType: "faq",
      sourceUri: null,
      rawText: "# Delivery\n\nDelivery takes two business days.",
    });

    const jobId = await enqueueKnowledgeDocument(store, DEMO.orgId, document.id);
    for (let attempt = 0; attempt < 50; attempt++) {
      if (store.knowledgeJobs.get(jobId)?.status === "completed") break;
      await new Promise(resolve => setTimeout(resolve, 10));
    }

    expect(store.knowledgeJobs.get(jobId)?.status).toBe("completed");
    expect((await store.getDocument(DEMO.orgId, document.id))?.status).toBe("indexed");
    expect((await store.getDocument(DEMO.orgId, document.id))?.chunkCount).toBe(1);
  });

  it("tracks an unsupported source as a failed job with a visible document error", async () => {
    vi.stubEnv("REDIS_URL", "");
    const store = new MemoryStore();
    seedMemoryStore(store);
    const document = await store.createDocument(DEMO.orgId, {
      websiteId: DEMO.websiteId,
      title: "PDF source",
      sourceType: "pdf",
      sourceUri: null,
      rawText: null,
    });

    const jobId = await enqueueKnowledgeDocument(store, DEMO.orgId, document.id);
    for (let attempt = 0; attempt < 50; attempt++) {
      if (store.knowledgeJobs.get(jobId)?.status === "failed") break;
      await new Promise(resolve => setTimeout(resolve, 10));
    }

    expect(store.knowledgeJobs.get(jobId)?.status).toBe("failed");
    expect((await store.getDocument(DEMO.orgId, document.id))?.error).toMatch(/PDF and DOCX parsing/);
  });

  it("recovers queued seeded documents into the local queue", async () => {
    vi.stubEnv("REDIS_URL", "");
    const store = new MemoryStore();
    seedMemoryStore(store);

    await enqueuePendingLocalDocuments(store, DEMO.orgId);
    for (let attempt = 0; attempt < 100; attempt++) {
      const docs = await store.listDocuments(DEMO.orgId);
      if (docs.every(document => document.status === "indexed")) break;
      await new Promise(resolve => setTimeout(resolve, 10));
    }

    expect((await store.listDocuments(DEMO.orgId)).every(document => document.status === "indexed")).toBe(true);
    expect([...store.knowledgeJobs.values()].every(job => job.status === "completed")).toBe(true);
  });

  it("retries transient ingestion errors with backoff and completes on recovery", async () => {
    vi.stubEnv("REDIS_URL", "");
    const store = new MemoryStore();
    seedMemoryStore(store);
    const document = await store.createDocument(DEMO.orgId, {
      websiteId: DEMO.websiteId,
      title: "Transient retry doc",
      sourceType: "faq",
      sourceUri: null,
      rawText: "# Retry\n\nRecovered after transient failure.",
    });

    let attempts = 0;
    const jobId = await enqueueKnowledgeDocument(store, DEMO.orgId, document.id, {
      maxAttempts: 3,
      baseDelayMs: 5,
      ingestFn: async (s, orgId, docId) => {
        attempts += 1;
        if (attempts < 3) throw new Error("Upstream HTTP 503 temporary overload");
        await s.updateDocument(orgId, docId, { status: "indexed", error: null, chunkCount: 1, version: 1 });
        return { documentId: docId, version: 1, chunkCount: 1, status: "indexed" };
      },
    });

    for (let i = 0; i < 60; i++) {
      if (store.knowledgeJobs.get(jobId)?.status === "completed") break;
      await new Promise(resolve => setTimeout(resolve, 10));
    }

    expect(attempts).toBe(3);
    expect(store.knowledgeJobs.get(jobId)?.status).toBe("completed");
    expect((await store.getDocument(DEMO.orgId, document.id))?.status).toBe("indexed");
  });

  it("does not retry non-retryable permanent errors and fails fast on attempt 1", async () => {
    vi.stubEnv("REDIS_URL", "");
    const store = new MemoryStore();
    seedMemoryStore(store);
    const document = await store.createDocument(DEMO.orgId, {
      websiteId: DEMO.websiteId,
      title: "Permanent 404 doc",
      sourceType: "url",
      sourceUri: "https://dhakathreads.example/missing",
      rawText: null,
    });

    let attempts = 0;
    const jobId = await enqueueKnowledgeDocument(store, DEMO.orgId, document.id, {
      maxAttempts: 3,
      baseDelayMs: 5,
      ingestFn: async () => {
        attempts += 1;
        throw new Error("That page returned HTTP 404");
      },
    });

    for (let i = 0; i < 50; i++) {
      if (store.knowledgeJobs.get(jobId)?.status === "failed") break;
      await new Promise(resolve => setTimeout(resolve, 10));
    }

    expect(attempts).toBe(1);
    expect(store.knowledgeJobs.get(jobId)?.status).toBe("failed");
    expect((await store.getDocument(DEMO.orgId, document.id))?.error).toContain("HTTP 404");
  });

  it("classifies transient vs permanent errors and computes exponential backoff with jitter", () => {
    expect(isRetryableIngestionError(new Error("Upstream HTTP 429 rate limited"))).toBe(true);
    expect(isRetryableIngestionError(new Error("Upstream HTTP 503 service unavailable"))).toBe(true);
    expect(isRetryableIngestionError(new Error("fetch failed: ETIMEDOUT"))).toBe(true);
    expect(isRetryableIngestionError(new Error("That page returned HTTP 404"))).toBe(false);
    expect(isRetryableIngestionError(new Error("That page returned HTTP 403"))).toBe(false);
    expect(isRetryableIngestionError(new Error("PDF and DOCX parsing is not available yet."))).toBe(false);
    expect(isRetryableIngestionError(new Error("Blocked private IP range"))).toBe(false);

    expect(computeRetryDelayMs(1, 1000, 30_000, () => 0)).toBe(1000);
    expect(computeRetryDelayMs(2, 1000, 30_000, () => 0)).toBe(2000);
    expect(computeRetryDelayMs(3, 1000, 30_000, () => 0.5)).toBe(4125);
    // Respects maxDelayMs cap
    expect(computeRetryDelayMs(10, 1000, 5000, () => 0.99)).toBeLessThanOrEqual(5000);
  });

  it("clears stale error messages on retry recovery and marks failed after exhausting retries", async () => {
    vi.stubEnv("REDIS_URL", "");
    const store = new MemoryStore();
    seedMemoryStore(store);

    // Exhausted retries (3/3 transient failures)
    const failingDoc = await store.createDocument(DEMO.orgId, {
      websiteId: DEMO.websiteId,
      title: "Always 503 doc",
      sourceType: "faq",
      sourceUri: null,
      rawText: "# Down\n\nAlways fails.",
    });
    let failAttempts = 0;
    const failJobId = await enqueueKnowledgeDocument(store, DEMO.orgId, failingDoc.id, {
      maxAttempts: 3,
      baseDelayMs: 5,
      ingestFn: async () => {
        failAttempts += 1;
        throw new Error("Upstream HTTP 503 unavailable");
      },
    });
    for (let i = 0; i < 80; i++) {
      if (store.knowledgeJobs.get(failJobId)?.status === "failed") break;
      await new Promise((r) => setTimeout(r, 10));
    }
    expect(failAttempts).toBe(3);
    expect(store.knowledgeJobs.get(failJobId)?.status).toBe("failed");
    expect((await store.getDocument(DEMO.orgId, failingDoc.id))?.status).toBe("failed");
    expect((await store.getDocument(DEMO.orgId, failingDoc.id))?.error).toContain("HTTP 503");

    // Subsequent re-sync after failed job is allowed and clears stale error on success
    const recoverJobId = await enqueueKnowledgeDocument(store, DEMO.orgId, failingDoc.id, {
      maxAttempts: 3,
      baseDelayMs: 5,
      ingestFn: async (s, orgId, docId) => {
        await s.updateDocument(orgId, docId, { status: "indexed", error: null, chunkCount: 2, version: 1 });
        return { documentId: docId, version: 1, chunkCount: 2, status: "indexed" };
      },
    });
    expect(recoverJobId).not.toBe(failJobId);
    for (let i = 0; i < 60; i++) {
      if (store.knowledgeJobs.get(recoverJobId)?.status === "completed") break;
      await new Promise((r) => setTimeout(r, 10));
    }
    expect(store.knowledgeJobs.get(recoverJobId)?.status).toBe("completed");
    expect((await store.getDocument(DEMO.orgId, failingDoc.id))?.status).toBe("indexed");
    expect((await store.getDocument(DEMO.orgId, failingDoc.id))?.error).toBeNull();
  });

  it("prevents duplicate active jobs and recovers stale processing jobs after crash", async () => {
    const store = new MemoryStore();
    seedMemoryStore(store);
    const doc = await store.createDocument(DEMO.orgId, {
      websiteId: DEMO.websiteId,
      title: "Crash recovery doc",
      sourceType: "faq",
      sourceUri: null,
      rawText: "# Crash\n\nRecovered cleanly.",
    });

    const job1 = await store.createKnowledgeJob(DEMO.orgId, DEMO.websiteId, doc.id);
    // Simultaneous duplicate claim on same document must fail with ActiveKnowledgeJobError
    await expect(store.createKnowledgeJob(DEMO.orgId, DEMO.websiteId, doc.id)).rejects.toBeInstanceOf(
      ActiveKnowledgeJobError,
    );

    // Simulate worker crash: mark job & doc as processing with old startedAt (30 minutes ago)
    store.knowledgeJobs.set(job1.id, {
      ...job1,
      status: "processing",
      startedAt: new Date(Date.now() - 30 * 60_000).toISOString(),
    });
    await store.setDocumentStatus(DEMO.orgId, doc.id, "processing");

    const recovered = await store.recoverStaleKnowledgeJobs(15);
    expect(recovered).toBe(1);
    expect(store.knowledgeJobs.get(job1.id)?.status).toBe("failed");
    expect((await store.getDocument(DEMO.orgId, doc.id))?.status).toBe("failed");

    // After recovery, a new job can be claimed while preserving job1 history
    const job2 = await store.createKnowledgeJob(DEMO.orgId, DEMO.websiteId, doc.id);
    expect(job2.id).not.toBe(job1.id);
    expect(store.knowledgeJobs.has(job1.id)).toBe(true);
  });

  it("handles ambiguous Redis enqueue confirmation without creating duplicate active jobs", async () => {
    const store = new MemoryStore();
    seedMemoryStore(store);
    const doc = await store.createDocument(DEMO.orgId, {
      websiteId: DEMO.websiteId,
      title: "Ambiguous enqueue doc",
      sourceType: "faq",
      sourceUri: null,
      rawText: "# Enqueue\n\nNetwork dropped during Redis ack.",
    });

    await expect(
      enqueueKnowledgeDocument(store, DEMO.orgId, doc.id, {
        enqueueBullMq: async () => {
          throw new Error("Connection timeout waiting for Redis ack");
        },
      }),
    ).rejects.toThrow("Connection timeout");

    // DB job stays 'queued' so an immediate duplicate enqueue does NOT spawn a second active job
    const jobsAfterTimeout = [...store.knowledgeJobs.values()].filter((j) => j.documentId === doc.id);
    expect(jobsAfterTimeout).toHaveLength(1);
    expect(jobsAfterTimeout[0]?.status).toBe("queued");

    const duplicateResult = await enqueueKnowledgeDocument(store, DEMO.orgId, doc.id, {
      enqueueBullMq: async () => {},
    });
    expect(duplicateResult).toBe(jobsAfterTimeout[0]?.id);

    // Once stale, recoverStaleKnowledgeJobs expires the abandoned queued job so re-sync can proceed
    store.knowledgeJobs.set(jobsAfterTimeout[0]!.id, {
      ...jobsAfterTimeout[0]!,
      queuedAt: new Date(Date.now() - 30 * 60_000).toISOString(),
    });
    expect(await store.recoverStaleKnowledgeJobs(15)).toBe(1);
    expect(store.knowledgeJobs.get(jobsAfterTimeout[0]!.id)?.status).toBe("failed");
  });

  it("recovers cleanly from a crash between replaceChunks and document status update", async () => {
    vi.stubEnv("REDIS_URL", "");
    const store = new MemoryStore();
    seedMemoryStore(store);
    const doc = await store.createDocument(DEMO.orgId, {
      websiteId: DEMO.websiteId,
      title: "Mid-commit crash doc",
      sourceType: "faq",
      sourceUri: null,
      rawText: "# Crash\n\nChunks committed before crash.",
    });

    let attempt = 0;
    const jobId = await enqueueKnowledgeDocument(store, DEMO.orgId, doc.id, {
      maxAttempts: 3,
      baseDelayMs: 5,
      ingestFn: async (s, orgId, docId) => {
        attempt += 1;
        await s.replaceChunks(orgId, DEMO.websiteId, docId, attempt, [
          { content: "Chunk 1", headingPath: "Crash", tokenCount: 10, embedding: [0.1, 0.2], embeddingModel: "mock" },
        ]);
        if (attempt === 1) {
          throw new Error("Transient DB connection reset before updateDocument");
        }
        await s.updateDocument(orgId, docId, { status: "indexed", error: null, chunkCount: 1, version: attempt });
        return { documentId: docId, version: attempt, chunkCount: 1, status: "indexed" };
      },
    });

    for (let i = 0; i < 60; i++) {
      if (store.knowledgeJobs.get(jobId)?.status === "completed") break;
      await new Promise((r) => setTimeout(r, 10));
    }

    expect(attempt).toBe(2);
    expect(store.knowledgeJobs.get(jobId)?.status).toBe("completed");
    expect((await store.getDocument(DEMO.orgId, doc.id))?.status).toBe("indexed");
    expect((await store.getDocument(DEMO.orgId, doc.id))?.error).toBeNull();
  });
});

const liveRedisUrl = process.env.TEST_REDIS_URL;

describe.skipIf(!liveRedisUrl)("BullMQ + Redis live integration", () => {
  it("retries transient failures and stops immediately on UnrecoverableError", async () => {
    const queueName = `webassist-audit-${Date.now()}`;
    const connection = new IORedis(liveRedisUrl!, { maxRetriesPerRequest: null, connectTimeout: 5000 });
    const queue = new Queue(queueName, { connection });
    let transientCalls = 0;
    let permanentCalls = 0;

    const worker = new Worker(
      queueName,
      async (job) => {
        if (job.name === "transient") {
          transientCalls += 1;
          if (transientCalls < 2) throw new Error("HTTP 503 temporary");
          return "ok";
        }
        permanentCalls += 1;
        throw new UnrecoverableError("HTTP 404 permanent");
      },
      { connection },
    );

    try {
      const j1 = await queue.add("transient", {}, { attempts: 3, backoff: { type: "exponential", delay: 50 } });
      const j2 = await queue.add("permanent", {}, { attempts: 3, backoff: { type: "exponential", delay: 50 } });

      for (let i = 0; i < 60; i++) {
        const s1 = await j1.getState();
        const s2 = await j2.getState();
        if (s1 === "completed" && s2 === "failed") break;
        await new Promise((r) => setTimeout(r, 50));
      }

      expect(await j1.getState()).toBe("completed");
      expect(transientCalls).toBe(2);
      expect(await j2.getState()).toBe("failed");
      expect(permanentCalls).toBe(1);
    } finally {
      await worker.close();
      await queue.obliterate({ force: true });
      await queue.close();
      await connection.quit();
    }
  }, 15_000);
});
