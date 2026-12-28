export type UploadErrorCode =
  | "UNSUPPORTED_FILE_TYPE"
  | "FILE_TOO_LARGE"
  | "INVALID_FILE_CONTENT"
  | "EMPTY_FILE"
  | "INVALID_FILENAME"
  | "UPLOAD_LIMIT_EXCEEDED";

export type UploadFormatId = "pdf" | "docx" | "csv" | "txt" | "md" | "html" | "json";

export interface UploadFormatSpec {
  id: UploadFormatId;
  label: string;
  extensions: readonly string[];
  defaultMaxBytes: number;
  allowedMimeTypes: readonly string[];
  /** Whether an empty browser MIME string ("") or application/octet-stream is permitted pending magic-byte check. */
  allowGenericMime: boolean;
}

const MB = 1024 * 1024;

export const UPLOAD_FORMAT_SPECS: Record<UploadFormatId, UploadFormatSpec> = {
  pdf: {
    id: "pdf",
    label: "PDF",
    extensions: [".pdf"],
    defaultMaxBytes: 20 * MB,
    allowedMimeTypes: ["application/pdf", "application/x-pdf"],
    allowGenericMime: false,
  },
  docx: {
    id: "docx",
    label: "DOCX",
    extensions: [".docx"],
    defaultMaxBytes: 20 * MB,
    allowedMimeTypes: [
      "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
    ],
    allowGenericMime: true,
  },
  csv: {
    id: "csv",
    label: "CSV",
    extensions: [".csv"],
    defaultMaxBytes: 10 * MB,
    allowedMimeTypes: [
      "text/csv",
      "text/plain",
      "application/csv",
      "application/x-csv",
      "application/vnd.ms-excel",
    ],
    allowGenericMime: true,
  },
  txt: {
    id: "txt",
    label: "TXT",
    extensions: [".txt"],
    defaultMaxBytes: 5 * MB,
    allowedMimeTypes: ["text/plain"],
    allowGenericMime: true,
  },
  md: {
    id: "md",
    label: "Markdown",
    extensions: [".md", ".markdown"],
    defaultMaxBytes: 5 * MB,
    allowedMimeTypes: ["text/markdown", "text/x-markdown", "text/plain"],
    allowGenericMime: true,
  },
  html: {
    id: "html",
    label: "HTML",
    extensions: [".html", ".htm"],
    defaultMaxBytes: 5 * MB,
    allowedMimeTypes: ["text/html", "application/xhtml+xml"],
    allowGenericMime: false,
  },
  json: {
    id: "json",
    label: "JSON",
    extensions: [".json"],
    defaultMaxBytes: 5 * MB,
    allowedMimeTypes: ["application/json", "text/json", "text/plain"],
    allowGenericMime: true,
  },
};

export const UPLOAD_ACCEPT_ATTR =
  ".pdf,.docx,.csv,.txt,.md,.markdown,.html,.htm,.json," +
  "application/pdf," +
  "application/vnd.openxmlformats-officedocument.wordprocessingml.document," +
  "text/csv,text/plain,text/markdown,text/html,application/json";

const DANGEROUS_EXTENSIONS = new Set([
  "exe",
  "dll",
  "bat",
  "cmd",
  "ps1",
  "vbs",
  "vbe",
  "js",
  "mjs",
  "cjs",
  "ts",
  "jsx",
  "tsx",
  "sh",
  "bash",
  "zsh",
  "php",
  "phtml",
  "py",
  "rb",
  "pl",
  "cgi",
  "jar",
  "war",
  "class",
  "apk",
  "msi",
  "msp",
  "com",
  "scr",
  "pif",
  "hta",
  "cpl",
  "reg",
  "lnk",
  "inf",
  "scf",
  "svg",
  "xml",
  "xsl",
  "zip",
  "rar",
  "7z",
  "tar",
  "gz",
  "tgz",
  "bz2",
  "xz",
  "iso",
  "img",
  "dmg",
  "app",
  "pkg",
  "deb",
  "rpm",
  "wasm",
  "elf",
  "bin",
  "docm",
  "xlsm",
  "pptm",
]);

const WINDOWS_RESERVED_NAMES = /^(con|prn|aux|nul|com[1-9]|lpt[1-9])$/i;

export function formatFileSize(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes <= 0) return "0 B";
  if (bytes < 1024) return `${Math.round(bytes)} B`;
  if (bytes < MB) return `${(bytes / 1024).toFixed(bytes < 10 * 1024 ? 1 : 0)} KB`;
  return `${(bytes / MB).toFixed(1)} MB`;
}

export interface UploadMetadataCheckInput {
  fileName: string;
  byteSize: number;
  mimeType?: string | null;
}

export type UploadMetadataCheckResult =
  | {
      ok: true;
      format: UploadFormatSpec;
      sanitizedBaseName: string;
      extension: string;
      maxBytes: number;
    }
  | {
      ok: false;
      code: UploadErrorCode;
      httpStatus: number;
      message: string;
    };

