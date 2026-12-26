import type { PlanId } from "@webassist/types";

export interface Plan {
  id: PlanId;
  name: string;
  priceBdt: number;
  websites: number;
  aiMessagesPerMonth: number;
  teamMembers: number;
  features: string[];
}

/** Illustrative plans from the blueprint. These are hypotheses to validate, not researched market prices. */
export const PLANS: Record<PlanId, Plan> = {
  free: { id: "free", name: "Free", priceBdt: 0, websites: 1, aiMessagesPerMonth: 100, teamMembers: 1, features: ["Basic widget", "WebAssist branding", "FAQ + 1 URL source"] },
  starter: { id: "starter", name: "Starter", priceBdt: 499, websites: 1, aiMessagesPerMonth: 1000, teamMembers: 2, features: ["Website crawling", "PDF upload", "Conversation history"] },
  growth: { id: "growth", name: "Growth", priceBdt: 1499, websites: 3, aiMessagesPerMonth: 5000, teamMembers: 5, features: ["Human handover", "Analytics", "Unanswered-question insights"] },
  business: { id: "business", name: "Business", priceBdt: 3999, websites: 10, aiMessagesPerMonth: 20000, teamMembers: 20, features: ["Integrations", "API access", "Advanced controls"] },
};

export const startOfBillingPeriod = (now = new Date()) => new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), 1));
