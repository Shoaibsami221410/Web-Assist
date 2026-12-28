import type { DataStore } from "@webassist/database";
import type { BillingCycle, BillingTransaction, Organization, PlanId, Subscription } from "@webassist/types";
import {
  addBillingCycle,
  endOfBillingPeriod,
  getPaymentProviderReadiness,
  getPlan,
  isSandboxBillingEnabled,
  PLANS,
  startOfBillingPeriod,
  type PaymentProviderReadiness,
  type Plan,
} from "@webassist/core";

export interface BillingUsageSnapshot {
  aiMessagesUsed: number;
  aiMessagesLimit: number;
  websitesUsed: number;
  websitesLimit: number;
  teamMembersUsed: number;
  teamMembersLimit: number;
  periodStart: string;
  periodEnd: string;
}

export interface BillingProviderSnapshot {
  readiness: PaymentProviderReadiness;
  effectiveMode: "sslcommerz" | "stripe" | "sandbox" | "unconfigured";
  sandboxEnabled: boolean;
}

export interface BillingSnapshot {
  organization: Organization;
  plan: Plan;
  subscription: Subscription | null;
  usage: BillingUsageSnapshot;
  provider: BillingProviderSnapshot;
  plans: Plan[];
  transactions: BillingTransaction[];
}

export function resolveBillingProvider(
  env: Record<string, string | undefined> = process.env,
): BillingProviderSnapshot {
  const readiness = getPaymentProviderReadiness(env);
  const sandboxEnabled = isSandboxBillingEnabled(env);

  let effectiveMode: BillingProviderSnapshot["effectiveMode"] = "unconfigured";
  if (readiness.state === "ready") {
    if (readiness.providerId === "sslcommerz") effectiveMode = "sslcommerz";
    else if (readiness.providerId === "stripe") effectiveMode = "stripe";
    else if (readiness.providerId === "sandbox") effectiveMode = "sandbox";
  } else if (sandboxEnabled) {
    effectiveMode = "sandbox";
  }

  return { readiness, effectiveMode, sandboxEnabled };
}

export async function getBillingSnapshot(
  store: DataStore,
  organizationId: string,
  env: Record<string, string | undefined> = process.env,
): Promise<BillingSnapshot | null> {
  const periodStart = startOfBillingPeriod();
  const periodEnd = endOfBillingPeriod();

  const [organization, subscription, aiMessagesUsed, websites, teamMembersUsed, invitations, transactions] = await Promise.all([
    store.getOrganization(organizationId),
    store.getSubscription(organizationId),
    store.countBillableMessages(organizationId, periodStart),
    store.listWebsites(organizationId),
    store.countOrganizationMembers(organizationId),
    store.listTeamInvitations(organizationId),
    store.listBillingTransactions(organizationId, 20),
  ]);

  if (!organization) return null;
  const plan = getPlan(organization.planId);
  const pendingInviteCount = invitations.filter((inv) => inv.status === "pending").length;

  return {
    organization,
    plan,
    subscription,
    usage: {
      aiMessagesUsed,
      aiMessagesLimit: plan.aiMessagesPerMonth,
      websitesUsed: websites.length,
      websitesLimit: plan.websites,
      teamMembersUsed: Math.max(1, teamMembersUsed) + pendingInviteCount,
      teamMembersLimit: plan.teamMembers,
      periodStart: periodStart.toISOString(),
      periodEnd: periodEnd.toISOString(),
    },
    provider: resolveBillingProvider(env),
    plans: Object.values(PLANS),
    transactions,
  };
}

export async function activatePlanSubscription(
  store: DataStore,
  input: {
    organizationId: string;
    planId: PlanId;
    billingCycle: BillingCycle;
    providerId: string;
    transactionId?: string;
    providerReference?: string | null;
    actorId?: string | null;
  },
): Promise<{ organization: Organization; subscription: Subscription; transaction: BillingTransaction | null }> {
  const now = new Date();
  const periodStart = now.toISOString();
  const periodEnd = addBillingCycle(now, input.billingCycle).toISOString();

  const organization = await store.updateOrganizationPlan(input.organizationId, input.planId);
  if (!organization) {
    throw new Error("Organization not found");
  }

  const subscription = await store.upsertSubscription(input.organizationId, {
    planId: input.planId,
    billingCycle: input.billingCycle,
    status: "active",
    providerId: input.providerId,
    providerSubscriptionId: input.providerReference ?? null,
    currentPeriodStart: periodStart,
    currentPeriodEnd: periodEnd,
    cancelAtPeriodEnd: false,
  });

  let transaction: BillingTransaction | null = null;
  if (input.transactionId) {
    transaction = await store.updateBillingTransactionStatus(input.organizationId, input.transactionId, "paid", {
      paidAt: periodStart,
      ...(input.providerReference ? { providerReference: input.providerReference } : {}),
    });
  }

  await store.audit({
    organizationId: input.organizationId,
    actorId: input.actorId ?? null,
    action: "billing.plan_activated",
    resource: subscription.id,
    metadata: {
      planId: input.planId,
      billingCycle: input.billingCycle,
      providerId: input.providerId,
      transactionId: input.transactionId ?? null,
    },
  });

  return { organization, subscription, transaction };
}

export async function downgradeToFreePlan(
  store: DataStore,
  input: { organizationId: string; actorId?: string | null },
): Promise<
  | { ok: true; organization: Organization; subscription: Subscription; transaction: BillingTransaction }
  | { ok: false; code: "WEBSITES_EXCEED_FREE_LIMIT"; message: string; currentWebsites: number; freeLimit: number }
> {
  const websites = await store.listWebsites(input.organizationId);
  const freeLimit = PLANS.free.websites;
  if (websites.length > freeLimit) {
    return {
      ok: false,
      code: "WEBSITES_EXCEED_FREE_LIMIT",
      message: `You currently have ${websites.length} websites. Remove ${websites.length - freeLimit} website${websites.length - freeLimit === 1 ? "" : "s"} before switching to the Free plan (limit: ${freeLimit}).`,
      currentWebsites: websites.length,
      freeLimit,
    };
  }

  const now = new Date();
  const periodStart = startOfBillingPeriod(now).toISOString();
  const periodEnd = endOfBillingPeriod(now).toISOString();

  const organization = await store.updateOrganizationPlan(input.organizationId, "free");
  if (!organization) {
    throw new Error("Organization not found");
  }

  const subscription = await store.upsertSubscription(input.organizationId, {
    planId: "free",
    billingCycle: "monthly",
    status: "active",
    providerId: null,
    currentPeriodStart: periodStart,
    currentPeriodEnd: periodEnd,
    cancelAtPeriodEnd: false,
  });

  const transaction = await store.createBillingTransaction(input.organizationId, {
    planId: "free",
    billingCycle: "monthly",
    amountBdt: 0,
    currency: "BDT",
    providerId: "system",
    status: "paid",
    description: "Switched to Free plan",
    paidAt: now.toISOString(),
  });

  await store.audit({
    organizationId: input.organizationId,
    actorId: input.actorId ?? null,
    action: "billing.plan_downgraded",
    resource: subscription.id,
    metadata: { planId: "free" },
  });

  return { ok: true, organization, subscription, transaction };
}
