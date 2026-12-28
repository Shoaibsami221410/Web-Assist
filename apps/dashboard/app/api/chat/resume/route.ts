import { NextRequest, NextResponse } from "next/server";
import { createStore } from "@webassist/database";
import { configFromEnv, verifySession } from "@webassist/core";
import { resumeConversationSchema } from "@webassist/validation";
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

  const parsed = resumeConversationSchema.safeParse(body.data);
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
  if (!await takeRateLimit(`resume:${session.vid}:${parsed.data.conversationId}`, 30)) {
    return NextResponse.json({ error: "Too many requests" }, { status: 429, headers: corsHeaders });
  }

  const conversation = await store.getConversation(website.organizationId, parsed.data.conversationId);
  if (!conversation || conversation.websiteId !== website.id || conversation.visitorId !== session.vid) {
    return NextResponse.json({ error: "Conversation not found" }, { status: 404, headers: corsHeaders });
  }
  const messages = await store.listMessages(website.organizationId, conversation.id, 200);
  return NextResponse.json({
    conversation: {
      id: conversation.id,
      status: conversation.status,
      language: conversation.language,
    },
    messages: messages.map(message => ({
      id: message.id,
      role: message.role,
      content: message.content,
      sources: message.sources,
      status: message.status,
      createdAt: message.createdAt,
    })),
  }, { headers: { ...corsHeaders, "cache-control": "no-store" } });
}
