import { describe, expect, it } from "vitest";
import { createStore, DEMO } from "@webassist/database";
import { NextRequest } from "next/server";
import { POST } from "./route";

describe("POST /api/teach", () => {
  it("creates an FAQ and resolves the unanswered question", async () => {
    const store = createStore();
    const unanswered = (await store.listUnanswered(DEMO.orgId, { websiteId: DEMO.websiteId }))
      .filter(item => item.question === "Do you ship to India?");
    if (unanswered.length !== 2) throw new Error("Missing seeded repeated question cluster");

    const request = new NextRequest("http://localhost/api/teach", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({
        unansweredIds: unanswered.map(item => item.id),
        websiteId: DEMO.websiteId,
        answer: "We do not currently ship outside Bangladesh.",
      }),
    });
    const response = await POST(request);
    const payload = await response.json();

    expect(response.status).toBe(201);
    expect(payload.documentId).toBeTruthy();
    const remaining = await store.listUnanswered(DEMO.orgId, { websiteId: DEMO.websiteId });
    expect(remaining.some(item => unanswered.some(grouped => grouped.id === item.id))).toBe(false);
  });
});
