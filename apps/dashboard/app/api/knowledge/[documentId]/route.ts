import { NextRequest, NextResponse } from "next/server";
import { createStore } from "@webassist/database";
import { getDashboardSession } from "../../../../lib/session";
import { takeRateLimit } from "../../../../lib/rate-limit";
import { isUuid } from "../../../../lib/http";

export async function DELETE(
  _request: NextRequest,
  context: { params: Promise<{ documentId: string }> },
) {
  const session = await getDashboardSession();
  if (!session) return NextResponse.json({ error: "Authentication required" }, { status: 401 });
  if (session.role !== "owner" && session.role !== "admin" && session.role !== "agent") {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }
  if (!(await takeRateLimit(`knowledge:delete:${session.userId}`, 30))) {
    return NextResponse.json({ error: "Too many requests" }, { status: 429 });
  }

  const { documentId } = await context.params;
  if (!isUuid(documentId)) {
    return NextResponse.json({ error: "Invalid document id" }, { status: 400 });
  }
  const store = createStore();
  const deleted = await store.deleteDocument(session.organizationId, documentId);
  if (!deleted) {
    return NextResponse.json({ error: "Source not found" }, { status: 404 });
  }

  await store.audit({
    organizationId: session.organizationId,
    actorId: session.userId,
    action: "knowledge.deleted",
    resource: documentId,
  });

  return NextResponse.json({ deleted: true });
}
