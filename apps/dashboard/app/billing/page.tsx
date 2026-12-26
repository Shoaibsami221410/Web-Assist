import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { createStore } from "@webassist/database";
import { getPaymentProviderReadiness, PLANS, startOfBillingPeriod } from "@webassist/core";
import { ArrowLeft, CheckCircle, CreditCard, Info } from "@phosphor-icons/react/dist/ssr";
import { getDashboardSession } from "../../lib/session";
import { FloatingNav } from "../../components/floating-nav";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Plans and billing",
  robots: { index: false, follow: false },
};

export default async function BillingPage() {
  const session = await getDashboardSession();
  if (!session) redirect("/login");
  const store = createStore();
  const [organization, usage] = await Promise.all([
    store.getOrganization(session.organizationId),
    store.countBillableMessages(session.organizationId, startOfBillingPeriod()),
  ]);
  const currentPlanId = organization?.planId ?? "free";
  const provider = getPaymentProviderReadiness();
  const providerMessage =
    provider.state === "not-selected"
      ? "No payment provider is selected yet. Once a native adapter and server credentials are configured, checkout activates automatically."
      : provider.state === "invalid"
        ? "PAYMENT_PROVIDER must be a lowercase provider identifier."
        : provider.state === "unsupported"
          ? `The "${provider.providerId}" adapter is not included in this build. Provider code is never downloaded dynamically.`
          : provider.state === "missing-credentials"
            ? `The "${provider.providerId}" adapter needs server credentials: ${provider.missing.join(", ")}.`
            : `The "${provider.providerId}" adapter and credentials are present. Checkout stays paused until its webhook routes are finalized.`;

  return (
    <div className="min-h-screen bg-[#000000] text-[#FFFFFF]">
      <FloatingNav />

      <main id="main-content" className="mx-auto max-w-[1120px] px-4 pt-32 pb-24">
        <Link
          href="/dashboard"
          className="caption-1 inline-flex items-center gap-2 text-[#A1A1AA] hover:text-[#FFFFFF] transition-colors duration-300"
        >
          <ArrowLeft size={16} weight="bold" aria-hidden="true" />
          Back to workspace
        </Link>

        <div className="mt-6 max-w-[680px]">
          <p className="caption-3 uppercase tracking-wider text-[#E8C547]">Account</p>
          <h1 className="heading-3 mt-2 text-[#FFFFFF]">Plans and monthly usage</h1>
          <p className="body-3 mt-3 text-[#A1A1AA]">
            Usage caps protect your provider budget. Human team replies and failed requests never count against your
            monthly allowance.
          </p>
        </div>

        {/* Warm dark status callout surface (#131209 from B4) */}
        <section
          aria-live="polite"
          className="mt-8 rounded-3xl border border-[#FBBF24]/40 bg-[#131209] p-6 flex items-start gap-4"
        >
          <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg border border-[#313131] bg-[#181818] text-[#FBBF24]">
            <Info size={20} weight="regular" aria-hidden="true" />
          </span>
          <div className="min-w-0">
            <p className="title-3 text-[#FFFFFF]">
              Payment readiness: <span className="font-mono text-[#FBBF24]">{provider.state.replace(/-/g, " ")}</span>
            </p>
            <p className="body-6 mt-2 text-[#A1A1AA]">{providerMessage}</p>
            <p className="caption-1 font-mono mt-3 text-[#FFFFFF]">
              Current usage: {usage} / {PLANS[currentPlanId].aiMessagesPerMonth} billable AI messages this month
            </p>
          </div>
        </section>

        <section aria-label="Available plans" className="mt-8 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {Object.values(PLANS).map((plan) => {
            const isCurrent = plan.id === currentPlanId;
            return (
              <article
                key={plan.id}
                className={`rounded-3xl border p-6 flex flex-col justify-between gap-6 ${
                  isCurrent ? "border-[#E8C547] bg-[#131209]" : "border-[#313131] bg-[#181818]"
                }`}
              >
                <div>
                  <div className="flex items-center justify-between gap-2">
                    <span className={`caption-3 uppercase tracking-wider ${isCurrent ? "text-[#E8C547]" : "text-[#A1A1AA]"}`}>
                      {isCurrent ? "Current plan" : "Tier"}
                    </span>
                    <CreditCard size={16} weight="regular" aria-hidden="true" className={isCurrent ? "text-[#E8C547]" : "text-[#A1A1AA]"} />
                  </div>
                  <h2 className="heading-5 mt-2 text-[#FFFFFF]">{plan.name}</h2>
                  <p className="heading-4 font-mono mt-3 text-[#FFFFFF]">
                    ৳{plan.priceBdt.toLocaleString()}
                    <span className="caption-4 text-[#A1A1AA] ml-1">/month</span>
                  </p>

                  <dl className="mt-6 grid gap-2 border-t border-[#313131] pt-4 m-0">
                    <div className="flex justify-between gap-2">
                      <dt className="caption-2 text-[#A1A1AA]">Websites</dt>
                      <dd className="caption-1 font-mono text-[#FFFFFF] m-0">{plan.websites}</dd>
                    </div>
                    <div className="flex justify-between gap-2">
                      <dt className="caption-2 text-[#A1A1AA]">AI messages</dt>
                      <dd className="caption-1 font-mono text-[#FFFFFF] m-0">
                        {plan.aiMessagesPerMonth.toLocaleString()}
                      </dd>
                    </div>
                    <div className="flex justify-between gap-2">
                      <dt className="caption-2 text-[#A1A1AA]">Team members</dt>
                      <dd className="caption-1 font-mono text-[#FFFFFF] m-0">{plan.teamMembers}</dd>
                    </div>
                  </dl>

                  <ul className="mt-6 grid gap-2 list-none p-0 m-0 border-t border-[#313131] pt-4">
                    {plan.features.map((feature) => (
                      <li key={feature} className="flex items-start gap-2 caption-2 text-[#A1A1AA]">
                        <CheckCircle size={14} weight="fill" aria-hidden="true" className="mt-0.5 shrink-0 text-[#34D399]" />
                        <span>{feature}</span>
                      </li>
                    ))}
                  </ul>
                </div>

                <button type="button" disabled className="btn-secondary button-sm w-full">
                  {isCurrent ? "Active plan" : "Checkout pending"}
                </button>
              </article>
            );
          })}
        </section>

        <p className="caption-2 mt-6 text-[#A1A1AA]">
          Displayed prices and plan limits are illustrative hypotheses for pilot validation and must be confirmed before
          paid checkout launches.
        </p>

        <nav aria-label="Legal information" className="mt-8 flex flex-wrap gap-6 border-t border-[#313131] pt-6">
          <Link href="/legal/terms" className="caption-1 text-[#A1A1AA] hover:text-[#FFFFFF]">
            Terms of service
          </Link>
          <Link href="/legal/privacy" className="caption-1 text-[#A1A1AA] hover:text-[#FFFFFF]">
            Privacy notice
          </Link>
          <Link href="/legal/cookies" className="caption-1 text-[#A1A1AA] hover:text-[#FFFFFF]">
            Browser storage notice
          </Link>
        </nav>
      </main>
    </div>
  );
}
