import { NextRequest, NextResponse } from "next/server";
import { createStore } from "@webassist/database";
import { hasPlanFeature } from "@webassist/core";
import { organizationControlsSchema } from "@webassist/validation";
import { getDashboardSession } from "../../../../lib/session";
import { takeRateLimit } from "../../../../lib/rate-limit";
import { parseJsonBody } from "../../../../lib/http";

export async function GET() {
  const session = await getDashboardSession();
  if (!session) return NextResponse.json({ error: "Authentication required" }, { status: 401 });

  const store = createStore();
  const [organization, controls] = await Promise.all([
    store.getOrganization(session.organizationId),
    store.getOrganizationControls(session.organizationId),
  ]);

  return NextResponse.json(
    {
      enabled: hasPlanFeature(organization?.planId, "advancedControls"),
      requiredPlan: "business",
      controls,
    },
    { headers: { "cache-control": "no-store" } },
  );
}

export async function PUT(request: NextRequest) {
  const session = await getDashboardSession();
  if (!session) return NextResponse.json({ error: "Authentication required" }, { status: 401 });
  if (session.role !== "owner" && session.role !== "admin") {
    return NextResponse.json({ error: "Only owners or admins can update advanced controls." }, { status: 403 });
  }
  if (!(await takeRateLimit(`controls:put:${session.userId}`, 15))) {
    return NextResponse.json({ error: "Too many requests" }, { status: 429 });
  }

  const store = createStore();
  const organization = await store.getOrganization(session.organizationId);
  if (!hasPlanFeature(organization?.planId, "advancedControls")) {
    return NextResponse.json(
      {
        error: "Advanced workspace controls are available on the Business plan.",
        code: "PLAN_UPGRADE_REQUIRED",
        requiredPlan: "business",
      },
      { status: 403 },
    );
  }

  const body = await parseJsonBody(request);
  if (!body.ok) return NextResponse.json({ error: "Invalid JSON body" }, { status: 400 });

  const parsed = organizationControlsSchema.safeParse(body.data);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message ?? "Invalid advanced control values." },
      { status: 400 },
    );
  }

  const controls = await store.upsertOrganizationControls(session.organizationId, {
    dataRetentionDays: parsed.data.dataRetentionDays,
    strictOriginCheck: parsed.data.strictOriginCheck,
    customRateLimitPerMin: parsed.data.customRateLimitPerMin,
    handoverWebhookUrl: parsed.data.handoverWebhookUrl ?? null,
  });

  await store.audit({
    organizationId: session.organizationId,
    actorId: session.userId,
    action: "organization.controls_updated",
    resource: session.organizationId,
    metadata: {
      dataRetentionDays: controls.dataRetentionDays,
      strictOriginCheck: controls.strictOriginCheck,
      customRateLimitPerMin: controls.customRateLimitPerMin,
      hasHandoverWebhook: Boolean(controls.handoverWebhookUrl),
    },
  });

  return NextResponse.json({ controls });
}
