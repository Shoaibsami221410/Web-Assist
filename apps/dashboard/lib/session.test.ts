import { afterEach, describe, expect, it, vi } from "vitest";
import { getDashboardSession, getDemoSession } from "./session";

describe("dashboard demo session", () => {
  afterEach(() => vi.unstubAllEnvs());

  it("is unavailable in production", () => {
    vi.stubEnv("NODE_ENV", "production");

    expect(() => getDemoSession()).toThrow("disabled in production");
  });

  it("remains available in local development", () => {
    vi.stubEnv("NODE_ENV", "development");

    expect(getDemoSession().role).toBe("owner");
  });

  it("does not create a production session when Supabase is not configured", async () => {
    vi.stubEnv("NODE_ENV", "production");
    vi.stubEnv("NEXT_PUBLIC_SUPABASE_URL", "");
    vi.stubEnv("NEXT_PUBLIC_SUPABASE_ANON_KEY", "");

    await expect(getDashboardSession()).resolves.toBeNull();
  });
});
