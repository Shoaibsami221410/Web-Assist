import { afterEach, describe, expect, it } from "vitest";
import { getPaymentProviderReadiness, registerPaymentProvider, unregisterPaymentProvider } from "./provider";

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
});
