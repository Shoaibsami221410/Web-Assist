import { afterEach, describe, expect, it } from "vitest";
import {
  getPaymentProviderReadiness,
  isSandboxBillingEnabled,
  registerPaymentProvider,
  unregisterPaymentProvider,
} from "./provider";

describe("payment provider activation", () => {
  afterEach(() => unregisterPaymentProvider("activation-test"));

  it("does not fetch or enable a provider that is not built into the app", () => {
    expect(getPaymentProviderReadiness({ PAYMENT_PROVIDER: "external-provider" })).toEqual({
      state: "unsupported",
      providerId: "external-provider",
    });
  });

  it("enables a built-in adapter only when its required server credentials are present", () => {
    registerPaymentProvider({
      id: "activation-test",
      requiredEnvironmentVariables: ["PAYMENT_TEST_SECRET"],
    });

    expect(getPaymentProviderReadiness({ PAYMENT_PROVIDER: "activation-test" })).toEqual({
      state: "missing-credentials",
      providerId: "activation-test",
      missing: ["PAYMENT_TEST_SECRET"],
    });
    expect(getPaymentProviderReadiness({
      PAYMENT_PROVIDER: "activation-test",
      PAYMENT_TEST_SECRET: "server-only-secret",
    })).toEqual({
      state: "ready",
      providerId: "activation-test",
    });
  });

  it("includes native sandbox and sslcommerz adapters", () => {
    expect(getPaymentProviderReadiness({ PAYMENT_PROVIDER: "sandbox" })).toEqual({
      state: "ready",
      providerId: "sandbox",
    });
    expect(getPaymentProviderReadiness({ PAYMENT_PROVIDER: "sslcommerz" })).toEqual({
      state: "missing-credentials",
      providerId: "sslcommerz",
      missing: ["SSLCOMMERZ_STORE_ID", "SSLCOMMERZ_STORE_PASSWORD"],
    });
    expect(getPaymentProviderReadiness({
      PAYMENT_PROVIDER: "sslcommerz",
      SSLCOMMERZ_STORE_ID: "store123",
      SSLCOMMERZ_STORE_PASSWORD: "secret",
    })).toEqual({
      state: "ready",
      providerId: "sslcommerz",
    });
    expect(isSandboxBillingEnabled({ NODE_ENV: "production" })).toBe(false);
    expect(isSandboxBillingEnabled({ NODE_ENV: "development" })).toBe(true);
    expect(isSandboxBillingEnabled({ NODE_ENV: "production", PAYMENT_PROVIDER: "sandbox" })).toBe(true);
  });
});
