import { describe, expect, it } from "vitest";
import { MemoryStore, DEMO } from "@webassist/database";
import { HashEmbedder } from "@webassist/ai-core";
import { seedMemoryStore } from "@webassist/database";
import { ingestDocument } from "./ingest";

describe("knowledge ingestion", () => {
  it("indexes a FAQ document with versioned chunks", async () => {
    const store = new MemoryStore();
    seedMemoryStore(store);
    const document = await store.createDocument(DEMO.orgId, {
      websiteId: DEMO.websiteId,
      title: "Bangladesh delivery",
      sourceType: "faq",
      sourceUri: null,
      rawText: "# Delivery\n\nDelivery outside Dhaka costs 120 taka.",
    });

    const result = await ingestDocument(store, DEMO.orgId, document.id, new HashEmbedder());
    expect(result.status).toBe("indexed");
    expect(result.chunkCount).toBeGreaterThan(0);

    const indexed = await store.getDocument(DEMO.orgId, document.id);
    expect(indexed?.status).toBe("indexed");
    expect(indexed?.version).toBe(1);

    const embedding = await new HashEmbedder().embed(["Delivery outside Dhaka"]);
    const matches = await store.matchChunks(DEMO.orgId, DEMO.websiteId, embedding[0]!, "Delivery outside Dhaka");
    expect(matches.some(match => match.documentId === document.id)).toBe(true);
  });

  it("marks unsupported PDF and DOCX sources as failed with a clear error", async () => {
    const store = new MemoryStore();
    seedMemoryStore(store);
    const document = await store.createDocument(DEMO.orgId, {
      websiteId: DEMO.websiteId,
      title: "Scanned brochure",
      sourceType: "pdf",
      sourceUri: null,
      rawText: null,
    });

    await expect(ingestDocument(store, DEMO.orgId, document.id)).rejects.toThrow("PDF and DOCX parsing");
    expect((await store.getDocument(DEMO.orgId, document.id))?.status).toBe("failed");
  });
});
