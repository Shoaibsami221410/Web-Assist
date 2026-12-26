import { NextRequest, NextResponse } from "next/server";
import { createStore } from "@webassist/database";
import type { ConversationStatus } from "@webassist/types";
import { getDashboardSession } from "../../../lib/session";
import { takeRateLimit } from "../../../lib/rate-limit";

const statuses: ConversationStatus[] = ["ai", "waiting_human", "human", "closed"];

export async function GET(request: NextRequest) {
  const session = await getDashboardSession();
  if (!session) return NextResponse.json({ error: "Authentication required" }, { status: 401 });
  if (!await takeRateLimit(`conversations:${session.userId}`, 60)) {
    return NextResponse.json({ error: "Too many requests" }, { status: 429 });
  }

  const statusParam = request.nextUrl.searchParams.get("status");
  const status = statusParam && statusParam !== "all" ? statuses.find(value => value === statusParam) : undefined;
  if (statusParam && statusParam !== "all" && !status) {
    return NextResponse.json({ error: "Invalid status filter" }, { status: 400 });
  }
  const limitParam = request.nextUrl.searchParams.get("limit");
  const limit = limitParam === null ? 100 : Number(limitParam);
  if (!Number.isInteger(limit) || limit < 1 || limit > 100) {
    return NextResponse.json({ error: "Limit must be between 1 and 100" }, { status: 400 });
  }

  const conversations = await createStore().listConversations(session.organizationId, {
    status,
    limit,
  });
  return NextResponse.json({
    conversations: conversations.map(({ id, websiteId, status, language, createdAt, lastMessageAt, messageCount, preview }) => ({
      id, websiteId, status, language, createdAt, lastMessageAt, messageCount, preview,
    })),
  }, { headers: { "cache-control": "no-store" } });
}
