import { describe, expect, it, vi } from "vitest";
import { DEMO, MemoryStore, PlanLimitError, seedMemoryStore } from "@webassist/database";
import { HashEmbedder, MockLLM } from "@webassist/ai-core";
import { ingestDocument } from "./knowledge/ingest";
import { detectLanguage, runGroundedChat } from "./chat";
import { signSession, verifySession } from "./tenancy/session";
import { isOriginAllowed } from "./tenancy/origin";

describe("chat engine", () => {
  it("detects English, Bangla and mixed language", () => {
    expect(detectLanguage("Delivery charge?")).toBe("en");
    expect(detectLanguage("ডেলিভারি কত?")).toBe("bn");
    expect(detectLanguage("Delivery charge koto?")).toBe("mixed");
  });

  it("answers only from tenant-specific evidence", async () => {
    const store = new MemoryStore();
    seedMemoryStore(store);
    const document = await store.createDocument(DEMO.orgId, {
      websiteId: DEMO.websiteId,
      title: "Phase three FAQ",
      sourceType: "faq",
      sourceUri: null,
      rawText: "# Delivery\n\nDelivery outside Dhaka costs 120 taka.",
    });
    await ingestDocument(store, DEMO.orgId, document.id, new HashEmbedder());
    const website = await store.getWebsite(DEMO.orgId, DEMO.websiteId);
    if (!website) throw new Error("missing demo website");

    const result = await runGroundedChat(store, {
      organizationId: DEMO.orgId,
      website,
      visitorId: "v_phase_three",
      question: "Delivery outside Dhaka koto?",
      embedder: new HashEmbedder(),
      provider: new MockLLM(),
    });
    expect(result.fallback).toBe(false);
    expect(result.answer).toContain("120");
    expect(result.sources.length).toBeGreaterThan(0);
  });

  it("falls back and creates an unanswered question without evidence", async () => {
    const store = new MemoryStore();
    seedMemoryStore(store);
    const website = await store.getWebsite(DEMO.orgId, DEMO.websiteId);
    if (!website) throw new Error("missing demo website");
    const provider = new MockLLM();
    const generate = vi.spyOn(provider, "generate");

    const result = await runGroundedChat(store, {
      organizationId: DEMO.orgId,
      website,
      visitorId: "v_fallback",
      question: "Do you ship to Neptune?",
      embedder: new HashEmbedder(),
      provider,
      monthlyMessageLimit: 0,
      billingPeriodStart: new Date(Date.UTC(new Date().getUTCFullYear(), new Date().getUTCMonth(), 1)),
    });
    expect(result.fallback).toBe(true);
    expect(result.answer).toContain("don't have");
    expect(generate).not.toHaveBeenCalled();
    expect((await store.listUnanswered(DEMO.orgId)).length).toBeGreaterThan(0);
  });

  it("rejects a grounded answer at quota before creating a conversation", async () => {
    const store = new MemoryStore();
    seedMemoryStore(store);
    const embedder = new HashEmbedder();
    for (const document of await store.listDocuments(DEMO.orgId, DEMO.websiteId)) {
      await ingestDocument(store, DEMO.orgId, document.id, embedder);
    }
    const website = await store.getWebsite(DEMO.orgId, DEMO.websiteId);
    if (!website) throw new Error("missing demo website");
    const initialCount = (await store.listConversations(DEMO.orgId, { limit: 100 })).length;

    await expect(runGroundedChat(store, {
      organizationId: DEMO.orgId,
      website,
      visitorId: "v_quota_test",
      question: "Delivery outside Dhaka koto?",
      embedder,
      provider: new MockLLM(),
      monthlyMessageLimit: 0,
      billingPeriodStart: new Date(Date.UTC(new Date().getUTCFullYear(), new Date().getUTCMonth(), 1)),
    })).rejects.toBeInstanceOf(PlanLimitError);

    expect((await store.listConversations(DEMO.orgId, { limit: 100 })).length).toBe(initialCount);
  });

  it("does not treat weak semantic similarity as evidence for unrelated tax questions", async () => {
    const store = new MemoryStore();
    seedMemoryStore(store);
    const embedder = new HashEmbedder();
    for (const document of await store.listDocuments(DEMO.orgId, DEMO.websiteId)) {
      await ingestDocument(store, DEMO.orgId, document.id, embedder);
    }
    const website = await store.getWebsite(DEMO.orgId, DEMO.websiteId);
    if (!website) throw new Error("missing demo website");

    const result = await runGroundedChat(store, {
      organizationId: DEMO.orgId,
      website,
      visitorId: "v_tax-question",
      question: "Do you have a VAT registration number?",
      embedder,
      provider: new MockLLM(),
    });

    expect(result.fallback).toBe(true);
    expect(result.sources).toEqual([]);
  });

  it("binds a signed session to a website and checks origins", () => {
    const session = { wid: "website-a", oid: "org-a", vid: "visitor-a", exp: 9999999999 };
    const token = signSession(session, "test-secret-long-enough-for-hmac");
    expect(verifySession(token, "test-secret-long-enough-for-hmac", 100)).toEqual(session);
    expect(verifySession(token, "wrong-secret-long-enough", 100)).toBeNull();

    expect(isOriginAllowed({
      domain: "shop.example",
      allowedOrigins: ["https://shop.example"],
    }, "https://shop.example", { allowLocalhost: false })).toBe(true);
    expect(isOriginAllowed({
      domain: "shop.example",
      allowedOrigins: ["https://shop.example"],
    }, "https://evil.example", { allowLocalhost: false })).toBe(false);
  });

  it("streams deltas via provider.stream and persists partial non-billed replies on abort", async () => {
    const store = new MemoryStore();
    seedMemoryStore(store);
    const embedder = new HashEmbedder();
    for (const document of await store.listDocuments(DEMO.orgId, DEMO.websiteId)) {
      await ingestDocument(store, DEMO.orgId, document.id, embedder);
    }
    const website = await store.getWebsite(DEMO.orgId, DEMO.websiteId);
    if (!website) throw new Error("missing demo website");
    const periodStart = new Date(Date.UTC(new Date().getUTCFullYear(), new Date().getUTCMonth(), 1));
    const billableBefore = await store.countBillableMessages(DEMO.orgId, periodStart);

    const abortController = new AbortController();
    const received: string[] = [];
    let startedConversationId = "";

    const result = await runGroundedChat(store, {
      organizationId: DEMO.orgId,
      website,
      visitorId: "v_stream_abort",
      question: "Delivery outside Dhaka koto?",
      embedder,
      provider: new MockLLM(),
      monthlyMessageLimit: billableBefore + 5,
      billingPeriodStart: periodStart,
      signal: abortController.signal,
      onStart: ({ conversationId }) => {
        startedConversationId = conversationId;
      },
      onDelta: text => {
        received.push(text);
        if (received.length >= 2) abortController.abort();
      },
    });

    expect(startedConversationId).toBe(result.conversationId);
    expect(received.length).toBeGreaterThanOrEqual(2);
    expect(result.partial).toBe(true);
    expect(result.assistantMessage?.status).toBe("partial");
    expect(await store.countBillableMessages(DEMO.orgId, periodStart)).toBe(billableBefore);
  });
});
