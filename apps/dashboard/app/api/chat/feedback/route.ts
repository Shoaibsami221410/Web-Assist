import { NextRequest, NextResponse } from "next/server";
import { createStore } from "@webassist/database";
import { configFromEnv, verifySession } from "@webassist/core";
import { feedbackSchema } from "@webassist/validation";
import { takeRateLimit } from "../../../../lib/rate-limit";

export async function POST(request: NextRequest) {
  const parsed = feedbackSchema.safeParse(await request.json());
  if (!parsed.success) return NextResponse.json({ error: "Invalid request" }, { status: 400 });

  const store = createStore();
  const website = await store.getWebsiteByPublicKey(parsed.data.websiteKey);
  if (!website) return NextResponse.json({ error: "Unknown website" }, { status: 404 });
  const session = verifySession(parsed.data.sessionToken, configFromEnv().sessionSecret);
  if (!session || session.wid !== website.id) return NextResponse.json({ error: "Invalid session" }, { status: 401 });
  if (!await takeRateLimit(`feedback:${session.vid}:${parsed.data.messageId}`, 30)) {
    return NextResponse.json({ error: "Too many requests" }, { status: 429 });
  }

  const message = await store.getMessage(website.organizationId, parsed.data.messageId);
  if (!message) return NextResponse.json({ error: "Message not found" }, { status: 404 });
  const conversation = await store.getConversation(website.organizationId, message.conversationId);
  if (!conversation || conversation.websiteId !== website.id || message.role !== "assistant") {
    return NextResponse.json({ error: "Assistant message not found" }, { status: 404 });
  }
  const visitorQuestion = parsed.data.rating === "down"
    ? (await store.listMessages(website.organizationId, conversation.id, 200))
      .filter(item => item.role === "visitor" && item.createdAt <= message.createdAt)
      .at(-1)
    : undefined;
  if (parsed.data.rating === "down" && !visitorQuestion) {
    return NextResponse.json({ error: "Could not find the visitor question for this reply" }, { status: 409 });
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
  return NextResponse.json({ ok: true });
}
