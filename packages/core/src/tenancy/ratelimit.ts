/** Rate limiter port. In-memory token bucket now; swap for a Redis implementation when running >1 instance. */
export interface RateLimiter {
  /** Returns true if the action is allowed and consumes one token. */
  take(key: string): boolean;
}

export class MemoryRateLimiter implements RateLimiter {
  private buckets = new Map<string, { tokens: number; updated: number }>();
  constructor(private capacity: number, private refillPerMs: number, private now: () => number = Date.now) {}

  static perMinute(n: number) { return new MemoryRateLimiter(n, n / 60_000); }

  take(key: string): boolean {
    const t = this.now();
    const b = this.buckets.get(key) ?? { tokens: this.capacity, updated: t };
    b.tokens = Math.min(this.capacity, b.tokens + (t - b.updated) * this.refillPerMs);
    b.updated = t;
    const ok = b.tokens >= 1;
    if (ok) b.tokens -= 1;
    this.buckets.set(key, b);
    if (this.buckets.size > 50_000) this.sweep(t);
    return ok;
  }

  private sweep(t: number) {
    for (const [k, b] of this.buckets) if (t - b.updated > 10 * 60_000) this.buckets.delete(k);
  }
}
