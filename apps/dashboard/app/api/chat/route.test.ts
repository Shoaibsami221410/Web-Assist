import { describe, expect, it, vi } from "vitest";
import { createStore, DEMO, PlanLimitError } from "@webassist/database";
import * as core from "@webassist/core";
import { signSession } from "@webassist/core";
import { NextRequest } from "next/server";
import { POST } from "./route";

describe("POST /api/chat monthly plan limit", () => {
  it("rejects a chat when the tenant has no monthly usage reservation available", async () => {
    vi.stubEnv("SESSION_JWT_SECRET", "chat-route-test-secret");
    const store = createStore();
    const chat = vi.spyOn(core, "runGroundedChat").mockRejectedValue(
      new PlanLimitError("monthly AI messages", 1000),
    );
    const sessionToken = signSession({
      wid: DEMO.websiteId,
      oid: DEMO.orgId,
      vid: "visitor-plan-limit-test",
      exp: Math.floor(Date.now() / 1000) + 60,
    }, "chat-route-test-secret");
    const request = new NextRequest("http://localhost/api/chat?key=" + DEMO.publicKey, {
      method: "POST",
      headers: { "content-type": "application/json", origin: "https://dhakathreads.example" },
      body: JSON.stringify({
        websiteKey: DEMO.publicKey,
        sessionToken,
        message: "What are your opening hours?",
      }),
    });

    const response = await POST(request);
    const body = await response.json();
    chat.mockRestore();
    vi.unstubAllEnvs();

    expect(response.status).toBe(402);
    expect(body.code).toBe("PLAN_LIMIT_EXCEEDED");
    expect(response.headers.get("access-control-allow-origin")).toBe("https://dhakathreads.example");
  });
});
