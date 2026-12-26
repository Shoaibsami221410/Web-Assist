import { afterEach, describe, expect, it, vi } from "vitest";
import { DEMO, MemoryStore, seedMemoryStore } from "@webassist/database";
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
});
