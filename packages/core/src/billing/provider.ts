export interface PaymentProviderDefinition {
  id: string;
  label?: string;
  requiredEnvironmentVariables: readonly string[];
}

export type PaymentProviderReadiness =
  | { state: "not-selected" }
  | { state: "invalid"; providerId: string }
  | { state: "unsupported"; providerId: string }
  | { state: "missing-credentials"; providerId: string; missing: string[] }
  | { state: "ready"; providerId: string };

const providers = new Map<string, PaymentProviderDefinition>();

export function registerPaymentProvider(definition: PaymentProviderDefinition) {
  if (!/^[a-z0-9][a-z0-9-]{0,31}$/.test(definition.id)) {
    throw new Error("Payment provider IDs must be lowercase slugs");
  }
  if (providers.has(definition.id)) throw new Error(`Payment provider "${definition.id}" is already registered`);
  providers.set(definition.id, definition);
}

export function unregisterPaymentProvider(id: string) {
  providers.delete(id);
}

export function getPaymentProviderDefinition(id: string): PaymentProviderDefinition | undefined {
  return providers.get(id);
}

export function listPaymentProviders(): PaymentProviderDefinition[] {
  return [...providers.values()];
}

export function getPaymentProviderReadiness(
  env: Record<string, string | undefined> = process.env,
): PaymentProviderReadiness {
  const providerId = env.PAYMENT_PROVIDER?.trim().toLowerCase();
  if (!providerId) return { state: "not-selected" };
  if (!/^[a-z0-9][a-z0-9-]{0,31}$/.test(providerId)) return { state: "invalid", providerId };

  const provider = providers.get(providerId);
  if (!provider) return { state: "unsupported", providerId };

  const missing = provider.requiredEnvironmentVariables.filter((key) => !env[key]?.trim());
  if (missing.length) return { state: "missing-credentials", providerId, missing };
  return { state: "ready", providerId };
}

export function isSandboxBillingEnabled(env: Record<string, string | undefined> = process.env): boolean {
  const readiness = getPaymentProviderReadiness(env);
  if (readiness.state === "ready" && readiness.providerId === "sandbox") return true;
  return readiness.state === "not-selected" && env.NODE_ENV !== "production";
}

// Built-in native payment adapters (no dynamic code downloads).
registerPaymentProvider({
  id: "sandbox",
  label: "Sandbox (Test Checkout)",
  requiredEnvironmentVariables: [],
});

registerPaymentProvider({
  id: "sslcommerz",
  label: "SSLCommerz (BDT)",
  requiredEnvironmentVariables: ["SSLCOMMERZ_STORE_ID", "SSLCOMMERZ_STORE_PASSWORD"],
});

registerPaymentProvider({
  id: "stripe",
  label: "Stripe",
  requiredEnvironmentVariables: ["STRIPE_SECRET_KEY", "STRIPE_WEBHOOK_SECRET"],
});
