import { beforeEach, describe, expect, it, vi } from "vitest";
import { NextRequest } from "next/server";
import { MemoryStore } from "@webassist/database";
import type { getDashboardSession } from "../../../lib/session";

type DashboardSession = NonNullable<Awaited<ReturnType<typeof getDashboardSession>>>;

let mockStore: MemoryStore;
let mockSession: DashboardSession | null;

vi.mock("@webassist/database", async () => {
  const actual = await vi.importActual<typeof import("@webassist/database")>("@webassist/database");
  return {
    ...actual,
    createStore: () => mockStore,
  };
});

vi.mock("../../../lib/session", () => ({
  getDashboardSession: async () => mockSession,
}));

vi.mock("../../../lib/rate-limit", () => ({
  takeRateLimit: async () => true,
}));

import { GET as getBilling } from "./route";
import { POST as postCheckout } from "./checkout/route";
import { POST as postSandboxConfirm } from "./sandbox/confirm/route";
import { POST as postCancel } from "./cancel/route";
import { POST as postKnowledgeCrawl } from "../knowledge/crawl/route";
import { POST as postKnowledge } from "../knowledge/route";
import { DELETE as deleteTeam, POST as postTeam } from "../team/route";
import { DELETE as deleteApiKey, POST as postApiKey } from "../api-keys/route";
import { GET as getPublicWorkspace } from "../v1/workspace/route";
import { PUT as putOrgControls } from "../organization/controls/route";

