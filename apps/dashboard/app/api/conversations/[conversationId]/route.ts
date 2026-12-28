import { NextRequest, NextResponse } from "next/server";
import { createStore } from "@webassist/database";
import { conversationStatusSchema, fieldErrors } from "@webassist/validation";
import { getDashboardSession } from "../../../../lib/session";
import { takeRateLimit } from "../../../../lib/rate-limit";
import { isUuid, parseJsonBody } from "../../../../lib/http";

type RouteContext = { params: Promise<{ conversationId: string }> };

export async function GET(_request: NextRequest, { params }: RouteContext) {
  const session = await getDashboardSession();
  if (!session) return NextResponse.json({ error: "Authentication required" }, { status: 401 });
  const { conversationId } = await params;
  if (!isUuid(conversationId)) {
    return NextResponse.json({ error: "Invalid conversation id" }, { status: 400 });
  }
  if (!await takeRateLimit(`conversation:get:${session.userId}`, 60)) {
    return NextResponse.json({ error: "Too many requests" }, { status: 429 });
  }

  const store = createStore();
  const conversation = await store.getConversation(session.organizationId, conversationId);
  if (!conversation) return NextResponse.json({ error: "Conversation not found" }, { status: 404 });
  const messages = await store.listMessages(session.organizationId, conversationId, 200);
  return NextResponse.json({
    conversation: {
      id: conversation.id,
      websiteId: conversation.websiteId,
      status: conversation.status,
      language: conversation.language,
      createdAt: conversation.createdAt,
      lastMessageAt: conversation.lastMessageAt,
    },
    messages,
  }, { headers: { "cache-control": "no-store" } });
}

export async function PATCH(request: NextRequest, { params }: RouteContext) {
  const session = await getDashboardSession();
  if (!session) return NextResponse.json({ error: "Authentication required" }, { status: 401 });
  if (!["owner", "admin", "agent"].includes(session.role)) {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }
  if (!await takeRateLimit(`conversation:status:${session.userId}`, 60)) {
    return NextResponse.json({ error: "Too many requests" }, { status: 429 });
  }

  const body = await parseJsonBody(request);
  if (!body.ok) {
    return NextResponse.json({ error: "Invalid JSON body" }, { status: 400 });
  }
  const parsed = conversationStatusSchema.safeParse(body.data);
  if (!parsed.success) {
    return NextResponse.json({ error: "Invalid request", issues: fieldErrors(parsed.error) }, { status: 400 });
  }
  const { conversationId } = await params;
  if (!isUuid(conversationId)) {
    return NextResponse.json({ error: "Invalid conversation id" }, { status: 400 });
  }
  const store = createStore();
  const conversation = await store.getConversation(session.organizationId, conversationId);
  if (!conversation) return NextResponse.json({ error: "Conversation not found" }, { status: 404 });
  await store.setConversationStatus(session.organizationId, conversationId, parsed.data.status);
  await store.audit({
    organizationId: session.organizationId,
    actorId: session.userId,
    action: "conversation.status_changed",
    resource: conversationId,
    metadata: { status: parsed.data.status },
  });
  return NextResponse.json({ ok: true, status: parsed.data.status });
}
