import { inflateRawSync } from "node:zlib";
import { htmlToMarkdown, normalizeText } from "@webassist/ai-core";
import type { PlanId, SourceType } from "@webassist/types";
import {
  UPLOAD_FORMAT_SPECS,
  validateUploadMetadata,
  type UploadErrorCode,
  type UploadFormatId,
} from "@webassist/validation";
import { csvToMarkdown } from "./crawler";

const MB = 1024 * 1024;

export interface UploadLimits {
  maxBytesByFormat: Record<UploadFormatId, number>;
  maxRequestBytes: number;
  maxExtractedChars: number;
  maxPdfPages: number;
  maxDocxEntries: number;
  maxDocxUncompressedBytes: number;
  maxCompressionRatio: number;
  ratePerMinute: number;
  maxDocumentsByPlan: Record<PlanId, number>;
}

function positiveInt(raw: string | undefined, fallback: number, min: number, max: number): number {
  if (!raw) return fallback;
  const parsed = Number(raw);
  if (!Number.isInteger(parsed) || parsed < min || parsed > max) return fallback;
  return parsed;
}

export function uploadLimitsFromEnv(
  env: Record<string, string | undefined> = process.env,
): UploadLimits {
  const pdfMax = positiveInt(env.UPLOAD_MAX_PDF_BYTES, UPLOAD_FORMAT_SPECS.pdf.defaultMaxBytes, 1024, 50 * MB);
  const docxMax = positiveInt(env.UPLOAD_MAX_DOCX_BYTES, UPLOAD_FORMAT_SPECS.docx.defaultMaxBytes, 1024, 50 * MB);
  const csvMax = positiveInt(env.UPLOAD_MAX_CSV_BYTES, UPLOAD_FORMAT_SPECS.csv.defaultMaxBytes, 1024, 25 * MB);
  const txtMax = positiveInt(env.UPLOAD_MAX_TEXT_BYTES, UPLOAD_FORMAT_SPECS.txt.defaultMaxBytes, 1024, 20 * MB);
  const mdMax = positiveInt(env.UPLOAD_MAX_MD_BYTES, UPLOAD_FORMAT_SPECS.md.defaultMaxBytes, 1024, 20 * MB);
  const htmlMax = positiveInt(env.UPLOAD_MAX_HTML_BYTES, UPLOAD_FORMAT_SPECS.html.defaultMaxBytes, 1024, 20 * MB);
  const jsonMax = positiveInt(env.UPLOAD_MAX_JSON_BYTES, UPLOAD_FORMAT_SPECS.json.defaultMaxBytes, 1024, 20 * MB);

  const largestFileLimit = Math.max(pdfMax, docxMax, csvMax, txtMax, mdMax, htmlMax, jsonMax);
  const maxRequestBytes = positiveInt(
    env.UPLOAD_MAX_REQUEST_BYTES,
    largestFileLimit + 2 * MB,
    largestFileLimit + 64 * 1024,
    60 * MB,
  );

  const customOrgCap = env.UPLOAD_MAX_DOCUMENTS_PER_ORG
    ? positiveInt(env.UPLOAD_MAX_DOCUMENTS_PER_ORG, 200, 1, 10_000)
    : null;

  return {
    maxBytesByFormat: {
      pdf: pdfMax,
      docx: docxMax,
      csv: csvMax,
      txt: txtMax,
      md: mdMax,
      html: htmlMax,
      json: jsonMax,
    },
    maxRequestBytes,
    maxExtractedChars: positiveInt(env.UPLOAD_MAX_EXTRACTED_CHARS, 400_000, 1000, 2_000_000),
    maxPdfPages: positiveInt(env.UPLOAD_MAX_PDF_PAGES, 150, 1, 1000),
    maxDocxEntries: positiveInt(env.UPLOAD_MAX_DOCX_ENTRIES, 500, 5, 5000),
    maxDocxUncompressedBytes: positiveInt(env.UPLOAD_MAX_DOCX_UNCOMPRESSED_BYTES, 25 * MB, MB, 100 * MB),
    maxCompressionRatio: positiveInt(env.UPLOAD_MAX_COMPRESSION_RATIO, 100, 5, 500),
    ratePerMinute: positiveInt(env.UPLOAD_RATE_PER_MINUTE, 10, 1, 120),
    maxDocumentsByPlan: {
      free: customOrgCap ?? 25,
      starter: customOrgCap ?? 100,
      growth: customOrgCap ?? 300,
      business: customOrgCap ?? 1000,
    },
  };
}

