import { NextRequest, NextResponse } from "next/server";
import { createStore, PlanLimitError } from "@webassist/database";
import {
  hasPlanFeature,
  parseAndValidateUploadedFile,
  uploadLimitsFromEnv,
  UploadValidationError,
} from "@webassist/core";
import { formatFileSize, type UploadErrorCode } from "@webassist/validation";
import { enqueueKnowledgeDocument } from "../../../../lib/knowledge-queue";
import { getDashboardSession } from "../../../../lib/session";
import { takeRateLimit } from "../../../../lib/rate-limit";
import { isUuid } from "../../../../lib/http";

function uploadErrorResponse(code: UploadErrorCode, error: string, status: number) {
  return NextResponse.json({ error, code }, { status });
}

/**
 * Reads multipart form data while enforcing a hard streaming byte ceiling on `request.body`
 * so oversized or chunked uploads abort immediately before buffering excessive memory.
 */
async function readBoundedFormData(request: NextRequest, maxBytes: number): Promise<FormData> {
  const contentType = request.headers.get("content-type") ?? "";
  if (!contentType.toLowerCase().includes("multipart/form-data")) {
    throw new UploadValidationError(
      "INVALID_FILE_CONTENT",
      "Upload a valid file using multipart form data.",
      400,
    );
  }

  const contentLengthHeader = request.headers.get("content-length");
  if (contentLengthHeader) {
    const declaredLength = Number(contentLengthHeader);
    if (Number.isFinite(declaredLength) && declaredLength > maxBytes) {
      throw new UploadValidationError(
        "FILE_TOO_LARGE",
        `Upload request (${formatFileSize(declaredLength)}) exceeds the maximum request limit of ${formatFileSize(maxBytes)}.`,
        413,
      );
    }
  }

  if (!request.body) {
    throw new UploadValidationError("EMPTY_FILE", "No file data was sent in the request.", 400);
  }

  const reader = request.body.getReader();
  const chunks: Uint8Array[] = [];
  let totalBytes = 0;

  try {
    for (;;) {
      const { done, value } = await reader.read();
      if (done) break;
      if (!value) continue;
      totalBytes += value.byteLength;
      if (totalBytes > maxBytes) {
        await reader.cancel().catch(() => {});
        throw new UploadValidationError(
          "FILE_TOO_LARGE",
          `Upload payload exceeds the maximum request size of ${formatFileSize(maxBytes)}.`,
          413,
        );
      }
      chunks.push(value);
    }
  } finally {
    reader.releaseLock();
  }

  if (totalBytes === 0) {
    throw new UploadValidationError("EMPTY_FILE", "No file data was sent in the request.", 400);
  }

  const merged = new Uint8Array(totalBytes);
  let offset = 0;
  for (const chunk of chunks) {
    merged.set(chunk, offset);
    offset += chunk.byteLength;
  }

  try {
    return await new Response(merged, {
      headers: { "content-type": contentType },
    }).formData();
  } catch {
    throw new UploadValidationError(
      "INVALID_FILE_CONTENT",
      "Malformed multipart upload body.",
      400,
    );
  }
}

