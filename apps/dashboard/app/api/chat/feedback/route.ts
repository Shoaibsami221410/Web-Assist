import { NextRequest, NextResponse } from "next/server";
import { createStore } from "@webassist/database";
import { configFromEnv, verifySession } from "@webassist/core";
import { feedbackSchema } from "@webassist/validation";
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

  const parsed = feedbackSchema.safeParse(body.data);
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
  if (!(await takeRateLimit(`feedback:${session.vid}:${parsed.data.messageId}`, 30))) {
    return NextResponse.json({ error: "Too many requests" }, { status: 429, headers: corsHeaders });
  }

  const message = await store.getMessage(website.organizationId, parsed.data.messageId);
  if (!message) return NextResponse.json({ error: "Message not found" }, { status: 404, headers: corsHeaders });
  const conversation = await store.getConversation(website.organizationId, message.conversationId);
  if (
    !conversation ||
    conversation.websiteId !== website.id ||
    conversation.visitorId !== session.vid ||
    message.role !== "assistant"
  ) {
    return NextResponse.json({ error: "Assistant message not found" }, { status: 404, headers: corsHeaders });
  }

  const visitorQuestion = parsed.data.rating === "down"
    ? (await store.listMessages(website.organizationId, conversation.id, 200))
      .filter(item => item.role === "visitor" && item.createdAt <= message.createdAt)
      .at(-1)
    : undefined;
  if (parsed.data.rating === "down" && !visitorQuestion) {
    return NextResponse.json(
      { error: "Could not find the visitor question for this reply" },
      { status: 409, headers: corsHeaders },
    );
  }
  await store.setMessageFeedback(website.organizationId, parsed.data.messageId, parsed.data.rating);
  if (parsed.data.rating === "down" && visitorQuestion) {
    await store.recordUnanswered({
      organizationId: website.organizationId,
      websiteId: website.id,
      conversationId: message.conversationId,
      question: visitorQuestion.content,
      reason: "user_dislike",
    });
  }
  return NextResponse.json({ ok: true }, { headers: corsHeaders });
}