export class UploadValidationError extends Error {
  constructor(
    readonly code: UploadErrorCode,
    message: string,
    readonly httpStatus: number = 400,
  ) {
    super(message);
    this.name = "UploadValidationError";
  }
}

function startsWithBytes(buf: Uint8Array, sig: readonly number[]): boolean {
  if (buf.length < sig.length) return false;
  for (let i = 0; i < sig.length; i++) {
    if (buf[i] !== sig[i]) return false;
  }
  return true;
}

function detectBinarySignature(buf: Uint8Array): string | null {
  if (startsWithBytes(buf, [0x4d, 0x5a])) return "Windows executable (PE/MZ)";
  if (startsWithBytes(buf, [0x7f, 0x45, 0x4c, 0x46])) return "ELF executable";
  if (
    startsWithBytes(buf, [0xca, 0xfe, 0xba, 0xbe]) ||
    startsWithBytes(buf, [0xfe, 0xed, 0xfa, 0xce]) ||
    startsWithBytes(buf, [0xfe, 0xed, 0xfa, 0xcf]) ||
    startsWithBytes(buf, [0xcf, 0xfa, 0xed, 0xfe])
  ) {
    return "Mach-O or Java binary";
  }
  if (startsWithBytes(buf, [0x00, 0x61, 0x73, 0x6d])) return "WebAssembly binary";
  if (startsWithBytes(buf, [0x25, 0x50, 0x44, 0x46, 0x2d])) return "PDF";
  if (startsWithBytes(buf, [0x50, 0x4b, 0x03, 0x04])) return "ZIP";
  if (startsWithBytes(buf, [0x50, 0x4b, 0x05, 0x06])) return "Empty ZIP";
  if (startsWithBytes(buf, [0x1f, 0x8b])) return "GZIP archive";
  if (startsWithBytes(buf, [0x52, 0x61, 0x72, 0x21])) return "RAR archive";
  if (startsWithBytes(buf, [0x37, 0x7a, 0xbc, 0xaf, 0x27, 0x1c])) return "7z archive";
  if (startsWithBytes(buf, [0x89, 0x50, 0x4e, 0x47])) return "PNG image";
  if (startsWithBytes(buf, [0xff, 0xd8, 0xff])) return "JPEG image";
  if (startsWithBytes(buf, [0x47, 0x49, 0x46, 0x38])) return "GIF image";
  return null;
}

function findPdfHeaderOffset(buf: Uint8Array): number {
  const maxScan = Math.min(buf.length, 32);
  for (let i = 0; i <= maxScan - 5; i++) {
    if (
      buf[i] === 0x25 &&
      buf[i + 1] === 0x50 &&
      buf[i + 2] === 0x44 &&
      buf[i + 3] === 0x46 &&
      buf[i + 4] === 0x2d
    ) {
      return i;
    }
  }
  return -1;
}

