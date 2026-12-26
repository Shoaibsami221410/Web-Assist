import { describe, expect, it } from "vitest";
import { createStore, DEMO } from "@webassist/database";
import { NextRequest } from "next/server";
import { POST } from "./route";

describe("POST /api/conversations/[conversationId]/messages", () => {
  it("adds a tenant-scoped agent reply and takes over the conversation", async () => {
    const store = createStore();
    const conversation = (await store.listConversations(DEMO.orgId, { status: "waiting_human", limit: 1 }))[0];
    if (!conversation) throw new Error("Missing seeded handover conversation");

    const request = new NextRequest(`http://localhost/api/conversations/${conversation.id}/messages`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ content: "A team member can help you with that." }),
    });
    const response = await POST(request, { params: Promise.resolve({ conversationId: conversation.id }) });
    const payload = await response.json();

    expect(response.status).toBe(201);
    expect(payload.status).toBe("human");
    expect(payload.message.role).toBe("agent");
    expect((await store.getConversation(DEMO.orgId, conversation.id))?.status).toBe("human");
  });

  it("does not allow replying to another organization's conversation", async () => {
    const store = createStore();
    const conversation = await store.createConversation(DEMO.otherOrgId, DEMO.otherWebsiteId, "visitor");
    const request = new NextRequest(`http://localhost/api/conversations/${conversation.id}/messages`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ content: "This must not be sent." }),
    });

    const response = await POST(request, { params: Promise.resolve({ conversationId: conversation.id }) });
    expect(response.status).toBe(404);
  });
});
