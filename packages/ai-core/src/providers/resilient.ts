import type { AIProvider, AIResponse, Delta, Msg } from "../provider";
import { ProviderError } from "./http";

export interface ResilientOptions {
  /** Number of retries on retryable errors (default 1). */
  maxRetries?: number;
  /** Delay before retry in ms (default 300). */
  retryDelayMs?: number;
  /** Consecutive failures before opening circuit breaker (default 5). */
  failureThreshold?: number;
  /** Cooldown before half-open probe in ms (default 30_000). */
  cooldownMs?: number;
  /** Optional fallback provider used when primary fails or its circuit is open. */
  fallback?: AIProvider;
  /** Clock function for testing. */
  now?: () => number;
}

function isAbortError(error: unknown, signal?: AbortSignal): boolean {
  if (signal?.aborted) return true;
  return error instanceof Error && error.name === "AbortError";
}

function isRetryable(error: unknown, signal?: AbortSignal): boolean {
  if (isAbortError(error, signal)) return false;
  if (error instanceof ProviderError) return error.retryable;
  if (error instanceof Error && (error.name === "TimeoutError" || error.name === "TypeError")) return true;
  return false;
}

async function sleep(ms: number, signal?: AbortSignal): Promise<void> {
  if (ms <= 0 || signal?.aborted) return;
  await new Promise<void>(resolve => {
    const timer = setTimeout(() => {
      signal?.removeEventListener("abort", onAbort);
      resolve();
    }, ms);
    const onAbort = () => {
      clearTimeout(timer);
      resolve();
    };
    signal?.addEventListener("abort", onAbort, { once: true });
  });
}

/**
 * Wraps an AIProvider with bounded retry, circuit breaker, and optional fallback provider.
 */
export class ResilientAIProvider implements AIProvider {
  readonly name: string;
  readonly model: string;
  private readonly maxRetries: number;
  private readonly retryDelayMs: number;
  private readonly failureThreshold: number;
  private readonly cooldownMs: number;
  private readonly fallback?: AIProvider;
  private readonly now: () => number;

  private consecutiveFailures = 0;
  private openedAt: number | null = null;

  constructor(private readonly primary: AIProvider, options: ResilientOptions = {}) {
    this.name = primary.name;
    this.model = primary.model;
    this.maxRetries = options.maxRetries ?? 1;
    this.retryDelayMs = options.retryDelayMs ?? 300;
    this.failureThreshold = options.failureThreshold ?? 5;
    this.cooldownMs = options.cooldownMs ?? 30_000;
    this.fallback = options.fallback;
    this.now = options.now ?? Date.now;
  }

  private isCircuitOpen(): boolean {
    if (this.openedAt === null) return false;
    if (this.now() - this.openedAt >= this.cooldownMs) {
      // Half-open: allow a probe attempt.
      return false;
    }
    return true;
  }

  private recordSuccess(): void {
    this.consecutiveFailures = 0;
    this.openedAt = null;
  }

  private recordFailure(): void {
    this.consecutiveFailures += 1;
    if (this.consecutiveFailures >= this.failureThreshold) {
      this.openedAt = this.now();
    }
  }

  async generate(p: { system: string; messages: Msg[]; temperature?: number }): Promise<AIResponse> {
    if (this.isCircuitOpen()) {
      if (this.fallback) return this.fallback.generate(p);
      throw new ProviderError(`${this.primary.name} circuit breaker is open`, 503, true);
    }

    let lastError: unknown;
    for (let attempt = 0; attempt <= this.maxRetries; attempt++) {
      try {
        const res = await this.primary.generate(p);
        this.recordSuccess();
        return res;
      } catch (error) {
        lastError = error;
        if (attempt < this.maxRetries && isRetryable(error)) {
          await sleep(this.retryDelayMs * (attempt + 1));
          continue;
        }
        break;
      }
    }

    this.recordFailure();
    if (this.fallback && !isAbortError(lastError)) {
      return this.fallback.generate(p);
    }
    throw lastError;
  }

  async *stream(p: { system: string; messages: Msg[]; signal?: AbortSignal }): AsyncIterable<Delta> {
    if (this.isCircuitOpen()) {
      if (this.fallback) {
        yield* this.fallback.stream(p);
        return;
      }
      throw new ProviderError(`${this.primary.name} circuit breaker is open`, 503, true);
    }

    let lastError: unknown;
    let yieldedText = false;

    for (let attempt = 0; attempt <= this.maxRetries; attempt++) {
      try {
        for await (const delta of this.primary.stream(p)) {
          if (delta.text) yieldedText = true;
          yield delta;
        }
        this.recordSuccess();
        return;
      } catch (error) {
        lastError = error;
        if (yieldedText || isAbortError(error, p.signal)) {
          // Never retry or switch providers after partial text has already been sent to the visitor.
          throw error;
        }
        if (attempt < this.maxRetries && isRetryable(error, p.signal)) {
          await sleep(this.retryDelayMs * (attempt + 1), p.signal);
          continue;
        }
        break;
      }
    }

    this.recordFailure();
    if (this.fallback && !yieldedText && !isAbortError(lastError, p.signal)) {
      yield* this.fallback.stream(p);
      return;
    }
    throw lastError;
  }
}
