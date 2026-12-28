import { NextRequest, NextResponse } from "next/server";
import { createStore } from "@webassist/database";
import { getSslCommerzConfig, validateSslCommerzPayment } from "@webassist/core";
import { activatePlanSubscription } from "../../../../../lib/billing";

async function extractPayload(request: NextRequest): Promise<Record<string, string>> {
  const contentType = request.headers.get("content-type") ?? "";
  if (contentType.includes("application/json")) {
    const json = (await request.json().catch(() => ({}))) as Record<string, unknown>;
    return Object.fromEntries(Object.entries(json).map(([k, v]) => [k, String(v ?? "")]));
  }
  const text = await request.text();
  const params = new URLSearchParams(text);
  const out: Record<string, string> = {};
  for (const [k, v] of params.entries()) out[k] = v;
  return out;
}

export async function POST(request: NextRequest) {
  const redirectMode = request.nextUrl.searchParams.get("redirect");
  const appUrl = (process.env.NEXT_PUBLIC_APP_URL ?? request.nextUrl.origin).replace(/\/$/, "");
  const payload = await extractPayload(request);
  const tranId = payload.tran_id?.trim() ?? "";
  const valId = payload.val_id?.trim() ?? "";
  const callbackStatus = payload.status?.trim().toUpperCase() ?? "";

  if (!tranId) {
    if (redirectMode) return NextResponse.redirect(`${appUrl}/billing?payment=invalid`);
    return NextResponse.json({ error: "Missing tran_id" }, { status: 400 });
  }

  const store = createStore();
  const transaction = await store.getBillingTransactionByReference(tranId);
  if (!transaction) {
    if (redirectMode) return NextResponse.redirect(`${appUrl}/billing?payment=not_found`);
    return NextResponse.json({ error: "Transaction not found" }, { status: 404 });
  }

  if (redirectMode === "cancel" || callbackStatus === "CANCELLED") {
    if (transaction.status === "pending") {
      await store.updateBillingTransactionStatus(transaction.organizationId, transaction.id, "canceled");
    }
    if (redirectMode) return NextResponse.redirect(`${appUrl}/billing?payment=canceled`);
    return NextResponse.json({ ok: true, status: "canceled" });
  }

  if (redirectMode === "fail" || callbackStatus === "FAILED") {
    if (transaction.status === "pending") {
      await store.updateBillingTransactionStatus(transaction.organizationId, transaction.id, "failed");
    }
    if (redirectMode) return NextResponse.redirect(`${appUrl}/billing?payment=failed`);
    return NextResponse.json({ ok: true, status: "failed" });
  }

  // Already processed idempotently
  if (transaction.status === "paid") {
    if (redirectMode) return NextResponse.redirect(`${appUrl}/billing?payment=success`);
    return NextResponse.json({ ok: true, status: "paid" });
  }

  const sslConfig = getSslCommerzConfig();
  if (!sslConfig || !valId) {
    if (redirectMode) return NextResponse.redirect(`${appUrl}/billing?payment=verification_failed`);
    return NextResponse.json({ error: "SSLCommerz validation is not configured or val_id is missing" }, { status: 400 });
  }

  try {
    const validation = await validateSslCommerzPayment(sslConfig, valId);
    const amountMatches = Math.abs(validation.amount - transaction.amountBdt) < 0.01;
    const currencyMatches = validation.currency === transaction.currency.toUpperCase();

    if (!validation.valid || validation.tranId !== tranId || !amountMatches || !currencyMatches) {
      await store.updateBillingTransactionStatus(transaction.organizationId, transaction.id, "failed");
      if (redirectMode) return NextResponse.redirect(`${appUrl}/billing?payment=verification_failed`);
      return NextResponse.json({ error: "Payment validation mismatch" }, { status: 400 });
    }

    await activatePlanSubscription(store, {
      organizationId: transaction.organizationId,
      planId: transaction.planId,
      billingCycle: transaction.billingCycle,
      providerId: "sslcommerz",
      transactionId: transaction.id,
      providerReference: validation.bankTranId ?? tranId,
    });

    if (redirectMode) return NextResponse.redirect(`${appUrl}/billing?payment=success`);
    return NextResponse.json({ ok: true, status: "paid" });
  } catch (error) {
    if (redirectMode) return NextResponse.redirect(`${appUrl}/billing?payment=verification_failed`);
    return NextResponse.json(
      { error: error instanceof Error ? error.message : "Could not validate payment" },
      { status: 502 },
    );
  }
}
