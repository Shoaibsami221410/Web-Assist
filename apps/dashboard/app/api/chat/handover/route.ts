import { NextRequest, NextResponse } from "next/server";
import { createStore } from "@webassist/database";
import { configFromEnv, hasPlanFeature, verifySession } from "@webassist/core";
import { handoverSchema } from "@webassist/validation";
import { getWidgetOriginAccess, isWidgetOriginAllowed, widgetCorsHeaders } from "../../../../lib/widget-cors";
import { takeRateLimit } from "../../../../lib/rate-limit";
import { parseJsonBody } from "../../../../lib/http";

export async function OPTIONS(request: NextRequest) {
  const access = await getWidgetOriginAccess(
    request.nextUrl.searchParams.get("key"),
    request.headers.get("origin"),
  );
  if (!access) return NextResponse.json({ error: "Origin is not allowed" }, { status: 403 });
  return new NextResponse(null, { status: 204, headers: access.headers });
}

export async function POST(request: NextRequest) {
  const body = await parseJsonBody(request);
  if (!body.ok) return NextResponse.json({ error: "Invalid JSON body" }, { status: 400 });

  const parsed = handoverSchema.safeParse(body.data);
  if (!parsed.success) return NextResponse.json({ error: "Invalid request" }, { status: 400 });

  const store = createStore();
  const website = await store.getWebsiteByPublicKey(parsed.data.websiteKey);
  if (!website) return NextResponse.json({ error: "Unknown website" }, { status: 404 });
  const origin = request.headers.get("origin");
  if (!isWidgetOriginAllowed(website, origin)) {
    return NextResponse.json({ error: "Origin is not allowed" }, { status: 403 });
  }
  const corsHeaders = widgetCorsHeaders(origin);
  const session = verifySession(parsed.data.sessionToken, configFromEnv().sessionSecret);
  if (!session || session.wid !== website.id || session.oid !== website.organizationId) {
    return NextResponse.json({ error: "Invalid session" }, { status: 401, headers: corsHeaders });
  }
  if (!await takeRateLimit(`handover:${session.vid}:${parsed.data.conversationId}`, 10)) {
    return NextResponse.json({ error: "Too many requests" }, { status: 429, headers: corsHeaders });
  }

  const [organization, conversation] = await Promise.all([
    store.getOrganization(website.organizationId),
    store.getConversation(website.organizationId, parsed.data.conversationId),
  ]);
  if (!hasPlanFeature(organization?.planId, "humanHandover")) {
    return NextResponse.json(
      { error: "Human handover is available on the Growth plan and above.", code: "PLAN_UPGRADE_REQUIRED", requiredPlan: "growth" },
      { status: 403, headers: corsHeaders },
    );
  }
  if (!conversation || conversation.websiteId !== website.id || conversation.visitorId !== session.vid) {
    return NextResponse.json({ error: "Conversation not found" }, { status: 404, headers: corsHeaders });
  }
  await store.setConversationStatus(website.organizationId, parsed.data.conversationId, "waiting_human");
  await store.audit({
    organizationId: website.organizationId,
    actorId: null,
    action: "conversation.handover_requested",
    resource: parsed.data.conversationId,
    metadata: { visitorId: session.vid, hasContact: Boolean(parsed.data.contact) },
  });
  return NextResponse.json({ ok: true, status: "waiting_human" }, { headers: corsHeaders });
}
