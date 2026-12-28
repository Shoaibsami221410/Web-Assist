import { describe, expect, it } from "vitest";
import {
  addBillingCycle,
  endOfBillingPeriod,
  getEffectiveMonthlyPriceBdt,
  getPlan,
  getPlanPriceBdt,
  getRequiredPlanForFeature,
  hasPlanFeature,
  isPlanUpgrade,
  PLANS,
  startOfBillingPeriod,
} from "./plans";

describe("billing plans and entitlements", () => {
  it("falls back safely to the free plan for unknown or missing plan IDs", () => {
    expect(getPlan(undefined).id).toBe("free");
    expect(getPlan(null).id).toBe("free");
    expect(getPlan("growth").id).toBe("growth");
  });

  it("enforces tiered feature entitlements accurately", () => {
    expect(hasPlanFeature("free", "websiteCrawling")).toBe(false);
    expect(hasPlanFeature("free", "fileUpload")).toBe(false);
    expect(hasPlanFeature("free", "humanHandover")).toBe(false);
    expect(PLANS.free.maxUrlSourcesPerWebsite).toBe(1);

    expect(hasPlanFeature("starter", "websiteCrawling")).toBe(true);
    expect(hasPlanFeature("starter", "fileUpload")).toBe(true);
    expect(hasPlanFeature("starter", "humanHandover")).toBe(false);
    expect(PLANS.starter.maxUrlSourcesPerWebsite).toBeNull();

    expect(hasPlanFeature("growth", "humanHandover")).toBe(true);
    expect(hasPlanFeature("growth", "advancedAnalytics")).toBe(true);

    expect(getRequiredPlanForFeature("websiteCrawling").id).toBe("starter");
    expect(getRequiredPlanForFeature("humanHandover").id).toBe("growth");
  });

  it("computes monthly and discounted annual BDT pricing", () => {
    expect(getPlanPriceBdt("free", "monthly")).toBe(0);
    expect(getPlanPriceBdt("free", "annual")).toBe(0);
    expect(getPlanPriceBdt("starter", "monthly")).toBe(499);
    expect(getPlanPriceBdt("starter", "annual")).toBe(4790);
    expect(getEffectiveMonthlyPriceBdt("starter", "annual")).toBe(399);
    expect(isPlanUpgrade("free", "starter")).toBe(true);
    expect(isPlanUpgrade("growth", "starter")).toBe(false);
  });

  it("computes UTC billing period boundaries and cycle additions", () => {
    const sample = new Date("2026-12-28T14:00:00.000Z");
    expect(startOfBillingPeriod(sample).toISOString()).toBe("2026-12-01T00:00:00.000Z");
    expect(endOfBillingPeriod(sample).toISOString()).toBe("2027-01-01T00:00:00.000Z");
    expect(addBillingCycle(sample, "monthly").toISOString()).toBe("2027-01-28T14:00:00.000Z");
    expect(addBillingCycle(sample, "annual").toISOString()).toBe("2027-12-28T14:00:00.000Z");
  });
});