describe("billing APIs and plan enforcement", () => {
  let orgId: string;
  let websiteId: string;

  beforeEach(async () => {
    mockStore = new MemoryStore();
    const org = await mockStore.createOrganizationWithOwner({
      name: "Test Shop",
      userId: "user-1",
      planId: "free",
    });
    orgId = org.id;
    const site = await mockStore.createWebsite(
      orgId,
      {
        domain: "testshop.example.com",
        allowedOrigins: ["https://testshop.example.com"],
        settings: {
          assistantName: "Helper",
          businessName: "Test Shop",
          welcomeMessage: "Hi",
          brandColor: "#E8C547",
          position: "bottom-right",
          suggestedQuestions: [],
          language: "auto",
          tone: "friendly",
          length: "balanced",
          fallbackMessage: "Sorry",
          handoverEnabled: true,
          handoverContact: "",
        },
      },
      10,
    );
    websiteId = site.id;
    mockSession = {
      userId: "user-1",
      email: "owner@testshop.example.com",
      displayName: "Owner",
      organizationId: orgId,
      role: "owner",
    };
    process.env.PAYMENT_PROVIDER = "sandbox";
  });

  it("runs a full sandbox upgrade, cancellation toggle, and downgrade lifecycle", async () => {
    // 1. Snapshot starts on Free
    const initialRes = await getBilling();
    expect(initialRes.status).toBe(200);
    const initial = await initialRes.json();
    expect(initial.organization.planId).toBe("free");
    expect(initial.usage.websitesUsed).toBe(1);
    expect(initial.usage.teamMembersUsed).toBe(1);
    expect(initial.provider.effectiveMode).toBe("sandbox");

    // 2. Start sandbox checkout for Growth (annual)
    const checkoutRes = await postCheckout(
      new NextRequest("http://localhost:3000/api/billing/checkout", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ planId: "growth", billingCycle: "annual" }),
      }),
    );
    expect(checkoutRes.status).toBe(200);
    const checkoutData = await checkoutRes.json();
    expect(checkoutData.mode).toBe("sandbox");
    expect(checkoutData.transaction.amountBdt).toBe(14390);
    expect(checkoutData.transaction.status).toBe("pending");

    // 3. Confirm sandbox payment
    const confirmRes = await postSandboxConfirm(
      new NextRequest("http://localhost:3000/api/billing/sandbox/confirm", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ transactionId: checkoutData.transaction.id, outcome: "paid" }),
      }),
    );
    expect(confirmRes.status).toBe(200);
    const confirmed = await confirmRes.json();
    expect(confirmed.organization.planId).toBe("growth");
    expect(confirmed.subscription.billingCycle).toBe("annual");
    expect(confirmed.transaction.status).toBe("paid");

    // 4. Schedule cancellation at period end
    const cancelRes = await postCancel(
      new NextRequest("http://localhost:3000/api/billing/cancel", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ cancelAtPeriodEnd: true }),
      }),
    );
    expect(cancelRes.status).toBe(200);
    const canceled = await cancelRes.json();
    expect(canceled.subscription.cancelAtPeriodEnd).toBe(true);

    // 5. Downgrade blocked when websites exceed Free limit (1)
    await mockStore.createWebsite(
      orgId,
      {
        domain: "second.example.com",
        allowedOrigins: ["https://second.example.com"],
        settings: (await mockStore.getWebsite(orgId, websiteId))!.settings,
      },
      3,
    );
    const blockedDowngrade = await postCheckout(
      new NextRequest("http://localhost:3000/api/billing/checkout", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ planId: "free", billingCycle: "monthly" }),
      }),
    );
    expect(blockedDowngrade.status).toBe(409);

    // 6. Remove second website and downgrade cleanly to Free
    const sites = await mockStore.listWebsites(orgId);
    await mockStore.deleteWebsite(orgId, sites[1]!.id);
    const freeRes = await postCheckout(
      new NextRequest("http://localhost:3000/api/billing/checkout", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ planId: "free", billingCycle: "monthly" }),
      }),
    );
    expect(freeRes.status).toBe(200);
    const freeData = await freeRes.json();
    expect(freeData.organization.planId).toBe("free");
  });

  it("blocks non-admin roles from billing mutations", async () => {
    mockSession = { ...mockSession!, role: "agent" };
    const res = await postCheckout(
      new NextRequest("http://localhost:3000/api/billing/checkout", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ planId: "starter", billingCycle: "monthly" }),
      }),
    );
    expect(res.status).toBe(403);
  });

  it("enforces Free plan URL limit and website crawling entitlement", async () => {
    // Crawling blocked on Free
    const crawlRes = await postKnowledgeCrawl(
      new NextRequest("http://localhost:3000/api/knowledge/crawl", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ websiteId, rootUrl: "https://testshop.example.com", maxPages: 5 }),
      }),
    );
    expect(crawlRes.status).toBe(403);
    const crawlBody = await crawlRes.json();
    expect(crawlBody.code).toBe("PLAN_UPGRADE_REQUIRED");
    expect(crawlBody.requiredPlan).toBe("starter");

    // 1st URL allowed on Free, 2nd URL blocked
    await mockStore.createDocument(orgId, {
      websiteId,
      title: "https://testshop.example.com/pricing",
      sourceType: "url",
      sourceUri: "https://testshop.example.com/pricing",
      rawText: null,
    });
    const secondUrlRes = await postKnowledge(
      new NextRequest("http://localhost:3000/api/knowledge", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          sourceType: "url",
          websiteId,
          url: "https://testshop.example.com/shipping",
        }),
      }),
    );
    expect(secondUrlRes.status).toBe(403);
    const secondUrlBody = await secondUrlRes.json();
    expect(secondUrlBody.code).toBe("PLAN_LIMIT_EXCEEDED");
    expect(secondUrlBody.requiredPlan).toBe("starter");
  });

  it("enforces team seat limits and unlocks Business API access and advanced controls", async () => {
    // 1. Free plan has 1 seat (owner already takes 1/1), so inviting fails with 403
    const freeInvite = await postTeam(
      new NextRequest("http://localhost:3000/api/team", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ email: "agent1@testshop.example.com", role: "agent" }),
      }),
    );
    expect(freeInvite.status).toBe(403);

    // 2. API keys & advanced controls are blocked before Business
    const blockedKey = await postApiKey(
      new NextRequest("http://localhost:3000/api/api-keys", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ name: "CRM Key", scopes: ["usage:read"] }),
      }),
    );
    expect(blockedKey.status).toBe(403);

    const blockedControls = await putOrgControls(
      new NextRequest("http://localhost:3000/api/organization/controls", {
        method: "PUT",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          dataRetentionDays: 180,
          strictOriginCheck: true,
          customRateLimitPerMin: 120,
          handoverWebhookUrl: "https://hooks.example.com/handover",
        }),
      }),
    );
    expect(blockedControls.status).toBe(403);

    // 3. Upgrade to Starter (2 seats): 1 invite succeeds, 2nd invite hits 2/2 limit
    await mockStore.updateOrganizationPlan(orgId, "starter");
    const invite1 = await postTeam(
      new NextRequest("http://localhost:3000/api/team", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ email: "agent1@testshop.example.com", role: "agent" }),
      }),
    );
    expect(invite1.status).toBe(201);
    const invite1Body = await invite1.json();

    const invite2Blocked = await postTeam(
      new NextRequest("http://localhost:3000/api/team", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ email: "agent2@testshop.example.com", role: "agent" }),
      }),
    );
    expect(invite2Blocked.status).toBe(403);

    // Revoking invite frees seat
    const revokeInvite = await deleteTeam(
      new NextRequest(`http://localhost:3000/api/team?invitationId=${invite1Body.invitation.id}`, {
        method: "DELETE",
      }),
    );
    expect(revokeInvite.status).toBe(200);

    // 4. Upgrade to Business: API keys + /api/v1/workspace + Advanced Controls all work
    await mockStore.updateOrganizationPlan(orgId, "business");
    const keyRes = await postApiKey(
      new NextRequest("http://localhost:3000/api/api-keys", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ name: "Production CRM", scopes: ["usage:read"] }),
      }),
    );
    expect(keyRes.status).toBe(201);
    const keyData = await keyRes.json();
    expect(keyData.secret).toMatch(/^wa_sk_/);

    const v1Res = await getPublicWorkspace(
      new NextRequest("http://localhost:3000/api/v1/workspace", {
        headers: { authorization: `Bearer ${keyData.secret}` },
      }),
    );
    expect(v1Res.status).toBe(200);
    const v1Data = await v1Res.json();
    expect(v1Data.organization.planId).toBe("business");
    expect(v1Data.usage.websitesLimit).toBe(10);

    // Revoke key -> Bearer auth returns 401
    const revokeKeyRes = await deleteApiKey(
      new NextRequest(`http://localhost:3000/api/api-keys?id=${keyData.key.id}`, { method: "DELETE" }),
    );
    expect(revokeKeyRes.status).toBe(200);
    const v1AfterRevoke = await getPublicWorkspace(
      new NextRequest("http://localhost:3000/api/v1/workspace", {
        headers: { authorization: `Bearer ${keyData.secret}` },
      }),
    );
    expect(v1AfterRevoke.status).toBe(401);

    // Advanced controls persist on Business
    const controlsRes = await putOrgControls(
      new NextRequest("http://localhost:3000/api/organization/controls", {
        method: "PUT",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          dataRetentionDays: 180,
          strictOriginCheck: true,
          customRateLimitPerMin: 120,
          handoverWebhookUrl: "https://hooks.example.com/handover",
        }),
      }),
    );
    expect(controlsRes.status).toBe(200);
    const controlsData = await controlsRes.json();
    expect(controlsData.controls.dataRetentionDays).toBe(180);
    expect(controlsData.controls.customRateLimitPerMin).toBe(120);
    expect(controlsData.controls.handoverWebhookUrl).toBe("https://hooks.example.com/handover");
  });
});