export async function POST(request: NextRequest) {
  const session = await getDashboardSession();
  if (!session) {
    return NextResponse.json({ error: "Authentication required", code: "UNAUTHORIZED" }, { status: 401 });
  }
  if (session.role !== "owner" && session.role !== "admin" && session.role !== "agent") {
    return NextResponse.json({ error: "Forbidden", code: "FORBIDDEN" }, { status: 403 });
  }

  const limits = uploadLimitsFromEnv();

  if (!(await takeRateLimit(`knowledge:upload:${session.userId}`, limits.ratePerMinute))) {
    return uploadErrorResponse(
      "UPLOAD_LIMIT_EXCEEDED",
      "Too many uploads in a short period. Wait a minute and try again.",
      429,
    );
  }

  let formData: FormData;
  try {
    formData = await readBoundedFormData(request, limits.maxRequestBytes);
  } catch (error) {
    if (error instanceof UploadValidationError) {
      return uploadErrorResponse(error.code, error.message, error.httpStatus);
    }
    return uploadErrorResponse("INVALID_FILE_CONTENT", "Upload a valid file using multipart form data.", 400);
  }

  const websiteId = String(formData.get("websiteId") ?? "").trim();
  const file = formData.get("file");
  if (!websiteId || !isUuid(websiteId)) {
    return NextResponse.json({ error: "Select a valid website before uploading.", code: "INVALID_REQUEST" }, { status: 400 });
  }
  if (!(file instanceof File)) {
    return uploadErrorResponse("EMPTY_FILE", "Choose a supported file to upload.", 400);
  }

  if (file.size === 0) {
    return uploadErrorResponse("EMPTY_FILE", "The selected file is empty. Choose a file with readable content.", 400);
  }
  if (file.size > limits.maxRequestBytes) {
    return uploadErrorResponse(
      "FILE_TOO_LARGE",
      `File size (${formatFileSize(file.size)}) exceeds the maximum upload limit.`,
      413,
    );
  }

  const store = createStore();
  const [organization, website] = await Promise.all([
    store.getOrganization(session.organizationId),
    store.getWebsite(session.organizationId, websiteId),
  ]);

  if (!organization || organization.status !== "active") {
    return NextResponse.json({ error: "Organization is not active", code: "FORBIDDEN" }, { status: 403 });
  }
  if (!hasPlanFeature(organization.planId, "fileUpload")) {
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
    return NextResponse.json({ error: "Website not found", code: "NOT_FOUND" }, { status: 404 });
  }

  let parsedUpload;
  try {
    const bytes = new Uint8Array(await file.arrayBuffer());
    parsedUpload = await parseAndValidateUploadedFile(
      {
        fileName: file.name,
        mimeType: file.type,
        bytes,
      },
      limits,
    );
  } catch (error) {
    if (error instanceof UploadValidationError) {
      return uploadErrorResponse(error.code, error.message, error.httpStatus);
    }
    console.error("Unexpected file upload validation failure", {
      organizationId: session.organizationId,
      error: error instanceof Error ? error.message : "Unknown error",
    });
    return uploadErrorResponse("INVALID_FILE_CONTENT", "The uploaded file could not be safely processed.", 400);
  }

  const maxDocumentsForOrg = limits.maxDocumentsByPlan[organization.planId] ?? 100;
  let createdDocId: string | null = null;

  try {
    const document = await store.createDocument(
      session.organizationId,
      {
        websiteId: website.id,
        title: parsedUpload.title,
        sourceType: parsedUpload.sourceType,
        sourceUri: null,
        rawText: parsedUpload.markdown,
      },
      maxDocumentsForOrg,
    );
    createdDocId = document.id;

    const jobId = await enqueueKnowledgeDocument(store, session.organizationId, document.id);

    await store.audit({
      organizationId: session.organizationId,
      actorId: session.userId,
      action: "knowledge.uploaded",
      resource: document.id,
      metadata: {
        format: parsedUpload.formatId,
        bytes: parsedUpload.byteSize,
        extractedChars: parsedUpload.markdown.length,
      },
    });

    return NextResponse.json({ document, jobId }, { status: 202 });
  } catch (error) {
    if (error instanceof PlanLimitError) {
      return uploadErrorResponse(
        "UPLOAD_LIMIT_EXCEEDED",
        `Your workspace has reached its ${maxDocumentsForOrg} document limit. Remove unused sources or upgrade your plan.`,
        429,
      );
    }
    if (createdDocId) {
      await store.deleteDocument(session.organizationId, createdDocId).catch(() => {});
    }
    console.error("Failed to persist uploaded knowledge document", {
      organizationId: session.organizationId,
      error: error instanceof Error ? error.message : "Unknown error",
    });
    return NextResponse.json(
      { error: "Upload could not be queued for indexing. Please try again.", code: "UPLOAD_FAILED" },
      { status: 500 },
    );
  }
}