async function extractSafePdfText(
  bytes: Uint8Array,
  title: string,
  limits: UploadLimits,
): Promise<string> {
  const sig = detectBinarySignature(bytes);
  if (sig && sig !== "PDF") {
    throw new UploadValidationError(
      "UNSUPPORTED_FILE_TYPE",
      "File content does not match PDF format (detected spoofed binary signature).",
      415,
    );
  }
  if (findPdfHeaderOffset(bytes) === -1) {
    throw new UploadValidationError(
      "INVALID_FILE_CONTENT",
      "Invalid or corrupted PDF file: missing %PDF header signature.",
      400,
    );
  }

  const tailSlice = bytes.subarray(Math.max(0, bytes.length - 4096));
  const tailLatin = Buffer.from(tailSlice).toString("latin1");
  if (!tailLatin.includes("%%EOF")) {
    throw new UploadValidationError(
      "INVALID_FILE_CONTENT",
      "Corrupted or truncated PDF file: missing EOF marker.",
      400,
    );
  }

  const { extractText, getDocumentProxy } = await import("unpdf");
  let pdf: Awaited<ReturnType<typeof getDocumentProxy>> | null = null;
  try {
    pdf = await getDocumentProxy(new Uint8Array(bytes));
    if (!pdf || typeof pdf.numPages !== "number" || pdf.numPages < 1) {
      throw new UploadValidationError(
        "INVALID_FILE_CONTENT",
        "The uploaded PDF contains no readable pages.",
        400,
      );
    }
    if (pdf.numPages > limits.maxPdfPages) {
      throw new UploadValidationError(
        "UPLOAD_LIMIT_EXCEEDED",
        `PDF has ${pdf.numPages} pages. Maximum allowed is ${limits.maxPdfPages} pages.`,
        413,
      );
    }

    const extracted = await extractText(pdf, { mergePages: false });
    const pages = Array.isArray(extracted.text) ? extracted.text : [String(extracted.text ?? "")];

    const blocks: string[] = [];
    let totalChars = 0;
    for (let i = 0; i < pages.length; i++) {
      const cleaned = normalizeText(pages[i] ?? "");
      if (!cleaned) continue;
      totalChars += cleaned.length;
      if (totalChars > limits.maxExtractedChars) {
        throw new UploadValidationError(
          "UPLOAD_LIMIT_EXCEEDED",
          `Extracted text exceeds the ${limits.maxExtractedChars.toLocaleString()} character limit.`,
          413,
        );
      }
      blocks.push(pages.length > 1 ? `## Page ${i + 1}\n\n${cleaned}` : cleaned);
    }

    if (!blocks.length) {
      throw new UploadValidationError(
        "INVALID_FILE_CONTENT",
        "No selectable text could be extracted from this PDF. Scanned image-only PDFs are not supported.",
        400,
      );
    }

    return `# ${title}\n\n${blocks.join("\n\n")}`;
  } catch (error) {
    if (error instanceof UploadValidationError) throw error;
    throw new UploadValidationError(
      "INVALID_FILE_CONTENT",
      "The uploaded PDF is corrupted, password-protected, or unreadable.",
      400,
    );
  } finally {
    const cleanable = pdf as unknown as { cleanup?: () => Promise<void> | void; destroy?: () => Promise<void> | void } | null;
    try {
      if (typeof cleanable?.cleanup === "function") await cleanable.cleanup();
      if (typeof cleanable?.destroy === "function") await cleanable.destroy();
    } catch {
      // Ignore cleanup errors
    }
  }
}

interface ZipEntryMeta {
  name: string;
  compressionMethod: number;
  compressedSize: number;
  uncompressedSize: number;
  localHeaderOffset: number;
  flags: number;
}

function parseZipCentralDirectory(buf: Buffer, limits: UploadLimits): Map<string, ZipEntryMeta> {
  const minEocdOffset = Math.max(0, buf.length - 65_557);
  let eocdOffset = -1;
  for (let i = buf.length - 22; i >= minEocdOffset; i--) {
    if (buf.readUInt32LE(i) === 0x06054b50) {
      eocdOffset = i;
      break;
    }
  }
  if (eocdOffset === -1) {
    throw new UploadValidationError(
      "INVALID_FILE_CONTENT",
      "Corrupted DOCX archive: missing ZIP central directory.",
      400,
    );
  }

  const totalEntries = buf.readUInt16LE(eocdOffset + 10);
  const cdSize = buf.readUInt32LE(eocdOffset + 12);
  const cdOffset = buf.readUInt32LE(eocdOffset + 16);

  if (totalEntries === 0) {
    throw new UploadValidationError("INVALID_FILE_CONTENT", "DOCX archive is empty.", 400);
  }
  if (totalEntries > limits.maxDocxEntries) {
    throw new UploadValidationError(
      "UPLOAD_LIMIT_EXCEEDED",
      `DOCX archive contains too many internal entries (${totalEntries}).`,
      413,
    );
  }
  if (cdOffset + cdSize > eocdOffset || cdOffset >= buf.length) {
    throw new UploadValidationError(
      "INVALID_FILE_CONTENT",
      "Corrupted DOCX archive: invalid central directory bounds.",
      400,
    );
  }

  const entries = new Map<string, ZipEntryMeta>();
  let cursor = cdOffset;
  let cumulativeUncompressed = 0;

  for (let idx = 0; idx < totalEntries; idx++) {
    if (cursor + 46 > eocdOffset || buf.readUInt32LE(cursor) !== 0x02014b50) {
      throw new UploadValidationError(
        "INVALID_FILE_CONTENT",
        "Corrupted DOCX archive: malformed central directory entry.",
        400,
      );
    }

    const flags = buf.readUInt16LE(cursor + 8);
    const compressionMethod = buf.readUInt16LE(cursor + 10);
    const compressedSize = buf.readUInt32LE(cursor + 20);
    const uncompressedSize = buf.readUInt32LE(cursor + 24);
    const nameLen = buf.readUInt16LE(cursor + 28);
    const extraLen = buf.readUInt16LE(cursor + 30);
    const commentLen = buf.readUInt16LE(cursor + 32);
    const localHeaderOffset = buf.readUInt32LE(cursor + 42);

    if (flags & 0x0001) {
      throw new UploadValidationError(
        "INVALID_FILE_CONTENT",
        "Encrypted or password-protected DOCX files are not supported.",
        400,
      );
    }
    if (compressedSize === 0xffffffff || uncompressedSize === 0xffffffff) {
      throw new UploadValidationError(
        "UPLOAD_LIMIT_EXCEEDED",
        "ZIP64 DOCX archives exceed allowed decompression limits.",
        413,
      );
    }
    if (cursor + 46 + nameLen + extraLen + commentLen > eocdOffset) {
      throw new UploadValidationError(
        "INVALID_FILE_CONTENT",
        "Corrupted DOCX archive: truncated entry metadata.",
        400,
      );
    }

    const name = buf.subarray(cursor + 46, cursor + 46 + nameLen).toString("utf8");
    if (
      !name ||
      name.includes("\0") ||
      name.includes("\\") ||
      name.startsWith("/") ||
      name.split("/").includes("..")
    ) {
      throw new UploadValidationError(
        "INVALID_FILE_CONTENT",
        "Malformed DOCX archive: unsafe internal entry path.",
        400,
      );
    }

    if (uncompressedSize > 0) {
      const ratio = uncompressedSize / Math.max(1, compressedSize);
      if (ratio > limits.maxCompressionRatio) {
        throw new UploadValidationError(
          "INVALID_FILE_CONTENT",
          "Rejected suspicious DOCX archive with excessive compression ratio.",
          400,
        );
      }
      cumulativeUncompressed += uncompressedSize;
      if (cumulativeUncompressed > limits.maxDocxUncompressedBytes) {
        throw new UploadValidationError(
          "UPLOAD_LIMIT_EXCEEDED",
          "DOCX uncompressed content exceeds the maximum allowed size.",
          413,
        );
      }
    }

    entries.set(name, {
      name,
      compressionMethod,
      compressedSize,
      uncompressedSize,
      localHeaderOffset,
      flags,
    });
    cursor += 46 + nameLen + extraLen + commentLen;
  }

  return entries;
}

