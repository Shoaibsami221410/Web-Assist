import { describe, expect, it } from "vitest";
import { configFromEnv } from "./config";

describe("production config", () => {
  it("requires a strong session secret when serving production traffic", () => {
    expect(() => configFromEnv({ NODE_ENV: "production" })).toThrow("SESSION_JWT_SECRET");
  });

  it("does not require runtime secrets while generating a production build", () => {
    expect(() => configFromEnv({
      NODE_ENV: "production",
      NEXT_PHASE: "phase-production-build",
    })).not.toThrow();
  });
});
