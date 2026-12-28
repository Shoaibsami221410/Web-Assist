"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import {
  CheckCircle,
  CreditCard,
  Globe,
  Info,
  Receipt,
  Sparkle,
  Users,
  WarningCircle,
  X,
  ChatCircleDots,
} from "@phosphor-icons/react";
import type { BillingCycle, BillingTransaction, PlanId, Role } from "@webassist/types";
import type { BillingSnapshot } from "../lib/billing";
import { PlanFeaturesHub } from "./plan-features-hub";

interface Props {
  initialSnapshot: BillingSnapshot;
  userRole: Role;
  paymentBanner?: string | null;
}

const PLAN_ORDER: PlanId[] = ["free", "starter", "growth", "business"];

function formatDate(iso: string) {
  return new Intl.DateTimeFormat("en", {
    day: "numeric",
    month: "short",
    year: "numeric",
  }).format(new Date(iso));
}

function formatBdt(amount: number) {
  return `৳${amount.toLocaleString("en-US")}`;
}

function statusPillClasses(status: BillingTransaction["status"]) {
  switch (status) {
    case "paid":
      return "border-[#34D399]/40 bg-[#34D399]/10 text-[#34D399]";
    case "pending":
      return "border-[#FBBF24]/40 bg-[#FBBF24]/10 text-[#FBBF24]";
    case "failed":
      return "border-[#F87171]/40 bg-[#F87171]/10 text-[#F87171]";
    case "canceled":
    case "refunded":
    default:
      return "border-[#313131] bg-[#272727] text-[#A1A1AA]";
  }
}

