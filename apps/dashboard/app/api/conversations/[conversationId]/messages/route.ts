import { NextRequest, NextResponse } from "next/server";
import { createStore } from "@webassist/database";
import { agentReplySchema, fieldErrors } from "@webassist/validation";
import { getDashboardSession } from "../../../../../lib/session";
import { takeRateLimit } from "../../../../../lib/rate-limit";

type RouteContext = { params: Promise<{ conversationId: string }> };

export async function POST(request: NextRequest, { params }: RouteContext) {
  const session = await getDashboardSession();
  if (!session) return NextResponse.json({ error: "Authentication required" }, { status: 401 });
  if (!["owner", "admin", "agent"].includes(session.role)) {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }
  if (!await takeRateLimit(`conversation:reply:${session.userId}`, 30)) {
    return NextResponse.json({ error: "Too many requests" }, { status: 429 });
  }

  const parsed = agentReplySchema.safeParse(await request.json());
  if (!parsed.success) {
    return NextResponse.json({ error: "Invalid request", issues: fieldErrors(parsed.error) }, { status: 400 });
  }
  const { conversationId } = await params;
  const store = createStore();
  const conversation = await store.getConversation(session.organizationId, conversationId);
  if (!conversation) return NextResponse.json({ error: "Conversation not found" }, { status: 404 });
  if (conversation.status === "closed") {
    return NextResponse.json({ error: "Reopen this conversation before replying" }, { status: 409 });
  }

  const message = await store.addMessage(session.organizationId, {
    conversationId,
    role: "agent",
    content: parsed.data.content,
  });
  await store.setConversationStatus(session.organizationId, conversationId, "human");
  await store.audit({
    organizationId: session.organizationId,
    actorId: session.userId,
    action: "conversation.agent_replied",
    resource: conversationId,
    metadata: { messageId: message.id },
  });
  return NextResponse.json({ message, status: "human" }, { status: 201 });
}
