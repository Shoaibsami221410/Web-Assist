import { randomBytes } from "node:crypto";
import { NextRequest, NextResponse } from "next/server";
import { createStore } from "@webassist/database";
import {
  getPlan,
  getPlanPriceBdt,
  getSslCommerzConfig,
  initiateSslCommerzCheckout,
} from "@webassist/core";
import { billingCheckoutSchema } from "@webassist/validation";
import { getDashboardSession } from "../../../../lib/session";
import { takeRateLimit } from "../../../../lib/rate-limit";
import { parseJsonBody } from "../../../../lib/http";
import { downgradeToFreePlan, resolveBillingProvider } from "../../../../lib/billing";

export async function POST(request: NextRequest) {
  const session = await getDashboardSession();
  if (!session) return NextResponse.json({ error: "Authentication required" }, { status: 401 });
  if (session.role !== "owner" && session.role !== "admin") {
    return NextResponse.json(
      { error: "Only workspace owners or admins can manage plans and billing." },
      { status: 403 },
    );
  }
  if (!(await takeRateLimit(`billing:checkout:${session.userId}`, 10))) {
    return NextResponse.json({ error: "Too many billing requests. Wait a moment and try again." }, { status: 429 });
  }

  const body = await parseJsonBody(request);
  if (!body.ok) return NextResponse.json({ error: "Invalid JSON body" }, { status: 400 });

  const parsed = billingCheckoutSchema.safeParse(body.data);
  if (!parsed.success) {
    return NextResponse.json({ error: "Select a valid plan and billing cycle." }, { status: 400 });
  }

  const { planId, billingCycle } = parsed.data;
  const store = createStore();
  const [organization, subscription, websites] = await Promise.all([
    store.getOrganization(session.organizationId),
    store.getSubscription(session.organizationId),
    store.listWebsites(session.organizationId),
  ]);
  if (!organization) return NextResponse.json({ error: "Organization not found" }, { status: 404 });

  // Downgrade to Free plan
  if (planId === "free") {
    if (organization.planId === "free") {
      return NextResponse.json({ error: "You are already on the Free plan." }, { status: 400 });
    }
    const result = await downgradeToFreePlan(store, {
      organizationId: session.organizationId,
      actorId: session.userId,
    });
    if (!result.ok) {
      return NextResponse.json({ error: result.message, code: result.code }, { status: 409 });
    }
    return NextResponse.json({
      mode: "instant",
      organization: result.organization,
      subscription: result.subscription,
      transaction: result.transaction,
    });
  }

  const targetPlan = getPlan(planId);

  // Prevent downgrade if current website count exceeds target plan's website limit
  if (websites.length > targetPlan.websites) {
    const excess = websites.length - targetPlan.websites;
    return NextResponse.json(
      {
        error: `Your workspace currently has ${websites.length} websites. Remove ${excess} website${excess === 1 ? "" : "s"} before switching to ${targetPlan.name} (limit: ${targetPlan.websites}).`,
        code: "WEBSITES_EXCEED_PLAN_LIMIT",
      },
      { status: 409 },
    );
  }

  const currentCycle = subscription?.billingCycle ?? "monthly";
  if (organization.planId === planId && currentCycle === billingCycle && !subscription?.cancelAtPeriodEnd) {
    return NextResponse.json(
      { error: `You are already subscribed to ${targetPlan.name} (${billingCycle}).` },
      { status: 400 },
    );
  }

  const amountBdt = getPlanPriceBdt(planId, billingCycle);
  const provider = resolveBillingProvider();
  const reference = `WA_${Date.now().toString(36).toUpperCase()}_${randomBytes(4).toString("hex").toUpperCase()}`;
  const description = `${targetPlan.name} plan (${billingCycle === "annual" ? "Annual" : "Monthly"})`;

  if (provider.effectiveMode === "sslcommerz") {
    const sslConfig = getSslCommerzConfig();
    if (!sslConfig) {
      return NextResponse.json(
        { error: "SSLCommerz credentials are missing on the server." },
        { status: 503 },
      );
    }

    const transaction = await store.createBillingTransaction(session.organizationId, {
      planId,
      billingCycle,
      amountBdt,
      currency: "BDT",
      providerId: "sslcommerz",
      providerReference: reference,
      status: "pending",
      description,
    });

    const appUrl = (process.env.NEXT_PUBLIC_APP_URL ?? request.nextUrl.origin).replace(/\/$/, "");
    try {
      const checkout = await initiateSslCommerzCheckout(sslConfig, {
        transactionReference: reference,
        amountBdt,
        productName: `WebAssist AI ${description}`,
        customerName: session.displayName || organization.name,
        customerEmail: session.email || "billing@webassist.local",
        successUrl: `${appUrl}/api/billing/webhooks/sslcommerz?redirect=success`,
        failUrl: `${appUrl}/api/billing/webhooks/sslcommerz?redirect=fail`,
        cancelUrl: `${appUrl}/api/billing/webhooks/sslcommerz?redirect=cancel`,
        ipnUrl: `${appUrl}/api/billing/webhooks/sslcommerz`,
      });

      return NextResponse.json({
        mode: "redirect",
        checkoutUrl: checkout.gatewayPageUrl,
        transaction,
      });
    } catch (error) {
      await store.updateBillingTransactionStatus(session.organizationId, transaction.id, "failed");
      return NextResponse.json(
        { error: error instanceof Error ? error.message : "Could not start SSLCommerz checkout." },
        { status: 502 },
      );
    }
  }

  if (provider.effectiveMode === "sandbox") {
    const transaction = await store.createBillingTransaction(session.organizationId, {
      planId,
      billingCycle,
      amountBdt,
      currency: "BDT",
      providerId: "sandbox",
      providerReference: reference,
      status: "pending",
      description: `${description} · Sandbox checkout`,
    });

    return NextResponse.json({
      mode: "sandbox",
      transaction,
    });
  }

  return NextResponse.json(
    {
      error:
        "Online payment checkout is not enabled in this environment yet. Configure SSLCommerz or Stripe credentials to accept payments.",
      code: "PAYMENT_PROVIDER_UNCONFIGURED",
    },
    { status: 503 },
  );
}
