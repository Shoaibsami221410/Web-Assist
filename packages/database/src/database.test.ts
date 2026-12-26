import { describe, expect, it } from "vitest";
import { MemoryStore } from "./memory";
import { seedMemoryStore, DEMO, DEMO_SETTINGS } from "./seed";
import { PlanLimitError } from "./store";

describe("MemoryStore tenant boundary", () => {
  it("does not return another organization's website", async () => {
    const store = new MemoryStore();
    seedMemoryStore(store);

    expect(await store.getWebsite(DEMO.orgId, DEMO.otherWebsiteId)).toBeNull();
    expect(await store.listWebsites(DEMO.otherOrgId)).toHaveLength(1);
  });

  it("does not create or read documents across websites", async () => {
    const store = new MemoryStore();
    seedMemoryStore(store);

    await expect(store.createDocument(DEMO.orgId, {
      websiteId: DEMO.otherWebsiteId,
      title: "Cross-tenant FAQ",
      sourceType: "faq",
      sourceUri: null,
      rawText: "This should be rejected",
    })).rejects.toThrow("Website not found");

    const foreign = await store.listDocuments(DEMO.orgId, DEMO.otherWebsiteId);
    expect(foreign).toEqual([]);
  });

  it("prevents creating a knowledge job for another tenant's document", async () => {
    const store = new MemoryStore();
    seedMemoryStore(store);
    const foreign = (await store.listDocuments(DEMO.otherOrgId))[0];
    if (!foreign) throw new Error("Missing foreign test document");

    await expect(store.createKnowledgeJob(DEMO.orgId, DEMO.websiteId, foreign.id))
      .rejects.toThrow("Document not found");
  });

  it("reports conversation activity and visitor questions within the organization", async () => {
    const store = new MemoryStore();
    seedMemoryStore(store);
    const since = new Date(Date.now() - 7 * 86_400_000);

    await expect(store.conversationMetrics(DEMO.orgId, since)).resolves.toMatchObject({
      conversations: 3,
      handovers: 1,
      activeHandovers: 1,
    });
    await expect(store.conversationMetrics(DEMO.otherOrgId, since)).resolves.toMatchObject({
      conversations: 0,
      handovers: 0,
      activeHandovers: 0,
    });
    await expect(store.listVisitorQuestions(DEMO.otherOrgId, since)).resolves.toEqual([]);

    const daily = await store.dailyConversationCounts(DEMO.orgId, 7);
    expect(daily.reduce((sum, day) => sum + day.conversations, 0)).toBe(3);
    expect(daily.reduce((sum, day) => sum + day.handovers, 0)).toBe(1);
  });

  it("preserves the first handover timestamp when an agent takes over", async () => {
    const store = new MemoryStore();
    seedMemoryStore(store);
    const conversation = (await store.listConversations(DEMO.orgId, { status: "waiting_human", limit: 1 }))[0];
    if (!conversation?.handoverAt) throw new Error("Missing seeded handover timestamp");

    await store.setConversationStatus(DEMO.orgId, conversation.id, "human");

    expect((await store.getConversation(DEMO.orgId, conversation.id))?.handoverAt).toBe(conversation.handoverAt);
  });

  it("enforces the website limit before creating a website", async () => {
    const store = new MemoryStore();
    seedMemoryStore(store);

    await expect(store.createWebsite(DEMO.orgId, {
      domain: "second.example",
      allowedOrigins: ["https://second.example"],
      settings: DEMO_SETTINGS,
    }, 1)).rejects.toBeInstanceOf(PlanLimitError);
  });

  it("reserves monthly usage atomically and releases failed requests", async () => {
    const store = new MemoryStore();
    const since = new Date(Date.UTC(new Date().getUTCFullYear(), new Date().getUTCMonth(), 1));
    const reservations = await Promise.all([
      ...Array.from({ length: 50 }, () =>
        store.reserveMonthlyUsage("limit-test-org", "limit-test-site", since, 10),
      ),
    ]);

    expect(reservations.filter(Boolean)).toHaveLength(10);
    const reservationId = reservations.find(Boolean);
    if (!reservationId) throw new Error("Missing usage reservation");
    expect(await store.reserveMonthlyUsage("limit-test-org", "limit-test-site", since, 10)).toBeNull();

    await store.releaseMonthlyUsage(reservationId);
    expect(await store.reserveMonthlyUsage("limit-test-org", "limit-test-site", since, 10)).toBeTruthy();
  });
});
