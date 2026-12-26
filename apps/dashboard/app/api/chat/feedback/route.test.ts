import { describe, expect, it, vi } from "vitest";
import { createStore, DEMO } from "@webassist/database";
import { signSession } from "@webassist/core";
import { NextRequest } from "next/server";
import { POST } from "./route";

describe("POST /api/chat/feedback", () => {
  it("records the visitor question, not the disliked assistant response", async () => {
    vi.stubEnv("SESSION_JWT_SECRET", "feedback-route-test-secret");
    const store = createStore();
    const conversation = await store.createConversation(DEMO.orgId, DEMO.websiteId, "visitor-feedback-test");
    await store.addMessage(DEMO.orgId, {
      conversationId: conversation.id,
      role: "visitor",
      content: "Where is my blue panjabi order?",
    });
    const answer = await store.addMessage(DEMO.orgId, {
      conversationId: conversation.id,
      role: "assistant",
      content: "I do not have order tracking details.",
    });
    const sessionToken = signSession({
      wid: DEMO.websiteId,
      oid: DEMO.orgId,
      vid: "visitor-feedback-test",
      exp: Math.floor(Date.now() / 1000) + 60,
    }, "feedback-route-test-secret");
    const request = new NextRequest("http://localhost/api/chat/feedback", {
      method: "POST",
      headers: { "content-type": "application/json", origin: "https://dhakathreads.example" },
      body: JSON.stringify({
        websiteKey: DEMO.publicKey,
        sessionToken,
        messageId: answer.id,
        rating: "down",
      }),
    });

    const response = await POST(request);
    const unanswered = await store.listUnanswered(DEMO.orgId, { websiteId: DEMO.websiteId });
    vi.unstubAllEnvs();

    expect(response.status).toBe(200);
    expect(unanswered[0]?.question).toBe("Where is my blue panjabi order?");
  });
});
