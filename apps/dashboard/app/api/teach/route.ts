import { NextRequest, NextResponse } from "next/server";
import { createStore } from "@webassist/database";
import { teachAnswerSchema } from "@webassist/validation";
import { getDashboardSession } from "../../../lib/session";
import { enqueueKnowledgeDocument } from "../../../lib/knowledge-queue";
import { takeRateLimit } from "../../../lib/rate-limit";

export async function POST(request: NextRequest) {
  const session = await getDashboardSession();
  if (!session) return NextResponse.json({ error: "Authentication required" }, { status: 401 });
  if (session.role !== "owner" && session.role !== "admin" && session.role !== "agent") {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }
  if (!await takeRateLimit(`teach:${session.userId}`, 20)) {
    return NextResponse.json({ error: "Too many requests" }, { status: 429 });
  }
  const parsed = teachAnswerSchema.safeParse(await request.json());
  if (!parsed.success) {
    return NextResponse.json({ error: "Invalid request", issues: parsed.error.flatten() }, { status: 400 });
  }

  const store = createStore();
  const website = await store.getWebsite(session.organizationId, parsed.data.websiteId);
  if (!website) return NextResponse.json({ error: "Website not found" }, { status: 404 });
  const unansweredIds = parsed.data.unansweredIds ?? (parsed.data.unansweredId ? [parsed.data.unansweredId] : []);
  const unanswered = await store.listUnanswered(session.organizationId, { websiteId: website.id, limit: 1000 });
  const selected = unansweredIds.map(id => unanswered.find(item => item.id === id));
  if (selected.some(item => !item)) return NextResponse.json({ error: "Question not found" }, { status: 404 });
  const question = selected[0]!.question;

  try {
    const document = await store.createDocument(session.organizationId, {
      websiteId: website.id,
      title: question,
      sourceType: "faq",
      sourceUri: null,
      rawText: `# ${question}\n\n${parsed.data.answer}`,
    });
    const jobId = await enqueueKnowledgeDocument(store, session.organizationId, document.id);
    await store.resolveUnansweredMany(session.organizationId, unansweredIds);
    await store.audit({
      organizationId: session.organizationId,
      actorId: session.userId,
      action: "unanswered_question.taught",
      resource: unansweredIds[0],
      metadata: { documentId: document.id, unansweredCount: unansweredIds.length },
    });
    return NextResponse.json({ documentId: document.id, jobId }, { status: 201 });
  } catch (error) {
    return NextResponse.json(
      { error: error instanceof Error ? error.message : "Could not teach this answer" },
      { status: 409 },
    );
  }
}