function readZipEntryUtf8(buf: Buffer, entry: ZipEntryMeta, maxBytes: number): string {
  const offset = entry.localHeaderOffset;
  if (offset + 30 > buf.length || buf.readUInt32LE(offset) !== 0x04034b50) {
    throw new UploadValidationError(
      "INVALID_FILE_CONTENT",
      "Corrupted DOCX archive: invalid local file header.",
      400,
    );
  }
  const nameLen = buf.readUInt16LE(offset + 26);
  const extraLen = buf.readUInt16LE(offset + 28);
  const dataStart = offset + 30 + nameLen + extraLen;
  const dataEnd = dataStart + entry.compressedSize;
  if (dataEnd > buf.length) {
    throw new UploadValidationError(
      "INVALID_FILE_CONTENT",
      "Corrupted DOCX archive: truncated compressed stream.",
      400,
    );
  }

  const slice = buf.subarray(dataStart, dataEnd);
  let rawBytes: Buffer;
  if (entry.compressionMethod === 0) {
    if (slice.length > maxBytes) {
      throw new UploadValidationError("UPLOAD_LIMIT_EXCEEDED", "DOCX XML stream exceeds maximum size.", 413);
    }
    rawBytes = slice;
  } else if (entry.compressionMethod === 8) {
    try {
      rawBytes = inflateRawSync(slice, { maxOutputLength: maxBytes });
    } catch (err) {
      const code = (err as { code?: string }).code;
      if (code === "ERR_BUFFER_TOO_LARGE") {
        throw new UploadValidationError(
          "UPLOAD_LIMIT_EXCEEDED",
          "DOCX decompression exceeded safe memory limits.",
          413,
        );
      }
      throw new UploadValidationError(
        "INVALID_FILE_CONTENT",
        "Corrupted DOCX archive: failed to decompress document XML.",
        400,
      );
    }
  } else {
    throw new UploadValidationError(
      "INVALID_FILE_CONTENT",
      "Unsupported compression method inside DOCX archive.",
      400,
    );
  }

  return new TextDecoder("utf-8", { fatal: true }).decode(rawBytes);
}

