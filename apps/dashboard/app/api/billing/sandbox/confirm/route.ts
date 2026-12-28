import { NextRequest, NextResponse } from "next/server";
import { createStore } from "@webassist/database";
import { isSandboxBillingEnabled } from "@webassist/core";
import { billingSandboxConfirmSchema } from "@webassist/validation";
import { getDashboardSession } from "../../../../../lib/session";
import { takeRateLimit } from "../../../../../lib/rate-limit";
import { parseJsonBody } from "../../../../../lib/http";
import { activatePlanSubscription } from "../../../../../lib/billing";

export async function POST(request: NextRequest) {
  if (!isSandboxBillingEnabled()) {
    return NextResponse.json(
      { error: "Sandbox checkout confirmation is disabled in this environment." },
      { status: 403 },
    );
  }

  const session = await getDashboardSession();
  if (!session) return NextResponse.json({ error: "Authentication required" }, { status: 401 });
  if (session.role !== "owner" && session.role !== "admin") {
    return NextResponse.json({ error: "Only workspace owners or admins can confirm billing." }, { status: 403 });
  }
  if (!(await takeRateLimit(`billing:sandbox:${session.userId}`, 15))) {
    return NextResponse.json({ error: "Too many requests" }, { status: 429 });
  }

  const body = await parseJsonBody(request);
  if (!body.ok) return NextResponse.json({ error: "Invalid JSON body" }, { status: 400 });

  const parsed = billingSandboxConfirmSchema.safeParse(body.data);
  if (!parsed.success) {
    return NextResponse.json({ error: "Invalid confirmation request" }, { status: 400 });
  }

  const store = createStore();
  const transaction = await store.getBillingTransaction(session.organizationId, parsed.data.transactionId);
  if (!transaction) {
    return NextResponse.json({ error: "Transaction not found" }, { status: 404 });
  }
  if (transaction.providerId !== "sandbox") {
    return NextResponse.json({ error: "Only sandbox transactions can be confirmed here." }, { status: 400 });
  }
  if (transaction.status !== "pending") {
    return NextResponse.json({ error: `Transaction is already ${transaction.status}.` }, { status: 409 });
  }

  if (parsed.data.outcome !== "paid") {
    const updated = await store.updateBillingTransactionStatus(
      session.organizationId,
      transaction.id,
      parsed.data.outcome,
    );
    await store.audit({
      organizationId: session.organizationId,
      actorId: session.userId,
      action: `billing.sandbox_${parsed.data.outcome}`,
      resource: transaction.id,
      metadata: { planId: transaction.planId, billingCycle: transaction.billingCycle },
    });
    return NextResponse.json({ ok: true, transaction: updated });
  }

  const activated = await activatePlanSubscription(store, {
    organizationId: session.organizationId,
    planId: transaction.planId,
    billingCycle: transaction.billingCycle,
    providerId: "sandbox",
    transactionId: transaction.id,
    providerReference: transaction.providerReference,
    actorId: session.userId,
  });

  return NextResponse.json({
    ok: true,
    organization: activated.organization,
    subscription: activated.subscription,
    transaction: activated.transaction,
  });
}