export function validateUploadMetadata(
  input: UploadMetadataCheckInput,
  maxBytesOverrides?: Partial<Record<UploadFormatId, number>>,
): UploadMetadataCheckResult {
  const rawName = input.fileName ?? "";
  const trimmedName = rawName.trim();

  if (!trimmedName || trimmedName.length > 255) {
    return {
      ok: false,
      code: "INVALID_FILENAME",
      httpStatus: 400,
      message: "Enter a valid file name under 255 characters.",
    };
  }

  if (
    /[\x00-\x1f\x7f]/.test(rawName) ||
    rawName.includes("/") ||
    rawName.includes("\\") ||
    rawName.includes("..") ||
    rawName.includes(":")
  ) {
    return {
      ok: false,
      code: "INVALID_FILENAME",
      httpStatus: 400,
      message: "Invalid file name. Path characters and traversal sequences are not allowed.",
    };
  }

  if (trimmedName.startsWith(".") || trimmedName.endsWith(".")) {
    return {
      ok: false,
      code: "INVALID_FILENAME",
      httpStatus: 400,
      message: "Hidden or dot-terminated file names are not allowed.",
    };
  }

  const parts = trimmedName.split(".");
  if (parts.length < 2 || !parts[0]?.trim()) {
    return {
      ok: false,
      code: "UNSUPPORTED_FILE_TYPE",
      httpStatus: 415,
      message: "Supported formats are PDF, DOCX, CSV, TXT, Markdown (.md), HTML, and JSON.",
    };
  }

  if (WINDOWS_RESERVED_NAMES.test(parts[0].trim())) {
    return {
      ok: false,
      code: "INVALID_FILENAME",
      httpStatus: 400,
      message: "Reserved system file names are not allowed.",
    };
  }

  const extensionSegments = parts.slice(1).map((seg) => seg.toLowerCase().trim());
  if (extensionSegments.some((seg) => !seg || DANGEROUS_EXTENSIONS.has(seg))) {
    return {
      ok: false,
      code: "UNSUPPORTED_FILE_TYPE",
      httpStatus: 415,
      message: "Executable, archive, macro, or double-extension files are not permitted.",
    };
  }

  const finalExt = `.${extensionSegments[extensionSegments.length - 1]}`;
  const format = Object.values(UPLOAD_FORMAT_SPECS).find((spec) =>
    spec.extensions.includes(finalExt),
  );

  if (!format) {
    return {
      ok: false,
      code: "UNSUPPORTED_FILE_TYPE",
      httpStatus: 415,
      message: "Unsupported file format. Upload a PDF, DOCX, CSV, TXT, Markdown, HTML, or JSON file.",
    };
  }

  if (!Number.isFinite(input.byteSize) || input.byteSize <= 0) {
    return {
      ok: false,
      code: "EMPTY_FILE",
      httpStatus: 400,
      message: "The selected file is empty. Choose a file with readable content.",
    };
  }

  const maxBytes = maxBytesOverrides?.[format.id] ?? format.defaultMaxBytes;
  if (input.byteSize > maxBytes) {
    return {
      ok: false,
      code: "FILE_TOO_LARGE",
      httpStatus: 413,
      message: `${format.label} file is ${formatFileSize(input.byteSize)}. Maximum size for ${format.label} is ${formatFileSize(maxBytes)}.`,
    };
  }

  const normalizedMime = (input.mimeType ?? "").split(";")[0]?.trim().toLowerCase() ?? "";
  if (normalizedMime) {
    const isGeneric = normalizedMime === "application/octet-stream";
    const allowed =
      format.allowedMimeTypes.includes(normalizedMime) || (isGeneric && format.allowGenericMime);
    if (!allowed) {
      return {
        ok: false,
        code: "UNSUPPORTED_FILE_TYPE",
        httpStatus: 415,
        message: `File MIME type (${normalizedMime}) does not match ${format.label} (${finalExt}).`,
      };
    }
  }

  const rawStem = parts.slice(0, -1).join(".");
  const sanitizedBaseName =
    rawStem
      .replace(/[^a-zA-Z0-9\u0980-\u09FF ._-]+/g, " ")
      .replace(/[-_]+/g, " ")
      .replace(/\s+/g, " ")
      .trim()
      .slice(0, 120) || "Uploaded Document";

  return {
    ok: true,
    format,
    sanitizedBaseName,
    extension: finalExt,
    maxBytes,
  };
}

/** Shared client-side File validator used by the Upload File form before submission. */
export function validateClientUploadFile(
  file: { name: string; size: number; type?: string } | null,
): string | null {
  if (!file) return "Choose a PDF, DOCX, CSV, TXT, Markdown, HTML, or JSON file first.";
  const check = validateUploadMetadata({
    fileName: file.name,
    byteSize: file.size,
    mimeType: file.type,
  });
  return check.ok ? null : check.message;
}