function decodeXmlEntities(text: string): string {
  return text
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"')
    .replace(/&apos;/g, "'")
    .replace(/&#x([0-9a-fA-F]+);/g, (_, hex: string) => {
      const cp = parseInt(hex, 16);
      return Number.isFinite(cp) ? String.fromCodePoint(cp) : "";
    })
    .replace(/&#([0-9]+);/g, (_, dec: string) => {
      const cp = parseInt(dec, 10);
      return Number.isFinite(cp) ? String.fromCodePoint(cp) : "";
    })
    .replace(/&amp;/g, "&");
}

function extractSafeDocxText(bytes: Uint8Array, title: string, limits: UploadLimits): string {
  const sig = detectBinarySignature(bytes);
  if (sig !== "ZIP") {
    throw new UploadValidationError(
      sig ? "UNSUPPORTED_FILE_TYPE" : "INVALID_FILE_CONTENT",
      "File content does not match DOCX archive signature.",
      sig ? 415 : 400,
    );
  }

  const buf = Buffer.from(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  const entries = parseZipCentralDirectory(buf, limits);

  const contentTypesEntry = entries.get("[Content_Types].xml");
  const documentXmlEntry = entries.get("word/document.xml");
  if (!contentTypesEntry || !documentXmlEntry) {
    throw new UploadValidationError(
      "INVALID_FILE_CONTENT",
      "Invalid DOCX structure: missing required Word OpenXML parts ([Content_Types].xml or word/document.xml).",
      400,
    );
  }

  if (entries.has("word/vbaProject.bin")) {
    throw new UploadValidationError(
      "UNSUPPORTED_FILE_TYPE",
      "Macro-enabled Word documents (VBA) are not permitted.",
      415,
    );
  }

  let contentTypesXml: string;
  let documentXml: string;
  try {
    contentTypesXml = readZipEntryUtf8(buf, contentTypesEntry, 2 * MB);
    documentXml = readZipEntryUtf8(buf, documentXmlEntry, limits.maxDocxUncompressedBytes);
  } catch (err) {
    if (err instanceof UploadValidationError) throw err;
    throw new UploadValidationError(
      "INVALID_FILE_CONTENT",
      "Corrupted DOCX XML encoding.",
      400,
    );
  }

  if (/<!DOCTYPE/i.test(contentTypesXml) || /<!ENTITY/i.test(contentTypesXml) || /<!DOCTYPE/i.test(documentXml) || /<!ENTITY/i.test(documentXml)) {
    throw new UploadValidationError(
      "INVALID_FILE_CONTENT",
      "Rejected DOCX containing disallowed XML DOCTYPE or ENTITY declarations.",
      400,
    );
  }

  if (!contentTypesXml.includes("wordprocessingml.document") || !/<w:document[\s>]/i.test(documentXml)) {
    throw new UploadValidationError(
      "INVALID_FILE_CONTENT",
      "Invalid DOCX content: XML is not a valid WordprocessingML document.",
      400,
    );
  }

  const paragraphs: string[] = [];
  let totalChars = 0;
  const paragraphRe = /<w:p(?:\s[^>]*)?>([\s\S]*?)<\/w:p>/g;
  let pMatch: RegExpExecArray | null;

  while ((pMatch = paragraphRe.exec(documentXml)) !== null) {
    const inner = pMatch[1] ?? "";
    const headingMatch = /<w:pStyle\s+[^>]*w:val="Heading([1-6])"/i.exec(inner);
    const withBreaks = inner
      .replace(/<w:tab\s*\/>/g, "\t")
      .replace(/<w:(?:br|cr)(?:\s[^>]*)?\/>/g, "\n");

    const textParts: string[] = [];
    const textRe = /<w:t(?:\s[^>]*)?>([\s\S]*?)<\/w:t>/g;
    let tMatch: RegExpExecArray | null;
    while ((tMatch = textRe.exec(withBreaks)) !== null) {
      textParts.push(decodeXmlEntities(tMatch[1] ?? ""));
    }

    const line = normalizeText(textParts.join(""));
    if (!line) continue;

    const formatted = headingMatch ? `${"#".repeat(Number(headingMatch[1]))} ${line}` : line;
    totalChars += formatted.length;
    if (totalChars > limits.maxExtractedChars) {
      throw new UploadValidationError(
        "UPLOAD_LIMIT_EXCEEDED",
        `Extracted text exceeds the ${limits.maxExtractedChars.toLocaleString()} character limit.`,
        413,
      );
    }
    paragraphs.push(formatted);
  }

  if (!paragraphs.length) {
    throw new UploadValidationError(
      "EMPTY_FILE",
      "The uploaded DOCX document contains no readable text.",
      400,
    );
  }

  return `# ${title}\n\n${paragraphs.join("\n\n")}`;
}

function decodeStrictUtf8Text(bytes: Uint8Array, formatLabel: string): string {
  const sig = detectBinarySignature(bytes);
  if (sig) {
    throw new UploadValidationError(
      "UNSUPPORTED_FILE_TYPE",
      `File content is ${sig}, which does not match the claimed ${formatLabel} text format.`,
      415,
    );
  }

  for (let i = 0; i < bytes.length; i++) {
    if (bytes[i] === 0x00) {
      throw new UploadValidationError(
        "INVALID_FILE_CONTENT",
        `Binary NUL bytes were found inside a claimed ${formatLabel} text file.`,
        400,
      );
    }
  }

  let decoded: string;
  try {
    decoded = new TextDecoder("utf-8", { fatal: true }).decode(bytes);
  } catch {
    throw new UploadValidationError(
      "INVALID_FILE_CONTENT",
      `The uploaded ${formatLabel} file is not valid UTF-8 text.`,
      400,
    );
  }

  return decoded.replace(/^\uFEFF/, "");
}

export interface ParsedUploadResult {
  formatId: UploadFormatId;
  sourceType: SourceType;
  title: string;
  markdown: string;
  byteSize: number;
}

export async function parseAndValidateUploadedFile(
  input: {
    fileName: string;
    mimeType?: string | null;
    bytes: Uint8Array;
  },
  limits: UploadLimits = uploadLimitsFromEnv(),
): Promise<ParsedUploadResult> {
  const meta = validateUploadMetadata(
    {
      fileName: input.fileName,
      byteSize: input.bytes.byteLength,
      mimeType: input.mimeType,
    },
    limits.maxBytesByFormat,
  );

  if (!meta.ok) {
    throw new UploadValidationError(meta.code, meta.message, meta.httpStatus);
  }

  const baseTitle = meta.sanitizedBaseName;
  const displayTitle = `${baseTitle} (${meta.format.label.toUpperCase()})`;

  let markdown: string;
  let sourceType: SourceType = "txt";

  if (meta.format.id === "pdf") {
    sourceType = "pdf";
    markdown = await extractSafePdfText(input.bytes, baseTitle, limits);
  } else if (meta.format.id === "docx") {
    sourceType = "docx";
    markdown = extractSafeDocxText(input.bytes, baseTitle, limits);
  } else {
    const rawText = decodeStrictUtf8Text(input.bytes, meta.format.label);
    if (!rawText.trim()) {
      throw new UploadValidationError(
        "EMPTY_FILE",
        `The uploaded ${meta.format.label} file contains only whitespace.`,
        400,
      );
    }

    if (meta.format.id === "csv") {
      markdown = csvToMarkdown(rawText, baseTitle);
    } else if (meta.format.id === "html") {
      const parsedHtml = htmlToMarkdown(rawText);
      const effectiveTitle = parsedHtml.title?.trim() || baseTitle;
      markdown = parsedHtml.markdown ? `# ${effectiveTitle}\n\n${parsedHtml.markdown}` : "";
    } else if (meta.format.id === "json") {
      let parsedJson: unknown;
      try {
        parsedJson = JSON.parse(rawText);
      } catch {
        throw new UploadValidationError(
          "INVALID_FILE_CONTENT",
          "The uploaded JSON file is malformed and could not be parsed.",
          400,
        );
      }
      if (Array.isArray(parsedJson)) {
        const blocks = parsedJson.map((entry, idx) => {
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
        markdown = `# ${baseTitle}\n\n${blocks.join("\n\n")}`;
      } else {
        markdown = `# ${baseTitle}\n\n${JSON.stringify(parsedJson, null, 2)}`;
      }
    } else {
      markdown = normalizeText(rawText);
    }
  }

  const normalized = normalizeText(markdown);
  if (!normalized) {
    throw new UploadValidationError(
      "EMPTY_FILE",
      `No readable text was found inside the uploaded ${meta.format.label} file.`,
      400,
    );
  }

  if (normalized.length > limits.maxExtractedChars) {
    throw new UploadValidationError(
      "UPLOAD_LIMIT_EXCEEDED",
      `Extracted content (${normalized.length.toLocaleString()} chars) exceeds the ${limits.maxExtractedChars.toLocaleString()} character limit.`,
      413,
    );
  }

  return {
    formatId: meta.format.id,
    sourceType,
    title: displayTitle,
    markdown: normalized,
    byteSize: input.bytes.byteLength,
  };
}
