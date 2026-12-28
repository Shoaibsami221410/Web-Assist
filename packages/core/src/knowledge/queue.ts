export const KNOWLEDGE_QUEUE_NAME = "knowledge-index";

const NON_RETRYABLE_PATTERNS = [
  /document not found/i,
  /url source is missing/i,
  /pdf and docx parsing/i,
  /no readable content/i,
  /no text could be chunked/i,
  /did not return readable html/i,
  /embedding dimension mismatch/i,
  /http (400|401|403|404|410|422)\b/i,
  /blocked|private|loopback|invalid url/i,
];

export function isRetryableIngestionError(error: unknown): boolean {
  const message = error instanceof Error ? error.message : String(error);
  return !NON_RETRYABLE_PATTERNS.some((pattern) => pattern.test(message));
}

export function computeRetryDelayMs(attempt: number, baseDelayMs = 1500, random = Math.random): number {
  if (baseDelayMs <= 0) return 0;
  const exp = baseDelayMs * Math.pow(2, Math.max(0, attempt - 1));
  const jitter = Math.floor(random() * Math.min(250, baseDelayMs));
  return exp + jitter;
}
