import { describe, expect, it, vi } from "vitest";
import { createStore, DEMO } from "@webassist/database";
import { signSession } from "@webassist/core";
import { NextRequest } from "next/server";
import { OPTIONS, POST } from "./route";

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

  it("blocks cross-visitor feedback on another visitor's message (IDOR)", async () => {
    vi.stubEnv("SESSION_JWT_SECRET", "feedback-route-test-secret");
    const store = createStore();
    const conversation = await store.createConversation(DEMO.orgId, DEMO.websiteId, "victim-visitor");
    await store.addMessage(DEMO.orgId, {
      conversationId: conversation.id,
      role: "visitor",
      content: "Private victim question",
    });
    const victimAnswer = await store.addMessage(DEMO.orgId, {
      conversationId: conversation.id,
      role: "assistant",
      content: "Private reply",
    });
    const attackerToken = signSession({
      wid: DEMO.websiteId,
      oid: DEMO.orgId,
      vid: "attacker-visitor",
      exp: Math.floor(Date.now() / 1000) + 60,
    }, "feedback-route-test-secret");
    const request = new NextRequest("http://localhost/api/chat/feedback", {
      method: "POST",
      headers: { "content-type": "application/json", origin: "https://dhakathreads.example" },
      body: JSON.stringify({
        websiteKey: DEMO.publicKey,
        sessionToken: attackerToken,
        messageId: victimAnswer.id,
        rating: "down",
      }),
    });

    const response = await POST(request);
    vi.unstubAllEnvs();

    expect(response.status).toBe(404);
    expect((await store.getMessage(DEMO.orgId, victimAnswer.id))?.feedback).toBeNull();
  });

  it("rejects disallowed origins and malformed JSON cleanly", async () => {
    vi.stubEnv("SESSION_JWT_SECRET", "feedback-route-test-secret");
    const badJsonReq = new NextRequest("http://localhost/api/chat/feedback", {
      method: "POST",
      headers: { "content-type": "application/json", origin: "https://dhakathreads.example" },
      body: "{not-json",
    });
    expect((await POST(badJsonReq)).status).toBe(400);

    const evilOriginReq = new NextRequest("http://localhost/api/chat/feedback", {
      method: "POST",
      headers: { "content-type": "application/json", origin: "https://evil.example" },
      body: JSON.stringify({
        websiteKey: DEMO.publicKey,
        sessionToken: "valid-length-session-token-placeholder",
        messageId: "00000000-0000-4000-8000-000000000001",
        rating: "up",
      }),
    });
    expect((await POST(evilOriginReq)).status).toBe(403);

    const preflightReq = new NextRequest(`http://localhost/api/chat/feedback?key=${DEMO.publicKey}`, {
      method: "OPTIONS",
      headers: { origin: "https://dhakathreads.example" },
    });
    expect((await OPTIONS(preflightReq)).status).toBe(204);
    vi.unstubAllEnvs();
  });
});
