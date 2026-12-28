import { NextRequest, NextResponse } from "next/server";
import { createStore } from "@webassist/database";
import { billingCancelSchema } from "@webassist/validation";
import { getDashboardSession } from "../../../../lib/session";
import { takeRateLimit } from "../../../../lib/rate-limit";
import { parseJsonBody } from "../../../../lib/http";

export async function POST(request: NextRequest) {
  const session = await getDashboardSession();
  if (!session) return NextResponse.json({ error: "Authentication required" }, { status: 401 });
  if (session.role !== "owner" && session.role !== "admin") {
    return NextResponse.json({ error: "Only workspace owners or admins can update subscriptions." }, { status: 403 });
  }
  if (!(await takeRateLimit(`billing:cancel:${session.userId}`, 10))) {
    return NextResponse.json({ error: "Too many requests" }, { status: 429 });
  }

  const body = await parseJsonBody(request);
  if (!body.ok) return NextResponse.json({ error: "Invalid JSON body" }, { status: 400 });

  const parsed = billingCancelSchema.safeParse(body.data);
  if (!parsed.success) return NextResponse.json({ error: "Invalid request" }, { status: 400 });

  const store = createStore();
  const subscription = await store.getSubscription(session.organizationId);
  if (!subscription || subscription.planId === "free") {
    return NextResponse.json({ error: "There is no active paid subscription to update." }, { status: 400 });
  }

  const updated = await store.upsertSubscription(session.organizationId, {
    planId: subscription.planId,
    billingCycle: subscription.billingCycle,
    status: subscription.status,
    providerId: subscription.providerId,
    providerCustomerId: subscription.providerCustomerId,
    providerSubscriptionId: subscription.providerSubscriptionId,
    currentPeriodStart: subscription.currentPeriodStart,
    currentPeriodEnd: subscription.currentPeriodEnd,
    cancelAtPeriodEnd: parsed.data.cancelAtPeriodEnd,
  });

  await store.audit({
    organizationId: session.organizationId,
    actorId: session.userId,
    action: parsed.data.cancelAtPeriodEnd ? "billing.cancel_scheduled" : "billing.cancel_resumed",
    resource: updated.id,
    metadata: { planId: updated.planId, currentPeriodEnd: updated.currentPeriodEnd },
  });

  return NextResponse.json({ subscription: updated });
}
