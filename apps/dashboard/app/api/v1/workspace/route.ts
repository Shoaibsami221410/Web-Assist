import { createHash } from "node:crypto";
import { NextRequest, NextResponse } from "next/server";
import { createStore } from "@webassist/database";
import { getPlan, hasPlanFeature, startOfBillingPeriod } from "@webassist/core";

export async function GET(request: NextRequest) {
  const authHeader = request.headers.get("authorization") ?? "";
  const match = /^Bearer\s+(wa_sk_[a-f0-9]+)$/i.exec(authHeader.trim());
  if (!match) {
    return NextResponse.json(
      { error: "Missing or invalid Bearer API key. Pass Authorization: Bearer wa_sk_..." },
      { status: 401 },
    );
  }

  const keyHash = createHash("sha256").update(match[1]!).digest("hex");
  const store = createStore();
  const auth = await store.authenticateApiKey(keyHash);
  if (!auth) {
    return NextResponse.json({ error: "Invalid or revoked API key." }, { status: 401 });
  }

  const organization = await store.getOrganization(auth.organizationId);
  if (!organization || organization.status !== "active") {
    return NextResponse.json({ error: "Organization is not active." }, { status: 403 });
  }
  if (!hasPlanFeature(organization.planId, "apiAccess")) {
    return NextResponse.json(
      { error: "API access requires an active Business plan.", code: "PLAN_UPGRADE_REQUIRED", requiredPlan: "business" },
      { status: 403 },
    );
  }

  const plan = getPlan(organization.planId);
  const scopeSet = new Set(auth.scopes);
  const payload: Record<string, unknown> = {
    organization: { id: organization.id, name: organization.name, planId: organization.planId },
    scopes: auth.scopes,
  };

  if (scopeSet.has("usage:read")) {
    const [aiMessagesUsed, websites] = await Promise.all([
      store.countBillableMessages(organization.id, startOfBillingPeriod()),
      store.listWebsites(organization.id),
    ]);
    payload.usage = {
      aiMessagesUsed,
      aiMessagesLimit: plan.aiMessagesPerMonth,
      websitesUsed: websites.length,
      websitesLimit: plan.websites,
    };
  }

  if (scopeSet.has("conversations:read")) {
    payload.conversations = await store.listConversations(organization.id, { limit: 25 });
  }

  if (scopeSet.has("knowledge:read")) {
    payload.documents = await store.listDocuments(organization.id);
  }

  return NextResponse.json(payload, { headers: { "cache-control": "no-store" } });
}
