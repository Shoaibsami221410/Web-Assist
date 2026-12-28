import { createHash } from "node:crypto";
import IORedis from "ioredis";
import { MemoryRateLimiter } from "@webassist/core";

const memoryLimiters = new Map<number, MemoryRateLimiter>();
const globalState = globalThis as typeof globalThis & { __webassistRateLimitRedis?: IORedis };

const consumeTokenScript = `
local now = tonumber(ARGV[1])
local capacity = tonumber(ARGV[2])
local refill = tonumber(ARGV[3])
local tokens = tonumber(redis.call('HGET', KEYS[1], 'tokens'))
local updated = tonumber(redis.call('HGET', KEYS[1], 'updated'))
if not tokens or not updated then
  tokens = capacity
  updated = now
end
tokens = math.min(capacity, tokens + math.max(0, now - updated) * refill)
local allowed = 0
if tokens >= 1 then
  tokens = tokens - 1
  allowed = 1
end
redis.call('HSET', KEYS[1], 'tokens', tokens, 'updated', now)
redis.call('PEXPIRE', KEYS[1], 600000)
return allowed
`;

function getRedisClient() {
  if (!process.env.REDIS_URL) {
    if (process.env.NODE_ENV === "production" && process.env.ALLOW_IN_MEMORY_RATE_LIMIT !== "true") {
      throw new Error("REDIS_URL is required for production distributed rate limiting");
    }
    return null;
  }
  if (!globalState.__webassistRateLimitRedis) {
    globalState.__webassistRateLimitRedis = new IORedis(process.env.REDIS_URL, {
      connectTimeout: 3000,
      maxRetriesPerRequest: 1,
      lazyConnect: true,
    });
  }
  return globalState.__webassistRateLimitRedis;
}

export async function takeRateLimit(key: string, capacity: number): Promise<boolean> {
  if (!Number.isInteger(capacity) || capacity < 1) {
    throw new Error("Rate-limit capacity must be a positive integer");
  }
  const redis = getRedisClient();
  if (!redis) {
    let limiter = memoryLimiters.get(capacity);
    if (!limiter) {
      limiter = MemoryRateLimiter.perMinute(capacity);
      memoryLimiters.set(capacity, limiter);
    }
    return limiter.take(key);
  }

  const digest = createHash("sha256").update(key).digest("hex");
  const allowed = await redis.eval(
    consumeTokenScript,
    1,
    `webassist:ratelimit:${digest}`,
    Date.now(),
    capacity,
    capacity / 60_000,
  );
  return Number(allowed) === 1;
}
