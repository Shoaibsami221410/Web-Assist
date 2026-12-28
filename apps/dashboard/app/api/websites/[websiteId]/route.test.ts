import { describe, expect, it } from "vitest";
import { NextRequest } from "next/server";
import { createStore, DEMO } from "@webassist/database";
import { PATCH } from "./route";

describe("PATCH /api/websites/[websiteId]", () => {
  it("updates custom assistant name, launcher label, icon, theme and color for own website", async () => {
    const req = new NextRequest(`http://localhost:3000/api/websites/${DEMO.websiteId}`, {
      method: "PATCH",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({
        settings: {
          assistantName: "Noor Helper",
          launcherLabel: "Ask Noor",
          launcherSubtext: "Online now",
          launcherIcon: "store",
          widgetTheme: "light",
          brandColor: "#0E5C4A",
        },
      }),
    });

    const res = await PATCH(req, { params: Promise.resolve({ websiteId: DEMO.websiteId }) });
    expect(res.status).toBe(200);
    const body = await res.json();
    expect(body.website.settings.assistantName).toBe("Noor Helper");
    expect(body.website.settings.launcherLabel).toBe("Ask Noor");
    expect(body.website.settings.launcherIcon).toBe("store");
    expect(body.website.settings.widgetTheme).toBe("light");
    expect(body.website.settings.brandColor).toBe("#0E5C4A");
  });

  it("blocks modifying another tenant's website", async () => {
    const store = createStore();
    const before = await store.getWebsite(DEMO.otherOrgId, DEMO.otherWebsiteId);
    const req = new NextRequest(`http://localhost:3000/api/websites/${DEMO.otherWebsiteId}`, {
      method: "PATCH",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({
        settings: { assistantName: "Hijacked Bot" },
      }),
    });

    const res = await PATCH(req, { params: Promise.resolve({ websiteId: DEMO.otherWebsiteId }) });
    expect(res.status).toBe(404);
    const after = await store.getWebsite(DEMO.otherOrgId, DEMO.otherWebsiteId);
    expect(after?.settings.assistantName).toBe(before?.settings.assistantName);
  });

  it("rejects invalid UUID params and malformed JSON with 400", async () => {
    const badIdReq = new NextRequest("http://localhost:3000/api/websites/not-a-uuid", {
      method: "PATCH",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ settings: { assistantName: "Test" } }),
    });
    const badIdRes = await PATCH(badIdReq, { params: Promise.resolve({ websiteId: "not-a-uuid" }) });
    expect(badIdRes.status).toBe(400);

    const badJsonReq = new NextRequest(`http://localhost:3000/api/websites/${DEMO.websiteId}`, {
      method: "PATCH",
      headers: { "content-type": "application/json" },
      body: "{bad-json",
    });
    const badJsonRes = await PATCH(badJsonReq, { params: Promise.resolve({ websiteId: DEMO.websiteId }) });
    expect(badJsonRes.status).toBe(400);
  });
});
