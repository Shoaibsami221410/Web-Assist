import { NextRequest, NextResponse } from "next/server";
import { createStore } from "@webassist/database";
import { addKnowledgeSchema } from "@webassist/validation";
import { enqueueKnowledgeDocument } from "../../../lib/knowledge-queue";
import { getDashboardSession } from "../../../lib/session";
import { takeRateLimit } from "../../../lib/rate-limit";

export async function GET(request: NextRequest) {
  const session = await getDashboardSession();
  if (!session) return NextResponse.json({ error: "Authentication required" }, { status: 401 });
  if (!await takeRateLimit(`knowledge:get:${session.userId}`, 20)) {
    return NextResponse.json({ error: "Too many requests" }, { status: 429 });
  }
  const websiteId = request.nextUrl.searchParams.get("websiteId");
  const documents = await createStore().listDocuments(
    session.organizationId,
    websiteId && websiteId !== "all" ? websiteId : undefined,
  );
  return NextResponse.json({ documents }, { headers: { "cache-control": "no-store" } });
}

export async function POST(request: NextRequest) {
  const session = await getDashboardSession();
  if (!session) return NextResponse.json({ error: "Authentication required" }, { status: 401 });
  if (session.role !== "owner" && session.role !== "admin" && session.role !== "agent") {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }
  if (!await takeRateLimit(`knowledge:post:${session.userId}`, 20)) {
    return NextResponse.json({ error: "Too many requests" }, { status: 429 });
  }

  const parsed = addKnowledgeSchema.safeParse(await request.json());
  if (!parsed.success) {
    return NextResponse.json({ error: "Invalid request", issues: parsed.error.flatten() }, { status: 400 });
  }

  const store = createStore();
  try {
    const input = parsed.data;
    const document = await store.createDocument(session.organizationId, {
      websiteId: input.websiteId,
      title: input.sourceType === "faq" ? input.question : input.sourceType === "txt" ? input.title : input.url,
      sourceType: input.sourceType,
      sourceUri: input.sourceType === "url" ? input.url : null,
      rawText: input.sourceType === "faq" ? `# ${input.question}\n\n${input.answer}` : input.sourceType === "txt" ? input.text : null,
    });

    await store.audit({
      organizationId: session.organizationId,
      actorId: session.userId,
      action: "knowledge.queued",
      resource: document.id,
      metadata: { sourceType: document.sourceType },
    });

    const jobId = await enqueueKnowledgeDocument(store, session.organizationId, document.id);
    return NextResponse.json({ document, jobId }, { status: 202 });
  } catch (error) {
    return NextResponse.json(
      { error: error instanceof Error ? error.message : "Could not add knowledge" },
      { status: 409 },
    );
  }
}
