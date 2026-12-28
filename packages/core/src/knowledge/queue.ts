export const KNOWLEDGE_QUEUE_NAME = "knowledge-index";

export interface RetryPolicy {
  maxAttempts: number;
  baseDelayMs: number;
  maxDelayMs: number;
}

export function retryPolicyFromEnv(env: Record<string, string | undefined> = process.env): RetryPolicy {
  const maxAttempts = Math.min(10, Math.max(1, Number(env.KNOWLEDGE_RETRY_MAX_ATTEMPTS ?? 3) || 3));
  const baseDelayMs = Math.max(0, Number(env.KNOWLEDGE_RETRY_BASE_MS ?? 1500) || 1500);
  const maxDelayMs = Math.max(baseDelayMs, Number(env.KNOWLEDGE_RETRY_MAX_MS ?? 30_000) || 30_000);
  return { maxAttempts, baseDelayMs, maxDelayMs };
}

const NON_RETRYABLE_PATTERNS = [
  /document not found/i,
  /url source is missing/i,
  /pdf and docx parsing/i,
  /no readable content/i,
  /no text could be chunked/i,
  /did not return readable html/i,
  /embedding dimension mismatch/i,
  /invalid knowledge job payload/i,
  /http (400|401|403|404|410|422)\b/i,
  /blocked|private|loopback|invalid url/i,
];

export function isRetryableIngestionError(error: unknown): boolean {
  const message = error instanceof Error ? error.message : String(error);
  return !NON_RETRYABLE_PATTERNS.some((pattern) => pattern.test(message));
}

export function computeRetryDelayMs(
  attempt: number,
  baseDelayMs = 1500,
  maxDelayMs = 30_000,
  random = Math.random,
): number {
  if (baseDelayMs <= 0) return 0;
  const uncapped = baseDelayMs * Math.pow(2, Math.max(0, attempt - 1));
  const capped = Math.min(maxDelayMs, uncapped);
  const jitterCap = Math.min(250, Math.max(1, Math.floor(capped * 0.25)));
  const jitter = Math.floor(random() * jitterCap);
  return Math.min(maxDelayMs, capped + jitter);
}
