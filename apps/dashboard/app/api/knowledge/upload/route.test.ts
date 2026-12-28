import { deflateRawSync } from "node:zlib";
import { afterEach, describe, expect, it, vi } from "vitest";
import { NextRequest } from "next/server";
import { createStore, DEMO } from "@webassist/database";
import {
  formatFileSize,
  validateClientUploadFile,
  validateUploadMetadata,
} from "@webassist/validation";
import * as knowledgeQueue from "../../../../lib/knowledge-queue";
import { POST } from "./route";

function toArrayBufferBytes(buf: Buffer): Uint8Array<ArrayBuffer> {
  const ab = new ArrayBuffer(buf.byteLength);
  const out = new Uint8Array(ab);
  out.set(buf);
  return out;
}

/** Builds a genuine minimal single-page PDF 1.4 binary containing `bodyText`. */
function buildMinimalPdf(bodyText: string): Uint8Array<ArrayBuffer> {
  const escaped = bodyText.replace(/\\/g, "\\\\").replace(/\(/g, "\\(").replace(/\)/g, "\\)");
  const stream = `BT /F1 14 Tf 24 100 Td (${escaped}) Tj ET`;
  const objs = [
    "1 0 obj << /Type /Catalog /Pages 2 0 R >> endobj\n",
    "2 0 obj << /Type /Pages /Kids [3 0 R] /Count 1 >> endobj\n",
    "3 0 obj << /Type /Page /Parent 2 0 R /MediaBox [0 0 400 160] /Contents 4 0 R /Resources << /Font << /F1 5 0 R >> >> >> endobj\n",
    `4 0 obj << /Length ${Buffer.byteLength(stream, "latin1")} >> stream\n${stream}\nendstream endobj\n`,
    "5 0 obj << /Type /Font /Subtype /Type1 /BaseFont /Helvetica >> endobj\n",
  ];

  let pdf = "%PDF-1.4\n";
  const offsets: number[] = [0];
  for (const obj of objs) {
    offsets.push(Buffer.byteLength(pdf, "latin1"));
    pdf += obj;
  }
  const xrefOffset = Buffer.byteLength(pdf, "latin1");
  pdf += `xref\n0 ${objs.length + 1}\n0000000000 65535 f \n`;
  for (let i = 1; i < offsets.length; i++) {
    pdf += `${String(offsets[i]).padStart(10, "0")} 00000 n \n`;
  }
  pdf += `trailer << /Size ${objs.length + 1} /Root 1 0 R >>\nstartxref\n${xrefOffset}\n%%EOF`;
  return toArrayBufferBytes(Buffer.from(pdf, "latin1"));
}

/** Builds a genuine PKZIP / DOCX archive in-memory using deflate compression. */
function buildZipArchive(
  files: { name: string; content: string | Buffer; claimedUncompressedSize?: number }[],
): Uint8Array<ArrayBuffer> {
  const localParts: Buffer[] = [];
  const cdParts: Buffer[] = [];
  let offset = 0;

  for (const entry of files) {
    const raw = typeof entry.content === "string" ? Buffer.from(entry.content, "utf8") : entry.content;
    const compressed = deflateRawSync(raw);
    const nameBuf = Buffer.from(entry.name, "utf8");
    const uncompressedSize = entry.claimedUncompressedSize ?? raw.length;

    const local = Buffer.alloc(30);
    local.writeUInt32LE(0x04034b50, 0);
    local.writeUInt16LE(20, 4);
    local.writeUInt16LE(0, 6);
    local.writeUInt16LE(8, 8);
    local.writeUInt32LE(0, 14);
    local.writeUInt32LE(compressed.length, 18);
    local.writeUInt32LE(uncompressedSize, 22);
    local.writeUInt16LE(nameBuf.length, 26);
    local.writeUInt16LE(0, 28);

    localParts.push(local, nameBuf, compressed);

    const cd = Buffer.alloc(46);
    cd.writeUInt32LE(0x02014b50, 0);
    cd.writeUInt16LE(20, 4);
    cd.writeUInt16LE(20, 6);
    cd.writeUInt16LE(0, 8);
    cd.writeUInt16LE(8, 10);
    cd.writeUInt32LE(0, 16);
    cd.writeUInt32LE(compressed.length, 20);
    cd.writeUInt32LE(uncompressedSize, 24);
    cd.writeUInt16LE(nameBuf.length, 28);
    cd.writeUInt16LE(0, 30);
    cd.writeUInt16LE(0, 32);
    cd.writeUInt32LE(offset, 42);

    cdParts.push(cd, nameBuf);
    offset += local.length + nameBuf.length + compressed.length;
  }

  const cdBuffer = Buffer.concat(cdParts);
  const eocd = Buffer.alloc(22);
  eocd.writeUInt32LE(0x06054b50, 0);
  eocd.writeUInt16LE(files.length, 8);
  eocd.writeUInt16LE(files.length, 10);
  eocd.writeUInt32LE(cdBuffer.length, 12);
  eocd.writeUInt32LE(offset, 16);

  return toArrayBufferBytes(Buffer.concat([...localParts, cdBuffer, eocd]));
}