export function BillingManager({ initialSnapshot, userRole, paymentBanner }: Props) {
  const router = useRouter();
  const [snapshot, setSnapshot] = useState<BillingSnapshot>(initialSnapshot);
  const [billingCycle, setBillingCycle] = useState<BillingCycle>(
    initialSnapshot.subscription?.billingCycle ?? "monthly",
  );
  const [loadingPlan, setLoadingPlan] = useState<PlanId | null>(null);
  const [cancelLoading, setCancelLoading] = useState(false);
  const [sandboxTx, setSandboxTx] = useState<BillingTransaction | null>(null);
  const [sandboxSubmitting, setSandboxSubmitting] = useState(false);
  const [feedback, setFeedback] = useState<{ tone: "success" | "error" | "info"; text: string } | null>(
    paymentBanner === "success"
      ? { tone: "success", text: "Payment verified and your plan is now active." }
      : paymentBanner === "canceled"
        ? { tone: "info", text: "Checkout was canceled. Your current plan has not changed." }
        : paymentBanner === "failed" || paymentBanner === "verification_failed"
          ? { tone: "error", text: "Payment could not be completed or verified. Please try again." }
          : null,
  );

  const canManageBilling = userRole === "owner" || userRole === "admin";
  const currentPlanId = snapshot.organization.planId;
  const currentPlan = snapshot.plan;
  const currentSub = snapshot.subscription;
  const { usage, provider, plans, transactions } = snapshot;

  const messagePct = Math.min(100, Math.round((usage.aiMessagesUsed / Math.max(1, usage.aiMessagesLimit)) * 100));
  const websitePct = Math.min(100, Math.round((usage.websitesUsed / Math.max(1, usage.websitesLimit)) * 100));
  const seatPct = Math.min(100, Math.round((usage.teamMembersUsed / Math.max(1, usage.teamMembersLimit)) * 100));

  async function refreshSnapshot() {
    const res = await fetch("/api/billing", { cache: "no-store" });
    if (res.ok) {
      const next = (await res.json()) as BillingSnapshot;
      setSnapshot(next);
    }
    router.refresh();
  }

  async function handleSelectPlan(planId: PlanId) {
    if (!canManageBilling) return;
    setFeedback(null);
    setLoadingPlan(planId);
    try {
      const res = await fetch("/api/billing/checkout", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ planId, billingCycle }),
      });
      const data = await res.json();
      if (!res.ok) {
        setFeedback({ tone: "error", text: data.error ?? "Could not start plan change." });
        return;
      }

      if (data.mode === "redirect" && data.checkoutUrl) {
        window.location.href = data.checkoutUrl;
        return;
      }

      if (data.mode === "sandbox" && data.transaction) {
        setSandboxTx(data.transaction as BillingTransaction);
        await refreshSnapshot();
        return;
      }

      if (data.mode === "instant") {
        setFeedback({ tone: "success", text: "Your workspace has been switched to the Free plan." });
        await refreshSnapshot();
      }
    } catch {
      setFeedback({ tone: "error", text: "Network error while contacting billing service." });
    } finally {
      setLoadingPlan(null);
    }
  }

  async function handleSandboxConfirm(outcome: "paid" | "canceled" | "failed") {
    if (!sandboxTx) return;
    setSandboxSubmitting(true);
    setFeedback(null);
    try {
      const res = await fetch("/api/billing/sandbox/confirm", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ transactionId: sandboxTx.id, outcome }),
      });
      const data = await res.json();
      if (!res.ok) {
        setFeedback({ tone: "error", text: data.error ?? "Could not confirm sandbox checkout." });
        return;
      }
      setSandboxTx(null);
      if (outcome === "paid") {
        setFeedback({
          tone: "success",
          text: `Sandbox payment succeeded! Your workspace is now on the ${sandboxTx.planId.charAt(0).toUpperCase() + sandboxTx.planId.slice(1)} plan.`,
        });
      } else if (outcome === "canceled") {
        setFeedback({ tone: "info", text: "Sandbox checkout canceled. Your plan was not changed." });
      } else {
        setFeedback({ tone: "error", text: "Simulated payment failure recorded in billing history." });
      }
      await refreshSnapshot();
    } catch {
      setFeedback({ tone: "error", text: "Network error while confirming sandbox payment." });
    } finally {
      setSandboxSubmitting(false);
    }
  }

  async function handleToggleCancel(cancelAtPeriodEnd: boolean) {
    if (!canManageBilling) return;
    setCancelLoading(true);
    setFeedback(null);
    try {
      const res = await fetch("/api/billing/cancel", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ cancelAtPeriodEnd }),
      });
      const data = await res.json();
      if (!res.ok) {
        setFeedback({ tone: "error", text: data.error ?? "Could not update subscription." });
        return;
      }
      setFeedback({
        tone: "info",
        text: cancelAtPeriodEnd
          ? "Your subscription will cancel at the end of the current billing period."
          : "Auto-renewal has been resumed for your subscription.",
      });
      await refreshSnapshot();
    } catch {
      setFeedback({ tone: "error", text: "Network error while updating subscription." });
    } finally {
      setCancelLoading(false);
    }
  }

  const providerNotice =
    provider.effectiveMode === "sslcommerz"
      ? {
          title: "SSLCommerz checkout active",
          body: "Secure BDT payments via bKash, Nagad, Visa, and Mastercard are enabled for instant plan upgrades.",
          accent: "border-[#34D399]/40 bg-[#0D1A14]",
          badge: "text-[#34D399]",
        }
      : provider.effectiveMode === "sandbox"
        ? {
            title: "Sandbox checkout mode",
            body: "No live payment gateway is connected yet. You can test full plan upgrades, downgrades, and invoice history safely in sandbox mode—no real money is charged.",
            accent: "border-[#FBBF24]/40 bg-[#131209]",
            badge: "text-[#FBBF24]",
          }
        : {
            title: "Online checkout is paused",
            body: "Live payment credentials are not configured in this environment yet. You can continue using the Free plan while payment gateway setup is completed.",
            accent: "border-[#FBBF24]/40 bg-[#131209]",
            badge: "text-[#FBBF24]",
          };

  return (
    <div className="grid gap-8">
      {/* Feedback toast / banner */}
      {feedback ? (
        <div
          role="status"
          aria-live="polite"
          className={`rounded-2xl border p-4 flex items-center justify-between gap-4 ${
            feedback.tone === "success"
              ? "border-[#34D399]/40 bg-[#0D1A14] text-[#34D399]"
              : feedback.tone === "error"
                ? "border-[#F87171]/40 bg-[#1C1111] text-[#F87171]"
                : "border-[#E8C547]/40 bg-[#131209] text-[#E8C547]"
          }`}
        >
          <p className="caption-1 m-0">{feedback.text}</p>
          <button
            type="button"
            onClick={() => setFeedback(null)}
            aria-label="Dismiss notification"
            className="text-current opacity-70 hover:opacity-100"
          >
            <X size={16} />
          </button>
        </div>
      ) : null}

      {/* Current Plan & Resource Usage */}
      <section aria-label="Current plan and usage" className="grid gap-4 lg:grid-cols-3">
        {/* Card 1: Monthly AI Messages */}
        <article className="rounded-3xl border border-[#313131] bg-[#181818] p-6 flex flex-col justify-between gap-4">
          <div className="flex items-start justify-between gap-3">
            <div>
              <p className="caption-3 uppercase tracking-wider text-[#A1A1AA]">Monthly AI messages</p>
              <p className="heading-4 font-mono mt-2 text-[#FFFFFF]">
                {usage.aiMessagesUsed.toLocaleString()}
                <span className="body-5 text-[#A1A1AA] font-normal"> / {usage.aiMessagesLimit.toLocaleString()}</span>
              </p>
            </div>
            <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-[#313131] bg-[#131209] text-[#E8C547]">
              <ChatCircleDots size={20} weight="regular" aria-hidden="true" />
            </span>
          </div>
          <div>
            <div className="h-2 w-full overflow-hidden rounded-full bg-[#272727]">
              <div
                className={`h-full rounded-full transition-all duration-300 ${
                  messagePct >= 90 ? "bg-[#F87171]" : messagePct >= 75 ? "bg-[#FBBF24]" : "bg-[#E8C547]"
                }`}
                style={{ width: `${messagePct}%` }}
              />
            </div>
            <p className="caption-4 mt-2 text-[#A1A1AA]">
              {currentPlanId === "free"
                ? "Free monthly allowance · Human replies & errors never count."
                : "Included monthly quota · Human replies & errors never count."}
            </p>
            <p className="caption-5 font-mono mt-1 text-[#71717A]">
              Resets on {formatDate(usage.periodEnd)}
            </p>
          </div>
        </article>

        {/* Card 2: Websites */}
        <article className="rounded-3xl border border-[#313131] bg-[#181818] p-6 flex flex-col justify-between gap-4">
          <div className="flex items-start justify-between gap-3">
            <div>
              <p className="caption-3 uppercase tracking-wider text-[#A1A1AA]">Connected websites</p>
              <p className="heading-4 font-mono mt-2 text-[#FFFFFF]">
                {usage.websitesUsed}
                <span className="body-5 text-[#A1A1AA] font-normal"> / {usage.websitesLimit}</span>
              </p>
            </div>
            <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-[#313131] bg-[#131209] text-[#E8C547]">
              <Globe size={20} weight="regular" aria-hidden="true" />
            </span>
          </div>
          <div>
            <div className="h-2 w-full overflow-hidden rounded-full bg-[#272727]">
              <div
                className={`h-full rounded-full transition-all duration-300 ${
                  websitePct >= 100 ? "bg-[#FBBF24]" : "bg-[#34D399]"
                }`}
                style={{ width: `${websitePct}%` }}
              />
            </div>
            <p className="caption-4 mt-2 text-[#A1A1AA]">
              {usage.websitesUsed >= usage.websitesLimit
                ? "Website limit reached. Upgrade to connect more domains."
                : `${usage.websitesLimit - usage.websitesUsed} website slot${usage.websitesLimit - usage.websitesUsed === 1 ? "" : "s"} available on ${currentPlan.name}.`}
            </p>
          </div>
        </article>

        {/* Card 3: Active Plan & Team Seats */}
        <article className="rounded-3xl border border-[#E8C547]/40 bg-[#131209] p-6 flex flex-col justify-between gap-4">
          <div className="flex items-start justify-between gap-3">
            <div>
              <p className="caption-3 uppercase tracking-wider text-[#E8C547]">Active plan</p>
              <p className="heading-4 mt-2 text-[#FFFFFF]">{currentPlan.name}</p>
            </div>
            <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-[#E8C547]/30 bg-[#181818] text-[#E8C547]">
              <Users size={20} weight="regular" aria-hidden="true" />
            </span>
          </div>
          <div>
            <div className="flex items-center justify-between caption-2 text-[#A1A1AA]">
              <span>Team seats</span>
              <span className="font-mono text-[#FFFFFF]">
                {usage.teamMembersUsed} / {usage.teamMembersLimit}
              </span>
            </div>
            <div className="mt-1.5 h-2 w-full overflow-hidden rounded-full bg-[#272727]">
              <div className="h-full rounded-full bg-[#E8C547]" style={{ width: `${seatPct}%` }} />
            </div>
            <p className="caption-4 mt-2 text-[#A1A1AA]">
              Invite teammates and assign roles in the{" "}
              <a href="#plan-features" className="text-[#E8C547] hover:text-[#FFFFFF] underline underline-offset-2">
                Team &amp; features
              </a>{" "}
              panel below.
            </p>
            {currentSub && currentPlanId !== "free" ? (
              <div className="mt-3 flex flex-wrap items-center justify-between gap-2 border-t border-[#313131] pt-3">
                <span className="caption-5 font-mono text-[#A1A1AA]">
                  {currentSub.cancelAtPeriodEnd
                    ? `Ends ${formatDate(currentSub.currentPeriodEnd)}`
                    : `Renews ${formatDate(currentSub.currentPeriodEnd)}`}
                </span>
                {canManageBilling ? (
                  <button
                    type="button"
                    disabled={cancelLoading}
                    onClick={() => handleToggleCancel(!currentSub.cancelAtPeriodEnd)}
                    className="caption-4 text-[#E8C547] hover:text-[#FFFFFF] underline underline-offset-2 disabled:opacity-50"
                  >
                    {cancelLoading
                      ? "Saving..."
                      : currentSub.cancelAtPeriodEnd
                        ? "Resume plan"
                        : "Cancel renewal"}
                  </button>
                ) : null}
              </div>
            ) : null}
          </div>
        </article>
      </section>

      {/* Payment status callout */}
      <section aria-live="polite" className={`rounded-3xl border p-5 flex items-start gap-4 ${providerNotice.accent}`}>
        <span className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-lg border border-[#313131] bg-[#181818] ${providerNotice.badge}`}>
          <Info size={20} weight="regular" aria-hidden="true" />
        </span>
        <div className="min-w-0">
          <p className="title-3 text-[#FFFFFF]">{providerNotice.title}</p>
          <p className="body-6 mt-1 text-[#A1A1AA]">{providerNotice.body}</p>
        </div>
      </section>

      {/* Billing Cycle Toggle + Plans Header */}
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h2 className="heading-5 text-[#FFFFFF]">Choose the right plan</h2>
          <p className="caption-2 mt-1 text-[#A1A1AA]">
            Upgrade or downgrade anytime. Plan limits apply immediately.
          </p>
        </div>

        <div
          role="group"
          aria-label="Billing cycle"
          className="inline-flex items-center rounded-xl border border-[#313131] bg-[#181818] p-1"
        >
          <button
            type="button"
            onClick={() => setBillingCycle("monthly")}
            className={`rounded-lg px-4 py-2 caption-1 transition-colors ${
              billingCycle === "monthly" ? "bg-[#E8C547] text-[#000000] font-semibold" : "text-[#A1A1AA] hover:text-[#FFFFFF]"
            }`}
          >
            Monthly
          </button>
          <button
            type="button"
            onClick={() => setBillingCycle("annual")}
            className={`rounded-lg px-4 py-2 caption-1 transition-colors flex items-center gap-2 ${
              billingCycle === "annual" ? "bg-[#E8C547] text-[#000000] font-semibold" : "text-[#A1A1AA] hover:text-[#FFFFFF]"
            }`}
          >
            Annual
            <span
              className={`rounded-md px-1.5 py-0.5 text-[11px] font-mono ${
                billingCycle === "annual" ? "bg-[#000000]/15 text-[#000000]" : "bg-[#34D399]/15 text-[#34D399]"
              }`}
            >
              Save 20%
            </span>
          </button>
        </div>
      </div>

      {/* Plan Cards */}
      <section aria-label="Available plans" className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        {plans.map((plan) => {
          const isCurrent = plan.id === currentPlanId;
          const isSameCycle = (currentSub?.billingCycle ?? "monthly") === billingCycle;
          const isExactActive = isCurrent && (plan.id === "free" || (isSameCycle && !currentSub?.cancelAtPeriodEnd));
          const isUpgrade = PLAN_ORDER.indexOf(plan.id) > PLAN_ORDER.indexOf(currentPlanId);
          const displayMonthly = billingCycle === "annual" && plan.annualPriceBdt > 0
            ? Math.round(plan.annualPriceBdt / 12)
            : plan.priceBdt;
          const checkoutAvailable = plan.id === "free" || provider.effectiveMode !== "unconfigured";

          let buttonLabel = "Active plan";
          if (!isExactActive) {
            if (plan.id === "free") buttonLabel = "Downgrade to Free";
            else if (isCurrent) buttonLabel = billingCycle === "annual" ? "Switch to Annual" : "Switch to Monthly";
            else if (!checkoutAvailable) buttonLabel = "Checkout paused";
            else if (isUpgrade) buttonLabel = `Upgrade to ${plan.name}`;
            else buttonLabel = `Switch to ${plan.name}`;
          }

          return (
            <article
              key={plan.id}
              className={`rounded-3xl border p-6 flex flex-col justify-between gap-6 transition-colors ${
                isCurrent
                  ? "border-[#E8C547] bg-[#131209]"
                  : plan.popular
                    ? "border-[#E8C547]/40 bg-[#181818]"
                    : "border-[#313131] bg-[#181818]"
              }`}
            >
              <div>
                <div className="flex items-center justify-between gap-2">
                  <span
                    className={`caption-3 uppercase tracking-wider ${
                      isCurrent || plan.popular ? "text-[#E8C547]" : "text-[#A1A1AA]"
                    }`}
                  >
                    {isCurrent ? "Current plan" : plan.popular ? "Most popular" : "Plan"}
                  </span>
                  {plan.popular && !isCurrent ? (
                    <Sparkle size={16} weight="fill" aria-hidden="true" className="text-[#E8C547]" />
                  ) : (
                    <CreditCard
                      size={16}
                      weight="regular"
                      aria-hidden="true"
                      className={isCurrent ? "text-[#E8C547]" : "text-[#A1A1AA]"}
                    />
                  )}
                </div>

                <h3 className="heading-5 mt-2 text-[#FFFFFF]">{plan.name}</h3>
                <p className="caption-4 mt-1 text-[#A1A1AA] min-h-[36px]">{plan.tagline}</p>

                <div className="mt-4">
                  <p className="heading-4 font-mono text-[#FFFFFF]">
                    {formatBdt(displayMonthly)}
                    <span className="caption-4 text-[#A1A1AA] ml-1">/month</span>
                  </p>
                  <p className="caption-5 mt-1 text-[#71717A] font-mono">
                    {plan.priceBdt === 0
                      ? "Free forever · No card needed"
                      : billingCycle === "annual"
                        ? `Billed ${formatBdt(plan.annualPriceBdt)} / year`
                        : "Billed monthly in BDT"}
                  </p>
                </div>

                <dl className="mt-5 grid gap-2 border-t border-[#313131] pt-4 m-0">
                  <div className="flex justify-between gap-2">
                    <dt className="caption-2 text-[#A1A1AA]">Websites</dt>
                    <dd className="caption-1 font-mono text-[#FFFFFF] m-0">{plan.websites}</dd>
                  </div>
                  <div className="flex justify-between gap-2">
                    <dt className="caption-2 text-[#A1A1AA]">AI messages / mo</dt>
                    <dd className="caption-1 font-mono text-[#FFFFFF] m-0">
                      {plan.aiMessagesPerMonth.toLocaleString()}
                    </dd>
                  </div>
                  <div className="flex justify-between gap-2">
                    <dt className="caption-2 text-[#A1A1AA]">URL sources / site</dt>
                    <dd className="caption-1 font-mono text-[#FFFFFF] m-0">
                      {plan.maxUrlSourcesPerWebsite === null ? "Unlimited" : plan.maxUrlSourcesPerWebsite}
                    </dd>
                  </div>
                  <div className="flex justify-between gap-2">
                    <dt className="caption-2 text-[#A1A1AA]">Team seats</dt>
                    <dd className="caption-1 font-mono text-[#FFFFFF] m-0">{plan.teamMembers}</dd>
                  </div>
                </dl>

                <ul className="mt-5 grid gap-2 list-none p-0 m-0 border-t border-[#313131] pt-4">
                  {plan.features.map((feature) => (
                    <li key={feature} className="flex items-start gap-2 caption-2 text-[#A1A1AA]">
                      <CheckCircle size={14} weight="fill" aria-hidden="true" className="mt-0.5 shrink-0 text-[#34D399]" />
                      <span>{feature}</span>
                    </li>
                  ))}
                </ul>
              </div>

              <div>
                <button
                  type="button"
                  disabled={isExactActive || !canManageBilling || !checkoutAvailable || loadingPlan !== null}
                  onClick={() => handleSelectPlan(plan.id)}
                  className={`${
                    isUpgrade && checkoutAvailable && canManageBilling ? "btn-primary" : "btn-secondary"
                  } button-sm w-full disabled:opacity-50`}
                >
                  {loadingPlan === plan.id ? "Processing..." : buttonLabel}
                </button>
                {!canManageBilling && !isExactActive ? (
                  <p className="caption-5 mt-2 text-center text-[#71717A]">Owner or admin required</p>
                ) : null}
              </div>
            </article>
          );
        })}
      </section>

      {/* What's Included Comparison */}
      <section aria-labelledby="comparison-heading" className="rounded-3xl border border-[#313131] bg-[#181818] p-6">
        <h2 id="comparison-heading" className="title-2 text-[#FFFFFF]">
          What&apos;s included in each plan
        </h2>
        <p className="caption-2 mt-1 text-[#A1A1AA]">
          Every feature below is actively enforced in your workspace—no hidden paywalls or placeholder tiers.
        </p>

        <div className="mt-5 overflow-x-auto">
          <table className="w-full text-left border-collapse min-w-[640px]">
            <thead>
              <tr className="border-b border-[#313131] caption-3 uppercase tracking-wider text-[#A1A1AA]">
                <th className="py-3 pr-4 font-medium">Capability</th>
                {plans.map((plan) => (
                  <th
                    key={plan.id}
                    className={`py-3 px-3 font-medium ${plan.id === currentPlanId ? "text-[#E8C547]" : ""}`}
                  >
                    {plan.name}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody className="divide-y divide-[#272727] caption-2">
              {[
                { label: "Websites", value: (p: BillingSnapshot["plans"][number]) => String(p.websites) },
                { label: "Monthly AI messages", value: (p: BillingSnapshot["plans"][number]) => p.aiMessagesPerMonth.toLocaleString() },
                { label: "URL sources per website", value: (p: BillingSnapshot["plans"][number]) => (p.maxUrlSourcesPerWebsite === null ? "Unlimited" : String(p.maxUrlSourcesPerWebsite)) },
                { label: "Multi-page website crawling", value: (p: BillingSnapshot["plans"][number]) => p.entitlements.websiteCrawling },
                { label: "File & document uploads", value: (p: BillingSnapshot["plans"][number]) => p.entitlements.fileUpload },
                { label: "Remove WebAssist branding", value: (p: BillingSnapshot["plans"][number]) => p.entitlements.removeBranding },
                { label: "Human handover & live replies", value: (p: BillingSnapshot["plans"][number]) => p.entitlements.humanHandover },
                { label: "Support analytics & gap insights", value: (p: BillingSnapshot["plans"][number]) => p.entitlements.advancedAnalytics },
                { label: "API access & scoped keys", value: (p: BillingSnapshot["plans"][number]) => p.entitlements.apiAccess },
                { label: "Advanced workspace controls", value: (p: BillingSnapshot["plans"][number]) => p.entitlements.advancedControls },
              ].map((row) => (
                <tr key={row.label}>
                  <td className="py-3 pr-4 text-[#E4E4E7]">{row.label}</td>
                  {plans.map((plan) => {
                    const val = row.value(plan);
                    return (
                      <td key={plan.id} className="py-3 px-3 font-mono text-[#FFFFFF]">
                        {typeof val === "boolean" ? (
                          val ? (
                            <CheckCircle size={16} weight="fill" className="text-[#34D399]" aria-label="Included" />
                          ) : (
                            <span className="text-[#52525B]" aria-label="Not included">—</span>
                          )
                        ) : (
                          val
                        )}
                      </td>
                    );
                  })}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      {/* Interactive Team Members, API Access & Advanced Controls Hub */}
      <PlanFeaturesHub
        plan={currentPlan}
        userRole={userRole}
        onUpgradePlan={(planId) => {
          void handleSelectPlan(planId);
        }}
        onSeatsChanged={() => {
          void refreshSnapshot();
        }}
      />

      {/* Billing & Invoice History */}
      <section aria-labelledby="history-heading" className="rounded-3xl border border-[#313131] bg-[#181818] p-6">
        <div className="flex items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <span className="flex h-9 w-9 items-center justify-center rounded-xl border border-[#313131] bg-[#131209] text-[#E8C547]">
              <Receipt size={18} aria-hidden="true" />
            </span>
            <div>
              <h2 id="history-heading" className="title-2 text-[#FFFFFF]">
                Billing history
              </h2>
              <p className="caption-4 text-[#A1A1AA]">Recent plan changes and payment records.</p>
            </div>
          </div>
        </div>

        {transactions.length ? (
          <div className="mt-5 overflow-x-auto">
            <table className="w-full text-left border-collapse min-w-[600px]">
              <thead>
                <tr className="border-b border-[#313131] caption-3 uppercase tracking-wider text-[#A1A1AA]">
                  <th className="py-3 pr-4 font-medium">Date</th>
                  <th className="py-3 px-3 font-medium">Description</th>
                  <th className="py-3 px-3 font-medium">Reference</th>
                  <th className="py-3 px-3 font-medium">Amount</th>
                  <th className="py-3 pl-3 font-medium text-right">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#272727] caption-2">
                {transactions.map((tx) => (
                  <tr key={tx.id}>
                    <td className="py-3 pr-4 font-mono text-[#A1A1AA] whitespace-nowrap">
                      {formatDate(tx.createdAt)}
                    </td>
                    <td className="py-3 px-3 text-[#FFFFFF]">{tx.description}</td>
                    <td className="py-3 px-3 font-mono text-[#71717A]">{tx.providerReference ?? "—"}</td>
                    <td className="py-3 px-3 font-mono text-[#FFFFFF] whitespace-nowrap">
                      {formatBdt(tx.amountBdt)}
                    </td>
                    <td className="py-3 pl-3 text-right">
                      <span
                        className={`inline-flex items-center rounded-full border px-2.5 py-0.5 caption-5 font-mono uppercase ${statusPillClasses(tx.status)}`}
                      >
                        {tx.status}
                      </span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : (
          <p className="body-6 mt-4 text-[#A1A1AA]">
            No billing transactions yet. When you upgrade or change plans, receipts will appear here.
          </p>
        )}
      </section>

      {/* Sandbox Checkout Modal */}
      {sandboxTx ? (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="sandbox-checkout-title"
          className="fixed inset-0 z-50 flex items-center justify-center bg-[#000000]/80 backdrop-blur-sm p-4"
        >
          <div className="w-full max-w-md rounded-3xl border border-[#E8C547]/50 bg-[#181818] p-6 shadow-2xl">
            <div className="flex items-start justify-between gap-3">
              <div>
                <p className="caption-3 uppercase tracking-wider text-[#E8C547]">Sandbox checkout</p>
                <h3 id="sandbox-checkout-title" className="heading-5 mt-1 text-[#FFFFFF]">
                  Confirm test payment
                </h3>
              </div>
              <button
                type="button"
                disabled={sandboxSubmitting}
                onClick={() => handleSandboxConfirm("canceled")}
                aria-label="Close sandbox checkout"
                className="rounded-lg p-1 text-[#A1A1AA] hover:text-[#FFFFFF]"
              >
                <X size={18} />
              </button>
            </div>

            <div className="mt-5 rounded-2xl border border-[#313131] bg-[#131209] p-4 grid gap-2">
              <div className="flex justify-between caption-2">
                <span className="text-[#A1A1AA]">Plan</span>
                <span className="font-mono text-[#FFFFFF] capitalize">{sandboxTx.planId}</span>
              </div>
              <div className="flex justify-between caption-2">
                <span className="text-[#A1A1AA]">Billing cycle</span>
                <span className="font-mono text-[#FFFFFF] capitalize">{sandboxTx.billingCycle}</span>
              </div>
              <div className="flex justify-between caption-2">
                <span className="text-[#A1A1AA]">Reference</span>
                <span className="font-mono text-[#A1A1AA]">{sandboxTx.providerReference}</span>
              </div>
              <div className="flex justify-between border-t border-[#313131] pt-2 mt-1">
                <span className="title-4 text-[#FFFFFF]">Total due</span>
                <span className="title-3 font-mono text-[#E8C547]">{formatBdt(sandboxTx.amountBdt)}</span>
              </div>
            </div>

            <p className="caption-4 mt-4 text-[#A1A1AA] flex items-start gap-2">
              <WarningCircle size={16} className="shrink-0 mt-0.5 text-[#FBBF24]" aria-hidden="true" />
              <span>This is a simulated sandbox transaction. No real money is charged.</span>
            </p>

            <div className="mt-6 grid gap-2.5">
              <button
                type="button"
                disabled={sandboxSubmitting}
                onClick={() => handleSandboxConfirm("paid")}
                className="btn-primary button-sm w-full"
              >
                {sandboxSubmitting ? "Processing..." : `Complete test payment (${formatBdt(sandboxTx.amountBdt)})`}
              </button>
              <div className="grid grid-cols-2 gap-2.5">
                <button
                  type="button"
                  disabled={sandboxSubmitting}
                  onClick={() => handleSandboxConfirm("failed")}
                  className="btn-secondary button-sm w-full"
                >
                  Simulate failure
                </button>
                <button
                  type="button"
                  disabled={sandboxSubmitting}
                  onClick={() => handleSandboxConfirm("canceled")}
                  className="btn-secondary button-sm w-full"
                >
                  Cancel
                </button>
              </div>
            </div>
          </div>
        </div>
      ) : null}
    </div>
  );
}
