import type { BillingCycle, PlanFeatureKey, PlanId } from "@webassist/types";

export interface PlanEntitlements {
  websiteCrawling: boolean;
  fileUpload: boolean;
  humanHandover: boolean;
  advancedAnalytics: boolean;
  removeBranding: boolean;
  apiAccess: boolean;
  advancedControls: boolean;
}

export interface Plan {
  id: PlanId;
  name: string;
  tagline: string;
  priceBdt: number;
  annualPriceBdt: number;
  websites: number;
  aiMessagesPerMonth: number;
  /** Maximum individual URL sources per website. `null` means unlimited. */
  maxUrlSourcesPerWebsite: number | null;
  teamMembers: number;
  popular?: boolean;
  entitlements: PlanEntitlements;
  features: string[];
}

export const PLAN_ORDER: readonly PlanId[] = ["free", "starter", "growth", "business"];

export const ANNUAL_DISCOUNT_PERCENT = 20;

export const PLANS: Record<PlanId, Plan> = {
  free: {
    id: "free",
    name: "Free",
    tagline: "Try WebAssist AI on one site with zero commitment.",
    priceBdt: 0,
    annualPriceBdt: 0,
    websites: 1,
    aiMessagesPerMonth: 100,
    maxUrlSourcesPerWebsite: 1,
    teamMembers: 1,
    entitlements: {
      websiteCrawling: false,
      fileUpload: false,
      humanHandover: false,
      advancedAnalytics: false,
      removeBranding: false,
      apiAccess: false,
      advancedControls: false,
    },
    features: [
      "Embeddable chat widget",
      "FAQs + 1 URL source per site",
      "Conversation inbox",
      "WebAssist branding",
    ],
  },
  starter: {
    id: "starter",
    name: "Starter",
    tagline: "For growing stores automating everyday customer support.",
    priceBdt: 499,
    annualPriceBdt: 4790,
    websites: 1,
    aiMessagesPerMonth: 1000,
    maxUrlSourcesPerWebsite: null,
    teamMembers: 2,
    entitlements: {
      websiteCrawling: true,
      fileUpload: true,
      humanHandover: false,
      advancedAnalytics: false,
      removeBranding: true,
      apiAccess: false,
      advancedControls: false,
    },
    features: [
      "Everything in Free",
      "Multi-page website crawling",
      "File & document uploads",
      "Custom branding (no badge)",
    ],
  },
  growth: {
    id: "growth",
    name: "Growth",
    tagline: "For active teams needing live handover and gap insights.",
    priceBdt: 1499,
    annualPriceBdt: 14390,
    websites: 3,
    aiMessagesPerMonth: 5000,
    maxUrlSourcesPerWebsite: null,
    teamMembers: 5,
    popular: true,
    entitlements: {
      websiteCrawling: true,
      fileUpload: true,
      humanHandover: true,
      advancedAnalytics: true,
      removeBranding: true,
      apiAccess: false,
      advancedControls: false,
    },
    features: [
      "Everything in Starter",
      "Human handover & live replies",
      "Support analytics & gap insights",
      "Up to 3 websites",
    ],
  },
  business: {
    id: "business",
    name: "Business",
    tagline: "High-volume automation across multiple brands and sites.",
    priceBdt: 3999,
    annualPriceBdt: 38390,
    websites: 10,
    aiMessagesPerMonth: 20000,
    maxUrlSourcesPerWebsite: null,
    teamMembers: 20,
    entitlements: {
      websiteCrawling: true,
      fileUpload: true,
      humanHandover: true,
      advancedAnalytics: true,
      removeBranding: true,
      apiAccess: true,
      advancedControls: true,
    },
    features: [
      "Everything in Growth",
      "API access & scoped keys",
      "Advanced workspace controls",
      "Up to 10 websites & 20 seats",
    ],
  },
};

export function getPlan(planId: PlanId | null | undefined): Plan {
  if (planId && planId in PLANS) return PLANS[planId];
  return PLANS.free;
}

export function getPlanPriceBdt(planId: PlanId, cycle: BillingCycle = "monthly"): number {
  const plan = getPlan(planId);
  return cycle === "annual" ? plan.annualPriceBdt : plan.priceBdt;
}

export function getEffectiveMonthlyPriceBdt(planId: PlanId, cycle: BillingCycle = "monthly"): number {
  const plan = getPlan(planId);
  if (cycle === "monthly") return plan.priceBdt;
  return Math.round(plan.annualPriceBdt / 12);
}

export function hasPlanFeature(planId: PlanId | null | undefined, feature: PlanFeatureKey): boolean {
  return getPlan(planId).entitlements[feature];
}

export function getRequiredPlanForFeature(feature: PlanFeatureKey): Plan {
  for (const id of PLAN_ORDER) {
    if (PLANS[id].entitlements[feature]) return PLANS[id];
  }
  return PLANS.business;
}

export function isPlanUpgrade(from: PlanId, to: PlanId): boolean {
  return PLAN_ORDER.indexOf(to) > PLAN_ORDER.indexOf(from);
}

export const startOfBillingPeriod = (now = new Date()) =>
  new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), 1));

export const endOfBillingPeriod = (now = new Date()) =>
  new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() + 1, 1));

export function addBillingCycle(from: Date, cycle: BillingCycle): Date {
  const next = new Date(from.getTime());
  if (cycle === "annual") {
    next.setUTCFullYear(next.getUTCFullYear() + 1);
  } else {
    next.setUTCMonth(next.getUTCMonth() + 1);
  }
  return next;
}
