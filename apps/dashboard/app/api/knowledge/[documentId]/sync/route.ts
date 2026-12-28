import { NextRequest, NextResponse } from "next/server";
import { createStore } from "@webassist/database";
import { enqueueKnowledgeDocument } from "../../../../../lib/knowledge-queue";
import { getDashboardSession } from "../../../../../lib/session";
import { takeRateLimit } from "../../../../../lib/rate-limit";
import { isUuid } from "../../../../../lib/http";

export async function POST(
  _request: NextRequest,
  context: { params: Promise<{ documentId: string }> },
) {
  const session = await getDashboardSession();
  if (!session) return NextResponse.json({ error: "Authentication required" }, { status: 401 });
  if (session.role !== "owner" && session.role !== "admin" && session.role !== "agent") {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }
  if (!(await takeRateLimit(`knowledge:sync:${session.userId}`, 20))) {
    return NextResponse.json({ error: "Too many sync requests" }, { status: 429 });
  }

  const { documentId } = await context.params;
  if (!isUuid(documentId)) {
    return NextResponse.json({ error: "Invalid document id" }, { status: 400 });
  }
  const store = createStore();
  // Recover any crashed/stuck processing jobs before attempting a manual re-sync.
  await store.recoverStaleKnowledgeJobs(15);
  const existing = await store.getDocument(session.organizationId, documentId);
  if (!existing) {
    return NextResponse.json({ error: "Source not found" }, { status: 404 });
  }

  await store.setDocumentStatus(session.organizationId, documentId, "queued", null);
  const jobId = await enqueueKnowledgeDocument(store, session.organizationId, documentId);
  const updated = await store.getDocument(session.organizationId, documentId);

  await store.audit({
    organizationId: session.organizationId,
    actorId: session.userId,
    action: "knowledge.resynced",
    resource: documentId,
  });

  return NextResponse.json({ document: updated, jobId }, { status: 202 });
}
