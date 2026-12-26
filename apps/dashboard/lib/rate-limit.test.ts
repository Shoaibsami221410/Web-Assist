import { afterEach, describe, expect, it, vi } from "vitest";
import { takeRateLimit } from "./rate-limit";

describe("dashboard rate limiting", () => {
  afterEach(() => {
    vi.unstubAllEnvs();
  });

  it("uses a process-local bucket during development", async () => {
    vi.stubEnv("NODE_ENV", "development");
    vi.stubEnv("REDIS_URL", "");

    expect(await takeRateLimit("user-a", 1)).toBe(true);
    expect(await takeRateLimit("user-a", 1)).toBe(false);
    expect(await takeRateLimit("user-b", 1)).toBe(true);
  });

  it("fails closed in production when Redis is not configured", async () => {
    vi.stubEnv("NODE_ENV", "production");
    vi.stubEnv("REDIS_URL", "");

    await expect(takeRateLimit("user-a", 1)).rejects.toThrow(
      "REDIS_URL is required for production distributed rate limiting",
    );
  });
});
