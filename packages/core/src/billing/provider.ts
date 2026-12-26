export interface PaymentProviderDefinition {
  id: string;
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

export function getPaymentProviderReadiness(env: Record<string, string | undefined> = process.env): PaymentProviderReadiness {
  const providerId = env.PAYMENT_PROVIDER?.trim().toLowerCase();
  if (!providerId) return { state: "not-selected" };
  if (!/^[a-z0-9][a-z0-9-]{0,31}$/.test(providerId)) return { state: "invalid", providerId };

  const provider = providers.get(providerId);
  if (!provider) return { state: "unsupported", providerId };

  const missing = provider.requiredEnvironmentVariables.filter(key => !env[key]?.trim());
  if (missing.length) return { state: "missing-credentials", providerId, missing };
  return { state: "ready", providerId };
}