function buildValidDocx(heading: string, paragraph: string): Uint8Array<ArrayBuffer> {
  const contentTypes = `<?xml version="1.0" encoding="UTF-8"?>
<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">
  <Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/>
</Types>`;
  const docXml = `<?xml version="1.0" encoding="UTF-8"?>
<w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main">
  <w:body>
    <w:p><w:pPr><w:pStyle w:val="Heading1"/></w:pPr><w:r><w:t>${heading}</w:t></w:r></w:p>
    <w:p><w:r><w:t>${paragraph}</w:t></w:r></w:p>
  </w:body>
</w:document>`;
  return buildZipArchive([
    { name: "[Content_Types].xml", content: contentTypes },
    { name: "word/document.xml", content: docXml },
  ]);
}

function makeUploadRequest(
  file: File,
  websiteId: string = DEMO.websiteId,
  extraHeaders?: Record<string, string>,
): NextRequest {
  const form = new FormData();
  form.set("websiteId", websiteId);
  form.set("file", file);
  return new NextRequest("http://localhost:3000/api/knowledge/upload", {
    method: "POST",
    body: form,
    headers: extraHeaders,
  });
}

describe("Secure File Upload Pipeline (Frontend + Backend)", () => {
  afterEach(() => {
    vi.restoreAllMocks();
    vi.unstubAllEnvs();
    vi.stubEnv("UPLOAD_RATE_PER_MINUTE", "120");
  });

  it("1. accepts and extracts a valid PDF upload end-to-end", async () => {
    vi.stubEnv("UPLOAD_RATE_PER_MINUTE", "120");
    const pdfBytes = buildMinimalPdf("Inside Dhaka express delivery takes 24 hours.");
    const file = new File([pdfBytes], "shipping-guide.pdf", { type: "application/pdf" });

    expect(validateClientUploadFile(file)).toBeNull();

    const res = await POST(makeUploadRequest(file));
    const body = await res.json();

    expect(res.status).toBe(202);
    expect(body.document.sourceType).toBe("pdf");
    expect(body.document.title).toContain("shipping guide (PDF)");
    expect(body.document.rawText).toContain("Inside Dhaka express delivery takes 24 hours.");
  });

  it("2. accepts and extracts a valid DOCX upload with headings and paragraphs", async () => {
    vi.stubEnv("UPLOAD_RATE_PER_MINUTE", "120");
    const docxBytes = buildValidDocx("Return Policy", "Unused items with tags can be exchanged within 7 days.");
    const file = new File([docxBytes], "return_policy.docx", {
      type: "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
    });

    expect(validateClientUploadFile(file)).toBeNull();

    const res = await POST(makeUploadRequest(file));
    const body = await res.json();

    expect(res.status).toBe(202);
    expect(body.document.sourceType).toBe("docx");
    expect(body.document.rawText).toContain("# Return Policy");
    expect(body.document.rawText).toContain("Unused items with tags can be exchanged within 7 days.");
  });

  it("3. accepts valid TXT and HTML uploads while stripping scripts from HTML", async () => {
    vi.stubEnv("UPLOAD_RATE_PER_MINUTE", "120");
    const txtFile = new File(["Cash on delivery is available nationwide."], "cod.txt", { type: "text/plain" });
    expect(validateClientUploadFile(txtFile)).toBeNull();
    const txtRes = await POST(makeUploadRequest(txtFile));
    expect(txtRes.status).toBe(202);

    const htmlFile = new File(
      ["<html><head><title>FAQ</title><script>alert('xss')</script></head><body><h2>Support</h2><p>Call 01700000000</p></body></html>"],
      "faq.html",
      { type: "text/html" },
    );
    expect(validateClientUploadFile(htmlFile)).toBeNull();
    const htmlRes = await POST(makeUploadRequest(htmlFile));
    const htmlBody = await htmlRes.json();
    expect(htmlRes.status).toBe(202);
    expect(htmlBody.document.rawText).toContain("Call 01700000000");
    expect(htmlBody.document.rawText).not.toContain("alert");
  });

  it("4. rejects unsupported file extensions on both frontend and backend", async () => {
    vi.stubEnv("UPLOAD_RATE_PER_MINUTE", "120");
    const exeFile = new File(["MZ-fake"], "installer.exe", { type: "application/octet-stream" });
    expect(validateClientUploadFile(exeFile)).toMatch(/not permitted|Unsupported/i);

    const res = await POST(makeUploadRequest(exeFile));
    const body = await res.json();
    expect(res.status).toBe(415);
    expect(body.code).toBe("UNSUPPORTED_FILE_TYPE");
  });

  it("5. rejects incorrect MIME types that do not match the file extension", async () => {
    vi.stubEnv("UPLOAD_RATE_PER_MINUTE", "120");
    const pdfBytes = buildMinimalPdf("Valid PDF bytes");
    const wrongMimeFile = new File([pdfBytes], "brochure.pdf", { type: "image/png" });

    expect(validateClientUploadFile(wrongMimeFile)).toMatch(/MIME type/i);

    const res = await POST(makeUploadRequest(wrongMimeFile));
    const body = await res.json();
    expect(res.status).toBe(415);
    expect(body.code).toBe("UNSUPPORTED_FILE_TYPE");
  });

  it("6. blocks MIME spoofing via server-side magic-byte inspection", async () => {
    vi.stubEnv("UPLOAD_RATE_PER_MINUTE", "120");
    const mzExeBytes = new Uint8Array([0x4d, 0x5a, 0x90, 0x00, 0x03, 0x00, 0x00, 0x00]);
    const spoofedPdf = new File([mzExeBytes], "invoice.pdf", { type: "application/pdf" });

    const res1 = await POST(makeUploadRequest(spoofedPdf));
    const body1 = await res1.json();
    expect(res1.status).toBe(415);
    expect(body1.code).toBe("UNSUPPORTED_FILE_TYPE");

    const pngBytes = new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
    const spoofedTxt = new File([pngBytes], "notes.txt", { type: "text/plain" });

    const res2 = await POST(makeUploadRequest(spoofedTxt));
    const body2 = await res2.json();
    expect(res2.status).toBe(415);
    expect(body2.code).toBe("UNSUPPORTED_FILE_TYPE");
  });

  it("7. rejects files exceeding maximum size on frontend and backend", async () => {
    vi.stubEnv("UPLOAD_RATE_PER_MINUTE", "120");
    const frontendCheck = validateUploadMetadata({
      fileName: "huge.txt",
      byteSize: 6 * 1024 * 1024,
      mimeType: "text/plain",
    });
    expect(frontendCheck.ok).toBe(false);
    if (!frontendCheck.ok) expect(frontendCheck.code).toBe("FILE_TOO_LARGE");
    expect(formatFileSize(6 * 1024 * 1024)).toBe("6.0 MB");

    vi.stubEnv("UPLOAD_MAX_TEXT_BYTES", "2048");
    const bigTxt = new File(["A".repeat(4096)], "oversized.txt", { type: "text/plain" });
    const res = await POST(makeUploadRequest(bigTxt));
    const body = await res.json();
    expect(res.status).toBe(413);
    expect(body.code).toBe("FILE_TOO_LARGE");
  });

  it("8. rejects empty (0-byte and whitespace-only) files", async () => {
    vi.stubEnv("UPLOAD_RATE_PER_MINUTE", "120");
    const zeroFile = new File([], "empty.txt", { type: "text/plain" });
    expect(validateClientUploadFile(zeroFile)).toMatch(/empty/i);

    const res1 = await POST(makeUploadRequest(zeroFile));
    expect(res1.status).toBe(400);
    expect((await res1.json()).code).toBe("EMPTY_FILE");

    const blankFile = new File(["   \n\t  "], "whitespace.txt", { type: "text/plain" });
    const res2 = await POST(makeUploadRequest(blankFile));
    expect(res2.status).toBe(400);
    expect((await res2.json()).code).toBe("EMPTY_FILE");
  });

  it("9. rejects corrupted PDF documents without leaking parser internals", async () => {
    vi.stubEnv("UPLOAD_RATE_PER_MINUTE", "120");
    const truncatedPdf = new File(["%PDF-1.4\n1 0 obj << /Broken"], "corrupt.pdf", {
      type: "application/pdf",
    });
    const res = await POST(makeUploadRequest(truncatedPdf));
    const body = await res.json();
    expect(res.status).toBe(400);
    expect(body.code).toBe("INVALID_FILE_CONTENT");
    expect(body.error).not.toMatch(/at |node_modules|D:\\/i);
  });

  it("10. blocks double-extension filenames (both trailing .exe and embedded .exe.pdf)", async () => {
    vi.stubEnv("UPLOAD_RATE_PER_MINUTE", "120");
    const trailingExe = new File(["hello"], "document.pdf.exe", { type: "application/pdf" });
    expect(validateClientUploadFile(trailingExe)).toMatch(/not permitted/i);
    const res1 = await POST(makeUploadRequest(trailingExe));
    expect(res1.status).toBe(415);
    expect((await res1.json()).code).toBe("UNSUPPORTED_FILE_TYPE");

    const embeddedExe = new File([buildMinimalPdf("hi")], "payload.exe.pdf", { type: "application/pdf" });
    expect(validateClientUploadFile(embeddedExe)).toMatch(/not permitted/i);
    const res2 = await POST(makeUploadRequest(embeddedExe));
    expect(res2.status).toBe(415);
    expect((await res2.json()).code).toBe("UNSUPPORTED_FILE_TYPE");
  });

  it("11. blocks malicious filenames and path traversal sequences", async () => {
    vi.stubEnv("UPLOAD_RATE_PER_MINUTE", "120");
    for (const badName of ["../../etc/passwd.txt", "..\\secret.txt", "CON.txt", ".env.txt"]) {
      const check = validateUploadMetadata({
        fileName: badName,
        byteSize: 20,
        mimeType: "text/plain",
      });
      expect(check.ok).toBe(false);
      if (!check.ok) expect(check.code).toBe("INVALID_FILENAME");
    }

    const reservedFile = new File(["system trick"], "CON.txt", { type: "text/plain" });
    const res = await POST(makeUploadRequest(reservedFile));
    expect(res.status).toBe(400);
    expect((await res.json()).code).toBe("INVALID_FILENAME");
  });

  it("12. rejects malformed DOCX archives, plain non-Word ZIPs, XXE entities, and ZIP bombs", async () => {
    vi.stubEnv("UPLOAD_RATE_PER_MINUTE", "120");
    const docxMime = "application/vnd.openxmlformats-officedocument.wordprocessingml.document";

    const plainZip = buildZipArchive([{ name: "readme.txt", content: "Not a Word doc" }]);
    const res1 = await POST(makeUploadRequest(new File([plainZip], "fake.docx", { type: docxMime })));
    expect(res1.status).toBe(400);
    expect((await res1.json()).code).toBe("INVALID_FILE_CONTENT");

    const zipSlip = buildZipArchive([
      { name: "[Content_Types].xml", content: "<Types/>" },
      { name: "../../evil.xml", content: "<evil/>" },
    ]);
    const res2 = await POST(makeUploadRequest(new File([zipSlip], "slip.docx", { type: docxMime })));
    expect(res2.status).toBe(400);
    expect((await res2.json()).code).toBe("INVALID_FILE_CONTENT");

    const highlyCompressible = "A".repeat(300_000);
    const bombZip = buildZipArchive([
      { name: "[Content_Types].xml", content: "wordprocessingml.document" },
      { name: "word/document.xml", content: `<w:document><w:body><w:p><w:r><w:t>${highlyCompressible}</w:t></w:r></w:p></w:body></w:document>` },
    ]);
    const res3 = await POST(makeUploadRequest(new File([bombZip], "bomb.docx", { type: docxMime })));
    expect([400, 413]).toContain(res3.status);

    const xxeZip = buildZipArchive([
      { name: "[Content_Types].xml", content: "<Types>wordprocessingml.document</Types>" },
      { name: "word/document.xml", content: '<!DOCTYPE foo [<!ENTITY xxe "boom">]><w:document><w:body/></w:document>' },
    ]);
    const res4 = await POST(makeUploadRequest(new File([xxeZip], "xxe.docx", { type: docxMime })));
    expect(res4.status).toBe(400);
    expect((await res4.json()).code).toBe("INVALID_FILE_CONTENT");
  });

  it("13. rejects excessive extracted text before writing to the database", async () => {
    vi.stubEnv("UPLOAD_RATE_PER_MINUTE", "120");
    vi.stubEnv("UPLOAD_MAX_EXTRACTED_CHARS", "1500");
    const store = createStore();
    const beforeCount = (await store.listDocuments(DEMO.orgId)).length;

    const longText = "Policy sentence with details. ".repeat(120);
    const file = new File([longText], "massive.txt", { type: "text/plain" });
    const res = await POST(makeUploadRequest(file));
    const body = await res.json();

    expect(res.status).toBe(413);
    expect(body.code).toBe("UPLOAD_LIMIT_EXCEEDED");
    expect((await store.listDocuments(DEMO.orgId)).length).toBe(beforeCount);
  });

  it("14. enforces concurrent tenant document caps and upload rate limits", async () => {
    vi.stubEnv("UPLOAD_RATE_PER_MINUTE", "120");
    const store = createStore();
    const currentDocs = (await store.listDocuments(DEMO.orgId)).length;
    vi.stubEnv("UPLOAD_MAX_DOCUMENTS_PER_ORG", String(currentDocs + 1));

    const uploads = await Promise.all(
      Array.from({ length: 4 }, (_, i) =>
        POST(makeUploadRequest(new File([`Concurrent upload ${i}`], `doc-${i}.txt`, { type: "text/plain" }))),
      ),
    );

    const accepted = uploads.filter((r) => r.status === 202);
    const limited = uploads.filter((r) => r.status === 429);
    expect(accepted).toHaveLength(1);
    expect(limited).toHaveLength(3);
    expect((await limited[0]!.json()).code).toBe("UPLOAD_LIMIT_EXCEEDED");
  });

  it("15. enforces strict tenant isolation when uploading to another organization's website", async () => {
    vi.stubEnv("UPLOAD_RATE_PER_MINUTE", "120");
    const store = createStore();
    const foreignBefore = (await store.listDocuments(DEMO.otherOrgId)).length;

    const file = new File(["Cross tenant attempt"], "hijack.txt", { type: "text/plain" });
    const res = await POST(makeUploadRequest(file, DEMO.otherWebsiteId));

    expect(res.status).toBe(404);
    expect((await store.listDocuments(DEMO.otherOrgId)).length).toBe(foreignBefore);
  });

  it("16. cleans up created document record if job enqueueing fails so zero orphaned rows remain", async () => {
    vi.stubEnv("UPLOAD_RATE_PER_MINUTE", "120");
    const store = createStore();
    const beforeIds = new Set((await store.listDocuments(DEMO.orgId)).map((d) => d.id));

    vi.spyOn(knowledgeQueue, "enqueueKnowledgeDocument").mockRejectedValueOnce(
      new Error("Queue broker fatal failure"),
    );

    const file = new File(["Rollback verification content"], "rollback.txt", { type: "text/plain" });
    const res = await POST(makeUploadRequest(file));

    expect(res.status).toBe(500);
    const afterIds = (await store.listDocuments(DEMO.orgId)).map((d) => d.id);
    const leaked = afterIds.filter((id) => !beforeIds.has(id));
    expect(leaked).toHaveLength(0);
  });
});
