import { NextRequest, NextResponse } from "next/server";
import { createStore } from "@webassist/database";
import { csvToMarkdown, hasPlanFeature } from "@webassist/core";
import { enqueueKnowledgeDocument } from "../../../../lib/knowledge-queue";
import { getDashboardSession } from "../../../../lib/session";
import { takeRateLimit } from "../../../../lib/rate-limit";

const MAX_BYTES = 2 * 1024 * 1024; // 2 MB
const ALLOWED_EXT = /\.(txt|md|markdown|csv|json)$/i;

export async function POST(request: NextRequest) {
  const session = await getDashboardSession();
  if (!session) return NextResponse.json({ error: "Authentication required" }, { status: 401 });
  if (session.role !== "owner" && session.role !== "admin" && session.role !== "agent") {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }
  if (!(await takeRateLimit(`knowledge:upload:${session.userId}`, 15))) {
    return NextResponse.json({ error: "Too many uploads. Wait a moment and try again." }, { status: 429 });
  }

  let formData: FormData;
  try {
    formData = await request.formData();
  } catch {
    return NextResponse.json({ error: "Upload a valid file using multipart form data." }, { status: 400 });
  }

  const websiteId = String(formData.get("websiteId") ?? "");
  const file = formData.get("file");
  if (!websiteId || !(file instanceof File)) {
    return NextResponse.json({ error: "Select a website and choose a file to upload." }, { status: 400 });
  }
  if (file.size === 0) {
    return NextResponse.json({ error: "The selected file is empty." }, { status: 400 });
  }
  if (file.size > MAX_BYTES) {
    return NextResponse.json({ error: "Upload failed. The file is over 2 MB." }, { status: 400 });
  }
  if (!ALLOWED_EXT.test(file.name)) {
    return NextResponse.json(
      { error: "Supported file formats are CSV, Markdown (.md), TXT, and JSON." },
      { status: 400 },
    );
  }

  const store = createStore();
  const [organization, website] = await Promise.all([
    store.getOrganization(session.organizationId),
    store.getWebsite(session.organizationId, websiteId),
  ]);
  if (!hasPlanFeature(organization?.planId, "fileUpload")) {
    return NextResponse.json(
      {
        error: "File and document uploads are available on the Starter plan and above.",
        code: "PLAN_UPGRADE_REQUIRED",
        requiredPlan: "starter",
      },
      { status: 403 },
    );
  }
  if (!website) {
    return NextResponse.json({ error: "Website not found" }, { status: 404 });
  }

  const raw = await file.text();
  const title = file.name.replace(ALLOWED_EXT, "").replace(/[-_]+/g, " ").trim() || file.name;
  let normalizedContent = raw.trim();

  if (/\.csv$/i.test(file.name)) {
    normalizedContent = csvToMarkdown(raw, title);
  } else if (/\.json$/i.test(file.name)) {
    try {
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed)) {
        const blocks = parsed.map((entry, idx) => {
          if (typeof entry === "object" && entry !== null) {
            const entries = Object.entries(entry as Record<string, unknown>);
            const heading = String(
              (entry as Record<string, unknown>).question ??
                (entry as Record<string, unknown>).title ??
                (entry as Record<string, unknown>).name ??
                `Entry ${idx + 1}`,
            );
            const lines = entries.map(([k, v]) => `- ${k}: ${typeof v === "string" ? v : JSON.stringify(v)}`);
            return `## ${heading}\n${lines.join("\n")}`;
          }
          return `- ${String(entry)}`;
        });
        normalizedContent = `# ${title}\n\n${blocks.join("\n\n")}`;
      } else {
        normalizedContent = `# ${title}\n\n${JSON.stringify(parsed, null, 2)}`;
      }
    } catch {
      return NextResponse.json({ error: "The uploaded JSON file is not valid JSON." }, { status: 400 });
    }
  }

  if (!normalizedContent) {
    return NextResponse.json({ error: "No readable text was found inside the uploaded file." }, { status: 400 });
  }

  const document = await store.createDocument(session.organizationId, {
    websiteId: website.id,
    title: `${title} (${file.name.split(".").pop()?.toUpperCase()})`,
    sourceType: "txt",
    sourceUri: null,
    rawText: normalizedContent.slice(0, 200_000),
  });

  await store.audit({
    organizationId: session.organizationId,
    actorId: session.userId,
    action: "knowledge.uploaded",
    resource: document.id,
    metadata: { fileName: file.name, bytes: file.size },
  });

  const jobId = await enqueueKnowledgeDocument(store, session.organizationId, document.id);
  return NextResponse.json({ document, jobId }, { status: 202 });
}
